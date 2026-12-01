import {
  ActionRowBuilder,
  ApplicationCommandType,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  ContextMenuCommandBuilder,
  EmbedBuilder,
  Guild,
  GuildMember,
  Message,
  MessageContextMenuCommandInteraction,
  MessageFlags,
  PermissionFlagsBits,
  Role,
} from 'discord.js';
import {
  getGuildSettings,
  GuildSettings,
  updateGuildSettings,
} from './settingsStore.js';

export const SUPPORTER_APPROVE_PREFIX = 'supporter_approve:';
export const SUPPORTER_DISMISS_PREFIX = 'supporter_dismiss:';
export const SUPPORTER_CONTEXT_MENU_NAME = 'Cấp Role Dân ủng hộ';

const BRAND_ORANGE_COLOR = 0xea4828;
const PENDING_AMBER_COLOR = 0xff9f1c;
const APPROVED_GREEN_COLOR = 0x2ecc71;
const SUPPORTER_ROLE_COLOR = 0xff6b8b;
const SUPPORTER_DEFAULT_ROLE_NAME = '💖 Dân ủng hộ';

/**
 * Menu chuột phải vào tin nhắn -> Apps -> "Cấp Role Dân ủng hộ" (phản hồi ẩn 100% chỉ mình Admin thấy)
 */
export const supporterContextMenuData = new ContextMenuCommandBuilder()
  .setName(SUPPORTER_CONTEXT_MENU_NAME)
  .setType(ApplicationCommandType.Message)
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
  .setDMPermission(false);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function isCheckDonateChannel(message: Message<true>, settings: GuildSettings): boolean {
  if (settings.checkDonateChannelId) {
    return message.channelId === settings.checkDonateChannelId;
  }
  const chName = 'name' in message.channel && message.channel.name ? message.channel.name : '';
  return normalizeText(chName).includes('checkdonate');
}

function getFirstImageAttachmentUrl(message: Message<true>): string | null {
  for (const att of message.attachments.values()) {
    if (att.contentType?.startsWith('image/')) return att.url;
    const target = `${att.name || ''} ${att.url || ''}`;
    if (/\.(png|jpe?g|webp|gif|bmp)(\?|$)/i.test(target)) {
      return att.url;
    }
  }
  return null;
}

function canApproveDonation(perms: Readonly<{ has: (bit: bigint) => boolean }> | null): boolean {
  if (!perms) return false;
  return (
    perms.has(PermissionFlagsBits.Administrator) ||
    perms.has(PermissionFlagsBits.ManageGuild) ||
    perms.has(PermissionFlagsBits.ManageRoles)
  );
}

/**
 * Tìm Role "Dân ủng hộ" trong máy chủ (hoặc tự động khởi tạo Role mới nếu chưa tồn tại).
 */
export async function resolveOrCreateSupporterRole(
  guild: Guild,
  settings: GuildSettings,
): Promise<Role> {
  await guild.roles.fetch().catch(() => null);

  if (settings.supporterRoleId) {
    const configured = guild.roles.cache.get(settings.supporterRoleId);
    if (configured) return configured;
  }

  const matched = guild.roles.cache.find((r) => {
    if (r.managed || r.id === guild.id) return false;
    return normalizeText(r.name).includes('danungho');
  });

  if (matched) {
    updateGuildSettings(guild.id, { supporterRoleId: matched.id });
    return matched;
  }

  const botMember = await guild.members.fetchMe().catch(() => null);
  const highestBotPos = botMember?.roles.highest.position ?? 1;
  const targetPosition = Math.max(1, highestBotPos - 1);

  const created = await guild.roles.create({
    name: SUPPORTER_DEFAULT_ROLE_NAME,
    color: SUPPORTER_ROLE_COLOR,
    hoist: true,
    mentionable: false,
    position: targetPosition,
    reason: 'Tự động tạo Role Dân ủng hộ cho cộng đồng Tạp Việt Hóa',
  });

  updateGuildSettings(guild.id, { supporterRoleId: created.id });
  return created;
}

/**
 * Cấp Role "Dân ủng hộ" cho thành viên và gửi thẻ Tin nhắn riêng (DM) cảm ơn.
 */
