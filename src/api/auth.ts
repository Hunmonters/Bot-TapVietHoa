import crypto from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import { config } from '../config.js';

export interface DiscordUserSummary {
  id: string;
  username: string;
  globalName: string | null;
  avatarUrl: string | null;
}

export interface UserAdminGuild {
  id: string;
  name: string;
  iconUrl: string | null;
  owner: boolean;
}

export interface DashboardSession {
  id: string;
  user: DiscordUserSummary;
  adminGuilds: UserAdminGuild[];
  expiresAt: number;
}

const SESSION_COOKIE = 'tvh_session';
const STATE_COOKIE = 'tvh_oauth_state';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const sessions = new Map<string, DashboardSession>();

setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions.entries()) {
    if (s.expiresAt <= now) sessions.delete(id);
  }
}, 10 * 60 * 1000).unref();

function parseCookies(req: IncomingMessage): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

function signSessionId(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(sessionId, 'utf8')
    .digest('base64url');
  return `${sessionId}.${sig}`;
}

function verifySignedToken(token: string): string | null {
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const sessionId = token.slice(0, dot);
  const providedSig = token.slice(dot + 1);
  const expectedSig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(sessionId, 'utf8')
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return sessionId;
}

function isHttpsRequest(req: IncomingMessage): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]?.trim() === 'https') {
    return true;
  }
  const host = req.headers.host || '';
  return !host.startsWith('localhost') && !host.startsWith('127.0.0.1');
}

export function resolveRequestOrigin(req: IncomingMessage): string {
  const host = req.headers.host;
  if (host) {
    const scheme = isHttpsRequest(req) ? 'https' : 'http';
    return `${scheme}://${host}`;
  }
  return config.dashboardBaseUrl || `http://127.0.0.1:${config.apiPort}`;
}

export function getSessionFromRequest(req: IncomingMessage): DashboardSession | null {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE];
  if (!raw) return null;
  const sessionId = verifySignedToken(raw);
  if (!sessionId) return null;
  const session = sessions.get(sessionId);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return session;
}

export function buildBotInviteUrl(guildId?: string): string {
  if (guildId) {
    return `/auth/invite?guild_id=${encodeURIComponent(guildId)}`;
  }
  return '/auth/invite';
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
    permissions: '274878163970',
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

export async function handleDiscordOAuthCallback(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookies(req);
  const savedState = cookies[STATE_COOKIE];

  if (!code || !state || !savedState || state !== savedState) {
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

  try {
    const tokenResp = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      }).toString(),
      signal: AbortSignal.timeout(10_000),
    });

    if (!tokenResp.ok) {
      const errBody = await tokenResp.text();
      console.error('[OAuth2] Đổi token thất bại:', tokenResp.status, errBody);
      res.writeHead(302, { Location: '/?error=oauth_token_failed' });
      res.end();
      return;
    }

    const tokenData = (await tokenResp.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      res.writeHead(302, { Location: '/?error=oauth_token_failed' });
      res.end();
      return;
    }

    const authHeaders = { Authorization: `Bearer ${tokenData.access_token}` };
    const [meResp, guildsResp] = await Promise.all([
      fetch('https://discord.com/api/v10/users/@me', {
        headers: authHeaders,
        signal: AbortSignal.timeout(10_000),
      }),
      fetch('https://discord.com/api/v10/users/@me/guilds', {
        headers: authHeaders,
        signal: AbortSignal.timeout(10_000),
      }),
    ]);

    if (!meResp.ok || !guildsResp.ok) {
      res.writeHead(302, { Location: '/?error=discord_profile_failed' });
      res.end();
      return;
    }

    const me = (await meResp.json()) as {
      id: string;
      username: string;
      global_name?: string | null;
      avatar?: string | null;
    };

    const rawGuilds = (await guildsResp.json()) as Array<{
      id: string;
      name: string;
      icon?: string | null;
      owner?: boolean;
      permissions?: string;
    }>;

    // Lọc các máy chủ mà người dùng là Chủ sở hữu, Administrator (0x8) hoặc Manage Guild (0x20)
    const ADMIN_MASK = 0x8n | 0x20n;
    const adminGuilds: UserAdminGuild[] = rawGuilds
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

    const sessionId = crypto.randomBytes(24).toString('hex');
    sessions.set(sessionId, {
      id: sessionId,
      user: {
        id: me.id,
        username: me.username,
        globalName: me.global_name ?? null,
        avatarUrl: me.avatar
          ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=128`
          : null,
      },
      adminGuilds,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    const signedCookie = signSessionId(sessionId);
    const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
    const invitedGuildId = url.searchParams.get('guild_id')?.trim();
    const targetLocation = invitedGuildId
      ? `/?guild=${encodeURIComponent(invitedGuildId)}`
      : '/';

    res.writeHead(302, {
      'Set-Cookie': [
        `${STATE_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`,
        `${SESSION_COOKIE}=${encodeURIComponent(signedCookie)}; HttpOnly; Path=/; Max-Age=604800; SameSite=Lax${secureFlag}`,
      ],
      Location: targetLocation,
    });
    res.end();
  } catch (err) {
    console.error('[OAuth2] Lỗi xử lý callback:', err);
    res.writeHead(302, { Location: '/?error=oauth_exception' });
    res.end();
  }
}

export function handleLogout(req: IncomingMessage, res: ServerResponse): void {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE];
  if (raw) {
    const sid = verifySignedToken(raw);
    if (sid) sessions.delete(sid);
  }
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
  res.writeHead(302, {
    'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`,
    Location: '/',
  });
  res.end();
}
