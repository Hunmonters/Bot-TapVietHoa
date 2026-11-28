import {
  ActionRowBuilder,
  ChatInputCommandInteraction,
  MessageFlags,
  ModalBuilder,
  ModalSubmitInteraction,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import {
  extractSteamInputsFromText,
  publishUpdateTranslation,
} from '../services/publisher.js';

export const UPDATE_MODAL_PREFIX = 'modal_update_vh';

function hasModPermission(
  interaction: ChatInputCommandInteraction | ModalSubmitInteraction,
): boolean {
  const perms = interaction.memberPermissions;
  if (!perms) return false;
  return (
    perms.has(PermissionFlagsBits.Administrator) ||
    perms.has(PermissionFlagsBits.ManageGuild) ||
    perms.has(PermissionFlagsBits.ModerateMembers)
  );
}

export const updateCommandData = new SlashCommandBuilder()
  .setName('update')
  .setDescription('Thông báo các game đã cập nhật Việt Hóa cùng phiên bản mới nhất trên Steam (@everyone)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .setDMPermission(false)
  .addStringOption((opt) =>
    opt
      .setName('steam')
      .setDescription('Dán 1 hoặc nhiều link Steam (cách nhau bằng dấu cách/phẩy) để đăng ngay lập tức')
      .setRequired(false),
  );

export async function executeUpdateCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (!hasModPermission(interaction)) {
    await interaction.reply({
      content: '❌ Chỉ Quản trị viên (Admin / Moderator) mới có quyền sử dụng lệnh này.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const steamDirect = interaction.options.getString('steam')?.trim();

  // Nếu người dùng dán sẵn link Steam vào tham số lệnh -> Đăng thẳng luôn không cần hiện bảng Modal!
  if (steamDirect) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const games = extractSteamInputsFromText(steamDirect);
      const result = await publishUpdateTranslation(interaction.client, {
        guildId: interaction.guildId ?? undefined,
        games,
        pingEveryone: true,
      });

      await interaction.editReply({
        content: `✅ Đã đăng thông báo **Cập Nhật Việt Hóa** (${result.gameNames.length} game: **${result.gameNames.join(', ')}**) kèm \`@everyone\`!\n🔗 Xem bài đăng: ${result.messageUrl}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi không xác định';
      await interaction.editReply({
        content: `❌ Không thể đăng bản cập nhật: ${message}`,
      });
    }
    return;
  }

  // Nếu chỉ gõ /update trống -> Hiện 1 ô duy nhất để dán nhiều dòng link Steam cực nhanh
  const modal = new ModalBuilder()
    .setCustomId(UPDATE_MODAL_PREFIX)
    .setTitle('Cập Nhật Việt Hóa Theo Steam');

  const gamesListInput = new TextInputBuilder()
    .setCustomId('games_list')
    .setLabel('Link Steam (1 hoặc nhiều dòng, tối đa 10)')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('https://store.steampowered.com/app/2849080/\nhttps://store.steampowered.com/app/1245620/')
    .setRequired(true)
    .setMaxLength(2000);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(gamesListInput),
  );

  await interaction.showModal(modal);
}

export async function handleUpdateModalSubmit(
  interaction: ModalSubmitInteraction,
): Promise<void> {
  if (!hasModPermission(interaction)) {
    await interaction.reply({
      content: '❌ Bạn không có quyền thực hiện thao tác này.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const gamesRaw = interaction.fields.getTextInputValue('games_list');
    const games = extractSteamInputsFromText(gamesRaw);

    const result = await publishUpdateTranslation(interaction.client, {
      guildId: interaction.guildId ?? undefined,
      games,
      pingEveryone: true,
    });

    await interaction.editReply({
      content: `✅ Đã đăng thông báo **Cập Nhật Việt Hóa** (${result.gameNames.length} game: **${result.gameNames.join(', ')}**) kèm \`@everyone\`!\n🔗 Xem bài đăng: ${result.messageUrl}`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi không xác định';
    await interaction.editReply({
      content: `❌ Không thể đăng bản cập nhật: ${message}`,
    });
  }
}
