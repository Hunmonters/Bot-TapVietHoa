import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  EmbedBuilder,
  SendableChannels,
} from 'discord.js';
import { hexToColorInt } from '../config.js';
import {
  renderMaintenanceCard,
  renderNewTranslationCard,
  renderProgressCard,
  renderUpdateTranslationCard,
} from './cardRenderer.js';
import {
  findProgressCard,
  getDefaultPublisherGuildId,
  getGuildSettings,
  GuildSettings,
  normalizeProjectKey,
  removeProgressCard,
  saveProgressCard,
} from './settingsStore.js';
import { extractSteamAppId, fetchSteamGameInfo } from './steam.js';

export const DEFAULT_TRANSLATOR_NAME = 'Tạp Việt Hóa';

export interface NewTranslationPayload {
  guildId?: string;
  gameId?: string;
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

export interface ProgressTranslationPayload {
  guildId?: string;
  gameId?: string;
  steamInput?: string;
  gameName?: string;
  coverImageUrl?: string;
  progress: number;
  expectedRelease?: string;
  translator?: string;
  notes?: string;
  pingEveryone?: boolean;
  channelIdOverride?: string;
  action?: 'upsert' | 'remove';
}

export interface UpdateGameItemInput {
  steamInput?: string;
  gameName?: string;
  coverImageUrl?: string;
  buildId?: string;
  version?: string;
  releaseNotes?: string;
}

export interface MaintenancePayload {
  guildId?: string;
  channelIdOverride?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  startTime?: string;
  endTime?: string;
  pingEveryone?: boolean;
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

function normalizeDiscordError(err: unknown): Error {
  if (err && typeof err === 'object' && 'timeToReset' in err) {
    const waitSec = Math.ceil(Number((err as { timeToReset?: number }).timeToReset || 0) / 1000);
    return new Error(
      `IP dùng chung máy chủ đang bị Discord giới hạn nhịp tạm thời 429 (cần chờ ~${waitSec}s). Vui lòng thử lại sau ít phút.`,
    );
  }
  return err instanceof Error ? err : new Error(String(err));
}

async function sendWithTimeout<T>(promise: Promise<T> | Promise<unknown>, timeoutMs = 30_000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return (await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                'Quá thời gian gửi tin lên Discord (30s) — có thể IP dùng chung đang bị Discord 429 tạm thời.',
              ),
            ),
          timeoutMs,
        );
        timer.unref();
      }),
    ])) as T;
  } catch (err) {
    throw normalizeDiscordError(err);
  } finally {
    if (timer) clearTimeout(timer);
  }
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
  steamAppId?: string | null,
): ActionRowBuilder<ButtonBuilder> {
  const webTarget = isHttpUrl(customWebUrl) ? customWebUrl.trim() : settings.libraryUrl;

  const launcherBtn = new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setLabel('Tải bản Việt hóa')
    .setEmoji('⬇️')
    .setURL(settings.launcherUrl);

  const webBtn = new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setLabel('Trang game')
    .setEmoji('🌐')
    .setURL(webTarget);

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(launcherBtn, webBtn);

  const cleanAppId = steamAppId?.trim();
  if (cleanAppId && /^\d+$/.test(cleanAppId)) {
    const steamBtn = new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel('Xem trên Steam')
      .setEmoji('🎮')
      .setURL(`https://store.steampowered.com/app/${cleanAppId}/`);
    row.addComponents(steamBtn);
  }

  return row;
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

  const cached = client.channels.cache.get(channelId);
  const channel =
    cached &&
    cached.isSendable() &&
    (cached.type === ChannelType.GuildText || cached.type === ChannelType.GuildAnnouncement)
      ? cached
      : await client.channels.fetch(channelId).catch(() => null);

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

  if (payload.steamInput?.trim()) {
    if (!resolvedName || !resolvedCover) {
      const steamInfo = await fetchSteamGameInfo(payload.steamInput);
      if (!resolvedName) resolvedName = steamInfo.name;
      if (!resolvedCover) resolvedCover = steamInfo.headerImage;
    }
  }

  if (!resolvedName) {
    throw new Error('Thiếu tên game (hãy cung cấp link Steam hợp lệ hoặc nhập tên game).');
  }

  const noteText =
    payload.notes?.trim() || 'Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰';
  const noteLines = noteText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.startsWith('•') || line.startsWith('-') ? line : `• ${line}`));

  const translatorName = payload.translator?.trim() || DEFAULT_TRANSLATOR_NAME;

  // Tiêu đề lớn nổi bật bằng Markdown H1 (#) như mẫu Discohook + dòng thông tin chữ lớn rõ ràng
  const metaParts: string[] = [];
  if (payload.buildId?.trim()) {
    metaParts.push(`⚙️ **Build ID:** \`${payload.buildId.trim()}\``);
  }
  if (payload.version?.trim()) {
    metaParts.push(`🏷️ **Phiên bản:** \`${payload.version.trim()}\``);
  }
  metaParts.push(`👥 **Thực hiện:** **${translatorName}**`);

  const fullDescription = [
    `# [Hoàn Thành] ${resolvedName} VIỆT HÓA`,
    noteLines.join('\n'),
    '',
    metaParts.join('   •   '),
  ].join('\n');

  const embed = new EmbedBuilder()
    .setColor(hexToColorInt(settings.newEmbedColor, 0x2ecc71))
    .setDescription(fullDescription)
    .setFooter({ text: `${translatorName} • Việt Hóa Mới` })
    .setTimestamp();

  if (isHttpUrl(resolvedCover)) {
    embed.setImage(resolvedCover);
  }

  const pingEveryone = payload.pingEveryone ?? settings.pingEveryone;
  const extractedAppId = payload.steamInput ? extractSteamAppId(payload.steamInput) : null;
  const row = buildLinkButtons(settings, payload.webUrl, extractedAppId);

  let cardPng: Buffer | null = null;
  try {
    cardPng = await renderNewTranslationCard({
      gameName: resolvedName,
      coverImageUrl: resolvedCover,
      buildId: payload.buildId,
      version: payload.version,
      translator: translatorName,
      tagline: payload.notes,
    });
  } catch (err) {
    console.warn('[CardRenderer] Lỗi vẽ thẻ Việt Hóa Mới, chuyển về Embed dự phòng:', err);
  }

  const sentMessage = await sendWithTimeout(
    cardPng
      ? channel.send({
          content: pingEveryone ? '@everyone' : undefined,
          files: [new AttachmentBuilder(cardPng, { name: 'tapviethoa_new.png' })],
          components: [row],
          allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
        })
      : channel.send({
          content: pingEveryone ? '@everyone' : undefined,
          embeds: [embed],
          components: [row],
          allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
        }),
  );

  await completeMatchingProgressCard(client, settings, {
    gameId: payload.gameId,
    steamAppId: extractedAppId ?? undefined,
    gameName: resolvedName,
    coverImageUrl: resolvedCover,
    translatorName,
    releaseMessageUrl: sentMessage.url,
  }).catch((err) => {
    console.warn('[Publisher] Không thể cập nhật thẻ tiến độ sang hoàn thành:', err);
  });

  return {
    messageId: sentMessage.id,
    messageUrl: sentMessage.url,
    channelId: sentMessage.channelId,
    guildId: settings.guildId,
    gameNames: [resolvedName],
  };
}

