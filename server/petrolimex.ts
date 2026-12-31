import { GoogleGenAI } from '@google/genai';

export type FuelGradeKey = 'RON_95_V' | 'RON_95_III' | 'E5_RON_92_II';
export type FuelPriceSourceTier = 'petrolimex_direct' | 'gemini_search_grounding';

export interface PetrolimexFuelItem {
  key: FuelGradeKey;
  label: string;
  officialTitle: string;
  zone1: number;
  zone2: number;
}

export interface FuelPriceApiResponse {
  items: Record<FuelGradeKey, PetrolimexFuelItem>;
  effectiveDate: string;
  effectiveIso: string;
  fetchedAt: string;
  sourceName: string;
  sourceUrl: string;
  sourceTier: FuelPriceSourceTier;
}

interface PetrolimexCmsObject {
  Title?: string;
  Alias?: string;
  Zone1Price?: number;
  Zone2Price?: number;
  LastModified?: string;
}

interface PetrolimexCmsResponse {
  Objects?: PetrolimexCmsObject[];
}

interface GeminiRawFuelResponse {
  effectiveDate: string;
  ron95V: { officialTitle?: string; zone1: number; zone2: number };
  ron95III: { officialTitle?: string; zone1: number; zone2: number };
  e5Ron92II: { officialTitle?: string; zone1: number; zone2: number };
}

export const DEFAULT_GEMINI_FUEL_MODEL =
  process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

const PETROLIMEX_SEARCH_PAYLOAD = {
  FilterBy: {
    And: [
      { SystemID: { Equals: '6783dc1271ff449e95b74a9520964169' } },
      { RepositoryID: { Equals: 'a95451e23b474fe5886bfb7cf843f53c' } },
      { RepositoryEntityID: { Equals: '3801378fe1e045b1afa10de7c5776124' } },
      { Status: { Equals: 'Published' } },
    ],
  },
  SortBy: { LastModified: 'Descending' },
  Pagination: { TotalRecords: -1, TotalPages: 0, PageSize: 0, PageNumber: 0 },
};

const GRADE_DISPLAY_LABELS: Record<FuelGradeKey, string> = {
  RON_95_V: 'RON 95-V',
  RON_95_III: 'RON 95-III',
  E5_RON_92_II: 'E5 RON 92-II',
};

const GEMINI_FUEL_JSON_SCHEMA = {
  type: 'object',
  properties: {
    effectiveDate: {
      type: 'string',
      description:
        'Thời điểm áp dụng kỳ điều hành giá xăng Petrolimex mới nhất tại Việt Nam theo định dạng "HH:mm DD/MM/YYYY" (VD: "15:00 31/12/2026").',
    },
    ron95V: {
      type: 'object',
      properties: {
        officialTitle: {
          type: 'string',
          description: 'Tên mặt hàng chính thức trên bảng giá Petrolimex (VD: Xăng RON 95-V hoặc Xăng E10 RON 95-V).',
        },
        zone1: {
          type: 'integer',
          description: 'Giá bán lẻ Vùng 1 bằng VNĐ/lít (số nguyên, VD: 21200).',
        },
        zone2: {
          type: 'integer',
          description: 'Giá bán lẻ Vùng 2 bằng VNĐ/lít (số nguyên, VD: 21620).',
        },
      },
      required: ['officialTitle', 'zone1', 'zone2'],
    },
    ron95III: {
      type: 'object',
      properties: {
        officialTitle: {
          type: 'string',
          description: 'Tên mặt hàng chính thức trên bảng giá Petrolimex (VD: Xăng RON 95-III hoặc Xăng E10 RON 95-III).',
        },
        zone1: {
          type: 'integer',
          description: 'Giá bán lẻ Vùng 1 bằng VNĐ/lít (số nguyên, VD: 18900).',
        },
        zone2: {
          type: 'integer',
          description: 'Giá bán lẻ Vùng 2 bằng VNĐ/lít (số nguyên, VD: 19270).',
        },
      },
      required: ['officialTitle', 'zone1', 'zone2'],
    },
    e5Ron92II: {
      type: 'object',
      properties: {
        officialTitle: {
          type: 'string',
          description: 'Tên mặt hàng chính thức trên bảng giá Petrolimex (VD: Xăng E5 RON 92-II).',
        },
        zone1: {
          type: 'integer',
          description: 'Giá bán lẻ Vùng 1 bằng VNĐ/lít (số nguyên, VD: 18140).',
        },
        zone2: {
          type: 'integer',
          description: 'Giá bán lẻ Vùng 2 bằng VNĐ/lít (số nguyên, VD: 18500).',
        },
      },
      required: ['officialTitle', 'zone1', 'zone2'],
    },
  },
  required: ['effectiveDate', 'ron95V', 'ron95III', 'e5Ron92II'],
};

function encodeBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function isSaneVndPrice(price: unknown): price is number {
  return (
    typeof price === 'number' &&
    Number.isFinite(price) &&
    price >= 10000 &&
    price <= 80000
  );
}

function formatVnClock(date: Date): string {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(vn.getUTCHours()).padStart(2, '0');
  const mm = String(vn.getUTCMinutes()).padStart(2, '0');
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mo = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = vn.getUTCFullYear();
  return `${hh}:${mm} ${dd}/${mo}/${yyyy}`;
}

/**
 * Format Petrolimex effective timestamp in Vietnam time (Asia/Ho_Chi_Minh, UTC+7),
 * applying Petrolimex's official 15-minute rounding convention (e.g., 14:59 -> 15:00).
 */
function formatVietnamEffectiveDate(isoString: string): {
  effectiveDate: string;
  effectiveIso: string;
} {
  const raw = new Date(isoString);
  if (Number.isNaN(raw.getTime())) {
    const now = new Date();
    return {
      effectiveDate: formatVnClock(now),
      effectiveIso: now.toISOString(),
    };
  }

  const vnMs = raw.getTime() + 7 * 60 * 60 * 1000;
  const vn = new Date(vnMs);
  let hours = vn.getUTCHours();
  let minutes = vn.getUTCMinutes();

  if (minutes > 50) {
    hours += 1;
    minutes = 0;
  } else if (minutes >= 45) {
    minutes = 45;
  } else if (minutes >= 30) {
    minutes = 30;
  } else if (minutes >= 15) {
    minutes = 15;
  } else {
    minutes = 0;
  }

  vn.setUTCHours(hours, minutes, 0, 0);
  const adjustedUtc = new Date(vn.getTime() - 7 * 60 * 60 * 1000);

  return {
    effectiveDate: formatVnClock(adjustedUtc),
    effectiveIso: adjustedUtc.toISOString(),
  };
}

function matchFuelGrade(obj: PetrolimexCmsObject): FuelGradeKey | null {
  const text = `${obj.Title ?? ''} ${obj.Alias ?? ''}`.toUpperCase();
  if (/RON\s*95[\s-]*V\b|RON-95-V\b/.test(text)) {
    return 'RON_95_V';
  }
  if (/RON\s*95[\s-]*III\b|RON-95-III\b/.test(text)) {
    return 'RON_95_III';
  }
  if (/E5[\s-]*RON\s*92|E5-RON-92/.test(text)) {
    return 'E5_RON_92_II';
  }
  return null;
}

function extractErrorDetails(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = (err as Error & { cause?: unknown }).cause;
  if (!cause) return err.message;
  if (cause instanceof Error) {
    const code = (cause as Error & { code?: string }).code;
    return `${err.message} (cause${code ? ` [${code}]` : ''}: ${cause.message})`;
  }
  return `${err.message} (cause: ${String(cause)})`;
}

/**
 * TIER 1: Direct official Petrolimex Vietnam retail price feed.
 */
