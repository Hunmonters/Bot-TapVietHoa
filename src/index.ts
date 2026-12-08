import crypto from 'node:crypto';
import {
  ActivityType,
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  REST,
  Routes,
} from 'discord.js';
import { config, validateBotEnv } from './config.js';
import {
  executeNewCommand,
  handleNewModalSubmit,
  NEW_MODAL_PREFIX,
  newCommandData,
} from './commands/new.js';
import {
  executeUpdateCommand,
  handleUpdateModalSubmit,
  UPDATE_MODAL_PREFIX,
  updateCommandData,
} from './commands/update.js';
import { executeSetupCommand, setupCommandData } from './commands/setup.js';
import { capRoleCommandData, executeCapRoleCommand } from './commands/capRole.js';
import {
  executeProgressCommand,
  handleProgressModalSubmit,
  PROGRESS_MODAL_PREFIX,
  progressCommandData,
} from './commands/progress.js';
import {
  executeMaintenanceCommand,
  handleMaintenanceModalSubmit,
  MAINTENANCE_MODAL_PREFIX,
  maintenanceCommandData,
} from './commands/maintenance.js';
import { handleAntiSpamMessage } from './services/antiSpam.js';
import {
  executeSupporterContextMenu,
  handleCheckDonateMessage,
  handleSupporterButton,
  SUPPORTER_APPROVE_PREFIX,
  SUPPORTER_CONTEXT_MENU_NAME,
  SUPPORTER_DISMISS_PREFIX,
  supporterContextMenuData,
} from './services/supporter.js';
import {
  getGuildSettings,
  initSettingsStore,
  reloadSettingsFromR2,
  updateGuildSettings,
} from './services/settingsStore.js';
import { isR2Configured } from './services/r2Storage.js';
import { startPublisherApiServer } from './api/server.js';

validateBotEnv();

const ALL_COMMANDS = [
  newCommandData.toJSON(),
  updateCommandData.toJSON(),
  progressCommandData.toJSON(),
  maintenanceCommandData.toJSON(),
  setupCommandData.toJSON(),
  capRoleCommandData.toJSON(),
  supporterContextMenuData.toJSON(),
];

const COMMANDS_SCHEMA_HASH = crypto
  .createHash('sha256')
  .update(JSON.stringify(ALL_COMMANDS))
  .digest('hex')
  .slice(0, 16);

async function syncCommandsForGuild(
  guildId: string,
  guildName?: string,
  force = false,
): Promise<void> {
  const currentSettings = getGuildSettings(guildId);
  if (!force && currentSettings.syncedCommandsHash === COMMANDS_SCHEMA_HASH) {
    console.log(
      `⚡ Bỏ qua PUT /commands cho ${guildName ? `${guildName} (${guildId})` : guildId} (đã đồng bộ sẵn hash ${COMMANDS_SCHEMA_HASH}).`,
    );
    return;
  }

  try {
    const rest = new REST({
      version: '10',
      timeout: 20_000,
      retries: 1,
      rejectOnRateLimit: (info) => info.timeToReset > 15_000,
    }).setToken(config.discordToken);
    await rest.put(Routes.applicationGuildCommands(config.clientId, guildId), {
      body: ALL_COMMANDS,
    });
    updateGuildSettings(guildId, { syncedCommandsHash: COMMANDS_SCHEMA_HASH });
    console.log(
      `⚡ Đã đồng bộ lệnh (/new, /update, /tien-do, /bao-tri, /setup, /cap-role) cho máy chủ: ${guildName ? `${guildName} (${guildId})` : guildId}`,
    );
  } catch (error) {
    console.error(`⚠️ Không thể đồng bộ lệnh cho máy chủ ${guildId}:`, error);
  }
}

