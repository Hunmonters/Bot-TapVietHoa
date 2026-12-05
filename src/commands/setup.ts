import {
  ChannelType,
  ChatInputCommandInteraction,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import { config } from '../config.js';
import {
  getGuildSettings,
  updateGuildSettings,
} from '../services/settingsStore.js';

export const setupCommandData = new SlashCommandBuilder()
  .setName('setup')
  .setDescription('Cấu hình nhanh kênh đăng Việt hóa, chống spam & kênh check-donate')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .setDMPermission(false)
  .addChannelOption((opt) =>
    opt
      .setName('kenh_new')
      .setDescription('Kênh đăng thông báo Việt Hóa Mới (/new)')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setRequired(false),
  )
  .addChannelOption((opt) =>
    opt
      .setName('kenh_update')
      .setDescription('Kênh đăng thông báo Cập Nhật (/update)')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setRequired(false),
  )
  .addChannelOption((opt) =>
    opt
      .setName('kenh_tien_do')
      .setDescription('Kênh đăng & cập nhật thẻ Tiến Độ Việt Hóa (/tien-do)')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setRequired(false),
  )
  .addChannelOption((opt) =>
    opt
      .setName('kenh_bao_cao')
      .setDescription('Kênh nhận biên bản xử lý spam / tài khoản bị hack')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setRequired(false),
  )
  .addChannelOption((opt) =>
    opt
      .setName('kenh_check_donate')
      .setDescription('Kênh thành viên gửi ảnh chuyển khoản ủng hộ (#check-donate)')
      .addChannelTypes(ChannelType.GuildText)
      .setRequired(false),
  )
  .addRoleOption((opt) =>
    opt
      .setName('role_ung_ho')
      .setDescription('Vai trò cấp cho người ủng hộ (mặc định tự tìm Role Dân ủng hộ)')
      .setRequired(false),
  )
  .addBooleanOption((opt) =>
    opt
      .setName('mac_dinh_publisher')
      .setDescription('Đặt máy chủ này nhận bài xuất bản tự động từ Team102_Publisher.exe')
      .setRequired(false),
  );

export async function executeSetupCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (!interaction.guildId) {
    await interaction.reply({
      content: '❌ Lệnh này chỉ dùng được bên trong máy chủ Discord.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const perms = interaction.memberPermissions;
  if (
    !perms?.has(PermissionFlagsBits.Administrator) &&
    !perms?.has(PermissionFlagsBits.ManageGuild)
  ) {
    await interaction.reply({
      content: '❌ Chỉ Quản trị viên có quyền Quản lý máy chủ (Manage Server) mới dùng được `/setup`.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const chNew = interaction.options.getChannel('kenh_new');
  const chUpd = interaction.options.getChannel('kenh_update');
  const chProg = interaction.options.getChannel('kenh_tien_do');
  const chLog = interaction.options.getChannel('kenh_bao_cao');
  const chDonate = interaction.options.getChannel('kenh_check_donate');
  const roleSupporter = interaction.options.getRole('role_ung_ho');
  const makeDefault = interaction.options.getBoolean('mac_dinh_publisher') ?? undefined;

  const hasChanges = Boolean(
    chNew || chUpd || chProg || chLog || chDonate || roleSupporter || makeDefault !== undefined,
  );

  const settings = hasChanges
    ? updateGuildSettings(
        interaction.guildId,
        {
          ...(chNew ? { newChannelId: chNew.id } : {}),
          ...(chUpd ? { updateChannelId: chUpd.id } : {}),
          ...(chProg ? { progressChannelId: chProg.id } : {}),
          ...(chLog ? { modLogChannelId: chLog.id } : {}),
          ...(chDonate ? { checkDonateChannelId: chDonate.id } : {}),
          ...(roleSupporter ? { supporterRoleId: roleSupporter.id } : {}),
        },
        makeDefault,
      )
    : getGuildSettings(interaction.guildId);

  const isDefaultPub = settings.receiveFromPublisher;
  const fmtCh = (id: string, fallback = '_Chưa chọn_') => (id ? `<#${id}>` : fallback);
  const fmtRole = (id: string) =>
    id ? `<@&${id}>` : '_Tự động theo tên "Dân ủng hộ"_';
  const dashHint = config.dashboardBaseUrl
    ? `\n🌐 Bảng điều khiển Web: ${config.dashboardBaseUrl}`
    : '';

  await interaction.reply({
    content:
      `${hasChanges ? '✅ **Đã lưu nóng cấu hình cho máy chủ này!**' : '⚙️ **Cấu hình hiện tại của máy chủ:**'}\n` +
      `• Kênh Việt hóa mới (\`/new\`): ${fmtCh(settings.newChannelId)}\n` +
      `• Kênh Cập nhật (\`/update\`): ${fmtCh(settings.updateChannelId)}\n` +
      `• Kênh Tiến độ (\`/tien-do\`): ${fmtCh(settings.progressChannelId)}\n` +
      `• Kênh Báo cáo Spam: ${fmtCh(settings.modLogChannelId)}\n` +
      `• Kênh Check-donate: ${fmtCh(settings.checkDonateChannelId, '_Tự động tìm #check-donate_')}\n` +
      `• Role Người ủng hộ: ${fmtRole(settings.supporterRoleId)}\n` +
      `• Nhận bài từ \`Team102_Publisher.exe\`: **${isDefaultPub ? 'Có (Đang bật)' : 'Không'}**\n` +
      `• Chống spam đa kênh: **${settings.antiSpamEnabled ? `Bật (>= ${settings.spamChannelThreshold} kênh / ${settings.spamTimeWindowSeconds}s)` : 'Tắt'}**` +
      dashHint,
    flags: MessageFlags.Ephemeral,
  });
}
