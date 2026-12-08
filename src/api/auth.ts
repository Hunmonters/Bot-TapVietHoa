import crypto from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import zlib from 'node:zlib';
import { Client } from 'discord.js';
import { config } from '../config.js';

export interface DiscordUserSummary {
  id: string;
  username: string;
  globalName: string | null;
  avatarUrl: string | null;
  isApiKeyOwner?: boolean;
}

export interface UserAdminGuild {
  id: string;
  name: string;
  iconUrl: string | null;
  owner: boolean;
}

export interface DashboardSession {
  user: DiscordUserSummary;
  adminGuilds: UserAdminGuild[];
  expiresAt: number;
}

export interface RestAuthContext {
  botAvatarUrl?: string | null;
  botGuilds?: Array<{ id: string; name: string; iconUrl: string | null }>;
}

interface CompactSessionPayload {
  u: {
    i: string;
    n: string;
    g: string | null;
    a: string | null;
    k?: 1;
  };
  s: Array<[string, string, string | null, 0 | 1]>; // [id, name, iconHash, owner]
  e: number;
}

const SESSION_COOKIE = 'tvh_session';
const STATE_COOKIE = 'tvh_oauth_state';
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 ngày (không bị đăng xuất khi Render khởi động lại)
const DISCORD_USER_AGENT = 'DiscordBot (https://www.tapviethoa.online, 1.0)';

// Chống lỗi trình duyệt Edge/Chrome gửi đúp 2 request cho cùng 1 mã OAuth2 code (single-use)
const recentCodeCookies = new Map<string, Promise<{ cookie?: string; redirect: string }>>();

function parseCookies(req: IncomingMessage): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      try {
        out[k] = decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        out[k] = part.slice(idx + 1).trim();
      }
    }
  }
  return out;
}

function encodeStatelessSession(session: DashboardSession): string {
  const compact: CompactSessionPayload = {
    u: {
      i: session.user.id,
      n: session.user.username,
      g: session.user.globalName,
      a: session.user.avatarUrl,
      ...(session.user.isApiKeyOwner ? { k: 1 } : {}),
    },
    s: session.adminGuilds.slice(0, 60).map((g) => {
      let iconHash: string | null = null;
      if (g.iconUrl) {
        const m = g.iconUrl.match(/\/icons\/\d+\/([^.?]+)/);
        iconHash = m?.[1] || null;
      }
      return [g.id, g.name.slice(0, 64), iconHash, g.owner ? 1 : 0];
    }),
    e: session.expiresAt,
  };

  const compressed = zlib
    .deflateRawSync(Buffer.from(JSON.stringify(compact), 'utf8'))
    .toString('base64url');
  const sig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(compressed, 'utf8')
    .digest('base64url');
  return `v2.${compressed}.${sig}`;
}

function decodeStatelessSession(token: string): DashboardSession | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v2') return null;
  const [, compressed, providedSig] = parts;

  const expectedSig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(compressed, 'utf8')
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const json = zlib.inflateRawSync(Buffer.from(compressed, 'base64url')).toString('utf8');
    const parsed = JSON.parse(json) as CompactSessionPayload;
    if (!parsed || typeof parsed.e !== 'number' || parsed.e <= Date.now()) {
      return null;
    }

    return {
      user: {
        id: parsed.u.i,
        username: parsed.u.n,
        globalName: parsed.u.g,
        avatarUrl: parsed.u.a,
        isApiKeyOwner: parsed.u.k === 1,
      },
      adminGuilds: (parsed.s || []).map(([id, name, iconHash, owner]) => ({
        id,
        name,
        iconUrl: iconHash
          ? `https://cdn.discordapp.com/icons/${id}/${iconHash}.png?size=128`
          : null,
        owner: owner === 1,
      })),
      expiresAt: parsed.e,
    };
  } catch {
    return null;
  }
}

function isHttpsRequest(req: IncomingMessage): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]?.trim() === 'https') {
    return true;
  }
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
  return !host.startsWith('localhost') && !host.startsWith('127.0.0.1');
}

