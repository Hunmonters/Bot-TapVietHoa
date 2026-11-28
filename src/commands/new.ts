import crypto from 'node:crypto';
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
import { extractSteamAppId } from '../services/steam.js';
import {
  DEFAULT_TRANSLATOR_NAME,
  publishNewTranslation,
} from '../services/publisher.js';

export const NEW_MODAL_PREFIX = 'modal_new_vh:';

interface PendingNewSession {
  steamOrName: string;
  isSteamLink: boolean;
  attachmentUrl?: string;
  pingEveryone?: boolean;
  expiresAt: number;
}

const pendingSessions = new Map<string, PendingNewSession>();

function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [key, session] of pendingSessions.entries()) {
    if (session.expiresAt <= now) {
      pendingSessions.delete(key);
    }
  }
}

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

export const newCommandData = new SlashCommandBuilder()
  .setName('new')
  .setDescription('Đăng thông báo Việt Hóa Mới (tự động lấy Tên game & Ảnh bìa từ Steam)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .setDMPermission(false)
  .addStringOption((opt) =>
    opt
      .setName('steam')
      .setDescription('Link cửa hàng Steam hoặc mã Steam App ID (VD: https://store.steampowered.com/app/2849080/...)')
      .setRequired(true),
  )
  .addAttachmentOption((opt) =>
    opt
      .setName('anh_bia')
      .setDescription('Tải ảnh bìa tùy chỉnh lên nếu muốn thay thế ảnh mặc định của Steam')
      .setRequired(false),
  )
  .addBooleanOption((opt) =>
    opt
      .setName('ping_everyone')
      .setDescription('Có tag @everyone trong bài thông báo không? (Mặc định: Có)')
      .setRequired(false),
  );

export async function executeNewCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (!hasModPermission(interaction)) {
    await interaction.reply({
      content: '❌ Chỉ Quản trị viên (Admin / Moderator) mới có quyền sử dụng lệnh này.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const steamRaw = interaction.options.getString('steam', true).trim();
  const attachment = interaction.options.getAttachment('anh_bia');
  const pingEveryone = interaction.options.getBoolean('ping_everyone') ?? undefined;

  if (attachment && !attachment.contentType?.startsWith('image/')) {
    await interaction.reply({
      content: '❌ Tệp đính kèm ở mục `anh_bia` phải là định dạng hình ảnh (PNG, JPG, WEBP...).',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const isSteamLink = extractSteamAppId(steamRaw) !== null;
  if (!isSteamLink && !attachment) {
    await interaction.reply({
      content:
        '❌ Không nhận diện được Link Steam hoặc App ID hợp lệ. Nếu game không có trên Steam, hãy đính kèm thêm `anh_bia` khi gõ lệnh.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  cleanupExpiredSessions();
  const sessionId = crypto.randomBytes(6).toString('hex');
  pendingSessions.set(sessionId, {
    steamOrName: steamRaw,
    isSteamLink,
    attachmentUrl: attachment?.url,
    pingEveryone,
    expiresAt: Date.now() + 15 * 60 * 1000,
  });

  const modal = new ModalBuilder()
    .setCustomId(`${NEW_MODAL_PREFIX}${sessionId}`)
    .setTitle('Đăng Thông Báo Việt Hóa Mới');

  const buildIdInput = new TextInputBuilder()
    .setCustomId('build_id')
    .setLabel('Build ID Steam (Tùy chọn)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('VD: 16589421')
    .setRequired(false)
    .setMaxLength(60);

  const versionInput = new TextInputBuilder()
    .setCustomId('version')
    .setLabel('Phiên bản / Tiến độ (Tùy chọn)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('VD: v1.0 - Hoàn thành 100%')
    .setRequired(false)
    .setMaxLength(100);

  const notesInput = new TextInputBuilder()
    .setCustomId('notes')
    .setLabel('Lời nhắn / Ghi chú hướng dẫn')
    .setStyle(TextInputStyle.Paragraph)
    .setValue('Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰')
    .setRequired(false)
    .setMaxLength(1500);

  const nameOverrideInput = new TextInputBuilder()
    .setCustomId('game_name_override')
    .setLabel('Ghi đè Tên game (Trống = lấy từ Steam)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Chỉ điền nếu muốn đổi tên hiển thị khác với Steam')
    .setRequired(false)
    .setMaxLength(200);

  const webUrlInput = new TextInputBuilder()
    .setCustomId('web_url')
    .setLabel('Link Web riêng (Trống = mặc định)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Mặc định: https://www.tapviethoa.online/library')
    .setRequired(false)
    .setMaxLength(300);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(buildIdInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(versionInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(notesInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(nameOverrideInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(webUrlInput),
  );

  await interaction.showModal(modal);
}

export async function handleNewModalSubmit(
  interaction: ModalSubmitInteraction,
): Promise<void> {
  if (!hasModPermission(interaction)) {
    await interaction.reply({
      content: '❌ Bạn không có quyền thực hiện thao tác này.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const sessionId = interaction.customId.slice(NEW_MODAL_PREFIX.length);
  const session = pendingSessions.get(sessionId);
  pendingSessions.delete(sessionId);

  if (!session || session.expiresAt <= Date.now()) {
    await interaction.reply({
      content: '⏱️ Phiên nhập liệu đã hết hạn (quá 15 phút). Vui lòng gõ lại lệnh `/new`.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const buildId = interaction.fields.getTextInputValue('build_id').trim();
    const version = interaction.fields.getTextInputValue('version').trim();
    const notes = interaction.fields.getTextInputValue('notes').trim();
    const nameOverride = interaction.fields.getTextInputValue('game_name_override').trim();
    const webUrl = interaction.fields.getTextInputValue('web_url').trim();

    const result = await publishNewTranslation(interaction.client, {
      guildId: interaction.guildId ?? undefined,
      steamInput: session.isSteamLink ? session.steamOrName : undefined,
      gameName: nameOverride || (!session.isSteamLink ? session.steamOrName : undefined),
      coverImageUrl: session.attachmentUrl,
      buildId: buildId || undefined,
      version: version || undefined,
      translator: DEFAULT_TRANSLATOR_NAME,
      notes: notes || undefined,
      webUrl: webUrl || undefined,
      pingEveryone: session.pingEveryone,
    });

    await interaction.editReply({
      content: `✅ Đã đăng thông báo **Việt Hóa Mới** cho **${result.gameNames[0]}** thành công!\n🔗 Xem bài đăng: ${result.messageUrl}`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi không xác định';
    await interaction.editReply({
      content: `❌ Không thể đăng thông báo: ${message}`,
    });
  }
}
