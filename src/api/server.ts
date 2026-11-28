import crypto from 'node:crypto';
import http, { IncomingMessage, Server, ServerResponse } from 'node:http';
import { Client } from 'discord.js';
import { config } from '../config.js';
import {
  extractSteamInputsFromText,
  publishNewTranslation,
  publishUpdateTranslation,
  UpdateGameItemInput,
} from '../services/publisher.js';

const MAX_BODY_BYTES = 1_048_576; // 1 MB

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  const payload = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function extractApiKey(req: IncomingMessage): string {
  const headerKey = req.headers['x-api-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }

  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }

  return '';
}

function isAuthorized(req: IncomingMessage): { ok: boolean; error?: string } {
  const expected = config.publisherApiKey;
  if (!expected || expected === 'thay_doi_chuoi_bi_mat_nay_truoc_khi_chay') {
    return {
      ok: false,
      error:
        'Chưa cấu hình PUBLISHER_API_KEY an toàn trong file .env trên Bot Discord.',
    };
  }

  const provided = extractApiKey(req);
  if (!provided) {
    return { ok: false, error: 'Thiếu mã xác thực x-api-key hoặc Authorization Bearer.' };
  }

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Mã xác thực API Key không chính xác.' };
  }

  return { ok: true };
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('Dữ liệu JSON vượt quá giới hạn 1MB.'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        if (!raw) {
          resolve({});
          return;
        }
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('Body phải là một JSON Object.'));
          return;
        }
        resolve(parsed as Record<string, unknown>);
      } catch {
        reject(new Error('Định dạng JSON không hợp lệ.'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function asOptionalBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

export function startPublisherApiServer(client: Client): Server {
  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    // 1. Health check cho UptimeRobot (GET/HEAD / hoặc /api/health) & Team102_Publisher.exe
    if (
      (method === 'GET' || method === 'HEAD') &&
      (url.pathname === '/' || url.pathname === '/api/health')
    ) {
      if (method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end();
        return;
      }
      sendJson(res, 200, {
        ok: true,
        botReady: client.isReady(),
        botTag: client.user?.tag ?? null,
      });
      return;
    }

    // Các endpoint đăng bài yêu cầu xác thực API Key
    const authResult = isAuthorized(req);
    if (!authResult.ok) {
      sendJson(res, 401, { ok: false, error: authResult.error });
      return;
    }

    if (!client.isReady()) {
      sendJson(res, 503, {
        ok: false,
        error: 'Bot Discord đang khởi động, vui lòng thử lại sau vài giây.',
      });
      return;
    }

    try {
      // 2. Đăng Việt Hóa Mới từ Team102_Publisher.exe
      if (method === 'POST' && url.pathname === '/api/publish/new') {
        const body = await readJsonBody(req);
        const steamInput =
          asOptionalString(body.steamUrl) ||
          asOptionalString(body.steamAppId) ||
          asOptionalString(body.steam);

        const result = await publishNewTranslation(client, {
          steamInput,
          gameName: asOptionalString(body.gameName),
          coverImageUrl: asOptionalString(body.coverImageUrl),
          buildId: asOptionalString(body.buildId),
          version: asOptionalString(body.version),
          translator: asOptionalString(body.translator),
          notes: asOptionalString(body.notes),
          webUrl: asOptionalString(body.webUrl),
          pingEveryone: asOptionalBoolean(body.pingEveryone),
          channelIdOverride: asOptionalString(body.channelId),
        });

        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      // 3. Đăng Cập Nhật Việt Hóa (1 hoặc tối đa 10 game) từ Team102_Publisher.exe
      if (method === 'POST' && url.pathname === '/api/publish/update') {
        const body = await readJsonBody(req);
        let games: UpdateGameItemInput[] = [];

        if (Array.isArray(body.games)) {
          for (const entry of body.games) {
            if (typeof entry === 'string' && entry.trim()) {
              games.push({ steamInput: entry.trim() });
            } else if (entry && typeof entry === 'object') {
              const obj = entry as Record<string, unknown>;
              const steam =
                asOptionalString(obj.steamUrl) ||
                asOptionalString(obj.steamAppId) ||
                asOptionalString(obj.steam);
              const gName = asOptionalString(obj.gameName);
              if (steam || gName) {
                games.push({
                  steamInput: steam,
                  gameName: gName,
                  coverImageUrl: asOptionalString(obj.coverImageUrl),
                  buildId: asOptionalString(obj.buildId),
                });
              }
            }
          }
        } else {
          const singleSteam =
            asOptionalString(body.steamUrl) ||
            asOptionalString(body.steamAppId) ||
            asOptionalString(body.steam);
          if (singleSteam) {
            games = extractSteamInputsFromText(singleSteam).map((item) => ({
              ...item,
              buildId: asOptionalString(body.buildId),
            }));
          }
        }

        const result = await publishUpdateTranslation(client, {
          games,
          translator: asOptionalString(body.translator),
          webUrl: asOptionalString(body.webUrl),
          pingEveryone: asOptionalBoolean(body.pingEveryone) ?? true,
          channelIdOverride: asOptionalString(body.channelId),
        });

        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      sendJson(res, 404, {
        ok: false,
        error: `Không tìm thấy đường dẫn ${method} ${url.pathname}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi xử lý nội bộ';
      sendJson(res, 400, { ok: false, error: message });
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(
        `⚠️ [Publisher API] Cổng ${config.apiHost}:${config.apiPort} đang được sử dụng bởi tiến trình khác. Bot Discord vẫn hoạt động bình thường (hãy tắt cửa sổ Bot cũ nếu muốn dùng cổng API này).`,
      );
      return;
    }
    console.error('❌ [Publisher API] Lỗi máy chủ HTTP:', err);
  });

  server.listen(config.apiPort, config.apiHost, () => {
    console.log(
      `🌐 [Publisher API] Đang lắng nghe tại http://${config.apiHost}:${config.apiPort} (sẵn sàng kết nối Team102_Publisher.exe)`,
    );
  });

  return server;
}
