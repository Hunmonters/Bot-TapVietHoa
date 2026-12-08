import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { Resvg } from '@resvg/resvg-js';

const CARD_W = 1000;
const CARD_H = 430;
const EXPORT_W = 1000; // Chuẩn 1000x430 (~1.82x khung hiển thị 550px của Discord): siêu nét mà nhẹ hơn ~55% dung lượng & nhanh gấp đôi CPU!
const FONT_FAMILY = 'Be Vietnam Pro';

let cachedFontFiles: string[] | null = null;
let cachedBrandLogoUri: string | null | undefined = undefined;

interface PendingWorkerJob {
  resolve: (buf: Buffer) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

let activeWorker: Worker | null = null;
let nextWorkerReqId = 1;
const pendingWorkerJobs = new Map<number, PendingWorkerJob>();

export function isCardWorkerActive(): boolean {
  return activeWorker !== null;
}

function failAllPendingWorkerJobs(reason: string): void {
  for (const [id, job] of pendingWorkerJobs.entries()) {
    clearTimeout(job.timer);
    job.reject(new Error(reason));
    pendingWorkerJobs.delete(id);
  }
}

function getOrStartWorker(): Worker | null {
  if (activeWorker) return activeWorker;
  try {
    const workerPath = path.join(__dirname, 'cardWorker.js');
    const worker = new Worker(workerPath, {
      workerData: {
        fontFiles: getFontFiles(),
        defaultFontFamily: FONT_FAMILY,
      },
    });
    worker.unref();

    worker.on('message', (msg: { id: number; ok: boolean; png?: Uint8Array; error?: string }) => {
      const pending = pendingWorkerJobs.get(msg.id);
      if (!pending) return;
      pendingWorkerJobs.delete(msg.id);
      clearTimeout(pending.timer);
      if (msg.ok && msg.png) {
        pending.resolve(Buffer.from(msg.png.buffer, msg.png.byteOffset, msg.png.byteLength));
      } else {
        pending.reject(new Error(msg.error || 'Lỗi vẽ thẻ PNG trong Worker Thread'));
      }
    });

    worker.on('error', (err) => {
      console.error('⚠️ [CardWorker] Lỗi luồng phụ vẽ ảnh:', err);
      activeWorker = null;
      failAllPendingWorkerJobs(`CardWorker error: ${err.message}`);
    });

    worker.on('exit', (code) => {
      if (activeWorker === worker) {
        activeWorker = null;
      }
      if (pendingWorkerJobs.size > 0) {
        failAllPendingWorkerJobs(`CardWorker exited unexpectedly (code ${code})`);
      }
    });

    activeWorker = worker;
    return worker;
  } catch (err) {
    console.warn('⚠️ [CardWorker] Không thể khởi tạo Worker Thread, dùng fallback:', err);
    return null;
  }
}

function getFontFiles(): string[] {
  if (cachedFontFiles) return cachedFontFiles;
  const candidateDirs = [
    path.resolve(process.cwd(), 'assets', 'fonts'),
    path.resolve(process.cwd(), '..', 'assets', 'fonts'),
    path.resolve(__dirname, '..', '..', 'assets', 'fonts'),
  ];
  for (const dir of candidateDirs) {
    if (fs.existsSync(dir)) {
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.toLowerCase().endsWith('.ttf') || f.toLowerCase().endsWith('.otf'))
        .map((f) => path.join(dir, f));
      if (files.length > 0) {
        cachedFontFiles = files;
        return files;
      }
    }
  }
  cachedFontFiles = [];
  return [];
}