export function buildProgressBar(percent: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const totalSlots = 10;
  const filled = Math.round((clamped / 100) * totalSlots);
  const fillBlock = clamped >= 100 ? '🟩' : '🟧';
  return `${fillBlock.repeat(filled)}${'⬜'.repeat(totalSlots - filled)} **\`${clamped}%\`**`;
}

async function completeMatchingProgressCard(
  client: Client,
  settings: GuildSettings,
  info: {
    gameId?: string;
    steamAppId?: string;
    gameName: string;
    coverImageUrl?: string;
    translatorName: string;
    releaseMessageUrl: string;
  },
): Promise<void> {
  const card = findProgressCard(settings.guildId, {
    gameId: info.gameId,
    steamAppId: info.steamAppId,
    gameName: info.gameName,
  });
  if (!card) return;

  try {
    const ch = await resolveTargetChannel(client, card.channelId, 'Tiến độ Việt hóa');
    const msg = await ch.messages.fetch(card.messageId).catch(() => null);
    if (msg) {
      const cover = info.coverImageUrl || card.coverImageUrl;
      const doneDesc = [
        `# [Hoàn Thành 100%] ${info.gameName} VIỆT HÓA`,
        '• Dự án Việt hóa đã hoàn thiện **100%** và chính thức phát hành cho cộng đồng 🥰',
        '',
        `📊 **Tiến độ:** ${buildProgressBar(100)}`,
        `👥 **Thực hiện:** **${info.translatorName}**`,
      ].join('\n');

      const doneEmbed = new EmbedBuilder()
        .setColor(hexToColorInt(settings.newEmbedColor, 0x2ecc71))
        .setDescription(doneDesc)
        .setFooter({ text: `${info.translatorName} • Đã Phát Hành Chính Thức` })
        .setTimestamp();

      if (isHttpUrl(cover)) {
        doneEmbed.setImage(cover);
      }

      const jumpBtn = new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setLabel('Xem bài phát hành chính thức')
        .setEmoji('📢')
        .setURL(info.releaseMessageUrl);

      const launcherBtn = new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setLabel('Tải app Launcher cài đặt')
        .setEmoji('⬇️')
        .setURL(settings.launcherUrl);

      const actionRow = new ActionRowBuilder<ButtonBuilder>().addComponents(jumpBtn, launcherBtn);
      const doneAppId = (info.steamAppId || card.steamAppId || '').trim();
      if (/^\d+$/.test(doneAppId)) {
        actionRow.addComponents(
          new ButtonBuilder()
            .setStyle(ButtonStyle.Link)
            .setLabel('Xem trên Steam')
            .setEmoji('🎮')
            .setURL(`https://store.steampowered.com/app/${doneAppId}/`),
        );
      }

      let donePng: Buffer | null = null;
      try {
        donePng = await renderProgressCard({
          gameName: info.gameName,
          coverImageUrl: cover,
          progress: 100,
        });
      } catch {
        donePng = null;
      }

      if (donePng) {
        await msg.edit({
          content: null,
          embeds: [],
          files: [new AttachmentBuilder(donePng, { name: 'tapviethoa_done.png' })],
          components: [actionRow],
        });
      } else {
        await msg.edit({
          content: null,
          embeds: [doneEmbed],
          components: [actionRow],
        });
      }
    }
  } finally {
    removeProgressCard(settings.guildId, card.key);
  }
}

