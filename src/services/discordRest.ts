import { config } from '../config.js';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DISCORD_USER_AGENT = 'DiscordBot (https://www.tapviethoa.online, 1.0)';

export interface RestBotUser {
  id: string;
  username: string;
  discriminator: string;
  tag: string;
  avatarUrl: string | null;
}

export interface RestBotGuild {
  id: string;
  name: string;
  iconUrl: string | null;
  owner: boolean;
}

export interface RestGuildChannel {
  id: string;
  name: string;
  type: number;
}

export interface RestGuildRole {
  id: string;
  name: string;
}

export interface RestGuildDetail {
  guild: {
    id: string;
    name: string;
    iconUrl: string | null;
    ownerId: string;
  };
  channels: RestGuildChannel[];
  roles: RestGuildRole[];
}

export interface RestMessageFile {
  name: string;
  data: Buffer;
  contentType?: string;
}

export interface RestMessageResponse {
  id: string;
  channel_id: string;
  guild_id?: string;
}

let cachedBotMe: { value: RestBotUser; expiresAt: number } | null = null;
let cachedBotGuilds: { value: RestBotGuild[]; expiresAt: number } | null = null;

function buildCdnAvatarUrl(userId: string, avatarHash?: string | null): string | null {
  if (!avatarHash) return null;
  return `https://cdn.discordapp.com/avatars/${userId}/${avatarHash}.png?size=128`;
}

function buildCdnGuildIconUrl(guildId: string, iconHash?: string | null): string | null {
  if (!iconHash) return null;
  return `https://cdn.discordapp.com/icons/${guildId}/${iconHash}.png?size=128`;
}

export function buildDiscordMessageUrl(
  guildId: string,
  channelId: string,
  messageId: string,
): string {
  return `https://discord.com/channels/${guildId}/${channelId}/${messageId}`;
}

async function discordRestFetch(
  endpointPath: string,
  init: RequestInit = {},
  timeoutMs = 20_000,
): Promise<Response> {
  if (!config.discordToken) {
    throw new Error('Thiếu biến môi trường DISCORD_TOKEN trên máy chủ.');
  }

  const url = `${DISCORD_API_BASE}${endpointPath}`;
  const baseHeaders = new Headers(init.headers);
  baseHeaders.set('Authorization', `Bot ${config.discordToken}`);
  baseHeaders.set('User-Agent', DISCORD_USER_AGENT);

  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: baseHeaders,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status === 429) {
      const retryAfterRaw = Number.parseFloat(res.headers.get('retry-after') || '');
      const waitSec = Number.isFinite(retryAfterRaw) && retryAfterRaw > 0 ? retryAfterRaw : 5;
      if (attempt === 1 && waitSec <= 5) {
        await new Promise((r) => setTimeout(r, Math.ceil(waitSec * 1000) + 150));
        continue;
      }
      throw new Error(
        `Discord API đang giới hạn nhịp tạm thời 429 (cần chờ ~${Math.ceil(waitSec)}s).`,
      );
    }

    if (res.status >= 500 && attempt === 1) {
      await new Promise((r) => setTimeout(r, 700));
      continue;
    }

    return res;
  }

  throw new Error('Không thể kết nối tới Discord REST API v10.');
}

async function parseDiscordError(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return `${fallback} (HTTP ${res.status})`;
    try {
      const json = JSON.parse(text) as { message?: string; code?: number };
      if (json.message) {
        return `${fallback}: ${json.message} (HTTP ${res.status}${json.code ? `, code ${json.code}` : ''})`;
      }
    } catch {
      // plain text / HTML
    }
    return `${fallback} (HTTP ${res.status}): ${text.slice(0, 180)}`;
  } catch {
    return `${fallback} (HTTP ${res.status})`;
  }
}

export async function fetchRestBotMe(forceRefresh = false): Promise<RestBotUser | null> {
  if (!config.discordToken) return null;
  if (!forceRefresh && cachedBotMe && cachedBotMe.expiresAt > Date.now()) {
    return cachedBotMe.value;
  }

  try {
    const res = await discordRestFetch('/users/@me', { method: 'GET' }, 10_000);
    if (!res.ok) return cachedBotMe?.value ?? null;

    const data = (await res.json()) as {
      id: string;
      username: string;
      discriminator?: string;
      avatar?: string | null;
    };

    const disc = data.discriminator && data.discriminator !== '0' ? `#${data.discriminator}` : '';
    const user: RestBotUser = {
      id: data.id,
      username: data.username,
      discriminator: data.discriminator || '0',
      tag: `${data.username}${disc}`,
      avatarUrl: buildCdnAvatarUrl(data.id, data.avatar),
    };

    cachedBotMe = { value: user, expiresAt: Date.now() + 10 * 60 * 1000 };
    return user;
  } catch {
    return cachedBotMe?.value ?? null;
  }
}

