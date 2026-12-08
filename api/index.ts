import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { config } from '../src/config.js';
import {
  buildBotInviteUrl,
  createApiKeyOwnerCookie,
  DashboardSession,
  getSessionFromRequest,
  handleBotInviteRedirect,
  handleDiscordLoginRedirect,
  handleDiscordOAuthCallback,
  handleLogout,
} from '../src/api/auth.js';
import {
  renderMaintenanceCard,
  renderNewTranslationCard,
  renderProgressCard,
  renderUpdateTranslationCard,
} from '../src/services/cardRenderer.js';
import {
  fetchRestBotGuilds,
  fetchRestBotMe,
  fetchRestGuildDetail,
} from '../src/services/discordRest.js';
import {
  buildHybridSystemSnapshot,
  renderLivePreviewFromBody,
} from '../src/api/studioHelpers.js';
import {
  extractSteamInputsFromText,
  UpdateGameItemInput,
} from '../src/services/publisher.js';
import { fetchSteamGameInfo } from '../src/services/steam.js';
import { isR2Configured } from '../src/services/r2Storage.js';
import {
  publishMaintenanceNoticeRest,
  publishNewTranslationRest,
  publishTranslationProgressRest,
  publishUpdateTranslationRest,
} from '../src/services/restPublisher.js';
import {
  flushSettingsPersist,
  getGuildIncidents,
  getGuildSettings,
  getPublisherTargetGuildIds,
  GuildSettings,
  reloadSettingsFromR2,
  updateGuildSettings,
} from '../src/services/settingsStore.js';
import { renderDashboardHtml } from '../src/web/dashboardHtml.js';

type VercelRequest = IncomingMessage & { body?: unknown };

const MAX_BODY_BYTES = 1_048_576; // 1 MB
const PUBLISH_DEDUPE_TTL_MS = 3 * 60 * 1000; // Chống gửi trùng bấm đúp trong 3 phút trên cùng instance ấm
const previewCardCache = new Map<string, { buf: Buffer; expiresAt: number }>();
const recentPublishFingerprints = new Map<string, number>();

function pruneOldFingerprints(): void {
  const now = Date.now();
  for (const [k, exp] of recentPublishFingerprints.entries()) {
    if (exp <= now) recentPublishFingerprints.delete(k);
  }
}

function buildFingerprint(parts: Array<string | number | boolean | undefined>): string {
  return parts
    .map((p) => String(p ?? '').trim().toLowerCase())
    .join('|');
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  const payload = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function sendHtml(res: ServerResponse, statusCode: number, html: string): void {
  const buf = Buffer.from(html, 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Content-Length': buf.length,
  });
  res.end(buf);
}

function extractApiKey(req: IncomingMessage): string {
  const headerKey = req.headers['x-api-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }

  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }

  return '';
}

function isPublisherAuthorized(req: IncomingMessage): { ok: boolean; error?: string } {
  const expected = config.publisherApiKey;
  if (!expected || expected === 'thay_doi_chuoi_bi_mat_nay_truoc_khi_chay') {
    return {
      ok: false,
      error: 'Chưa cấu hình PUBLISHER_API_KEY an toàn trong biến môi trường Vercel.',
    };
  }

  const provided = extractApiKey(req);
  if (!provided) {
    return { ok: false, error: 'Thiếu mã xác thực x-api-key hoặc Authorization Bearer.' };
  }

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Mã xác thực API Key không chính xác.' };
  }

  return { ok: true };
}

function parseJsonObjectString(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const parsed = JSON.parse(trimmed) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Body phải là một JSON Object.');
  }
  return parsed as Record<string, unknown>;
}

