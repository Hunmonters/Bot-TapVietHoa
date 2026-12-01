import { REST, Routes } from 'discord.js';
import { config, validateBotEnv } from './config.js';
import { newCommandData } from './commands/new.js';
import { updateCommandData } from './commands/update.js';
import { setupCommandData } from './commands/setup.js';
import { capRoleCommandData } from './commands/capRole.js';
import { supporterContextMenuData } from './services/supporter.js';

async function deployCommands(): Promise<void> {
  validateBotEnv();

  const commands = [
    newCommandData.toJSON(),
    updateCommandData.toJSON(),
    setupCommandData.toJSON(),
    capRoleCommandData.toJSON(),
    supporterContextMenuData.toJSON(),
  ];
  const rest = new REST({ version: '10' }).setToken(config.discordToken);

  if (config.guildId) {
    console.log(`⏳ Đang đăng ký ${commands.length} lệnh lên máy chủ ID: ${config.guildId}...`);
    await rest.put(
      Routes.applicationGuildCommands(config.clientId, config.guildId),
      { body: commands },
    );
  } else {
    console.log(`⏳ Đang đăng ký ${commands.length} lệnh toàn cục (Global)...`);
    await rest.put(Routes.applicationCommands(config.clientId), { body: commands });
  }

  console.log('✅ Đăng ký lệnh Slash (/new, /update, /setup, /cap-role) thành công!');
}

deployCommands().catch((error) => {
  console.error('❌ Lỗi khi đăng ký lệnh Slash:', error);
  process.exit(1);
});
