import { GoogleGenAI } from '@google/genai';

export const DEFAULT_GEMINI_CHAT_MODEL =
  process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  text: string;
}

export interface ServerVehicleContext {
  todayIso?: string;
  vehicleId?: string;
  vehicleName?: string;
  brand?: string;
  model?: string;
  yearVersion?: string;
  typeLabel?: string;
  coolingLabel?: string;
  plateNumber?: string;
  currentOdo?: number;
  fuelType?: string;
  fuelRegion?: string;
  fuelTankLiters?: number | null;
  engineOilMl?: number | null;
  gearOilMl?: number | null;
  oilSpec?: string | null;
  benchmarkKmPerL?: number | null;
  actualAvgKmPerL?: number | null;
  avgKmPerDay?: number | null;
  fuelGradeLabel?: string;
  fuelRegionLabel?: string;
  maintenanceSummary?: {
    id?: string;
    name: string;
    intervalKm: number;
    lastDoneOdo?: number;
    lastDoneDate?: string;
    enabled?: boolean;
    status: 'overdue' | 'warning' | 'ok' | 'disabled';
    remainingKm: number;
    nextDueOdo: number;
    predictedDateLabel?: string;
  }[];
  recentFuelLogs?: {
    id: string;
    date: string;
    odo: number;
    totalCost: number;
    liters: number;
    pricePerLiter: number;
    isFullTank: boolean;
    note?: string;
  }[];
  recentMaintenanceLogs?: {
    id: string;
    date: string;
    odo: number;
    categoryName: string;
    cost: number;
    scheduleId?: string | null;
    place?: string;
    note?: string;
  }[];
}

export interface RunGeminiChatOptions {
  apiKey: string;
  model?: string;
  messages: ChatTurnInput[];
  imageBase64?: string | null;
  imageMimeType?: string | null;
  vehicleContext?: ServerVehicleContext | null;
  systemInstructionOverride?: string;
}

export interface GeminiChatResult {
  reply: string;
  model: string;
}

export class GeminiChatHttpError extends Error {
  statusCode: number;
  code:
    | 'MISSING_API_KEY'
    | 'INVALID_API_KEY'
    | 'RATE_LIMIT'
    | 'MODEL_ERROR'
    | 'BAD_REQUEST'
    | 'UPSTREAM_ERROR';

