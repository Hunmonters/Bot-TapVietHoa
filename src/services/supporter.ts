import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  EmbedBuilder,
  Guild,
  GuildMember,
  Message,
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

const BRAND_ORANGE_COLOR = 0xea4828;
const SUPPORTER_ROLE_COLOR = 0xff6b8b;
const SUPPORTER_DEFAULT_ROLE_NAME = '💖 Dân ủng hộ';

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

function hasImageAttachment(message: Message<true>): boolean {
  if (message.attachments.size === 0) return false;
  return message.attachments.some((att) => {
    if (att.contentType?.startsWith('image/')) return true;
    const target = `${att.name || ''} ${att.url || ''}`;
    return /\.(png|jpe?g|webp|gif|bmp)(\?|$)/i.test(target);
  });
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

  // Nếu máy chủ chưa tạo sẵn Role Dân ủng hộ -> Tự động tạo Role nổi bật nằm ngay dưới Role của Bot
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
 * Lắng nghe ảnh chuyển khoản gửi vào kênh #check-donate và gắn nút xét duyệt 1 chạm cho Admin.
 */
export async function handleCheckDonateMessage(message: Message): Promise<void> {
  if (!message.inGuild()) return;
  if (message.author.bot || message.webhookId) return;

  const settings = getGuildSettings(message.guildId);
  if (!isCheckDonateChannel(message, settings)) return;
  if (!hasImageAttachment(message)) return;

  // Bỏ qua nếu chính Admin đăng ảnh thông báo/hướng dẫn trong kênh
  if (message.member && canApproveDonation(message.member.permissions)) {
    return;
  }

  const approveBtn = new ButtonBuilder()
    .setCustomId(`${SUPPORTER_APPROVE_PREFIX}${message.author.id}`)
    .setLabel('Cấp Role Dân ủng hộ')
    .setEmoji('✅')
    .setStyle(ButtonStyle.Success);

  const dismissBtn = new ButtonBuilder()
    .setCustomId(`${SUPPORTER_DISMISS_PREFIX}${message.author.id}`)
    .setLabel('Bỏ qua')
    .setEmoji('❌')
    .setStyle(ButtonStyle.Secondary);

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(approveBtn, dismissBtn);

  await message.reply({
    content: `💖 Cảm ơn <@${message.author.id}> đã gửi ảnh xác nhận ủng hộ! Ban Quản Trị kiểm tra và bấm nút bên dưới để cấp Role nhé:`,
    components: [row],
    allowedMentions: { parse: [] },
  });
}

/**
 * Xử lý khi Admin bấm nút [✅ Cấp Role Dân ủng hộ] hoặc [❌ Bỏ qua] dưới ảnh donate.
 */
export async function handleSupporterButton(interaction: ButtonInteraction): Promise<void> {
  if (!interaction.inGuild() || !interaction.guild) return;

  if (!canApproveDonation(interaction.memberPermissions)) {
    await interaction.reply({
      content: '❌ Chỉ Trưởng Làng / Quản trị viên mới có quyền xét duyệt cấp Role!',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (interaction.customId.startsWith(SUPPORTER_DISMISS_PREFIX)) {
    await interaction.update({
      content: `⚪ Đã bỏ qua yêu cầu này (Xử lý bởi <@${interaction.user.id}>).`,
      components: [],
      allowedMentions: { parse: [] },
    });
    return;
  }

  const targetUserId = interaction.customId.slice(SUPPORTER_APPROVE_PREFIX.length).trim();
  await interaction.deferUpdate();

  try {
    const { role, dmSent } = await grantSupporterRoleAndNotify(
      interaction.guild,
      targetUserId,
    );

    const dmStatus = dmSent
      ? '📩 Đã gửi tin nhắn riêng cảm ơn'
      : '🔕 Không gửi được DM (thành viên khóa tin nhắn riêng)';

    await interaction.editReply({
      content: `✅ Đã cấp danh hiệu <@&${role.id}> cho <@${targetUserId}> (Duyệt bởi <@${interaction.user.id}>) • ${dmStatus}`,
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