export function resolveRequestOrigin(req: IncomingMessage): string {
  const isVercel = process.env.VERCEL === '1';
  if (
    config.dashboardBaseUrl &&
    !(isVercel && config.dashboardBaseUrl.includes('onrender.com'))
  ) {
    return config.dashboardBaseUrl;
  }
  const forwardedHost = req.headers['x-forwarded-host'];
  const host =
    (typeof forwardedHost === 'string' ? forwardedHost.split(',')[0]?.trim() : '') ||
    req.headers.host;
  if (host) {
    const scheme = isHttpsRequest(req) ? 'https' : 'http';
    return `${scheme}://${host}`;
  }
  return `http://127.0.0.1:${config.apiPort}`;
}

export function getSessionFromRequest(req: IncomingMessage): DashboardSession | null {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE];
  if (!raw) return null;
  return decodeStatelessSession(raw);
}

export function buildBotInviteUrl(guildId?: string): string {
  if (guildId) {
    return `/auth/invite?guild_id=${encodeURIComponent(guildId)}`;
  }
  return '/auth/invite';
}

export function handleDiscordLoginRedirect(
  req: IncomingMessage,
  res: ServerResponse,
): void {
  if (!config.clientSecret) {
    res.writeHead(302, { Location: '/?error=missing_client_secret' });
    res.end();
    return;
  }

  const state = crypto.randomBytes(16).toString('hex');
  const redirectUri = `${resolveRequestOrigin(req)}/auth/discord/callback`;
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify guilds',
    state,
  });

  res.writeHead(302, {
    'Set-Cookie': `${STATE_COOKIE}=${state}; HttpOnly; Path=/; Max-Age=600; SameSite=Lax${secureFlag}`,
    Location: `https://discord.com/oauth2/authorize?${params.toString()}`,
  });
  res.end();
}

export function handleBotInviteRedirect(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): void {
  if (!config.clientSecret) {
    res.writeHead(302, { Location: '/?error=missing_client_secret' });
    res.end();
    return;
  }

  const guildId = url.searchParams.get('guild_id')?.trim() || '';
  const state = crypto.randomBytes(16).toString('hex');
  const redirectUri = `${resolveRequestOrigin(req)}/auth/discord/callback`;
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify guilds bot applications.commands',
    permissions: '275146599426',
    state,
  });

  if (guildId) {
    params.set('guild_id', guildId);
    params.set('disable_guild_select', 'true');
  }

  res.writeHead(302, {
    'Set-Cookie': `${STATE_COOKIE}=${state}; HttpOnly; Path=/; Max-Age=600; SameSite=Lax${secureFlag}`,
    Location: `https://discord.com/oauth2/authorize?${params.toString()}`,
  });
  res.end();
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  attempts = 3,
): Promise<Response> {
  let lastResp: Response | null = null;
  for (let i = 0; i < attempts; i++) {
    const resp = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(10_000),
    });
    if (resp.status !== 429 && resp.status < 500) {
      return resp;
    }
    lastResp = resp;
    const retryHeader = Number.parseFloat(resp.headers.get('retry-after') || '');
    const waitMs =
      !Number.isNaN(retryHeader) && retryHeader > 0
        ? Math.min(retryHeader * 1000, 3500)
        : 800 * (i + 1);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  return lastResp!;
}