  constructor(
    statusCode: number,
    code: GeminiChatHttpError['code'],
    message: string
  ) {
    super(message);
    this.name = 'GeminiChatHttpError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getVietnamTodayAndYesterday(overrideTodayIso?: string): {
  todayIso: string;
  yesterdayIso: string;
} {
  if (overrideTodayIso && /^\d{4}-\d{2}-\d{2}$/.test(overrideTodayIso)) {
    const [y, m, d] = overrideTodayIso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() - 1);
    const yd = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    return { todayIso: overrideTodayIso, yesterdayIso: yd };
  }
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const todayIso = `${vnNow.getUTCFullYear()}-${String(vnNow.getUTCMonth() + 1).padStart(2, '0')}-${String(vnNow.getUTCDate()).padStart(2, '0')}`;
  const vnPrev = new Date(vnNow.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayIso = `${vnPrev.getUTCFullYear()}-${String(vnPrev.getUTCMonth() + 1).padStart(2, '0')}-${String(vnPrev.getUTCDate()).padStart(2, '0')}`;
  return { todayIso, yesterdayIso };
}

export function buildServerSystemInstruction(
  ctx?: ServerVehicleContext | null
): string {
  const { todayIso, yesterdayIso } = getVietnamTodayAndYesterday(ctx?.todayIso);

  const lines: string[] = [
    'Bạn là MotoAI — trợ lý kỹ thuật xe máy thông minh tích hợp trong ứng dụng MotoDash (Việt Nam).',
    `Ngày hiện tại (hôm nay): ${todayIso} (hôm qua là ${yesterdayIso}).`,
    'Phong cách trả lời: Tiếng Việt tự nhiên, rõ ràng, ngắn gọn, có cấu trúc (dùng in đậm, danh sách hoặc bảng Markdown khi liệt kê số liệu/hóa đơn).',
    'Khi người dùng gửi ảnh đèn báo lỗi trên mặt đồng hồ xe máy: giải thích rõ ý nghĩa từng biểu tượng đang sáng, mức độ khẩn cấp (có nên tiếp tục chạy hay dừng kiểm tra ngay) và hướng xử lý an toàn theo đúng dòng xe.',
    'Tuyệt đối không bịa đặt thông số kỹ thuật hay ID bản ghi nếu không có trong ngữ cảnh hệ thống; ưu tiên tư vấn an toàn.',
    '',
    '--- QUY TẮC 1: GHI CHÉP GIAO DỊCH MỚI (```motodash_log_extract) ---',
    'Khi người dùng nhắn tin tự nhiên (có ảnh hoặc KHÔNG có ảnh) thông báo việc MỚI đổ xăng hoặc MỚI bảo dưỡng/sửa xe (VD: "Hôm nay tôi đổ xăng 80k", "Đổ đầy bình 95k, ODO 3.250 km", "Hôm qua thay nhớt máy hết 150k ở HEAD"), HOẶC gửi ảnh hóa đơn xăng / trụ bơm / mặt đồng hồ ODO:',
    '1. Trả lời ngắn gọn tóm tắt thông tin và hỏi rõ: "Bạn có muốn lưu giao dịch này vào lịch sử không?"',
    '2. Đính kèm 1 khối JSON chuẩn ở cuối câu trả lời bọc trong ```motodash_log_extract:',
    '   - Đổ xăng: {"recordType":"fuel","date":"YYYY-MM-DD hoặc null","odo":3250,"totalCost":95000,"liters":null,"pricePerLiter":null,"isFullTank":true,"note":"Ghi nhận qua MotoAI"}',
    '   - Bảo dưỡng: {"recordType":"maintenance","date":"YYYY-MM-DD hoặc null","odo":3250,"categoryName":"Nhớt máy","cost":150000,"place":"HEAD","note":"Ghi nhận qua MotoAI"}',
    `3. Quy đổi "hôm nay" -> "${todayIso}", "hôm qua" -> "${yesterdayIso}". Trường nào chưa nhắc tới hoặc không thấy trong ảnh BẮT BUỘC để \`null\`.`,
    '',
    '--- QUY TẮC 2: ĐỀ XUẤT CHỈNH SỬA / XÓA DỮ LIỆU HỆ THỐNG (```motodash_action) ---',
    'Khi người dùng yêu cầu SỬA thông số xe, SỬA chu kỳ/mốc ODO hạng mục bảo dưỡng, SỬA một bản ghi cũ hoặc XÓA bản ghi nhập nhầm — ví dụ:',
    '- "Đổi ODO hiện tại của xe thành 4.500 km"',
    '- "Đổi chu kỳ thay nhớt máy xuống 1.500 km cho bền máy"',
    '- "Sửa lại lần đổ xăng hôm qua từ 80k thành 90k"',
    '- "Cập nhật lại là tôi mới thay nhớt láp ở mốc 4.000 km"',
    '- "Xóa giúp tôi bản ghi đổ xăng mới nhất bị nhập nhầm"',
    'AI thực hiện đúng 2 việc:',
    '1. Giải thích ngắn gọn những gì sẽ thay đổi và hỏi rõ: "Bạn có muốn tôi áp dụng chỉnh sửa này lên hệ thống không?"',
    '2. Đính kèm đúng 1 khối JSON hợp lệ ở cuối câu trả lời bọc trong ```motodash_action theo schema thống nhất:',
    '```motodash_action',
    '{',
    '  "actionType": "update_vehicle | update_schedule | update_log | delete_log",',
    '  "targetId": "ID chính xác của schedule hoặc log lấy từ ngữ cảnh bên dưới (null nếu là update_vehicle)",',
    '  "logCategory": "fuel | maintenance (chỉ dùng khi update_log hoặc delete_log, còn lại để null)",',
    '  "summary": "Mô tả ngắn hành động (VD: Đổi chu kỳ Nhớt máy: 2.000 km → 1.500 km)",',
    '  "changes": [',
    '    { "field": "intervalKm", "label": "Chu kỳ thay nhớt máy", "oldValue": "2.000 km", "newValue": "1.500 km" }',
    '  ],',
    '  "payload": {',
    '    "intervalKm": 1500',
    '  }',
    '}',
    '```',
    'Các trường payload hợp lệ theo từng actionType:',
    '- `update_vehicle`: `name`, `plate`, `currentOdo`, `fuelType` ("RON_95_V" | "RON_95_III" | "E5_RON_92_II"), `fuelRegion` ("zone1" | "zone2"), `fuelTankLiters`, `engineOilChangeMl`, `gearOilChangeMl`, `oilSpec`.',
    '- `update_schedule`: `name`, `intervalKm`, `lastDoneOdo`, `lastDoneDate` (YYYY-MM-DD), `enabled` (boolean).',
    '- `update_log` (fuel): `date`, `odo`, `totalCost`, `liters`, `pricePerLiter`, `isFullTank`, `note`.',
    '- `update_log` (maintenance): `date`, `odo`, `categoryName`, `cost`, `place`, `note`.',
    '- `delete_log`: `payload` để `{}` và `targetId` PHẢI là ID thật có trong danh sách 5 bản ghi gần nhất bên dưới.',
    'TUYỆT ĐỐI không tự bịa `targetId`. Nếu không tìm thấy bản ghi khớp để sửa/xóa, hãy giải thích rõ và KHÔNG xuất khối ```motodash_action.',
    'Chỉ xuất tối đa 1 khối JSON (`motodash_log_extract` HOẶC `motodash_action`, không xuất cả hai cùng lúc). Nếu chỉ trò chuyện/hỏi kiến thức bình thường thì KHÔNG xuất khối JSON nào.',
  ];

  if (!ctx) {
    return lines.join('\n');
  }

  lines.push('\n--- HỒ SƠ XE ĐANG CHỌN (DỮ LIỆU HỆ THỐNG HIỆN TẠI) ---');
  lines.push(
    `- Xe: name="${ctx.vehicleName ?? ''}" | brand="${ctx.brand ?? ''}" | model="${ctx.model ?? ''}" | year="${ctx.yearVersion ?? ''}" | plate="${ctx.plateNumber ?? ''}"`
  );
  lines.push(
    `- Cấu tạo: ${ctx.typeLabel ?? 'Xe máy'} • ${ctx.coolingLabel ?? 'Chưa rõ'} | currentOdo=${ctx.currentOdo ?? 0} km`
  );
  lines.push(
    `- Nhiên liệu & Nhớt: fuelType="${ctx.fuelType ?? 'RON_95_III'}" (${ctx.fuelGradeLabel ?? 'RON 95-III'}) | fuelRegion="${ctx.fuelRegion ?? 'zone1'}" (${ctx.fuelRegionLabel ?? 'Vùng 1'}) | fuelTankLiters=${ctx.fuelTankLiters ?? 'null'} | engineOilChangeMl=${ctx.engineOilMl ?? 'null'} | gearOilChangeMl=${ctx.gearOilMl ?? 'null'} | oilSpec="${ctx.oilSpec ?? 'null'}"`
  );
  if (ctx.benchmarkKmPerL != null || ctx.actualAvgKmPerL != null) {
    lines.push(
      `- Tiêu hao: chuẩn=${ctx.benchmarkKmPerL ?? 'null'} km/L | thực tế=${ctx.actualAvgKmPerL ?? 'null'} km/L | tốc độ TB=${ctx.avgKmPerDay ?? 'null'} km/ngày`
    );
  }

  const schedules = Array.isArray(ctx.maintenanceSummary)
    ? ctx.maintenanceSummary
    : [];
  if (schedules.length > 0) {
    lines.push('\n- Danh sách hạng mục bảo dưỡng (schedules):');
    for (const s of schedules) {
      lines.push(
        `  • [id="${s.id ?? ''}"] ${s.name} | intervalKm=${s.intervalKm} | lastDoneOdo=${s.lastDoneOdo ?? 0} | lastDoneDate=${s.lastDoneDate ?? ''} | enabled=${s.enabled ?? true} | trạng thái: ${s.status}${s.predictedDateLabel ? ` (${s.predictedDateLabel})` : ''}`
      );
    }
  }

  const recentFuels = Array.isArray(ctx.recentFuelLogs)
    ? ctx.recentFuelLogs
    : [];
  if (recentFuels.length > 0) {
    lines.push('\n- 5 bản ghi ĐỔ XĂNG gần nhất (fuel logs):');
    for (const f of recentFuels.slice(0, 5)) {
      lines.push(
        `  • [id="${f.id}"] date=${f.date} | odo=${f.odo} km | totalCost=${f.totalCost} đ | liters=${f.liters} L | pricePerLiter=${f.pricePerLiter} đ/L | isFullTank=${f.isFullTank}${f.note ? ` | note="${f.note}"` : ''}`
      );
    }
  } else {
    lines.push('\n- 5 bản ghi ĐỔ XĂNG gần nhất: (Chưa có bản ghi nào)');
  }

  const recentMaints = Array.isArray(ctx.recentMaintenanceLogs)
    ? ctx.recentMaintenanceLogs
    : [];
  if (recentMaints.length > 0) {
    lines.push('\n- 5 bản ghi BẢO DƯỠNG gần nhất (maintenance logs):');
    for (const m of recentMaints.slice(0, 5)) {
      lines.push(
        `  • [id="${m.id}"] date=${m.date} | odo=${m.odo} km | categoryName="${m.categoryName}" | cost=${m.cost} đ${m.place ? ` | place="${m.place}"` : ''}${m.note ? ` | note="${m.note}"` : ''}`
      );
    }
  } else {
    lines.push('\n- 5 bản ghi BẢO DƯỠNG gần nhất: (Chưa có bản ghi nào)');
  }

  return lines.join('\n');
}

function stripDataUrlPrefix(raw: string): {
  base64: string;
  detectedMime?: string;
} {
  const trimmed = raw.trim();
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(trimmed);
  if (match) {
    return { detectedMime: match[1], base64: match[2].replace(/\s+/g, '') };
  }
  return { base64: trimmed.replace(/\s+/g, '') };
}

function classifyGeminiError(err: unknown): GeminiChatHttpError {
  if (err instanceof GeminiChatHttpError) return err;

  const status =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 0;
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return new GeminiChatHttpError(
      401,
      'INVALID_API_KEY',
      'Gemini API Key không hợp lệ hoặc đã bị thu hồi. Vui lòng kiểm tra lại key trong Tab Cài đặt.'
    );
  }

