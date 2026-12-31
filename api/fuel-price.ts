import { getVietnamFuelPrices } from '../server/petrolimex';

const CACHE_CONTROL_6H = 'public, s-maxage=21600, stale-while-revalidate=3600';

const BASE_CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

export async function OPTIONS(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: BASE_CORS_HEADERS,
  });
}

export async function GET(): Promise<Response> {
  try {
    const payload = await getVietnamFuelPrices({
      geminiApiKey: process.env.GEMINI_API_KEY,
    });

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        ...BASE_CORS_HEADERS,
        'Cache-Control': CACHE_CONTROL_6H,
      },
    });
  } catch (error) {
    console.error('[api/fuel-price] All fuel price tiers failed:', error);
    const message =
      error instanceof Error
        ? error.message
        : 'Không thể lấy bảng giá xăng từ nguồn Petrolimex hoặc Gemini dự phòng.';

    return new Response(
      JSON.stringify({
        error: message,
        fetchedAt: new Date().toISOString(),
      }),
      {
        status: 502,
        headers: {
          ...BASE_CORS_HEADERS,
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
