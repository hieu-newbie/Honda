import type { IncomingMessage, ServerResponse } from 'node:http';
import { getVietnamFuelPrices } from '../server/petrolimex.js';

const CACHE_CONTROL_6H = 'public, s-maxage=21600, stale-while-revalidate=3600';

function setBaseHeaders(res: ServerResponse): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  setBaseHeaders(res);

  const method = (req.method ?? 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        error: `Phương thức ${method} không được hỗ trợ. Chỉ chấp nhận GET.`,
      })
    );
    return;
  }

  const startedAt = Date.now();
  console.info('[api/fuel-price] <-- GET /api/fuel-price');

  try {
    const payload = await getVietnamFuelPrices({
      geminiApiKey: process.env.GEMINI_API_KEY,
    });

    console.info(
      `[api/fuel-price] --> 200 OK (${payload.sourceTier}, ${Date.now() - startedAt}ms)`
    );

    res.statusCode = 200;
    res.setHeader('Cache-Control', CACHE_CONTROL_6H);
    res.end(JSON.stringify(payload));
  } catch (error) {
    console.error(
      `[api/fuel-price] --> 502 Bad Gateway (${Date.now() - startedAt}ms):`,
      error
    );
    const message =
      error instanceof Error
        ? error.message
        : 'Không thể lấy bảng giá xăng từ nguồn Petrolimex hoặc Gemini dự phòng.';

    res.statusCode = 502;
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        error: message,
        fetchedAt: new Date().toISOString(),
      })
    );
  }
}
