import { hexToColorInt } from '../config.js';
import {
  renderMaintenanceCard,
  renderNewTranslationCard,
  renderProgressCard,
  renderUpdateTranslationCard,
} from './cardRenderer.js';
import {
  buildDiscordMessageUrl,
  deleteRestChannelMessage,
  editRestChannelMessage,
  RestMessageFile,
  sendRestChannelMessage,
} from './discordRest.js';
import {
  buildProgressBar,
  DEFAULT_TRANSLATOR_NAME,
  MaintenancePayload,
  NewTranslationPayload,
  ProgressTranslationPayload,
  PublishResult,
  UpdateTranslationPayload,
} from './publisher.js';
import {
  findProgressCard,
  flushSettingsPersist,
  getDefaultPublisherGuildId,
  getGuildSettings,
  GuildSettings,
  normalizeProjectKey,
  removeProgressCard,
  saveProgressCard,
} from './settingsStore.js';
import { extractSteamAppId, fetchSteamGameInfo } from './steam.js';

interface DiscordLinkButtonJson {
  type: 2;
  style: 5;
  label: string;
  emoji?: { name: string };
  url: string;
}

interface DiscordActionRowJson {
  type: 1;
  components: DiscordLinkButtonJson[];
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

function buildRestLinkRow(
  settings: GuildSettings,
  customWebUrl?: string,
  steamAppId?: string | null,
): DiscordActionRowJson {
  const webTarget = isHttpUrl(customWebUrl) ? customWebUrl.trim() : settings.libraryUrl;

  const components: DiscordLinkButtonJson[] = [
    {
      type: 2,
      style: 5,
      label: 'Tải bản Việt hóa',
      emoji: { name: '⬇️' },
      url: settings.launcherUrl,
    },
    {
      type: 2,
      style: 5,
      label: 'Trang game',
      emoji: { name: '🌐' },
      url: webTarget,
    },
  ];

  const cleanAppId = steamAppId?.trim();
  if (cleanAppId && /^\d+$/.test(cleanAppId)) {
    components.push({
      type: 2,
      style: 5,
      label: 'Xem trên Steam',
      emoji: { name: '🎮' },
      url: `https://store.steampowered.com/app/${cleanAppId}/`,
    });
  }

  return { type: 1, components };
}

function resolveRestGuildSettings(explicitGuildId?: string): GuildSettings {
  const guildId = explicitGuildId?.trim() || getDefaultPublisherGuildId();
  if (!guildId) {
    throw new Error(
      'Chưa chọn máy chủ Discord mặc định. Hãy mở Web Dashboard hoặc gõ /setup trong máy chủ của bạn.',
    );
  }
  return getGuildSettings(guildId);
}

function assertChannelId(channelId: string, label: string): string {
  const trimmed = channelId.trim();
  if (!trimmed) {
    throw new Error(
      `Máy chủ này chưa chọn kênh ${label}. Hãy chọn kênh trên trang Web Quản Trị hoặc dùng lệnh /setup ngay trong Discord.`,
    );
  }
  return trimmed;
}

async function completeMatchingProgressCardRest(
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
    const cover = info.coverImageUrl || card.coverImageUrl;
    const doneDesc = [
      `# [Hoàn Thành 100%] ${info.gameName} VIỆT HÓA`,
      '• Dự án Việt hóa đã hoàn thiện **100%** và chính thức phát hành cho cộng đồng 🥰',
      '',
      `📊 **Tiến độ:** ${buildProgressBar(100)}`,
      `👥 **Thực hiện:** **${info.translatorName}**`,
    ].join('\n');

    const doneEmbed: Record<string, unknown> = {
      color: hexToColorInt(settings.newEmbedColor, 0x2ecc71),
      description: doneDesc,
      footer: { text: `${info.translatorName} • Đã Phát Hành Chính Thức` },
      timestamp: new Date().toISOString(),
    };
    if (isHttpUrl(cover)) {
      doneEmbed.image = { url: cover };
    }

    const components: DiscordLinkButtonJson[] = [
      {
        type: 2,
        style: 5,
        label: 'Xem bài phát hành chính thức',
        emoji: { name: '📢' },
        url: info.releaseMessageUrl,
      },
      {
        type: 2,
        style: 5,
        label: 'Tải app Launcher cài đặt',
        emoji: { name: '⬇️' },
        url: settings.launcherUrl,
      },
    ];

    const doneAppId = (info.steamAppId || card.steamAppId || '').trim();
    if (/^\d+$/.test(doneAppId)) {
      components.push({
        type: 2,
        style: 5,
        label: 'Xem trên Steam',
        emoji: { name: '🎮' },
        url: `https://store.steampowered.com/app/${doneAppId}/`,
      });
    }

    const actionRow: DiscordActionRowJson = { type: 1, components };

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
      await editRestChannelMessage(
        card.channelId,
        card.messageId,
        {
          content: null,
          embeds: [],
          components: [actionRow],
        },
        [{ name: 'tapviethoa_done.png', data: donePng }],
      ).catch(() => null);
    } else {
      await editRestChannelMessage(card.channelId, card.messageId, {
        content: null,
        embeds: [doneEmbed],
        attachments: [],
        components: [actionRow],
      }).catch(() => null);
    }
  } finally {
    removeProgressCard(settings.guildId, card.key);
    await flushSettingsPersist();
  }
}