async function exchangeDiscordCode(
  code: string,
  redirectUri: string,
  invitedGuildId?: string,
  client?: Client | null,
  restContext?: RestAuthContext,
): Promise<{ cookie?: string; redirect: string }> {
  const tokenResp = await fetchWithRetry('https://discord.com/api/v10/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': DISCORD_USER_AGENT,
    },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    }).toString(),
  });

  if (!tokenResp.ok) {
    const errBody = await tokenResp.text();
    console.error('[OAuth2] Đổi token thất bại:', tokenResp.status, errBody.slice(0, 300));
    let reason = `http_${tokenResp.status}`;
    if (tokenResp.status === 429 || errBody.includes('1015')) {
      reason = 'rate_limited_429';
    } else if (errBody.includes('invalid_client')) {
      reason = 'invalid_client_secret';
    } else if (errBody.includes('redirect_uri')) {
      reason = 'redirect_uri_mismatch';
    } else if (errBody.includes('invalid_grant')) {
      reason = 'code_expired';
    }
    return { redirect: `/?error=oauth_token_failed&reason=${encodeURIComponent(reason)}` };
  }

  const tokenData = (await tokenResp.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return { redirect: '/?error=oauth_token_failed&reason=empty_token' };
  }

  const authHeaders = {
    Authorization: `Bearer ${tokenData.access_token}`,
    Accept: 'application/json',
    'User-Agent': DISCORD_USER_AGENT,
  };

  const [meResp, guildsResp] = await Promise.all([
    fetchWithRetry('https://discord.com/api/v10/users/@me', { headers: authHeaders }),
    fetchWithRetry('https://discord.com/api/v10/users/@me/guilds', { headers: authHeaders }),
  ]);

  if (!meResp.ok) {
    return {
      redirect: `/?error=discord_profile_failed&reason=me_${meResp.status}`,
    };
  }

  const me = (await meResp.json()) as {
    id: string;
    username: string;
    global_name?: string | null;
    avatar?: string | null;
  };

  let adminGuilds: UserAdminGuild[] = [];
  if (guildsResp.ok) {
    const rawGuilds = (await guildsResp.json()) as Array<{
      id: string;
      name: string;
      icon?: string | null;
      owner?: boolean;
      permissions?: string;
    }>;

    const ADMIN_MASK = 0x8n | 0x20n;
    adminGuilds = rawGuilds
      .filter((g) => {
        if (g.owner) return true;
        try {
          return (BigInt(g.permissions || '0') & ADMIN_MASK) !== 0n;
        } catch {
          return false;
        }
      })
      .map((g) => ({
        id: g.id,
        name: g.name,
        iconUrl: g.icon
          ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128`
          : null,
        owner: Boolean(g.owner),
      }));
  } else if (client?.isReady()) {
    // Dự phòng nếu Discord rate-limit /users/@me/guilds: vẫn lấy được các máy chủ Bot đang tham gia mà user là Chủ sở hữu
    for (const g of client.guilds.cache.values()) {
      if (g.ownerId === me.id) {
        adminGuilds.push({
          id: g.id,
          name: g.name,
          iconUrl: g.iconURL({ size: 128 }),
          owner: true,
        });
      }
    }
  }

  // Ưu tiên xếp các máy chủ Bot đã tham gia lên trước để không bao giờ bị cắt khi nén cookie
  const botGuildIdSet = client?.isReady()
    ? new Set(client.guilds.cache.keys())
    : restContext?.botGuilds
      ? new Set(restContext.botGuilds.map((g) => g.id))
      : null;

  if (botGuildIdSet) {
    adminGuilds.sort((a, b) => {
      const aj = botGuildIdSet.has(a.id) ? 0 : 1;
      const bj = botGuildIdSet.has(b.id) ? 0 : 1;
      return aj - bj;
    });
  }

  const signedToken = encodeStatelessSession({
    user: {
      id: me.id,
      username: me.username,
      globalName: me.global_name ?? null,
      avatarUrl: me.avatar
        ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=128`
        : null,
    },
    adminGuilds,
    expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000,
  });

  const redirect = invitedGuildId
    ? `/?guild=${encodeURIComponent(invitedGuildId)}`
    : '/';

  return { cookie: signedToken, redirect };
}

