export interface StudioTemplateMeta {
  botName: string;
  botAvatar: string;
}

export function renderStudioBodyHtml(meta: StudioTemplateMeta): string {
  const { botName, botAvatar } = meta;

  const brandBadgeLg = botAvatar
    ? `<img src="${botAvatar}" alt="${botName}" class="brand-logo-lg" />`
    : `<div class="brand-logo-lg brand-fallback">TVH</div>`;

  const brandBadgeSm = botAvatar
    ? `<img src="${botAvatar}" alt="${botName}" class="brand-logo-sm" />`
    : `<div class="brand-logo-sm brand-fallback">TVH</div>`;

  const dcBotAv = botAvatar
    ? `<img class="dc-bot-av" src="${botAvatar}" alt="" />`
    : `<div class="dc-bot-av">TVH</div>`;

  const chevronSvg = `<svg class="select-chevron" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  return `
  <div id="toast-region" class="toast-region" role="region" aria-label="Thông báo hệ thống" aria-live="polite"></div>

  <!-- Trạng thái tải khởi động (Skeleton) -->
  <div id="view-loading" class="loading-shell">
    <div class="skeleton-stack" aria-busy="true" aria-label="Đang tải bảng điều khiển">
      <div class="skeleton-line" style="width: 45%; height: 22px;"></div>
      <div class="skeleton-card"></div>
      <div class="skeleton-line" style="width: 72%;"></div>
    </div>
  </div>

  <!-- MÀN HÌNH 1: ĐĂNG NHẬP -->
  <main id="view-login" class="login-shell hidden">
    <section class="login-panel" aria-labelledby="login-heading">
      <div class="login-brand-row">
        ${brandBadgeLg}
        <div>
          <div style="font-weight:800; font-size:1.05rem;">${botName}</div>
          <div style="color:var(--muted); font-size:0.82rem;">Vercel Studio Control Center</div>
        </div>
      </div>

      <h1 id="login-heading" class="login-title">Đăng nhập Quản trị Bot</h1>
      <p class="login-desc">
        Quản lý kênh đăng bản dịch, xem trước thẻ PNG thời gian thực, theo dõi tiến độ Việt hóa và giám sát hệ thống Hybrid trên một giao diện duy nhất.
      </p>

      <div id="login-error" class="banner banner-error hidden" role="alert"></div>

      <a href="/auth/discord" class="btn btn-discord btn-lg btn-block">
        <svg width="19" height="19" viewBox="0 0 127.14 96.36" fill="currentColor" aria-hidden="true">
          <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,91.08,65.69,84.69,65.69Z"/>
        </svg>
        <span>Tiếp tục với Discord</span>
      </a>

      <div class="login-divider">
        <button type="button" class="btn-link-subtle" onclick="toggleKeyLogin()">
          Hoặc đăng nhập bằng khóa quản trị (PUBLISHER_API_KEY)
        </button>
        <div id="key-login-box" class="input-group hidden">
          <label class="sr-only" for="txt-admin-key">Khóa quản trị PUBLISHER_API_KEY</label>
          <input id="txt-admin-key" type="password" class="mono" placeholder="Dán PUBLISHER_API_KEY..." onkeydown="if(event.key==='Enter') loginWithApiKey()" />
          <button id="btn-key-login" type="button" class="btn btn-primary" onclick="loginWithApiKey()">Đăng nhập</button>
        </div>
      </div>

      <p class="login-footnote">
        Phiên làm việc được ký mã hóa bảo mật và tự động duy trì trong 30 ngày.
      </p>
    </section>
  </main>

  <!-- KHUNG ĐÃ ĐĂNG NHẬP -->
  <div id="view-authed" class="hidden">
    <header class="topbar">
      <div class="topbar-left">
        <button id="btn-mobile-nav" type="button" class="mobile-nav-btn hidden" aria-label="Mở thanh điều hướng" onclick="toggleMobileSidebar()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke-linecap="round"/></svg>
        </button>

        <button type="button" class="brand-home-btn" onclick="showServersPicker()">
          ${brandBadgeSm}
          <span class="brand-name">${botName}</span>
        </button>

        <div id="crumb-guild" class="topbar-left hidden">
          <span class="crumb-sep">/</span>
          <div class="select-wrap">
            <label class="sr-only" for="guild-switcher">Chuyển máy chủ Discord</label>
            <select id="guild-switcher" class="guild-top-select" onchange="selectGuild(this.value)"></select>
            ${chevronSvg}
          </div>
        </div>
      </div>

      <div class="topbar-right">
        <span id="top-bot-pill" class="status-pill ok tabular">
          <span class="status-dot"></span>
          <span id="bot-tag-label">Đang kết nối</span>
        </span>
        <div class="user-chip">
          <span id="user-avatar-wrap"></span>
          <span id="user-name-label" class="user-name-text"></span>
        </div>
        <a href="/auth/logout" class="btn btn-ghost btn-sm">Đăng xuất</a>
      </div>
    </header>

    <!-- MÀN HÌNH 2: CHỌN MÁY CHỦ -->
    <main id="subview-servers" class="servers-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">Chọn máy chủ Discord</h1>
          <p class="page-sub">Chọn máy chủ để cấu hình kênh thông báo, đăng thẻ PNG trực tiếp hoặc quản lý tiến độ Việt hóa.</p>
        </div>
        <button type="button" class="btn btn-secondary" onclick="loadMe(true)">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
          <span>Làm mới</span>
        </button>
      </div>

      <div id="servers-list" class="servers-grid"></div>
    </main>

    <!-- MÀN HÌNH 3: KHÔNG GIAN QUẢN TRỊ MÁY CHỦ -->
    <div id="subview-guild" class="app-shell hidden">
      <div id="sidebar-backdrop" class="sidebar-backdrop" onclick="closeMobileSidebar()"></div>

      <aside id="studio-sidebar" class="sidebar" aria-label="Điều hướng quản trị">
        <nav class="nav-list">
          <button id="tbtn-overview" type="button" class="nav-item active" onclick="switchTab('overview')">
            <span class="nav-item-main">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>
              <span>Tổng quan & Hệ thống</span>
            </span>
          </button>

          <button id="tbtn-publish" type="button" class="nav-item" onclick="switchTab('publish')">
            <span class="nav-item-main">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4 20-7z"/></svg>
              <span>Đăng bài & Card Studio</span>
            </span>
          </button>

          <button id="tbtn-progress" type="button" class="nav-item" onclick="switchTab('progress')">
            <span class="nav-item-main">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20v-4"/></svg>
              <span>Tiến độ Việt hóa</span>
            </span>
            <span id="nav-progress-count" class="nav-count tabular">0</span>
          </button>

          <button id="tbtn-routing" type="button" class="nav-item" onclick="switchTab('routing')">
            <span class="nav-item-main">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18" stroke-linecap="round"/></svg>
              <span>Kênh & Kết nối</span>
            </span>
          </button>

          <button id="tbtn-moderation" type="button" class="nav-item" onclick="switchTab('moderation')">
            <span class="nav-item-main">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              <span>Chống spam & Donate</span>
            </span>
          </button>

          <button id="tbtn-logs" type="button" class="nav-item" onclick="switchTab('logs')">
            <span class="nav-item-main">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/></svg>
              <span>Nhật ký chặn spam</span>
            </span>
            <span id="nav-logs-count" class="nav-count tabular">0</span>
          </button>
        </nav>

        <div class="sidebar-footer">
          <button type="button" class="btn btn-secondary btn-sm btn-block" onclick="showServersPicker()">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
            <span>Đổi máy chủ khác</span>
          </button>
        </div>
      </aside>

      <main class="workspace">

        <!-- TAB 1: TỔNG QUAN & HỆ THỐNG HYBRID -->
        <section id="panel-overview">
          <div class="section-head">
            <div>
              <h1 class="section-title">Tổng quan & Hệ thống Hybrid</h1>
              <p class="section-desc">Giám sát đồng thời máy chủ Web/Xuất bản Vercel Fluid Compute, Bot trực 24/7 trên Render và kho cấu hình Cloudflare R2.</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button id="btn-sync-r2" type="button" class="btn btn-secondary btn-sm" onclick="loadHybridSystem(true)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
                <span>Đồng bộ lại R2</span>
              </button>
              <button type="button" class="btn btn-primary btn-sm" onclick="switchTab('publish')">Mở Card Studio</button>
            </div>
          </div>

          <div class="grid-3" style="margin-bottom:20px;">
            <article class="node-card">
              <div class="node-head">
                <span class="node-name">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3 22 20H2L12 3z"/></svg>
                  Vercel Web & API
                </span>
                <span id="sys-vercel-badge" class="status-pill">Đang kiểm tra</span>
              </div>
              <div class="node-metrics">
                <div>
                  <div class="metric-label">Chế độ chạy</div>
                  <div id="sys-vercel-runtime" class="metric-val mono">—</div>
                </div>
                <div>
                  <div class="metric-label">Bộ nhớ RAM</div>
                  <div id="sys-vercel-ram" class="metric-val mono tabular">—</div>
                </div>
                <div>
                  <div class="metric-label">Kết nối Discord</div>
                  <div id="sys-vercel-bot" class="metric-val">—</div>
                </div>
                <div>
                  <div class="metric-label">Vai trò</div>
                  <div class="metric-val">Web, OAuth2, PNG</div>
                </div>
              </div>
            </article>

            <article class="node-card">
              <div class="node-head">
                <span class="node-name">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="7" rx="2"/><rect x="2" y="13" width="20" height="7" rx="2"/><circle cx="6" cy="7.5" r="1" fill="currentColor"/><circle cx="6" cy="16.5" r="1" fill="currentColor"/></svg>
                  Render Bot 24/7
                </span>
                <span id="sys-render-badge" class="status-pill">Đang kiểm tra</span>
              </div>
              <div class="node-metrics">
                <div>
                  <div class="metric-label">Độ trễ phản hồi</div>
                  <div id="sys-render-latency" class="metric-val mono tabular">—</div>
                </div>
                <div>
                  <div class="metric-label">RAM / Hàng đợi</div>
                  <div id="sys-render-ram" class="metric-val mono tabular">—</div>
                </div>
                <div>
                  <div class="metric-label">WebSocket Gateway</div>
                  <div id="sys-render-ws" class="metric-val">—</div>
                </div>
                <div>
                  <div class="metric-label">Vai trò</div>
                  <div class="metric-val">Anti-Spam, Donate, Lệnh</div>
                </div>
              </div>
            </article>

            <article class="node-card">
              <div class="node-head">
                <span class="node-name">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/></svg>
                  Cloudflare R2
                </span>
                <span id="sys-r2-badge" class="status-pill">Đang kiểm tra</span>
              </div>
              <div class="node-metrics">
                <div>
                  <div class="metric-label">Máy chủ đang cấu hình</div>
                  <div id="sys-r2-guilds" class="metric-val mono tabular">—</div>
                </div>
                <div>
                  <div class="metric-label">Thẻ tiến độ (0–99%)</div>
                  <div id="sys-r2-progress" class="metric-val mono tabular">—</div>
                </div>
                <div>
                  <div class="metric-label">Đồng bộ gần nhất</div>
                  <div id="sys-r2-synced" class="metric-val tabular">—</div>
                </div>
                <div>
                  <div class="metric-label">Nhận bài Publisher</div>
                  <div id="sys-guild-pub" class="metric-val">—</div>
                </div>
              </div>
            </article>
          </div>

          <div class="panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Tóm tắt cấu hình máy chủ hiện tại</h2>
                <p class="panel-desc">Kiểm tra nhanh các kênh đã gắn và thao tác nhanh vào các khu vực làm việc chính.</p>
              </div>
            </div>
            <div id="overview-channel-summary" class="grid-2" style="margin-bottom:18px;"></div>
            <div class="quick-actions">
              <button type="button" class="btn btn-primary btn-sm" onclick="openStudioWithMode('new')">Đăng Việt hóa mới</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="openStudioWithMode('update')">Đăng Cập nhật Steam</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="openStudioWithMode('progress')">Tạo thẻ Tiến độ</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="openStudioWithMode('maintenance')">Gửi Thông báo Bảo trì</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="switchTab('progress')">Quản lý thẻ Tiến độ</button>
            </div>
          </div>
        </section>

        <!-- TAB 2: ĐĂNG BÀI & LIVE CARD STUDIO -->
        <section id="panel-publish" class="hidden">
          <div class="section-head">
            <div>
              <h1 class="section-title">Đăng bài & Live Card Studio</h1>
              <p class="section-desc">Soạn nội dung cho cả 4 loại thông báo và kiểm chứng chính xác ảnh PNG thật 1000×430 trước khi gửi lên Discord.</p>
            </div>
            <div class="segmented" role="tablist" aria-label="Loại thông báo">
              <button id="pub-mode-new" type="button" class="seg-btn active" onclick="setPubMode('new')">Việt hóa mới</button>
              <button id="pub-mode-update" type="button" class="seg-btn" onclick="setPubMode('update')">Cập nhật</button>
              <button id="pub-mode-progress" type="button" class="seg-btn" onclick="setPubMode('progress')">Tiến độ</button>
              <button id="pub-mode-maintenance" type="button" class="seg-btn" onclick="setPubMode('maintenance')">Bảo trì</button>
            </div>
          </div>

          <div class="studio-split">
            <div class="panel" style="margin-bottom:0;">
              <div id="pub-banner" class="banner hidden" role="status"></div>

              <!-- Nhóm trường cho Game (/new, /update, /tien-do) -->
              <div id="pub-game-fields">
                <div class="field">
                  <label class="field-label" for="p-steam">
                    <span id="p-steam-label">Link Steam hoặc mã App ID</span>
                    <span class="field-hint">Tự động lấy tên & ảnh bìa</span>
                  </label>
                  <div class="input-group">
                    <input id="p-steam" type="text" class="mono" placeholder="Link Steam hoặc App ID (VD: 974480)" oninput="scheduleLivePreview()" />
                    <button id="btn-steam-lookup" type="button" class="btn btn-secondary" onclick="lookupSteamForForm()">Lấy từ Steam</button>
                  </div>
                </div>

                <div id="p-steam-multi-wrap" class="field hidden">
                  <label class="field-label" for="p-steam-multi">
                    <span>Danh sách link Steam cập nhật (1–10 game, mỗi dòng hoặc cách nhau dấu phẩy)</span>
                  </label>
                  <textarea id="p-steam-multi" class="mono" placeholder="https://store.steampowered.com/app/3285880&#10;https://store.steampowered.com/app/974480" oninput="scheduleLivePreview()"></textarea>
                </div>

                <div class="grid-2" id="p-name-cover-row">
                  <div class="field">
                    <label class="field-label" for="p-gamename">Tên hiển thị game (tuỳ chọn)</label>
                    <input id="p-gamename" type="text" placeholder="Để trống nếu lấy theo Steam" oninput="scheduleLivePreview()" />
                  </div>
                  <div class="field">
                    <label class="field-label" for="p-cover">URL ảnh bìa (tuỳ chọn)</label>
                    <input id="p-cover" type="url" class="mono" placeholder="Tự lấy header.jpg từ Steam" oninput="scheduleLivePreview()" />
                  </div>
                </div>

                <div id="p-build-row" class="grid-2">
                  <div class="field">
                    <label class="field-label" for="p-build">Steam Build ID</label>
                    <input id="p-build" type="text" class="mono" placeholder="VD: 27153490" oninput="scheduleLivePreview()" />
                  </div>
                  <div class="field">
                    <label class="field-label" for="p-version">Phiên bản bản dịch</label>
                    <input id="p-version" type="text" class="mono" placeholder="VD: v1.0.0" oninput="scheduleLivePreview()" />
                  </div>
                </div>

                <div id="p-progress-row" class="hidden">
                  <div class="field">
                    <label class="field-label" for="p-progress">
                      <span>Tiến độ hoàn thiện (0–99%)</span>
                      <span class="field-hint">Kéo thanh để xem thẻ PNG cập nhật ngay</span>
                    </label>
                    <div class="range-row">
                      <input id="p-progress" type="range" min="0" max="99" value="60" oninput="onStudioProgressSlide(this.value)" />
                      <span id="p-progress-val" class="range-value mono tabular">60%</span>
                    </div>
                  </div>
                  <div class="field">
                    <label class="field-label" for="p-expected">Dự kiến ra mắt</label>
                    <input id="p-expected" type="text" placeholder="VD: Tháng 12/2026 hoặc Cuối tuần này" oninput="scheduleLivePreview()" />
                  </div>
                </div>

                <div id="p-weburl-wrap" class="field">
                  <label class="field-label" for="p-weburl">Link trang game riêng (tuỳ chọn)</label>
                  <input id="p-weburl" type="url" class="mono" placeholder="Mặc định dùng link Thư viện game của máy chủ" />
                </div>

                <div class="field">
                  <label class="field-label" for="p-notes">
                    <span id="p-notes-label">Ghi chú / Mô tả ngắn hiển thị trên thẻ</span>
                  </label>
                  <textarea id="p-notes" placeholder="VD: Đã dịch trọn vẹn cốt truyện chính, DLC và giao diện menu..." oninput="scheduleLivePreview()"></textarea>
                </div>
              </div>

              <!-- Nhóm trường cho Bảo trì (/bao-tri) -->
              <div id="pub-maint-fields" class="hidden">
                <div class="field">
                  <label class="field-label" for="m-title">Tiêu đề hệ thống bảo trì</label>
                  <input id="m-title" type="text" value="Tạp Việt Hóa Launcher" oninput="scheduleLivePreview()" />
                </div>
                <div class="field">
                  <label class="field-label" for="m-subtitle">Tiêu đề phụ nổi bật</label>
                  <input id="m-subtitle" type="text" value="Đang bảo trì hệ thống" oninput="scheduleLivePreview()" />
                </div>
                <div class="field">
                  <label class="field-label" for="m-desc">Nội dung thông báo</label>
                  <textarea id="m-desc" oninput="scheduleLivePreview()">Nhằm mang đến trải nghiệm tốt hơn, chúng tôi sẽ bảo trì hệ thống Tạp Việt Hóa Launcher.</textarea>
                </div>
                <div class="grid-2">
                  <div class="field">
                    <label class="field-label" for="m-start">Thời gian bắt đầu</label>
                    <input id="m-start" type="text" class="mono" value="22:00" oninput="scheduleLivePreview()" />
                  </div>
                  <div class="field">
                    <label class="field-label" for="m-end">Dự kiến hoàn tất</label>
                    <input id="m-end" type="text" class="mono" value="23:00" oninput="scheduleLivePreview()" />
                  </div>
                </div>
              </div>

              <div class="split-row" style="padding-top:14px; border-top:1px solid var(--border);">
                <div>
                  <div style="font-weight:600; font-size:0.9rem;">Đính kèm @everyone cho bài đăng này</div>
                  <div class="field-hint">Tắt nếu bạn chỉ muốn đăng thông báo nhẹ hoặc gửi thử nghiệm.</div>
                </div>
                <label class="switch">
                  <input id="p-ping" type="checkbox" onchange="updateStudioPreviewChrome()" />
                  <span class="switch-track"></span>
                </label>
              </div>

              <div class="panel-footer">
                <button id="btn-render-preview" type="button" class="btn btn-secondary" onclick="renderLiveStudioPreview(true)">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>
                  <span>Vẽ lại ảnh xem trước</span>
                </button>
                <button id="btn-pub-submit" type="button" class="btn btn-primary" onclick="submitManualPublish()">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4 20-7z"/></svg>
                  <span>Đăng lên Discord</span>
                </button>
              </div>
            </div>

            <!-- Cột phải: Live Card Studio Preview -->
            <div class="studio-preview-sticky">
              <div class="panel" style="margin-bottom:0;">
                <div class="panel-head">
                  <div>
                    <h2 class="panel-title">Xem trước thẻ PNG thật</h2>
                    <p id="studio-preview-meta" class="panel-desc tabular">Đang hiển thị bản vẽ trực tiếp từ máy chủ Vercel (1000×430)</p>
                  </div>
                  <span id="studio-preview-latency" class="tag mono tabular">Sẵn sàng</span>
                </div>

                <div class="dc-surface">
                  <div class="dc-msg-head">
                    ${dcBotAv}
                    <span style="color:#f2f3f5; font-weight:700; font-size:0.9rem;">${botName}</span>
                    <span class="dc-app-badge">APP</span>
                    <span class="tabular" style="color:#949ba4; font-size:0.76rem;">Hôm nay</span>
                  </div>
                  <div id="studio-pv-ping" class="dc-ping hidden">@everyone</div>
                  <div class="dc-card-frame">
                    <img id="studio-pv-img" src="/api/preview/card?type=new" alt="Xem trước thẻ PNG Tạp Việt Hóa" />
                    <div id="studio-pv-loading" class="dc-card-loading hidden">Đang vẽ ảnh PNG thật...</div>
                  </div>
                  <div id="studio-pv-btns" class="dc-btns"></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- TAB 3: QUẢN LÝ TIẾN ĐỘ VIỆT HÓA -->
        <section id="panel-progress" class="hidden">
          <div class="section-head">
            <div>
              <h1 class="section-title">Quản lý thẻ Tiến độ Việt hóa</h1>
              <p class="section-desc">Kéo thanh % để cập nhật đè ngay lên tin nhắn Discord hiện tại hoặc xóa thẻ khi dự án tạm dừng. Khi bạn xuất bản game bằng /new hoặc Publisher, thẻ tương ứng sẽ tự động chuyển sang 100%.</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" onclick="openStudioWithMode('progress')">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>
              <span>Tạo thẻ tiến độ mới</span>
            </button>
          </div>

          <div id="progress-manager-list" class="progress-list"></div>
        </section>

        <!-- TAB 4: KÊNH THÔNG BÁO & KẾT NỐI -->
        <section id="panel-routing" class="hidden">
          <div class="section-head">
            <div>
              <h1 class="section-title">Kênh thông báo & Kết nối Publisher</h1>
              <p class="section-desc">Cấu hình kênh nhận bài tự động từ Team102_Publisher.exe và đường dẫn nút bấm mặc định.</p>
            </div>
          </div>

          <div class="routing-split">
            <div>
              <div class="panel split-row">
                <div>
                  <h2 class="panel-title">Nhận bài tự động từ Team102_Publisher.exe</h2>
                  <p class="panel-desc">Khi bật, mọi bản dịch hoặc tiến độ xuất bản từ phần mềm máy tính sẽ tự gửi vào các kênh bên dưới.</p>
                </div>
                <label class="switch">
                  <input id="f-default-pub" type="checkbox" />
                  <span class="switch-track"></span>
                </label>
              </div>

              <div class="panel">
                <h2 class="panel-title" style="margin-bottom:14px;">Kênh đăng bài Discord</h2>
                <div class="grid-2">
                  <div class="field">
                    <label class="field-label" for="f-new-ch">Kênh Việt hóa mới (/new)</label>
                    <div class="select-wrap">
                      <select id="f-new-ch"></select>
                      ${chevronSvg}
                    </div>
                  </div>
                  <div class="field">
                    <label class="field-label" for="f-upd-ch">Kênh Cập nhật Steam (/update)</label>
                    <div class="select-wrap">
                      <select id="f-upd-ch"></select>
                      ${chevronSvg}
                    </div>
                  </div>
                </div>
                <div class="field" style="margin-top:6px;">
                  <label class="field-label" for="f-prog-ch">Kênh Tiến độ Việt hóa (/tien-do)</label>
                  <div class="select-wrap">
                    <select id="f-prog-ch"></select>
                    ${chevronSvg}
                  </div>
                </div>

                <div class="split-row" style="margin-top:16px; padding-top:16px; border-top:1px solid var(--border);">
                  <div>
                    <div style="font-weight:600; font-size:0.92rem;">Tự động đính kèm @everyone mặc định</div>
                    <p class="panel-desc">Áp dụng cho thông báo Việt hóa mới và Cập nhật gửi tự động.</p>
                  </div>
                  <label class="switch">
                    <input id="f-ping" type="checkbox" onchange="updateRoutingPreview()" />
                    <span class="switch-track"></span>
                  </label>
                </div>
              </div>

              <div class="panel">
                <h2 class="panel-title" style="margin-bottom:14px;">Đường dẫn nút bấm & Màu Embed dự phòng</h2>
                <div class="grid-2">
                  <div class="field">
                    <label class="field-label" for="f-launcher-url">Link nút Tải Launcher</label>
                    <input id="f-launcher-url" type="url" class="mono" />
                  </div>
                  <div class="field">
                    <label class="field-label" for="f-library-url">Link nút Trang Web</label>
                    <input id="f-library-url" type="url" class="mono" />
                  </div>
                </div>

                <div class="grid-3" style="margin-top:8px;">
                  <div class="field">
                    <label class="field-label" for="f-clr-new">Màu /new</label>
                    <div class="input-group">
                      <input id="f-clr-new" type="color" oninput="syncColorHex('new')" />
                      <input id="f-clr-new-hex" type="text" readonly class="mono tabular" />
                    </div>
                  </div>
                  <div class="field">
                    <label class="field-label" for="f-clr-upd">Màu /update</label>
                    <div class="input-group">
                      <input id="f-clr-upd" type="color" oninput="syncColorHex('upd')" />
                      <input id="f-clr-upd-hex" type="text" readonly class="mono tabular" />
                    </div>
                  </div>
                  <div class="field">
                    <label class="field-label" for="f-clr-prog">Màu /tien-do</label>
                    <div class="input-group">
                      <input id="f-clr-prog" type="color" oninput="syncColorHex('prog')" />
                      <input id="f-clr-prog-hex" type="text" readonly class="mono tabular" />
                    </div>
                  </div>
                </div>

                <div class="panel-footer">
                  <span class="field-hint">Lưu ngay lên Cloudflare R2 — Bot Render tự đồng bộ nóng trong ≤ 60 giây.</span>
                  <button type="button" class="btn btn-primary" onclick="saveCurrentGuildSettings(this)">Lưu cấu hình kênh</button>
                </div>
              </div>
            </div>

            <div class="studio-preview-sticky">
              <div class="panel">
                <div class="panel-head">
                  <h2 class="panel-title">Thư viện 4 mẫu thẻ chuẩn</h2>
                  <div class="segmented">
                    <button id="rpv-new" type="button" class="seg-btn active" onclick="setRoutingSample('new')">/new</button>
                    <button id="rpv-update" type="button" class="seg-btn" onclick="setRoutingSample('update')">/update</button>
                    <button id="rpv-progress" type="button" class="seg-btn" onclick="setRoutingSample('progress')">/tien-do</button>
                    <button id="rpv-maintenance" type="button" class="seg-btn" onclick="setRoutingSample('maintenance')">/bao-tri</button>
                  </div>
                </div>
                <div class="dc-surface">
                  <div class="dc-msg-head">
                    ${dcBotAv}
                    <span style="color:#f2f3f5; font-weight:700; font-size:0.9rem;">${botName}</span>
                    <span class="dc-app-badge">APP</span>
                  </div>
                  <div id="rpv-ping" class="dc-ping">@everyone</div>
                  <div class="dc-card-frame">
                    <img id="rpv-img" src="/api/preview/card?type=new" alt="Mẫu thẻ Discord chuẩn" />
                  </div>
                  <div id="rpv-btns" class="dc-btns"></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- TAB 5: CHỐNG SPAM & DUYỆT DONATE -->
        <section id="panel-moderation" class="hidden" style="max-width: 860px;">
          <div class="section-head">
            <div>
              <h1 class="section-title">Chống spam đa kênh & Duyệt Donate</h1>
              <p class="section-desc">Các thiết lập này chạy trực tiếp trên Bot WebSocket 24/7 tại Render và tự đồng bộ qua Cloudflare R2.</p>
            </div>
          </div>

          <div class="panel">
            <div class="split-row" style="margin-bottom:18px; padding-bottom:16px; border-bottom:1px solid var(--border);">
              <div>
                <h2 class="panel-title">Bảo vệ chống spam đa kênh (Tài khoản bị hack)</h2>
                <p class="panel-desc">Tự xóa sạch tin nhắn spam rải rác, gửi DM cảnh báo đổi mật khẩu và ghi biên bản về Mod Log (không tự động Kick thành viên).</p>
              </div>
              <label class="switch">
                <input id="f-antispam-on" type="checkbox" />
                <span class="switch-track"></span>
              </label>
            </div>

            <div class="grid-3">
              <div class="field">
                <label class="field-label" for="f-modlog-ch">Kênh Mod Log báo cáo</label>
                <div class="select-wrap">
                  <select id="f-modlog-ch"></select>
                  ${chevronSvg}
                </div>
              </div>
              <div class="field">
                <label class="field-label" for="f-spam-thresh">Số kênh tối thiểu</label>
                <input id="f-spam-thresh" type="number" min="2" max="15" class="mono tabular" />
              </div>
              <div class="field">
                <label class="field-label" for="f-spam-win">Khung thời gian (giây)</label>
                <input id="f-spam-win" type="number" min="3" max="180" class="mono tabular" />
              </div>
            </div>

            <div style="margin-top:16px;">
              <div class="field-label">Các vai trò (Role) miễn kiểm tra spam</div>
              <p class="panel-desc">Quản trị viên và Điều hành viên luôn được miễn mặc định.</p>
              <div id="f-exempt-roles" class="chips"></div>
            </div>
          </div>

          <div class="panel">
            <h2 class="panel-title">Duyệt Donate ẩn & Cấp Role Dân ủng hộ</h2>
            <p class="panel-desc" style="margin-bottom:16px;">
              Khi thành viên gửi ảnh chuyển khoản vào kênh bên dưới, Bot gửi riêng thẻ duyệt vào DM của bạn (giữ kênh sạch sẽ 100%) và cấp Role tự động khi bạn bấm Duyệt.
            </p>

            <div id="donate-ch-missing" class="banner banner-warn hidden">
              Kênh Check-donate đã lưu trước đó không còn tồn tại trên Discord. Hãy chọn kênh mới bên dưới rồi bấm Lưu.
            </div>

            <div class="grid-2">
              <div class="field">
                <label class="field-label" for="f-donate-ch">Kênh thành viên gửi ảnh Donate</label>
                <div class="select-wrap">
                  <select id="f-donate-ch"></select>
                  ${chevronSvg}
                </div>
              </div>
              <div class="field">
                <label class="field-label" for="f-donate-role">Vai trò (Role) cấp khi duyệt</label>
                <div class="select-wrap">
                  <select id="f-donate-role"></select>
                  ${chevronSvg}
                </div>
              </div>
            </div>

            <div class="panel-footer">
              <span class="field-hint">Lưu đồng thời cả cấu hình Chống spam và Duyệt Donate lên Cloudflare R2.</span>
              <button type="button" class="btn btn-primary" onclick="saveCurrentGuildSettings(this)">Lưu cấu hình bảo vệ & Donate</button>
            </div>
          </div>
        </section>

        <!-- TAB 6: NHẬT KÝ CHẶN SPAM -->
        <section id="panel-logs" class="hidden">
          <div class="section-head">
            <div>
              <h1 class="section-title">Nhật ký chặn spam</h1>
              <p class="section-desc">Lịch sử xử lý tự động các trường hợp rải tin nhắn spam nhiều kênh gần nhất trên máy chủ này.</p>
            </div>
            <div style="width: min(280px, 100%);">
              <label class="sr-only" for="logs-search">Tìm trong nhật ký chặn spam</label>
              <input id="logs-search" type="search" placeholder="Lọc theo tên hoặc User ID..." oninput="renderIncidentsTable()" />
            </div>
          </div>

          <div id="logs-table-container"></div>
        </section>

      </main>
    </div>
  </div>

  <!-- HỘP THOẠI XÁC NHẬN XÓA (NATIVE <dialog>) -->
  <dialog id="confirm-dialog" class="studio-dialog" closedby="any" aria-labelledby="confirm-dialog-title">
    <h1 id="confirm-dialog-title" class="dialog-title">Xác nhận xóa thẻ tiến độ</h1>
    <p id="confirm-dialog-body" class="dialog-body"></p>
    <form method="dialog" class="dialog-actions">
      <button type="submit" value="cancel" class="btn btn-secondary" autofocus>Hủy bỏ</button>
      <button type="submit" value="confirm" class="btn btn-danger">Xóa thẻ</button>
    </form>
  </dialog>
`;
}
