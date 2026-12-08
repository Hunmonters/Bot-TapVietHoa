import crypto from 'node:crypto';
import http, { IncomingMessage, Server, ServerResponse } from 'node:http';
import { ChannelType, Client } from 'discord.js';
import { config } from '../config.js';
import {
  buildBotInviteUrl,
  createApiKeyOwnerCookie,
  DashboardSession,
  getSessionFromRequest,
  handleBotInviteRedirect,
  handleDiscordLoginRedirect,
  handleDiscordOAuthCallback,
  handleLogout,
} from './auth.js';
import {
  extractSteamInputsFromText,
  publishMaintenanceNotice,
  publishNewTranslation,
  publishTranslationProgress,
  publishUpdateTranslation,
  UpdateGameItemInput,
} from '../services/publisher.js';
import {
  buildHybridSystemSnapshot,
  renderLivePreviewFromBody,
} from './studioHelpers.js';
import { fetchSteamGameInfo } from '../services/steam.js';
import {
  isCardWorkerActive,
  renderMaintenanceCard,
  renderNewTranslationCard,
  renderProgressCard,
  renderUpdateTranslationCard,
} from '../services/cardRenderer.js';
import {
  getGuildIncidents,
  getGuildSettings,
  getPublisherTargetGuildIds,
  GuildSettings,
  reloadSettingsFromR2,
  updateGuildSettings,
} from '../services/settingsStore.js';
import { renderDashboardHtml } from '../web/dashboardHtml.js';

const MAX_BODY_BYTES = 1_048_576; // 1 MB
const previewCardCache = new Map<string, { buf: Buffer; expiresAt: number }>();

const PUBLISH_DEDUPE_TTL_MS = 5 * 60 * 1000; // Chống gửi trùng trong 5 phút
const PUBLISH_JOB_TIMEOUT_MS = 40_000; // Cắt cứng sau 40s để tuyệt đối không bao giờ treo chết hàng đợi
const recentPublishFingerprints = new Map<string, number>();

interface QueuedPublishJob {
  id: string;
  dedupeKey: string;
  label: string;
  run: (activeBot: Client) => Promise<void>;
}

const publishJobQueue: QueuedPublishJob[] = [];
let publishQueueRunning = false;
let lastQueueStatus = 'idle';

function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Quá thời gian xử lý (${Math.round(timeoutMs / 1000)}s) cho "${label}"`));
    }, timeoutMs);
    timer.unref();
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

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

async function waitForBotClientReady(
  getClient: () => Client | null,
  maxWaitMs: number,
): Promise<Client | null> {
  let c = getClient();
  if (c?.isReady()) return c;
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 500));
    c = getClient();
    if (c?.isReady()) return c;
  }
  return c?.isReady() ? c : null;
}

async function drainPublishQueue(getClient: () => Client | null): Promise<void> {
  if (publishQueueRunning) return;
  publishQueueRunning = true;
  try {
    while (publishJobQueue.length > 0) {
      const job = publishJobQueue.shift()!;
      lastQueueStatus = `running:${job.label}`;
      const bot = await waitForBotClientReady(getClient, 90_000);
      if (!bot) {
        console.error(`❌ [PublishQueue] Bỏ qua "${job.label}" vì Bot chưa sẵn sàng sau 90s.`);
        lastQueueStatus = `failed:${job.label}:bot_not_ready`;
        continue;
      }

      let succeeded = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await runWithTimeout(job.run(bot), PUBLISH_JOB_TIMEOUT_MS, job.label);
          console.log(`✅ [PublishQueue] Đã gửi thành công "${job.label}" (Job ${job.id}).`);
          lastQueueStatus = `done:${job.label}`;
          succeeded = true;
          break;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(
            `⚠️ [PublishQueue] Lần #${attempt} lỗi khi gửi "${job.label}": ${msg}`,
          );
          if (attempt < 3) {
            const backoffMs = msg.includes('429') ? 20_000 : 8_000 * attempt;
            await new Promise((r) => setTimeout(r, backoffMs));
          } else {
            lastQueueStatus = `failed:${job.label}:${msg.slice(0, 80)}`;
          }
        }
      }

      if (!succeeded) {
        // Giải phóng dấu vân tay chống trùng để quản trị viên có thể thử gửi lại ngay khi hết lỗi
        recentPublishFingerprints.delete(job.dedupeKey);
        console.error(`❌ [PublishQueue] Thất bại sau 3 lần thử cho "${job.label}".`);
      }
    }
  } finally {
    publishQueueRunning = false;
    if (publishJobQueue.length > 0) {
      void drainPublishQueue(getClient);
    }
  }
}

