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
import { publishTranslationProgress } from '../services/publisher.js';

export const PROGRESS_MODAL_PREFIX = 'modal_progress_vh';

export const progressCommandData = new SlashCommandBuilder()
  .setName('tien-do')
  .setDescription('Đăng hoặc cập nhật thẻ Tiến Độ Việt Hóa cho dự án đang dịch')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  .setDMPermission(false);

export async function executeProgressCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (!interaction.guildId) {
    await interaction.reply({
      content: '❌ Lệnh này chỉ dùng được trong máy chủ Discord.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const modal = new ModalBuilder()
    .setCustomId(`${PROGRESS_MODAL_PREFIX}:${interaction.guildId}`)
    .setTitle('Cập nhật Tiến Độ Việt Hóa');

  const steamInput = new TextInputBuilder()
    .setCustomId('steam_input')
    .setLabel('Link Steam hoặc mã App ID (Tự lấy ảnh bìa)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('VD: https://store.steampowered.com/app/2358720/ hoặc 2358720')
    .setRequired(false);

  const gameNameInput = new TextInputBuilder()
    .setCustomId('game_name')
    .setLabel('Tên game (Bỏ trống nếu đã nhập Link Steam)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Tự động lấy từ Steam nếu để trống')
    .setRequired(false);

  const progressInput = new TextInputBuilder()
    .setCustomId('progress_pct')
    .setLabel('Tiến độ hiện tại (0 - 99%)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('VD: 65')
    .setValue('50')
    .setRequired(true);

  const expectedInput = new TextInputBuilder()
    .setCustomId('expected_release')
    .setLabel('Dự kiến ra mắt (Tùy chọn)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('VD: Tháng 12/2026 hoặc Cuối tuần này')
    .setRequired(false);

  const notesInput = new TextInputBuilder()
    .setCustomId('progress_notes')
    .setLabel('Ghi chú tiến độ (Tùy chọn)')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('VD: Đã dịch xong cốt truyện chính, đang kiểm thử font chữ trong game...')
    .setRequired(false);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(steamInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(gameNameInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(progressInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(expectedInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(notesInput),
  );

  await interaction.showModal(modal);
}

export async function handleProgressModalSubmit(
  interaction: ModalSubmitInteraction,
): Promise<void> {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const guildId = interaction.guildId ?? interaction.customId.split(':')[1] ?? '';
  const steamInput = interaction.fields.getTextInputValue('steam_input').trim();
  const gameName = interaction.fields.getTextInputValue('game_name').trim();
  const rawPct = interaction.fields.getTextInputValue('progress_pct').trim().replace('%', '');
  const expectedRelease = interaction.fields.getTextInputValue('expected_release').trim();
  const notes = interaction.fields.getTextInputValue('progress_notes').trim();

  const parsedPct = Number.parseInt(rawPct, 10);
  if (Number.isNaN(parsedPct) || parsedPct < 0 || parsedPct > 99) {
    await interaction.editReply({
      content:
        '❌ Phần trăm tiến độ phải là số từ `0` đến `99` (nếu đã xong `100%`, bạn hãy dùng lệnh `/new` để phát hành chính thức nhé!).',
    });
    return;
  }

  try {
    const result = await publishTranslationProgress(interaction.client, {
      guildId,
      steamInput: steamInput || undefined,
      gameName: gameName || undefined,
      progress: parsedPct,
      expectedRelease: expectedRelease || undefined,
      notes: notes || undefined,
    });

    const actionVerb = result.updatedExisting
      ? '🔄 Đã cập nhật trực tiếp thẻ tiến độ'
      : '🚧 Đã đăng thẻ dự án đang dịch mới';

    await interaction.editReply({
      content: `${actionVerb} cho **${result.gameNames[0]}** (**${parsedPct}%**)!\n🔗 Xem tại: ${result.messageUrl}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
    await interaction.editReply({
      content: `❌ Không thể đăng tiến độ: ${msg}`,
    });
  }
}
