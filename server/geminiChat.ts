import { GoogleGenAI } from '@google/genai';

export const DEFAULT_GEMINI_CHAT_MODEL =
  process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  text: string;
}

export interface ServerVehicleContext {
  todayIso?: string;
  vehicleName?: string;
  brand?: string;
  model?: string;
  yearVersion?: string;
  typeLabel?: string;
  coolingLabel?: string;
  plateNumber?: string;
  currentOdo?: number;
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
    name: string;
    status: 'overdue' | 'warning' | 'ok';
    remainingKm: number;
    nextDueOdo: number;
    intervalKm: number;
    predictedDateLabel?: string;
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
    'Tuyệt đối không bịa đặt thông số kỹ thuật nếu không có trong ngữ cảnh xe hoặc kiến thức chắc chắn; ưu tiên tư vấn an toàn.',
    '',
    '--- QUY TẮC NHẬN DIỆN Ý ĐỊNH GHI CHÉP ĐỔ XĂNG & BẢO DƯỠNG (TIN NHẮN CHỮ HOẶC ẢNH) ---',
    'Khi người dùng nhắn tin tự nhiên (có ảnh hoặc KHÔNG có ảnh) thông báo việc vừa đổ xăng, vừa bảo dưỡng/sửa xe (VD: "Hôm nay tôi đổ xăng 80k", "Đổ đầy bình 95k, ODO 3.250 km", "Hôm qua thay nhớt máy hết 150k ở HEAD"), HOẶC gửi ảnh hóa đơn xăng / trụ bơm / mặt đồng hồ ODO / hóa đơn sửa xe:',
    '1. Trả lời ngắn gọn bằng tiếng Việt, tóm tắt chính xác thông tin vừa đọc/hiểu và kết thúc bằng câu hỏi: "Bạn có muốn lưu giao dịch này vào lịch sử không?"',
    '2. BẮT BUỘC đính kèm đúng 1 khối JSON hợp lệ ở cuối câu trả lời, bọc trong thẻ đánh dấu ```motodash_log_extract:',
    '   - Nếu là ĐỔ XĂNG (recordType = "fuel"):',
    '```motodash_log_extract',
    '{',
    '  "recordType": "fuel",',
    `  "date": "${todayIso}",`,
    '  "odo": 3250,',
    '  "totalCost": 95000,',
    '  "liters": null,',
    '  "pricePerLiter": null,',
    '  "isFullTank": true,',
    '  "note": "Ghi nhận qua MotoAI"',
    '}',
    '```',
    '   - Nếu là BẢO DƯỠNG / THAY ĐỒ / SỬA CHỮA (recordType = "maintenance"):',
    '```motodash_log_extract',
    '{',
    '  "recordType": "maintenance",',
    `  "date": "${yesterdayIso}",`,
    '  "odo": 3250,',
    '  "categoryName": "Nhớt máy",',
    '  "cost": 150000,',
    '  "place": "HEAD",',
    '  "note": "Ghi nhận qua MotoAI"',
    '}',
    '```',
    `3. QUY TẮC NGÀY & CHỐNG BỊA SỐ: Tự quy đổi chính xác "hôm nay" -> "${todayIso}", "hôm qua" -> "${yesterdayIso}". Nếu không thấy hoặc không nhắc đến ngày thì để \`null\`. Bất kỳ trường nào người dùng CHƯA nhắc tới hoặc KHÔNG thấy rõ trong ảnh (ví dụ chỉ nói "đổ xăng 80k" chưa nói ODO hay số lít, hoặc ảnh hóa đơn không có ODO) BẮT BUỘC để \`null\`, tuyệt đối không tự đoán hay tự lấy ODO cũ của xe điền vào JSON.`,
    '4. Nếu người dùng chỉ hỏi kiến thức, hỏi tư vấn, xem lịch bảo dưỡng hoặc hỏi đèn báo lỗi (KHÔNG ghi nhận giao dịch đổ xăng/bảo dưỡng thực tế), TUYỆT ĐỐI KHÔNG xuất khối ```motodash_log_extract.',
  ];

  if (!ctx) {
    return lines.join('\n');
  }

  lines.push('\n--- HỒ SƠ XE ĐANG CHỌN CỦA NGƯỜI DÙNG ---');
  if (ctx.vehicleName) {
    lines.push(
      `- Xe: ${ctx.vehicleName} (${ctx.brand ?? ''} ${ctx.model ?? ''} • ${ctx.yearVersion ?? ''})`.trim()
    );
  }
  if (ctx.typeLabel || ctx.coolingLabel) {
    lines.push(
      `- Cấu tạo: ${ctx.typeLabel ?? 'Xe máy'} • Làm mát: ${ctx.coolingLabel ?? 'Chưa rõ'}${ctx.plateNumber ? ` • Biển số: ${ctx.plateNumber}` : ''}`
    );
  }
  if (typeof ctx.currentOdo === 'number') {
    lines.push(`- ODO hiện tại: ${ctx.currentOdo.toLocaleString('vi-VN')} km`);
  }
  if (ctx.fuelTankLiters != null) {
    lines.push(`- Dung tích bình xăng: ${ctx.fuelTankLiters} lít`);
  }
  if (ctx.engineOilMl != null) {
    lines.push(
      `- Dung tích nhớt máy (thay định kỳ): ${ctx.engineOilMl} ml${ctx.oilSpec ? ` • Chuẩn nhớt: ${ctx.oilSpec}` : ''}`
    );
  } else if (ctx.oilSpec) {
    lines.push(`- Chuẩn nhớt khuyến nghị: ${ctx.oilSpec}`);
  }
  if (ctx.gearOilMl != null) {
    lines.push(`- Dung tích nhớt láp (xe ga): ${ctx.gearOilMl} ml`);
  }
  if (ctx.benchmarkKmPerL != null || ctx.actualAvgKmPerL != null) {
    const parts: string[] = [];
    if (ctx.benchmarkKmPerL != null) {
      parts.push(`Chuẩn hãng ~${ctx.benchmarkKmPerL} km/L`);
    }
    if (ctx.actualAvgKmPerL != null) {
      parts.push(`Thực tế gần đây ~${ctx.actualAvgKmPerL} km/L`);
    }
    lines.push(`- Tiêu hao nhiên liệu: ${parts.join(' | ')}`);
  }
  if (ctx.avgKmPerDay != null) {
    lines.push(`- Tốc độ chạy trung bình: ~${ctx.avgKmPerDay} km/ngày`);
  }
  if (ctx.fuelGradeLabel) {
    lines.push(
      `- Loại xăng mặc định: ${ctx.fuelGradeLabel} (${ctx.fuelRegionLabel ?? 'Vùng 1'})`
    );
  }

  const items = Array.isArray(ctx.maintenanceSummary)
    ? ctx.maintenanceSummary
    : [];
  if (items.length > 0) {
    lines.push('- Tình trạng các hạng mục bảo dưỡng định kỳ:');
    for (const item of items.slice(0, 12)) {
      const statusText =
        item.status === 'overdue'
          ? `QUÁ HẠN ${Math.abs(item.remainingKm).toLocaleString('vi-VN')} km`
          : item.status === 'warning'
            ? `SẮP ĐẾN HẠN (còn ${item.remainingKm.toLocaleString('vi-VN')} km)`
            : `Bình thường (còn ${item.remainingKm.toLocaleString('vi-VN')} km)`;
      const dateHint = item.predictedDateLabel
        ? ` • ${item.predictedDateLabel}`
        : '';
      lines.push(
        `  • ${item.name}: ${statusText} (mốc tiếp theo ${item.nextDueOdo.toLocaleString('vi-VN')} km, chu kỳ ${item.intervalKm.toLocaleString('vi-VN')} km${dateHint})`
      );
    }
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
