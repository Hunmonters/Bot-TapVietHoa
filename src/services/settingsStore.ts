import crypto from 'node:crypto';
import { config } from '../config.js';
import { isR2Configured, readStateJson, writeStateJson } from './r2Storage.js';

export interface GuildSettings {
  guildId: string;
  newChannelId: string;
  updateChannelId: string;
  modLogChannelId: string;
  pingEveryone: boolean;
  launcherUrl: string;
  libraryUrl: string;
  newEmbedColor: string;
  updateEmbedColor: string;
  antiSpamEnabled: boolean;
  spamChannelThreshold: number;
  spamTimeWindowSeconds: number;
  spamExemptRoleIds: string[];
  spamExemptChannelIds: string[];
}

export interface SpamIncidentRecord {
  id: string;
  guildId: string;
  timestamp: string;
  userTag: string;
  userId: string;
  channelCount: number;
  windowSeconds: number;
  deletedCount: number;
  detectedCount: number;
  kickSuccess: boolean;
  dmSent: boolean;
}

export interface PersistedBotState {
  defaultPublisherGuildId: string;
  guilds: Record<string, GuildSettings>;
  incidents: SpamIncidentRecord[];
}

function createDefaultGuildSettings(guildId: string, useEnvChannels = false): GuildSettings {
  return {
    guildId,
    newChannelId: useEnvChannels ? config.newTranslationChannelId : '',
    updateChannelId: useEnvChannels ? config.updateTranslationChannelId : '',
    modLogChannelId: useEnvChannels ? config.modLogChannelId : '',
    pingEveryone: config.defaultPingEveryone,
    launcherUrl: config.launcherUrl,
    libraryUrl: config.libraryUrl,
    newEmbedColor: config.newEmbedColorHex,
    updateEmbedColor: config.updateEmbedColorHex,
    antiSpamEnabled: true,
    spamChannelThreshold: config.spamChannelThreshold,
    spamTimeWindowSeconds: config.spamTimeWindowSeconds,
    spamExemptRoleIds: [...config.spamExemptRoleIds],
    spamExemptChannelIds: [...config.spamExemptChannelIds],
  };
}

let state: PersistedBotState = {
  defaultPublisherGuildId: config.guildId || '',
  guilds: config.guildId
    ? { [config.guildId]: createDefaultGuildSettings(config.guildId, true) }
    : {},
  incidents: [],
};

let saveChain: Promise<void> = Promise.resolve();

function schedulePersist(): void {
  const snapshot = JSON.stringify(state, null, 2);
  saveChain = saveChain
    .then(() => writeStateJson(snapshot))
    .catch((err) => console.error('[SettingsStore] Lỗi lưu cấu hình:', err));
}

export async function initSettingsStore(): Promise<void> {
  const raw = await readStateJson();
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedBotState>;
      if (parsed && typeof parsed === 'object') {
        state = {
          defaultPublisherGuildId:
            typeof parsed.defaultPublisherGuildId === 'string'
              ? parsed.defaultPublisherGuildId
              : config.guildId || '',
          guilds: parsed.guilds && typeof parsed.guilds === 'object' ? parsed.guilds : {},
          incidents: Array.isArray(parsed.incidents) ? parsed.incidents.slice(0, 100) : [],
        };
      }
      console.log(
        `⚙️ [SettingsStore] Đã nạp cấu hình nóng (${Object.keys(state.guilds).length} máy chủ, lưu trữ R2: ${isR2Configured() ? 'Bật' : 'Cục bộ'}).`,
      );
      return;
    } catch (err) {
      console.warn('[SettingsStore] File trạng thái lỗi định dạng, khởi tạo mặc định:', err);
    }
  }

  // Khởi tạo lần đầu từ .env và đồng bộ ngay lên R2 nếu có
  if (isR2Configured()) {
    schedulePersist();
  }
  console.log(
    `⚙️ [SettingsStore] Khởi tạo cấu hình mặc định (lưu trữ R2: ${isR2Configured() ? 'Bật' : 'Cục bộ'}).`,
  );
}

export function getDefaultPublisherGuildId(fallbackGuildId?: string): string {
  if (state.defaultPublisherGuildId) return state.defaultPublisherGuildId;
  if (config.guildId) return config.guildId;
  return fallbackGuildId || '';
}

export function setDefaultPublisherGuildId(guildId: string): void {
  state.defaultPublisherGuildId = guildId.trim();
  schedulePersist();
}