export async function handleDiscordOAuthCallback(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  client?: Client | null,
  restContext?: RestAuthContext,
): Promise<void> {
  if (url.searchParams.get('error')) {
    res.writeHead(302, { Location: '/' });
    res.end();
    return;
  }

  const code = url.searchParams.get('code')?.trim();
  const state = url.searchParams.get('state')?.trim();
  const cookies = parseCookies(req);
  const savedState = cookies[STATE_COOKIE];

  // Nếu người dùng đã có sẵn phiên hợp lệ (do request thứ 2 trùng lặp từ trình duyệt), chuyển thẳng về trang chủ
  const existingSession = getSessionFromRequest(req);
  if (!code) {
    res.writeHead(302, { Location: existingSession ? '/' : '/?error=missing_code' });
    res.end();
    return;
  }

  if (!recentCodeCookies.has(code) && (!state || !savedState || state !== savedState)) {
    if (existingSession) {
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    }
    res.writeHead(302, { Location: '/?error=invalid_oauth_state' });
    res.end();
    return;
  }

  if (!config.clientSecret) {
    res.writeHead(302, { Location: '/?error=missing_client_secret' });
    res.end();
    return;
  }

  const redirectUri = `${resolveRequestOrigin(req)}/auth/discord/callback`;
  const invitedGuildId = url.searchParams.get('guild_id')?.trim();

  try {
    let pending = recentCodeCookies.get(code);
    if (!pending) {
      pending = exchangeDiscordCode(code, redirectUri, invitedGuildId, client, restContext);
      recentCodeCookies.set(code, pending);
      setTimeout(() => recentCodeCookies.delete(code), 60_000).unref();
    }

    const outcome = await pending;
    const secureFlag = isHttpsRequest(req) ? '; Secure' : '';

    if (outcome.cookie) {
      res.writeHead(302, {
        'Set-Cookie': [
          `${STATE_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`,
          `${SESSION_COOKIE}=${encodeURIComponent(outcome.cookie)}; HttpOnly; Path=/; Max-Age=${SESSION_TTL_SECONDS}; SameSite=Lax${secureFlag}`,
        ],
        Location: outcome.redirect,
      });
      res.end();
      return;
    }

    res.writeHead(302, { Location: outcome.redirect });
    res.end();
  } catch (err) {
    console.error('[OAuth2] Lỗi xử lý callback:', err);
    res.writeHead(302, { Location: '/?error=oauth_exception' });
    res.end();
  }
}

/**
 * Đăng nhập dự phòng bằng PUBLISHER_API_KEY (không phụ thuộc IP dùng chung của Render gọi sang Discord OAuth2)
 */
export function createApiKeyOwnerCookie(
  req: IncomingMessage,
  providedKey: string,
  client: Client | null,
  restContext?: RestAuthContext,
): { ok: boolean; setCookieHeader?: string; error?: string } {
  const expected = config.publisherApiKey;
  if (!expected) {
    return { ok: false, error: 'Chưa cấu hình PUBLISHER_API_KEY trên máy chủ.' };
  }

  const a = Buffer.from(providedKey.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Mã khóa quản trị (PUBLISHER_API_KEY) không chính xác.' };
  }

  const guilds: UserAdminGuild[] = client?.isReady()
    ? client.guilds.cache.map((g) => ({
        id: g.id,
        name: g.name,
        iconUrl: g.iconURL({ size: 128 }),
        owner: true,
      }))
    : (restContext?.botGuilds || []).map((g) => ({
        id: g.id,
        name: g.name,
        iconUrl: g.iconUrl,
        owner: true,
      }));

  const signedToken = encodeStatelessSession({
    user: {
      id: 'owner_apikey',
      username: 'Admin',
      globalName: 'Quản trị viên (API Key)',
      avatarUrl:
        client?.user?.displayAvatarURL({ size: 128 }) ??
        restContext?.botAvatarUrl ??
        null,
      isApiKeyOwner: true,
    },
    adminGuilds: guilds,
    expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000,
  });

  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
  return {
    ok: true,
    setCookieHeader: `${SESSION_COOKIE}=${encodeURIComponent(signedToken)}; HttpOnly; Path=/; Max-Age=${SESSION_TTL_SECONDS}; SameSite=Lax${secureFlag}`,
  };
}

export function handleLogout(req: IncomingMessage, res: ServerResponse): void {
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
  res.writeHead(302, {
    'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`,
    Location: '/',
  });
  res.end();
}