export async function publishTranslationProgress(
  client: Client,
  payload: ProgressTranslationPayload,
): Promise<PublishResult & { updatedExisting: boolean }> {
  const settings = resolveEffectiveGuildSettings(client, payload.guildId);
  const extractedAppId = payload.steamInput ? extractSteamAppId(payload.steamInput) : null;

  if (payload.action === 'remove') {
    const card = findProgressCard(settings.guildId, {
      gameId: payload.gameId,
      steamAppId: extractedAppId ?? undefined,
      gameName: payload.gameName,
    });
    if (card) {
      const ch = await resolveTargetChannel(client, card.channelId, 'Tiến độ Việt hóa').catch(
        () => null,
      );
      if (ch) {
        const msg = await ch.messages.fetch(card.messageId).catch(() => null);
        if (msg) await msg.delete().catch(() => null);
      }
      removeProgressCard(settings.guildId, card.key);
    }
    return {
      messageId: card?.messageId || '',
      messageUrl: '',
      channelId: card?.channelId || settings.progressChannelId,
      guildId: settings.guildId,
      gameNames: payload.gameName ? [payload.gameName] : [],
      updatedExisting: Boolean(card),
    };
  }

  const channelId = payload.channelIdOverride || settings.progressChannelId;
  const channel = await resolveTargetChannel(
    client,
    channelId,
    'Tiến độ Việt hóa (/tien-do)',
  );

  let resolvedName = payload.gameName?.trim() ?? '';
  let resolvedCover = payload.coverImageUrl?.trim() ?? '';
  let steamAppId = extractedAppId ?? '';

  if (payload.steamInput?.trim()) {
    if (!resolvedName || !resolvedCover) {
      const steamInfo = await fetchSteamGameInfo(payload.steamInput);
      if (!resolvedName) resolvedName = steamInfo.name;
      if (!resolvedCover) resolvedCover = steamInfo.headerImage;
      if (!steamAppId) steamAppId = steamInfo.appId;
    }
  }

  if (!resolvedName) {
    throw new Error('Thiếu tên game (hãy cung cấp link Steam hợp lệ hoặc nhập tên game).');
  }

  const clampedPct = Math.max(0, Math.min(99, Math.round(Number(payload.progress) || 0)));
  const translatorName = payload.translator?.trim() || DEFAULT_TRANSLATOR_NAME;
  const expectedText = payload.expectedRelease?.trim() || 'Đang cập nhật';

  const customNote =
    payload.notes?.trim() ||
    'Dự án đang được đội ngũ biên dịch & kiểm thử kỹ lưỡng trước khi ra mắt cộng đồng 🛠️';
  const noteLines = customNote
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.startsWith('•') || line.startsWith('-') ? line : `• ${line}`));

  const descLines = [
    `# [Đang Dịch] ${resolvedName} VIỆT HÓA`,
    noteLines.join('\n'),
    '',
    `📊 **Tiến độ dịch thuật:** ${buildProgressBar(clampedPct)}`,
    `📅 **Dự kiến ra mắt:** \`${expectedText}\`   •   👥 **Thực hiện:** **${translatorName}**`,
  ].join('\n');

  const embed = new EmbedBuilder()
    .setColor(hexToColorInt(settings.progressEmbedColor, 0xea4828))
    .setDescription(descLines)
    .setFooter({ text: `${translatorName} • Tiến Độ Việt Hóa` })
    .setTimestamp();

  if (isHttpUrl(resolvedCover)) {
    embed.setImage(resolvedCover);
  }

  const webBtn = new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setLabel('Theo dõi trên tapviethoa.online')
    .setEmoji('🌐')
    .setURL(settings.libraryUrl);
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(webBtn);
  if (steamAppId && /^\d+$/.test(steamAppId)) {
    row.addComponents(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setLabel('Xem trên Steam')
        .setEmoji('🎮')
        .setURL(`https://store.steampowered.com/app/${steamAppId}/`),
    );
  }

  const existing = findProgressCard(settings.guildId, {
    gameId: payload.gameId,
    steamAppId: steamAppId || undefined,
    gameName: resolvedName,
  });

  const projectKey =
    (payload.gameId ? normalizeProjectKey(payload.gameId) : '') ||
    (steamAppId ? `steam_${steamAppId}` : '') ||
    normalizeProjectKey(resolvedName);

  let progPng: Buffer | null = null;
  try {
    progPng = await renderProgressCard({
      gameName: resolvedName,
      coverImageUrl: resolvedCover,
      progress: clampedPct,
      expectedRelease: expectedText,
      notes: payload.notes,
    });
  } catch (err) {
    console.warn('[CardRenderer] Lỗi vẽ thẻ Tiến Độ, chuyển về Embed dự phòng:', err);
  }

  if (existing && existing.channelId === channel.id) {
    const oldMsg = await channel.messages.fetch(existing.messageId).catch(() => null);
    if (oldMsg) {
      await sendWithTimeout(
        progPng
          ? oldMsg.edit({
              embeds: [],
              files: [new AttachmentBuilder(progPng, { name: 'tapviethoa_progress.png' })],
              components: [row],
            })
          : oldMsg.edit({
              embeds: [embed],
              components: [row],
            }),
      );

      saveProgressCard(settings.guildId, {
        key: existing.key,
        gameName: resolvedName,
        steamAppId: steamAppId || existing.steamAppId,
        channelId: channel.id,
        messageId: oldMsg.id,
        progress: clampedPct,
        expectedRelease: expectedText,
        translator: translatorName,
        coverImageUrl: resolvedCover || existing.coverImageUrl,
        updatedAt: new Date().toISOString(),
      });

      return {
        messageId: oldMsg.id,
        messageUrl: oldMsg.url,
        channelId: oldMsg.channelId,
        guildId: settings.guildId,
        gameNames: [resolvedName],
        updatedExisting: true,
      };
    }
  }

  const pingEveryone = Boolean(payload.pingEveryone);
  const sentMsg = await sendWithTimeout(
    progPng
      ? channel.send({
          content: pingEveryone ? '@everyone' : undefined,
          files: [new AttachmentBuilder(progPng, { name: 'tapviethoa_progress.png' })],
          components: [row],
          allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
        })
      : channel.send({
          content: pingEveryone ? '@everyone' : undefined,
          embeds: [embed],
          components: [row],
          allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
        }),
  );

  saveProgressCard(settings.guildId, {
    key: existing?.key || projectKey,
    gameName: resolvedName,
    steamAppId: steamAppId || undefined,
    channelId: sentMsg.channelId,
    messageId: sentMsg.id,
    progress: clampedPct,
    expectedRelease: expectedText,
    translator: translatorName,
    coverImageUrl: resolvedCover || undefined,
    updatedAt: new Date().toISOString(),
  });

  return {
    messageId: sentMsg.id,
    messageUrl: sentMsg.url,
    channelId: sentMsg.channelId,
    guildId: settings.guildId,
    gameNames: [resolvedName],
    updatedExisting: false,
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

      if (item.steamInput?.trim()) {
        if (!name || !cover) {
          const steamInfo = await fetchSteamGameInfo(item.steamInput);
          if (!name) name = steamInfo.name;
          if (!cover) cover = steamInfo.headerImage;
        }
      }

      if (!name) {
        throw new Error('Thiếu tên game hoặc link Steam hợp lệ trong danh sách cập nhật.');
      }

      return {
        name,
        cover,
        buildId: item.buildId?.trim(),
        version: item.version?.trim(),
        releaseNotes: item.releaseNotes?.trim(),
      };
    }),
  );

  const translatorName = payload.translator?.trim() || DEFAULT_TRANSLATOR_NAME;
  const isMulti = resolvedGames.length > 1;
  const colorInt = hexToColorInt(settings.updateEmbedColor, 0x3b82f6);

  const embeds = resolvedGames.map((game, index) => {
    const metaParts: string[] = [];
    if (game.buildId) {
      metaParts.push(`⚙️ **Build ID:** \`${game.buildId}\``);
    }
    if (index === 0 || !isMulti) {
      metaParts.push(`👥 **Thực hiện:** **${translatorName}**`);
    }

    const descBlocks = [`# [Cập Nhật] ${game.name} VIỆT HÓA`];
    if (index === 0) {
      descBlocks.push(
        '• Đã cập nhật khớp với phiên bản Steam mới nhất — các bạn mở **Launcher** cập nhật lại để trải nghiệm trọn vẹn nhé 🥰',
      );
    }
    if (metaParts.length > 0) {
      descBlocks.push('', metaParts.join('   •   '));
    }

    const embed = new EmbedBuilder()
      .setColor(colorInt)
      .setDescription(descBlocks.join('\n'));

    if (isHttpUrl(game.cover)) {
      embed.setImage(game.cover);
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

  let updateFiles: AttachmentBuilder[] = [];
  try {
    // Vẽ tuần tự trên Worker Thread (tránh dồn CPU & đỉnh RAM khi cập nhật nhiều game cùng lúc)
    const pngBuffers: Buffer[] = [];
    for (const g of resolvedGames) {
      const buf = await renderUpdateTranslationCard({
        gameName: g.name,
        coverImageUrl: g.cover,
        buildId: g.buildId,
        version: g.version,
        releaseNotes: g.releaseNotes,
        translator: translatorName,
      });
      pngBuffers.push(buf);
    }
    updateFiles = pngBuffers.map(
      (buf, idx) => new AttachmentBuilder(buf, { name: `tapviethoa_update_${idx + 1}.png` }),
    );
  } catch (err) {
    console.warn('[CardRenderer] Lỗi vẽ thẻ Cập Nhật, chuyển về Embed dự phòng:', err);
  }

  // Lệnh /update không đính kèm 2 nút Tải Launcher & Trang Web theo yêu cầu
  const sentMessage = await sendWithTimeout(
    updateFiles.length > 0
      ? channel.send({
          content: pingEveryone ? '@everyone' : undefined,
          files: updateFiles,
          allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
        })
      : channel.send({
          content: pingEveryone ? '@everyone' : undefined,
          embeds,
          allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
        }),
  );

  return {
    messageId: sentMessage.id,
    messageUrl: sentMessage.url,
    channelId: sentMessage.channelId,
    guildId: settings.guildId,
    gameNames: resolvedGames.map((g) => g.name),
  };
}

export async function publishMaintenanceNotice(
  client: Client,
  payload: MaintenancePayload,
): Promise<PublishResult> {
  const settings = resolveEffectiveGuildSettings(client, payload.guildId);
  const channelId =
    payload.channelIdOverride || settings.updateChannelId || settings.newChannelId;
  const channel = await resolveTargetChannel(client, channelId, 'Thông báo Bảo trì (/bao-tri)');

  const title = payload.title?.trim() || 'Tạp Việt Hóa Launcher';
  const subtitle = payload.subtitle?.trim() || 'Đang bảo trì hệ thống';
  const description =
    payload.description?.trim() ||
    'Nhằm mang đến trải nghiệm tốt hơn, chúng tôi sẽ bảo trì hệ thống Tạp Việt Hóa Launcher.';
  const startTime = payload.startTime?.trim() || '22:00';
  const endTime = payload.endTime?.trim() || '23:00';

  const statusBtn = new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setLabel('Theo dõi trạng thái')
    .setEmoji('🔔')
    .setURL(settings.libraryUrl);
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(statusBtn);

  const pingEveryone = payload.pingEveryone ?? false;

  let png: Buffer | null = null;
  try {
    png = await renderMaintenanceCard({
      title,
      subtitle,
      description,
      startTime,
      endTime,
    });
  } catch (err) {
    console.warn('[CardRenderer] Lỗi vẽ thẻ Bảo Trì, chuyển về Embed dự phòng:', err);
  }

  const sentMsg = await sendWithTimeout(
    png
      ? channel.send({
          content: pingEveryone ? '@everyone' : undefined,
          files: [new AttachmentBuilder(png, { name: 'tapviethoa_maintenance.png' })],
          components: [row],
          allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
        })
      : channel.send({
          content: pingEveryone ? '@everyone' : undefined,
          embeds: [
            new EmbedBuilder()
              .setColor(0xdc2626)
              .setTitle(`🔧 THÔNG BÁO BẢO TRÌ — ${title}`)
              .setDescription(
                `**${subtitle}**\n${description}\n\n🕒 **Bắt đầu:** \`${startTime}\` • 📅 **Dự kiến hoàn tất:** \`${endTime}\``,
              )
              .setTimestamp(),
          ],
          components: [row],
          allowedMentions: pingEveryone ? { parse: ['everyone'] } : { parse: [] },
        }),
  );

  return {
    messageId: sentMsg.id,
    messageUrl: sentMsg.url,
    channelId: sentMsg.channelId,
    guildId: settings.guildId,
    gameNames: [title],
  };
}
