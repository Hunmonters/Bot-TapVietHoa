import {
  ChatInputCommandInteraction,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import { grantSupporterRoleAndNotify } from '../services/supporter.js';

export const capRoleCommandData = new SlashCommandBuilder()
  .setName('cap-role')
  .setDescription('Cấp nhanh danh hiệu Dân ủng hộ và gửi tin nhắn cảm ơn (Dành cho Admin)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
  .setDMPermission(false)
  .addUserOption((opt) =>
    opt
      .setName('thanh_vien')
      .setDescription('Chọn thành viên cần cấp Role Dân ủng hộ')
      .setRequired(true),
  );

export async function executeCapRoleCommand(
  interaction: ChatInputCommandInteraction,
): Promise<void> {
  if (!interaction.inGuild() || !interaction.guild) {
    await interaction.reply({
      content: '❌ Lệnh này chỉ dùng được trong máy chủ Discord.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const perms = interaction.memberPermissions;
  if (
    !perms?.has(PermissionFlagsBits.Administrator) &&
    !perms?.has(PermissionFlagsBits.ManageGuild) &&
    !perms?.has(PermissionFlagsBits.ManageRoles)
  ) {
    await interaction.reply({
      content: '❌ Chỉ Quản trị viên mới có quyền sử dụng lệnh `/cap-role`.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const targetUser = interaction.options.getUser('thanh_vien', true);
  if (targetUser.bot) {
    await interaction.reply({
      content: '❌ Không thể cấp danh hiệu Dân ủng hộ cho tài khoản Bot.',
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

    const dmNote = dmSent
      ? '📩 Đã gửi thẻ cảm ơn vào tin nhắn riêng của thành viên.'
      : '🔕 Đã gắn Role nhưng không gửi được DM (thành viên tắt nhận tin nhắn riêng).';

    await interaction.editReply({
      content: `✅ Đã cấp danh hiệu <@&${role.id}> cho <@${targetUser.id}> thành công!\n${dmNote}`,
      allowedMentions: { parse: [] },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Lỗi không xác định';
    await interaction.editReply({
      content: `❌ Không thể cấp Role: ${msg}`,
    });
  }
}