function createBotClient(includeMessageContent: boolean): Client {
  const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages];
  if (includeMessageContent) {
    intents.push(GatewayIntentBits.MessageContent);
  }

  const client = new Client({
    intents,
    rest: {
      timeout: 25_000,
      retries: 1,
      rejectOnRateLimit: (info) => info.timeToReset > 15_000,
    },
    presence: {
      status: 'online',
      activities: [
        {
          name: 'tapviethoa.online',
          type: ActivityType.Custom,
          state: '🎮 tapviethoa.online',
        },
      ],
    },
  });

  client.on(Events.Error, (error) => {
    console.error('⚠️ Lỗi kết nối Discord Client (tự động khôi phục):', error);
  });

  client.on(Events.ShardError, (error, shardId) => {
    console.error(`⚠️ Lỗi WebSocket Shard #${shardId} (tự động kết nối lại):`, error);
  });

  client.on(Events.ShardResume, () => {
    client.user?.setPresence({
      status: 'online',
      activities: [
        {
          name: 'tapviethoa.online',
          type: ActivityType.Custom,
          state: '🎮 tapviethoa.online',
        },
      ],
    });
  });

  client.once(Events.ClientReady, async (readyClient) => {
    readyClient.user.setPresence({
      status: 'online',
      activities: [
        {
          name: 'tapviethoa.online',
          type: ActivityType.Custom,
          state: '🎮 tapviethoa.online',
        },
      ],
    });

    console.log(
      `✅ Bot đã trực tuyến: ${readyClient.user.tag} (đang tham gia ${readyClient.guilds.cache.size} máy chủ)`,
    );

    if (!includeMessageContent) {
      console.warn(
        '💡 Chưa bật MESSAGE CONTENT INTENT trên Discord Developer Portal (cần bật để nhận diện ảnh trong kênh #check-donate).',
      );
    }

    await Promise.all(
      readyClient.guilds.cache.map((guild) => syncCommandsForGuild(guild.id, guild.name)),
    );
  });

  client.on(Events.GuildCreate, async (guild) => {
    console.log(`📥 Bot vừa được mời vào máy chủ mới: ${guild.name} (${guild.id})`);
    await syncCommandsForGuild(guild.id, guild.name, true);
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        if (interaction.commandName === 'new') {
          await executeNewCommand(interaction);
        } else if (interaction.commandName === 'update') {
          await executeUpdateCommand(interaction);
        } else if (interaction.commandName === 'tien-do') {
          await executeProgressCommand(interaction);
        } else if (interaction.commandName === 'bao-tri') {
          await executeMaintenanceCommand(interaction);
        } else if (interaction.commandName === 'setup') {
          await executeSetupCommand(interaction);
        } else if (interaction.commandName === 'cap-role') {
          await executeCapRoleCommand(interaction);
        }
        return;
      }

      if (interaction.isMessageContextMenuCommand()) {
        if (interaction.commandName === SUPPORTER_CONTEXT_MENU_NAME) {
          await executeSupporterContextMenu(interaction);
        }
        return;
      }

      if (interaction.isButton()) {
        if (
          interaction.customId.startsWith(SUPPORTER_APPROVE_PREFIX) ||
          interaction.customId.startsWith(SUPPORTER_DISMISS_PREFIX)
        ) {
          await handleSupporterButton(interaction);
        }
        return;
      }

      if (interaction.isModalSubmit()) {
        if (interaction.customId.startsWith(NEW_MODAL_PREFIX)) {
          await handleNewModalSubmit(interaction);
        } else if (interaction.customId.startsWith(UPDATE_MODAL_PREFIX)) {
          await handleUpdateModalSubmit(interaction);
        } else if (interaction.customId.startsWith(PROGRESS_MODAL_PREFIX)) {
          await handleProgressModalSubmit(interaction);
        } else if (interaction.customId.startsWith(MAINTENANCE_MODAL_PREFIX)) {
          await handleMaintenanceModalSubmit(interaction);
        }
      }
    } catch (error) {
      console.error('❌ Lỗi khi xử lý Interaction:', error);
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction
          .reply({
            content: '❌ Đã xảy ra lỗi ngoài ý muốn khi xử lý thao tác.',
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => null);
      }
    }
  });

  client.on(Events.MessageCreate, async (message) => {
    try {
      await handleAntiSpamMessage(message);
      await handleCheckDonateMessage(message);
    } catch (error) {
      console.error('❌ Lỗi khi xử lý tin nhắn mới:', error);
    }
  });

  return client;
}

const KEEP_ALIVE_INTERVAL_MS = 8 * 60 * 1000; // 8 phút (< ngưỡng ngủ đông 15 phút của Render Free)

function startRenderKeepAlive(): void {
  const externalBase = (
    process.env.RENDER_EXTERNAL_URL ||
    process.env.KEEPALIVE_URL ||
    (process.env.PORT ? config.dashboardBaseUrl : '')
  )
    ?.trim()
    .replace(/\/+$/, '');

  if (!externalBase || !externalBase.startsWith('http')) {
    return;
  }

  const healthUrl = externalBase.endsWith('/api/health')
    ? externalBase
    : `${externalBase}/api/health`;

  console.log(`🔄 Đã bật Keep-Alive chống ngủ đông Render (mỗi 8 phút): ${healthUrl}`);

  const timer = setInterval(async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      const res = await fetch(healthUrl, {
        method: 'GET',
        headers: { 'User-Agent': 'TapVietHoa-KeepAlive/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) {
        console.warn(`⚠️ Keep-Alive trả về HTTP ${res.status}`);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`⚠️ Keep-Alive tạm gián đoạn: ${msg}`);
    }
  }, KEEP_ALIVE_INTERVAL_MS);

  timer.unref();
}

