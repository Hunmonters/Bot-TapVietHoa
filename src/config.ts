import dotenv from 'dotenv';

dotenv.config();

function parseHexColorString(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return fallback;
}

export function hexToColorInt(hex: string | undefined, fallback: number): number {
  if (!hex) return fallback;
  const cleaned = hex.trim().replace(/^#/, '');
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function parseIdArray(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isNaN(parsed) || parsed <= 0 ? fallback : parsed;
}

export const config = {
  discordToken: process.env.DISCORD_TOKEN?.trim() ?? '',
  clientId: process.env.CLIENT_ID?.trim() ?? '',
  clientSecret: process.env.CLIENT_SECRET?.trim() ?? '',
  guildId: process.env.GUILD_ID?.trim() ?? '',

  dashboardBaseUrl: process.env.DASHBOARD_BASE_URL?.trim().replace(/\/+$/, '') ?? '',

  newTranslationChannelId: process.env.NEW_TRANSLATION_CHANNEL_ID?.trim() ?? '',
  updateTranslationChannelId: process.env.UPDATE_TRANSLATION_CHANNEL_ID?.trim() ?? '',
  progressTranslationChannelId: process.env.PROGRESS_TRANSLATION_CHANNEL_ID?.trim() ?? '',
  modLogChannelId: process.env.MOD_LOG_CHANNEL_ID?.trim() || '1576210942281257191',

  launcherUrl:
    process.env.LAUNCHER_URL?.trim() || 'https://www.tapviethoa.online/launcher',
  libraryUrl:
    process.env.LIBRARY_URL?.trim() || 'https://www.tapviethoa.online/library',

  defaultPingEveryone: parseBoolean(process.env.DEFAULT_PING_EVERYONE, true),
  newEmbedColorHex: parseHexColorString(process.env.NEW_EMBED_COLOR, '#2ECC71'),
  updateEmbedColorHex: parseHexColorString(process.env.UPDATE_EMBED_COLOR, '#3B82F6'),
  progressEmbedColorHex: parseHexColorString(process.env.PROGRESS_EMBED_COLOR, '#EA4828'),

  spamChannelThreshold: parsePositiveInt(process.env.SPAM_CHANNEL_THRESHOLD, 3),
  spamTimeWindowSeconds: parsePositiveInt(process.env.SPAM_TIME_WINDOW_SECONDS, 15),
  spamExemptRoleIds: parseIdArray(process.env.SPAM_EXEMPT_ROLE_IDS),
  spamExemptChannelIds: parseIdArray(process.env.SPAM_EXEMPT_CHANNEL_IDS),

  enablePublisherApi: parseBoolean(process.env.ENABLE_PUBLISHER_API, true),
  apiHost: process.env.PORT
    ? '0.0.0.0'
    : process.env.API_HOST?.trim() || '127.0.0.1',
  apiPort: parsePositiveInt(process.env.PORT || process.env.API_PORT, 3102),
  publisherApiKey: process.env.PUBLISHER_API_KEY?.trim() ?? '',
  sessionSecret:
    process.env.SESSION_SECRET?.trim() ||
    process.env.PUBLISHER_API_KEY?.trim() ||
    process.env.DISCORD_TOKEN?.trim() ||
    'tapviethoa-default-secret',

  // Cloudflare R2 (tùy chọn — dùng để lưu vĩnh viễn cấu hình Web Dashboard khi chạy trên Render Free)
  r2AccountId: process.env.R2_ACCOUNT_ID?.trim() ?? '',
  r2AccessKey: process.env.R2_ACCESS_KEY?.trim() ?? '',
  r2SecretKey: process.env.R2_SECRET_KEY?.trim() ?? '',
  r2Bucket: process.env.R2_BUCKET?.trim() ?? '',
};

export function validateBotEnv(): void {
  const missing: string[] = [];
  if (!config.discordToken) missing.push('DISCORD_TOKEN');
  if (!config.clientId) missing.push('CLIENT_ID');

  if (missing.length > 0) {
    throw new Error(
      `Thiếu biến môi trường bắt buộc trong file .env: ${missing.join(', ')}.`,
    );
  }
}