export function getGuildSettings(guildId: string): GuildSettings {
  const existing = state.guilds[guildId];
  if (existing) {
    return existing;
  }
  const isInitialEnvGuild = Boolean(config.guildId && guildId === config.guildId);
  const created = createDefaultGuildSettings(guildId, isInitialEnvGuild);
  state.guilds[guildId] = created;
  return created;
}

export function updateGuildSettings(
  guildId: string,
  patch: Partial<Omit<GuildSettings, 'guildId'>>,
  makeDefaultPublisher?: boolean,
): GuildSettings {
  const current = getGuildSettings(guildId);

  const normalizeHex = (val: string | undefined, fb: string): string => {
    if (!val) return fb;
    const cleaned = val.trim().replace(/^#/, '');
    return /^[0-9a-fA-F]{6}$/.test(cleaned) ? `#${cleaned.toUpperCase()}` : fb;
  };

  const clampInt = (val: unknown, min: number, max: number, fb: number): number => {
    const n = typeof val === 'number' ? val : Number.parseInt(String(val ?? ''), 10);
    if (Number.isNaN(n)) return fb;
    return Math.min(max, Math.max(min, Math.round(n)));
  };

  const updated: GuildSettings = {
    ...current,
    guildId,
    newChannelId:
      patch.newChannelId !== undefined ? patch.newChannelId.trim() : current.newChannelId,
    updateChannelId:
      patch.updateChannelId !== undefined
        ? patch.updateChannelId.trim()
        : current.updateChannelId,
    modLogChannelId:
      patch.modLogChannelId !== undefined
        ? patch.modLogChannelId.trim()
        : current.modLogChannelId,
    pingEveryone:
      typeof patch.pingEveryone === 'boolean' ? patch.pingEveryone : current.pingEveryone,
    launcherUrl:
      patch.launcherUrl?.trim() ? patch.launcherUrl.trim() : current.launcherUrl,
    libraryUrl:
      patch.libraryUrl?.trim() ? patch.libraryUrl.trim() : current.libraryUrl,
    newEmbedColor: normalizeHex(patch.newEmbedColor, current.newEmbedColor),
    updateEmbedColor: normalizeHex(patch.updateEmbedColor, current.updateEmbedColor),
    antiSpamEnabled:
      typeof patch.antiSpamEnabled === 'boolean'
        ? patch.antiSpamEnabled
        : current.antiSpamEnabled,
    spamChannelThreshold:
      patch.spamChannelThreshold !== undefined
        ? clampInt(patch.spamChannelThreshold, 2, 15, current.spamChannelThreshold)
        : current.spamChannelThreshold,
    spamTimeWindowSeconds:
      patch.spamTimeWindowSeconds !== undefined
        ? clampInt(patch.spamTimeWindowSeconds, 3, 180, current.spamTimeWindowSeconds)
        : current.spamTimeWindowSeconds,
    spamExemptRoleIds: Array.isArray(patch.spamExemptRoleIds)
      ? Array.from(new Set(patch.spamExemptRoleIds.map((s) => String(s).trim()).filter(Boolean)))
      : current.spamExemptRoleIds,
    spamExemptChannelIds: Array.isArray(patch.spamExemptChannelIds)
      ? Array.from(
          new Set(patch.spamExemptChannelIds.map((s) => String(s).trim()).filter(Boolean)),
        )
      : current.spamExemptChannelIds,
  };

  state.guilds[guildId] = updated;
  if (makeDefaultPublisher === true) {
    state.defaultPublisherGuildId = guildId;
  } else if (makeDefaultPublisher === false && state.defaultPublisherGuildId === guildId) {
    state.defaultPublisherGuildId = '';
  }

  schedulePersist();
  return updated;
}

export function recordSpamIncident(
  entry: Omit<SpamIncidentRecord, 'id' | 'timestamp'>,
): void {
  const record: SpamIncidentRecord = {
    ...entry,
    id: crypto.randomBytes(6).toString('hex'),
    timestamp: new Date().toISOString(),
  };
  state.incidents.unshift(record);
  if (state.incidents.length > 100) {
    state.incidents.length = 100;
  }
  schedulePersist();
}

export function getGuildIncidents(guildId: string): SpamIncidentRecord[] {
  return state.incidents.filter((item) => item.guildId === guildId);
}