function getBrandLogoDataUri(): string | null {
  if (cachedBrandLogoUri !== undefined) return cachedBrandLogoUri;
  const candidates = [
    path.resolve(process.cwd(), 'assets', 'brand', 'tvh_logo.png'),
    path.resolve(process.cwd(), '..', 'assets', 'brand', 'tvh_logo.png'),
    path.resolve(__dirname, '..', '..', 'assets', 'brand', 'tvh_logo.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        const b64 = fs.readFileSync(p).toString('base64');
        cachedBrandLogoUri = `data:image/png;base64,${b64}`;
        return cachedBrandLogoUri;
      } catch {
        // ignore
      }
    }
  }
  cachedBrandLogoUri = null;
  return null;
}

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripEmojiAndMarkdown(text: string): string {
  return String(text || '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^[\s•\-–—*]+/, '')
    .replace(
      /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chuẩn hóa mã phiên bản / Build — xóa sạch mọi tiền tố v/vv bị lặp */
function normalizeVersionCore(raw: string): string {
  return stripEmojiAndMarkdown(raw).replace(/^v+/i, '').trim();
}

function formatVersionLabel(raw: string): string {
  const core = normalizeVersionCore(raw);
  if (!core) return '';
  return core.includes('.') ? `v${core}` : core;
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) break;
      }
      current =
        word.length > maxCharsPerLine
          ? `${word.slice(0, maxCharsPerLine - 1)}…`
          : word;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  const joined = lines.join(' ');
  if (joined.length < text.trim().length && lines.length > 0) {
    const last = lines[lines.length - 1];
    if (!last.endsWith('…')) {
      lines[lines.length - 1] =
        last.length >= maxCharsPerLine
          ? `${last.slice(0, maxCharsPerLine - 1)}…`
          : `${last}…`;
    }
  }

  return lines;
}

async function fetchImageAsDataUri(imageUrl?: string): Promise<string | null> {
  if (!imageUrl || !/^https?:\/\//i.test(imageUrl.trim())) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(imageUrl.trim(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; TapVietHoaBot/2.0)',
        Accept: 'image/jpeg,image/png,image/*;q=0.8',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const rawMime = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (rawMime.includes('webp')) return null;
    const arr = new Uint8Array(await res.arrayBuffer());
    if (arr.byteLength === 0 || arr.byteLength > 8 * 1024 * 1024) return null;
    const b64 = Buffer.from(arr).toString('base64');
    return `data:${rawMime};base64,${b64}`;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

async function renderSvgToPng(svg: string): Promise<Buffer> {
  // Trên Vercel Serverless (Fluid Compute 1+ vCPU), gọi trực tiếp Resvg (~120ms) để tránh lỗi bundler không gom cardWorker.js
  const useWorker = process.env.VERCEL !== '1' && process.env.DISABLE_CARD_WORKER !== '1';
  const worker = useWorker ? getOrStartWorker() : null;
  if (worker) {
    try {
      return await new Promise<Buffer>((resolve, reject) => {
        const id = nextWorkerReqId++;
        const timer = setTimeout(() => {
          pendingWorkerJobs.delete(id);
          reject(new Error('Quá thời gian vẽ thẻ PNG (15s) trong Worker Thread'));
        }, 15_000);
        timer.unref();
        pendingWorkerJobs.set(id, { resolve, reject, timer });
        worker.postMessage({ id, svg, exportWidth: EXPORT_W });
      });
    } catch (err) {
      console.warn('⚠️ [CardRenderer] Worker Thread gặp sự cố, tự khôi phục & dự phòng:', err);
    }
  }

  // Fallback an toàn nếu môi trường không chạy được Worker Thread
  const fontFiles = getFontFiles();
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: EXPORT_W },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: FONT_FAMILY,
    },
  });
  const rendered = resvg.render();
  return Buffer.from(rendered.asPng());
}

function buildBrandBadgeTopRight(): string {
  const logoUri = getBrandLogoDataUri();
  if (!logoUri) {
    return `
    <rect x="780" y="16" width="188" height="40" rx="20" fill="rgba(11,15,24,0.74)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/>
    <text x="874" y="42" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="14.5" font-weight="700" fill="#E2E8F0">tapviethoa.online</text>
    `;
  }
  return `
  <rect x="742" y="16" width="226" height="44" rx="22" fill="rgba(11,15,24,0.74)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/>
  <text x="896" y="43" text-anchor="end" font-family="${FONT_FAMILY}" font-size="14.5" font-weight="700" fill="#E2E8F0" letter-spacing="0.2">tapviethoa.online</text>
  <image href="${logoUri}" x="904" y="6" width="64" height="64" preserveAspectRatio="xMidYMid meet"/>
  `;
}

function buildSlantedRibbon(
  label: string,
  width: number,
  gradStart: string,
  gradEnd: string,
  textColor: string,
  iconSvg: string,
): string {
  const yTop = 18;
  const h = 46;
  const yBot = yTop + h;
  const slant = 24;
  return `
  <defs>
    <linearGradient id="ribbonGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${gradStart}" />
      <stop offset="100%" stop-color="${gradEnd}" />
    </linearGradient>
  </defs>
  <polygon points="7,${yTop} ${width},${yTop} ${width - slant},${yBot} 7,${yBot}" fill="url(#ribbonGrad)" />
  <polygon points="${width + 10},${yTop} ${width + 24},${yTop} ${width + 24 - slant},${yBot} ${width + 10 - slant},${yBot}" fill="${gradEnd}" opacity="0.52" />
  <polygon points="${width + 32},${yTop} ${width + 42},${yTop} ${width + 42 - slant},${yBot} ${width + 32 - slant},${yBot}" fill="${gradEnd}" opacity="0.25" />
  <g transform="translate(26, ${yTop + 11})">${iconSvg}</g>
  <text x="62" y="${yTop + 31}" font-family="${FONT_FAMILY}" font-size="21" font-weight="800" fill="${textColor}" letter-spacing="0.8">${escapeXml(label)}</text>
  `;
}

