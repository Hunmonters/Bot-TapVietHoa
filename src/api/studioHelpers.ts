import {
  renderMaintenanceCard,
  renderNewTranslationCard,
  renderProgressCard,
  renderUpdateTranslationCard,
} from '../services/cardRenderer.js';
import { isR2Configured } from '../services/r2Storage.js';
import { getSettingsSummary } from '../services/settingsStore.js';
import { extractSteamAppId, fetchSteamGameInfo } from '../services/steam.js';

function asOptStr(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

export interface LivePreviewResult {
  png: Buffer;
  resolvedName: string;
  resolvedCover: string;
  steamAppId: string;
}

export async function renderLivePreviewFromBody(
  body: Record<string, unknown>,
): Promise<LivePreviewResult> {
  const rawType = (asOptStr(body.type) || 'new').toLowerCase();
  const type = ['new', 'update', 'progress', 'maintenance'].includes(rawType)
    ? rawType
    : 'new';

  if (type === 'maintenance') {
    const title = asOptStr(body.title) || 'Tạp Việt Hóa Launcher';
    const png = await renderMaintenanceCard({
      title,
      subtitle: asOptStr(body.subtitle) || 'Đang bảo trì hệ thống',
      description:
        asOptStr(body.description) ||
        'Nhằm mang đến trải nghiệm tốt hơn, chúng tôi sẽ bảo trì hệ thống Tạp Việt Hóa Launcher.',
      startTime: asOptStr(body.startTime) || '22:00',
      endTime: asOptStr(body.endTime) || '23:00',
    });
    return { png, resolvedName: title, resolvedCover: '', steamAppId: '' };
  }

  const steamRaw =
    asOptStr(body.steamInput) || asOptStr(body.steam) || asOptStr(body.steamUrl) || '';
  const firstSteamToken = steamRaw.split(/[\r\n,\s]+/).find(Boolean) || '';
  let resolvedName = asOptStr(body.gameName) || '';
  let resolvedCover = asOptStr(body.coverImageUrl) || '';
  let steamAppId = firstSteamToken ? extractSteamAppId(firstSteamToken) || '' : '';

  if (firstSteamToken && (!resolvedName || !resolvedCover)) {
    try {
      const info = await fetchSteamGameInfo(firstSteamToken);
      if (!resolvedName) resolvedName = info.name;
      if (!resolvedCover) resolvedCover = info.headerImage;
      if (!steamAppId) steamAppId = info.appId;
    } catch {
      // Giữ tên mặc định nếu người dùng đang gõ dở link Steam
    }
  }

  const fallbackSamples: Record<string, { name: string; cover: string }> = {
    new: {
      name: 'Echoes of Mystralia',
      cover:
        'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/974480/0e8b8eb2c38b4ec3f3cf0690a0643c4b5a314c86/header_alt_assets_2.jpg',
    },
    update: {
      name: 'MONOMOON',
      cover:
        'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3285880/d47979f80e7e19ff0ffca75f42ba98a6238a3ce4/header.jpg',
    },
    progress: {
      name: 'Farm & Feast',
      cover:
        'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/4521650/d4cdc74914f969e7e027a4eba7522571d51b3109/header.jpg',
    },
  };

  const sample = fallbackSamples[type] || fallbackSamples.new;
  const finalName = resolvedName || sample.name;
  const finalCover = resolvedCover || (!resolvedName ? sample.cover : '');

  if (type === 'update') {
    const png = await renderUpdateTranslationCard({
      gameName: finalName,
      coverImageUrl: finalCover,
      buildId: asOptStr(body.buildId),
      version: asOptStr(body.version),
      releaseNotes: asOptStr(body.releaseNotes) || asOptStr(body.notes),
      translator: asOptStr(body.translator) || 'Tạp Việt Hóa',
    });
    return { png, resolvedName: finalName, resolvedCover: finalCover, steamAppId };
  }

  if (type === 'progress') {
    const rawPct = Number(body.progress ?? 50);
    const pct = Number.isNaN(rawPct) ? 50 : Math.max(0, Math.min(100, Math.round(rawPct)));
    const png = await renderProgressCard({
      gameName: finalName,
      coverImageUrl: finalCover,
      progress: pct,
      expectedRelease: asOptStr(body.expectedRelease) || 'Đang cập nhật',
      notes: asOptStr(body.notes),
    });
    return { png, resolvedName: finalName, resolvedCover: finalCover, steamAppId };
  }

  const png = await renderNewTranslationCard({
    gameName: finalName,
    coverImageUrl: finalCover,
    buildId: asOptStr(body.buildId),
    version: asOptStr(body.version),
    translator: asOptStr(body.translator) || 'Tạp Việt Hóa',
    tagline: asOptStr(body.notes),
  });
  return { png, resolvedName: finalName, resolvedCover: finalCover, steamAppId };
}

export interface RemoteNodeHealth {
  url: string;
  reachable: boolean;
  latencyMs: number;
  statusCode?: number;
  botReady?: boolean;
  botTag?: string | null;
  memoryRssMb?: number;
  publishQueuePending?: number;
  publishQueueStatus?: string;
  error?: string;
}

export async function probeRemoteHealth(healthUrl: string, timeoutMs = 4500): Promise<RemoteNodeHealth> {
  const started = Date.now();
  try {
    const res = await fetch(healthUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'TapVietHoa-Studio-Monitor/2.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return {
        url: healthUrl,
        reachable: false,
        latencyMs,
        statusCode: res.status,
        error: `HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as Record<string, unknown>;
    return {
      url: healthUrl,
      reachable: true,
      latencyMs,
      statusCode: res.status,
      botReady: Boolean(json.botReady),
      botTag: typeof json.botTag === 'string' ? json.botTag : null,
      memoryRssMb: typeof json.memoryRssMb === 'number' ? json.memoryRssMb : undefined,
      publishQueuePending:
        typeof json.publishQueuePending === 'number' ? json.publishQueuePending : undefined,
      publishQueueStatus:
        typeof json.publishQueueStatus === 'string' ? json.publishQueueStatus : undefined,
    };
  } catch (err) {
    return {
      url: healthUrl,
      reachable: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : 'Không thể kết nối',
    };
  }
}

export async function buildHybridSystemSnapshot(local: {
  runtime: 'vercel-rest' | 'render-ws';
  botReady: boolean;
  botTag: string | null;
  publishQueuePending?: number;
  publishQueueStatus?: string;
}) {
  const summary = getSettingsSummary();
  const memoryRssMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;

  let renderHealth: RemoteNodeHealth;
  if (local.runtime === 'render-ws') {
    renderHealth = {
      url: 'https://bot-tapviethoa.onrender.com/api/health',
      reachable: true,
      latencyMs: 0,
      statusCode: 200,
      botReady: local.botReady,
      botTag: local.botTag,
      memoryRssMb,
      publishQueuePending: local.publishQueuePending ?? 0,
      publishQueueStatus: local.publishQueueStatus ?? 'idle',
    };
  } else {
    const renderUrl =
      process.env.RENDER_HEALTH_URL?.trim() || 'https://bot-tapviethoa.onrender.com/api/health';
    renderHealth = await probeRemoteHealth(renderUrl, 4500);
  }

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    currentRuntime: local.runtime,
    vercel: {
      ok: local.runtime === 'vercel-rest' ? true : undefined,
      botReady: local.botReady,
      botTag: local.botTag,
      memoryRssMb: local.runtime === 'vercel-rest' ? memoryRssMb : undefined,
    },
    render: renderHealth,
    r2: {
      configured: isR2Configured(),
      guildCount: summary.guildCount,
      activePublisherGuilds: summary.activePublisherGuilds,
      totalProgressCards: summary.totalProgressCards,
      totalIncidents: summary.totalIncidents,
      lastSyncedAt: summary.lastLoadedAt ? new Date(summary.lastLoadedAt).toISOString() : null,
    },
  };
}