export async function fetchPetrolimexFuelPrices(): Promise<FuelPriceApiResponse> {
  const startedAt = Date.now();
  const xRequest = encodeBase64Url(JSON.stringify(PETROLIMEX_SEARCH_PAYLOAD));
  const endpoint = `https://portals.petrolimex.com.vn/~apis/portals/cms.item/search?x-request=${encodeURIComponent(xRequest)}&language=vi-VN`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MotoDash/1.0 (Vietnam Motorcycle Fuel Tracker)',
        Referer: 'https://www.petrolimex.com.vn/',
      },
      signal: AbortSignal.timeout(10000),
    });
  } catch (networkErr) {
    const details = extractErrorDetails(networkErr);
    console.error(
      `[fuel-price] [TIER 1 NETWORK ERROR] Không thể kết nối Petrolimex sau ${Date.now() - startedAt}ms:`,
      details
    );
    throw new Error(`Lỗi mạng khi gọi Petrolimex: ${details}`);
  }

  const contentType = response.headers.get('content-type') ?? 'unknown';
  const rawBody = await response.text();

  if (!response.ok) {
    console.error(
      `[fuel-price] [TIER 1 HTTP ${response.status}] Content-Type: ${contentType} | Body preview:`,
      rawBody.slice(0, 300)
    );
    throw new Error(
      `Petrolimex API trả về mã lỗi HTTP ${response.status} (${contentType})`
    );
  }

  let data: PetrolimexCmsResponse;
  try {
    data = JSON.parse(rawBody) as PetrolimexCmsResponse;
  } catch (parseErr) {
    console.error(
      `[fuel-price] [TIER 1 PARSE ERROR] Không thể parse JSON (Content-Type: ${contentType}) | Preview:`,
      rawBody.slice(0, 300)
    );
    throw new Error(
      `Lỗi parse dữ liệu từ Petrolimex (nhận ${contentType}): ${extractErrorDetails(parseErr)}`
    );
  }

  const objects = Array.isArray(data?.Objects) ? data.Objects : [];
  if (objects.length === 0) {
    console.error(
      '[fuel-price] [TIER 1 EMPTY] Response JSON không có trường Objects hoặc rỗng. Keys:',
      Object.keys(data ?? {})
    );
    throw new Error('Không tìm thấy dữ liệu bảng giá từ Petrolimex.');
  }

  const matched: Partial<Record<FuelGradeKey, PetrolimexFuelItem>> = {};
  let latestModifiedIso = '';

  for (const obj of objects) {
    if (obj.LastModified && obj.LastModified > latestModifiedIso) {
      latestModifiedIso = obj.LastModified;
    }

    const grade = matchFuelGrade(obj);
    if (!grade) continue;

    const zone1 = Number(obj.Zone1Price);
    const zone2 = Number(obj.Zone2Price);
    if (!isSaneVndPrice(zone1) || !isSaneVndPrice(zone2)) {
      console.warn(
        `[fuel-price] [TIER 1 SKIP] Giá ngoài biên độ cho "${obj.Title}": zone1=${obj.Zone1Price}, zone2=${obj.Zone2Price}`
      );
      continue;
    }

    matched[grade] = {
      key: grade,
      label: GRADE_DISPLAY_LABELS[grade],
      officialTitle: (obj.Title ?? GRADE_DISPLAY_LABELS[grade]).trim(),
      zone1: Math.round(zone1),
      zone2: Math.round(zone2),
    };
  }

  if (!matched.RON_95_V || !matched.RON_95_III || !matched.E5_RON_92_II) {
    const titlesFound = objects.map((o) => o.Title ?? o.Alias ?? '(no-title)');
    console.error(
      '[fuel-price] [TIER 1 SCHEMA MISMATCH] Thiếu mặt hàng bắt buộc. Danh sách nhận được:',
      titlesFound
    );
    throw new Error(
      'Cấu trúc dữ liệu Petrolimex thiếu một trong 3 mặt hàng RON 95-V / RON 95-III / E5 RON 92-II.'
    );
  }

  const { effectiveDate, effectiveIso } = formatVietnamEffectiveDate(
    latestModifiedIso || new Date().toISOString()
  );

  const elapsedMs = Date.now() - startedAt;
  console.info(
    `[fuel-price] [TIER 1 OK - ${elapsedMs}ms] Petrolimex | ` +
      `RON 95-V: ${matched.RON_95_V.zone1}/${matched.RON_95_V.zone2} | ` +
      `RON 95-III: ${matched.RON_95_III.zone1}/${matched.RON_95_III.zone2} | ` +
      `E5 RON 92-II: ${matched.E5_RON_92_II.zone1}/${matched.E5_RON_92_II.zone2} | ` +
      `Áp dụng: ${effectiveDate}`
  );

  return {
    items: {
      RON_95_V: matched.RON_95_V,
      RON_95_III: matched.RON_95_III,
      E5_RON_92_II: matched.E5_RON_92_II,
    },
    effectiveDate,
    effectiveIso,
    fetchedAt: new Date().toISOString(),
    sourceName: 'Petrolimex Việt Nam (petrolimex.com.vn)',
    sourceUrl: 'https://www.petrolimex.com.vn/',
    sourceTier: 'petrolimex_direct',
  };
}

/**
 * TIER 2 FALLBACK: Gemini API (Interactions API + Google Search Grounding + Structured JSON Schema).
 * Executed strictly server-side using GEMINI_API_KEY only when Tier 1 fails.
 */
