import type {
  ExtractedFuelDraft,
  ExtractedLogDraft,
  ExtractedMaintenanceDraft,
  MotoAiActionDiffItem,
  MotoAiActionProposal,
  MotoAiActionType,
} from '../types/motodash';

export interface ParsedAiDirectiveResult {
  /** Clean reply text with any raw motodash_log_extract / motodash_fuel_extract / motodash_action block stripped */
  cleanText: string;
  /** Validated structured fuel or maintenance new-record draft, if present */
  extract: ExtractedLogDraft | null;
  /** Validated system edit/delete action proposal, if present */
  actionProposal: MotoAiActionProposal | null;
}

const DIRECTIVE_BLOCK_REGEX =
  /```[ \t]*(motodash_action|motodash_log_extract|motodash_fuel_extract)[ \t]*\r?\n([\s\S]*?)```/i;

const VALID_ACTION_TYPES = new Set<MotoAiActionType>([
  'update_vehicle',
  'update_schedule',
  'update_log',
  'delete_log',
]);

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

function parseActionProposalObject(
  obj: Record<string, unknown>
): MotoAiActionProposal | null {
  const rawAction =
    typeof obj.actionType === 'string'
      ? (obj.actionType.trim().toLowerCase() as MotoAiActionType)
      : null;

  if (!rawAction || !VALID_ACTION_TYPES.has(rawAction)) {
    return null;
  }

  const targetId = parseCleanString(obj.targetId, 120);
  if (rawAction !== 'update_vehicle' && !targetId) {
    return null;
  }

  const rawCategory =
    typeof obj.logCategory === 'string'
      ? obj.logCategory.trim().toLowerCase()
      : null;
  const logCategory: 'fuel' | 'maintenance' | null =
    rawCategory === 'fuel' || rawCategory === 'maintenance'
      ? rawCategory
      : null;

  if (
    (rawAction === 'update_log' || rawAction === 'delete_log') &&
    !logCategory
  ) {
    return null;
  }

  const rawPayload = obj.payload;
  const payload: Record<string, unknown> =
    rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
      ? (rawPayload as Record<string, unknown>)
      : {};

  if (rawAction !== 'delete_log' && Object.keys(payload).length === 0) {
    return null;
  }

  const summary =
    parseCleanString(obj.summary, 200) ??
    (rawAction === 'update_vehicle'
      ? 'Cập nhật thông số xe'
      : rawAction === 'update_schedule'
        ? 'Cập nhật hạng mục bảo dưỡng'
        : rawAction === 'update_log'
          ? 'Chỉnh sửa bản ghi lịch sử'
          : 'Xóa bản ghi lịch sử');

  const changes: MotoAiActionDiffItem[] = [];
  if (Array.isArray(obj.changes)) {
    for (const item of obj.changes) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      const field = parseCleanString(rec.field, 60) ?? 'field';
      const label = parseCleanString(rec.label, 120) ?? field;
      const oldValue =
        rec.oldValue !== undefined && rec.oldValue !== null
          ? String(rec.oldValue).slice(0, 120)
          : '—';
      const newValue =
        rec.newValue !== undefined && rec.newValue !== null
          ? String(rec.newValue).slice(0, 120)
          : '—';
      changes.push({ field, label, oldValue, newValue });
    }
  }

  return {
    actionType: rawAction,
    targetId: rawAction === 'update_vehicle' ? null : targetId,
    logCategory:
      rawAction === 'update_log' || rawAction === 'delete_log'
        ? logCategory
        : null,
    summary,
    changes,
    payload,
  };
}

/**
 * Unified, crash-proof parser for MotoAI replies.
 * Safely strips and parses either:
 * - ```motodash_action (propose system edit / delete)
 * - ```motodash_log_extract (or legacy ```motodash_fuel_extract) (new fuel / maintenance record)
 */
export function parseLogExtractFromAiReply(
  rawReply: string
): ParsedAiDirectiveResult {
  if (!rawReply) {
    return { cleanText: '', extract: null, actionProposal: null };
  }

  const match = DIRECTIVE_BLOCK_REGEX.exec(rawReply);
  if (!match) {
    return { cleanText: rawReply.trim(), extract: null, actionProposal: null };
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
      `[MotoAI] Lỗi JSON.parse khối ${tagName}, hiển thị văn bản thường:`,
      err
    );
    return {
      cleanText: strippedText || rawReply.trim(),
      extract: null,
      actionProposal: null,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      cleanText: strippedText || rawReply.trim(),
      extract: null,
      actionProposal: null,
    };
  }

  const obj = parsed as Record<string, unknown>;

  // Branch A: System Action Proposal (`motodash_action`)
  if (tagName === 'motodash_action') {
    const actionProposal = parseActionProposalObject(obj);
    return {
      cleanText: strippedText || rawReply.trim(),
      extract: null,
      actionProposal,
    };
  }

  // Branch B: New Record Extraction (`motodash_log_extract` / legacy `motodash_fuel_extract`)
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
      return {
        cleanText: strippedText || rawReply.trim(),
        extract: null,
        actionProposal: null,
      };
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
      actionProposal: null,
    };
  }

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
    return {
      cleanText: strippedText || rawReply.trim(),
      extract: null,
      actionProposal: null,
    };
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
    actionProposal: null,
  };
}
