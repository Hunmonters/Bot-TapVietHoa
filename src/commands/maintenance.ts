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
import { publishMaintenanceNotice } from '../services/publisher.js';

export const MAINTENANCE_MODAL_PREFIX = 'modal_maintenance_vh';

export const maintenanceCommandData = new SlashCommandBuilder()
  .setName('bao-tri')
  .setDescription('Đăng thẻ đồ họa Thông Báo Bảo Trì hệ thống tại kênh hiện tại')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .setDMPermission(false)
  .addBooleanOption((opt) =>
    opt
      .setName('tag_everyone')
      .setDescription('Có đính kèm @everyone hay không (mặc định: Không)')
      .setRequired(false),
  );

export async function executeMaintenanceCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (!interaction.guildId) {
    await interaction.reply({
      content: '❌ Lệnh này chỉ dùng được trong máy chủ Discord.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const pingFlag = interaction.options.getBoolean('tag_everyone') ? '1' : '0';

  const modal = new ModalBuilder()
    .setCustomId(`${MAINTENANCE_MODAL_PREFIX}:${interaction.guildId}:${interaction.channelId}:${pingFlag}`)
    .setTitle('Đăng Thông Báo Bảo Trì');

  const titleInput = new TextInputBuilder()
    .setCustomId('maint_title')
    .setLabel('Tên hệ thống bảo trì')
    .setStyle(TextInputStyle.Short)
    .setValue('Tạp Việt Hóa Launcher')
    .setRequired(true);

  const subInput = new TextInputBuilder()
    .setCustomId('maint_subtitle')
    .setLabel('Tiêu đề phụ nổi bật (chữ đỏ)')
    .setStyle(TextInputStyle.Short)
    .setValue('Đang bảo trì hệ thống')
    .setRequired(true);

  const descInput = new TextInputBuilder()
    .setCustomId('maint_desc')
    .setLabel('Nội dung thông báo')
    .setStyle(TextInputStyle.Paragraph)
    .setValue(
      'Nhằm mang đến trải nghiệm tốt hơn, chúng tôi sẽ bảo trì hệ thống Tạp Việt Hóa Launcher.',
    )
    .setRequired(true);

  const startInput = new TextInputBuilder()
    .setCustomId('maint_start')
    .setLabel('Thời gian bắt đầu')
    .setStyle(TextInputStyle.Short)
    .setValue('22:00')
    .setRequired(true);

  const endInput = new TextInputBuilder()
    .setCustomId('maint_end')
    .setLabel('Dự kiến hoàn tất')
    .setStyle(TextInputStyle.Short)
    .setValue('23:00')
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(subInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(descInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(startInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(endInput),
  );

  await interaction.showModal(modal);
}

export async function handleMaintenanceModalSubmit(
  interaction: ModalSubmitInteraction,
): Promise<void> {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const [, guildId, channelId, pingFlag] = interaction.customId.split(':');
  const title = interaction.fields.getTextInputValue('maint_title').trim();
  const subtitle = interaction.fields.getTextInputValue('maint_subtitle').trim();
  const description = interaction.fields.getTextInputValue('maint_desc').trim();
  const startTime = interaction.fields.getTextInputValue('maint_start').trim();
  const endTime = interaction.fields.getTextInputValue('maint_end').trim();

  try {
    const result = await publishMaintenanceNotice(interaction.client, {
      guildId: interaction.guildId || guildId,
      channelIdOverride: channelId || interaction.channelId || undefined,
      title,
      subtitle,
      description,
      startTime,
      endTime,
      pingEveryone: pingFlag === '1',
    });

    await interaction.editReply({
      content: `✅ Đã đăng thẻ **Thông Báo Bảo Trì** thành công!\n🔗 Xem tại: ${result.messageUrl}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
    await interaction.editReply({
      content: `❌ Không thể đăng thông báo bảo trì: ${msg}`,
    });
  }
}
