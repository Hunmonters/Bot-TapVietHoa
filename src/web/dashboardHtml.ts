export interface DashboardBrandMeta {
  botName: string;
  botTag: string;
  botAvatarUrl: string | null;
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderDashboardHtml(meta?: DashboardBrandMeta): string {
  const botName = escapeAttr(meta?.botName || 'Tạp Việt Hóa');
  const botAvatar = meta?.botAvatarUrl ? escapeAttr(meta.botAvatarUrl) : '';

  const brandBadgeLg = botAvatar
    ? `<img src="${botAvatar}" alt="${botName}" class="brand-logo-lg" />`
    : `<div class="brand-logo-lg brand-fallback">TVH</div>`;

  const brandBadgeSm = botAvatar
    ? `<img src="${botAvatar}" alt="${botName}" class="brand-logo-sm" />`
    : `<div class="brand-logo-sm brand-fallback">TVH</div>`;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${botName} — Quản Trị Hệ Thống Bot</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      /* Hệ màu chuẩn Tạp Việt Hóa Launcher Studio */
      --bg-base: #13151c;
      --bg-sidebar: #111218;
      --bg-surface: #171a23;
      --bg-card: #1c1f2b;
      --bg-card-hover: #222635;
      --bg-input: #141720;
      --border: #2a2f40;
      --border-strong: #3a4158;
      --brand: #EA4828;
      --brand-hover: #f25738;
      --brand-soft: rgba(234, 72, 40, 0.14);
      --brand-border: rgba(234, 72, 40, 0.42);
      --amber: #FF9F1C;
      --fg: #F5F0E6;
      --fg-secondary: #c4c9d8;
      --muted: #8c95ab;
      --discord: #5865F2;
      --discord-hover: #4752C4;
      --ok: #10b981;
      --danger: #ef4444;
    }

    * { box-sizing: border-box; }
    ::selection { background: var(--brand); color: var(--fg); }

    body {
      margin: 0;
      padding: 0;
      min-height: 100vh;
      background-color: var(--bg-base);
      background-image: radial-gradient(circle at 50% -10%, rgba(234, 72, 40, 0.1), transparent 55%);
      color: var(--fg);
      font-family: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 15.5px;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }

    .tabular { font-variant-numeric: tabular-nums; }
    .mono { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace; }
    .hidden { display: none !important; }

    /* Custom Scrollbar đồng bộ Launcher */
    ::-webkit-scrollbar { width: 7px; height: 7px; }
    ::-webkit-scrollbar-track { background: #111218; }
    ::-webkit-scrollbar-thumb { background: #2e3446; border-radius: 999px; }
    ::-webkit-scrollbar-thumb:hover { background: var(--brand); }

    /* Brand Logos */
    .brand-logo-lg {
      width: 64px;
      height: 64px;
      border-radius: 16px;
      object-fit: cover;
      border: 1px solid var(--border-strong);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    }
    .brand-logo-sm {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      object-fit: cover;
      border: 1px solid var(--border);
      flex-shrink: 0;
    }
    .brand-fallback {
      background: var(--brand-soft);
      color: var(--brand);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 16px;
    }

    /* ========================================== */
    /* 1. MÀN HÌNH ĐĂNG NHẬP                      */
    /* ========================================== */
    .login-shell {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .login-card {
      width: 100%;
      max-width: 460px;
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 40px 36px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    .login-title {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.02em;
      margin: 20px 0 10px;
      color: var(--fg);
    }
    .login-desc {
      font-size: 15px;
      color: var(--fg-secondary);
      margin: 0 0 28px;
      line-height: 1.6;
    }
    .btn-discord-lg {
      width: 100%;
      height: 50px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      background: var(--discord);
      color: #ffffff;
      border: 0;
      border-radius: 10px;
      font-size: 16px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      text-decoration: none;
      transition: background 160ms ease, transform 100ms ease;
    }
    .btn-discord-lg:hover { background: var(--discord-hover); }
    .btn-discord-lg:active { transform: translateY(1px); }

    .error-banner {
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid rgba(239, 68, 68, 0.45);
      background: rgba(239, 68, 68, 0.1);
      color: #fca5a5;
      font-size: 14px;
      margin-bottom: 20px;
    }

    /* ========================================== */
    /* 2. THANH TOPBAR CHUNG                      */
    /* ========================================== */
    .topbar {
      height: 68px;
      background: var(--bg-sidebar);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 28px;
      position: sticky;
      top: 0;
      z-index: 40;
    }
    .topbar-left {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }
    .brand-home-btn {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      background: none;
      border: 0;
      padding: 0;
      color: var(--fg);
      cursor: pointer;
      text-align: left;
    }
    .brand-home-btn:hover { opacity: 0.9; }
    .brand-name {
      font-size: 18px;
      font-weight: 800;
      letter-spacing: -0.01em;
      white-space: nowrap;
    }
    .crumb-sep {
      color: var(--muted);
      font-size: 18px;
      margin: 0 4px;
      user-select: none;
    }
    .topbar-right {
      display: flex;
      align-items: center;
      gap: 18px;
      flex-shrink: 0;
    }
    .online-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.3);
      color: #34d399;
      font-size: 13.5px;
      font-weight: 600;
    }
    .online-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--ok);
      box-shadow: 0 0 8px var(--ok);
    }
    .user-chip {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 15px;
      font-weight: 600;
    }
    .user-avatar {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      object-fit: cover;
      border: 1px solid var(--border-strong);
      background: var(--bg-card);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      font-weight: 700;
    }
    .logout-link {
      color: var(--muted);
      font-size: 14px;
      font-weight: 500;
      text-decoration: none;
      padding: 6px 10px;
      border-radius: 8px;
      transition: color 150ms ease, background 150ms ease;
    }
    .logout-link:hover {
      color: var(--fg);
      background: var(--bg-card);
    }

    /* ========================================== */
    /* 3. TRANG CHỌN MÁY CHỦ (LƯỚI THẺ RỘNG RÃI) */
    /* ========================================== */
    .servers-container {
      max-width: 1080px;
      margin: 0 auto;
      padding: 44px 28px 72px;
    }
    .servers-header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 28px;
    }
    .page-h1 {
      font-size: 28px;
      font-weight: 800;
      letter-spacing: -0.02em;
      margin: 0 0 6px;
    }
    .page-sub {
      font-size: 15.5px;
      color: var(--muted);
      margin: 0;
    }
    .servers-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 18px;
    }
    @media (min-width: 780px) {
      .servers-grid { grid-template-columns: 1fr 1fr; }
    }
    .server-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 22px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 18px;
      transition: border-color 160ms ease, background 160ms ease, transform 160ms ease;
    }
    .server-card:hover {
      border-color: var(--border-strong);
      background: var(--bg-card-hover);
      transform: translateY(-2px);
    }
    .server-card.active-pub {
      border-color: var(--brand-border);
    }
    .server-icon {
      width: 56px;
      height: 56px;
      border-radius: 14px;
      object-fit: cover;
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      font-weight: 800;
      flex-shrink: 0;
    }
    .server-name {
      font-size: 17.5px;
      font-weight: 700;
      color: var(--fg);
      margin: 0 0 4px;
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .server-meta {
      font-size: 14px;
      color: var(--muted);
    }
    .pub-badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 10px;
      border-radius: 999px;
      background: var(--brand-soft);
      border: 1px solid var(--brand-border);
      color: #ff7a5c;
      font-size: 12.5px;
      font-weight: 600;
    }

    /* ========================================== */
    /* 4. BỐ CỤC APP SHELL (SIDEBAR TRÁI + MAIN)  */
    /* ========================================== */
    .app-shell {
      display: grid;
      grid-template-columns: 1fr;
      min-height: calc(100vh - 68px);
    }
    @media (min-width: 960px) {
      .app-shell { grid-template-columns: 272px 1fr; }
    }
    .sidebar {
      background: var(--bg-sidebar);
      border-right: 1px solid var(--border);
      padding: 22px 16px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 24px;
    }
    .nav-group {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .nav-item {
      position: relative;
      width: 100%;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 13px 16px;
      border-radius: 12px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--muted);
      font-size: 15.5px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      text-align: left;
      transition: all 150ms ease;
    }
    .nav-item:hover {
      color: var(--fg);
      background: #181b26;
    }
    .nav-item.active {
      background: var(--brand-soft);
      border-color: var(--brand-border);
      color: var(--fg);
    }
    .nav-item.active::before {
      content: "";
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 4px;
      height: 24px;
      border-radius: 999px;
      background: var(--brand);
      box-shadow: 0 0 10px var(--brand);
    }
    .nav-item.active svg { color: var(--brand); }

    .back-servers-btn {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 16px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--bg-surface);
      color: var(--fg-secondary);
      font-size: 14.5px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: border-color 150ms ease, color 150ms ease;
    }
    .back-servers-btn:hover {
      border-color: var(--fg);
      color: var(--fg);
    }

    /* Main Content Workspace */
    .workspace {
      padding: 32px 36px 72px;
      max-width: 1260px;
    }
    @media (max-width: 640px) {
      .workspace { padding: 22px 18px 56px; }
    }

    .workspace-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 28px;
      align-items: start;
    }
    @media (min-width: 1120px) {
      .workspace-grid { grid-template-columns: 7fr 5fr; }
    }

    .panel-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 26px 28px;
      margin-bottom: 22px;
    }
    .panel-title {
      font-size: 18.5px;
      font-weight: 700;
      margin: 0 0 6px;
      color: var(--fg);
      letter-spacing: -0.01em;
    }
    .panel-desc {
      font-size: 14.5px;
      color: var(--muted);
      margin: 0;
      line-height: 1.55;
    }
    .split-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
    }

    /* Form Elements — Lớn, rõ chữ, dễ bấm */
    .form-grid-2 {
      display: grid;
      grid-template-columns: 1fr;
      gap: 18px;
      margin-top: 20px;
    }
    @media (min-width: 600px) {
      .form-grid-2 { grid-template-columns: 1fr 1fr; }
    }
    .label {
      display: block;
      font-size: 14.5px;
      font-weight: 600;
      color: var(--fg-secondary);
      margin-bottom: 8px;
    }
    select, input[type="text"], input[type="url"], input[type="number"], textarea {
      width: 100%;
      background: var(--bg-input);
      color: var(--fg);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 11px 14px;
      font-size: 15px;
      font-family: inherit;
      outline: none;
      transition: border-color 150ms ease, box-shadow 150ms ease;
    }
    select, input[type="text"], input[type="url"], input[type="number"] {
      height: 46px;
    }
    select:focus, input:focus, textarea:focus {
      border-color: var(--brand);
      box-shadow: 0 0 0 3px rgba(234, 72, 40, 0.15);
    }
    .select-wrap { position: relative; display: flex; align-items: center; width: 100%; }
    .select-wrap.auto { width: auto; }
    .select-wrap select { appearance: none; -webkit-appearance: none; padding-right: 38px; cursor: pointer; font-weight: 500; }
    .select-wrap svg { position: absolute; right: 13px; pointer-events: none; color: var(--muted); }
    .guild-top-select {
      height: 42px !important;
      padding: 0 38px 0 14px !important;
      font-size: 15.5px !important;
      font-weight: 700 !important;
      background: var(--bg-card) !important;
    }

    /* Buttons */
    .btn-brand {
      height: 44px;
      padding: 0 22px;
      border-radius: 10px;
      border: 0;
      background: var(--brand);
      color: #ffffff;
      font-size: 15px;
      font-weight: 700;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      text-decoration: none;
      transition: background 150ms ease, transform 100ms ease;
    }
    .btn-brand:hover { background: var(--brand-hover); }
    .btn-brand:active { transform: translateY(1px); }
    .btn-brand:disabled { opacity: 0.5; cursor: not-allowed; }

    .btn-secondary {
      height: 42px;
      padding: 0 18px;
      border-radius: 10px;
      border: 1px solid var(--border-strong);
      background: var(--bg-surface);
      color: var(--fg);
      font-size: 14.5px;
      font-weight: 600;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      text-decoration: none;
      transition: border-color 150ms ease, background 150ms ease;
    }
    .btn-secondary:hover {
      border-color: var(--fg);
      background: var(--bg-card-hover);
    }

    /* Switch lớn rõ trạng thái */
    .switch { position: relative; display: inline-block; width: 48px; height: 26px; flex-shrink: 0; }
    .switch input { opacity: 0; width: 0; height: 0; }
    .slider {
      position: absolute; cursor: pointer; inset: 0;
      background: #2c3244;
      border-radius: 999px;
      transition: background 160ms ease;
    }
    .slider:before {
      content: ""; position: absolute; width: 20px; height: 20px; left: 3px; bottom: 3px;
      background: #ffffff; border-radius: 50%;
      transition: transform 160ms ease;
    }
    .switch input:checked + .slider { background: var(--brand); }
    .switch input:checked + .slider:before { transform: translateX(22px); }

    /* Color Input */
    input[type="color"] {
      -webkit-appearance: none; appearance: none;
      width: 44px; height: 44px; padding: 0; border: 0; background: none; cursor: pointer; flex-shrink: 0;
    }
    input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
    input[type="color"]::-webkit-color-swatch { border: 1px solid var(--border-strong); border-radius: 10px; }

    /* Segmented Tabs */
    .segmented {
      display: inline-flex;
      background: var(--bg-input);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 4px;
      gap: 4px;
    }
    .seg-btn {
      background: transparent;
      border: 0;
      border-radius: 7px;
      padding: 7px 14px;
      font-size: 14px;
      font-weight: 600;
      font-family: inherit;
      color: var(--muted);
      cursor: pointer;
    }
    .seg-btn.active { background: var(--brand); color: #ffffff; }

    /* Role Chips */
    .chips { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
    .chip {
      display: inline-flex; align-items: center; gap: 9px;
      padding: 9px 14px; border-radius: 10px;
      border: 1px solid var(--border); background: var(--bg-input);
      font-size: 14.5px; font-weight: 500; cursor: pointer; user-select: none;
    }
    .chip:hover { border-color: var(--border-strong); }
    .chip input { width: 17px; height: 17px; accent-color: var(--brand); margin: 0; }

    /* ========================================== */
    /* 5. BẢN XEM TRƯỚC DISCORD CỠ LỚN CHUẨN      */
    /* ========================================== */
    .dc-preview-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 22px;
      position: sticky;
      top: 92px;
    }
    .dc-surface {
      border-radius: 12px;
      background: #313338;
      color: #dbdee1;
      padding: 18px;
      font-size: 14.5px;
      border: 1px solid rgba(255, 255, 255, 0.06);
    }
    .dc-msg-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
    .dc-bot-av {
      width: 34px; height: 34px; border-radius: 50%;
      background: #1e1f22; object-fit: cover;
      display: flex; align-items: center; justify-content: center;
      color: #fff; font-size: 12px; font-weight: 700;
    }
    .dc-app-badge {
      background: #5865f2; color: #fff; font-size: 11px; font-weight: 700;
      padding: 1px 5px; border-radius: 4px;
    }
    .dc-ping {
      display: inline-block; background: rgba(88, 101, 242, 0.32); color: #c9cdfb;
      padding: 1px 6px; border-radius: 4px; margin-bottom: 8px; font-size: 14px; font-weight: 500;
    }
    .dc-embed {
      background: #2b2d31;
      border-radius: 6px;
      padding: 16px;
      box-shadow: inset 4px 0 0 0 #2ecc71;
    }
    .dc-h1 {
      color: #ffffff;
      font-weight: 800;
      font-size: 19px;
      line-height: 1.35;
      margin: 0 0 10px;
    }
    .dc-body {
      color: #dbdee1;
      font-size: 14.5px;
      line-height: 1.55;
      white-space: pre-line;
    }
    .dc-meta-line {
      margin-top: 12px;
      font-size: 14px;
      color: #e3e5e8;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .dc-code {
      background: #1e1f22;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 13px;
    }
    .dc-cover {
      margin-top: 14px;
      width: 100%;
      aspect-ratio: 460 / 215;
      border-radius: 6px;
      overflow: hidden;
      background: #1e1f22;
    }
    .dc-cover img { width: 100%; height: 100%; object-fit: cover; }
    .dc-footer { margin-top: 10px; color: #949ba4; font-size: 12.5px; }
    .dc-btns { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    .dc-btn {
      background: #4e5058; color: #f2f3f5;
      padding: 8px 14px; border-radius: 5px;
      font-size: 13.5px; font-weight: 600;
      display: inline-flex; align-items: center; gap: 8px;
    }

    /* Data Table */
    .table-card {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: 16px;
      overflow: hidden;
    }
    table { width: 100%; border-collapse: collapse; text-align: left; font-size: 15px; }
    th {
      padding: 15px 20px;
      background: var(--bg-surface);
      border-bottom: 1px solid var(--border);
      color: var(--muted);
      font-weight: 600;
      font-size: 14px;
      white-space: nowrap;
    }
    td { padding: 16px 20px; border-bottom: 1px solid var(--border); }
    tr:last-child td { border-bottom: 0; }

    /* Toast */
    .toast {
      position: fixed; bottom: 26px; right: 26px; z-index: 100;
      background: var(--brand); color: #ffffff;
      padding: 13px 20px; border-radius: 12px;
      font-size: 15px; font-weight: 600;
      display: flex; align-items: center; gap: 10px;
      box-shadow: 0 12px 32px rgba(234, 72, 40, 0.38);
    }
  </style>
</head>
<body>

  <div id="toast" class="toast hidden">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span id="toast-msg">Đã lưu thay đổi.</span>
  </div>

  <!-- TẢI DỮ LIỆU -->
  <div id="view-loading" class="login-shell" style="color:var(--muted); font-size:16px; font-weight:500;">
    Đang tải bảng điều khiển Tạp Việt Hóa...
  </div>

  <!-- ========================================================= -->
  <!-- MÀN HÌNH 1: ĐĂNG NHẬP VỚI DISCORD                         -->
  <!-- ========================================================= -->
  <div id="view-login" class="login-shell hidden">
    <div class="login-card">
      ${brandBadgeLg}
      <h1 class="login-title">Quản trị Bot ${botName}</h1>
      <p class="login-desc">
        Đăng nhập bằng tài khoản Discord để chọn kênh đăng bản dịch mới, cập nhật theo Steam và cấu hình chống spam 24/7 cho máy chủ của bạn.
      </p>

      <div id="login-error" class="error-banner hidden"></div>

      <a href="/auth/discord" class="btn-discord-lg">
        <svg width="20" height="20" viewBox="0 0 127.14 96.36" fill="currentColor">
          <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,91.08,65.69,84.69,65.69Z"/>
        </svg>
        <span>Tiếp tục với Discord</span>
      </a>

      <div style="margin-top:18px; text-align:center;">
        <button type="button" onclick="document.getElementById('key-login-box').classList.toggle('hidden')" style="background:none; border:0; color:var(--muted); font-size:13.5px; cursor:pointer; text-decoration:underline;">
          Hoặc đăng nhập trực tiếp bằng khóa quản trị (PUBLISHER_API_KEY)
        </button>
      </div>

      <div id="key-login-box" class="hidden" style="margin-top:14px; display:flex; gap:8px;">
        <input id="txt-admin-key" type="password" class="mono" placeholder="Dán PUBLISHER_API_KEY..." style="flex:1;" onkeydown="if(event.key==='Enter') loginWithApiKey()" />
        <button type="button" class="btn-brand" onclick="loginWithApiKey()" style="padding:0 16px; height:46px;">Vào</button>
      </div>

      <div style="margin-top:20px; padding-top:18px; border-top:1px solid var(--border); font-size:13.5px; color:var(--muted);">
        Phiên đăng nhập được mã hóa và tự động duy trì trong 30 ngày (kể cả khi máy chủ Render khởi động lại).
      </div>
    </div>
  </div>

  <!-- ========================================================= -->
  <!-- KHUNG ĐÃ ĐĂNG NHẬP                                        -->
  <!-- ========================================================= -->
  <div id="view-authed" class="hidden">
    <header class="topbar">
      <div class="topbar-left">
        <button class="brand-home-btn" onclick="showServersPicker()">
          ${brandBadgeSm}
          <span class="brand-name">${botName}</span>
        </button>

        <div id="crumb-guild" class="topbar-left hidden">
          <span class="crumb-sep">/</span>
          <div class="select-wrap auto">
            <select id="guild-switcher" class="guild-top-select" onchange="selectGuild(this.value)"></select>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
        </div>
      </div>

      <div class="topbar-right">
        <span class="online-pill tabular">
          <span class="online-dot"></span>
          <span id="bot-tag-label">Trực tuyến</span>
        </span>
        <div class="user-chip">
          <span id="user-avatar-wrap"></span>
          <span id="user-name-label"></span>
        </div>
        <a href="/auth/logout" class="logout-link">Đăng xuất</a>
      </div>
    </header>

    <!-- MÀN HÌNH 2: DANH SÁCH MÁY CHỦ (LƯỚI 2 CỘT RÕ RÀNG) -->
    <div id="subview-servers" class="servers-container">
      <div class="servers-header">
        <div>
          <h1 class="page-h1">Chọn máy chủ quản lý</h1>
          <p class="page-sub">Chỉ hiển thị những máy chủ mà tài khoản Discord của bạn có quyền Quản trị viên hoặc Quản lý máy chủ.</p>
        </div>
        <button class="btn-secondary" onclick="loadMe(true)">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
          <span>Làm mới danh sách</span>
        </button>
      </div>

      <div id="servers-list" class="servers-grid"></div>
    </div>

    <!-- MÀN HÌNH 3: QUẢN LÝ CHI TIẾT MÁY CHỦ (SIDEBAR ĐỒNG BỘ LAUNCHER) -->
    <div id="subview-guild" class="app-shell hidden">
      <aside class="sidebar">
        <div class="nav-group">
          <button id="tbtn-routing" class="nav-item active" onclick="switchTab('routing')">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>
            <span>Kênh & Giao diện thẻ</span>
          </button>

          <button id="tbtn-antispam" class="nav-item" onclick="switchTab('antispam')">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
            <span>Chống spam đa kênh</span>
          </button>

          <button id="tbtn-donate" class="nav-item" onclick="switchTab('donate')">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
            <span>Duyệt Donate & Role</span>
          </button>

          <button id="tbtn-publish" class="nav-item" onclick="switchTab('publish')">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4 20-7z"/></svg>
            <span>Đăng bài thủ công</span>
          </button>

          <button id="tbtn-logs" class="nav-item" onclick="switchTab('logs')">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/></svg>
            <span>Nhật ký chặn spam</span>
          </button>
        </div>

        <button class="back-servers-btn" onclick="showServersPicker()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg>
          <span>Đổi máy chủ khác</span>
        </button>
      </aside>

      <main class="workspace">

        <!-- TAB 1: KÊNH THÔNG BÁO & GIAO DIỆN THẺ -->
        <section id="panel-routing" class="workspace-grid">
          <div>
            <div class="panel-card split-row">
              <div>
                <h2 class="panel-title">Nhận bài tự động từ Team102_Publisher.exe</h2>
                <p class="panel-desc">Khi bật công tắc này, mỗi lần bạn bấm Xuất bản trên phần mềm máy tính, bài thông báo sẽ tự động gửi vào máy chủ này.</p>
              </div>
              <label class="switch">
                <input id="f-default-pub" type="checkbox" />
                <span class="slider"></span>
              </label>
            </div>

            <div class="panel-card">
              <h2 class="panel-title">Chọn kênh đăng thông báo</h2>
              <p class="panel-desc">Chọn trực tiếp kênh từ danh sách kênh văn bản của máy chủ Discord.</p>

              <div class="form-grid-2">
                <div>
                  <label class="label" for="f-new-ch">Kênh Việt hóa mới (/new)</label>
                  <div class="select-wrap">
                    <select id="f-new-ch"></select>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
                  </div>
                </div>

                <div>
                  <label class="label" for="f-upd-ch">Kênh Cập nhật theo Steam (/update)</label>
                  <div class="select-wrap">
                    <select id="f-upd-ch"></select>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
                  </div>
                </div>

                <div style="grid-column: 1 / -1;">
                  <label class="label" for="f-prog-ch">Kênh Tiến độ Việt hóa đang thực hiện (/tien-do)</label>
                  <div class="select-wrap">
                    <select id="f-prog-ch"></select>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
                  </div>
                </div>
              </div>

              <div class="split-row" style="margin-top:24px; padding-top:20px; border-top:1px solid var(--border);">
                <div>
                  <div style="font-size:16px; font-weight:700;">Tự động đính kèm @everyone</div>
                  <p class="panel-desc">Thông báo đẩy cho toàn bộ thành viên khi có game Việt hóa mới hoặc bản cập nhật.</p>
                </div>
                <label class="switch">
                  <input id="f-ping" type="checkbox" onchange="updatePreview()" />
                  <span class="slider"></span>
                </label>
              </div>
            </div>

            <div class="panel-card">
              <h2 class="panel-title">Đường dẫn nút bấm & Màu sắc dải thẻ</h2>
              <div class="form-grid-2">
                <div>
                  <label class="label" for="f-launcher-url">Đường dẫn nút Tải Launcher</label>
                  <input id="f-launcher-url" type="url" class="mono" />
                </div>
                <div>
                  <label class="label" for="f-library-url">Đường dẫn nút Trang Web</label>
                  <input id="f-library-url" type="url" class="mono" />
                </div>
              </div>

              <div class="form-grid-2">
                <div>
                  <label class="label">Màu dải Việt hóa mới (/new)</label>
                  <div style="display:flex; align-items:center; gap:10px;">
                    <input id="f-clr-new" type="color" oninput="updatePreview()" />
                    <input id="f-clr-new-hex" type="text" readonly class="mono tabular" style="width:130px;" />
                  </div>
                </div>
                <div>
                  <label class="label">Màu dải Cập nhật (/update)</label>
                  <div style="display:flex; align-items:center; gap:10px;">
                    <input id="f-clr-upd" type="color" oninput="updatePreview()" />
                    <input id="f-clr-upd-hex" type="text" readonly class="mono tabular" style="width:130px;" />
                  </div>
                </div>
                <div>
                  <label class="label">Màu dải Tiến độ (/tien-do)</label>
                  <div style="display:flex; align-items:center; gap:10px;">
                    <input id="f-clr-prog" type="color" oninput="updatePreview()" />
                    <input id="f-clr-prog-hex" type="text" readonly class="mono tabular" style="width:130px;" />
                  </div>
                </div>
              </div>

              <div style="margin-top:26px; padding-top:20px; border-top:1px solid var(--border); display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:16px;">
                <span style="font-size:14px; color:var(--muted);">Áp dụng nóng ngay lập tức (0 giây) & lưu vĩnh viễn lên Cloudflare R2.</span>
                <button class="btn-brand" onclick="saveCurrentGuildSettings()">Lưu cấu hình máy chủ</button>
              </div>
            </div>
          </div>

          <!-- CỘT PHẢI: BẢN XEM TRƯỚC TRÊN DISCORD -->
          <div class="dc-preview-card">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:16px;">
              <span style="font-size:15.5px; font-weight:700;">Xem trước thẻ Discord</span>
              <div class="segmented">
                <button id="pvmode-new" class="seg-btn active" onclick="setPreviewMode('new')">Mẫu /new</button>
                <button id="pvmode-upd" class="seg-btn" onclick="setPreviewMode('update')">Mẫu /update</button>
                <button id="pvmode-prog" class="seg-btn" onclick="setPreviewMode('progress')">Mẫu /tien-do</button>
              </div>
            </div>

            <div class="dc-surface">
              <div class="dc-msg-head">
                ${botAvatar ? `<img class="dc-bot-av" src="${botAvatar}" alt="" />` : `<div class="dc-bot-av">TVH</div>`}
                <span style="color:#f2f3f5; font-weight:700; font-size:15px;">${botName}</span>
                <span class="dc-app-badge">APP</span>
                <span class="tabular" style="color:#949ba4; font-size:12.5px;">Hôm nay lúc 14:30</span>
              </div>

              <div id="pv-ping" class="dc-ping">@everyone</div>

              <div id="pv-embed" class="dc-embed">
                <div id="pv-title" class="dc-h1">[Hoàn Thành] The Escapists 2 VIỆT HÓA</div>
                <div id="pv-desc" class="dc-body">• Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰</div>
                <div class="dc-meta-line">
                  <span>⚙️ <b>Build ID:</b> <code class="dc-code mono tabular">5292929</code></span>
                  <span id="pv-ver-col">🏷️ <b>Phiên bản:</b> <code class="dc-code mono tabular">v1.0</code></span>
                  <span>👥 <b>Thực hiện:</b> <b>Tạp Việt Hóa</b></span>
                </div>
                <div class="dc-cover">
                  <img src="https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/641990/header.jpg" alt="The Escapists 2" />
                </div>
                <div id="pv-footer" class="dc-footer">Tạp Việt Hóa • Việt Hóa Mới</div>
              </div>

              <div id="pv-btns" class="dc-btns">
                <span class="dc-btn">⬇️ Tải app Launcher cài đặt ↗</span>
                <span class="dc-btn">🌐 Trang game tapviethoa.online ↗</span>
                <span class="dc-btn">🎮 Xem trên Steam ↗</span>
              </div>
            </div>
          </div>
        </section>

        <!-- TAB 2: BỘ LỌC CHỐNG SPAM ĐA KÊNH -->
        <section id="panel-antispam" class="hidden" style="max-width:780px;">
          <div class="panel-card split-row">
            <div>
              <h2 class="panel-title">Tự động chặn spam đa kênh (Lọc tài khoản bị hack)</h2>
              <p class="panel-desc">Tự động xóa toàn bộ tin nhắn rải rác, gửi tin nhắn riêng cảnh báo đổi mật khẩu và gửi biên bản về kênh báo cáo (không tự động Kick).</p>
            </div>
            <label class="switch">
              <input id="f-antispam-on" type="checkbox" />
              <span class="slider"></span>
            </label>
          </div>

          <div class="panel-card">
            <h2 class="panel-title">Kênh nhận biên bản xử lý & Ngưỡng kích hoạt</h2>
            <div style="margin-top:18px; max-width:420px;">
              <label class="label" for="f-modlog-ch">Kênh báo cáo dành cho Quản trị viên (Mod Log)</label>
              <div class="select-wrap">
                <select id="f-modlog-ch"></select>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
              </div>
            </div>

            <div class="form-grid-2">
              <div>
                <label class="label" for="f-spam-thresh">Số kênh bị rải tin cùng lúc tối thiểu</label>
                <input id="f-spam-thresh" type="number" min="2" max="15" class="mono tabular" />
              </div>
              <div>
                <label class="label" for="f-spam-win">Trong khoảng thời gian (giây)</label>
                <input id="f-spam-win" type="number" min="3" max="180" class="mono tabular" />
              </div>
            </div>
          </div>

          <div class="panel-card">
            <h2 class="panel-title">Các vai trò (Role) được miễn kiểm tra</h2>
            <p class="panel-desc">Quản trị viên và Điều hành viên luôn được miễn trừ mặc định. Bạn có thể tích chọn thêm các vai trò nội bộ bên dưới.</p>
            <div id="f-exempt-roles" class="chips"></div>

            <div style="margin-top:26px; padding-top:20px; border-top:1px solid var(--border); display:flex; justify-content:flex-end;">
              <button class="btn-brand" onclick="saveCurrentGuildSettings()">Lưu cấu hình chống spam</button>
            </div>
          </div>
        </section>

        <!-- TAB DONATE: KÊNH CHECK-DONATE & ROLE DÂN ỦNG HỘ -->
        <section id="panel-donate" class="hidden" style="max-width:780px;">
          <div class="panel-card">
            <h2 class="panel-title">Cấu hình kênh nhận ảnh Donate & Role Người ủng hộ</h2>
            <p class="panel-desc">
              Khi thành viên gửi ảnh chuyển khoản vào kênh bên dưới, kênh đó sẽ giữ nguyên sạch sẽ (không lộ nút bấm ra ngoài) — thay vào đó Bot gửi riêng thẻ duyệt kèm ảnh vào <b>Tin nhắn riêng (DM) của bạn</b> (hoặc bạn bấm <b>Chuột phải vào tin nhắn → Ứng dụng → Cấp Role Dân ủng hộ</b> ẩn 100%).
            </p>

            <div id="donate-ch-missing" class="error-banner hidden" style="margin-top:18px; margin-bottom:0; border-color:rgba(255,159,28,0.45); background:rgba(255,159,28,0.1); color:#fcd34d;">
              ⚠️ Kênh Check-donate đã lưu trước đó không còn tồn tại trên Discord (có thể đã bị xóa). Vui lòng chọn kênh mới bên dưới rồi bấm Lưu!
            </div>

            <div class="form-grid-2">
              <div>
                <label class="label" for="f-donate-ch">Kênh thành viên gửi ảnh Donate</label>
                <div class="select-wrap">
                  <select id="f-donate-ch"></select>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
                </div>
              </div>

              <div>
                <label class="label" for="f-donate-role">Vai trò (Role) cấp khi bấm Duyệt</label>
                <div class="select-wrap">
                  <select id="f-donate-role"></select>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
                </div>
              </div>
            </div>

            <div style="margin-top:26px; padding-top:20px; border-top:1px solid var(--border); display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:16px;">
              <span style="font-size:14px; color:var(--muted);">Áp dụng ngay lập tức & đồng bộ vĩnh viễn lên Cloudflare R2.</span>
              <button class="btn-brand" onclick="saveCurrentGuildSettings()">Lưu cấu hình Donate</button>
            </div>
          </div>

          <div class="panel-card">
            <h2 class="panel-title" style="margin-bottom:14px;">Mẫu thẻ Tin nhắn riêng (DM) gửi cho người ủng hộ</h2>
            <div class="dc-surface">
              <div class="dc-embed" style="box-shadow: inset 4px 0 0 0 #EA4828;">
                <div style="color:#ffffff; font-weight:700; font-size:16px; margin-bottom:8px;">💖 Cảm ơn bạn đã đồng hành cùng Tạp Việt Hóa!</div>
                <div class="dc-body">Chào <b>Thành viên</b>,

Ban Quản Trị máy chủ đã xác nhận khoản ủng hộ của bạn và vừa gửi tặng bạn danh hiệu <b>Dân ủng hộ</b>!

Sự đóng góp của bạn là nguồn động lực và kinh phí quý giá để đội ngũ duy trì máy chủ tải bản dịch cũng như thực hiện thêm nhiều dự án Việt hóa game mới cho cộng đồng.

Chúc bạn luôn có những giờ phút trải nghiệm game tiếng Việt thật trọn vẹn! 🥰

<i>Chân thành cảm ơn,</i>
<b>Đội ngũ Tạp Việt Hóa</b></div>
              </div>
            </div>
          </div>
        </section>

        <!-- TAB 3: ĐĂNG BÀI THỦ CÔNG TRÊN WEB -->
        <section id="panel-publish" class="hidden" style="max-width:720px;">
          <div class="panel-card">
            <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:16px; margin-bottom:22px;">
              <div>
                <h2 class="panel-title">Đăng thông báo trực tiếp từ Web</h2>
                <p class="panel-desc">Tiện lợi khi muốn đăng nhanh trên trình duyệt hoặc điện thoại.</p>
              </div>
              <div class="segmented">
                <button id="pubbtn-new" class="seg-btn active" onclick="setWebPubType('new')">Việt hóa mới (/new)</button>
                <button id="pubbtn-upd" class="seg-btn" onclick="setWebPubType('update')">Cập nhật (/update)</button>
                <button id="pubbtn-prog" class="seg-btn" onclick="setWebPubType('progress')">Tiến độ (/tien-do)</button>
              </div>
            </div>

            <div>
              <label id="pub-steam-label" class="label" for="pub-steam">Đường dẫn cửa hàng Steam hoặc mã App ID</label>
              <textarea id="pub-steam" rows="3" class="mono" placeholder="https://store.steampowered.com/app/641990/The_Escapists_2/"></textarea>
            </div>

            <div id="pub-prog-extras" class="hidden">
              <div class="form-grid-2">
                <div>
                  <label class="label" for="pub-progress-pct">Tiến độ dịch thuật (0 - 99%)</label>
                  <input id="pub-progress-pct" type="number" min="0" max="99" value="50" class="mono tabular" />
                </div>
                <div>
                  <label class="label" for="pub-expected">Dự kiến ra mắt (Tùy chọn)</label>
                  <input id="pub-expected" type="text" placeholder="VD: Tháng 12/2026" />
                </div>
              </div>
            </div>

            <div id="pub-new-extras">
              <div class="form-grid-2">
                <div>
                  <label class="label" for="pub-buildid">Build ID Steam (Tùy chọn)</label>
                  <input id="pub-buildid" type="text" class="mono tabular" placeholder="VD: 5292929" />
                </div>
                <div>
                  <label class="label" for="pub-version">Phiên bản bản dịch (Tùy chọn)</label>
                  <input id="pub-version" type="text" placeholder="VD: v1.0" />
                </div>
              </div>

              <div style="margin-top:18px;">
                <label class="label" for="pub-notes">Lời nhắn / Ghi chú hướng dẫn cài đặt</label>
                <textarea id="pub-notes" rows="3">Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰</textarea>
              </div>
            </div>

            <div style="margin-top:24px; padding-top:20px; border-top:1px solid var(--border); display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:16px;">
              <span id="pub-result-link" style="font-size:14.5px; color:var(--fg-secondary);"></span>
              <button id="btn-web-publish" class="btn-brand" onclick="submitWebPublish()">Đăng lên kênh Discord ngay</button>
            </div>
          </div>
        </section>

        <!-- TAB 4: NHẬT KÝ CHẶN SPAM -->
        <section id="panel-logs" class="hidden" style="max-width:960px;">
          <div style="margin-bottom:18px;">
            <h2 class="panel-title">Lịch sử chặn tài khoản bị hack gần đây</h2>
            <p class="panel-desc">Danh sách các tài khoản rải tin nhắn đa kênh đã bị Bot tự động dọn sạch tin nhắn rác và gửi cảnh báo bảo mật.</p>
          </div>
          <div class="table-card">
            <table>
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Tài khoản vi phạm</th>
                  <th>Phạm vi rải tin</th>
                  <th>Tin đã xóa</th>
                  <th>Hình thức xử lý</th>
                </tr>
              </thead>
              <tbody id="logs-tbody" class="tabular"></tbody>
            </table>
          </div>
        </section>

      </main>
    </div>
  </div>

  <script>
    let meState = null;
    let activeGuildId = null;
    let activeGuildData = null;
    let previewMode = 'new';
    let webPubType = 'new';

    function showToast(msg) {
      const el = document.getElementById('toast');
      document.getElementById('toast-msg').textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(window._tTimer);
      window._tTimer = setTimeout(() => el.classList.add('hidden'), 2800);
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function initials(name) {
      return String(name || 'S')
        .split(/\\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
    }

    async function loadMe(silent) {
      try {
        const res = await fetch('/api/dashboard/me');
        const data = await res.json();
        document.getElementById('view-loading').classList.add('hidden');

        if (!data.authenticated) {
          document.getElementById('view-authed').classList.add('hidden');
          document.getElementById('view-login').classList.remove('hidden');

          const params = new URLSearchParams(window.location.search);
          const err = params.get('error');
          const reason = params.get('reason') || '';
          const errBox = document.getElementById('login-error');
          if (err === 'missing_client_secret') {
            errBox.textContent = 'Chưa cấu hình biến CLIENT_SECRET trên máy chủ Render.';
            errBox.classList.remove('hidden');
          } else if (reason === 'rate_limited_429') {
            errBox.textContent = 'IP dùng chung của gói Render Free đang bị Discord giới hạn tạm thời (429). Bạn có thể bấm lại sau ít phút hoặc vào ngay bằng khóa PUBLISHER_API_KEY bên dưới!';
            errBox.classList.remove('hidden');
            document.getElementById('key-login-box').classList.remove('hidden');
          } else if (reason === 'invalid_client_secret') {
            errBox.textContent = 'Mã CLIENT_SECRET trên Render không khớp với Discord Developer Portal (hãy kiểm tra lại dấu gạch ngang ở đầu mã).';
            errBox.classList.remove('hidden');
          } else if (err) {
            errBox.textContent = 'Đăng nhập Discord chưa hoàn tất (' + err + (reason ? ': ' + reason : '') + '). Vui lòng bấm thử lại.';
            errBox.classList.remove('hidden');
          }
          return;
        }

        meState = data;
        document.getElementById('view-login').classList.add('hidden');
        document.getElementById('view-authed').classList.remove('hidden');

        document.getElementById('bot-tag-label').textContent = data.botReady
          ? (data.botTag || 'Trực tuyến')
          : 'Đang kết nối Discord...';
        const dot = document.querySelector('.online-dot');
        if (dot) {
          dot.style.background = data.botReady ? '#34d399' : '#fbbf24';
          dot.style.boxShadow = data.botReady
            ? '0 0 8px rgba(52, 211, 153, 0.7)'
            : '0 0 8px rgba(251, 191, 36, 0.7)';
        }
        const dispName = data.user.globalName || data.user.username;
        document.getElementById('user-name-label').textContent = dispName;
        const avWrap = document.getElementById('user-avatar-wrap');
        avWrap.innerHTML = data.user.avatarUrl
          ? '<img class="user-avatar" src="' + escapeHtml(data.user.avatarUrl) + '" alt="" />'
          : '<span class="user-avatar">' + escapeHtml(initials(dispName)) + '</span>';

        renderServersList();
        renderGuildSwitcher();

        const urlParams = new URLSearchParams(window.location.search);
        const autoGuild = urlParams.get('guild');
        if (autoGuild && (data.guilds || []).some((g) => g.id === autoGuild && g.botJoined)) {
          window.history.replaceState({}, '', '/');
          selectGuild(autoGuild);
          return;
        }

        if (!activeGuildId && !silent) {
          showServersPicker();
        }
      } catch {
        document.getElementById('view-loading').textContent = 'Không thể kết nối tới máy chủ Bot.';
      }
    }

    function renderGuildSwitcher() {
      const joined = (meState.guilds || []).filter((g) => g.botJoined);
      const sel = document.getElementById('guild-switcher');
      sel.innerHTML = joined
        .map((g) => '<option value="' + escapeHtml(g.id) + '">' + escapeHtml(g.name) + '</option>')
        .join('');
      if (activeGuildId) sel.value = activeGuildId;
    }

    function renderServersList() {
      const box = document.getElementById('servers-list');
      const guilds = meState.guilds || [];
      if (guilds.length === 0) {
        box.innerHTML = '<div class="panel-card" style="grid-column: 1 / -1; color:var(--muted);">Không tìm thấy máy chủ Discord nào mà bạn có quyền Quản trị viên.</div>';
        return;
      }

      if (!meState.botReady) {
        box.innerHTML =
          '<div class="panel-card" style="grid-column: 1 / -1; border-color: rgba(251, 191, 36, 0.45); background: rgba(251, 191, 36, 0.08); color: #fde68a;">' +
            '<b>⏳ Bot đang kết nối lại tới Discord...</b><br/>' +
            '<span style="color:var(--fg-secondary); font-size:14.5px;">Máy chủ Render vừa khởi động lại (hoặc IP dùng chung đang bị Discord giới hạn 429 tạm thời). Trang sẽ tự động làm mới sau mỗi 5 giây khi Bot sẵn sàng — bạn không cần bấm Thêm Bot lại nhé!</span>' +
          '</div>';
        clearTimeout(window._retryBotTimer);
        window._retryBotTimer = setTimeout(() => {
          if (!activeGuildId) loadMe(true);
        }, 5000);
        return;
      }

      box.innerHTML = guilds
        .map((g) => {
          const iconHtml = g.iconUrl
            ? '<img class="server-icon" src="' + escapeHtml(g.iconUrl) + '" alt="" />'
            : '<div class="server-icon">' + escapeHtml(initials(g.name)) + '</div>';
          const isDef = Boolean(g.receiveFromPublisher);
          const defBadge = isDef ? '<span class="pub-badge">Nhận bài Publisher</span>' : '';
          const roleText = g.owner ? 'Chủ sở hữu' : 'Quản trị viên';
          const statusText = g.botJoined ? 'Bot đã tham gia' : 'Chưa có Bot';

          const actionHtml = g.botJoined
            ? '<button class="btn-brand" onclick="selectGuild(\\'' + escapeHtml(g.id) + '\\')">Quản lý</button>'
            : '<a class="btn-secondary" href="' + escapeHtml(g.inviteUrl) + '"><span>Thêm Bot</span><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17L17 7M7 7h10v10" stroke-linecap="round" stroke-linejoin="round"/></svg></a>';

          return (
            '<div class="server-card' + (isDef ? ' active-pub' : '') + '">' +
              '<div style="display:flex; align-items:center; gap:16px; min-width:0;">' +
                iconHtml +
                '<div style="min-width:0;">' +
                  '<div class="server-name">' +
                    '<span>' + escapeHtml(g.name) + '</span>' + defBadge +
                  '</div>' +
                  '<div class="server-meta">' + roleText + ' • ' + statusText + '</div>' +
                '</div>' +
              '</div>' +
              actionHtml +
            '</div>'
          );
        })
        .join('');
    }

    function showServersPicker() {
      activeGuildId = null;
      document.getElementById('subview-guild').classList.add('hidden');
      document.getElementById('crumb-guild').classList.add('hidden');
      document.getElementById('subview-servers').classList.remove('hidden');
      loadMe(true);
    }

    async function selectGuild(guildId) {
      activeGuildId = guildId;
      document.getElementById('guild-switcher').value = guildId;
      document.getElementById('subview-servers').classList.add('hidden');
      document.getElementById('subview-guild').classList.remove('hidden');
      document.getElementById('crumb-guild').classList.remove('hidden');

      const res = await fetch('/api/dashboard/guilds/' + encodeURIComponent(guildId));
      if (!res.ok) {
        showToast('Không thể tải dữ liệu máy chủ này.');
        showServersPicker();
        return;
      }
      activeGuildData = await res.json();
      populateGuildForms();
    }

    function buildChannelOptions(channels, selectedId, emptyLabel) {
      const head = '<option value="">' + escapeHtml(emptyLabel || '— Chưa chọn kênh —') + '</option>';
      const opts = channels
        .map((c) => {
          const sel = c.id === selectedId ? ' selected' : '';
          return '<option value="' + escapeHtml(c.id) + '"' + sel + '># ' + escapeHtml(c.name) + '</option>';
        })
        .join('');
      return head + opts;
    }

    function buildRoleOptions(roles, selectedId) {
      const head = '<option value="">— Tự động tìm / tạo Role "💖 Dân ủng hộ" —</option>';
      const opts = (roles || [])
        .map((r) => {
          const sel = r.id === selectedId ? ' selected' : '';
          return '<option value="' + escapeHtml(r.id) + '"' + sel + '>@ ' + escapeHtml(r.name) + '</option>';
        })
        .join('');
      return head + opts;
    }

    function populateGuildForms() {
      const d = activeGuildData;
      const s = d.settings;

      document.getElementById('f-default-pub').checked = Boolean(d.isDefaultPublisher);
      document.getElementById('f-new-ch').innerHTML = buildChannelOptions(d.channels, s.newChannelId);
      document.getElementById('f-upd-ch').innerHTML = buildChannelOptions(d.channels, s.updateChannelId);
      document.getElementById('f-prog-ch').innerHTML = buildChannelOptions(d.channels, s.progressChannelId);
      document.getElementById('f-modlog-ch').innerHTML = buildChannelOptions(d.channels, s.modLogChannelId);
      document.getElementById('f-donate-ch').innerHTML = buildChannelOptions(
        d.channels,
        s.checkDonateChannelId,
        '— Tự động dò kênh tên #check-donate —',
      );
      document.getElementById('f-donate-role').innerHTML = buildRoleOptions(d.roles, s.supporterRoleId);

      const missingDonateCh =
        Boolean(s.checkDonateChannelId) &&
        !(d.channels || []).some((c) => c.id === s.checkDonateChannelId);
      document.getElementById('donate-ch-missing').classList.toggle('hidden', !missingDonateCh);

      document.getElementById('f-ping').checked = Boolean(s.pingEveryone);
      document.getElementById('f-launcher-url').value = s.launcherUrl || '';
      document.getElementById('f-library-url').value = s.libraryUrl || '';
      document.getElementById('f-clr-new').value = (s.newEmbedColor || '#2ECC71').toLowerCase();
      document.getElementById('f-clr-upd').value = (s.updateEmbedColor || '#3B82F6').toLowerCase();
      document.getElementById('f-clr-prog').value = (s.progressEmbedColor || '#EA4828').toLowerCase();

      document.getElementById('f-antispam-on').checked = Boolean(s.antiSpamEnabled);
      document.getElementById('f-spam-thresh').value = s.spamChannelThreshold;
      document.getElementById('f-spam-win').value = s.spamTimeWindowSeconds;

      const roleBox = document.getElementById('f-exempt-roles');
      if (!d.roles || d.roles.length === 0) {
        roleBox.innerHTML = '<span style="font-size:14.5px; color:var(--muted);">Chưa có vai trò phụ nào trong máy chủ này.</span>';
      } else {
        const exemptSet = new Set(s.spamExemptRoleIds || []);
        roleBox.innerHTML = d.roles
          .map((r) => {
            const chk = exemptSet.has(r.id) ? ' checked' : '';
            return (
              '<label class="chip">' +
                '<input type="checkbox" name="exempt_role" value="' + escapeHtml(r.id) + '"' + chk + ' />' +
                '<span>' + escapeHtml(r.name) + '</span>' +
              '</label>'
            );
          })
          .join('');
      }

      renderIncidentsTable(d.incidents || []);
      updatePreview();
    }

    function renderIncidentsTable(incidents) {
      const tbody = document.getElementById('logs-tbody');
      if (!incidents.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="color:var(--muted); text-align:center; padding:36px 20px;">Chưa phát hiện trường hợp tài khoản bị hack rải spam nào trên máy chủ này.</td></tr>';
        return;
      }
      tbody.innerHTML = incidents
        .map((it) => {
          const dt = new Date(it.timestamp);
          const timeStr = dt.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          const resStr = 'Đã xóa tin rác' + (it.dmSent ? ' + gửi DM cảnh báo' : '');
          return (
            '<tr>' +
              '<td style="color:var(--muted); white-space:nowrap;">' + escapeHtml(timeStr) + '</td>' +
              '<td><div style="font-weight:700;">' + escapeHtml(it.userTag) + '</div><div class="mono" style="font-size:13px; color:var(--muted);">' + escapeHtml(it.userId) + '</div></td>' +
              '<td style="color:var(--fg-secondary);">' + it.channelCount + ' kênh trong ' + it.windowSeconds + ' giây</td>' +
              '<td>' + it.deletedCount + ' / ' + it.detectedCount + ' tin</td>' +
              '<td style="font-weight:600; color:#34d399;">' + escapeHtml(resStr) + '</td>' +
            '</tr>'
          );
        })
        .join('');
    }

    async function saveCurrentGuildSettings() {
      if (!activeGuildId) return;
      const checkedRoles = Array.from(document.querySelectorAll('input[name="exempt_role"]:checked')).map((el) => el.value);

      const payload = {
        makeDefaultPublisher: document.getElementById('f-default-pub').checked,
        settings: {
          newChannelId: document.getElementById('f-new-ch').value,
          updateChannelId: document.getElementById('f-upd-ch').value,
          progressChannelId: document.getElementById('f-prog-ch').value,
          modLogChannelId: document.getElementById('f-modlog-ch').value,
          checkDonateChannelId: document.getElementById('f-donate-ch').value,
          supporterRoleId: document.getElementById('f-donate-role').value,
          pingEveryone: document.getElementById('f-ping').checked,
          launcherUrl: document.getElementById('f-launcher-url').value,
          libraryUrl: document.getElementById('f-library-url').value,
          newEmbedColor: document.getElementById('f-clr-new').value,
          updateEmbedColor: document.getElementById('f-clr-upd').value,
          progressEmbedColor: document.getElementById('f-clr-prog').value,
          antiSpamEnabled: document.getElementById('f-antispam-on').checked,
          spamChannelThreshold: Number(document.getElementById('f-spam-thresh').value),
          spamTimeWindowSeconds: Number(document.getElementById('f-spam-win').value),
          spamExemptRoleIds: checkedRoles,
        },
      };

      const res = await fetch('/api/dashboard/guilds/' + encodeURIComponent(activeGuildId), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.ok) {
        showToast('Đã lưu cấu hình nóng & đồng bộ lên R2!');
        loadMe(true);
      } else {
        showToast('Lỗi lưu: ' + (data.error || 'Không xác định'));
      }
    }

    function switchTab(tab) {
      ['routing', 'antispam', 'donate', 'publish', 'logs'].forEach((t) => {
        document.getElementById('panel-' + t).classList.toggle('hidden', t !== tab);
        document.getElementById('tbtn-' + t).classList.toggle('active', t === tab);
      });
    }

    function setPreviewMode(mode) {
      previewMode = mode;
      document.getElementById('pvmode-new').classList.toggle('active', mode === 'new');
      document.getElementById('pvmode-upd').classList.toggle('active', mode === 'update');
      document.getElementById('pvmode-prog').classList.toggle('active', mode === 'progress');
      updatePreview();
    }

    function updatePreview() {
      const cNew = document.getElementById('f-clr-new').value || '#2ecc71';
      const cUpd = document.getElementById('f-clr-upd').value || '#3b82f6';
      const cProg = document.getElementById('f-clr-prog').value || '#ea4828';
      document.getElementById('f-clr-new-hex').value = cNew.toUpperCase();
      document.getElementById('f-clr-upd-hex').value = cUpd.toUpperCase();
      document.getElementById('f-clr-prog-hex').value = cProg.toUpperCase();

      document.getElementById('pv-ping').style.display =
        previewMode !== 'progress' && document.getElementById('f-ping').checked
          ? 'inline-block'
          : 'none';

      const embed = document.getElementById('pv-embed');
      const title = document.getElementById('pv-title');
      const desc = document.getElementById('pv-desc');
      const verCol = document.getElementById('pv-ver-col');
      const footer = document.getElementById('pv-footer');
      const btns = document.getElementById('pv-btns');

      if (previewMode === 'new') {
        embed.style.boxShadow = 'inset 4px 0 0 0 ' + cNew;
        title.textContent = '[Hoàn Thành] The Escapists 2 VIỆT HÓA';
        desc.textContent = '• Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰';
        verCol.style.display = 'inline';
        btns.style.display = 'flex';
        footer.textContent = 'Tạp Việt Hóa • Việt Hóa Mới';
      } else if (previewMode === 'progress') {
        embed.style.boxShadow = 'inset 4px 0 0 0 ' + cProg;
        title.textContent = '[Đang Dịch] The Escapists 2 VIỆT HÓA';
        desc.textContent = '📊 Tiến độ: 🟧🟧🟧🟧🟧🟧⬜⬜⬜⬜ 65%  •  📅 Dự kiến: Tháng 12/2026';
        verCol.style.display = 'none';
        btns.style.display = 'flex';
        footer.textContent = 'Tạp Việt Hóa • Tiến Độ Việt Hóa';
      } else {
        embed.style.boxShadow = 'inset 4px 0 0 0 ' + cUpd;
        title.textContent = '[Cập Nhật] The Escapists 2 VIỆT HÓA';
        desc.textContent = '• Đã cập nhật khớp với phiên bản Steam mới nhất — các bạn mở Launcher cập nhật lại để trải nghiệm trọn vẹn nhé 🥰';
        verCol.style.display = 'none';
        btns.style.display = 'none';
        footer.textContent = 'Tạp Việt Hóa • Cập Nhật Việt Hóa Theo Phiên Bản Steam';
      }
    }

    function setWebPubType(type) {
      webPubType = type;
      document.getElementById('pubbtn-new').classList.toggle('active', type === 'new');
      document.getElementById('pubbtn-upd').classList.toggle('active', type === 'update');
      document.getElementById('pubbtn-prog').classList.toggle('active', type === 'progress');
      document.getElementById('pub-new-extras').classList.toggle('hidden', type === 'update');
      document.getElementById('pub-prog-extras').classList.toggle('hidden', type !== 'progress');
      document.getElementById('pub-steam-label').textContent =
        type === 'update'
          ? 'Danh sách đường dẫn Steam (mỗi dòng 1 game, tối đa 10)'
          : 'Đường dẫn cửa hàng Steam hoặc mã App ID';
    }

    async function submitWebPublish() {
      if (!activeGuildId) return;
      const steamText = document.getElementById('pub-steam').value.trim();
      if (!steamText) {
        showToast('Vui lòng dán đường dẫn Steam.');
        return;
      }
      const btn = document.getElementById('btn-web-publish');
      const linkSpan = document.getElementById('pub-result-link');
      btn.disabled = true;
      linkSpan.textContent = 'Đang gửi bản tin lên Discord...';

      try {
        const res = await fetch('/api/dashboard/guilds/' + encodeURIComponent(activeGuildId) + '/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: webPubType,
            steam: steamText,
            buildId: document.getElementById('pub-buildid').value.trim(),
            version: document.getElementById('pub-version').value.trim(),
            notes: document.getElementById('pub-notes').value.trim(),
            progress: Number(document.getElementById('pub-progress-pct').value),
            expectedRelease: document.getElementById('pub-expected').value.trim(),
          }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          showToast('Đã đăng bài lên Discord thành công!');
          linkSpan.innerHTML = '✅ <a style="color:var(--brand); font-weight:600;" href="' + escapeHtml(data.messageUrl) + '" target="_blank" rel="noopener">Xem bài vừa đăng trên Discord ↗</a>';
        } else {
          linkSpan.textContent = '';
          showToast('Không thể đăng: ' + (data.error || 'Lỗi không xác định'));
        }
      } catch {
        linkSpan.textContent = '';
        showToast('Lỗi kết nối tới máy chủ Bot.');
      } finally {
        btn.disabled = false;
      }
    }

    async function loginWithApiKey() {
      const key = document.getElementById('txt-admin-key').value.trim();
      if (!key) {
        showToast('Vui lòng dán khóa PUBLISHER_API_KEY.');
        return;
      }
      const res = await fetch('/auth/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        window.history.replaceState({}, '', '/');
        loadMe(false);
      } else {
        showToast(data.error || 'Khóa không hợp lệ.');
      }
    }

    window.addEventListener('focus', () => {
      if (meState && !activeGuildId) {
        loadMe(true);
      }
    });

    loadMe(false);
  </script>
</body>
</html>`;
}
