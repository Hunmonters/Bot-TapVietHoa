export interface SteamGameInfo {
  appId: string;
  name: string;
  headerImage: string;
  storeUrl: string;
}

interface SteamAppDetailsEntry {
  success?: boolean;
  data?: {
    name?: string;
    header_image?: string;
  };
}

/**
 * Tách Steam App ID từ đường dẫn Steam Store / Community hoặc mã số App ID trực tiếp.
 * Ví dụ hỗ trợ:
 * - https://store.steampowered.com/app/2849080/Kingdom_Rush_5_Alliance_TD/
 * - https://steamcommunity.com/app/2849080
 * - 2849080
 */
export function extractSteamAppId(input: string): string | null {
  const trimmed = input.trim();
  if (/^\d{2,10}$/.test(trimmed)) {
    return trimmed;
  }

  const urlMatch = trimmed.match(/\/app\/(\d{2,10})\b/i);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  const protocolMatch = trimmed.match(/steam:\/\/(?:run|store)\/(\d{2,10})\b/i);
  if (protocolMatch?.[1]) {
    return protocolMatch[1];
  }

  return null;
}

async function querySteamApi(appId: string, countryCode?: string): Promise<SteamAppDetailsEntry | null> {
  const params = new URLSearchParams({
    appids: appId,
    l: 'english',
  });
  if (countryCode) {
    params.set('cc', countryCode);
  }

  const url = `https://store.steampowered.com/api/appdetails?${params.toString()}`;
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'TapVietHoaDiscordBot/1.0 (+https://www.tapviethoa.online)',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as Record<string, SteamAppDetailsEntry>;
  return payload[appId] ?? null;
}

/**
 * Truy vấn thông tin Tên game & Ảnh bìa từ Steam Store API.
 * Tự động thử lại với vùng US nếu game bị khóa vùng tại Việt Nam (VD: game Sony, Konami, Bandai...).
 */
export async function fetchSteamGameInfo(steamInput: string): Promise<SteamGameInfo> {
  const appId = extractSteamAppId(steamInput);
  if (!appId) {
    throw new Error(
      `Không nhận diện được link Steam hoặc App ID hợp lệ từ: "${steamInput}"`,
    );
  }

  let entry = await querySteamApi(appId);
  if (!entry?.success || !entry.data?.name) {
    entry = await querySteamApi(appId, 'us');
  }

  if (!entry?.success || !entry.data?.name) {
    throw new Error(
      `Không tìm thấy thông tin game trên Steam cho App ID ${appId}. Hãy kiểm tra lại link hoặc nhập tên game thủ công.`,
    );
  }

  const fallbackHeader = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;

  return {
    appId,
    name: entry.data.name.trim(),
    headerImage: entry.data.header_image?.trim() || fallbackHeader,
    storeUrl: `https://store.steampowered.com/app/${appId}/`,
  };
}