export async function fetchFuelPricesWithGeminiFallback(
  geminiApiKey: string
): Promise<FuelPriceApiResponse> {
  const apiKey = geminiApiKey.trim();
  if (!apiKey) {
    throw new Error('Thiếu GEMINI_API_KEY trên server cho tầng dự phòng.');
  }

  const client = new GoogleGenAI({ apiKey });
  const todayVn = formatVnClock(new Date());

  const interaction = await client.interactions.create({
    model: DEFAULT_GEMINI_FUEL_MODEL,
    store: false,
    tools: [{ type: 'google_search' }],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: GEMINI_FUEL_JSON_SCHEMA,
    },
    input: [
      `Tra cứu bảng giá bán lẻ xăng dầu mới nhất tại Việt Nam do Petrolimex (petrolimex.com.vn) công bố tính đến thời điểm hiện tại (${todayVn}, giờ Việt Nam).`,
      'Bắt buộc lấy chính xác giá Vùng 1 và Vùng 2 (đơn vị VNĐ/lít, số nguyên, không có dấu chấm/phẩy) cho đúng 3 mặt hàng xăng xe máy:',
      '1. RON 95-V (hoặc E10 RON 95-V)',
      '2. RON 95-III (hoặc E10 RON 95-III)',
      '3. E5 RON 92-II',
      'Kèm thời điểm áp dụng giá (effectiveDate theo định dạng "HH:mm DD/MM/YYYY"). Chỉ trả về JSON đúng schema.',
    ].join('\n'),
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini API không trả về nội dung JSON.');
  }

  let parsed: GeminiRawFuelResponse;
  try {
    parsed = JSON.parse(rawText) as GeminiRawFuelResponse;
  } catch {
    throw new Error('Không thể phân tích JSON trả về từ Gemini API.');
  }

  const r95v = parsed?.ron95V;
  const r95iii = parsed?.ron95III;
  const e5 = parsed?.e5Ron92II;

  if (
    !r95v ||
    !r95iii ||
    !e5 ||
    !isSaneVndPrice(r95v.zone1) ||
    !isSaneVndPrice(r95v.zone2) ||
    !isSaneVndPrice(r95iii.zone1) ||
    !isSaneVndPrice(r95iii.zone2) ||
    !isSaneVndPrice(e5.zone1) ||
    !isSaneVndPrice(e5.zone2)
  ) {
    throw new Error('Dữ liệu giá xăng từ Gemini Search Grounding không hợp lệ hoặc ngoài biên độ thực tế.');
  }

  const nowIso = new Date().toISOString();
  const effectiveDate =
    typeof parsed.effectiveDate === 'string' && parsed.effectiveDate.trim().length > 0
      ? parsed.effectiveDate.trim()
      : formatVnClock(new Date());

  return {
    items: {
      RON_95_V: {
        key: 'RON_95_V',
        label: GRADE_DISPLAY_LABELS.RON_95_V,
        officialTitle: (r95v.officialTitle || GRADE_DISPLAY_LABELS.RON_95_V).trim(),
        zone1: Math.round(r95v.zone1),
        zone2: Math.round(r95v.zone2),
      },
      RON_95_III: {
        key: 'RON_95_III',
        label: GRADE_DISPLAY_LABELS.RON_95_III,
        officialTitle: (r95iii.officialTitle || GRADE_DISPLAY_LABELS.RON_95_III).trim(),
        zone1: Math.round(r95iii.zone1),
        zone2: Math.round(r95iii.zone2),
      },
      E5_RON_92_II: {
        key: 'E5_RON_92_II',
        label: GRADE_DISPLAY_LABELS.E5_RON_92_II,
        officialTitle: (e5.officialTitle || GRADE_DISPLAY_LABELS.E5_RON_92_II).trim(),
        zone1: Math.round(e5.zone1),
        zone2: Math.round(e5.zone2),
      },
    },
    effectiveDate,
    effectiveIso: nowIso,
    fetchedAt: nowIso,
    sourceName: 'Petrolimex Việt Nam (tra cứu dự phòng qua Gemini Search)',
    sourceUrl: 'https://www.petrolimex.com.vn/',
    sourceTier: 'gemini_search_grounding',
  };
}

/**
 * 2-Tier Fuel Price Orchestrator:
 * Tier 1: Direct official Petrolimex API -> Tier 2: Gemini API with Google Search Grounding.
 */
export async function getVietnamFuelPrices(options?: {
  geminiApiKey?: string;
}): Promise<FuelPriceApiResponse> {
  try {
    return await fetchPetrolimexFuelPrices();
  } catch (tier1Error) {
    const tier1Msg = extractErrorDetails(tier1Error);
    console.warn(
      '[fuel-price] [TIER 1 FAILED] Petrolimex direct failed, attempting Tier 2 (Gemini Search Grounding):',
      tier1Msg
    );

    const apiKey = options?.geminiApiKey?.trim();
    if (!apiKey) {
      console.error(
        '[fuel-price] [TIER 2 SKIPPED] Chưa cấu hình biến môi trường GEMINI_API_KEY trong .env (server-only).'
      );
      throw new Error(
        `Tầng 1 (Petrolimex) lỗi: ${tier1Msg}. Chưa cấu hình GEMINI_API_KEY trên server cho tầng dự phòng.`
      );
    }

    try {
      const geminiResult = await fetchFuelPricesWithGeminiFallback(apiKey);
      console.info(
        `[fuel-price] [TIER 2 OK] Gemini Search Grounding | Áp dụng: ${geminiResult.effectiveDate}`
      );
      return geminiResult;
    } catch (tier2Error) {
      const tier2Msg = extractErrorDetails(tier2Error);
      console.error(
        '[fuel-price] [TIER 2 FAILED] Gemini Search Grounding also failed:',
        tier2Msg
      );
      throw new Error(
        `Cả 2 tầng lấy giá đều thất bại — Petrolimex: ${tier1Msg} | Gemini: ${tier2Msg}`
      );
    }
  }
}
