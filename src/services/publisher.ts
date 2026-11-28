import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  EmbedBuilder,
  SendableChannels,
} from 'discord.js';
import { hexToColorInt } from '../config.js';
import {
  getDefaultPublisherGuildId,
  getGuildSettings,
  GuildSettings,
} from './settingsStore.js';
import { extractSteamAppId, fetchSteamGameInfo } from './steam.js';

export const DEFAULT_TRANSLATOR_NAME = 'Tạp Việt Hóa';

export interface NewTranslationPayload {
  guildId?: string;
  steamInput?: string;
  gameName?: string;
  coverImageUrl?: string;
  buildId?: string;
  version?: string;
  translator?: string;
  notes?: string;
  webUrl?: string;
  pingEveryone?: boolean;
  channelIdOverride?: string;
}

export interface UpdateGameItemInput {
  steamInput?: string;
  gameName?: string;
  coverImageUrl?: string;
  buildId?: string;
}

export interface UpdateTranslationPayload {
  guildId?: string;
  games: UpdateGameItemInput[];
  translator?: string;
  webUrl?: string;
  pingEveryone?: boolean;
  channelIdOverride?: string;
}

export interface PublishResult {
  messageId: string;
  messageUrl: string;
  channelId: string;
  guildId: string;
  gameNames: string[];
}

function isHttpUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function buildLinkButtons(
  settings: GuildSettings,
  customWebUrl?: string,
): ActionRowBuilder<ButtonBuilder> {
  const webTarget = isHttpUrl(customWebUrl) ? customWebUrl.trim() : settings.libraryUrl;

  const launcherBtn = new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setLabel('Tải app Launcher cài đặt')
    .setEmoji('⬇️')
    .setURL(settings.launcherUrl);

  const webBtn = new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setLabel('Trang game tapviethoa.online')
    .setEmoji('🌐')
    .setURL(webTarget);

  return new ActionRowBuilder<ButtonBuilder>().addComponents(launcherBtn, webBtn);
}

function resolveEffectiveGuildSettings(client: Client, explicitGuildId?: string): GuildSettings {
  const fallbackFirstGuildId = client.guilds.cache.first()?.id;
  const guildId = explicitGuildId?.trim() || getDefaultPublisherGuildId(fallbackFirstGuildId);
  if (!guildId) {
    throw new Error(
      'Chưa chọn máy chủ Discord mặc định. Hãy mở Web Dashboard hoặc gõ /setup trong máy chủ của bạn.',
    );
  }
  return getGuildSettings(guildId);
}

async function resolveTargetChannel(
  client: Client,
  channelId: string,
  label: string,
): Promise<SendableChannels> {
  if (!channelId) {
    throw new Error(
      `Máy chủ này chưa chọn kênh ${label}. Hãy chọn kênh trên trang Web Quản Trị hoặc dùng lệnh /setup ngay trong Discord.`,
    );
  }

  const channel = await client.channels.fetch(channelId).catch(() => null);
  if (
    !channel ||
    !channel.isSendable() ||
    (channel.type !== ChannelType.GuildText &&
      channel.type !== ChannelType.GuildAnnouncement)
  ) {
    throw new Error(
      `Không tìm thấy kênh hợp lệ (ID: ${channelId}) cho ${label} hoặc Bot thiếu quyền Xem kênh / Gửi tin nhắn.`,
    );
  }

  return channel;
}

export function extractSteamInputsFromText(rawText: string): UpdateGameItemInput[] {
  const tokens = rawText
    .split(/[\r\n,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seenAppIds = new Set<string>();
  const items: UpdateGameItemInput[] = [];

  for (const token of tokens) {
    const appId = extractSteamAppId(token);
    if (appId && !seenAppIds.has(appId)) {
      seenAppIds.add(appId);
      items.push({ steamInput: appId });
    }
  }

  if (items.length === 0) {
    throw new Error(
      'Không tìm thấy link Steam hoặc mã Steam App ID hợp lệ nào. Hãy dán link dạng https://store.steampowered.com/app/...',
    );
  }

  if (items.length > 10) {
    throw new Error(
      `Discord hỗ trợ tối đa 10 thẻ game trong 1 tin nhắn (bạn đang nhập ${items.length} game). Vui lòng chia tối đa 10 link Steam/lần.`,
    );
  }

  return items;
}

export async function publishNewTranslation(
  client: Client,
  payload: NewTranslationPayload,
): Promise<PublishResult> {
  const settings = resolveEffectiveGuildSettings(client, payload.guildId);
  const channelId = payload.channelIdOverride || settings.newChannelId;
  const channel = await resolveTargetChannel(client, channelId, 'Việt hóa mới (/new)');

  let resolvedName = payload.gameName?.trim() ?? '';
  let resolvedCover = payload.coverImageUrl?.trim() ?? '';
  let storeUrl: string | undefined;

  if (payload.steamInput?.trim()) {
    const quickAppId = extractSteamAppId(payload.steamInput);
    if (quickAppId) {
      storeUrl = `https://store.steampowered.com/app/${quickAppId}/`;
    }
    if (!resolvedName || !resolvedCover) {
      const steamInfo = await fetchSteamGameInfo(payload.steamInput);
      if (!resolvedName) resolvedName = steamInfo.name;
      if (!resolvedCover) resolvedCover = steamInfo.headerImage;
      storeUrl = steamInfo.storeUrl;
    }
  }

  if (!resolvedName) {
    throw new Error('Thiếu tên game (hãy cung cấp link Steam hợp lệ hoặc nhập tên game).');
  }

  const noteText =
    payload.notes?.trim() || 'Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰';
  const descriptionLines = noteText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.startsWith('•') || line.startsWith('-') ? line : `• ${line}`));

  const translatorName = payload.translator?.trim() || DEFAULT_TRANSLATOR_NAME;

  const embed = new EmbedBuilder()
    .setColor(hexToColorInt(settings.newEmbedColor, 0x2ecc71))
    .setTitle(`[Hoàn Thành] ${resolvedName} VIỆT HÓA`)
    .setDescription(descriptionLines.join('\n'))
    .setFooter({ text: `${translatorName} • Việt Hóa Mới` })
    .setTimestamp();

  if (storeUrl) {
    embed.setURL(storeUrl);
  }

  if (payload.buildId?.trim()) {
    embed.addFields({
      name: '🔢 Build ID',
      value: `\`${payload.buildId.trim()}\``,
      inline: true,
    });
  }

  if (payload.version?.trim()) {
    embed.addFields({
      name: '📌 Phiên bản',
      value: payload.version.trim(),
      inline: true,
    });
  }

  embed.addFields({
    name: '👥 Nhóm / Người dịch',
    value: translatorName,
    inline: true,
  });

  if (isHttpUrl(resolvedCover)) {
    embed.setImage(resolvedCover);
  }

  const pingEveryone = payload.pingEveryone ?? settings.pingEveryone;
  const row = buildLinkButtons(settings, payload.webUrl);

  const sentMessage = await channel.send({
    content: pingEveryone ? '@everyone' : undefined,
    embeds: [embed],
    components: [row],
    allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
  });

  return {
    messageId: sentMessage.id,
    messageUrl: sentMessage.url,
    channelId: sentMessage.channelId,
    guildId: settings.guildId,
    gameNames: [resolvedName],
  };
}

