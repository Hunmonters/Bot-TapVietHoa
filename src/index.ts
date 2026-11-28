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
import { handleAntiSpamMessage } from './services/antiSpam.js';
import { startPublisherApiServer } from './api/server.js';

validateBotEnv();

async function syncGuildCommands(guildId: string): Promise<void> {
  try {
    const rest = new REST({ version: '10' }).setToken(config.discordToken);
    await rest.put(Routes.applicationGuildCommands(config.clientId, guildId), {
      body: [newCommandData.toJSON(), updateCommandData.toJSON()],
    });
    console.log(`⚡ Đã đồng bộ 2 lệnh /new và /update lên server ID: ${guildId}`);
  } catch (error) {
    console.error('⚠️ Không thể tự động đồng bộ lệnh Slash:', error);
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

    console.log(`✅ Bot đã đăng nhập thành công: ${readyClient.user.tag}`);
    console.log(
      `🛡️ Chống spam đa kênh: >= ${config.spamChannelThreshold} kênh trong ${config.spamTimeWindowSeconds}s -> Xóa tin + Kick + Báo cáo về kênh ${config.modLogChannelId}`,
    );
    if (!includeMessageContent) {
      console.warn(
        '💡 Lưu ý: Bạn chưa bật MESSAGE CONTENT INTENT trên Discord Developer Portal. Mọi lệnh /new, /update và chống spam đa kênh vẫn hoạt động bình thường (chỉ ẩn nội dung chữ mẫu trong báo cáo).',
      );
    }

    await syncGuildCommands(config.guildId);
  });

  client.on(Events.GuildCreate, async (guild) => {
    console.log(`📥 Bot vừa được thêm vào server: ${guild.name} (${guild.id})`);
    if (guild.id === config.guildId) {
      await syncGuildCommands(guild.id);
    }
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        if (interaction.commandName === 'new') {
          await executeNewCommand(interaction);
        } else if (interaction.commandName === 'update') {
          await executeUpdateCommand(interaction);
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
  let activeClient = createBotClient(true);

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

  if (config.enablePublisherApi) {
    startPublisherApiServer(activeClient);
  }
}

bootstrap().catch((error) => {
  console.error('❌ Đăng nhập Discord thất bại (kiểm tra lại DISCORD_TOKEN trong .env):', error);
  process.exit(1);
});
