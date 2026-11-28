import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

const R2_OBJECT_KEY = 'internal/discord_bot_state.json';
const LOCAL_STATE_PATH = path.resolve(process.cwd(), 'data', 'discord_bot_state.json');

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function getSigningKey(secretKey: string, dateStamp: string): Buffer {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, 'auto');
  const kService = hmacSha256(kRegion, 's3');
  return hmacSha256(kService, 'aws4_request');
}

export function isR2Configured(): boolean {
  return Boolean(
    config.r2AccountId &&
      config.r2AccessKey &&
      config.r2SecretKey &&
      config.r2Bucket,
  );
}

async function r2Request(
  method: 'GET' | 'PUT',
  bodyBuffer: Buffer,
  contentType?: string,
): Promise<{ status: number; text: string }> {
  const host = `${config.r2AccountId}.r2.cloudflarestorage.com`;
  const encodedKey = R2_OBJECT_KEY.split('/').map(encodeURIComponent).join('/');
  const canonicalUri = `/${encodeURIComponent(config.r2Bucket)}/${encodedKey}`;
  const endpoint = `https://${host}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(bodyBuffer);

  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(config.r2SecretKey, dateStamp);
  const signature = crypto
    .createHmac('sha256', signingKey)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.r2AccessKey}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
    Authorization: authorization,
  };
  if (contentType) {
    headers['Content-Type'] = contentType;
  }

  const response = await fetch(endpoint, {
    method,
    headers,
    body: method === 'PUT' ? new Uint8Array(bodyBuffer) : undefined,
    signal: AbortSignal.timeout(10_000),
  });

  const text = await response.text();
  return { status: response.status, text };
}

export async function readStateJson(): Promise<string | null> {
  if (isR2Configured()) {
    try {
      const res = await r2Request('GET', Buffer.alloc(0));
      if (res.status >= 200 && res.status < 300 && res.text.trim()) {
        return res.text;
      }
      if (res.status !== 404) {
        console.warn(`[R2Storage] Đọc trạng thái R2 trả về mã ${res.status}`);
      }
    } catch (err) {
      console.warn('[R2Storage] Không thể đọc cấu hình từ R2, chuyển sang file cục bộ:', err);
    }
  }

  try {
    if (fs.existsSync(LOCAL_STATE_PATH)) {
      return fs.readFileSync(LOCAL_STATE_PATH, 'utf8');
    }
  } catch {
    // Bỏ qua nếu chưa có file cục bộ
  }

  return null;
}

export async function writeStateJson(jsonString: string): Promise<void> {
  try {
    fs.mkdirSync(path.dirname(LOCAL_STATE_PATH), { recursive: true });
    fs.writeFileSync(LOCAL_STATE_PATH, jsonString, 'utf8');
  } catch {
    // Bỏ qua nếu môi trường chỉ đọc
  }

  if (isR2Configured()) {
    try {
      const buf = Buffer.from(jsonString, 'utf8');
      const res = await r2Request('PUT', buf, 'application/json; charset=utf-8');
      if (res.status < 200 || res.status >= 300) {
        console.warn(`[R2Storage] Lưu trạng thái lên R2 thất bại (HTTP ${res.status})`);
      }
    } catch (err) {
      console.error('[R2Storage] Lỗi khi đồng bộ cấu hình lên Cloudflare R2:', err);
    }
  }
}