export async function publishUpdateTranslation(
  client: Client,
  payload: UpdateTranslationPayload,
): Promise<PublishResult> {
  if (!payload.games || payload.games.length === 0) {
    throw new Error('Danh sách link Steam cập nhật không được để trống.');
  }

  if (payload.games.length > 10) {
    throw new Error('Tối đa 10 game trong một lần đăng cập nhật.');
  }

  const settings = resolveEffectiveGuildSettings(client, payload.guildId);
  const channelId = payload.channelIdOverride || settings.updateChannelId || settings.newChannelId;
  const channel = await resolveTargetChannel(
    client,
    channelId,
    'Cập nhật Việt hóa (/update)',
  );

  const resolvedGames = await Promise.all(
    payload.games.map(async (item) => {
      let name = item.gameName?.trim() ?? '';
      let cover = item.coverImageUrl?.trim() ?? '';
      let storeUrl: string | undefined;

      if (item.steamInput?.trim()) {
        const quickAppId = extractSteamAppId(item.steamInput);
        if (quickAppId) {
          storeUrl = `https://store.steampowered.com/app/${quickAppId}/`;
        }
        if (!name || !cover) {
          const steamInfo = await fetchSteamGameInfo(item.steamInput);
          if (!name) name = steamInfo.name;
          if (!cover) cover = steamInfo.headerImage;
          storeUrl = steamInfo.storeUrl;
        }
      }

      if (!name) {
        throw new Error('Thiếu tên game hoặc link Steam hợp lệ trong danh sách cập nhật.');
      }

      return {
        name,
        cover,
        storeUrl,
        buildId: item.buildId?.trim(),
      };
    }),
  );

  const translatorName = payload.translator?.trim() || DEFAULT_TRANSLATOR_NAME;
  const isMulti = resolvedGames.length > 1;
  const colorInt = hexToColorInt(settings.updateEmbedColor, 0x3b82f6);

  const embeds = resolvedGames.map((game, index) => {
    const embed = new EmbedBuilder()
      .setColor(colorInt)
      .setTitle(`[Cập Nhật] ${game.name} VIỆT HÓA`)
      .setDescription(
        '• Đã cập nhật bản Việt hóa tương thích với phiên bản mới nhất trên Steam! 🔄\n• Các bạn mở **Tạp Việt Hóa Launcher** để cập nhật và trải nghiệm nhé!',
      );

    if (game.storeUrl) {
      embed.setURL(game.storeUrl);
    }

    if (isHttpUrl(game.cover)) {
      embed.setImage(game.cover);
    }

    if (game.buildId) {
      embed.addFields({
        name: '🔢 Build ID',
        value: `\`${game.buildId}\``,
        inline: true,
      });
    }

    if (index === 0 || !isMulti) {
      embed.addFields({
        name: '👥 Nhóm / Người dịch',
        value: translatorName,
        inline: true,
      });
    }

    if (index === resolvedGames.length - 1) {
      embed
        .setFooter({
          text: isMulti
            ? `${translatorName} • Đã cập nhật ${resolvedGames.length} game theo phiên bản Steam mới nhất`
            : `${translatorName} • Cập Nhật Việt Hóa Theo Phiên Bản Steam`,
        })
        .setTimestamp();
    }

    return embed;
  });

  const pingEveryone = payload.pingEveryone ?? settings.pingEveryone;
  const row = buildLinkButtons(settings, payload.webUrl);

  const sentMessage = await channel.send({
    content: pingEveryone ? '@everyone' : undefined,
    embeds,
    components: [row],
    allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
  });

  return {
    messageId: sentMessage.id,
    messageUrl: sentMessage.url,
    channelId: sentMessage.channelId,
    guildId: settings.guildId,
    gameNames: resolvedGames.map((g) => g.name),
  };
}
