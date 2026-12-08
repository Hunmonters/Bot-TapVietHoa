import { STUDIO_CLIENT_SCRIPT } from './studioClientScript.js';
import { STUDIO_STYLES } from './studioStyles.js';
import { renderStudioBodyHtml } from './studioTemplates.js';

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
  const bodyHtml = renderStudioBodyHtml({ botName, botAvatar });

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <title>${botName} — Studio Quản Trị Bot</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>${STUDIO_STYLES}</style>
</head>
<body>
${bodyHtml}
  <script>${STUDIO_CLIENT_SCRIPT}</script>
</body>
</html>`;
}