/** Khung ảnh bìa Steam giữ đúng cỡ gốc 1:1 (436x204 — tuyệt đối không phóng to gây mờ) */
function buildNativeCoverFrame(
  coverUri: string | null,
  accentHex: string,
  clipId: string,
): string {
  const inner = coverUri
    ? `<image href="${coverUri}" x="530" y="76" width="436" height="204" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect x="530" y="76" width="436" height="204" rx="14" fill="rgba(255,255,255,0.04)" />
       <text x="748" y="185" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="18" font-weight="700" fill="#64748B">TẠP VIỆT HÓA</text>`;

  return `
  <defs>
    <clipPath id="${clipId}"><rect x="530" y="76" width="436" height="204" rx="14"/></clipPath>
  </defs>
  <rect x="526" y="72" width="444" height="212" rx="16" fill="${accentHex}" fill-opacity="0.16" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
  ${inner}
  `;
}

/** Lọc bỏ tiền tố/hậu tố chữ Nhật/Trung/Hàn (CJK) mà bộ font tiếng Việt không có glyph, giữ sạch tên Latin/tiếng Việt */
export function sanitizeGameDisplayTitle(rawName: string): string {
  const original = String(rawName || '').trim();
  if (!original) return '';

  const hasLatin = /[A-Za-zÀ-ỹ0-9]/.test(original);
  if (!hasLatin) return original;

  // Xóa các ký tự CJK (Kanji, Hiragana, Katakana, Hangul, dấu chấm câu full-width)
  const stripped = original
    .replace(/[\u3000-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uAC00-\uD7AF\uFF00-\uFFEF]+/g, ' ')
    .replace(/^[\s/|\\\-–—:：・·•]+/, '')
    .replace(/[\s/|\\\-–—:：・·•]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return stripped || original;
}

function buildTitleBlock(
  gameName: string,
  yFirstLine: number,
): { svg: string; nextY: number } {
  const cleanTitle = sanitizeGameDisplayTitle(gameName).toUpperCase();
  const fontSize = cleanTitle.length > 34 ? 30 : cleanTitle.length > 22 ? 35 : 40;
  const charsPerLine = fontSize <= 30 ? 25 : fontSize <= 35 ? 21 : 18;
  const lines = wrapText(cleanTitle, charsPerLine, 2);
  const lineHeight = fontSize + 8;

  const svg = lines
    .map(
      (line, idx) =>
        `<text x="34" y="${yFirstLine + idx * lineHeight}" font-family="${FONT_FAMILY}" font-size="${fontSize}" font-weight="800" fill="#FFFFFF" letter-spacing="-0.4">${escapeXml(line)}</text>`,
    )
    .join('\n');

  return {
    svg,
    nextY: yFirstLine + (lines.length - 1) * lineHeight + 16,
  };
}

// =========================================================================
// 1. THẺ VIỆT HÓA MỚI (CAM THƯƠNG HIỆU #EA4828 — ẢNH STEAM CỠ GỐC 1:1)
// =========================================================================
export interface NewCardInput {
  gameName: string;
  coverImageUrl?: string;
  buildId?: string;
  version?: string;
  translator?: string;
  tagline?: string;
}

export async function renderNewTranslationCard(input: NewCardInput): Promise<Buffer> {
  const coverUri = await fetchImageAsDataUri(input.coverImageUrl);
  const translator = stripEmojiAndMarkdown(input.translator || 'Tạp Việt Hóa') || 'Tạp Việt Hóa';

  const buildCore = normalizeVersionCore(input.buildId || '');
  const verCore = normalizeVersionCore(input.version || '');
  const sameBuildVer =
    Boolean(buildCore) && Boolean(verCore) && buildCore.toLowerCase() === verCore.toLowerCase();

  let buildLabel = 'Phiên bản: Chuẩn 100%';
  if (buildCore && verCore && !sameBuildVer) {
    buildLabel = `Build ${buildCore} • ${formatVersionLabel(verCore)}`;
  } else if (verCore) {
    buildLabel = `Phiên bản: ${formatVersionLabel(verCore)}`;
  } else if (buildCore) {
    buildLabel = buildCore.includes('.')
      ? `Phiên bản: v${buildCore}`
      : `Build: ${buildCore}`;
  }

  const rawTagline = stripEmojiAndMarkdown(input.tagline || '');
  const tagline =
    rawTagline && !rawTagline.toLowerCase().startsWith('các bạn tải về')
      ? wrapText(rawTagline, 76, 1)[0]
      : 'Khám phá thế giới, trải nghiệm trọn vẹn cùng bản Việt hóa chất lượng cao!';

  const megaphoneIcon = `<path d="M18 3L8 8H4a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h1l2 5h3l-1.5-5H8l10 5V3zM21 9.5a4 4 0 0 1 0 5" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  const gearIcon = `<circle cx="10" cy="10" r="3" fill="none" stroke="#FF8A65" stroke-width="1.9"/><path d="M10 2v2.2M10 15.8V18M2 10h2.2M15.8 10H18M4.3 4.3l1.6 1.6M14.1 14.1l1.6 1.6M15.7 4.3l-1.6 1.6M5.9 14.1l-1.6 1.6" stroke="#FF8A65" stroke-width="1.9" stroke-linecap="round"/>`;
  const usersIcon = `<circle cx="8" cy="7" r="3" fill="none" stroke="#60A5FA" stroke-width="1.9"/><path d="M2.5 16.5a5.5 5.5 0 0 1 11 0" fill="none" stroke="#60A5FA" stroke-width="1.9" stroke-linecap="round"/>`;

  const title = buildTitleBlock(input.gameName, 128);
  const subY = title.nextY + 26;
  const lineY = subY + 14;
  const metaY = 300;
  const footerY = 366;

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
  <defs>
    <clipPath id="cardClipNew"><rect x="0" y="0" width="${CARD_W}" height="${CARD_H}" rx="18"/></clipPath>
    <linearGradient id="bgNew" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b0e16"/>
      <stop offset="58%" stop-color="#121724"/>
      <stop offset="100%" stop-color="#281414"/>
    </linearGradient>
    <radialGradient id="glowNew" cx="76%" cy="42%" r="42%">
      <stop offset="0%" stop-color="#EA4828" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#EA4828" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g clip-path="url(#cardClipNew)">
    <rect width="${CARD_W}" height="${CARD_H}" fill="url(#bgNew)"/>
    <rect width="${CARD_W}" height="${CARD_H}" fill="url(#glowNew)"/>
    <rect x="0" y="0" width="7" height="${CARD_H}" fill="#EA4828"/>

    ${buildSlantedRibbon('VIỆT HÓA MỚI', 296, '#EA4828', '#D9381E', '#FFFFFF', megaphoneIcon)}
    ${buildBrandBadgeTopRight()}

    ${title.svg}

    <text x="34" y="${subY}" font-family="${FONT_FAMILY}" font-size="21" font-weight="700" fill="#E2E8F0">Bản Việt hóa đã sẵn sàng!</text>
    <rect x="34" y="${lineY}" width="76" height="5" rx="2.5" fill="#EA4828"/>

    ${buildNativeCoverFrame(coverUri, '#EA4828', 'artClipNew')}

    <!-- Thanh thông số tràn ngang 3 mục (không bao giờ bị cắt cụt) -->
    <rect x="34" y="${metaY}" width="932" height="48" rx="10" fill="rgba(11,15,24,0.86)" stroke="rgba(255,255,255,0.12)" stroke-width="1.2"/>
    <g transform="translate(52, ${metaY + 14})">${gearIcon}</g>
    <text x="82" y="${metaY + 30}" font-family="${FONT_FAMILY}" font-size="16.5" font-weight="700" fill="#F8FAFC">${escapeXml(buildLabel.slice(0, 32))}</text>
    <line x1="396" y1="${metaY + 12}" x2="396" y2="${metaY + 36}" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
    <g transform="translate(416, ${metaY + 14})">${usersIcon}</g>
    <text x="444" y="${metaY + 30}" font-family="${FONT_FAMILY}" font-size="16.5" font-weight="700" fill="#F8FAFC">Thực hiện: ${escapeXml(translator.slice(0, 18))}</text>
    <line x1="704" y1="${metaY + 12}" x2="704" y2="${metaY + 36}" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
    <circle cx="732" cy="${metaY + 24}" r="9" fill="#22C55E"/>
    <path d="M727.5 ${metaY + 24} l3 3 l5.5 -6" fill="none" stroke="#081116" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="750" y="${metaY + 30}" font-family="${FONT_FAMILY}" font-size="16.5" font-weight="700" fill="#86EFAC">Hoàn thiện 100%</text>

    <!-- Thanh mô tả chân thẻ -->
    <rect x="7" y="${footerY}" width="${CARD_W - 7}" height="${CARD_H - footerY}" fill="rgba(8,11,18,0.92)"/>
    <line x1="7" y1="${footerY}" x2="${CARD_W}" y2="${footerY}" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>
    <rect x="34" y="${footerY + 18}" width="4" height="26" rx="2" fill="#EA4828"/>
    <text x="50" y="${footerY + 37}" font-family="${FONT_FAMILY}" font-size="17" font-weight="500" fill="#CBD5E1">${escapeXml(tagline)}</text>
  </g>
  <rect x="0.75" y="0.75" width="${CARD_W - 1.5}" height="${CARD_H - 1.5}" rx="17.5" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
</svg>`;

  return renderSvgToPng(svg);
}

// =========================================================================
// 2. THẺ CẬP NHẬT VIỆT HÓA (XANH DƯƠNG #2563EB — ẢNH STEAM CỠ GỐC 1:1)
// =========================================================================
export interface UpdateCardInput {
  gameName: string;
  coverImageUrl?: string;
  buildId?: string;
  version?: string;
  releaseNotes?: string;
  translator?: string;
}

export async function renderUpdateTranslationCard(input: UpdateCardInput): Promise<Buffer> {
  const coverUri = await fetchImageAsDataUri(input.coverImageUrl);
  const buildCore = normalizeVersionCore(input.buildId || '');
  const verCore = normalizeVersionCore(input.version || '');

  let pillLeft = buildCore ? `Build ${buildCore}` : 'Bản mới nhất';
  let pillRight = verCore ? formatVersionLabel(verCore) : 'Steam Latest';
  if (buildCore && verCore && buildCore.toLowerCase() === verCore.toLowerCase()) {
    pillLeft = 'Bản tương thích';
    pillRight = formatVersionLabel(verCore);
  }

  const parsedBullets: string[] = [];
  if (input.releaseNotes?.trim()) {
    const rawLines = input.releaseNotes
      .split(/\r?\n|;|(?:\.\s+)/)
      .map((s) => stripEmojiAndMarkdown(s))
      .filter((s) => s.length >= 6);
    for (const line of rawLines.slice(0, 2)) {
      parsedBullets.push(wrapText(line, 76, 1)[0]);
    }
  }
  const bullets =
    parsedBullets.length > 0
      ? parsedBullets
      : [
          'Cập nhật tương thích phiên bản Steam mới nhất & sửa lỗi hiển thị font',
          'Mở Tạp Việt Hóa Launcher để tự động cập nhật bản dịch ngay',
        ];

  const syncIcon = `<path d="M20 11a8 8 0 0 0-14.5-4.5L3 9M3 4v5h5M4 13a8 8 0 0 0 14.5 4.5L21 15M21 20v-5h-5" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;

  const title = buildTitleBlock(input.gameName, 126);
  const subY = title.nextY + 22;
  const lineY = subY + 14;
  const pillY = Math.min(234, lineY + 18);

  const bulletsSvg = bullets
    .map((b, idx) => {
      const y = 364 + idx * 32;
      return `
        <circle cx="42" cy="${y - 6}" r="4" fill="#3B82F6"/>
        <text x="56" y="${y}" font-family="${FONT_FAMILY}" font-size="16.5" font-weight="500" fill="#E2E8F0">${escapeXml(b)}</text>
      `;
    })
    .join('\n');

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
  <defs>
    <clipPath id="cardClipUpd"><rect x="0" y="0" width="${CARD_W}" height="${CARD_H}" rx="18"/></clipPath>
    <linearGradient id="bgUpd" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b0e16"/>
      <stop offset="58%" stop-color="#111829"/>
      <stop offset="100%" stop-color="#132548"/>
    </linearGradient>
    <radialGradient id="glowUpd" cx="76%" cy="42%" r="42%">
      <stop offset="0%" stop-color="#3B82F6" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#3B82F6" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g clip-path="url(#cardClipUpd)">
    <rect width="${CARD_W}" height="${CARD_H}" fill="url(#bgUpd)"/>
    <rect width="${CARD_W}" height="${CARD_H}" fill="url(#glowUpd)"/>
    <rect x="0" y="0" width="7" height="${CARD_H}" fill="#2563EB"/>

    ${buildSlantedRibbon('CẬP NHẬT VIỆT HÓA', 364, '#2563EB', '#1D4ED8', '#FFFFFF', syncIcon)}
    ${buildBrandBadgeTopRight()}

    ${title.svg}

    <text x="34" y="${subY}" font-family="${FONT_FAMILY}" font-size="20" font-weight="700" fill="#E2E8F0">Phiên bản mới đã phát hành</text>
    <rect x="34" y="${lineY}" width="76" height="5" rx="2.5" fill="#3B82F6"/>

    <!-- Khung chuyển phiên bản / Build -->
    <rect x="34" y="${pillY}" width="464" height="44" rx="9" fill="rgba(11,16,28,0.88)" stroke="rgba(96,165,250,0.36)" stroke-width="1.2"/>
    <text x="52" y="${pillY + 28}" font-family="${FONT_FAMILY}" font-size="16.5" font-weight="700" fill="#94A3B8">${escapeXml(pillLeft.slice(0, 20))}</text>
    <path d="M234 ${pillY + 22} h20 M248 ${pillY + 16} l6 6 l-6 6" fill="none" stroke="#60A5FA" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="272" y="${pillY + 28}" font-family="${FONT_FAMILY}" font-size="16.5" font-weight="800" fill="#FFFFFF">${escapeXml(pillRight.slice(0, 18))}</text>

    ${buildNativeCoverFrame(coverUri, '#3B82F6', 'artClipUpd')}

    <!-- Thanh nội dung cập nhật tràn ngang -->
    <rect x="7" y="302" width="${CARD_W - 7}" height="${CARD_H - 302}" fill="rgba(8,12,22,0.92)"/>
    <line x1="7" y1="302" x2="${CARD_W}" y2="302" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>
    <text x="34" y="332" font-family="${FONT_FAMILY}" font-size="16" font-weight="800" fill="#93C5FD" letter-spacing="0.4">NỘI DUNG CẬP NHẬT:</text>
    ${bulletsSvg}
  </g>
  <rect x="0.75" y="0.75" width="${CARD_W - 1.5}" height="${CARD_H - 1.5}" rx="17.5" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
</svg>`;

  return renderSvgToPng(svg);
}

// =========================================================================
// 3. THẺ TIẾN ĐỘ VIỆT HÓA (VÀNG #F59E0B -> XANH NGỌC #10B981 KHI 100%)
// =========================================================================
export interface ProgressCardInput {
  gameName: string;
  coverImageUrl?: string;
  progress: number;
  expectedRelease?: string;
  notes?: string;
}

export async function renderProgressCard(input: ProgressCardInput): Promise<Buffer> {
  const coverUri = await fetchImageAsDataUri(input.coverImageUrl);
  const pct = Math.max(0, Math.min(100, Math.round(Number(input.progress) || 0)));
  const isDone = pct >= 100;

  const accentHex = isDone ? '#10B981' : '#F59E0B';
  const accentDark = isDone ? '#059669' : '#D97706';
  const bgEnd = isDone ? '#0d2a20' : '#29200d';
  const ribbonText = isDone ? 'ĐÃ HOÀN THÀNH 100%' : 'TIẾN ĐỘ VIỆT HÓA';
  const ribbonTextColor = isDone ? '#FFFFFF' : '#111827';

  let defaultStageText = 'Đang trích xuất dữ liệu văn bản & font chữ...';
  if (isDone) {
    defaultStageText = 'Bản dịch đã hoàn thiện 100% và chính thức phát hành!';
  } else if (pct >= 75) {
    defaultStageText = 'Đang trong giai đoạn kiểm tra trong game...';
  } else if (pct >= 25) {
    defaultStageText = 'Đang biên dịch lời thoại & giao diện tiếng Việt...';
  }

  const customNote = stripEmojiAndMarkdown(input.notes || '');
  const expectedClean = stripEmojiAndMarkdown(input.expectedRelease || '') || 'Đang cập nhật';
  const statusLine = customNote ? wrapText(customNote, 44, 1)[0] : defaultStageText;

  const chartIcon = isDone
    ? `<path d="M5 13l4 4L19 7" fill="none" stroke="${ribbonTextColor}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<rect x="3" y="12" width="4" height="9" rx="1" fill="${ribbonTextColor}"/><rect x="10" y="7" width="4" height="14" rx="1" fill="${ribbonTextColor}"/><rect x="17" y="3" width="4" height="18" rx="1" fill="${ribbonTextColor}"/>`;

  const title = buildTitleBlock(input.gameName, 128);
  const barY = Math.max(title.nextY + 46, 196);
  const barX = pct >= 100 ? 214 : 178;
  const barW = 496 - barX;
  const fillW = Math.max(pct > 0 ? 22 : 0, Math.round((pct / 100) * barW));
  const statusY = barY + 46;
  const expY = statusY + 30;
  const footerY = 346;

  const drawStageBadge = (
    x: number,
    label: string,
    state: 'done' | 'active' | 'pending',
  ): string => {
    const cy = footerY + 42;
    const icon =
      state === 'done'
        ? `<circle cx="${x + 12}" cy="${cy}" r="11" fill="#22C55E"/><path d="M${x + 7} ${cy} l3.5 3.5 l6.5 -7" fill="none" stroke="#081116" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
        : state === 'active'
          ? `<circle cx="${x + 12}" cy="${cy}" r="10" fill="none" stroke="#F59E0B" stroke-width="3" stroke-dasharray="44 18"/>`
          : `<circle cx="${x + 12}" cy="${cy}" r="10" fill="none" stroke="#475569" stroke-width="2.4"/>`;
    const color =
      state === 'done' ? '#F8FAFC' : state === 'active' ? '#FDE68A' : '#64748B';
    return `${icon}<text x="${x + 32}" y="${cy + 6}" font-family="${FONT_FAMILY}" font-size="18" font-weight="700" fill="${color}">${escapeXml(label)}</text>`;
  };

  const s1: 'done' | 'active' | 'pending' = pct >= 25 ? 'done' : 'active';
  const s2: 'done' | 'active' | 'pending' = pct >= 75 ? 'done' : pct >= 25 ? 'active' : 'pending';
  const s3: 'done' | 'active' | 'pending' = pct >= 100 ? 'done' : pct >= 75 ? 'active' : 'pending';

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
  <defs>
    <clipPath id="cardClipProg"><rect x="0" y="0" width="${CARD_W}" height="${CARD_H}" rx="18"/></clipPath>
    <linearGradient id="bgProg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b0e16"/>
      <stop offset="60%" stop-color="#141824"/>
      <stop offset="100%" stop-color="${bgEnd}"/>
    </linearGradient>
    <radialGradient id="glowProg" cx="76%" cy="42%" r="42%">
      <stop offset="0%" stop-color="${accentHex}" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="${accentHex}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="progFill" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${isDone ? '#34D399' : '#FDE047'}"/>
      <stop offset="100%" stop-color="${accentHex}"/>
    </linearGradient>
  </defs>
  <g clip-path="url(#cardClipProg)">
    <rect width="${CARD_W}" height="${CARD_H}" fill="url(#bgProg)"/>
    <rect width="${CARD_W}" height="${CARD_H}" fill="url(#glowProg)"/>
    <rect x="0" y="0" width="7" height="${CARD_H}" fill="${accentHex}"/>

    ${buildSlantedRibbon(ribbonText, isDone ? 378 : 338, accentHex, accentDark, ribbonTextColor, chartIcon)}
    ${buildBrandBadgeTopRight()}

    ${title.svg}

    <text x="34" y="${barY + 12}" font-family="${FONT_FAMILY}" font-size="54" font-weight="800" fill="${isDone ? '#34D399' : '#FBBF24'}" letter-spacing="-1">${pct}%</text>
    <rect x="${barX}" y="${barY - 16}" width="${barW}" height="22" rx="11" fill="rgba(15,23,42,0.9)" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>
    ${fillW > 0 ? `<rect x="${barX}" y="${barY - 16}" width="${fillW}" height="22" rx="11" fill="url(#progFill)"/>` : ''}

    <text x="34" y="${statusY}" font-family="${FONT_FAMILY}" font-size="17.5" font-weight="500" fill="#CBD5E1">${escapeXml(statusLine)}</text>
    <text x="34" y="${expY}" font-family="${FONT_FAMILY}" font-size="16" font-weight="700" fill="${isDone ? '#86EFAC' : '#FDE68A'}">${isDone ? 'Trạng thái: Đã phát hành chính thức' : `Dự kiến ra mắt: ${escapeXml(expectedClean.slice(0, 28))}`}</text>

    ${buildNativeCoverFrame(coverUri, accentHex, 'artClipProg')}

    <!-- Thanh 3 chặng tiến độ ở chân thẻ -->
    <rect x="7" y="${footerY}" width="${CARD_W - 7}" height="${CARD_H - footerY}" fill="rgba(8,11,18,0.92)"/>
    <line x1="7" y1="${footerY}" x2="${CARD_W}" y2="${footerY}" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>
    ${drawStageBadge(34, 'Trích xuất', s1)}
    <line x1="214" y1="${footerY + 30}" x2="214" y2="${footerY + 54}" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
    ${drawStageBadge(244, 'Biên dịch', s2)}
    <line x1="416" y1="${footerY + 30}" x2="416" y2="${footerY + 54}" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
    ${drawStageBadge(446, 'Kiểm tra trong game', s3)}
  </g>
  <rect x="0.75" y="0.75" width="${CARD_W - 1.5}" height="${CARD_H - 1.5}" rx="17.5" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
</svg>`;

  return renderSvgToPng(svg);
}

// =========================================================================
// 4. THẺ THÔNG BÁO BẢO TRÌ (ĐỎ #DC2626 + LOGO TẠP VIỆT HÓA)
// =========================================================================
export interface MaintenanceCardInput {
  title?: string;
  subtitle?: string;
  description?: string;
  startTime?: string;
  endTime?: string;
}

export async function renderMaintenanceCard(input: MaintenanceCardInput): Promise<Buffer> {
  const mainTitle = stripEmojiAndMarkdown(input.title || 'Tạp Việt Hóa Launcher');
  const subtitle = stripEmojiAndMarkdown(input.subtitle || 'Đang bảo trì hệ thống');
  const desc = stripEmojiAndMarkdown(
    input.description ||
      'Nhằm mang đến trải nghiệm tốt hơn, chúng tôi sẽ bảo trì hệ thống Tạp Việt Hóa Launcher.',
  );
  const descLines = wrapText(desc, 48, 2);
  const startTime = stripEmojiAndMarkdown(input.startTime || '22:00');
  const endTime = stripEmojiAndMarkdown(input.endTime || '23:00');

  const wrenchIcon = `<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`;
  const clockIcon = `<circle cx="10" cy="10" r="8" fill="none" stroke="#FBBF24" stroke-width="1.9"/><path d="M10 5.5v4.8l3.2 2" fill="none" stroke="#FBBF24" stroke-width="1.9" stroke-linecap="round"/>`;
  const calIcon = `<rect x="2.5" y="4" width="15" height="14" rx="2.5" fill="none" stroke="#F87171" stroke-width="1.9"/><path d="M2.5 8.5h15M6.5 2v3.5M13.5 2v3.5" stroke="#F87171" stroke-width="1.9" stroke-linecap="round"/>`;

  const descSvg = descLines
    .map(
      (line, idx) =>
        `<text x="34" y="${238 + idx * 29}" font-family="${FONT_FAMILY}" font-size="19.5" font-weight="500" fill="#E2E8F0">${escapeXml(line)}</text>`,
    )
    .join('\n');

  const timeY = 324;

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
  <defs>
    <clipPath id="maintClip"><rect x="0" y="0" width="${CARD_W}" height="${CARD_H}" rx="18"/></clipPath>
    <linearGradient id="maintBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b0d14"/>
      <stop offset="52%" stop-color="#171019"/>
      <stop offset="100%" stop-color="#3a1114"/>
    </linearGradient>
    <radialGradient id="gearGlow" cx="79%" cy="56%" r="34%">
      <stop offset="0%" stop-color="#F97316" stop-opacity="0.52"/>
      <stop offset="50%" stop-color="#DC2626" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#DC2626" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gearGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FDE047"/>
      <stop offset="55%" stop-color="#F59E0B"/>
      <stop offset="100%" stop-color="#EA580C"/>
    </linearGradient>
  </defs>

  <g clip-path="url(#maintClip)">
    <rect width="${CARD_W}" height="${CARD_H}" fill="url(#maintBg)"/>
    <rect width="${CARD_W}" height="${CARD_H}" fill="url(#gearGlow)"/>
    <rect x="0" y="0" width="7" height="${CARD_H}" fill="#DC2626"/>

    <!-- Biểu tượng Bánh răng + Tay cầm phát sáng bên phải -->
    <g transform="translate(795, 245) scale(0.92)">
      <circle cx="0" cy="0" r="106" fill="none" stroke="rgba(249, 115, 22, 0.22)" stroke-width="2" stroke-dasharray="10 8"/>
      <g fill="url(#gearGrad)">
        <rect x="-18" y="-114" width="36" height="32" rx="7"/>
        <rect x="-18" y="82" width="36" height="32" rx="7"/>
        <rect x="-114" y="-18" width="32" height="36" rx="7"/>
        <rect x="82" y="-18" width="32" height="36" rx="7"/>
        <g transform="rotate(45)">
          <rect x="-18" y="-114" width="36" height="32" rx="7"/>
          <rect x="-18" y="82" width="36" height="32" rx="7"/>
          <rect x="-114" y="-18" width="32" height="36" rx="7"/>
          <rect x="82" y="-18" width="32" height="36" rx="7"/>
        </g>
        <circle cx="0" cy="0" r="88"/>
      </g>
      <circle cx="0" cy="0" r="58" fill="#181219"/>
      <path d="M-32 -10 C-32 -20 -20 -24 -10 -20 L10 -20 C20 -24 32 -20 32 -10 L38 14 C40 24 30 30 22 24 L12 14 L-12 14 L-22 24 C-30 30 -40 24 -38 14 Z" fill="url(#gearGrad)"/>
      <path d="M-21 -3 h12 M-15 -9 v12" stroke="#181219" stroke-width="4" stroke-linecap="round"/>
      <circle cx="15" cy="-6" r="3.2" fill="#181219"/>
      <circle cx="22" cy="1" r="3.2" fill="#181219"/>
    </g>

    ${buildSlantedRibbon('THÔNG BÁO BẢO TRÌ', 364, '#DC2626', '#B91C1C', '#FFFFFF', wrenchIcon)}
    ${buildBrandBadgeTopRight()}

    <text x="34" y="138" font-family="${FONT_FAMILY}" font-size="42" font-weight="800" fill="#FFFFFF" letter-spacing="-0.5">${escapeXml(mainTitle.slice(0, 26))}</text>
    <text x="34" y="186" font-family="${FONT_FAMILY}" font-size="28" font-weight="800" fill="#EF4444">${escapeXml(subtitle.slice(0, 34))}</text>

    ${descSvg}

    <rect x="34" y="${timeY}" width="576" height="56" rx="12" fill="rgba(12, 16, 26, 0.86)" stroke="rgba(255,255,255,0.12)" stroke-width="1.2"/>
    <g transform="translate(52, ${timeY + 18})">${clockIcon}</g>
    <text x="82" y="${timeY + 34}" font-family="${FONT_FAMILY}" font-size="18" font-weight="700" fill="#F8FAFC">Bắt đầu: ${escapeXml(startTime.slice(0, 14))}</text>
    <line x1="276" y1="${timeY + 14}" x2="276" y2="${timeY + 42}" stroke="rgba(255,255,255,0.20)" stroke-width="1.5"/>
    <g transform="translate(294, ${timeY + 18})">${calIcon}</g>
    <text x="324" y="${timeY + 34}" font-family="${FONT_FAMILY}" font-size="18" font-weight="700" fill="#F8FAFC">Dự kiến hoàn tất: ${escapeXml(endTime.slice(0, 14))}</text>
  </g>
  <rect x="0.75" y="0.75" width="${CARD_W - 1.5}" height="${CARD_H - 1.5}" rx="17.5" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
</svg>`;

  return renderSvgToPng(svg);
}
