export function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Tạp Việt Hóa — Bảng điều khiển Bot</title>
  <style>
    :root {
      --bg: #0a0a0a;
      --surface: #111111;
      --surface-hover: #171717;
      --border: #242424;
      --border-focus: #ededed;
      --fg: #ededed;
      --muted: #9ca3af;
      --discord: #5865F2;
      --discord-hover: #4752C4;
      --ok: #10b981;
      --danger: #ef4444;
    }
    @media (prefers-color-scheme: light) {
      :root {
        --bg: #ffffff;
        --surface: #fafafa;
        --surface-hover: #f4f4f5;
        --border: #e4e4e7;
        --border-focus: #18181b;
        --fg: #09090b;
        --muted: #71717a;
      }
    }
    * { box-sizing: border-box; }
    ::selection { background: var(--fg); color: var(--bg); }
    body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--fg);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
      font-size: 13.5px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    .tabular { font-variant-numeric: tabular-nums; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .hidden { display: none !important; }
    .container { max-width: 1024px; margin: 0 auto; padding: 0 24px; }
    .container-narrow { max-width: 720px; margin: 0 auto; padding: 0 24px; }

    /* Header & Navigation */
    header { border-bottom: 1px solid var(--border); background: var(--bg); }
    .topbar {
      height: 56px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .brand-btn {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      background: none;
      border: 0;
      padding: 0;
      color: var(--fg);
      font-size: 14px;
      font-weight: 600;
      letter-spacing: -0.01em;
      cursor: pointer;
    }
    .brand-btn:hover { opacity: 0.8; }
    .crumb-wrap { display: inline-flex; align-items: center; gap: 10px; min-width: 0; }
    .slash { color: var(--muted); user-select: none; }
    .user-area { display: flex; align-items: center; gap: 14px; flex-shrink: 0; font-size: 12.5px; }
    .status-dot {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--muted);
    }
    .dot { width: 7px; height: 7px; border-radius: 999px; background: var(--ok); }
    .divider-v { width: 1px; height: 16px; background: var(--border); }
    .avatar-sm {
      width: 24px;
      height: 24px;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--border);
      object-fit: cover;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 600;
    }
    .link-muted {
      background: none;
      border: 0;
      padding: 0;
      color: var(--muted);
      font-size: 12.5px;
      cursor: pointer;
      text-decoration: none;
    }
    .link-muted:hover { color: var(--fg); }

    /* Tabs */
    .tabs {
      display: flex;
      align-items: center;
      gap: 24px;
      overflow-x: auto;
    }
    .tab-btn {
      background: none;
      border: 0;
      border-bottom: 2px solid transparent;
      padding: 10px 0;
      font-size: 12.5px;
      font-weight: 500;
      color: var(--muted);
      cursor: pointer;
      white-space: nowrap;
      transition: color 150ms ease, border-color 150ms ease;
    }
    .tab-btn:hover { color: var(--fg); }
    .tab-btn.active { color: var(--fg); border-bottom-color: var(--fg); }

    /* Controls */
    select, input[type="text"], input[type="url"], input[type="number"], textarea {
      width: 100%;
      background: var(--surface);
      color: var(--fg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 7px 11px;
      font-size: 12.5px;
      font-family: inherit;
      outline: none;
      transition: border-color 150ms ease;
    }
    select:focus, input:focus, textarea:focus { border-color: var(--border-focus); }
    .select-compact { width: auto; padding: 5px 28px 5px 10px; font-weight: 500; }
    .select-wrap { position: relative; display: inline-flex; align-items: center; width: 100%; }
    .select-wrap.auto { width: auto; }
    .select-wrap select { appearance: none; -webkit-appearance: none; padding-right: 28px; cursor: pointer; }
    .select-wrap svg { position: absolute; right: 9px; pointer-events: none; color: var(--muted); }

    .btn-primary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background: var(--fg);
      color: var(--bg);
      border: 1px solid var(--fg);
      border-radius: 6px;
      padding: 7px 14px;
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
      text-decoration: none;
      transition: opacity 150ms ease, transform 100ms ease;
    }
    .btn-primary:hover { opacity: 0.9; }
    .btn-primary:active { transform: translateY(1px); }
    .btn-primary:disabled { opacity: 0.45; cursor: not-allowed; }

    .btn-outline {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      background: transparent;
      color: var(--fg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
      text-decoration: none;
      transition: border-color 150ms ease;
    }
    .btn-outline:hover { border-color: var(--fg); }

    .btn-discord {
      width: 100%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      background: var(--discord);
      color: #ffffff;
      border: 0;
      border-radius: 6px;
      padding: 10px 16px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      text-decoration: none;
      transition: background 150ms ease;
    }
    .btn-discord:hover { background: var(--discord-hover); }

    /* Toggle Switch */
    .switch { position: relative; display: inline-block; width: 36px; height: 20px; flex-shrink: 0; }
    .switch input { opacity: 0; width: 0; height: 0; }
    .slider {
      position: absolute; cursor: pointer; inset: 0;
      background: rgba(128, 128, 128, 0.32);
      border-radius: 999px;
      transition: background 160ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .slider:before {
      content: ""; position: absolute; width: 14px; height: 14px; left: 3px; bottom: 3px;
      background: #fff; border-radius: 50%;
      transition: transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .switch input:checked + .slider { background: var(--fg); }
    .switch input:checked + .slider:before { transform: translateX(16px); background: var(--bg); }

    /* Color Swatch */
    input[type="color"] {
      -webkit-appearance: none; appearance: none;
      width: 28px; height: 28px; padding: 0; border: 0; background: none; cursor: pointer;
    }
    input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
    input[type="color"]::-webkit-color-swatch { border: 1px solid var(--border); border-radius: 4px; }

    /* Layout Rows & Grids */
    .settings-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 36px;
      align-items: start;
      padding: 32px 0 56px;
    }
    @media (min-width: 920px) {
      .settings-grid { grid-template-columns: 7fr 5fr; }
    }
    .row-list { border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    .row-item { padding: 20px 0; border-bottom: 1px solid var(--border); }
    .row-item:last-child { border-bottom: 0; }
    .row-split { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; }
    .row-title { font-size: 13.5px; font-weight: 500; margin: 0 0 4px; }
    .row-desc { font-size: 12.5px; color: var(--muted); margin: 0; max-width: 440px; }
    .two-col { display: grid; grid-template-columns: 1fr; gap: 14px; margin-top: 14px; }
    @media (min-width: 560px) {
      .two-col { grid-template-columns: 1fr 1fr; }
    }
    .field-label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 6px; }

    /* Segmented Pill */
    .segmented {
      display: inline-flex;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 2px;
      gap: 2px;
    }
    .seg-btn {
      background: transparent;
      border: 0;
      border-radius: 4px;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 500;
      color: var(--muted);
      cursor: pointer;
    }
    .seg-btn.active { background: var(--fg); color: var(--bg); }

    /* Server Picker List */
    .guild-icon {
      width: 38px; height: 38px; border-radius: 8px;
      background: var(--surface); border: 1px solid var(--border);
      display: flex; align-items: center; justify-content: center;
      font-weight: 600; font-size: 12px; object-fit: cover; flex-shrink: 0;
    }
    .tag-subtle {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 4px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--muted);
      font-size: 11px;
      font-weight: 400;
    }

    /* Role Checkboxes */
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .chip {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 5px 10px; border-radius: 6px;
      border: 1px solid var(--border); background: var(--surface);
      font-size: 12px; cursor: pointer; user-select: none;
    }
    .chip input { accent-color: var(--fg); margin: 0; }

    /* Discord Authentic Preview Surface */
    .dc-box {
      border: 1px solid var(--border);
      border-radius: 8px;
      background: #313338;
      color: #dbdee1;
      padding: 16px;
      font-size: 12.5px;
    }
    .dc-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
    .dc-bot-av {
      width: 28px; height: 28px; border-radius: 50%;
      background: #1e1f22; border: 1px solid rgba(255,255,255,0.1);
      display: flex; align-items: center; justify-content: center;
      color: #fff; font-size: 11px; font-weight: 600; object-fit: cover;
    }
    .dc-app-tag {
      background: #5865f2; color: #fff; font-size: 10px; font-weight: 600;
      padding: 1px 4px; border-radius: 3px;
    }
    .dc-ping {
      display: inline-block; background: rgba(88, 101, 242, 0.3); color: #c9cdfb;
      padding: 0 4px; border-radius: 3px; margin-bottom: 6px; font-size: 12px;
    }
    .dc-embed {
      background: #2b2d31;
      border-radius: 4px;
      padding: 12px;
      box-shadow: inset 4px 0 0 0 #2ecc71;
    }
    .dc-embed-title { color: #00a8fc; font-weight: 600; font-size: 13px; margin-bottom: 6px; }
    .dc-embed-desc { color: #dbdee1; font-size: 12px; line-height: 1.45; white-space: pre-line; }
    .dc-fields { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 10px; }
    .dc-fname { color: #f2f3f5; font-weight: 600; font-size: 11px; }
    .dc-fval { color: #b5bac1; font-size: 11px; }
    .dc-cover {
      margin-top: 10px;
      width: 100%;
      aspect-ratio: 460 / 215;
      border-radius: 4px;
      background: #1e1f22;
      border: 1px solid rgba(255,255,255,0.06);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #949ba4;
      font-size: 11px;
      overflow: hidden;
    }
    .dc-cover img { width: 100%; height: 100%; object-fit: cover; }
    .dc-footer { margin-top: 8px; color: #949ba4; font-size: 11px; }
    .dc-btns { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .dc-btn {
      background: #4e5058; color: #f2f3f5;
      padding: 6px 12px; border-radius: 4px;
      font-size: 12px; font-weight: 500;
      display: inline-flex; align-items: center; gap: 6px;
      text-decoration: none;
    }

    /* Data Table */
    .table-wrap { border: 1px solid var(--border); border-radius: 6px; overflow-x: auto; margin: 28px 0; }
    table { width: 100%; border-collapse: collapse; text-align: left; font-size: 12.5px; }
    th {
      padding: 10px 16px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      color: var(--muted);
      font-weight: 500;
      white-space: nowrap;
    }
    td { padding: 12px 16px; border-bottom: 1px solid var(--border); }
    tr:last-child td { border-bottom: 0; }

    /* Toast */
    .toast {
      position: fixed; bottom: 20px; right: 20px; z-index: 100;
      background: var(--fg); color: var(--bg);
      padding: 9px 14px; border-radius: 6px;
      font-size: 12.5px; font-weight: 500;
      display: flex; align-items: center; gap: 8px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.28);
    }
    .error-banner {
      padding: 10px 12px; border-radius: 6px;
      border: 1px solid rgba(239, 68, 68, 0.4);
      background: rgba(239, 68, 68, 0.08);
      color: var(--danger);
      font-size: 12px;
      margin-bottom: 16px;
    }
  </style>
</head>
<body>

  <div id="toast" class="toast hidden">
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M3 8.5l3.2 3.2L13 4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span id="toast-msg">Đã lưu thay đổi.</span>
  </div>

  <!-- MÀN HÌNH TẢI BAN ĐẦU -->
  <div id="view-loading" style="max-width: 380px; margin: 110px auto; padding: 0 24px; color: var(--muted); font-size: 12.5px;">
    Đang tải trạng thái bảng điều khiển...
  </div>

  <!-- MÀN HÌNH 1: ĐĂNG NHẬP DISCORD OAUTH2 -->
  <div id="view-login" class="hidden" style="max-width: 380px; margin: 96px auto; padding: 0 24px;">
    <div style="display:flex; align-items:center; gap:9px; margin-bottom:20px;">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <rect x="2" y="2" width="16" height="16" rx="3.5" stroke="currentColor" stroke-width="1.75"/>
        <path d="M6.5 7.5h7M10 7.5v6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
      </svg>
      <span style="font-weight:600; font-size:15px; letter-spacing:-0.01em;">Tạp Việt Hóa</span>
    </div>

    <h1 style="font-size:18px; font-weight:600; letter-spacing:-0.02em; margin:0 0 8px;">Đăng nhập bảng điều khiển</h1>
    <p style="font-size:12.5px; color:var(--muted); margin:0 0 22px; line-height:1.55;">
      Xác thực bằng tài khoản Discord để cấu hình kênh thông báo và bộ lọc chống spam cho các máy chủ bạn quản lý.
    </p>

    <div id="login-error" class="error-banner hidden"></div>

    <a href="/auth/discord" class="btn-discord">
      <svg width="16" height="16" viewBox="0 0 127.14 96.36" fill="currentColor">
        <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z"/>
      </svg>
      <span>Tiếp tục với Discord</span>
    </a>

    <p style="font-size:11.5px; color:var(--muted); margin-top:20px; padding-top:16px; border-top:1px solid var(--border);">
      Chỉ sử dụng quyền đọc định danh (<code class="mono">identify</code>) và danh sách máy chủ (<code class="mono">guilds</code>).
    </p>
  </div>

  <!-- MÀN HÌNH ĐÃ XÁC THỰC -->
  <div id="view-authed" class="hidden">
    <header>
      <div class="container topbar">
        <div class="crumb-wrap">
          <button class="brand-btn" onclick="showServersPicker()">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
              <rect x="2" y="2" width="16" height="16" rx="3.5" stroke="currentColor" stroke-width="1.75"/>
              <path d="M6.5 7.5h7M10 7.5v6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
            </svg>
            <span>Tạp Việt Hóa</span>
          </button>

          <div id="crumb-guild" class="crumb-wrap hidden">
            <span class="slash">/</span>
            <div class="select-wrap auto">
              <select id="guild-switcher" class="select-compact" onchange="selectGuild(this.value)"></select>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4.5 6.5L8 10l3.5-3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </div>
          </div>
        </div>

        <div class="user-area">
          <span class="status-dot tabular">
            <span class="dot"></span>
            <span id="bot-tag-label">Trực tuyến</span>
          </span>
          <span class="divider-v"></span>
          <div style="display:flex; align-items:center; gap:8px;">
            <span id="user-avatar-wrap"></span>
            <span id="user-name-label" style="font-weight:500;"></span>
          </div>
          <a href="/auth/logout" class="link-muted">Đăng xuất</a>
        </div>
      </div>

      <nav id="guild-tabs" class="container tabs hidden">
        <button id="tbtn-routing" class="tab-btn active" onclick="switchTab('routing')">Kênh thông báo</button>
        <button id="tbtn-antispam" class="tab-btn" onclick="switchTab('antispam')">Chống spam</button>
        <button id="tbtn-publish" class="tab-btn" onclick="switchTab('publish')">Đăng thủ công</button>
        <button id="tbtn-logs" class="tab-btn" onclick="switchTab('logs')">Nhật ký xử lý</button>
      </nav>
    </header>

    <!-- MÀN HÌNH 2: CHỌN MÁY CHỦ -->
    <div id="subview-servers" class="container-narrow" style="padding-top:40px; padding-bottom:56px;">
      <div style="display:flex; align-items:baseline; justify-content:space-between; gap:16px; margin-bottom:20px;">
        <div>
          <h1 style="font-size:16px; font-weight:600; margin:0 0 4px; letter-spacing:-0.01em;">Chọn máy chủ</h1>
          <p style="font-size:12.5px; color:var(--muted); margin:0;">
            Các máy chủ Discord mà tài khoản của bạn có quyền Quản trị viên hoặc Quản lý máy chủ.
          </p>
        </div>
        <button class="btn-outline" onclick="loadMe(true)">Làm mới</button>
      </div>

      <div id="servers-list" class="row-list"></div>
    </div>

    <!-- MÀN HÌNH 3: QUẢN LÝ CHI TIẾT MÁY CHỦ -->
    <main id="subview-guild" class="container hidden">

      <!-- TAB 1: KÊNH THÔNG BÁO -->
      <section id="panel-routing" class="settings-grid">
        <div class="row-list">
          <div class="row-item row-split">
            <div>
              <h3 class="row-title">Nhận bài từ Team102_Publisher.exe</h3>
              <p class="row-desc">Đặt máy chủ này làm đích mặc định khi xuất bản bản dịch hoặc bản cập nhật từ công cụ trên máy tính.</p>
            </div>
            <label class="switch" style="margin-top:2px;">
              <input id="f-default-pub" type="checkbox" />
              <span class="slider"></span>
            </label>
          </div>

          <div class="row-item">
            <h3 class="row-title">Định tuyến kênh Discord</h3>
            <p class="row-desc">Chọn kênh văn bản hoặc kênh thông báo cho từng loại bản tin.</p>
            <div class="two-col">
              <div>
                <label class="field-label" for="f-new-ch">Việt hóa mới (/new)</label>
                <div class="select-wrap">
                  <select id="f-new-ch"></select>
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4.5 6.5L8 10l3.5-3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </div>
              </div>
              <div>
                <label class="field-label" for="f-upd-ch">Cập nhật theo Steam (/update)</label>
                <div class="select-wrap">
                  <select id="f-upd-ch"></select>
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4.5 6.5L8 10l3.5-3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </div>
              </div>
            </div>
          </div>

          <div class="row-item row-split">
            <div>
              <h3 class="row-title">Đính kèm @everyone</h3>
              <p class="row-desc">Gửi thông báo đẩy cho toàn bộ thành viên khi phát hành bản dịch mới hoặc cập nhật theo phiên bản Steam.</p>
            </div>
            <label class="switch" style="margin-top:2px;">
              <input id="f-ping" type="checkbox" onchange="updatePreview()" />
              <span class="slider"></span>
            </label>
          </div>

          <div class="row-item">
            <h3 class="row-title">Liên kết cố định và màu dải thẻ</h3>
            <div class="two-col">
              <div>
                <label class="field-label" for="f-launcher-url">Trang tải Launcher</label>
                <input id="f-launcher-url" type="url" class="mono" />
              </div>
              <div>
                <label class="field-label" for="f-library-url">Thư viện Web</label>
                <input id="f-library-url" type="url" class="mono" />
              </div>
            </div>
            <div class="two-col">
              <div>
                <label class="field-label">Màu dải /new</label>
                <div style="display:flex; align-items:center; gap:8px;">
                  <input id="f-clr-new" type="color" oninput="updatePreview()" />
                  <input id="f-clr-new-hex" type="text" readonly class="mono tabular" style="width:104px;" />
                </div>
              </div>
              <div>
                <label class="field-label">Màu dải /update</label>
                <div style="display:flex; align-items:center; gap:8px;">
                  <input id="f-clr-upd" type="color" oninput="updatePreview()" />
                  <input id="f-clr-upd-hex" type="text" readonly class="mono tabular" style="width:104px;" />
                </div>
              </div>
            </div>
          </div>

          <div class="row-item" style="display:flex; align-items:center; justify-content:space-between; gap:16px;">
            <span style="font-size:12px; color:var(--muted);">Áp dụng tức thì (Hot-Reload) và đồng bộ lên Cloudflare R2.</span>
            <button id="btn-save-routing" class="btn-primary" onclick="saveCurrentGuildSettings()">Lưu thay đổi</button>
          </div>
        </div>

        <!-- Khung đối chiếu bản hiển thị Discord -->
        <div>
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
            <span style="font-size:12px; color:var(--muted); font-weight:500;">Bản hiển thị trên Discord</span>
            <div class="segmented">
              <button id="pvmode-new" class="seg-btn active" onclick="setPreviewMode('new')">/new</button>
              <button id="pvmode-upd" class="seg-btn" onclick="setPreviewMode('update')">/update</button>
            </div>
          </div>

          <div class="dc-box">
            <div class="dc-head">
              <div class="dc-bot-av">TVH</div>
              <span style="color:#f2f3f5; font-weight:500;">Tạp Việt Hóa</span>
              <span class="dc-app-tag">APP</span>
              <span class="tabular" style="color:#949ba4; font-size:11.5px;">22:30</span>
            </div>

            <div id="pv-ping" class="dc-ping">@everyone</div>

            <div id="pv-embed" class="dc-embed">
              <div id="pv-title" class="dc-embed-title">[Hoàn Thành] Kingdom Rush 5: Alliance TD VIỆT HÓA</div>
              <div id="pv-desc" class="dc-embed-desc">• Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰</div>
              <div class="dc-fields">
                <div>
                  <div class="dc-fname">🔢 Build ID</div>
                  <div class="dc-fval mono tabular">22337238</div>
                </div>
                <div id="pv-ver-col">
                  <div class="dc-fname">📌 Phiên bản</div>
                  <div class="dc-fval tabular">v7.00</div>
                </div>
                <div>
                  <div class="dc-fname">👥 Nhóm / Người dịch</div>
                  <div class="dc-fval">Tạp Việt Hóa</div>
                </div>
              </div>
              <div class="dc-cover">
                <img src="https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2849080/header.jpg" alt="Kingdom Rush 5: Alliance TD" />
              </div>
              <div id="pv-footer" class="dc-footer">Tạp Việt Hóa • Việt Hóa Mới</div>
            </div>

            <div class="dc-btns">
              <span class="dc-btn">
                <span>⬇️ Tải app Launcher cài đặt</span>
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 11L11 5M6 5h5v5" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </span>
              <span class="dc-btn">
                <span>🌐 Trang game tapviethoa.online</span>
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 11L11 5M6 5h5v5" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- TAB 2: CHỐNG SPAM -->
      <section id="panel-antispam" class="hidden" style="max-width:680px; padding:32px 0 56px;">
        <div class="row-list">
          <div class="row-item row-split">
            <div>
              <h3 class="row-title">Tự động xử lý spam đa kênh</h3>
              <p class="row-desc">Xóa toàn bộ tin nhắn rải rác, gửi tin nhắn riêng cảnh báo bảo mật và Kick tài khoản có dấu hiệu bị chiếm quyền.</p>
            </div>
            <label class="switch" style="margin-top:2px;">
              <input id="f-antispam-on" type="checkbox" />
              <span class="slider"></span>
            </label>
          </div>

          <div class="row-item">
            <h3 class="row-title">Kênh lưu biên bản xử lý (Mod Log)</h3>
            <p class="row-desc">Gửi thẻ báo cáo chi tiết về tài khoản vi phạm vào kênh dành riêng cho Ban Quản Trị.</p>
            <div style="margin-top:12px; max-width:340px;">
              <div class="select-wrap">
                <select id="f-modlog-ch"></select>
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4.5 6.5L8 10l3.5-3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </div>
            </div>
          </div>

          <div class="row-item">
            <h3 class="row-title">Ngưỡng kích hoạt</h3>
            <p class="row-desc">Kích hoạt khi cùng một tài khoản gửi tin nhắn vào nhiều kênh khác nhau trong cửa sổ thời gian ngắn.</p>
            <div class="two-col">
              <div>
                <label class="field-label" for="f-spam-thresh">Số kênh khác nhau tối thiểu</label>
                <input id="f-spam-thresh" type="number" min="2" max="15" class="mono tabular" />
              </div>
              <div>
                <label class="field-label" for="f-spam-win">Cửa sổ thời gian (giây)</label>
                <input id="f-spam-win" type="number" min="3" max="180" class="mono tabular" />
              </div>
            </div>
          </div>

          <div class="row-item">
            <h3 class="row-title">Vai trò được miễn kiểm tra</h3>
            <p class="row-desc">Quản trị viên và Điều hành viên luôn được miễn trừ mặc định. Tích thêm các vai trò nội bộ bên dưới nếu cần.</p>
            <div id="f-exempt-roles" class="chips"></div>
          </div>

          <div class="row-item" style="display:flex; justify-content:flex-end;">
            <button class="btn-primary" onclick="saveCurrentGuildSettings()">Lưu thay đổi</button>
          </div>
        </div>
      </section>

      <!-- TAB 3: ĐĂNG THỦ CÔNG TRÊN WEB -->
      <section id="panel-publish" class="hidden" style="max-width:580px; padding:32px 0 56px;">
        <div class="segmented" style="margin-bottom:20px;">
          <button id="pubbtn-new" class="seg-btn active" onclick="setWebPubType('new')">Việt hóa mới (/new)</button>
          <button id="pubbtn-upd" class="seg-btn" onclick="setWebPubType('update')">Cập nhật theo Steam (/update)</button>
        </div>

        <div class="row-list">
          <div class="row-item">
            <label id="pub-steam-label" class="field-label" for="pub-steam">Đường dẫn Steam hoặc App ID</label>
            <textarea id="pub-steam" rows="3" class="mono" placeholder="https://store.steampowered.com/app/2849080/Kingdom_Rush_5_Alliance_TD/"></textarea>
          </div>

          <div id="pub-new-extras" class="row-item">
            <div class="two-col" style="margin-top:0;">
              <div>
                <label class="field-label" for="pub-buildid">Build ID Steam (Tùy chọn)</label>
                <input id="pub-buildid" type="text" class="mono tabular" placeholder="22337238" />
              </div>
              <div>
                <label class="field-label" for="pub-version">Phiên bản bản dịch (Tùy chọn)</label>
                <input id="pub-version" type="text" placeholder="v1.0" />
              </div>
            </div>
            <div style="margin-top:14px;">
              <label class="field-label" for="pub-notes">Lời nhắn / Ghi chú hướng dẫn</label>
              <textarea id="pub-notes" rows="2">Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰</textarea>
            </div>
          </div>

          <div class="row-item" style="display:flex; align-items:center; justify-content:space-between; gap:16px;">
            <span id="pub-result-link" style="font-size:12px; color:var(--muted);"></span>
            <button id="btn-web-publish" class="btn-primary" onclick="submitWebPublish()">Đăng lên kênh đã chọn</button>
          </div>
        </div>
      </section>

      <!-- TAB 4: NHẬT KÝ XỬ LÝ SPAM -->
      <section id="panel-logs" class="hidden" style="padding:12px 0 56px;">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Tài khoản</th>
                <th>Phạm vi rải tin</th>
                <th>Đã xóa</th>
                <th>Kết quả</th>
              </tr>
            </thead>
            <tbody id="logs-tbody" class="tabular"></tbody>
          </table>
        </div>
      </section>

    </main>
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
      window._tTimer = setTimeout(() => el.classList.add('hidden'), 2600);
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
          const errBox = document.getElementById('login-error');
          if (err === 'missing_client_secret') {
            errBox.textContent = 'Chưa cấu hình biến CLIENT_SECRET trên máy chủ Bot (Render Environment).';
            errBox.classList.remove('hidden');
          } else if (err) {
            errBox.textContent = 'Xác thực Discord không thành công (' + err + '). Hãy kiểm tra Redirect URL trong mục OAuth2.';
            errBox.classList.remove('hidden');
          }
          return;
        }

        meState = data;
        document.getElementById('view-login').classList.add('hidden');
        document.getElementById('view-authed').classList.remove('hidden');

        document.getElementById('bot-tag-label').textContent = data.botTag || 'Trực tuyến';
        const dispName = data.user.globalName || data.user.username;
        document.getElementById('user-name-label').textContent = dispName;
        const avWrap = document.getElementById('user-avatar-wrap');
        avWrap.innerHTML = data.user.avatarUrl
          ? '<img class="avatar-sm" src="' + escapeHtml(data.user.avatarUrl) + '" alt="" />'
          : '<span class="avatar-sm">' + escapeHtml(initials(dispName)) + '</span>';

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
      } catch (e) {
        document.getElementById('view-loading').textContent = 'Không thể kết nối máy chủ Bot.';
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
        box.innerHTML = '<div class="row-item" style="color:var(--muted); font-size:12.5px;">Không tìm thấy máy chủ nào mà tài khoản của bạn có quyền Quản trị viên.</div>';
        return;
      }

      box.innerHTML = guilds
        .map((g) => {
          const iconHtml = g.iconUrl
            ? '<img class="guild-icon" src="' + escapeHtml(g.iconUrl) + '" alt="" />'
            : '<div class="guild-icon">' + escapeHtml(initials(g.name)) + '</div>';
          const isDef = meState.defaultPublisherGuildId === g.id;
          const defBadge = isDef ? ' <span class="tag-subtle">Mặc định Publisher</span>' : '';
          const roleText = g.owner ? 'Chủ sở hữu' : 'Quản trị viên';
          const statusText = g.botJoined ? 'Bot đã tham gia' : 'Chưa có Bot';

          const actionHtml = g.botJoined
            ? '<button class="btn-primary" onclick="selectGuild(\\'' + escapeHtml(g.id) + '\\')">Quản lý</button>'
            : '<a class="btn-outline" href="' + escapeHtml(g.inviteUrl) + '"><span>Thêm Bot</span><svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 11L11 5M6 5h5v5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>';

          return (
            '<div class="row-item" style="display:flex; align-items:center; justify-content:space-between; gap:16px;">' +
              '<div style="display:flex; align-items:center; gap:12px; min-width:0;">' +
                iconHtml +
                '<div style="min-width:0;">' +
                  '<div style="font-weight:500; font-size:13.5px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
                    '<span>' + escapeHtml(g.name) + '</span>' + defBadge +
                  '</div>' +
                  '<div style="font-size:12px; color:var(--muted);">' + roleText + ' • ' + statusText + '</div>' +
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
      document.getElementById('guild-tabs').classList.add('hidden');
      document.getElementById('subview-servers').classList.remove('hidden');
      loadMe(true);
    }

    async function selectGuild(guildId) {
      activeGuildId = guildId;
      document.getElementById('guild-switcher').value = guildId;
      document.getElementById('subview-servers').classList.add('hidden');
      document.getElementById('subview-guild').classList.remove('hidden');
      document.getElementById('crumb-guild').classList.remove('hidden');
      document.getElementById('guild-tabs').classList.remove('hidden');

      const res = await fetch('/api/dashboard/guilds/' + encodeURIComponent(guildId));
      if (!res.ok) {
        showToast('Không thể tải dữ liệu máy chủ này.');
        showServersPicker();
        return;
      }
      activeGuildData = await res.json();
      populateGuildForms();
    }

    function buildChannelOptions(channels, selectedId) {
      const head = '<option value="">— Chưa chọn kênh —</option>';
      const opts = channels
        .map((c) => {
          const sel = c.id === selectedId ? ' selected' : '';
          return '<option value="' + escapeHtml(c.id) + '"' + sel + '># ' + escapeHtml(c.name) + '</option>';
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
      document.getElementById('f-modlog-ch').innerHTML = buildChannelOptions(d.channels, s.modLogChannelId);

      document.getElementById('f-ping').checked = Boolean(s.pingEveryone);
      document.getElementById('f-launcher-url').value = s.launcherUrl || '';
      document.getElementById('f-library-url').value = s.libraryUrl || '';
      document.getElementById('f-clr-new').value = (s.newEmbedColor || '#2ECC71').toLowerCase();
      document.getElementById('f-clr-upd').value = (s.updateEmbedColor || '#3B82F6').toLowerCase();

      document.getElementById('f-antispam-on').checked = Boolean(s.antiSpamEnabled);
      document.getElementById('f-spam-thresh').value = s.spamChannelThreshold;
      document.getElementById('f-spam-win').value = s.spamTimeWindowSeconds;

      const roleBox = document.getElementById('f-exempt-roles');
      if (!d.roles || d.roles.length === 0) {
        roleBox.innerHTML = '<span style="font-size:12px; color:var(--muted);">Chưa có vai trò phụ nào trong máy chủ này.</span>';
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
        tbody.innerHTML = '<tr><td colspan="5" style="color:var(--muted); text-align:center; padding:28px 16px;">Chưa phát hiện trường hợp tài khoản bị chiếm quyền rải spam nào trên máy chủ này.</td></tr>';
        return;
      }
      tbody.innerHTML = incidents
        .map((it) => {
          const dt = new Date(it.timestamp);
          const timeStr = dt.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          const resStr = (it.kickSuccess ? 'Đã Kick' : 'Chưa Kick được') + (it.dmSent ? ' + gửi DM' : '');
          return (
            '<tr>' +
              '<td style="color:var(--muted); white-space:nowrap;">' + escapeHtml(timeStr) + '</td>' +
              '<td><div style="font-weight:500;">' + escapeHtml(it.userTag) + '</div><div class="mono" style="font-size:11px; color:var(--muted);">' + escapeHtml(it.userId) + '</div></td>' +
              '<td style="color:var(--muted);">' + it.channelCount + ' kênh trong ' + it.windowSeconds + ' giây</td>' +
              '<td>' + it.deletedCount + ' / ' + it.detectedCount + ' tin</td>' +
              '<td style="font-weight:500;">' + escapeHtml(resStr) + '</td>' +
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
          modLogChannelId: document.getElementById('f-modlog-ch').value,
          pingEveryone: document.getElementById('f-ping').checked,
          launcherUrl: document.getElementById('f-launcher-url').value,
          libraryUrl: document.getElementById('f-library-url').value,
          newEmbedColor: document.getElementById('f-clr-new').value,
          updateEmbedColor: document.getElementById('f-clr-upd').value,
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
        showToast('Đã lưu và áp dụng cấu hình tức thì.');
        loadMe(true);
      } else {
        showToast('Lỗi lưu: ' + (data.error || 'Không xác định'));
      }
    }

    function switchTab(tab) {
      ['routing', 'antispam', 'publish', 'logs'].forEach((t) => {
        document.getElementById('panel-' + t).classList.toggle('hidden', t !== tab);
        document.getElementById('tbtn-' + t).classList.toggle('active', t === tab);
      });
    }

    function setPreviewMode(mode) {
      previewMode = mode;
      document.getElementById('pvmode-new').classList.toggle('active', mode === 'new');
      document.getElementById('pvmode-upd').classList.toggle('active', mode === 'update');
      updatePreview();
    }

    function updatePreview() {
      const cNew = document.getElementById('f-clr-new').value || '#2ecc71';
      const cUpd = document.getElementById('f-clr-upd').value || '#3b82f6';
      document.getElementById('f-clr-new-hex').value = cNew.toUpperCase();
      document.getElementById('f-clr-upd-hex').value = cUpd.toUpperCase();

      document.getElementById('pv-ping').style.display =
        document.getElementById('f-ping').checked ? 'inline-block' : 'none';

      const embed = document.getElementById('pv-embed');
      const title = document.getElementById('pv-title');
      const desc = document.getElementById('pv-desc');
      const verCol = document.getElementById('pv-ver-col');
      const footer = document.getElementById('pv-footer');

      if (previewMode === 'new') {
        embed.style.boxShadow = 'inset 4px 0 0 0 ' + cNew;
        title.textContent = '[Hoàn Thành] Kingdom Rush 5: Alliance TD VIỆT HÓA';
        desc.textContent = '• Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰';
        verCol.style.display = 'block';
        footer.textContent = 'Tạp Việt Hóa • Việt Hóa Mới';
      } else {
        embed.style.boxShadow = 'inset 4px 0 0 0 ' + cUpd;
        title.textContent = '[Cập Nhật] Kingdom Rush 5: Alliance TD VIỆT HÓA';
        desc.textContent = '• Đã cập nhật bản Việt hóa tương thích với phiên bản mới nhất trên Steam! 🔄\\n• Các bạn mở Tạp Việt Hóa Launcher để cập nhật và trải nghiệm nhé!';
        verCol.style.display = 'none';
        footer.textContent = 'Tạp Việt Hóa • Cập Nhật Việt Hóa Theo Phiên Bản Steam';
      }
    }

    function setWebPubType(type) {
      webPubType = type;
      document.getElementById('pubbtn-new').classList.toggle('active', type === 'new');
      document.getElementById('pubbtn-upd').classList.toggle('active', type === 'update');
      document.getElementById('pub-new-extras').classList.toggle('hidden', type !== 'new');
      document.getElementById('pub-steam-label').textContent =
        type === 'new'
          ? 'Đường dẫn Steam hoặc App ID'
          : 'Danh sách đường dẫn Steam (mỗi dòng 1 game, tối đa 10)';
    }

    async function submitWebPublish() {
      if (!activeGuildId) return;
      const steamText = document.getElementById('pub-steam').value.trim();
      if (!steamText) {
        showToast('Vui lòng nhập đường dẫn Steam.');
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
          }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          showToast('Đã đăng lên Discord thành công.');
          linkSpan.innerHTML = 'Đã đăng: <a class="link-muted" style="text-decoration:underline;" href="' + escapeHtml(data.messageUrl) + '" target="_blank" rel="noopener">Mở tin nhắn trên Discord ↗</a>';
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

    // Tự động làm mới trạng thái "Bot đã tham gia" ngay khi người dùng vừa bấm Thêm Bot ở tab bên cạnh rồi quay lại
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
