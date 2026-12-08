export const STUDIO_CLIENT_SCRIPT = `
let meData = null;
let currentGuildId = null;
let currentGuildData = null;
let currentProgressCards = [];
let currentIncidents = [];
let currentTab = 'overview';
let currentPubMode = 'new';
let currentRoutingSample = 'new';
let previewDebounceTimer = null;
let previewAbortController = null;
let activePreviewObjectUrl = null;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTimeVi(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return String(iso);
  }
}

function showToast(message, variant = 'ok') {
  const region = document.getElementById('toast-region');
  if (!region) return;

  const item = document.createElement('div');
  item.className = 'toast-item ' + (variant === 'err' ? 'err' : 'ok');

  const text = document.createElement('span');
  text.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Đóng thông báo');
  closeBtn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12" stroke-linecap="round"/></svg>';

  let dismissTimer = null;
  const dismiss = () => {
    if (dismissTimer) clearTimeout(dismissTimer);
    item.remove();
  };
  closeBtn.addEventListener('click', dismiss);

  const scheduleDismiss = () => {
    if (dismissTimer) clearTimeout(dismissTimer);
    dismissTimer = setTimeout(() => {
      if (!item.contains(document.activeElement)) {
        dismiss();
      }
    }, 4200);
  };
  item.addEventListener('focusin', () => { if (dismissTimer) clearTimeout(dismissTimer); });
  item.addEventListener('focusout', scheduleDismiss);

  item.appendChild(text);
  item.appendChild(closeBtn);
  region.appendChild(item);
  scheduleDismiss();
}

/* Native <dialog> progressive light-dismiss fallback (Safari) */
(function initDialogFallback() {
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dlg) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const dlg = document.getElementById('confirm-dialog');
    if (dlg) {
      let pressedOut = false;
      dlg.addEventListener('pointerdown', (e) => { pressedOut = isOutside(e, dlg); });
      dlg.addEventListener('pointerup', (e) => { if (pressedOut && isOutside(e, dlg)) dlg.close(); });
    }
  }
})();

function confirmDialog(title, body) {
  return new Promise((resolve) => {
    const dlg = document.getElementById('confirm-dialog');
    if (!dlg || typeof dlg.showModal !== 'function') {
      resolve(window.confirm(body));
      return;
    }
    document.getElementById('confirm-dialog-title').textContent = title;
    document.getElementById('confirm-dialog-body').textContent = body;
    dlg.returnValue = '';

    const onClose = () => {
      dlg.removeEventListener('close', onClose);
      const accepted = dlg.returnValue === 'confirm';
      dlg.returnValue = '';
      resolve(accepted);
    };
    dlg.addEventListener('close', onClose);
    dlg.showModal();
  });
}

function toggleKeyLogin() {
  const box = document.getElementById('key-login-box');
  box.classList.toggle('hidden');
  if (!box.classList.contains('hidden')) {
    document.getElementById('txt-admin-key').focus();
  }
}

function toggleMobileSidebar() {
  document.getElementById('studio-sidebar').classList.toggle('open');
  document.getElementById('sidebar-backdrop').classList.toggle('open');
}

function closeMobileSidebar() {
  document.getElementById('studio-sidebar').classList.remove('open');
  document.getElementById('sidebar-backdrop').classList.remove('open');
}

function renderLoginErrorFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const err = params.get('error');
  const reason = params.get('reason') || '';
  if (!err) return;

  const box = document.getElementById('login-error');
  const messages = {
    missing_client_secret: 'Chưa cấu hình CLIENT_SECRET trong biến môi trường Vercel.',
    invalid_oauth_state: 'Phiên xác thực OAuth2 đã hết hạn. Vui lòng bấm đăng nhập lại.',
    oauth_token_failed:
      reason === 'rate_limited_429'
        ? 'Discord đang tạm giới hạn nhịp yêu cầu (429). Vui lòng thử lại sau ít phút hoặc đăng nhập bằng khóa quản trị.'
        : reason === 'redirect_uri_mismatch'
          ? 'Redirect URI chưa khớp trên Discord Developer Portal. Hãy kiểm tra mục OAuth2 → Redirects.'
          : reason === 'invalid_client_secret'
            ? 'CLIENT_SECRET không khớp với ứng dụng Discord.'
            : 'Không thể đổi mã xác thực từ Discord (' + (reason || 'lỗi mạng') + ').',
    discord_profile_failed: 'Không lấy được hồ sơ Discord (' + reason + '). Vui lòng thử lại.',
    oauth_exception: 'Xảy ra lỗi khi kết nối Discord OAuth2. Vui lòng thử lại.',
  };

  box.textContent = messages[err] || 'Đăng nhập không thành công (' + err + ').';
  box.classList.remove('hidden');
}

async function loginWithApiKey() {
  const input = document.getElementById('txt-admin-key');
  const btn = document.getElementById('btn-key-login');
  const key = input.value.trim();
  if (!key) {
    showToast('Vui lòng dán mã PUBLISHER_API_KEY.', 'err');
    input.focus();
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Đang xác thực...';
  try {
    const res = await fetch('/auth/key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: key }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Khóa quản trị không hợp lệ.');
    }
    window.history.replaceState({}, '', '/');
    await loadMe(false);
  } catch (err) {
    const box = document.getElementById('login-error');
    box.textContent = err.message || 'Đăng nhập thất bại.';
    box.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Đăng nhập';
  }
}

async function loadMe(showDoneToast = false) {
  try {
    const res = await fetch('/api/dashboard/me', { cache: 'no-store' });
    const data = await res.json();
    document.getElementById('view-loading').classList.add('hidden');

    if (!data.authenticated) {
      document.getElementById('view-authed').classList.add('hidden');
      document.getElementById('view-login').classList.remove('hidden');
      renderLoginErrorFromQuery();
      return;
    }

    meData = data;
    document.getElementById('view-login').classList.add('hidden');
    document.getElementById('view-authed').classList.remove('hidden');

    const pill = document.getElementById('top-bot-pill');
    const tagLbl = document.getElementById('bot-tag-label');
    pill.className = 'status-pill tabular ' + (data.botReady ? 'ok' : 'warn');
    tagLbl.textContent = data.botReady ? (data.botTag || 'Bot Trực tuyến') : 'Đang kết nối';

    const displayName = data.user.globalName || data.user.username || 'Admin';
    document.getElementById('user-name-label').textContent = displayName;
    const avWrap = document.getElementById('user-avatar-wrap');
    avWrap.innerHTML = data.user.avatarUrl
      ? '<img class="user-avatar" src="' + esc(data.user.avatarUrl) + '" alt="" />'
      : '<span class="user-avatar">' + esc(displayName.slice(0, 1).toUpperCase()) + '</span>';

    renderServersGrid(data.guilds || []);
    populateGuildSwitcher(data.guilds || []);

    const qGuild = new URLSearchParams(window.location.search).get('guild');
    if (qGuild && (data.guilds || []).some((g) => g.id === qGuild && g.botJoined)) {
      await selectGuild(qGuild);
    } else if (currentGuildId && (data.guilds || []).some((g) => g.id === currentGuildId && g.botJoined)) {
      await selectGuild(currentGuildId);
    } else {
      showServersPicker();
    }

    if (showDoneToast) {
      showToast('Đã làm mới danh sách máy chủ.');
    }
  } catch (err) {
    document.getElementById('view-loading').classList.add('hidden');
    document.getElementById('view-login').classList.remove('hidden');
    const box = document.getElementById('login-error');
    box.textContent = 'Không thể tải dữ liệu máy chủ: ' + (err.message || 'Lỗi kết nối');
    box.classList.remove('hidden');
  }
}

function renderServersGrid(guilds) {
  const container = document.getElementById('servers-list');
  if (!guilds.length) {
    container.innerHTML =
      '<div class="empty-state" style="grid-column:1/-1;"><h3>Không tìm thấy máy chủ quản trị nào</h3><p>Tài khoản Discord của bạn cần quyền Quản trị viên hoặc Quản lý máy chủ để cấu hình Bot.</p><a class="btn btn-primary" href="/auth/invite">Mời Bot vào máy chủ mới</a></div>';
    return;
  }

  container.innerHTML = guilds
    .map((g) => {
      const iconHtml = g.iconUrl
        ? '<img class="server-icon" src="' + esc(g.iconUrl) + '" alt="" />'
        : '<div class="server-icon">' + esc(g.name.slice(0, 2).toUpperCase()) + '</div>';
      const badges = [];
      if (g.botJoined) {
        badges.push('<span class="tag tag-ok">Đã cài Bot</span>');
      } else {
        badges.push('<span class="tag">Chưa mời Bot</span>');
      }
      if (g.receiveFromPublisher) {
        badges.push('<span class="tag tag-brand">Nhận bài Publisher</span>');
      }
      const actionBtn = g.botJoined
        ? '<button type="button" class="btn btn-primary btn-block" onclick="selectGuild(\\'' + esc(g.id) + '\\')">Mở bảng điều khiển</button>'
        : '<a class="btn btn-secondary btn-block" href="' + esc(g.inviteUrl) + '">Mời Bot vào máy chủ</a>';

      return (
        '<article class="server-card">' +
          '<div class="server-head">' +
            iconHtml +
            '<div style="min-width:0;">' +
              '<h2 class="server-name">' + esc(g.name) + '</h2>' +
              '<div class="server-id mono tabular">' + esc(g.id) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="server-badges">' + badges.join('') + '</div>' +
          actionBtn +
        '</article>'
      );
    })
    .join('');
}

function populateGuildSwitcher(guilds) {
  const joined = guilds.filter((g) => g.botJoined);
  const sel = document.getElementById('guild-switcher');
  sel.innerHTML = joined
    .map((g) => '<option value="' + esc(g.id) + '">' + esc(g.name) + '</option>')
    .join('');
  if (currentGuildId) sel.value = currentGuildId;
}

function showServersPicker() {
  currentGuildId = null;
  closeMobileSidebar();
  document.getElementById('subview-guild').classList.add('hidden');
  document.getElementById('subview-servers').classList.remove('hidden');
  document.getElementById('crumb-guild').classList.add('hidden');
  document.getElementById('btn-mobile-nav').classList.add('hidden');
}

async function selectGuild(guildId) {
  if (!guildId) return;
  currentGuildId = guildId;
  document.getElementById('guild-switcher').value = guildId;
  document.getElementById('subview-servers').classList.add('hidden');
  document.getElementById('subview-guild').classList.remove('hidden');
  document.getElementById('crumb-guild').classList.remove('hidden');
  document.getElementById('btn-mobile-nav').classList.remove('hidden');

  try {
    const res = await fetch('/api/dashboard/guilds/' + encodeURIComponent(guildId), {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Không đọc được cấu hình máy chủ.');
    }

    currentGuildData = data;
    currentProgressCards = Array.isArray(data.progressCards) ? data.progressCards : [];
    currentIncidents = Array.isArray(data.incidents) ? data.incidents : [];

    bindGuildControls(data);
    renderOverviewChannelSummary(data);
    renderProgressManager();
    renderIncidentsTable();
    updateNavBadges();

    switchTab(currentTab || 'overview');
    void loadHybridSystem(false);
  } catch (err) {
    showToast(err.message || 'Lỗi tải dữ liệu máy chủ.', 'err');
    showServersPicker();
  }
}

function updateNavBadges() {
  document.getElementById('nav-progress-count').textContent = String(currentProgressCards.length);
  document.getElementById('nav-logs-count').textContent = String(currentIncidents.length);
}

function switchTab(tab) {
  currentTab = tab;
  closeMobileSidebar();
  const tabs = ['overview', 'publish', 'progress', 'routing', 'moderation', 'logs'];
  for (const t of tabs) {
    const panel = document.getElementById('panel-' + t);
    const btn = document.getElementById('tbtn-' + t);
    if (panel) panel.classList.toggle('hidden', t !== tab);
    if (btn) btn.classList.toggle('active', t === tab);
  }
  if (tab === 'publish') {
    updateStudioPreviewChrome();
    void renderLiveStudioPreview(false);
  } else if (tab === 'routing') {
    updateRoutingPreview();
  }
}

function openStudioWithMode(mode) {
  switchTab('publish');
  setPubMode(mode);
}

function fillSelectOptions(selectId, items, selectedVal, emptyLabel, prefix = '') {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const opts = ['<option value="">' + esc(emptyLabel) + '</option>'];
  for (const item of items) {
    opts.push(
      '<option value="' + esc(item.id) + '">' + esc(prefix + item.name) + '</option>',
    );
  }
  sel.innerHTML = opts.join('');
  sel.value = selectedVal || '';
}

function bindGuildControls(data) {
  const s = data.settings;
  const channels = data.channels || [];
  const roles = data.roles || [];

  document.getElementById('f-default-pub').checked = Boolean(s.receiveFromPublisher);
  fillSelectOptions('f-new-ch', channels, s.newChannelId, '— Chưa chọn kênh —', '#');
  fillSelectOptions('f-upd-ch', channels, s.updateChannelId, '— Chưa chọn kênh —', '#');
  fillSelectOptions('f-prog-ch', channels, s.progressChannelId, '— Chưa chọn kênh —', '#');
  fillSelectOptions('f-modlog-ch', channels, s.modLogChannelId, '— Không ghi Mod Log —', '#');
  fillSelectOptions('f-donate-ch', channels, s.checkDonateChannelId, '— Tắt theo dõi Donate —', '#');
  fillSelectOptions('f-donate-role', roles, s.supporterRoleId, '— Chưa chọn Role —', '@');

  const donateMissing =
    Boolean(s.checkDonateChannelId) &&
    !channels.some((c) => c.id === s.checkDonateChannelId);
  document.getElementById('donate-ch-missing').classList.toggle('hidden', !donateMissing);

  document.getElementById('f-ping').checked = Boolean(s.pingEveryone);
  document.getElementById('p-ping').checked = Boolean(s.pingEveryone);
  document.getElementById('f-launcher-url').value = s.launcherUrl || '';
  document.getElementById('f-library-url').value = s.libraryUrl || '';

  document.getElementById('f-clr-new').value = s.newEmbedColor || '#2ECC71';
  document.getElementById('f-clr-upd').value = s.updateEmbedColor || '#3B82F6';
  document.getElementById('f-clr-prog').value = s.progressEmbedColor || '#EA4828';
  syncColorHex('new');
  syncColorHex('upd');
  syncColorHex('prog');

  document.getElementById('f-antispam-on').checked = Boolean(s.antiSpamEnabled);
  document.getElementById('f-spam-thresh').value = s.spamChannelThreshold || 3;
  document.getElementById('f-spam-win').value = s.spamTimeWindowSeconds || 15;

  const exemptSet = new Set(s.spamExemptRoleIds || []);
  const chipsWrap = document.getElementById('f-exempt-roles');
  if (!roles.length) {
    chipsWrap.innerHTML = '<span class="field-hint">Máy chủ chưa có vai trò tuỳ chỉnh nào.</span>';
  } else {
    chipsWrap.innerHTML = roles
      .map((r) => {
        const checked = exemptSet.has(r.id);
        return (
          '<label class="chip' + (checked ? ' checked' : '') + '">' +
            '<input type="checkbox" value="' + esc(r.id) + '" ' + (checked ? 'checked' : '') + ' onchange="this.parentElement.classList.toggle(\\'checked\\', this.checked)" />' +
            '<span>@' + esc(r.name) + '</span>' +
          '</label>'
        );
      })
      .join('');
  }

  document.getElementById('sys-guild-pub').textContent = s.receiveFromPublisher
    ? 'Đang bật'
    : 'Đang tắt';
}

function renderOverviewChannelSummary(data) {
  const s = data.settings;
  const chMap = new Map((data.channels || []).map((c) => [c.id, '#' + c.name]));
  const roleMap = new Map((data.roles || []).map((r) => [r.id, '@' + r.name]));

  const rows = [
    ['Kênh Việt hóa mới (/new)', chMap.get(s.newChannelId) || 'Chưa chọn'],
    ['Kênh Cập nhật (/update)', chMap.get(s.updateChannelId) || 'Chưa chọn'],
    ['Kênh Tiến độ (/tien-do)', chMap.get(s.progressChannelId) || 'Chưa chọn'],
    ['Chống spam đa kênh', s.antiSpamEnabled ? 'Đang bật (' + s.spamChannelThreshold + ' kênh / ' + s.spamTimeWindowSeconds + 's)' : 'Đang tắt'],
    ['Kênh Check-donate', chMap.get(s.checkDonateChannelId) || 'Chưa chọn'],
    ['Role Dân ủng hộ', roleMap.get(s.supporterRoleId) || 'Chưa chọn'],
  ];

  document.getElementById('overview-channel-summary').innerHTML = rows
    .map(
      ([label, val]) =>
        '<div style="padding:10px 12px; border:1px solid var(--border); border-radius:8px; background:var(--bg-input);">' +
          '<div class="metric-label">' + esc(label) + '</div>' +
          '<div class="metric-val" style="font-size:0.88rem;">' + esc(val) + '</div>' +
        '</div>',
    )
    .join('');
}

async function loadHybridSystem(forceSync = false) {
  const syncBtn = document.getElementById('btn-sync-r2');
  if (syncBtn && forceSync) {
    syncBtn.disabled = true;
  }

  try {
    const res = await fetch('/api/dashboard/system' + (forceSync ? '?sync=1' : ''), {
      cache: 'no-store',
    });
    const sys = await res.json();
    if (!res.ok || !sys.ok) throw new Error(sys.error || 'Không kiểm tra được hệ thống.');

    const vBadge = document.getElementById('sys-vercel-badge');
    const isVercel = sys.currentRuntime === 'vercel-rest';
    vBadge.className = 'status-pill ' + (sys.vercel?.botReady ? 'ok' : 'warn');
    vBadge.textContent = sys.vercel?.botReady ? 'Trực tuyến' : 'Chưa sẵn sàng';
    document.getElementById('sys-vercel-runtime').textContent = isVercel ? 'Fluid Compute' : 'Render HTTP';
    document.getElementById('sys-vercel-ram').textContent =
      typeof sys.vercel?.memoryRssMb === 'number' ? sys.vercel.memoryRssMb + ' MB' : '—';
    document.getElementById('sys-vercel-bot').textContent = sys.vercel?.botTag || 'REST v10';

    const rBadge = document.getElementById('sys-render-badge');
    const rd = sys.render || {};
    if (rd.reachable && rd.botReady) {
      rBadge.className = 'status-pill ok';
      rBadge.textContent = 'WebSocket Online';
    } else if (rd.reachable) {
      rBadge.className = 'status-pill warn';
      rBadge.textContent = 'Đang kết nối WS';
    } else {
      rBadge.className = 'status-pill err';
      rBadge.textContent = 'Không phản hồi';
    }
    document.getElementById('sys-render-latency').textContent =
      rd.reachable ? rd.latencyMs + ' ms' : (rd.error || 'Timeout');
    document.getElementById('sys-render-ram').textContent =
      rd.reachable && typeof rd.memoryRssMb === 'number'
        ? rd.memoryRssMb + ' MB • ' + (rd.publishQueuePending || 0) + ' chờ'
        : '—';
    document.getElementById('sys-render-ws').textContent =
      rd.botReady ? (rd.botTag || 'Đã kết nối') : 'Chưa sẵn sàng';

    const r2Badge = document.getElementById('sys-r2-badge');
    const r2 = sys.r2 || {};
    r2Badge.className = 'status-pill ' + (r2.configured ? 'ok' : 'warn');
    r2Badge.textContent = r2.configured ? 'Đã kết nối' : 'Chế độ cục bộ';
    document.getElementById('sys-r2-guilds').textContent =
      (r2.guildCount || 0) + ' (' + (r2.activePublisherGuilds || 0) + ' nhận bài)';
    document.getElementById('sys-r2-progress').textContent = (r2.totalProgressCards || 0) + ' thẻ';
    document.getElementById('sys-r2-synced').textContent = formatTimeVi(r2.lastSyncedAt);

    if (forceSync) {
      showToast('Đã đồng bộ tươi cấu hình từ Cloudflare R2.');
      if (currentGuildId) {
        await selectGuild(currentGuildId);
      }
    }
  } catch (err) {
    if (forceSync) {
      showToast(err.message || 'Lỗi đồng bộ hệ thống.', 'err');
    }
  } finally {
    if (syncBtn) syncBtn.disabled = false;
  }
}

/* ========================================================= */
/* LIVE CARD STUDIO & MANUAL PUBLISH                         */
/* ========================================================= */
function setPubMode(mode) {
  currentPubMode = mode;
  ['new', 'update', 'progress', 'maintenance'].forEach((m) => {
    const btn = document.getElementById('pub-mode-' + m);
    if (btn) btn.classList.toggle('active', m === mode);
  });

  const isMaint = mode === 'maintenance';
  const isUpd = mode === 'update';
  const isProg = mode === 'progress';
  const isNew = mode === 'new';

  document.getElementById('pub-game-fields').classList.toggle('hidden', isMaint);
  document.getElementById('pub-maint-fields').classList.toggle('hidden', !isMaint);
  document.getElementById('p-steam-multi-wrap').classList.toggle('hidden', !isUpd);
  document.getElementById('p-steam').closest('.field').classList.toggle('hidden', isUpd);
  document.getElementById('p-name-cover-row').classList.toggle('hidden', isUpd);
  document.getElementById('p-build-row').classList.toggle('hidden', isProg);
  document.getElementById('p-progress-row').classList.toggle('hidden', !isProg);
  document.getElementById('p-weburl-wrap').classList.toggle('hidden', !isNew);

  document.getElementById('p-notes-label').textContent = isUpd
    ? 'Nội dung cập nhật (mỗi mục 1 dòng hoặc ngăn cách dấu ;)'
    : isProg
      ? 'Ghi chú tiến độ ngắn (tuỳ chọn)'
      : 'Ghi chú / Mô tả ngắn hiển thị chân thẻ';

  if (isProg || isMaint) {
    document.getElementById('p-ping').checked = false;
  } else if (currentGuildData?.settings) {
    document.getElementById('p-ping').checked = Boolean(currentGuildData.settings.pingEveryone);
  }

  document.getElementById('pub-banner').classList.add('hidden');
  updateStudioPreviewChrome();
  void renderLiveStudioPreview(false);
}

function onStudioProgressSlide(val) {
  document.getElementById('p-progress-val').textContent = val + '%';
  scheduleLivePreview();
}

function getStudioFormPayload() {
  if (currentPubMode === 'maintenance') {
    return {
      type: 'maintenance',
      title: document.getElementById('m-title').value.trim(),
      subtitle: document.getElementById('m-subtitle').value.trim(),
      description: document.getElementById('m-desc').value.trim(),
      startTime: document.getElementById('m-start').value.trim(),
      endTime: document.getElementById('m-end').value.trim(),
      pingEveryone: document.getElementById('p-ping').checked,
    };
  }

  const steamVal =
    currentPubMode === 'update'
      ? document.getElementById('p-steam-multi').value.trim()
      : document.getElementById('p-steam').value.trim();

  return {
    type: currentPubMode,
    steam: steamVal,
    steamInput: steamVal,
    gameName: document.getElementById('p-gamename').value.trim(),
    coverImageUrl: document.getElementById('p-cover').value.trim(),
    buildId: document.getElementById('p-build').value.trim(),
    version: document.getElementById('p-version').value.trim(),
    progress: Number(document.getElementById('p-progress').value || 60),
    expectedRelease: document.getElementById('p-expected').value.trim(),
    webUrl: document.getElementById('p-weburl').value.trim(),
    notes: document.getElementById('p-notes').value.trim(),
    pingEveryone: document.getElementById('p-ping').checked,
  };
}

function buildMockButtonsHtml(mode, hasSteam) {
  const arrow = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>';
  if (mode === 'update') {
    return '<span style="color:#949ba4; font-size:0.78rem;">Bản cập nhật không đính kèm nút bấm theo đúng quy chuẩn máy chủ.</span>';
  }
  if (mode === 'maintenance') {
    return '<span class="dc-btn-mock">Theo dõi trạng thái ' + arrow + '</span>';
  }
  if (mode === 'progress') {
    let html = '<span class="dc-btn-mock">Theo dõi trên tapviethoa.online ' + arrow + '</span>';
    if (hasSteam) html += '<span class="dc-btn-mock">Xem trên Steam ' + arrow + '</span>';
    return html;
  }
  let html =
    '<span class="dc-btn-mock">Tải bản Việt hóa ' + arrow + '</span>' +
    '<span class="dc-btn-mock">Trang game ' + arrow + '</span>';
  if (hasSteam) html += '<span class="dc-btn-mock">Xem trên Steam ' + arrow + '</span>';
  return html;
}

function updateStudioPreviewChrome() {
  const pingEl = document.getElementById('studio-pv-ping');
  pingEl.classList.toggle('hidden', !document.getElementById('p-ping').checked);
  const steamVal =
    currentPubMode === 'update'
      ? document.getElementById('p-steam-multi').value.trim()
      : document.getElementById('p-steam').value.trim();
  const hasSteam = /[0-9]{3,}/.test(steamVal) || currentPubMode === 'new' || currentPubMode === 'progress';
  document.getElementById('studio-pv-btns').innerHTML = buildMockButtonsHtml(currentPubMode, hasSteam);
}

function scheduleLivePreview() {
  updateStudioPreviewChrome();
  if (previewDebounceTimer) clearTimeout(previewDebounceTimer);
  previewDebounceTimer = setTimeout(() => {
    void renderLiveStudioPreview(false);
  }, 420);
}

async function renderLiveStudioPreview(showFeedback = false) {
  if (previewDebounceTimer) {
    clearTimeout(previewDebounceTimer);
    previewDebounceTimer = null;
  }
  if (previewAbortController) {
    previewAbortController.abort();
  }
  previewAbortController = new AbortController();

  const overlay = document.getElementById('studio-pv-loading');
  const latencyEl = document.getElementById('studio-preview-latency');
  const btn = document.getElementById('btn-render-preview');
  overlay.classList.remove('hidden');
  latencyEl.textContent = 'Đang vẽ...';
  if (btn) btn.disabled = true;

  const started = performance.now();
  try {
    const payload = getStudioFormPayload();
    const res = await fetch('/api/preview/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: previewAbortController.signal,
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || 'Không vẽ được ảnh xem trước.');
    }

    const blob = await res.blob();
    const nextUrl = URL.createObjectURL(blob);
    const img = document.getElementById('studio-pv-img');
    img.src = nextUrl;
    if (activePreviewObjectUrl) {
      URL.revokeObjectURL(activePreviewObjectUrl);
    }
    activePreviewObjectUrl = nextUrl;

    const elapsed = Math.round(performance.now() - started);
    const kb = (blob.size / 1024).toFixed(0);
    latencyEl.textContent = elapsed + ' ms • ' + kb + ' KB';

    const resolvedName = decodeURIComponent(res.headers.get('X-Resolved-Name') || '');
    const metaEl = document.getElementById('studio-preview-meta');
    metaEl.textContent = resolvedName
      ? 'Bản vẽ PNG thật cho "' + resolvedName + '" (1000×430)'
      : 'Bản vẽ PNG thật trực tiếp từ Vercel (1000×430)';

    if (showFeedback) {
      showToast('Đã cập nhật ảnh xem trước (' + elapsed + ' ms).');
    }
  } catch (err) {
    if (err.name === 'AbortError') return;
    latencyEl.textContent = 'Lỗi vẽ ảnh';
    if (showFeedback) {
      showToast(err.message || 'Không thể vẽ ảnh xem trước.', 'err');
    }
  } finally {
    overlay.classList.add('hidden');
    if (btn) btn.disabled = false;
  }
}

async function lookupSteamForForm() {
  const input = document.getElementById('p-steam');
  const q = input.value.trim();
  if (!q) {
    showToast('Hãy dán link Steam hoặc mã App ID trước.', 'err');
    input.focus();
    return;
  }

  const btn = document.getElementById('btn-steam-lookup');
  btn.disabled = true;
  btn.textContent = 'Đang tra...';
  try {
    const res = await fetch('/api/steam/lookup?q=' + encodeURIComponent(q));
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Không tìm thấy game trên Steam.');
    }
    document.getElementById('p-gamename').value = data.name || '';
    document.getElementById('p-cover').value = data.headerImage || '';
    showToast('Đã lấy dữ liệu Steam: ' + data.name);
    updateStudioPreviewChrome();
    await renderLiveStudioPreview(false);
  } catch (err) {
    showToast(err.message || 'Lỗi tra cứu Steam.', 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Lấy từ Steam';
  }
}

async function submitManualPublish() {
  if (!currentGuildId) return;
  const payload = getStudioFormPayload();
  const banner = document.getElementById('pub-banner');
  banner.classList.add('hidden');

  if (payload.type === 'update' && !payload.steam) {
    showToast('Vui lòng nhập ít nhất 1 link Steam hoặc mã App ID.', 'err');
    return;
  }
  if ((payload.type === 'new' || payload.type === 'progress') && !payload.steam && !payload.gameName) {
    showToast('Vui lòng nhập link Steam hoặc tên game.', 'err');
    return;
  }

  const btn = document.getElementById('btn-pub-submit');
  btn.disabled = true;
  const prevHtml = btn.innerHTML;
  btn.textContent = 'Đang gửi lên Discord...';

  try {
    const res = await fetch('/api/dashboard/guilds/' + encodeURIComponent(currentGuildId) + '/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Gửi thông báo thất bại.');
    }

    banner.className = 'banner banner-ok';
    banner.innerHTML =
      'Đã đăng thành công lên Discord (' +
      esc((data.gameNames || []).join(', ')) +
      '). ' +
      (data.messageUrl
        ? '<a href="' + esc(data.messageUrl) + '" target="_blank" rel="noopener noreferrer" style="color:#ffffff; font-weight:700;">Mở tin nhắn trên Discord →</a>'
        : '');
    banner.classList.remove('hidden');
    showToast('Đã gửi thẻ PNG lên Discord thành công!');

    if (payload.type === 'new' || payload.type === 'progress') {
      await refreshGuildQuietly();
    }
  } catch (err) {
    banner.className = 'banner banner-error';
    banner.textContent = err.message || 'Không thể đăng bài lên Discord.';
    banner.classList.remove('hidden');
    showToast(err.message || 'Đăng bài thất bại.', 'err');
  } finally {
    btn.disabled = false;
    btn.innerHTML = prevHtml;
  }
}

async function refreshGuildQuietly() {
  if (!currentGuildId) return;
  const res = await fetch('/api/dashboard/guilds/' + encodeURIComponent(currentGuildId), {
    cache: 'no-store',
  });
  const data = await res.json();
  if (res.ok && data.ok) {
    currentGuildData = data;
    currentProgressCards = Array.isArray(data.progressCards) ? data.progressCards : [];
    currentIncidents = Array.isArray(data.incidents) ? data.incidents : [];
    renderProgressManager();
    renderIncidentsTable();
    renderOverviewChannelSummary(data);
    updateNavBadges();
  }
}

/* ========================================================= */
/* PROGRESS CARDS MANAGER                                    */
/* ========================================================= */
function renderProgressManager() {
  const wrap = document.getElementById('progress-manager-list');
  if (!currentProgressCards.length) {
    wrap.innerHTML =
      '<div class="empty-state">' +
        '<h3>Chưa có dự án Việt hóa nào đang theo dõi</h3>' +
        '<p>Tạo thẻ tiến độ (0–99%) để cộng đồng theo dõi trực tiếp trong kênh tiến độ. Khi bạn xuất bản game, Bot sẽ tự đổi thẻ sang Hoàn thành 100%.</p>' +
        '<button type="button" class="btn btn-primary" onclick="openStudioWithMode(\\'progress\\')">Tạo thẻ tiến độ đầu tiên</button>' +
      '</div>';
    return;
  }

  wrap.innerHTML = currentProgressCards
    .map((card, idx) => {
      const coverHtml = card.coverImageUrl
        ? '<img class="progress-cover" src="' + esc(card.coverImageUrl) + '" alt="' + esc(card.gameName) + '" />'
        : '<div class="progress-cover-placeholder">KHÔNG ẢNH BÌA</div>';
      const msgUrl =
        card.channelId && card.messageId && currentGuildId
          ? 'https://discord.com/channels/' + currentGuildId + '/' + card.channelId + '/' + card.messageId
          : '';
      const pct = Math.max(0, Math.min(99, Math.round(Number(card.progress) || 0)));

      return (
        '<article class="progress-row" data-key="' + esc(card.key) + '">' +
          coverHtml +
          '<div style="min-width:0;">' +
            '<h2 class="progress-meta-title">' + esc(card.gameName) + '</h2>' +
            '<div class="progress-meta-sub tabular">' +
              (card.steamAppId ? 'Steam #' + esc(card.steamAppId) + ' • ' : '') +
              'Cập nhật: ' + esc(formatTimeVi(card.updatedAt)) +
              (msgUrl ? ' • <a href="' + esc(msgUrl) + '" target="_blank" rel="noopener noreferrer">Xem trên Discord</a>' : '') +
            '</div>' +
            '<div class="progress-controls">' +
              '<div class="range-row" style="flex:1; min-width:190px;">' +
                '<input id="prog-rng-' + idx + '" type="range" min="0" max="99" value="' + pct + '" oninput="document.getElementById(\\'prog-val-' + idx + '\\').textContent = this.value + \\'%\\'" aria-label="Tiến độ phần trăm cho ' + esc(card.gameName) + '" />' +
                '<span id="prog-val-' + idx + '" class="range-value mono tabular">' + pct + '%</span>' +
              '</div>' +
              '<input id="prog-exp-' + idx + '" type="text" value="' + esc(card.expectedRelease || '') + '" placeholder="Dự kiến ra mắt..." style="width:190px; padding:7px 10px;" aria-label="Dự kiến ra mắt" />' +
            '</div>' +
          '</div>' +
          '<div class="progress-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" onclick="saveProgressCardInline(' + idx + ', this)">Cập nhật thẻ</button>' +
            '<button type="button" class="btn btn-danger btn-sm" onclick="deleteProgressCardInline(' + idx + ', this)">Xóa thẻ</button>' +
          '</div>' +
        '</article>'
      );
    })
    .join('');
}

async function saveProgressCardInline(idx, btn) {
  const card = currentProgressCards[idx];
  if (!card || !currentGuildId) return;

  const nextPct = Number(document.getElementById('prog-rng-' + idx).value || 0);
  const nextExp = document.getElementById('prog-exp-' + idx).value.trim();

  btn.disabled = true;
  btn.textContent = 'Đang lưu...';
  try {
    const res = await fetch(
      '/api/dashboard/guilds/' + encodeURIComponent(currentGuildId) + '/progress',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: card.key,
          gameId: card.key,
          steamInput: card.steamAppId || '',
          gameName: card.gameName,
          coverImageUrl: card.coverImageUrl || '',
          progress: nextPct,
          expectedRelease: nextExp || 'Đang cập nhật',
          translator: card.translator || '',
        }),
      },
    );
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Không thể cập nhật thẻ tiến độ.');
    }
    currentProgressCards = Array.isArray(data.progressCards) ? data.progressCards : currentProgressCards;
    renderProgressManager();
    updateNavBadges();
    showToast('Đã cập nhật thẻ "' + card.gameName + '" lên ' + nextPct + '% trên Discord.');
  } catch (err) {
    showToast(err.message || 'Lỗi cập nhật tiến độ.', 'err');
    btn.disabled = false;
    btn.textContent = 'Cập nhật thẻ';
  }
}

async function deleteProgressCardInline(idx, btn) {
  const card = currentProgressCards[idx];
  if (!card || !currentGuildId) return;

  const ok = await confirmDialog(
    'Xóa thẻ tiến độ Việt hóa?',
    'Thao tác này sẽ xóa tin nhắn thẻ tiến độ của "' +
      card.gameName +
      '" khỏi Discord và gỡ bản ghi khỏi Cloudflare R2.',
  );
  if (!ok) return;

  btn.disabled = true;
  btn.textContent = 'Đang xóa...';
  try {
    const res = await fetch(
      '/api/dashboard/guilds/' +
        encodeURIComponent(currentGuildId) +
        '/progress/' +
        encodeURIComponent(card.key),
      { method: 'DELETE' },
    );
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Không thể xóa thẻ tiến độ.');
    }
    currentProgressCards = Array.isArray(data.progressCards) ? data.progressCards : [];
    renderProgressManager();
    updateNavBadges();
    showToast('Đã xóa thẻ tiến độ "' + card.gameName + '".');
  } catch (err) {
    showToast(err.message || 'Lỗi xóa thẻ tiến độ.', 'err');
    btn.disabled = false;
    btn.textContent = 'Xóa thẻ';
  }
}

/* ========================================================= */
/* ROUTING & SETTINGS SAVE                                   */
/* ========================================================= */
function syncColorHex(which) {
  const input = document.getElementById('f-clr-' + which);
  const hex = document.getElementById('f-clr-' + which + '-hex');
  if (input && hex) hex.value = input.value.toUpperCase();
}

function setRoutingSample(mode) {
  currentRoutingSample = mode;
  ['new', 'update', 'progress', 'maintenance'].forEach((m) => {
    const b = document.getElementById('rpv-' + m);
    if (b) b.classList.toggle('active', m === mode);
  });
  document.getElementById('rpv-img').src = '/api/preview/card?type=' + encodeURIComponent(mode);
  updateRoutingPreview();
}

function updateRoutingPreview() {
  const ping = document.getElementById('f-ping').checked;
  const showPing = ping && (currentRoutingSample === 'new' || currentRoutingSample === 'update');
  document.getElementById('rpv-ping').classList.toggle('hidden', !showPing);
  document.getElementById('rpv-btns').innerHTML = buildMockButtonsHtml(currentRoutingSample, true);
}

async function saveCurrentGuildSettings(btn) {
  if (!currentGuildId) return;
  const exemptRoleIds = Array.from(
    document.querySelectorAll('#f-exempt-roles input[type="checkbox"]:checked'),
  ).map((el) => el.value);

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
      launcherUrl: document.getElementById('f-launcher-url').value.trim(),
      libraryUrl: document.getElementById('f-library-url').value.trim(),
      newEmbedColor: document.getElementById('f-clr-new').value,
      updateEmbedColor: document.getElementById('f-clr-upd').value,
      progressEmbedColor: document.getElementById('f-clr-prog').value,
      antiSpamEnabled: document.getElementById('f-antispam-on').checked,
      spamChannelThreshold: Number(document.getElementById('f-spam-thresh').value || 3),
      spamTimeWindowSeconds: Number(document.getElementById('f-spam-win').value || 15),
      spamExemptRoleIds: exemptRoleIds,
    },
  };

  const prevText = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Đang lưu lên R2...';
  }

  try {
    const res = await fetch('/api/dashboard/guilds/' + encodeURIComponent(currentGuildId), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Lưu cấu hình thất bại.');
    }

    if (currentGuildData) {
      currentGuildData.settings = data.settings;
      renderOverviewChannelSummary(currentGuildData);
      document.getElementById('sys-guild-pub').textContent = data.settings.receiveFromPublisher
        ? 'Đang bật'
        : 'Đang tắt';
    }
    showToast('Đã lưu cấu hình lên Cloudflare R2 thành công!');
  } catch (err) {
    showToast(err.message || 'Không thể lưu cấu hình.', 'err');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  }
}

/* ========================================================= */
/* SPAM INCIDENTS LOGS                                       */
/* ========================================================= */
function renderIncidentsTable() {
  const wrap = document.getElementById('logs-table-container');
  const q = (document.getElementById('logs-search')?.value || '').trim().toLowerCase();
  const filtered = currentIncidents.filter((it) => {
    if (!q) return true;
    return (
      String(it.userTag || '').toLowerCase().includes(q) ||
      String(it.userId || '').toLowerCase().includes(q)
    );
  });

  if (!filtered.length) {
    wrap.innerHTML =
      '<div class="empty-state">' +
        '<h3>' + (currentIncidents.length ? 'Không tìm thấy bản ghi khớp từ khóa' : 'Chưa có sự cố spam nào được ghi nhận') + '</h3>' +
        '<p>' + (currentIncidents.length ? 'Thử xóa từ khóa lọc để xem toàn bộ lịch sử chặn spam.' : 'Hệ thống chống spam đa kênh đang trực 24/7 trên Render để bảo vệ máy chủ.') + '</p>' +
      '</div>';
    return;
  }

  const rows = filtered
    .map(
      (it) =>
        '<tr>' +
          '<td class="mono tabular">' + esc(formatTimeVi(it.timestamp)) + '</td>' +
          '<td><div style="font-weight:600;">' + esc(it.userTag) + '</div><div class="mono" style="font-size:0.76rem; color:var(--muted);">' + esc(it.userId) + '</div></td>' +
          '<td class="mono tabular">' + esc(it.channelCount) + ' kênh / ' + esc(it.windowSeconds) + 's</td>' +
          '<td class="mono tabular">' + esc(it.deletedCount) + ' / ' + esc(it.detectedCount) + ' tin</td>' +
          '<td>' +
            (it.dmSent ? '<span class="tag tag-ok">Đã gửi DM cảnh báo</span>' : '<span class="tag">Không gửi được DM</span>') +
          '</td>' +
        '</tr>',
    )
    .join('');

  wrap.innerHTML =
    '<div class="table-wrap"><table>' +
      '<thead><tr><th>Thời gian</th><th>Tài khoản</th><th>Phát hiện</th><th>Đã xóa</th><th>Cảnh báo bảo mật</th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
    '</table></div>';
}

void loadMe(false);
`;