export async function publishNewTranslationRest(
  payload: NewTranslationPayload,
): Promise<PublishResult> {
  const settings = resolveRestGuildSettings(payload.guildId);
  const channelId = assertChannelId(
    payload.channelIdOverride || settings.newChannelId,
    'Việt hóa mới (/new)',
  );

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

  const embed: Record<string, unknown> = {
    color: hexToColorInt(settings.newEmbedColor, 0x2ecc71),
    description: fullDescription,
    footer: { text: `${translatorName} • Việt Hóa Mới` },
    timestamp: new Date().toISOString(),
  };
  if (isHttpUrl(resolvedCover)) {
    embed.image = { url: resolvedCover };
  }

  const pingEveryone = payload.pingEveryone ?? settings.pingEveryone;
  const extractedAppId = payload.steamInput ? extractSteamAppId(payload.steamInput) : null;
  const row = buildRestLinkRow(settings, payload.webUrl, extractedAppId);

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
    console.warn('[RestPublisher] Lỗi vẽ thẻ Việt Hóa Mới, chuyển về Embed dự phòng:', err);
  }

  const allowedMentions = pingEveryone ? { parse: ['everyone'] } : { parse: [] };
  const sent = cardPng
    ? await sendRestChannelMessage(
        channelId,
        {
          content: pingEveryone ? '@everyone' : undefined,
          components: [row],
          allowed_mentions: allowedMentions,
        },
        [{ name: 'tapviethoa_new.png', data: cardPng }],
      )
    : await sendRestChannelMessage(channelId, {
        content: pingEveryone ? '@everyone' : undefined,
        embeds: [embed],
        components: [row],
        allowed_mentions: allowedMentions,
      });

  const messageUrl = buildDiscordMessageUrl(settings.guildId, sent.channel_id, sent.id);

  await completeMatchingProgressCardRest(settings, {
    gameId: payload.gameId,
    steamAppId: extractedAppId ?? undefined,
    gameName: resolvedName,
    coverImageUrl: resolvedCover,
    translatorName,
    releaseMessageUrl: messageUrl,
  }).catch((err) => {
    console.warn('[RestPublisher] Không thể cập nhật thẻ tiến độ sang hoàn thành:', err);
  });

  return {
    messageId: sent.id,
    messageUrl,
    channelId: sent.channel_id,
    guildId: settings.guildId,
    gameNames: [resolvedName],
  };
}