export async function fetchRestBotGuilds(forceRefresh = false): Promise<RestBotGuild[]> {
  if (!config.discordToken) return [];
  if (!forceRefresh && cachedBotGuilds && cachedBotGuilds.expiresAt > Date.now()) {
    return cachedBotGuilds.value;
  }

  const res = await discordRestFetch('/users/@me/guilds', { method: 'GET' }, 12_000);
  if (!res.ok) {
    if (cachedBotGuilds) return cachedBotGuilds.value;
    throw new Error(await parseDiscordError(res, 'Không lấy được danh sách máy chủ của Bot'));
  }

  const raw = (await res.json()) as Array<{
    id: string;
    name: string;
    icon?: string | null;
    owner?: boolean;
  }>;

  const guilds: RestBotGuild[] = raw.map((g) => ({
    id: g.id,
    name: g.name,
    iconUrl: buildCdnGuildIconUrl(g.id, g.icon),
    owner: Boolean(g.owner),
  }));

  cachedBotGuilds = { value: guilds, expiresAt: Date.now() + 15_000 };
  return guilds;
}

export async function fetchRestGuildDetail(guildId: string): Promise<RestGuildDetail | null> {
  const [guildRes, channelsRes, rolesRes] = await Promise.all([
    discordRestFetch(`/guilds/${encodeURIComponent(guildId)}`, { method: 'GET' }, 12_000),
    discordRestFetch(`/guilds/${encodeURIComponent(guildId)}/channels`, { method: 'GET' }, 12_000),
    discordRestFetch(`/guilds/${encodeURIComponent(guildId)}/roles`, { method: 'GET' }, 12_000),
  ]);

  if (guildRes.status === 403 || guildRes.status === 404) {
    return null;
  }
  if (!guildRes.ok) {
    throw new Error(await parseDiscordError(guildRes, 'Không đọc được thông tin máy chủ Discord'));
  }

  const rawGuild = (await guildRes.json()) as {
    id: string;
    name: string;
    icon?: string | null;
    owner_id: string;
  };

  let channels: RestGuildChannel[] = [];
  if (channelsRes.ok) {
    const rawChannels = (await channelsRes.json()) as Array<{
      id: string;
      name: string;
      type: number;
      position?: number;
    }>;
    channels = rawChannels
      .filter((c) => c.type === 0 || c.type === 5)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((c) => ({ id: c.id, name: c.name, type: c.type }));
  }

  let roles: RestGuildRole[] = [];
  if (rolesRes.ok) {
    const rawRoles = (await rolesRes.json()) as Array<{
      id: string;
      name: string;
      position?: number;
      managed?: boolean;
    }>;
    roles = rawRoles
      .filter((r) => !r.managed && r.id !== rawGuild.id)
      .sort((a, b) => (b.position ?? 0) - (a.position ?? 0))
      .map((r) => ({ id: r.id, name: r.name }));
  }

  return {
    guild: {
      id: rawGuild.id,
      name: rawGuild.name,
      iconUrl: buildCdnGuildIconUrl(rawGuild.id, rawGuild.icon),
      ownerId: rawGuild.owner_id,
    },
    channels,
    roles,
  };
}

function buildMessageRequestInit(
  method: 'POST' | 'PATCH',
  payload: Record<string, unknown>,
  files?: RestMessageFile[],
): RequestInit {
  if (files && files.length > 0) {
    const form = new FormData();
    const payloadWithAttachments: Record<string, unknown> = {
      ...payload,
      attachments: files.map((file, index) => ({
        id: index,
        filename: file.name,
      })),
    };
    form.append('payload_json', JSON.stringify(payloadWithAttachments));

    files.forEach((file, index) => {
      const bytes = new Uint8Array(file.data.buffer, file.data.byteOffset, file.data.byteLength);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], { type: file.contentType || 'image/png' });
      form.append(`files[${index}]`, blob, file.name);
    });

    return {
      method,
      body: form,
    };
  }

  return {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  };
}

export async function sendRestChannelMessage(
  channelId: string,
  payload: Record<string, unknown>,
  files?: RestMessageFile[],
): Promise<RestMessageResponse> {
  const init = buildMessageRequestInit('POST', payload, files);
  const res = await discordRestFetch(
    `/channels/${encodeURIComponent(channelId)}/messages`,
    init,
    25_000,
  );
  if (!res.ok) {
    throw new Error(
      await parseDiscordError(
        res,
        `Không thể gửi tin nhắn tới kênh ${channelId} (kiểm tra lại quyền Xem kênh / Gửi tin / Đính kèm tệp của Bot)`,
      ),
    );
  }
  return (await res.json()) as RestMessageResponse;
}

export async function editRestChannelMessage(
  channelId: string,
  messageId: string,
  payload: Record<string, unknown>,
  files?: RestMessageFile[],
): Promise<RestMessageResponse | null> {
  const init = buildMessageRequestInit('PATCH', payload, files);
  const res = await discordRestFetch(
    `/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}`,
    init,
    25_000,
  );
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(
      await parseDiscordError(res, `Không thể cập nhật tin nhắn ${messageId} tại kênh ${channelId}`),
    );
  }
  return (await res.json()) as RestMessageResponse;
}

export async function deleteRestChannelMessage(
  channelId: string,
  messageId: string,
): Promise<boolean> {
  const res = await discordRestFetch(
    `/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}`,
    { method: 'DELETE' },
    15_000,
  );
  return res.ok || res.status === 404;
}
