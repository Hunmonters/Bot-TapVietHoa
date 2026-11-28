import { REST, Routes } from 'discord.js';
import { config, validateBotEnv } from './config.js';
import { newCommandData } from './commands/new.js';
import { updateCommandData } from './commands/update.js';

async function deployCommands(): Promise<void> {
  validateBotEnv();

  const commands = [newCommandData.toJSON(), updateCommandData.toJSON()];
  const rest = new REST({ version: '10' }).setToken(config.discordToken);

  console.log(
    `⏳ Đang đăng ký ${commands.length} lệnh Slash (/new, /update) lên Server ID: ${config.guildId}...`,
  );

  await rest.put(
    Routes.applicationGuildCommands(config.clientId, config.guildId),
    { body: commands },
  );

  console.log('✅ Đăng ký lệnh Slash thành công! Bạn có thể dùng ngay /new và /update trên Discord.');
}

deployCommands().catch((error) => {
  console.error('❌ Lỗi khi đăng ký lệnh Slash:', error);
  process.exit(1);
});
