import {
  ChannelType,
  EmbedBuilder,
  Message,
  PermissionFlagsBits,
} from 'discord.js';
import { config } from '../config.js';

interface TrackedMessage {
  messageId: string;
  channelId: string;
  timestamp: number;
  contentPreview: string;
  attachmentNames: string[];
}

interface ActiveIncident {
  extraDeleted: number;
  extraDetected: number;
  channels: Set<string>;
}

const userHistory = new Map<string, TrackedMessage[]>();
const activeIncidents = new Map<string, ActiveIncident>();

// Tự động dọn dẹp bộ nhớ mỗi 60 giây để tránh rò rỉ RAM khi bot chạy dài ngày
setInterval(() => {
  const cutoff = Date.now() - config.spamTimeWindowSeconds * 1000;
  for (const [key, list] of userHistory.entries()) {
    const filtered = list.filter((item) => item.timestamp > cutoff);
    if (filtered.length === 0) {
      userHistory.delete(key);
    } else {
      userHistory.set(key, filtered);
    }
  }
}, 60_000).unref();

function isMemberExempt(message: Message<true>): boolean {
  if (message.author.bot || message.webhookId) return true;
  if (message.guild.ownerId === message.author.id) return true;
  if (config.spamExemptChannelIds.has(message.channelId)) return true;

  const member = message.member;
  if (!member) return false;

  if (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild) ||
    member.permissions.has(PermissionFlagsBits.ModerateMembers)
  ) {
    return true;
  }

  for (const roleId of config.spamExemptRoleIds) {
    if (member.roles.cache.has(roleId)) {
      return true;
    }
  }

  return false;
}