export async function publishTranslationProgressRest(
  payload: ProgressTranslationPayload,
): Promise<PublishResult & { updatedExisting: boolean }> {
  const settings = resolveRestGuildSettings(payload.guildId);
  const extractedAppId = payload.steamInput ? extractSteamAppId(payload.steamInput) : null;

  if (payload.action === 'remove') {
    const card = findProgressCard(settings.guildId, {
      gameId: payload.gameId,
      steamAppId: extractedAppId ?? undefined,
      gameName: payload.gameName,
    });
    if (card) {
      await deleteRestChannelMessage(card.channelId, card.messageId).catch(() => null);
      removeProgressCard(settings.guildId, card.key);
      await flushSettingsPersist();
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

  const channelId = assertChannelId(
    payload.channelIdOverride || settings.progressChannelId,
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

  const embed: Record<string, unknown> = {
    color: hexToColorInt(settings.progressEmbedColor, 0xea4828),
    description: descLines,
    footer: { text: `${translatorName} • Tiến Độ Việt Hóa` },
    timestamp: new Date().toISOString(),
  };
  if (isHttpUrl(resolvedCover)) {
    embed.image = { url: resolvedCover };
  }

  const components: DiscordLinkButtonJson[] = [
    {
      type: 2,
      style: 5,
      label: 'Theo dõi trên tapviethoa.online',
      emoji: { name: '🌐' },
      url: settings.libraryUrl,
    },
  ];
  if (steamAppId && /^\d+$/.test(steamAppId)) {
    components.push({
      type: 2,
      style: 5,
      label: 'Xem trên Steam',
      emoji: { name: '🎮' },
      url: `https://store.steampowered.com/app/${steamAppId}/`,
    });
  }
  const row: DiscordActionRowJson = { type: 1, components };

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
    console.warn('[RestPublisher] Lỗi vẽ thẻ Tiến Độ, chuyển về Embed dự phòng:', err);
  }

  if (existing && existing.channelId === channelId) {
    const edited = progPng
      ? await editRestChannelMessage(
          channelId,
          existing.messageId,
          {
            embeds: [],
            components: [row],
          },
          [{ name: 'tapviethoa_progress.png', data: progPng }],
        ).catch(() => null)
      : await editRestChannelMessage(channelId, existing.messageId, {
          embeds: [embed],
          attachments: [],
          components: [row],
        }).catch(() => null);

    if (edited) {
      saveProgressCard(settings.guildId, {
        key: existing.key,
        gameName: resolvedName,
        steamAppId: steamAppId || existing.steamAppId,
        channelId,
        messageId: edited.id,
        progress: clampedPct,
        expectedRelease: expectedText,
        translator: translatorName,
        coverImageUrl: resolvedCover || existing.coverImageUrl,
        updatedAt: new Date().toISOString(),
      });
      await flushSettingsPersist();

      return {
        messageId: edited.id,
        messageUrl: buildDiscordMessageUrl(settings.guildId, edited.channel_id, edited.id),
        channelId: edited.channel_id,
        guildId: settings.guildId,
        gameNames: [resolvedName],
        updatedExisting: true,
      };
    }
  }

  const pingEveryone = Boolean(payload.pingEveryone);
  const allowedMentions = pingEveryone ? { parse: ['everyone'] } : { parse: [] };
  const sent = progPng
    ? await sendRestChannelMessage(
        channelId,
        {
          content: pingEveryone ? '@everyone' : undefined,
          components: [row],
          allowed_mentions: allowedMentions,
        },
        [{ name: 'tapviethoa_progress.png', data: progPng }],
      )
    : await sendRestChannelMessage(channelId, {
        content: pingEveryone ? '@everyone' : undefined,
        embeds: [embed],
        components: [row],
        allowed_mentions: allowedMentions,
      });

  saveProgressCard(settings.guildId, {
    key: existing?.key || projectKey,
    gameName: resolvedName,
    steamAppId: steamAppId || undefined,
    channelId: sent.channel_id,
    messageId: sent.id,
    progress: clampedPct,
    expectedRelease: expectedText,
    translator: translatorName,
    coverImageUrl: resolvedCover || undefined,
    updatedAt: new Date().toISOString(),
  });
  await flushSettingsPersist();

  return {
    messageId: sent.id,
    messageUrl: buildDiscordMessageUrl(settings.guildId, sent.channel_id, sent.id),
    channelId: sent.channel_id,
    guildId: settings.guildId,
    gameNames: [resolvedName],
    updatedExisting: false,
  };
}

export async function publishUpdateTranslationRest(
  payload: UpdateTranslationPayload,
): Promise<PublishResult> {
  if (!payload.games || payload.games.length === 0) {
    throw new Error('Danh sách link Steam cập nhật không được để trống.');
  }

  if (payload.games.length > 10) {
    throw new Error('Tối đa 10 game trong một lần đăng cập nhật.');
  }

  const settings = resolveRestGuildSettings(payload.guildId);
  const channelId = assertChannelId(
    payload.channelIdOverride || settings.updateChannelId || settings.newChannelId,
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

    const embed: Record<string, unknown> = {
      color: colorInt,
      description: descBlocks.join('\n'),
    };
    if (isHttpUrl(game.cover)) {
      embed.image = { url: game.cover };
    }
    if (index === resolvedGames.length - 1) {
      embed.footer = {
        text: isMulti
          ? `${translatorName} • Đã cập nhật ${resolvedGames.length} game theo phiên bản Steam mới nhất`
          : `${translatorName} • Cập Nhật Việt Hóa Theo Phiên Bản Steam`,
      };
      embed.timestamp = new Date().toISOString();
    }
    return embed;
  });

  const pingEveryone = payload.pingEveryone ?? settings.pingEveryone;

  const updateFiles: RestMessageFile[] = [];
  try {
    for (let idx = 0; idx < resolvedGames.length; idx++) {
      const g = resolvedGames[idx];
      const buf = await renderUpdateTranslationCard({
        gameName: g.name,
        coverImageUrl: g.cover,
        buildId: g.buildId,
        version: g.version,
        releaseNotes: g.releaseNotes,
        translator: translatorName,
      });
      updateFiles.push({
        name: `tapviethoa_update_${idx + 1}.png`,
        data: buf,
      });
    }
  } catch (err) {
    console.warn('[RestPublisher] Lỗi vẽ thẻ Cập Nhật, chuyển về Embed dự phòng:', err);
    updateFiles.length = 0;
  }

  const allowedMentions = pingEveryone ? { parse: ['everyone'] } : { parse: [] };
  // Lệnh /update không đính kèm nút Link Buttons theo yêu cầu
  const sent =
    updateFiles.length > 0
      ? await sendRestChannelMessage(
          channelId,
          {
            content: pingEveryone ? '@everyone' : undefined,
            allowed_mentions: allowedMentions,
          },
          updateFiles,
        )
      : await sendRestChannelMessage(channelId, {
          content: pingEveryone ? '@everyone' : undefined,
          embeds,
          allowed_mentions: allowedMentions,
        });

  return {
    messageId: sent.id,
    messageUrl: buildDiscordMessageUrl(settings.guildId, sent.channel_id, sent.id),
    channelId: sent.channel_id,
    guildId: settings.guildId,
    gameNames: resolvedGames.map((g) => g.name),
  };
}

export async function publishMaintenanceNoticeRest(
  payload: MaintenancePayload,
): Promise<PublishResult> {
  const settings = resolveRestGuildSettings(payload.guildId);
  const channelId = assertChannelId(
    payload.channelIdOverride || settings.updateChannelId || settings.newChannelId,
    'Thông báo Bảo trì (/bao-tri)',
  );

  const title = payload.title?.trim() || 'Tạp Việt Hóa Launcher';
  const subtitle = payload.subtitle?.trim() || 'Đang bảo trì hệ thống';
  const description =
    payload.description?.trim() ||
    'Nhằm mang đến trải nghiệm tốt hơn, chúng tôi sẽ bảo trì hệ thống Tạp Việt Hóa Launcher.';
  const startTime = payload.startTime?.trim() || '22:00';
  const endTime = payload.endTime?.trim() || '23:00';

  const row: DiscordActionRowJson = {
    type: 1,
    components: [
      {
        type: 2,
        style: 5,
        label: 'Theo dõi trạng thái',
        emoji: { name: '🔔' },
        url: settings.libraryUrl,
      },
    ],
  };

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
    console.warn('[RestPublisher] Lỗi vẽ thẻ Bảo Trì, chuyển về Embed dự phòng:', err);
  }

  const allowedMentions = pingEveryone ? { parse: ['everyone'] } : { parse: [] };
  const sent = png
    ? await sendRestChannelMessage(
        channelId,
        {
          content: pingEveryone ? '@everyone' : undefined,
          components: [row],
          allowed_mentions: allowedMentions,
        },
        [{ name: 'tapviethoa_maintenance.png', data: png }],
      )
    : await sendRestChannelMessage(channelId, {
        content: pingEveryone ? '@everyone' : undefined,
        embeds: [
          {
            color: 0xdc2626,
            title: `🔧 THÔNG BÁO BẢO TRÌ — ${title}`,
            description: `**${subtitle}**\n${description}\n\n🕒 **Bắt đầu:** \`${startTime}\` • 📅 **Dự kiến hoàn tất:** \`${endTime}\``,
            timestamp: new Date().toISOString(),
          },
        ],
        components: [row],
        allowed_mentions: allowedMentions,
      });

  return {
    messageId: sent.id,
    messageUrl: buildDiscordMessageUrl(settings.guildId, sent.channel_id, sent.id),
    channelId: sent.channel_id,
    guildId: settings.guildId,
    gameNames: [title],
  };
}
