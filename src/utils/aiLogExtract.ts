import type {
  ExtractedFuelDraft,
  ExtractedLogDraft,
  ExtractedMaintenanceDraft,
} from '../types/motodash';

export interface ParsedAiLogExtractResult {
  /** Clean reply text with any raw motodash_log_extract / motodash_fuel_extract JSON block stripped out */
  cleanText: string;
  /** Validated structured fuel or maintenance draft if present & valid, else null */
  extract: ExtractedLogDraft | null;
}

// Unified regex supporting both the new `motodash_log_extract` and legacy `motodash_fuel_extract` blocks
const UNIFIED_EXTRACT_REGEX =
  /```[ \t]*(motodash_log_extract|motodash_fuel_extract)[ \t]*\r?\n([\s\S]*?)```/i;

function parseNumericValue(
  val: unknown,
  allowZero: boolean = false
): number | null {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    return allowZero ? (val >= 0 ? val : null) : val > 0 ? val : null;
  }
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(/[^\d.,]/g, '');
    if (!cleaned) return null;
    // Handle Vietnamese thousand dots (e.g. "95.000") vs decimals (e.g. "5.29" / "5,29")
    const normalized = /^\d{1,3}(\.\d{3})+$/.test(cleaned)
      ? cleaned.replace(/\./g, '')
      : cleaned.replace(',', '.');
    const n = Number(normalized);
    if (!Number.isFinite(n)) return null;
    return allowZero ? (n >= 0 ? n : null) : n > 0 ? n : null;
  }
  return null;
}

function parseIsoDateOrNull(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
    return null;
  }
  return trimmed;
}

function parseCleanString(val: unknown, maxLen: number = 160): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : null;
}

/**
 * Safely extract and strip ```motodash_log_extract (or legacy ```motodash_fuel_extract)
 * from a MotoAI reply. Never throws on malformed JSON — always degrades gracefully to plain text.
 */
export function parseLogExtractFromAiReply(
  rawReply: string
): ParsedAiLogExtractResult {
  if (!rawReply) {
    return { cleanText: '', extract: null };
  }

  const match = UNIFIED_EXTRACT_REGEX.exec(rawReply);
  if (!match) {
    return { cleanText: rawReply.trim(), extract: null };
  }

  const tagName = (match[1] ?? '').toLowerCase();
  const rawJson = (match[2] ?? '').trim();
  const strippedText = rawReply
    .replace(match[0], '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    console.warn(
      '[MotoAI] Lỗi JSON.parse khối trích xuất, hiển thị tin nhắn văn bản thường:',
      err
    );
    return {
      cleanText: strippedText || rawReply.trim(),
      extract: null,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      cleanText: strippedText || rawReply.trim(),
      extract: null,
    };
  }

  const obj = parsed as Record<string, unknown>;
  const rawType =
    typeof obj.recordType === 'string'
      ? obj.recordType.trim().toLowerCase()
      : '';

  const isMaintenance =
    tagName !== 'motodash_fuel_extract' &&
    (rawType === 'maintenance' ||
      (rawType !== 'fuel' &&
        (obj.categoryName !== undefined ||
          (obj.cost !== undefined &&
            obj.totalCost === undefined &&
            obj.liters === undefined))));

  const date = parseIsoDateOrNull(obj.date);
  const rawOdo = parseNumericValue(obj.odo, false);
  const odo = rawOdo !== null ? Math.round(rawOdo) : null;
  const note = parseCleanString(obj.note, 160);

  if (isMaintenance) {
    const categoryName =
      parseCleanString(obj.categoryName, 120) ??
      parseCleanString(obj.title, 120);
    const rawCost = parseNumericValue(obj.cost ?? obj.totalCost, true);
    const cost = rawCost !== null ? Math.round(rawCost) : null;
    const place =
      parseCleanString(obj.place, 120) ?? parseCleanString(obj.location, 120);

    if (categoryName === null && cost === null && odo === null) {
      return { cleanText: strippedText || rawReply.trim(), extract: null };
    }

    const maintExtract: ExtractedMaintenanceDraft = {
      recordType: 'maintenance',
      date,
      odo,
      categoryName,
      cost,
      place,
      note,
    };

    return {
      cleanText: strippedText,
      extract: maintExtract,
    };
  }

  // Fuel extraction (both `motodash_log_extract` with recordType="fuel" and legacy `motodash_fuel_extract`)
  const rawTotalCost = parseNumericValue(obj.totalCost ?? obj.cost, false);
  const rawLiters = parseNumericValue(obj.liters, false);
  const rawPrice = parseNumericValue(obj.pricePerLiter, false);

  const totalCost = rawTotalCost !== null ? Math.round(rawTotalCost) : null;
  const liters = rawLiters !== null ? Number(rawLiters.toFixed(2)) : null;
  const pricePerLiter =
    rawPrice !== null && rawPrice >= 1000 && rawPrice <= 200000
      ? Math.round(rawPrice)
      : null;
  const isFullTank =
    typeof obj.isFullTank === 'boolean' ? obj.isFullTank : true;

  if (
    odo === null &&
    totalCost === null &&
    liters === null &&
    pricePerLiter === null
  ) {
    return { cleanText: strippedText || rawReply.trim(), extract: null };
  }

  const fuelExtract: ExtractedFuelDraft = {
    recordType: 'fuel',
    date,
    odo,
    totalCost,
    liters,
    pricePerLiter,
    isFullTank,
    note,
  };

  return {
    cleanText: strippedText,
    extract: fuelExtract,
  };
}