function sanitizeForCodeBlock(text: string): string {
  return text.replace(/```/g, "'''").trim();
}

export async function handleAntiSpamMessage(message: Message): Promise<void> {
  if (!message.inGuild()) return;
  if (isMemberExempt(message)) return;

  const key = `${message.guildId}:${message.author.id}`;
  const existingIncident = activeIncidents.get(key);

  // Nếu tài khoản này đang trong quá trình xử lý spam, xóa ngay lập tức mọi tin nhắn rải thêm
  if (existingIncident) {
    existingIncident.extraDetected += 1;
    existingIncident.channels.add(message.channelId);
    const deleted = await message
      .delete()
      .then(() => true)
      .catch(() => false);
    if (deleted) {
      existingIncident.extraDeleted += 1;
    }
    return;
  }

  const now = Date.now();
  const windowMs = config.spamTimeWindowSeconds * 1000;
  const recent = (userHistory.get(key) ?? []).filter(
    (entry) => now - entry.timestamp <= windowMs,
  );

  recent.push({
    messageId: message.id,
    channelId: message.channelId,
    timestamp: now,
    contentPreview: message.content?.slice(0, 300) ?? '',
    attachmentNames: message.attachments.map((att) => att.name || att.url),
  });

  userHistory.set(key, recent);

  const uniqueChannels = new Set(recent.map((r) => r.channelId));
  if (uniqueChannels.size < config.spamChannelThreshold) {
    return;
  }

  // Đạt ngưỡng phát hiện spam đa kênh cùng lúc -> Khóa tài khoản để xử lý duy nhất 1 lần
  const incident: ActiveIncident = {
    extraDeleted: 0,
    extraDetected: 0,
    channels: new Set(uniqueChannels),
  };
  activeIncidents.set(key, incident);
  userHistory.delete(key);

  try {
    // 1. Xóa toàn bộ tin nhắn spam đã ghi nhận trên tất cả các kênh
    const deleteResults = await Promise.all(
      recent.map(async (item) => {
        try {
          const ch = await message.guild.channels.fetch(item.channelId);
          if (ch && ch.isTextBased()) {
            await ch.messages.delete(item.messageId);
            return true;
          }
          return false;
        } catch {
          return false;
        }
      }),
    );

    const initialDeletedCount = deleteResults.filter(Boolean).length;

    // 2. Gửi DM cảnh báo cho chủ tài khoản TRƯỚC khi Kick (sau khi Kick sẽ không gửi DM được nữa)
    let dmSent = false;
    try {
      await message.author.send({
        content:
          `⚠️ **Cảnh báo bảo mật từ server ${message.guild.name}**\n` +
          `Hệ thống tự động vừa **Kick** tài khoản của bạn vì phát hiện dấu hiệu **bị hack và rải tin nhắn spam/quảng cáo vào nhiều kênh cùng lúc**.\n` +
          `👉 Vui lòng **đổi mật khẩu Discord**, bật **bảo mật 2 lớp (2FA)** và kiểm tra mục **Authorized Apps / Devices** trước khi tham gia lại server nhé!`,
      });
      dmSent = true;
    } catch {
      dmSent = false;
    }

    // 3. Thực hiện Kick tài khoản khỏi server
    let kickSuccess = false;
    let kickErrorReason = '';
    try {
      if (message.member && !message.member.kickable) {
        kickErrorReason = 'Role của Bot thấp hơn Role của người dùng này';
      } else {
        await message.guild.members.kick(
          message.author.id,
          `Tự động Kick: Spam cùng lúc vào ${incident.channels.size} kênh trong ${config.spamTimeWindowSeconds}s (nghi vấn nick bị hack)`,
        );
        kickSuccess = true;
      }
    } catch (err) {
      kickErrorReason = err instanceof Error ? err.message : 'Không đủ quyền Kick Members';
    }

    // Chờ ngắn 500ms để gom nốt số liệu các tin nhắn rải trễ vừa bị chặn ở đầu hàm
    await new Promise((resolve) => setTimeout(resolve, 500));

    const totalDetected = recent.length + incident.extraDetected;
    const totalDeleted = initialDeletedCount + incident.extraDeleted;

    // 4. Gửi báo cáo chi tiết về kênh chỉ định ⛔báo-cáo-report (MOD_LOG_CHANNEL_ID)
    await sendModLogReport(message, {
      channels: Array.from(incident.channels),
      totalDetected,
      totalDeleted,
      samples: recent,
      kickSuccess,
      kickErrorReason,
      dmSent,
    });
  } finally {
    // Giữ khóa chống lặp trong 15 giây phòng trường hợp bot spam vẫn cố gửi request tồn đọng
    setTimeout(() => {
      activeIncidents.delete(key);
    }, 15_000).unref();
  }
}

async function sendModLogReport(
  triggerMessage: Message<true>,
  details: {
    channels: string[];
    totalDetected: number;
    totalDeleted: number;
    samples: TrackedMessage[];
    kickSuccess: boolean;
    kickErrorReason: string;
    dmSent: boolean;
  },
): Promise<void> {
  if (!config.modLogChannelId) return;

  try {
    const logChannel = await triggerMessage.client.channels
      .fetch(config.modLogChannelId)
      .catch(() => null);

    if (
      !logChannel ||
      !logChannel.isSendable() ||
      (logChannel.type !== ChannelType.GuildText &&
        logChannel.type !== ChannelType.GuildAnnouncement)
    ) {
      console.warn(
        `[AntiSpam] Không tìm thấy hoặc không gửi được vào kênh báo cáo ID: ${config.modLogChannelId}`,
      );
      return;
    }

    const author = triggerMessage.author;
    const channelMentions = details.channels.map((id) => `<#${id}>`).join(', ');

    const sampleItem =
      details.samples.find((s) => s.contentPreview || s.attachmentNames.length > 0) ??
      details.samples[0];

    const sampleLines: string[] = [];
    if (sampleItem?.contentPreview) {
      sampleLines.push(sanitizeForCodeBlock(sampleItem.contentPreview));
    }
    if (sampleItem && sampleItem.attachmentNames.length > 0) {
      sampleLines.push(`[Đính kèm]: ${sampleItem.attachmentNames.join(', ')}`);
    }
    const sampleDisplay =
      sampleLines.length > 0
        ? `\`\`\`text\n${sampleLines.join('\n').slice(0, 900)}\n\`\`\``
        : '_Tin nhắn trống / Sticker / Embed_';

    const kickStatusText = details.kickSuccess
      ? '✅ **Đã Kick khỏi server**'
      : `⚠️ **Chưa Kick được** (${details.kickErrorReason || 'Kiểm tra quyền Bot'})`;

    const dmStatusText = details.dmSent
      ? '📩 Đã gửi tin nhắn riêng cảnh báo'
      : '🔕 Không gửi được DM (người dùng khóa tin nhắn riêng)';

    const reportEmbed = new EmbedBuilder()
      .setColor(0xed4245)
      .setTitle('🚨 PHÁT HIỆN SPAM ĐA KÊNH — NGHI VẤN TÀI KHOẢN BỊ HACK')
      .setThumbnail(author.displayAvatarURL())
      .addFields(
        {
          name: '👤 Tài khoản vi phạm',
          value: `**${author.tag}** (<@${author.id}>)\nID: \`${author.id}\``,
          inline: true,
        },
        {
          name: '🧹 Dọn dẹp tin nhắn',
          value: `Đã xóa **${details.totalDeleted} / ${details.totalDetected}** tin nhắn`,
          inline: true,
        },
        {
          name: `📡 Kênh bị rải spam (${details.channels.length} kênh / ${config.spamTimeWindowSeconds}s)`,
          value: channelMentions.slice(0, 1024) || '_Không xác định_',
          inline: false,
        },
        {
          name: '🔨 Hình thức xử lý tự động',
          value: `${kickStatusText}\n${dmStatusText}`,
          inline: false,
        },
        {
          name: '📝 Mẫu nội dung bị chặn (đã vô hiệu hóa link)',
          value: sampleDisplay,
          inline: false,
        },
      )
      .setFooter({ text: 'Hệ thống Bảo Vệ Tự Động • Tạp Việt Hóa Game' })
      .setTimestamp();

    await logChannel.send({
      embeds: [reportEmbed],
      allowedMentions: { parse: [] },
    });
  } catch (error) {
    console.error('[AntiSpam] Lỗi khi gửi báo cáo về kênh Mod Log:', error);
  }
}