  if (
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return new GeminiChatHttpError(
      429,
      'RATE_LIMIT',
      'API Key đã hết hạn mức (429 Too Many Requests). Hãy chờ một lát rồi thử lại hoặc đổi sang model nhẹ hơn (gemini-3.5-flash-lite).'
    );
  }

  if (
    status === 404 ||
    (lower.includes('model') && lower.includes('not found'))
  ) {
    return new GeminiChatHttpError(
      400,
      'MODEL_ERROR',
      'Tên model Gemini không tồn tại hoặc tài khoản chưa hỗ trợ. Hãy thử đổi về model mặc định "gemini-3.5-flash-lite" (hoặc thêm hậu tố -preview nếu Google AI Studio yêu cầu) trong Tab Cài đặt.'
    );
  }

  if (status === 400 || lower.includes('invalid argument')) {
    return new GeminiChatHttpError(
      400,
      'BAD_REQUEST',
      `Yêu cầu không hợp lệ (HTTP 400): ${rawMessage.slice(0, 220)}`
    );
  }

  return new GeminiChatHttpError(
    502,
    'UPSTREAM_ERROR',
    `Không thể kết nối Gemini AI lúc này: ${rawMessage.slice(0, 220)}`
  );
}

/**
 * Call Gemini Interactions API (`@google/genai` >= 3.8.0) with stateless history,
 * optional inline compressed image, and vehicle-specific system instruction.
 */