function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body !== undefined) {
    try {
      if (typeof req.body === 'string') {
        return Promise.resolve(parseJsonObjectString(req.body));
      }
      if (Buffer.isBuffer(req.body)) {
        return Promise.resolve(parseJsonObjectString(req.body.toString('utf8')));
      }
      if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
        return Promise.resolve(req.body as Record<string, unknown>);
      }
      return Promise.reject(new Error('Body phải là một JSON Object.'));
    } catch {
      return Promise.reject(new Error('Định dạng JSON không hợp lệ.'));
    }
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('Dữ liệu JSON vượt quá giới hạn 1MB.'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        resolve(parseJsonObjectString(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(
          err instanceof Error && err.message.includes('JSON Object')
            ? err
            : new Error('Định dạng JSON không hợp lệ.'),
        );
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function asOptionalBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function sessionCanManageGuild(
  session: DashboardSession,
  guildId: string,
  guildOwnerId?: string,
): boolean {
  if (session.user.isApiKeyOwner) return true;
  if (session.adminGuilds.some((g) => g.id === guildId)) return true;
  if (guildOwnerId && guildOwnerId === session.user.id) return true;
  return false;
}

async function getSamplePreviewCardPng(type: string): Promise<Buffer> {
  const key = ['new', 'update', 'progress', 'maintenance'].includes(type) ? type : 'new';
  const cached = previewCardCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.buf;
  }

  let buf: Buffer;
  if (key === 'update') {
    buf = await renderUpdateTranslationCard({
      gameName: 'MONOMOON',
      coverImageUrl:
        'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3285880/d47979f80e7e19ff0ffca75f42ba98a6238a3ce4/header.jpg',
      buildId: '27098399',
      version: 'v1.0.33',
      releaseNotes:
        'Sửa lỗi dịch thuật một số đoạn hội thoại; Cải thiện hiển thị font trong giao diện; Tối ưu trải nghiệm người chơi',
      translator: 'Tạp Việt Hóa',
    });
  } else if (key === 'progress') {
    buf = await renderProgressCard({
      gameName: 'Farm & Feast',
      coverImageUrl:
        'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/4521650/d4cdc74914f969e7e027a4eba7522571d51b3109/header.jpg',
      progress: 78,
      expectedRelease: 'Tháng 12/2026',
    });
  } else if (key === 'maintenance') {
    buf = await renderMaintenanceCard({
      title: 'Tạp Việt Hóa Launcher',
      subtitle: 'Đang bảo trì hệ thống',
      description:
        'Nhằm mang đến trải nghiệm tốt hơn, chúng tôi sẽ bảo trì hệ thống Tạp Việt Hóa Launcher.',
      startTime: '22:00',
      endTime: '23:00',
    });
  } else {
    buf = await renderNewTranslationCard({
      gameName: 'Echoes of Mystralia',
      coverImageUrl:
        'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/974480/0e8b8eb2c38b4ec3f3cf0690a0643c4b5a314c86/header_alt_assets_2.jpg',
      buildId: '27153490',
      version: 'v1.0.0',
      translator: 'Tạp Việt Hóa',
    });
  }

  previewCardCache.set(key, { buf, expiresAt: Date.now() + 30 * 60 * 1000 });
  return buf;
}

export default async function handler(req: VercelRequest, res: ServerResponse): Promise<void> {
  const method = req.method || 'GET';
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname === '/api/index' ? '/' : url.pathname;

  try {
    // 1. Health check (GET/HEAD /api/health, HEAD /)
    if (
      (method === 'HEAD' && (pathname === '/' || pathname === '/api/health')) ||
      (method === 'GET' && pathname === '/api/health')
    ) {
      if (method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end();
        return;
      }
      const botMe = await fetchRestBotMe();
      sendJson(res, 200, {
        ok: true,
        runtime: 'vercel-rest',
        botReady: Boolean(botMe),
        botTag: botMe?.tag ?? null,
        r2Configured: isR2Configured(),
        memoryRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
      });
      return;
    }

    // 2. Trang giao diện Web Quản Trị (GET /)
    if (method === 'GET' && pathname === '/') {
      const botMe = await fetchRestBotMe();
      sendHtml(
        res,
        200,
        renderDashboardHtml({
          botName: botMe?.username || 'Tạp Việt Hóa',
          botTag: botMe?.tag || 'Tạp Việt Hóa',
          botAvatarUrl: botMe?.avatarUrl || null,
        }),
      );
      return;
    }

    // 2b. Xem trước trực tiếp 4 mẫu thẻ Banner PNG
    if (method === 'GET' && pathname === '/api/preview/card') {
      const cardType = (url.searchParams.get('type') || 'new').trim().toLowerCase();
      const png = await getSamplePreviewCardPng(cardType);
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=1800, s-maxage=3600',
        'Content-Length': png.length,
      });
      res.end(png);
      return;
    }

    // 2c. Live Card Studio: render ảnh PNG thật theo dữ liệu quản trị viên đang nhập
    if (method === 'POST' && pathname === '/api/preview/render') {
      const session = getSessionFromRequest(req);
      if (!session) {
        sendJson(res, 401, { ok: false, error: 'Phiên đăng nhập đã hết hạn.' });
        return;
      }
      const body = await readJsonBody(req);
      const rendered = await renderLivePreviewFromBody(body);
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store',
        'X-Resolved-Name': encodeURIComponent(rendered.resolvedName),
        'X-Steam-AppId': encodeURIComponent(rendered.steamAppId),
        'Content-Length': rendered.png.length,
      });
      res.end(rendered.png);
      return;
    }

    // 2d. Tra cứu nhanh thông tin Steam (Tên game & ảnh bìa header.jpg)
    if (method === 'GET' && pathname === '/api/steam/lookup') {
      const session = getSessionFromRequest(req);
      if (!session) {
        sendJson(res, 401, { ok: false, error: 'Phiên đăng nhập đã hết hạn.' });
        return;
      }
      const q = url.searchParams.get('q')?.trim() || '';
      if (!q) {
        sendJson(res, 400, { ok: false, error: 'Vui lòng nhập link Steam hoặc mã App ID.' });
        return;
      }
      const info = await fetchSteamGameInfo(q);
      sendJson(res, 200, { ok: true, ...info });
      return;
    }

    // 3. Luồng Đăng nhập & Mời Bot qua Discord OAuth2 (từ IP sạch của Vercel)
    if (method === 'GET' && pathname === '/auth/discord') {
      handleDiscordLoginRedirect(req, res);
      return;
    }

    if (method === 'GET' && pathname === '/auth/invite') {
      handleBotInviteRedirect(req, res, url);
      return;
    }

    if (method === 'GET' && pathname === '/auth/discord/callback') {
      const botGuilds = await fetchRestBotGuilds().catch(() => []);
      await handleDiscordOAuthCallback(req, res, url, null, { botGuilds });
      return;
    }

    if (method === 'POST' && pathname === '/auth/key') {
      try {
        const body = await readJsonBody(req);
        const key = asOptionalString(body.apiKey) || '';
        const [botMe, botGuilds] = await Promise.all([
          fetchRestBotMe(),
          fetchRestBotGuilds().catch(() => []),
        ]);
        const authRes = createApiKeyOwnerCookie(req, key, null, {
          botAvatarUrl: botMe?.avatarUrl ?? null,
          botGuilds,
        });
        if (!authRes.ok || !authRes.setCookieHeader) {
          sendJson(res, 401, { ok: false, error: authRes.error });
          return;
        }
        const payload = JSON.stringify({ ok: true });
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Set-Cookie': authRes.setCookieHeader,
          'Content-Length': Buffer.byteLength(payload),
        });
        res.end(payload);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi đăng nhập';
        sendJson(res, 400, { ok: false, error: msg });
      }
      return;
    }

    if ((method === 'GET' || method === 'POST') && pathname === '/auth/logout') {
      handleLogout(req, res);
      return;
    }

    // 4. Các API Bảng Điều Khiển Web (/api/dashboard/*)
    if (pathname === '/api/dashboard/me' && method === 'GET') {
      const session = getSessionFromRequest(req);
      if (!session) {
        sendJson(res, 200, { authenticated: false });
        return;
      }

      const [, botMe, botGuilds] = await Promise.all([
        reloadSettingsFromR2(3_000),
        fetchRestBotMe(),
        fetchRestBotGuilds().catch(() => []),
      ]);

      const botGuildMap = new Map(botGuilds.map((g) => [g.id, g]));
      const activePubIds = new Set(getPublisherTargetGuildIds(botGuilds[0]?.id));

      const mergedMap = new Map(
        session.adminGuilds.map((g) => {
          const joined = botGuildMap.has(g.id);
          return [
            g.id,
            {
              id: g.id,
              name: g.name,
              iconUrl: g.iconUrl,
              owner: g.owner,
              botJoined: joined,
              receiveFromPublisher: joined && activePubIds.has(g.id),
              inviteUrl: buildBotInviteUrl(g.id),
            },
          ];
        }),
      );

      if (session.user.isApiKeyOwner) {
        for (const g of botGuilds) {
          if (!mergedMap.has(g.id)) {
            mergedMap.set(g.id, {
              id: g.id,
              name: g.name,
              iconUrl: g.iconUrl,
              owner: true,
              botJoined: true,
              receiveFromPublisher: activePubIds.has(g.id),
              inviteUrl: buildBotInviteUrl(g.id),
            });
          }
        }
      }

      const guilds = Array.from(mergedMap.values()).sort((a, b) => {
        if (a.botJoined !== b.botJoined) return a.botJoined ? -1 : 1;
        if (a.receiveFromPublisher !== b.receiveFromPublisher) {
          return a.receiveFromPublisher ? -1 : 1;
        }
        return a.name.localeCompare(b.name, 'vi');
      });

      sendJson(res, 200, {
        authenticated: true,
        botReady: Boolean(botMe),
        botTag: botMe?.tag ?? null,
        botAvatarUrl: botMe?.avatarUrl ?? null,
        user: session.user,
        guilds,
      });
      return;
    }

    // 4a. Giám sát sức khỏe hệ thống Hybrid (Vercel + Render 24/7 + Cloudflare R2)
    if (pathname === '/api/dashboard/system' && method === 'GET') {
      const session = getSessionFromRequest(req);
      if (!session) {
        sendJson(res, 401, { ok: false, error: 'Phiên đăng nhập đã hết hạn.' });
        return;
      }
      const forceSyncR2 = url.searchParams.get('sync') === '1';
      const [, botMe] = await Promise.all([
        reloadSettingsFromR2(forceSyncR2 ? 0 : 5_000),
        fetchRestBotMe(),
      ]);
      const snapshot = await buildHybridSystemSnapshot({
        runtime: 'vercel-rest',
        botReady: Boolean(botMe),
        botTag: botMe?.tag ?? null,
      });
      sendJson(res, 200, snapshot);
      return;
    }

    const guildMatch = pathname.match(
      /^\/api\/dashboard\/guilds\/(\d{15,22})(?:\/(publish|progress)(?:\/([^/]+))?)?$/,
    );
    if (guildMatch) {
      const session = getSessionFromRequest(req);
      if (!session) {
        sendJson(res, 401, { ok: false, error: 'Phiên đăng nhập đã hết hạn.' });
        return;
      }

      const targetGuildId = guildMatch[1];
      const subAction = guildMatch[2];
      const subParam = guildMatch[3] ? decodeURIComponent(guildMatch[3]) : undefined;

      // GET /api/dashboard/guilds/:guildId -> Đọc danh sách kênh, vai trò & cấu hình từ R2
      if (!subAction && method === 'GET') {
        const [, detail] = await Promise.all([
          reloadSettingsFromR2(3_000),
          fetchRestGuildDetail(targetGuildId),
        ]);

        if (!detail) {
          sendJson(res, 404, { ok: false, error: 'Bot chưa được mời vào máy chủ này.' });
          return;
        }

        if (!sessionCanManageGuild(session, targetGuildId, detail.guild.ownerId)) {
          sendJson(res, 403, {
            ok: false,
            error: 'Bạn không có quyền Quản lý máy chủ này.',
          });
          return;
        }

        const settings = getGuildSettings(targetGuildId);
        const progressCards = Object.values(settings.progressCards || {}).sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || ''),
        );
        sendJson(res, 200, {
          ok: true,
          guild: {
            id: detail.guild.id,
            name: detail.guild.name,
            iconUrl: detail.guild.iconUrl,
          },
          channels: detail.channels,
          roles: detail.roles,
          settings,
          progressCards,
          isDefaultPublisher: settings.receiveFromPublisher,
          incidents: getGuildIncidents(targetGuildId),
        });
        return;
      }

      // Kiểm tra quyền quản lý trước khi PUT hoặc POST
      if (!sessionCanManageGuild(session, targetGuildId)) {
        const detail = await fetchRestGuildDetail(targetGuildId);
        if (!detail || !sessionCanManageGuild(session, targetGuildId, detail.guild.ownerId)) {
          sendJson(res, 403, {
            ok: false,
            error: 'Bạn không có quyền Quản lý máy chủ này.',
          });
          return;
        }
      }

      // PUT /api/dashboard/guilds/:guildId -> Lưu nóng cấu hình lên Cloudflare R2 ngay lập tức
      if (!subAction && method === 'PUT') {
        try {
          const [body] = await Promise.all([readJsonBody(req), reloadSettingsFromR2(0)]);
          const rawSettings =
            body.settings && typeof body.settings === 'object'
              ? (body.settings as Partial<GuildSettings>)
              : {};
          if (!session.user.isApiKeyOwner && /^\d{15,22}$/.test(session.user.id)) {
            rawSettings.approverUserId = session.user.id;
          }
          const makeDefault = asOptionalBoolean(body.makeDefaultPublisher);

          const updated = updateGuildSettings(targetGuildId, rawSettings, makeDefault);
          await flushSettingsPersist();

          sendJson(res, 200, {
            ok: true,
            settings: updated,
            isDefaultPublisher: updated.receiveFromPublisher,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Lỗi cập nhật cấu hình';
          sendJson(res, 400, { ok: false, error: msg });
        }
        return;
      }

      // POST /api/dashboard/guilds/:guildId/progress -> Tạo mới hoặc cập nhật % thẻ tiến độ trực tiếp
      if (subAction === 'progress' && !subParam && method === 'POST') {
        try {
          const [body] = await Promise.all([readJsonBody(req), reloadSettingsFromR2(0)]);
          const rawPct = Number(body.progress ?? 50);
          const result = await publishTranslationProgressRest({
            guildId: targetGuildId,
            gameId: asOptionalString(body.gameId) || asOptionalString(body.key),
            steamInput: asOptionalString(body.steamInput) || asOptionalString(body.steam),
            gameName: asOptionalString(body.gameName),
            coverImageUrl: asOptionalString(body.coverImageUrl),
            progress: Number.isNaN(rawPct) ? 50 : rawPct,
            expectedRelease: asOptionalString(body.expectedRelease),
            translator: asOptionalString(body.translator),
            notes: asOptionalString(body.notes),
            pingEveryone: asOptionalBoolean(body.pingEveryone),
          });
          const refreshed = getGuildSettings(targetGuildId);
          const progressCards = Object.values(refreshed.progressCards || {}).sort((a, b) =>
            (b.updatedAt || '').localeCompare(a.updatedAt || ''),
          );
          sendJson(res, 200, { ok: true, ...result, progressCards });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Lỗi cập nhật thẻ tiến độ';
          sendJson(res, 400, { ok: false, error: msg });
        }
        return;
      }

      // DELETE /api/dashboard/guilds/:guildId/progress/:key -> Xóa thẻ tiến độ trên Discord & R2
      if (subAction === 'progress' && subParam && method === 'DELETE') {
        try {
          await reloadSettingsFromR2(0);
          const settings = getGuildSettings(targetGuildId);
          const existing = settings.progressCards?.[subParam];
          const result = await publishTranslationProgressRest({
            guildId: targetGuildId,
            gameId: subParam,
            steamInput: existing?.steamAppId,
            gameName: existing?.gameName,
            progress: 0,
            action: 'remove',
          });
          const refreshed = getGuildSettings(targetGuildId);
          const progressCards = Object.values(refreshed.progressCards || {}).sort((a, b) =>
            (b.updatedAt || '').localeCompare(a.updatedAt || ''),
          );
          sendJson(res, 200, { ok: true, ...result, progressCards });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Lỗi xóa thẻ tiến độ';
          sendJson(res, 400, { ok: false, error: msg });
        }
        return;
      }

      // POST /api/dashboard/guilds/:guildId/publish -> Đăng thủ công trực tiếp từ Web Dashboard
      if (subAction === 'publish' && method === 'POST') {
        try {
          const [body] = await Promise.all([readJsonBody(req), reloadSettingsFromR2(0)]);
          const pubType = asOptionalString(body.type) || 'new';
          const steamRaw = asOptionalString(body.steam) || '';

          if (pubType === 'update') {
            const games = extractSteamInputsFromText(steamRaw).map((item, idx) => ({
              ...item,
              buildId: idx === 0 ? asOptionalString(body.buildId) : undefined,
              version: idx === 0 ? asOptionalString(body.version) : undefined,
              releaseNotes: idx === 0 ? asOptionalString(body.notes) : undefined,
            }));
            const result = await publishUpdateTranslationRest({
              guildId: targetGuildId,
              games,
              translator: asOptionalString(body.translator),
              pingEveryone: asOptionalBoolean(body.pingEveryone),
            });
            sendJson(res, 200, { ok: true, ...result });
            return;
          }

          if (pubType === 'progress') {
            const rawPct = Number(body.progress ?? 50);
            const result = await publishTranslationProgressRest({
              guildId: targetGuildId,
              steamInput: steamRaw,
              gameName: asOptionalString(body.gameName),
              coverImageUrl: asOptionalString(body.coverImageUrl),
              progress: Number.isNaN(rawPct) ? 50 : rawPct,
              expectedRelease: asOptionalString(body.expectedRelease),
              translator: asOptionalString(body.translator),
              notes: asOptionalString(body.notes),
              pingEveryone: asOptionalBoolean(body.pingEveryone),
            });
            sendJson(res, 200, { ok: true, ...result });
            return;
          }

          if (pubType === 'maintenance') {
            const result = await publishMaintenanceNoticeRest({
              guildId: targetGuildId,
              title: asOptionalString(body.title),
              subtitle: asOptionalString(body.subtitle),
              description: asOptionalString(body.description),
              startTime: asOptionalString(body.startTime),
              endTime: asOptionalString(body.endTime),
              pingEveryone: asOptionalBoolean(body.pingEveryone),
            });
            sendJson(res, 200, { ok: true, ...result });
            return;
          }

          const result = await publishNewTranslationRest({
            guildId: targetGuildId,
            steamInput: steamRaw,
            gameName: asOptionalString(body.gameName),
            coverImageUrl: asOptionalString(body.coverImageUrl),
            buildId: asOptionalString(body.buildId),
            version: asOptionalString(body.version),
            translator: asOptionalString(body.translator),
            notes: asOptionalString(body.notes),
            webUrl: asOptionalString(body.webUrl),
            pingEveryone: asOptionalBoolean(body.pingEveryone),
          });
          sendJson(res, 200, { ok: true, ...result });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Lỗi đăng bản tin';
          sendJson(res, 400, { ok: false, error: msg });
        }
        return;
      }
    }

    // 5. Các endpoint dành riêng cho Team102_Publisher.exe (xác thực qua x-api-key)
    const authResult = isPublisherAuthorized(req);
    if (!authResult.ok) {
      sendJson(res, 401, { ok: false, error: authResult.error });
      return;
    }

    const skipDedupe = url.searchParams.get('force') === '1';

    if (method === 'POST' && pathname === '/api/publish/new') {
      const [body] = await Promise.all([readJsonBody(req), reloadSettingsFromR2(0)]);
      const steamInput =
        asOptionalString(body.steamUrl) ||
        asOptionalString(body.steamAppId) ||
        asOptionalString(body.steam);
      const gameId = asOptionalString(body.gameId);
      const gameName = asOptionalString(body.gameName);
      if (!steamInput && !gameName) {
        throw new Error('Thiếu tên game hoặc mã Steam App ID.');
      }

      const explicitGuild = asOptionalString(body.guildId);
      const targetGuilds = explicitGuild
        ? [explicitGuild]
        : getPublisherTargetGuildIds();

      if (targetGuilds.length === 0) {
        throw new Error(
          'Chưa có máy chủ nào bật "Nhận bài từ Team102_Publisher.exe". Hãy bật công tắc này trong trang Web Quản Trị.',
        );
      }

      const overrideChNew = asOptionalString(body.channelId);
      if (
        !overrideChNew &&
        !targetGuilds.some((gid) => Boolean(getGuildSettings(gid).newChannelId))
      ) {
        throw new Error(
          'Máy chủ nhận bài chưa chọn kênh Việt hóa mới (/new). Hãy chọn kênh trên trang Web Quản Trị hoặc dùng /setup.',
        );
      }

      const dedupeKey = buildFingerprint([
        'new',
        explicitGuild,
        gameId || steamInput || gameName,
        asOptionalString(body.version) || asOptionalString(body.buildId),
      ]);
      pruneOldFingerprints();
      if (!skipDedupe && (recentPublishFingerprints.get(dedupeKey) ?? 0) > Date.now()) {
        sendJson(res, 200, { ok: true, deduplicated: true });
        return;
      }
      recentPublishFingerprints.set(dedupeKey, Date.now() + PUBLISH_DEDUPE_TTL_MS);

      try {
        const payloadTemplate = {
          gameId,
          steamInput,
          gameName,
          coverImageUrl: asOptionalString(body.coverImageUrl),
          buildId: asOptionalString(body.buildId),
          version: asOptionalString(body.version),
          translator: asOptionalString(body.translator),
          notes: asOptionalString(body.notes),
          webUrl: asOptionalString(body.webUrl),
          pingEveryone: asOptionalBoolean(body.pingEveryone),
          channelIdOverride: overrideChNew,
        };

        const outcomes = await Promise.allSettled(
          targetGuilds.map((gid) =>
            publishNewTranslationRest({ guildId: gid, ...payloadTemplate }),
          ),
        );
        const fulfilled = outcomes.filter(
          (o): o is PromiseFulfilledResult<Awaited<ReturnType<typeof publishNewTranslationRest>>> =>
            o.status === 'fulfilled',
        );
        if (fulfilled.length === 0) {
          recentPublishFingerprints.delete(dedupeKey);
          const firstErr =
            outcomes[0]?.status === 'rejected'
              ? String(outcomes[0].reason?.message || outcomes[0].reason)
              : 'Không thể gửi bài Việt hóa mới';
          throw new Error(firstErr);
        }

        sendJson(res, 200, {
          ok: true,
          ...fulfilled[0].value,
          publishedCount: fulfilled.length,
        });
      } catch (err) {
        recentPublishFingerprints.delete(dedupeKey);
        throw err;
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/publish/update') {
      const [body] = await Promise.all([readJsonBody(req), reloadSettingsFromR2(0)]);
      let games: UpdateGameItemInput[] = [];

      if (Array.isArray(body.games)) {
        for (const entry of body.games) {
          if (typeof entry === 'string' && entry.trim()) {
            games.push({ steamInput: entry.trim() });
          } else if (entry && typeof entry === 'object') {
            const obj = entry as Record<string, unknown>;
            const steam =
              asOptionalString(obj.steamUrl) ||
              asOptionalString(obj.steamAppId) ||
              asOptionalString(obj.steam);
            const gName = asOptionalString(obj.gameName);
            if (steam || gName) {
              games.push({
                steamInput: steam,
                gameName: gName,
                coverImageUrl: asOptionalString(obj.coverImageUrl),
                buildId: asOptionalString(obj.buildId),
                version: asOptionalString(obj.version),
                releaseNotes: asOptionalString(obj.releaseNotes),
              });
            }
          }
        }
      } else {
        const singleSteam =
          asOptionalString(body.steamUrl) ||
          asOptionalString(body.steamAppId) ||
          asOptionalString(body.steam);
        if (singleSteam) {
          games = extractSteamInputsFromText(singleSteam).map((item) => ({
            ...item,
            buildId: asOptionalString(body.buildId),
          }));
        }
      }

      if (games.length === 0) {
        throw new Error('Danh sách game cập nhật không được để trống.');
      }

      const explicitGuild = asOptionalString(body.guildId);
      const targetGuilds = explicitGuild
        ? [explicitGuild]
        : getPublisherTargetGuildIds();

      if (targetGuilds.length === 0) {
        throw new Error(
          'Chưa có máy chủ nào bật "Nhận bài từ Team102_Publisher.exe". Hãy bật công tắc này trong trang Web Quản Trị.',
        );
      }

      const overrideChUpd = asOptionalString(body.channelId);
      if (
        !overrideChUpd &&
        !targetGuilds.some((gid) => {
          const gs = getGuildSettings(gid);
          return Boolean(gs.updateChannelId || gs.newChannelId);
        })
      ) {
        throw new Error(
          'Máy chủ nhận bài chưa chọn kênh Cập nhật (/update). Hãy chọn kênh trên trang Web Quản Trị hoặc dùng /setup.',
        );
      }

      const gameSig = games
        .map((g) => `${g.steamInput || g.gameName || ''}:${g.version || g.buildId || ''}`)
        .join(',');
      const dedupeKey = buildFingerprint(['update', explicitGuild, gameSig]);
      pruneOldFingerprints();
      if (!skipDedupe && (recentPublishFingerprints.get(dedupeKey) ?? 0) > Date.now()) {
        sendJson(res, 200, { ok: true, deduplicated: true });
        return;
      }
      recentPublishFingerprints.set(dedupeKey, Date.now() + PUBLISH_DEDUPE_TTL_MS);

      try {
        const updTemplate = {
          games,
          translator: asOptionalString(body.translator),
          webUrl: asOptionalString(body.webUrl),
          pingEveryone: asOptionalBoolean(body.pingEveryone),
          channelIdOverride: overrideChUpd,
        };

        const outcomes = await Promise.allSettled(
          targetGuilds.map((gid) =>
            publishUpdateTranslationRest({ guildId: gid, ...updTemplate }),
          ),
        );
        const fulfilled = outcomes.filter(
          (
            o,
          ): o is PromiseFulfilledResult<Awaited<ReturnType<typeof publishUpdateTranslationRest>>> =>
            o.status === 'fulfilled',
        );
        if (fulfilled.length === 0) {
          recentPublishFingerprints.delete(dedupeKey);
          const firstErr =
            outcomes[0]?.status === 'rejected'
              ? String(outcomes[0].reason?.message || outcomes[0].reason)
              : 'Không thể gửi bài cập nhật';
          throw new Error(firstErr);
        }

        sendJson(res, 200, {
          ok: true,
          ...fulfilled[0].value,
          publishedCount: fulfilled.length,
        });
      } catch (err) {
        recentPublishFingerprints.delete(dedupeKey);
        throw err;
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/publish/progress') {
      const [body] = await Promise.all([readJsonBody(req), reloadSettingsFromR2(0)]);
      const steamInput =
        asOptionalString(body.steamUrl) ||
        asOptionalString(body.steamAppId) ||
        asOptionalString(body.steam);
      const gameId = asOptionalString(body.gameId);
      const gameName = asOptionalString(body.gameName);
      const rawProgress = Number(body.progress ?? 50);
      const progress = Number.isNaN(rawProgress) ? 50 : rawProgress;
      const actionRaw = asOptionalString(body.action);
      const action: 'upsert' | 'remove' = actionRaw === 'remove' ? 'remove' : 'upsert';

      if (action !== 'remove' && !steamInput && !gameName) {
        throw new Error('Thiếu tên game hoặc mã Steam App ID.');
      }

      const explicitGuild = asOptionalString(body.guildId);
      const targetGuilds = explicitGuild
        ? [explicitGuild]
        : getPublisherTargetGuildIds();

      if (targetGuilds.length === 0) {
        throw new Error(
          'Chưa có máy chủ nào bật "Nhận bài từ Team102_Publisher.exe". Hãy bật công tắc này trong trang Web Quản Trị.',
        );
      }

      const overrideChProg = asOptionalString(body.channelId);
      if (
        action !== 'remove' &&
        !overrideChProg &&
        !targetGuilds.some((gid) => Boolean(getGuildSettings(gid).progressChannelId))
      ) {
        throw new Error(
          'Máy chủ nhận bài chưa chọn kênh Tiến độ Việt hóa (/tien-do). Hãy chọn kênh trên trang Web Quản Trị hoặc dùng /setup.',
        );
      }

      const expectedRelease = asOptionalString(body.expectedRelease);
      const dedupeKey = buildFingerprint([
        'progress',
        action,
        explicitGuild,
        gameId || steamInput || gameName,
        progress,
        expectedRelease,
      ]);
      pruneOldFingerprints();
      if (!skipDedupe && (recentPublishFingerprints.get(dedupeKey) ?? 0) > Date.now()) {
        sendJson(res, 200, { ok: true, deduplicated: true });
        return;
      }
      recentPublishFingerprints.set(dedupeKey, Date.now() + PUBLISH_DEDUPE_TTL_MS);

      try {
        const progTemplate = {
          gameId,
          steamInput,
          gameName,
          coverImageUrl: asOptionalString(body.coverImageUrl),
          progress,
          expectedRelease,
          translator: asOptionalString(body.translator),
          notes: asOptionalString(body.notes),
          pingEveryone: asOptionalBoolean(body.pingEveryone),
          channelIdOverride: overrideChProg,
          action,
        };

        const outcomes = await Promise.allSettled(
          targetGuilds.map((gid) =>
            publishTranslationProgressRest({ guildId: gid, ...progTemplate }),
          ),
        );
        const fulfilled = outcomes.filter(
          (
            o,
          ): o is PromiseFulfilledResult<
            Awaited<ReturnType<typeof publishTranslationProgressRest>>
          > => o.status === 'fulfilled',
        );
        if (fulfilled.length === 0) {
          recentPublishFingerprints.delete(dedupeKey);
          const firstErr =
            outcomes[0]?.status === 'rejected'
              ? String(outcomes[0].reason?.message || outcomes[0].reason)
              : 'Không thể đồng bộ thẻ tiến độ Việt hóa';
          throw new Error(firstErr);
        }

        sendJson(res, 200, {
          ok: true,
          ...fulfilled[0].value,
          publishedCount: fulfilled.length,
        });
      } catch (err) {
        recentPublishFingerprints.delete(dedupeKey);
        throw err;
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/publish/maintenance') {
      const [body] = await Promise.all([readJsonBody(req), reloadSettingsFromR2(0)]);
      const explicitGuild = asOptionalString(body.guildId);
      const targetGuilds = explicitGuild
        ? [explicitGuild]
        : getPublisherTargetGuildIds();
      if (targetGuilds.length === 0) {
        throw new Error('Chưa có máy chủ Discord mục tiêu.');
      }
      const outcomes = await Promise.allSettled(
        targetGuilds.map((gid) =>
          publishMaintenanceNoticeRest({
            guildId: gid,
            channelIdOverride: asOptionalString(body.channelId),
            title: asOptionalString(body.title),
            subtitle: asOptionalString(body.subtitle),
            description: asOptionalString(body.description),
            startTime: asOptionalString(body.startTime),
            endTime: asOptionalString(body.endTime),
            pingEveryone: asOptionalBoolean(body.pingEveryone),
          }),
        ),
      );
      const fulfilled = outcomes.filter(
        (
          o,
        ): o is PromiseFulfilledResult<Awaited<ReturnType<typeof publishMaintenanceNoticeRest>>> =>
          o.status === 'fulfilled',
      );
      if (fulfilled.length === 0) {
        const firstErr =
          outcomes[0]?.status === 'rejected'
            ? String(outcomes[0].reason?.message || outcomes[0].reason)
            : 'Không thể gửi thông báo bảo trì';
        throw new Error(firstErr);
      }
      sendJson(res, 200, {
        ok: true,
        ...fulfilled[0].value,
        publishedCount: fulfilled.length,
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/publish/reset-queue') {
      recentPublishFingerprints.clear();
      sendJson(res, 200, { ok: true, clearedJobs: 0 });
      return;
    }

    sendJson(res, 404, {
      ok: false,
      error: `Không tìm thấy đường dẫn ${method} ${pathname}`,
    });
  } catch (error) {
    console.error('[VercelAPI] Lỗi xử lý request:', error);
    const message = error instanceof Error ? error.message : 'Lỗi xử lý nội bộ';
    sendJson(res, 400, { ok: false, error: message });
  }
}
