import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  DEFAULT_GEMINI_CHAT_MODEL,
  GeminiChatHttpError,
  runGeminiMotoChat,
  type ChatTurnInput,
  type ServerVehicleContext,
} from '../server/geminiChat.js';

const MAX_BODY_BYTES = 4 * 1024 * 1024; // 4 MB safety ceiling (under Vercel's 4.5 MB limit)

interface ChatRequestPayload {
  messages?: ChatTurnInput[];
  imageBase64?: string | null;
  imageMimeType?: string | null;
  model?: string;
  vehicleContext?: ServerVehicleContext | null;
}

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Gemini-Api-Key');
  res.setHeader('Cache-Control', 'no-store');
}

async function readJsonBody(req: IncomingMessage): Promise<ChatRequestPayload> {
  // Support pre-parsed body if platform middleware attached req.body
  const preParsed = (req as IncomingMessage & { body?: unknown }).body;
  if (preParsed && typeof preParsed === 'object') {
    return preParsed as ChatRequestPayload;
  }
  if (typeof preParsed === 'string') {
    return JSON.parse(preParsed) as ChatRequestPayload;
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(
          new GeminiChatHttpError(
            413 as number,
            'BAD_REQUEST',
            'Dung lượng ảnh hoặc dữ liệu gửi lên vượt giới hạn 4 MB.'
          )
        );
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as ChatRequestPayload);
      } catch {
        reject(
          new GeminiChatHttpError(
            400,
            'BAD_REQUEST',
            'Dữ liệu JSON gửi lên /api/chat không hợp lệ.'
          )
        );
      }
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  setCorsHeaders(res);

  const method = (req.method ?? 'POST').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'POST, OPTIONS');
    res.end(
      JSON.stringify({
        code: 'BAD_REQUEST',
        error: `Phương thức ${method} không được hỗ trợ. Hãy gửi POST tới /api/chat.`,
      })
    );
    return;
  }

  const startedAt = Date.now();
  const headerKey = req.headers['x-gemini-api-key'];
  const clientHeaderApiKey =
    typeof headerKey === 'string' ? headerKey.trim() : '';
  const serverApiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  const resolvedApiKey = clientHeaderApiKey || serverApiKey;

  console.info(
    `[api/chat] <-- POST /api/chat (keySource=${clientHeaderApiKey ? 'header' : serverApiKey ? 'server_env' : 'missing'})`
  );

  if (!resolvedApiKey) {
    res.statusCode = 401;
    res.end(
      JSON.stringify({
        code: 'MISSING_API_KEY',
        error:
          'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Hãy thêm key vào Vercel Environment Variables hoặc nhập API Key cá nhân trong Tab Cài đặt.',
      })
    );
    return;
  }

  try {
    const body = await readJsonBody(req);
    const result = await runGeminiMotoChat({
      apiKey: resolvedApiKey,
      model: body.model || DEFAULT_GEMINI_CHAT_MODEL,
      messages: Array.isArray(body.messages) ? body.messages : [],
      imageBase64: body.imageBase64 ?? null,
      imageMimeType: body.imageMimeType ?? null,
      vehicleContext: body.vehicleContext ?? null,
    });

    console.info(
      `[api/chat] --> 200 OK (model=${result.model}, ${Date.now() - startedAt}ms, chars=${result.reply.length})`
    );

    res.statusCode = 200;
    res.end(
      JSON.stringify({
        reply: result.reply,
        model: result.model,
        respondedAt: new Date().toISOString(),
      })
    );
  } catch (error) {
    const chatErr =
      error instanceof GeminiChatHttpError
        ? error
        : new GeminiChatHttpError(
            502,
            'UPSTREAM_ERROR',
            error instanceof Error
              ? error.message
              : 'Lỗi không xác định khi gọi Gemini AI.'
          );

    console.error(
      `[api/chat] --> ${chatErr.statusCode} ${chatErr.code} (${Date.now() - startedAt}ms):`,
      chatErr.message
    );

    res.statusCode = chatErr.statusCode;
    res.end(
      JSON.stringify({
        code: chatErr.code,
        error: chatErr.message,
      })
    );
  }
}
