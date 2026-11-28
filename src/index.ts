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
import { handleAntiSpamMessage } from './services/antiSpam.js';
import { initSettingsStore } from './services/settingsStore.js';
import { startPublisherApiServer } from './api/server.js';

validateBotEnv();

const ALL_COMMANDS = [
  newCommandData.toJSON(),
  updateCommandData.toJSON(),
  setupCommandData.toJSON(),
];

async function syncCommandsForGuild(guildId: string, guildName?: string): Promise<void> {
  try {
    const rest = new REST({ version: '10' }).setToken(config.discordToken);
    await rest.put(Routes.applicationGuildCommands(config.clientId, guildId), {
      body: ALL_COMMANDS,
    });
    console.log(
      `⚡ Đã đồng bộ lệnh (/new, /update, /setup) cho máy chủ: ${guildName ? `${guildName} (${guildId})` : guildId}`,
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
        '💡 Chưa bật MESSAGE CONTENT INTENT trên Discord Developer Portal (chống spam đa kênh và các lệnh vẫn hoạt động bình thường).',
      );
    }

    // Tự động đồng bộ lệnh cho toàn bộ máy chủ Bot đang tham gia (Multi-Server)
    await Promise.all(
      readyClient.guilds.cache.map((guild) => syncCommandsForGuild(guild.id, guild.name)),
    );
  });

  client.on(Events.GuildCreate, async (guild) => {
    console.log(`📥 Bot vừa được mời vào máy chủ mới: ${guild.name} (${guild.id})`);
    await syncCommandsForGuild(guild.id, guild.name);
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        if (interaction.commandName === 'new') {
          await executeNewCommand(interaction);
        } else if (interaction.commandName === 'update') {
          await executeUpdateCommand(interaction);
        } else if (interaction.commandName === 'setup') {
          await executeSetupCommand(interaction);
        }
        return;
      }

      if (interaction.isModalSubmit()) {
        if (interaction.customId.startsWith(NEW_MODAL_PREFIX)) {
          await handleNewModalSubmit(interaction);
        } else if (interaction.customId.startsWith(UPDATE_MODAL_PREFIX)) {
          await handleUpdateModalSubmit(interaction);
        }
      }
    } catch (error) {
      console.error('❌ Lỗi khi xử lý Interaction:', error);
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction
          .reply({
            content: '❌ Đã xảy ra lỗi ngoài ý muốn khi xử lý lệnh.',
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => null);
      }
    }
  });

  client.on(Events.MessageCreate, async (message) => {
    try {
      await handleAntiSpamMessage(message);
    } catch (error) {
      console.error('❌ Lỗi trong bộ lọc Anti-Spam:', error);
    }
  });

  return client;
}

async function bootstrap(): Promise<void> {
  let activeClient: Client | null = null;

  // Mở cổng Web Dashboard & Health Check ngay lập tức cho Render & UptimeRobot
  if (config.enablePublisherApi) {
    startPublisherApiServer(() => activeClient);
  }

  // Nạp cấu hình nóng đã lưu từ Cloudflare R2 (hoặc file cục bộ)
  await initSettingsStore();

  activeClient = createBotClient(true);
  try {
    await activeClient.login(config.discordToken);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Used disallowed intents')) {
      activeClient.destroy();
      activeClient = createBotClient(false);
      await activeClient.login(config.discordToken);
    } else {
      throw error;
    }
  }
}

bootstrap().catch((error) => {
  console.error('❌ Khởi động Bot thất bại:', error);
  process.exit(1);
});