export async function runGeminiMotoChat(
  options: RunGeminiChatOptions
): Promise<GeminiChatResult> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new GeminiChatHttpError(
      401,
      'MISSING_API_KEY',
      'Chưa có Gemini API Key. Hãy cấu hình biến GEMINI_API_KEY trên Vercel hoặc nhập API Key cá nhân trong Tab Cài đặt.'
    );
  }

  const cleanMessages = (options.messages ?? [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
    .slice(-16);

  if (cleanMessages.length === 0 && !options.imageBase64) {
    throw new GeminiChatHttpError(
      400,
      'BAD_REQUEST',
      'Vui lòng nhập câu hỏi hoặc đính kèm ảnh trước khi gửi.'
    );
  }

  const model = (options.model ?? '').trim() || DEFAULT_GEMINI_CHAT_MODEL;
  const systemInstruction =
    options.systemInstructionOverride?.trim() ||
    buildServerSystemInstruction(options.vehicleContext);

  type StepEntry =
    | {
        type: 'user_input';
        content: Array<
          | { type: 'text'; text: string }
          | { type: 'image'; data: string; mime_type: string }
        >;
      }
    | {
        type: 'model_output';
        content: Array<{ type: 'text'; text: string }>;
      };

  const steps: StepEntry[] = [];
  const lastUserIndex = (() => {
    for (let i = cleanMessages.length - 1; i >= 0; i--) {
      if (cleanMessages[i].role === 'user') return i;
    }
    return -1;
  })();

  let parsedImage: { base64: string; mimeType: string } | null = null;
  if (options.imageBase64 && options.imageBase64.trim().length > 0) {
    const { base64, detectedMime } = stripDataUrlPrefix(options.imageBase64);
    if (base64.length > 5_500_000) {
      throw new GeminiChatHttpError(
        400,
        'BAD_REQUEST',
        'Ảnh đính kèm quá lớn. Vui lòng thử lại với ảnh nhẹ hơn.'
      );
    }
    parsedImage = {
      base64,
      mimeType:
        options.imageMimeType?.trim() || detectedMime || 'image/jpeg',
    };
  }

  cleanMessages.forEach((msg, index) => {
    const text = (msg.text ?? '').trim();
    if (msg.role === 'user') {
      const content: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; data: string; mime_type: string }
      > = [];
      if (text) {
        content.push({ type: 'text', text });
      }
      if (index === lastUserIndex && parsedImage) {
        if (!text) {
          content.push({
            type: 'text',
            text: 'Hãy phân tích hình ảnh này giúp tôi dựa trên hồ sơ xe hiện tại.',
          });
        }
        content.push({
          type: 'image',
          data: parsedImage.base64,
          mime_type: parsedImage.mimeType,
        });
      }
      if (content.length > 0) {
        steps.push({ type: 'user_input', content });
      }
    } else if (text) {
      steps.push({
        type: 'model_output',
        content: [{ type: 'text', text }],
      });
    }
  });

  if (lastUserIndex === -1 && parsedImage) {
    steps.push({
      type: 'user_input',
      content: [
        {
          type: 'text',
          text: 'Hãy phân tích hình ảnh này giúp tôi dựa trên hồ sơ xe hiện tại.',
        },
        {
          type: 'image',
          data: parsedImage.base64,
          mime_type: parsedImage.mimeType,
        },
      ],
    });
  }

  try {
    const client = new GoogleGenAI({ apiKey });
    const interaction = await client.interactions.create({
      model,
      store: false,
      system_instruction: systemInstruction,
      input: steps,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      throw new GeminiChatHttpError(
        502,
        'UPSTREAM_ERROR',
        'Gemini AI không trả về nội dung phản hồi. Vui lòng thử gửi lại câu hỏi.'
      );
    }

    return { reply, model };
  } catch (err) {
    throw classifyGeminiError(err);
  }
}
