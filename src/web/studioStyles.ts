export const STUDIO_STYLES = `
:root {
  color-scheme: dark;
  --bg-canvas: #0b0d13;
  --bg-chrome: #10131c;
  --bg-surface: #141824;
  --bg-elevated: #1a1f2e;
  --bg-input: #0e111a;
  --border: #232839;
  --border-strong: #343c54;
  --brand: #ea4828;
  --brand-hover: #f35839;
  --brand-soft: rgba(234, 72, 40, 0.13);
  --brand-border: rgba(234, 72, 40, 0.42);
  --fg: #f3f4f8;
  --fg-secondary: #bcc3d4;
  --muted: #8a93aa;
  --discord: #5865f2;
  --discord-hover: #4752c4;
  --ok: #10b981;
  --ok-soft: rgba(16, 185, 129, 0.12);
  --ok-border: rgba(16, 185, 129, 0.32);
  --warn: #f59e0b;
  --warn-soft: rgba(245, 158, 11, 0.12);
  --warn-border: rgba(245, 158, 11, 0.34);
  --danger: #ef4444;
  --danger-soft: rgba(239, 68, 68, 0.12);
  --danger-border: rgba(239, 68, 68, 0.36);
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 14px;
  --topbar-h: 60px;
  --sidebar-w: 256px;
}

*, *::before, *::after { box-sizing: border-box; }

html, body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  background: var(--bg-canvas);
  color: var(--fg);
  font-family: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 14.5px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
  accent-color: var(--brand);
  caret-color: var(--brand);
}

::selection { background: var(--brand); color: #ffffff; }

a {
  color: var(--fg);
  text-underline-offset: 3px;
}

button, input, select, textarea {
  font-family: inherit;
  font-size: inherit;
  color: inherit;
}

:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

.hidden { display: none !important; }
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.mono { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace; }
.tabular { font-variant-numeric: tabular-nums; }

::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: var(--bg-canvas); }
::-webkit-scrollbar-thumb { background: #262c3e; border-radius: 999px; }
::-webkit-scrollbar-thumb:hover { background: #3b445e; }

/* Brand marks */
.brand-logo-lg {
  width: 52px;
  height: 52px;
  border-radius: 12px;
  object-fit: cover;
  border: 1px solid var(--border-strong);
  display: block;
}
.brand-logo-sm {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
  display: block;
}
.brand-fallback {
  background: var(--brand-soft);
  color: var(--brand);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 13px;
}

/* Loading skeleton */
.loading-shell {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.skeleton-stack {
  width: 100%;
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.skeleton-line {
  height: 16px;
  border-radius: 6px;
  background: linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.4s infinite linear;
}
.skeleton-card {
  height: 112px;
  border-radius: var(--radius-md);
  background: linear-gradient(90deg, var(--bg-surface) 25%, var(--bg-elevated) 50%, var(--bg-surface) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.4s infinite linear;
  border: 1px solid var(--border);
}
@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* Login View */
.login-shell {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.login-panel {
  width: 100%;
  max-width: 440px;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 36px 32px;
}
.login-brand-row {
  display: flex;
  align-items: center;
  gap: 14px;
}
.login-title {
  margin: 22px 0 8px;
  font-size: 1.45rem;
  font-weight: 800;
  letter-spacing: -0.025em;
  line-height: 1.25;
}
.login-desc {
  margin: 0 0 24px;
  color: var(--fg-secondary);
  font-size: 0.94rem;
  max-width: 65ch;
}
.login-divider {
  margin: 20px 0 14px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.login-footnote {
  margin-top: 18px;
  font-size: 0.82rem;
  color: var(--muted);
}

/* Banners & Alerts */
.banner {
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  font-size: 0.9rem;
  line-height: 1.5;
  margin-bottom: 18px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--fg-secondary);
}
.banner-error {
  border-color: var(--danger-border);
  background: var(--danger-soft);
  color: #fecaca;
}
.banner-warn {
  border-color: var(--warn-border);
  background: var(--warn-soft);
  color: #fde68a;
}
.banner-ok {
  border-color: var(--ok-border);
  background: var(--ok-soft);
  color: #a7f3d0;
}

/* Buttons */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 38px;
  padding: 0 15px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, opacity 150ms ease;
}
.btn:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}
.btn-sm {
  height: 32px;
  padding: 0 11px;
  font-size: 0.83rem;
}
.btn-lg {
  height: 44px;
  padding: 0 18px;
  font-size: 0.95rem;
}
.btn-block { width: 100%; }

.btn-primary {
  background: var(--brand);
  color: #ffffff;
}
.btn-primary:hover:not(:disabled) { background: var(--brand-hover); }

.btn-discord {
  background: var(--discord);
  color: #ffffff;
}
.btn-discord:hover:not(:disabled) { background: var(--discord-hover); }

.btn-secondary {
  background: var(--bg-elevated);
  border-color: var(--border-strong);
  color: var(--fg);
}
.btn-secondary:hover:not(:disabled) {
  background: #23293d;
  border-color: #46506e;
}

.btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--fg-secondary);
}
.btn-ghost:hover:not(:disabled) {
  background: var(--bg-elevated);
  color: var(--fg);
}

.btn-danger {
  background: var(--danger-soft);
  border-color: var(--danger-border);
  color: #fecaca;
}
.btn-danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.22);
  color: #ffffff;
}

.btn-link-subtle {
  background: none;
  border: 0;
  padding: 0;
  color: var(--muted);
  font-size: 0.85rem;
  cursor: pointer;
  text-decoration: underline;
  text-align: left;
}
.btn-link-subtle:hover { color: var(--fg); }

/* Topbar */
.topbar {
  height: var(--topbar-h);
  background: var(--bg-chrome);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 20px;
  position: sticky;
  top: 0;
  z-index: 40;
}
.topbar-left, .topbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.mobile-nav-btn {
  display: none;
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--fg);
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.brand-home-btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  background: none;
  border: 0;
  padding: 4px 6px 4px 0;
  color: var(--fg);
  cursor: pointer;
  border-radius: var(--radius-sm);
}
.brand-home-btn:hover { color: #ffffff; }
.brand-name {
  font-weight: 800;
  font-size: 0.98rem;
  letter-spacing: -0.015em;
  white-space: nowrap;
}
.crumb-sep {
  color: var(--border-strong);
  user-select: none;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  border: 1px solid var(--border);
  background: var(--bg-surface);
  color: var(--fg-secondary);
  white-space: nowrap;
}
.status-pill.ok {
  border-color: var(--ok-border);
  background: var(--ok-soft);
  color: #6ee7b7;
}
.status-pill.warn {
  border-color: var(--warn-border);
  background: var(--warn-soft);
  color: #fcd34d;
}
.status-pill.err {
  border-color: var(--danger-border);
  background: var(--danger-soft);
  color: #fca5a5;
}
.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}

.user-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 3px 10px 3px 4px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-surface);
  font-size: 0.84rem;
  font-weight: 600;
  max-width: 190px;
}
.user-avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--bg-elevated);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
}
.user-name-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Server Picker */
.servers-container {
  max-width: 1020px;
  margin: 0 auto;
  padding: 36px 24px 64px;
}
.page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
}
.page-title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: -0.025em;
  line-height: 1.25;
}
.page-sub {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 0.92rem;
  max-width: 68ch;
}
.servers-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}
.server-card {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  transition: border-color 150ms ease, background-color 150ms ease;
}
.server-card:hover {
  border-color: var(--border-strong);
  background: #171c29;
}
.server-head {
  display: flex;
  align-items: center;
  gap: 14px;
}
.server-icon {
  width: 46px;
  height: 46px;
  border-radius: 12px;
  object-fit: cover;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  color: var(--fg-secondary);
  flex-shrink: 0;
}
.server-name {
  font-weight: 700;
  font-size: 1rem;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.server-id {
  font-size: 0.78rem;
  color: var(--muted);
  margin-top: 2px;
}
.server-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* Badges */
.tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 600;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--fg-secondary);
}
.tag-brand {
  border-color: var(--brand-border);
  background: var(--brand-soft);
  color: #ff9c87;
}
.tag-ok {
  border-color: var(--ok-border);
  background: var(--ok-soft);
  color: #6ee7b7;
}
.tag-warn {
  border-color: var(--warn-border);
  background: var(--warn-soft);
  color: #fcd34d;
}
.tag-err {
  border-color: var(--danger-border);
  background: var(--danger-soft);
  color: #fca5a5;
}

/* Main App Shell */
.app-shell {
  display: flex;
  min-height: calc(100vh - var(--topbar-h));
}
.sidebar {
  width: var(--sidebar-w);
  flex-shrink: 0;
  background: var(--bg-chrome);
  border-right: 1px solid var(--border);
  padding: 18px 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  position: sticky;
  top: var(--topbar-h);
  height: calc(100vh - var(--topbar-h));
  overflow-y: auto;
}
.sidebar-backdrop {
  display: none;
  position: fixed;
  inset: var(--topbar-h) 0 0 0;
  background: rgba(5, 7, 11, 0.72);
  z-index: 35;
}
.nav-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.nav-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--fg-secondary);
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}
.nav-item-main {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.nav-item svg { flex-shrink: 0; color: var(--muted); }
.nav-item:hover {
  background: var(--bg-surface);
  color: var(--fg);
}
.nav-item:hover svg { color: var(--fg-secondary); }
.nav-item.active {
  background: var(--brand-soft);
  border-color: var(--brand-border);
  color: #ffffff;
  font-weight: 600;
}
.nav-item.active svg { color: var(--brand); }
.nav-count {
  font-size: 0.75rem;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--bg-elevated);
  color: var(--fg-secondary);
  font-weight: 600;
}
.nav-item.active .nav-count {
  background: rgba(234, 72, 40, 0.25);
  color: #ffd3ca;
}

.sidebar-footer {
  padding-top: 14px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.workspace {
  flex: 1;
  min-width: 0;
  padding: 28px 32px 64px;
  max-width: 1360px;
}

/* Section Headers & Panels */
.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 22px;
}
.section-title {
  margin: 0;
  font-size: 1.3rem;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.section-desc {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 0.9rem;
  max-width: 72ch;
}

.panel {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 20px 22px;
  margin-bottom: 18px;
}
.panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.panel-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.panel-desc {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 0.87rem;
  max-width: 68ch;
}
.panel-footer {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

/* Grids */
.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.studio-split {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  gap: 20px;
  align-items: start;
}
.routing-split {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  gap: 20px;
  align-items: start;
}

/* Hybrid Health Cards */
.node-card {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.node-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.node-name {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-weight: 700;
  font-size: 0.96rem;
}
.node-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}
.metric-label {
  font-size: 0.76rem;
  color: var(--muted);
}
.metric-val {
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--fg);
  margin-top: 2px;
}
.quick-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

/* Forms */
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
}
.field:last-child { margin-bottom: 0; }
.field-label {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--fg-secondary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.field-hint {
  font-size: 0.78rem;
  color: var(--muted);
}
input[type="text"],
input[type="url"],
input[type="number"],
input[type="password"],
input[type="search"],
select,
textarea {
  width: 100%;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  color: var(--fg);
  transition: border-color 140ms ease, background-color 140ms ease;
}
input[type="text"]:hover,
input[type="url"]:hover,
input[type="number"]:hover,
input[type="password"]:hover,
input[type="search"]:hover,
select:hover,
textarea:hover {
  border-color: var(--border-strong);
}
input:focus, select:focus, textarea:focus {
  border-color: var(--brand);
  outline: none;
}
textarea {
  resize: vertical;
  min-height: 82px;
  line-height: 1.5;
}
input::placeholder, textarea::placeholder {
  color: #6b748c;
}
input[type="color"] {
  width: 40px;
  height: 36px;
  padding: 2px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-input);
  cursor: pointer;
}
.input-group {
  display: flex;
  gap: 8px;
  align-items: stretch;
}
.input-group > input { flex: 1; min-width: 0; }

.select-wrap {
  position: relative;
}
.select-wrap select {
  -webkit-appearance: none;
  -moz-appearance: none;
  appearance: none;
  background-image: none;
  padding-right: 34px;
  cursor: pointer;
}
.select-wrap .select-chevron {
  position: absolute;
  right: 11px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
  color: var(--muted);
}
.guild-top-select {
  height: 34px;
  padding: 0 30px 0 11px !important;
  font-size: 0.88rem;
  font-weight: 600;
  min-width: 170px;
  max-width: 240px;
}

/* Range slider with progressive fallback */
.range-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.range-row input[type="range"] {
  flex: 1;
  cursor: pointer;
  height: 24px;
}
.range-value {
  min-width: 54px;
  text-align: right;
  font-weight: 800;
  font-size: 1rem;
  color: var(--brand);
}
@supports not (accent-color: #ea4828) {
  input[type="range"] {
    -webkit-appearance: none;
    appearance: none;
    background: transparent;
  }
  input[type="range"]::-webkit-slider-runnable-track {
    height: 6px;
    border-radius: 999px;
    background: var(--border-strong);
  }
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--brand);
    margin-top: -5px;
  }
}

/* Switch toggle */
.split-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.switch {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
  flex-shrink: 0;
}
.switch input {
  opacity: 0;
  width: 0;
  height: 0;
  position: absolute;
}
.switch-track {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: #272d40;
  border: 1px solid var(--border-strong);
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease;
}
.switch-track::after {
  content: "";
  position: absolute;
  width: 18px;
  height: 18px;
  left: 2px;
  top: 2px;
  border-radius: 50%;
  background: #ffffff;
  transition: transform 150ms ease;
}
.switch input:checked + .switch-track {
  background: var(--brand);
  border-color: var(--brand);
}
.switch input:checked + .switch-track::after {
  transform: translateX(20px);
}
.switch input:focus-visible + .switch-track {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

/* Segmented control */
.segmented {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  border-radius: var(--radius-sm);
  background: var(--bg-input);
  border: 1px solid var(--border);
}
.seg-btn {
  border: 0;
  background: transparent;
  color: var(--muted);
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.seg-btn:hover { color: var(--fg); }
.seg-btn.active {
  background: var(--bg-elevated);
  color: #ffffff;
}

/* Live Card Studio Preview (Discord Surface) */
.studio-preview-sticky {
  position: sticky;
  top: calc(var(--topbar-h) + 20px);
}
.dc-surface {
  background: #313338;
  border: 1px solid #3f4249;
  border-radius: var(--radius-md);
  padding: 16px;
}
.dc-msg-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.dc-bot-av {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--brand);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 800;
}
.dc-app-badge {
  background: #5865f2;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 3px;
}
.dc-ping {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(88, 101, 242, 0.25);
  color: #c9cdfb;
  font-size: 0.84rem;
  font-weight: 600;
  margin-bottom: 8px;
}
.dc-card-frame {
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  background: #0b0e16;
  border: 1px solid rgba(255, 255, 255, 0.08);
  aspect-ratio: 1000 / 430;
}
.dc-card-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.dc-card-loading {
  position: absolute;
  inset: 0;
  background: rgba(11, 13, 19, 0.65);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.85rem;
  font-weight: 600;
  color: #ffffff;
}
.dc-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.dc-btn-mock {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 4px;
  background: #4e5058;
  color: #f2f3f5;
  font-size: 0.82rem;
  font-weight: 600;
}

/* Progress Cards Manager */
.progress-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.progress-row {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 16px 18px;
  display: grid;
  grid-template-columns: 148px minmax(0, 1fr) auto;
  gap: 16px;
  align-items: center;
}
.progress-cover {
  width: 148px;
  aspect-ratio: 460 / 215;
  border-radius: 8px;
  object-fit: cover;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  display: block;
}
.progress-cover-placeholder {
  width: 148px;
  aspect-ratio: 460 / 215;
  border-radius: 8px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  font-size: 0.78rem;
  font-weight: 600;
}
.progress-meta-title {
  font-weight: 700;
  font-size: 0.98rem;
  margin: 0;
}
.progress-meta-sub {
  font-size: 0.8rem;
  color: var(--muted);
  margin-top: 2px;
}
.progress-controls {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
}
.progress-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: stretch;
  min-width: 128px;
}

/* Role chips */
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  font-size: 0.84rem;
  cursor: pointer;
  user-select: none;
  transition: border-color 140ms ease, background-color 140ms ease;
}
.chip:hover { border-color: var(--border-strong); }
.chip input { margin: 0; }
.chip.checked {
  border-color: var(--brand-border);
  background: var(--brand-soft);
  color: #ffffff;
}

/* Tables */
.table-wrap {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 0.88rem;
}
th {
  padding: 12px 16px;
  background: var(--bg-chrome);
  border-bottom: 1px solid var(--border);
  color: var(--muted);
  font-size: 0.79rem;
  font-weight: 600;
  white-space: nowrap;
}
td {
  padding: 13px 16px;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}
tr:last-child td { border-bottom: 0; }

/* Empty state */
.empty-state {
  text-align: center;
  padding: 44px 24px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
}
.empty-state h3 {
  margin: 12px 0 6px;
  font-size: 1rem;
  font-weight: 700;
}
.empty-state p {
  margin: 0 auto 18px;
  color: var(--muted);
  font-size: 0.88rem;
  max-width: 48ch;
}

/* Native Modal Dialog */
dialog.studio-dialog {
  background: var(--bg-surface);
  color: var(--fg);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  padding: 24px;
  width: min(440px, calc(100vw - 32px));
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6);
}
dialog.studio-dialog:modal {
  overscroll-behavior: contain;
}
dialog.studio-dialog::backdrop {
  background: rgba(5, 7, 11, 0.76);
  overflow: hidden;
  overscroll-behavior: contain;
}
.dialog-title {
  margin: 0 0 8px;
  font-size: 1.08rem;
  font-weight: 800;
}
.dialog-body {
  margin: 0 0 20px;
  color: var(--fg-secondary);
  font-size: 0.9rem;
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

/* Accessible Toast Region */
.toast-region {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 90;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: min(390px, calc(100vw - 32px));
}
.toast-item {
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  color: var(--fg);
  border-radius: var(--radius-sm);
  padding: 11px 14px;
  font-size: 0.88rem;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);
}
.toast-item.ok { border-color: var(--ok-border); }
.toast-item.err { border-color: var(--danger-border); color: #fecaca; }
.toast-close {
  background: none;
  border: 0;
  color: var(--muted);
  cursor: pointer;
  padding: 2px;
  display: inline-flex;
  border-radius: 4px;
}
.toast-close:hover { color: var(--fg); }

/* Responsive */
@media (max-width: 1080px) {
  .studio-split, .routing-split {
    grid-template-columns: 1fr;
  }
  .studio-preview-sticky { position: static; }
  .grid-3 { grid-template-columns: 1fr; }
}

@media (max-width: 860px) {
  .mobile-nav-btn { display: inline-flex; }
  .sidebar {
    position: fixed;
    left: 0;
    top: var(--topbar-h);
    bottom: 0;
    z-index: 38;
    transform: translateX(-100%);
    transition: transform 180ms ease;
  }
  .sidebar.open { transform: translateX(0); }
  .sidebar-backdrop.open { display: block; }
  .workspace { padding: 20px 16px 56px; }
  .grid-2 { grid-template-columns: 1fr; }
  .progress-row {
    grid-template-columns: 1fr;
  }
  .progress-cover, .progress-cover-placeholder {
    width: 100%;
    max-width: 280px;
  }
  .progress-actions {
    flex-direction: row;
  }
  .topbar { padding: 0 12px; gap: 8px; }
  .topbar-left { gap: 8px; flex: 1; min-width: 0; }
  .topbar-right { gap: 6px; flex-shrink: 0; }
  .brand-name, .crumb-sep, #top-bot-pill, .user-chip, .hide-mobile { display: none; }
  .brand-home-btn { padding-right: 0; }
  .guild-top-select { min-width: 0; width: 100%; max-width: 170px; }
  #crumb-guild { flex: 1; min-width: 0; }
  #crumb-guild .select-wrap { width: 100%; max-width: 170px; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;