let lastLoginError = '';
let loginAttempts = 0;

export function getBotLoginDiagnostics(): { attempts: number; lastError: string } {
  return { attempts: loginAttempts, lastError: lastLoginError };
}

async function probeDiscordGateway(): Promise<
  { ok: true } | { ok: false; retryAfterSec: number; reason: string }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch('https://discord.com/api/v10/gateway/bot', {
      method: 'GET',
      headers: {
        Authorization: `Bot ${config.discordToken}`,
        'User-Agent': 'DiscordBot (https://tapviethoa.online, 1.0)',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      return { ok: true };
    }

    if (res.status === 401) {
      throw new Error('An invalid token was provided (HTTP 401)');
    }

    if (res.status === 429) {
      const retryHeader = Number.parseFloat(res.headers.get('retry-after') || '');
      const retrySec = Number.isFinite(retryHeader)
        ? Math.min(300, Math.max(30, Math.ceil(retryHeader) + 3))
        : 60;
      const isCloudflare =
        (res.headers.get('content-type') || '').includes('text/html') ||
        res.headers.get('server')?.toLowerCase().includes('cloudflare');
      return {
        ok: false,
        retryAfterSec: retrySec,
        reason: isCloudflare
          ? `IP dùng chung Render bị Cloudflare/Discord giới hạn 429 (chờ ${retrySec}s)`
          : `Discord API 429 (chờ ${retrySec}s)`,
      };
    }

    return {
      ok: false,
      retryAfterSec: 30,
      reason: `Discord Gateway trả về HTTP ${res.status}`,
    };
  } catch (err) {
    clearTimeout(timer);
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('invalid token')) throw err;
    return { ok: false, retryAfterSec: 20, reason: `Lỗi kết nối Gateway: ${msg}` };
  }
}

async function loginWithRetry(
  initialIntentsWithContent: boolean,
  onClientCreated: (c: Client | null) => void,
): Promise<Client> {
  let includeContent = initialIntentsWithContent;

  while (true) {
    loginAttempts += 1;
    const probe = await probeDiscordGateway();
    if (!probe.ok) {
      lastLoginError = probe.reason.slice(0, 220);
      console.warn(
        `⏳ [Lần #${loginAttempts}] ${probe.reason}. Tạm nghỉ đúng chuẩn ${probe.retryAfterSec}s rồi thử lại...`,
      );
      await new Promise((resolve) => setTimeout(resolve, probe.retryAfterSec * 1000));
      continue;
    }

    const client = createBotClient(includeContent);
    onClientCreated(client);
    try {
      await client.login(config.discordToken);
      lastLoginError = '';
      return client;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      lastLoginError = msg.slice(0, 220);
      client.destroy();
      onClientCreated(null);

      if (includeContent && msg.includes('Used disallowed intents')) {
        includeContent = false;
        continue;
      }

      if (msg.includes('An invalid token was provided')) {
        throw error;
      }

      const delaySec = Math.min(60, 15 * loginAttempts);
      console.error(
        `⚠️ Đăng nhập Discord lần #${loginAttempts} gặp sự cố (${msg}). Thử lại sau ${delaySec}s...`,
      );
      await new Promise((resolve) => setTimeout(resolve, delaySec * 1000));
    }
  }
}

process.on('unhandledRejection', (reason) => {
  console.error('⚠️ Unhandled Promise Rejection (đã giữ Bot không bị sập):', reason);
});

process.on('uncaughtException', (error) => {
  console.error('⚠️ Uncaught Exception (đã giữ Bot không bị sập):', error);
});

async function bootstrap(): Promise<void> {
  let activeClient: Client | null = null;

  if (config.enablePublisherApi) {
    startPublisherApiServer(() => activeClient, getBotLoginDiagnostics);
  }

  startRenderKeepAlive();

  await initSettingsStore();

  // Tự động đồng bộ cấu hình từ R2 mỗi 60 giây để nhận ngay mọi thay đổi lưu trên Web Vercel
  if (isR2Configured()) {
    const syncTimer = setInterval(() => {
      void reloadSettingsFromR2(55_000);
    }, 60_000);
    syncTimer.unref();
    console.log('🔄 [SettingsStore] Đã bật đồng bộ nóng từ Cloudflare R2 mỗi 60 giây.');
  }

  activeClient = await loginWithRetry(true, (c) => {
    activeClient = c;
  });
}

bootstrap().catch((error) => {
  console.error('❌ Khởi động Bot thất bại nghiêm trọng:', error);
  process.exit(1);
});