export async function grantSupporterRoleAndNotify(
  guild: Guild,
  targetUserId: string,
): Promise<{ member: GuildMember; role: Role; dmSent: boolean }> {
  const settings = getGuildSettings(guild.id);
  const member = await guild.members.fetch(targetUserId).catch(() => null);
  if (!member) {
    throw new Error('Không tìm thấy thành viên này trong máy chủ (có thể họ đã rời máy chủ).');
  }

  const role = await resolveOrCreateSupporterRole(guild, settings);
  await member.roles.add(role, 'Admin xác nhận ủng hộ và cấp Role Dân ủng hộ');

  const displayName = member.displayName || member.user.globalName || member.user.username;
  const checkChMention = settings.checkDonateChannelId
    ? `<#${settings.checkDonateChannelId}>`
    : '`#check-donate`';

  const thankEmbed = new EmbedBuilder()
    .setColor(BRAND_ORANGE_COLOR)
    .setTitle('💖 Cảm ơn bạn đã đồng hành cùng Tạp Việt Hóa!')
    .setDescription(
      [
        `Chào **${displayName}**,`,
        '',
        `Ban Quản Trị **${guild.name}** đã xác nhận khoản ủng hộ của bạn tại kênh ${checkChMention} và vừa gửi tặng bạn danh hiệu **${role.name}** trên máy chủ!`,
        '',
        'Sự đóng góp của bạn là nguồn động lực và kinh phí quý giá để đội ngũ duy trì máy chủ tải bản dịch cũng như thực hiện thêm nhiều dự án Việt hóa game mới cho cộng đồng.',
        '',
        'Chúc bạn luôn có những giờ phút trải nghiệm game tiếng Việt thật trọn vẹn! 🥰',
        '',
        '*Chân thành cảm ơn,*',
        '**Đội ngũ Tạp Việt Hóa**',
      ].join('\n'),
    )
    .setFooter({ text: `${guild.name} • Tri ân Dân ủng hộ` })
    .setTimestamp();

  const botAvatar = guild.client.user?.displayAvatarURL({ size: 128 });
  if (botAvatar) {
    thankEmbed.setThumbnail(botAvatar);
  }

  let dmSent = false;
  try {
    await member.send({ embeds: [thankEmbed] });
    dmSent = true;
  } catch {
    dmSent = false;
  }

  return { member, role, dmSent };
}

/**
 * Lắng nghe ảnh chuyển khoản trong #check-donate:
 * KHÔNG trả lời công khai vào kênh, mà gửi thẻ duyệt + ảnh bill thẳng vào Tin nhắn riêng (DM) của Chủ máy chủ / Admin!
 */
export async function handleCheckDonateMessage(message: Message): Promise<void> {
  if (!message.inGuild()) return;
  if (message.author.bot || message.webhookId) return;

  const settings = getGuildSettings(message.guildId);
  if (!isCheckDonateChannel(message, settings)) return;

  const firstImageUrl = getFirstImageAttachmentUrl(message);
  if (!firstImageUrl) return;

  const approveBtn = new ButtonBuilder()
    .setCustomId(`${SUPPORTER_APPROVE_PREFIX}${message.guildId}:${message.author.id}`)
    .setLabel('Cấp Role Dân ủng hộ')
    .setEmoji('✅')
    .setStyle(ButtonStyle.Success);

  const dismissBtn = new ButtonBuilder()
    .setCustomId(`${SUPPORTER_DISMISS_PREFIX}${message.guildId}:${message.author.id}`)
    .setLabel('Bỏ qua')
    .setEmoji('❌')
    .setStyle(ButtonStyle.Secondary);

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(approveBtn, dismissBtn);

  const noteContent = message.content?.trim()
    ? `\n💬 **Lời nhắn kèm theo:** ${message.content.trim().slice(0, 500)}`
    : '';

  const reviewEmbed = new EmbedBuilder()
    .setColor(PENDING_AMBER_COLOR)
    .setTitle('💸 Có ảnh xác nhận Ủng Hộ mới chờ duyệt!')
    .setThumbnail(message.author.displayAvatarURL({ size: 128 }))
    .setDescription(
      [
        `🏠 **Máy chủ:** **${message.guild.name}**`,
        `👤 **Người gửi:** **${message.author.tag}** (<@${message.author.id}>)`,
        `🔗 **Xem tin nhắn gốc:** [Nhấn để mở trên kênh](${message.url})` + noteContent,
      ].join('\n'),
    )
    .setImage(firstImageUrl)
    .setFooter({ text: `ID người gửi: ${message.author.id}` })
    .setTimestamp();

  // Gửi riêng tư qua DM cho Chủ máy chủ (và Admin đã cấu hình trên Web nếu khác Chủ máy chủ)
  const recipientIds = new Set<string>([message.guild.ownerId]);
  if (settings.approverUserId && /^\d{15,22}$/.test(settings.approverUserId)) {
    recipientIds.add(settings.approverUserId);
  }

  for (const adminId of recipientIds) {
    const adminUser = await message.client.users.fetch(adminId).catch(() => null);
    if (adminUser) {
      await adminUser
        .send({
          embeds: [reviewEmbed],
          components: [row],
        })
        .catch(() => null);
    }
  }
}

function parseSupporterCustomId(
  rawCustomId: string,
  prefix: string,
  fallbackGuildId: string | null,
): { guildId: string; targetUserId: string } | null {
  const rest = rawCustomId.slice(prefix.length).trim();
  const parts = rest.split(':');
  if (parts.length === 2 && parts[0] && parts[1]) {
    return { guildId: parts[0], targetUserId: parts[1] };
  }
  if (parts.length === 1 && parts[0] && fallbackGuildId) {
    return { guildId: fallbackGuildId, targetUserId: parts[0] };
  }
  return null;
}

/**
 * Xử lý khi Admin bấm nút [✅ Cấp Role Dân ủng hộ] hoặc [❌ Bỏ qua] ngay trong Tin nhắn riêng (DM).
 */