function enqueuePublishJob(
  getClient: () => Client | null,
  dedupeKey: string,
  label: string,
  run: (activeBot: Client) => Promise<void>,
): { deduplicated: boolean; jobId: string } {
  pruneOldFingerprints();
  const existingExp = recentPublishFingerprints.get(dedupeKey);
  if (existingExp && existingExp > Date.now()) {
    console.log(`🛡️ [PublishQueue] Đã chặn gửi trùng trong 5 phút: ${label}`);
    return { deduplicated: true, jobId: '' };
  }

  recentPublishFingerprints.set(dedupeKey, Date.now() + PUBLISH_DEDUPE_TTL_MS);
  const jobId = crypto.randomBytes(4).toString('hex');
  publishJobQueue.push({ id: jobId, dedupeKey, label, run });
  void drainPublishQueue(getClient);
  return { deduplicated: false, jobId };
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
      error:
        'Chưa cấu hình PUBLISHER_API_KEY an toàn trong file .env trên Bot Discord.',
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

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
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
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        if (!raw) {
          resolve({});
          return;
        }
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('Body phải là một JSON Object.'));
          return;
        }
        resolve(parsed as Record<string, unknown>);
      } catch {
        reject(new Error('Định dạng JSON không hợp lệ.'));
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

function userCanManageGuild(
  session: DashboardSession,
  client: Client | null,
  guildId: string,
): boolean {
  if (session.user.isApiKeyOwner) {
    return true;
  }
  if (session.adminGuilds.some((g) => g.id === guildId)) {
    return true;
  }
  const cachedGuild = client?.guilds.cache.get(guildId);
  if (cachedGuild && cachedGuild.ownerId === session.user.id) {
    return true;
  }
  return false;
}

export function startPublisherApiServer(
  getClient: () => Client | null,
  getLoginDiag?: () => { attempts: number; lastError: string },
): Server {
  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const client = getClient();

    // 1. Health check cho UptimeRobot / cron-job.org (HEAD /, GET/HEAD /api/health)
    if (
      (method === 'HEAD' && (url.pathname === '/' || url.pathname === '/api/health')) ||
      (method === 'GET' && url.pathname === '/api/health')
    ) {
      if (method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end();
        return;
      }
      const diag = getLoginDiag ? getLoginDiag() : { attempts: 0, lastError: '' };
      sendJson(res, 200, {
        ok: true,
        botReady: Boolean(client?.isReady()),
        botTag: client?.user?.tag ?? null,
        loginAttempts: diag.attempts,
        lastLoginError: diag.lastError || undefined,
        workerActive: isCardWorkerActive(),
        memoryRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
        publishQueuePending: publishJobQueue.length,
        publishQueueStatus: lastQueueStatus,
      });
      return;
    }

    // 2. Trang giao diện Web Quản Trị tại đường dẫn gốc GET /
    if (method === 'GET' && url.pathname === '/') {
      sendHtml(
        res,
        200,
        renderDashboardHtml({
          botName: client?.user?.username || 'Tạp Việt Hóa',
          botTag: client?.user?.tag || 'Tạp Việt Hóa',
          botAvatarUrl: client?.user?.displayAvatarURL({ size: 128 }) || null,
        }),
      );
      return;
    }

    // 2b. Ảnh xem trước trực tiếp 4 thẻ Banner PNG cho Web Dashboard
    if (method === 'GET' && url.pathname === '/api/preview/card') {
      try {
        const cardType = (url.searchParams.get('type') || 'new').trim().toLowerCase();
        const png = await getSamplePreviewCardPng(cardType);
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=1800',
          'Content-Length': png.length,
        });
        res.end(png);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi vẽ ảnh xem trước';
        sendJson(res, 500, { ok: false, error: msg });
      }
      return;
    }

    // 2c. Live Card Studio & Steam Lookup cho trang Web Quản Trị
    if (method === 'POST' && url.pathname === '/api/preview/render') {
      const session = getSessionFromRequest(req);
      if (!session) {
        sendJson(res, 401, { ok: false, error: 'Phiên đăng nhập đã hết hạn.' });
        return;
      }
      try {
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
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi vẽ ảnh xem trước';
        sendJson(res, 400, { ok: false, error: msg });
      }
      return;
    }

    if (method === 'GET' && url.pathname === '/api/steam/lookup') {
      const session = getSessionFromRequest(req);
      if (!session) {
        sendJson(res, 401, { ok: false, error: 'Phiên đăng nhập đã hết hạn.' });
        return;
      }
      try {
        const q = url.searchParams.get('q')?.trim() || '';
        if (!q) throw new Error('Vui lòng nhập link Steam hoặc mã App ID.');
        const info = await fetchSteamGameInfo(q);
        sendJson(res, 200, { ok: true, ...info });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không tra cứu được Steam';
        sendJson(res, 400, { ok: false, error: msg });
      }
      return;
    }

    // 3. Luồng Đăng nhập & Mời Bot qua Discord OAuth2 (hỗ trợ cả Requires OAuth2 Code Grant)
    if (method === 'GET' && url.pathname === '/auth/discord') {
      handleDiscordLoginRedirect(req, res);
      return;
    }

    if (method === 'GET' && url.pathname === '/auth/invite') {
      handleBotInviteRedirect(req, res, url);
      return;
    }

    if (method === 'GET' && url.pathname === '/auth/discord/callback') {
      await handleDiscordOAuthCallback(req, res, url, client);
      return;
    }

    if (method === 'POST' && url.pathname === '/auth/key') {
      try {
        const body = await readJsonBody(req);
        const key = asOptionalString(body.apiKey) || '';
        const authRes = createApiKeyOwnerCookie(req, key, client);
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

    if ((method === 'GET' || method === 'POST') && url.pathname === '/auth/logout') {
      handleLogout(req, res);
      return;
    }

    // 4. Các API của Bảng Điều Khiển Web (/api/dashboard/*)
    if (url.pathname === '/api/dashboard/me' && method === 'GET') {
      const session = getSessionFromRequest(req);
      if (!session) {
        sendJson(res, 200, { authenticated: false });
        return;
      }

      const activePubIds = new Set(
        getPublisherTargetGuildIds(client?.guilds.cache.first()?.id),
      );
      const mergedMap = new Map(
        session.adminGuilds.map((g) => {
          const joined = Boolean(client?.guilds.cache.has(g.id));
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

      // Bổ sung máy chủ Bot đang tham gia mà user là Chủ sở hữu (hoặc đăng nhập bằng khóa Admin)
      if (client?.isReady()) {
        for (const g of client.guilds.cache.values()) {
          if (
            (session.user.isApiKeyOwner || g.ownerId === session.user.id) &&
            !mergedMap.has(g.id)
          ) {
            mergedMap.set(g.id, {
              id: g.id,
              name: g.name,
              iconUrl: g.iconURL({ size: 128 }),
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
        botReady: Boolean(client?.isReady()),
        botTag: client?.user?.tag ?? null,
        botAvatarUrl: client?.user?.displayAvatarURL({ size: 128 }) ?? null,
        user: session.user,
        guilds,
      });
      return;
    }

    if (url.pathname === '/api/dashboard/system' && method === 'GET') {
      const session = getSessionFromRequest(req);
      if (!session) {
        sendJson(res, 401, { ok: false, error: 'Phiên đăng nhập đã hết hạn.' });
        return;
      }
      if (url.searchParams.get('sync') === '1') {
        await reloadSettingsFromR2(0);
      }
      const snapshot = await buildHybridSystemSnapshot({
        runtime: 'render-ws',
        botReady: Boolean(client?.isReady()),
        botTag: client?.user?.tag ?? null,
        publishQueuePending: publishJobQueue.length,
        publishQueueStatus: lastQueueStatus,
      });
      sendJson(res, 200, snapshot);
      return;
    }

    const guildMatch = url.pathname.match(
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

      if (!userCanManageGuild(session, client, targetGuildId)) {
        sendJson(res, 403, {
          ok: false,
          error: 'Bạn không có quyền Quản lý máy chủ này.',
        });
        return;
      }

      if (!client?.isReady()) {
        sendJson(res, 503, { ok: false, error: 'Bot đang khởi động, vui lòng thử lại.' });
        return;
      }

      const guild = client.guilds.cache.get(targetGuildId);
      if (!guild) {
        sendJson(res, 404, {
          ok: false,
          error: 'Bot chưa được mời vào máy chủ này.',
        });
        return;
      }

      // GET /api/dashboard/guilds/:guildId -> Đọc danh sách kênh, vai trò, cấu hình nóng & lịch sử chặn spam
      if (!subAction && method === 'GET') {
        await guild.channels.fetch().catch(() => null);
        await guild.roles.fetch().catch(() => null);

        const channels = guild.channels.cache
          .filter(
            (c) =>
              c.type === ChannelType.GuildText ||
              c.type === ChannelType.GuildAnnouncement,
          )
          .sort((a, b) => a.rawPosition - b.rawPosition)
          .map((c) => ({
            id: c.id,
            name: c.name,
            type: c.type,
          }));

        const roles = guild.roles.cache
          .filter((r) => !r.managed && r.id !== guild.id)
          .sort((a, b) => b.position - a.position)
          .map((r) => ({
            id: r.id,
            name: r.name,
          }));

        const settings = getGuildSettings(targetGuildId);
        const progressCards = Object.values(settings.progressCards || {}).sort((a, b) =>
          (b.updatedAt || '').localeCompare(a.updatedAt || ''),
        );

        sendJson(res, 200, {
          ok: true,
          guild: {
            id: guild.id,
            name: guild.name,
            iconUrl: guild.iconURL({ size: 128 }),
          },
          channels,
          roles,
          settings,
          progressCards,
          isDefaultPublisher: settings.receiveFromPublisher,
          incidents: getGuildIncidents(targetGuildId),
        });
        return;
      }

      // PUT /api/dashboard/guilds/:guildId -> Lưu nóng cấu hình ngay lập tức
      if (!subAction && method === 'PUT') {
        try {
          const body = await readJsonBody(req);
          const rawSettings =
            body.settings && typeof body.settings === 'object'
              ? (body.settings as Partial<GuildSettings>)
              : {};
          if (!session.user.isApiKeyOwner && /^\d{15,22}$/.test(session.user.id)) {
            rawSettings.approverUserId = session.user.id;
          }
          const makeDefault = asOptionalBoolean(body.makeDefaultPublisher);

          const updated = updateGuildSettings(targetGuildId, rawSettings, makeDefault);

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

      if (subAction === 'progress' && !subParam && method === 'POST') {
        try {
          const body = await readJsonBody(req);
          const rawPct = Number(body.progress ?? 50);
          const result = await publishTranslationProgress(client, {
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

      if (subAction === 'progress' && subParam && method === 'DELETE') {
        try {
          const settings = getGuildSettings(targetGuildId);
          const existing = settings.progressCards?.[subParam];
          const result = await publishTranslationProgress(client, {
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
          const body = await readJsonBody(req);
          const pubType = asOptionalString(body.type) || 'new';
          const steamRaw = asOptionalString(body.steam) || '';

          if (pubType === 'update') {
            const games = extractSteamInputsFromText(steamRaw).map((item, idx) => ({
              ...item,
              buildId: idx === 0 ? asOptionalString(body.buildId) : undefined,
              version: idx === 0 ? asOptionalString(body.version) : undefined,
              releaseNotes: idx === 0 ? asOptionalString(body.notes) : undefined,
            }));
            const result = await publishUpdateTranslation(client, {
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
            const result = await publishTranslationProgress(client, {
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
            const result = await publishMaintenanceNotice(client, {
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

          const result = await publishNewTranslation(client, {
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

    // 5. Các endpoint dành riêng cho phần mềm Team102_Publisher.exe (xác thực qua x-api-key)
    const authResult = isPublisherAuthorized(req);
    if (!authResult.ok) {
      sendJson(res, 401, { ok: false, error: authResult.error });
      return;
    }

    const forceSync = url.searchParams.get('sync') === '1';

    try {
      if (method === 'POST' && url.pathname === '/api/publish/new') {
        const body = await readJsonBody(req);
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
        const fallbackGuildId = getClient()?.guilds.cache.first()?.id;
        const configuredTargets = explicitGuild
          ? [explicitGuild]
          : getPublisherTargetGuildIds(fallbackGuildId);

        if (configuredTargets.length === 0) {
          throw new Error(
            'Chưa có máy chủ nào bật "Nhận bài từ Team102_Publisher.exe". Hãy bật công tắc này trong trang Web Quản Trị.',
          );
        }

        const overrideChNew = asOptionalString(body.channelId);
        if (
          !overrideChNew &&
          !configuredTargets.some((gid) => Boolean(getGuildSettings(gid).newChannelId))
        ) {
          throw new Error(
            'Máy chủ nhận bài chưa chọn kênh Việt hóa mới (/new). Hãy chọn kênh trên trang Web Quản Trị hoặc dùng /setup.',
          );
        }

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
          channelIdOverride: asOptionalString(body.channelId),
        };

        const runNew = async (activeBot: Client) => {
          const targetGuilds = explicitGuild
            ? [explicitGuild]
            : getPublisherTargetGuildIds(activeBot.guilds.cache.first()?.id).filter((id) =>
                activeBot.guilds.cache.has(id),
              );
          if (targetGuilds.length === 0) {
            throw new Error('Không tìm thấy máy chủ Discord mục tiêu.');
          }
          const outcomes = await Promise.allSettled(
            targetGuilds.map((gid) =>
              publishNewTranslation(activeBot, { guildId: gid, ...payloadTemplate }),
            ),
          );
          const fulfilled = outcomes.filter(
            (o): o is PromiseFulfilledResult<Awaited<ReturnType<typeof publishNewTranslation>>> =>
              o.status === 'fulfilled',
          );
          if (fulfilled.length === 0) {
            const firstErr =
              outcomes[0]?.status === 'rejected'
                ? String(outcomes[0].reason?.message || outcomes[0].reason)
                : 'Không thể gửi bài';
            throw new Error(firstErr);
          }
          return fulfilled;
        };

        if (forceSync) {
          const activeBot = await waitForBotClientReady(getClient, 25_000);
          if (!activeBot) {
            sendJson(res, 503, { ok: false, error: 'Bot Discord đang khởi động.' });
            return;
          }
          const fulfilled = await runNew(activeBot);
          sendJson(res, 200, { ok: true, ...fulfilled[0].value, publishedCount: fulfilled.length });
          return;
        }

        const dedupeKey = buildFingerprint([
          'new',
          explicitGuild,
          gameId || steamInput || gameName,
          payloadTemplate.version || payloadTemplate.buildId,
        ]);
        const queued = enqueuePublishJob(
          getClient,
          dedupeKey,
          `new:${gameName || steamInput || gameId}`,
          async (bot) => {
            await runNew(bot);
          },
        );

        sendJson(res, queued.deduplicated ? 200 : 202, {
          ok: true,
          queued: !queued.deduplicated,
          deduplicated: queued.deduplicated,
          jobId: queued.jobId || undefined,
        });
        return;
      }

      if (method === 'POST' && url.pathname === '/api/publish/update') {
        const body = await readJsonBody(req);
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
        const fallbackGuildId = getClient()?.guilds.cache.first()?.id;
        const configuredTargets = explicitGuild
          ? [explicitGuild]
          : getPublisherTargetGuildIds(fallbackGuildId);

        if (configuredTargets.length === 0) {
          throw new Error(
            'Chưa có máy chủ nào bật "Nhận bài từ Team102_Publisher.exe". Hãy bật công tắc này trong trang Web Quản Trị.',
          );
        }

        const overrideChUpd = asOptionalString(body.channelId);
        if (
          !overrideChUpd &&
          !configuredTargets.some((gid) => {
            const gs = getGuildSettings(gid);
            return Boolean(gs.updateChannelId || gs.newChannelId);
          })
        ) {
          throw new Error(
            'Máy chủ nhận bài chưa chọn kênh Cập nhật (/update). Hãy chọn kênh trên trang Web Quản Trị hoặc dùng /setup.',
          );
        }

        const updTemplate = {
          games,
          translator: asOptionalString(body.translator),
          webUrl: asOptionalString(body.webUrl),
          pingEveryone: asOptionalBoolean(body.pingEveryone),
          channelIdOverride: asOptionalString(body.channelId),
        };

        const runUpdate = async (activeBot: Client) => {
          const targetGuilds = explicitGuild
            ? [explicitGuild]
            : getPublisherTargetGuildIds(activeBot.guilds.cache.first()?.id).filter((id) =>
                activeBot.guilds.cache.has(id),
              );
          if (targetGuilds.length === 0) {
            throw new Error('Không tìm thấy máy chủ Discord mục tiêu.');
          }
          const outcomes = await Promise.allSettled(
            targetGuilds.map((gid) =>
              publishUpdateTranslation(activeBot, { guildId: gid, ...updTemplate }),
            ),
          );
          const fulfilled = outcomes.filter(
            (
              o,
            ): o is PromiseFulfilledResult<Awaited<ReturnType<typeof publishUpdateTranslation>>> =>
              o.status === 'fulfilled',
          );
          if (fulfilled.length === 0) {
            const firstErr =
              outcomes[0]?.status === 'rejected'
                ? String(outcomes[0].reason?.message || outcomes[0].reason)
                : 'Không thể gửi bài cập nhật';
            throw new Error(firstErr);
          }
          return fulfilled;
        };

        if (forceSync) {
          const activeBot = await waitForBotClientReady(getClient, 25_000);
          if (!activeBot) {
            sendJson(res, 503, { ok: false, error: 'Bot Discord đang khởi động.' });
            return;
          }
          const fulfilled = await runUpdate(activeBot);
          sendJson(res, 200, { ok: true, ...fulfilled[0].value, publishedCount: fulfilled.length });
          return;
        }

        const gameSig = games
          .map((g) => `${g.steamInput || g.gameName || ''}:${g.version || g.buildId || ''}`)
          .join(',');
        const dedupeKey = buildFingerprint(['update', explicitGuild, gameSig]);
        const queued = enqueuePublishJob(
          getClient,
          dedupeKey,
          `update:${games[0]?.gameName || games[0]?.steamInput || 'batch'}`,
          async (bot) => {
            await runUpdate(bot);
          },
        );

        sendJson(res, queued.deduplicated ? 200 : 202, {
          ok: true,
          queued: !queued.deduplicated,
          deduplicated: queued.deduplicated,
          jobId: queued.jobId || undefined,
        });
        return;
      }

      if (method === 'POST' && url.pathname === '/api/publish/progress') {
        const body = await readJsonBody(req);
        const steamInput =
          asOptionalString(body.steamUrl) ||
          asOptionalString(body.steamAppId) ||
          asOptionalString(body.steam);
        const gameId = asOptionalString(body.gameId);
        const gameName = asOptionalString(body.gameName);
        const rawProgress = Number(body.progress ?? 50);
        const progress = Number.isNaN(rawProgress) ? 50 : rawProgress;
        const actionRaw = asOptionalString(body.action);
        const action = actionRaw === 'remove' ? 'remove' : 'upsert';

        if (action !== 'remove' && !steamInput && !gameName) {
          throw new Error('Thiếu tên game hoặc mã Steam App ID.');
        }

        const explicitGuild = asOptionalString(body.guildId);
        const fallbackGuildId = getClient()?.guilds.cache.first()?.id;
        const configuredTargets = explicitGuild
          ? [explicitGuild]
          : getPublisherTargetGuildIds(fallbackGuildId);

        if (configuredTargets.length === 0) {
          throw new Error(
            'Chưa có máy chủ nào bật "Nhận bài từ Team102_Publisher.exe". Hãy bật công tắc này trong trang Web Quản Trị.',
          );
        }

        const overrideChProg = asOptionalString(body.channelId);
        if (
          action !== 'remove' &&
          !overrideChProg &&
          !configuredTargets.some((gid) => Boolean(getGuildSettings(gid).progressChannelId))
        ) {
          throw new Error(
            'Máy chủ nhận bài chưa chọn kênh Tiến độ Việt hóa (/tien-do). Hãy chọn kênh trên trang Web Quản Trị hoặc dùng /setup.',
          );
        }

        const progTemplate = {
          gameId,
          steamInput,
          gameName,
          coverImageUrl: asOptionalString(body.coverImageUrl),
          progress,
          expectedRelease: asOptionalString(body.expectedRelease),
          translator: asOptionalString(body.translator),
          notes: asOptionalString(body.notes),
          pingEveryone: asOptionalBoolean(body.pingEveryone),
          channelIdOverride: asOptionalString(body.channelId),
          action: action as 'upsert' | 'remove',
        };

        const runProgress = async (activeBot: Client) => {
          const targetGuilds = explicitGuild
            ? [explicitGuild]
            : getPublisherTargetGuildIds(activeBot.guilds.cache.first()?.id).filter((id) =>
                activeBot.guilds.cache.has(id),
              );
          if (targetGuilds.length === 0) {
            throw new Error('Không tìm thấy máy chủ Discord mục tiêu.');
          }
          const outcomes = await Promise.allSettled(
            targetGuilds.map((gid) =>
              publishTranslationProgress(activeBot, { guildId: gid, ...progTemplate }),
            ),
          );
          const fulfilled = outcomes.filter(
            (
              o,
            ): o is PromiseFulfilledResult<
              Awaited<ReturnType<typeof publishTranslationProgress>>
            > => o.status === 'fulfilled',
          );
          if (fulfilled.length === 0) {
            const firstErr =
              outcomes[0]?.status === 'rejected'
                ? String(outcomes[0].reason?.message || outcomes[0].reason)
                : 'Không thể đồng bộ thẻ tiến độ Việt hóa';
            throw new Error(firstErr);
          }
          return fulfilled;
        };

        if (forceSync) {
          const activeBot = await waitForBotClientReady(getClient, 25_000);
          if (!activeBot) {
            sendJson(res, 503, { ok: false, error: 'Bot Discord đang khởi động.' });
            return;
          }
          const fulfilled = await runProgress(activeBot);
          sendJson(res, 200, { ok: true, ...fulfilled[0].value, publishedCount: fulfilled.length });
          return;
        }

        const dedupeKey = buildFingerprint([
          'progress',
          action,
          explicitGuild,
          gameId || steamInput || gameName,
          progress,
          progTemplate.expectedRelease,
        ]);
        const queued = enqueuePublishJob(
          getClient,
          dedupeKey,
          `progress:${gameName || steamInput || gameId}:${progress}%`,
          async (bot) => {
            await runProgress(bot);
          },
        );

        sendJson(res, queued.deduplicated ? 200 : 202, {
          ok: true,
          queued: !queued.deduplicated,
          deduplicated: queued.deduplicated,
          jobId: queued.jobId || undefined,
        });
        return;
      }

      if (method === 'POST' && url.pathname === '/api/publish/reset-queue') {
        const cleared = publishJobQueue.length;
        publishJobQueue.length = 0;
        recentPublishFingerprints.clear();
        publishQueueRunning = false;
        lastQueueStatus = 'idle';
        sendJson(res, 200, { ok: true, clearedJobs: cleared });
        return;
      }

      sendJson(res, 404, {
        ok: false,
        error: `Không tìm thấy đường dẫn ${method} ${url.pathname}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi xử lý nội bộ';
      sendJson(res, 400, { ok: false, error: message });
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(
        `⚠️ [Web & API] Cổng ${config.apiHost}:${config.apiPort} đang được sử dụng bởi tiến trình khác.`,
      );
      return;
    }
    console.error('❌ [Web & API] Lỗi máy chủ HTTP:', err);
  });

  server.listen(config.apiPort, config.apiHost, () => {
    console.log(
      `🌐 [Web Dashboard & API] Đang hoạt động tại http://${config.apiHost}:${config.apiPort}`,
    );
  });

  return server;
}