export async function handleSupporterButton(interaction: ButtonInteraction): Promise<void> {
  const isDismiss = interaction.customId.startsWith(SUPPORTER_DISMISS_PREFIX);
  const prefix = isDismiss ? SUPPORTER_DISMISS_PREFIX : SUPPORTER_APPROVE_PREFIX;
  const parsed = parseSupporterCustomId(
    interaction.customId,
    prefix,
    interaction.guildId,
  );

  if (!parsed) {
    await interaction.reply({
      content: '❌ Dữ liệu nút bấm không hợp lệ.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const guild =
    interaction.client.guilds.cache.get(parsed.guildId) ||
    (await interaction.client.guilds.fetch(parsed.guildId).catch(() => null));

  if (!guild) {
    await interaction.reply({
      content: '❌ Không tìm thấy máy chủ tương ứng.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  // Xác minh người bấm là Chủ máy chủ hoặc Admin có quyền Quản lý Vai trò trên máy chủ đó
  let authorized = guild.ownerId === interaction.user.id;
  if (!authorized) {
    const clickerMember = await guild.members.fetch(interaction.user.id).catch(() => null);
    authorized = Boolean(clickerMember && canApproveDonation(clickerMember.permissions));
  }

  if (!authorized) {
    await interaction.reply({
      content: '❌ Chỉ Trưởng Làng / Quản trị viên mới có quyền xét duyệt cấp Role!',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (isDismiss) {
    const oldEmbed = interaction.message.embeds[0];
    const dismissedEmbed = oldEmbed
      ? EmbedBuilder.from(oldEmbed)
          .setColor(0x64748b)
          .setTitle('⚪ Đã bỏ qua ảnh này')
      : undefined;

    await interaction.update({
      content: dismissedEmbed ? undefined : '⚪ Đã bỏ qua yêu cầu này.',
      embeds: dismissedEmbed ? [dismissedEmbed] : [],
      components: [],
    });
    return;
  }

  await interaction.deferUpdate();

  try {
    const { member, role, dmSent } = await grantSupporterRoleAndNotify(
      guild,
      parsed.targetUserId,
    );

    const dmStatus = dmSent
      ? '📩 Đã gửi tin nhắn riêng cảm ơn'
      : '🔕 Không gửi được DM (thành viên khóa tin nhắn riêng)';

    const oldEmbed = interaction.message.embeds[0];
    const approvedEmbed = oldEmbed
      ? EmbedBuilder.from(oldEmbed)
          .setColor(APPROVED_GREEN_COLOR)
          .setTitle(`✅ Đã duyệt & cấp danh hiệu ${role.name}`)
      : undefined;

    await interaction.editReply({
      content: `✅ Đã cấp **${role.name}** cho **${member.user.tag}** trên máy chủ **${guild.name}** • ${dmStatus}`,
      embeds: approvedEmbed ? [approvedEmbed] : [],
      components: [],
      allowedMentions: { parse: [] },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Lỗi không xác định';
    await interaction.followUp({
      content: `❌ Không thể cấp Role: ${msg}\n*(Hãy kiểm tra quyền Quản lý Vai trò và đảm bảo Role của Bot nằm cao hơn Role Dân ủng hộ).*`,
      flags: MessageFlags.Ephemeral,
    });
  }
}

/**
 * Xử lý khi Admin bấm Chuột phải vào tin nhắn ảnh -> Ứng dụng (Apps) -> "Cấp Role Dân ủng hộ"
 * Phản hồi 100% Ephemeral (Chỉ mình bạn thấy ngay trong kênh #check-donate!)
 */
export async function executeSupporterContextMenu(
  interaction: MessageContextMenuCommandInteraction,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.guild) {
    await interaction.reply({
      content: '❌ Thao tác này chỉ dùng được bên trong máy chủ Discord.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (!canApproveDonation(interaction.memberPermissions)) {
    await interaction.reply({
      content: '❌ Chỉ Trưởng Làng / Quản trị viên mới có quyền cấp Role Dân ủng hộ!',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const targetUser = interaction.targetMessage.author;
  if (targetUser.bot) {
    await interaction.reply({
      content: '❌ Tin nhắn này là của Bot, không thể cấp danh hiệu Dân ủng hộ.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const { role, dmSent } = await grantSupporterRoleAndNotify(
      interaction.guild,
      targetUser.id,
    );

    const dmStatus = dmSent
      ? '📩 Đã gửi thẻ cảm ơn vào hộp thư riêng của thành viên.'
      : '🔕 Đã gắn Role nhưng không gửi được DM (thành viên khóa tin nhắn riêng).';

    await interaction.editReply({
      content: `✅ Đã cấp danh hiệu <@&${role.id}> cho <@${targetUser.id}> thành công! *(Chỉ mình bạn thấy thông báo này)*\n${dmStatus}`,
      allowedMentions: { parse: [] },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Lỗi không xác định';
    await interaction.editReply({
      content: `❌ Không thể cấp Role: ${msg}`,
    });
  }
}
