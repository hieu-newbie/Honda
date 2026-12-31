import type { AiChatMessage, VehicleAiContext } from '../types/motodash';
import { buildClientSystemInstruction } from '../utils/aiContext';

export const AI_CONFIG_STORAGE_KEY = 'motodash-ai-config-v1';
export const AI_CHATS_STORAGE_KEY = 'motodash-ai-chats-v1';
export const AI_CONFIG_CHANGED_EVENT = 'motodash:ai-config-changed';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export interface GeminiModelPreset {
  id: string;
  label: string;
  badge: string;
  description: string;
}

export const GEMINI_MODEL_PRESETS: GeminiModelPreset[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    badge: 'Mặc định',
    description: 'Nhanh nhất, tiết kiệm hạn mức, hỗ trợ đọc ảnh hóa đơn & đồng hồ tốt',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    badge: 'Cân bằng',
    description: 'Đa nhiệm mạnh, giải thích kỹ thuật chi tiết & mượt mà',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    badge: 'Chuyên sâu',
    description: 'Suy luận chuyên sâu cho các ca chẩn đoán lỗi phức tạp',
  },
];

export interface LocalAiConfig {
  apiKey: string;
  model: string;
}

export type MotoAiErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'RATE_LIMIT'
  | 'MODEL_ERROR'
  | 'OFFLINE'
  | 'NETWORK_ERROR'
  | 'SERVER_UNAVAILABLE'
  | 'BAD_REQUEST'
  | 'UNKNOWN';

export class MotoAiError extends Error {
  code: MotoAiErrorCode;
  needsSettings: boolean;

  constructor(
    code: MotoAiErrorCode,
    message: string,
    needsSettings: boolean = false
  ) {
    super(message);
    this.name = 'MotoAiError';
    this.code = code;
    this.needsSettings = needsSettings;
  }
}

export function loadLocalAiConfig(): LocalAiConfig {
  if (typeof window === 'undefined') {
    return { apiKey: '', model: DEFAULT_GEMINI_MODEL };
  }
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) {
      return { apiKey: '', model: DEFAULT_GEMINI_MODEL };
    }
    const parsed = JSON.parse(raw) as Partial<LocalAiConfig>;
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : DEFAULT_GEMINI_MODEL,
    };
  } catch {
    return { apiKey: '', model: DEFAULT_GEMINI_MODEL };
  }
}

export function saveLocalAiConfig(patch: Partial<LocalAiConfig>): LocalAiConfig {
  const current = loadLocalAiConfig();
  const next: LocalAiConfig = {
    apiKey:
      patch.apiKey !== undefined ? patch.apiKey.trim() : current.apiKey,
    model:
      patch.model !== undefined
        ? patch.model.trim() || DEFAULT_GEMINI_MODEL
        : current.model,
  };
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(AI_CONFIG_CHANGED_EVENT));
  }
  return next;
}

export function clearLocalAiApiKey(): LocalAiConfig {
  return saveLocalAiConfig({ apiKey: '' });
}

type StoredChatsMap = Record<string, AiChatMessage[]>;
const MAX_STORED_MESSAGES_PER_VEHICLE = 24;

function loadAllChatsMap(): StoredChatsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(AI_CHATS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as StoredChatsMap;
  } catch {
    return {};
  }
}

function persistAllChatsMap(map: StoredChatsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AI_CHATS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // QuotaExceededError fallback: strip older thumbnails and retry
    const slimMap: StoredChatsMap = {};
    for (const [vid, msgs] of Object.entries(map)) {
      slimMap[vid] = msgs.slice(-12).map((m, idx, arr) => ({
        ...m,
        imageThumbnail: idx >= arr.length - 3 ? m.imageThumbnail : undefined,
      }));
    }
    try {
      window.localStorage.setItem(AI_CHATS_STORAGE_KEY, JSON.stringify(slimMap));
    } catch {
      // Ignore if browser storage is completely full
    }
  }
}

export function loadVehicleChatHistory(vehicleId: string): AiChatMessage[] {
  if (!vehicleId) return [];
  const map = loadAllChatsMap();
  const list = map[vehicleId];
  return Array.isArray(list) ? list : [];
}

export function saveVehicleChatHistory(
  vehicleId: string,
  messages: AiChatMessage[]
): void {
  if (!vehicleId) return;
  const map = loadAllChatsMap();
  map[vehicleId] = messages.slice(-MAX_STORED_MESSAGES_PER_VEHICLE);
  persistAllChatsMap(map);
}

export function clearVehicleChatHistory(vehicleId: string): void {
  if (!vehicleId) return;
  const map = loadAllChatsMap();
  delete map[vehicleId];
  persistAllChatsMap(map);
}

export function clearAllChatHistories(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(AI_CHATS_STORAGE_KEY);
}

function classifyDirectClientError(err: unknown): MotoAiError {
  if (err instanceof MotoAiError) return err;

  const status =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 0;
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed')
  ) {
    return new MotoAiError(
      'NETWORK_ERROR',
      'Không thể kết nối tới máy chủ Google AI. Hãy kiểm tra kết nối mạng Internet của bạn.'
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return new MotoAiError(
      'INVALID_API_KEY',
      'API Key cá nhân không hợp lệ hoặc đã hết hiệu lực (400/401). Hãy kiểm tra lại trong Tab Cài đặt.',
      true
    );
  }

  if (
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return new MotoAiError(
      'RATE_LIMIT',
      'API Key đã vượt hạn mức yêu cầu (429). Vui lòng chờ khoảng 1 phút rồi thử lại hoặc chuyển sang model nhẹ hơn (gemini-3.5-flash-lite).'
    );
  }

  if (
    status === 404 ||
    (lower.includes('model') && lower.includes('not found'))
  ) {
    return new MotoAiError(
      'MODEL_ERROR',
      'Model AI vừa chọn không tồn tại hoặc tài khoản chưa hỗ trợ. Hãy kiểm tra lại tên model (mặc định "gemini-3.5-flash-lite" hoặc thêm hậu tố -preview) trong Tab Cài đặt.',
      true
    );
  }

  if (status === 400 || lower.includes('invalid argument')) {
    return new MotoAiError(
      'INVALID_API_KEY',
      `Yêu cầu bị từ chối (400): ${rawMessage.slice(0, 200)} — Hãy kiểm tra lại API Key và tên model trong Tab Cài đặt.`,
      true
    );
  }

  return new MotoAiError(
    'UNKNOWN',
    `Không thể nhận phản hồi từ Gemini AI: ${rawMessage.slice(0, 220)}`
  );
}

export interface SendMotoAiOptions {
  messages: { role: 'user' | 'assistant'; text: string }[];
  imageBase64?: string | null;
  imageMimeType?: string | null;
  vehicleContext: VehicleAiContext | null;
}

export interface SendMotoAiResponse {
  reply: string;
  model: string;
  mode: 'byok_direct' | 'server_api';
}

function normalizeInlineBase64(
  raw: string,
  fallbackMime?: string | null
): { data: string; mimeType: string } {
  const trimmed = raw.trim();
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(trimmed);
  if (match) {
    return {
      mimeType: fallbackMime?.trim() || match[1],
      data: match[2].replace(/\s+/g, ''),
    };
  }
  return {
    mimeType: fallbackMime?.trim() || 'image/jpeg',
    data: trimmed.replace(/\s+/g, ''),
  };
}

/**
 * Send a multimodal chat turn to Gemini AI:
 * - Priority 1 (BYOK): If user saved a personal Gemini API Key in Settings, call Google AI directly
 *   from the browser (key stays 100% local, works even on GitHub Pages!).
 * - Priority 2 (Server): Otherwise call `/api/chat` on Vercel / local Vite dev server.
 */
export async function sendMotoAiMessage(
  options: SendMotoAiOptions
): Promise<SendMotoAiResponse> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new MotoAiError(
      'OFFLINE',
      'Thiết bị đang ngoại tuyến (Offline). Cần có kết nối Internet để trò chuyện với MotoAI.'
    );
  }

  const config = loadLocalAiConfig();
  const model = config.model || DEFAULT_GEMINI_MODEL;
  const inlineImage = options.imageBase64?.trim()
    ? normalizeInlineBase64(options.imageBase64, options.imageMimeType)
    : null;

  // PRIORITY 1: Personal BYOK key -> direct Google AI call via lazy-loaded @google/genai
  if (config.apiKey) {
    try {
      const { GoogleGenAI } = await import('@google/genai');
      const client = new GoogleGenAI({ apiKey: config.apiKey });
      const systemInstruction = buildClientSystemInstruction(
        options.vehicleContext
      );

      type StepItem =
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

      const historyWindow = options.messages.slice(-16);
      let lastUserIdx = -1;
      for (let i = historyWindow.length - 1; i >= 0; i--) {
        if (historyWindow[i].role === 'user') {
          lastUserIdx = i;
          break;
        }
      }

      const steps: StepItem[] = [];
      historyWindow.forEach((msg, idx) => {
        const text = msg.text.trim();
        if (msg.role === 'user') {
          const content: Array<
            | { type: 'text'; text: string }
            | { type: 'image'; data: string; mime_type: string }
          > = [];
          if (text) {
            content.push({ type: 'text', text });
          }
          if (idx === lastUserIdx && inlineImage) {
            if (!text) {
              content.push({
                type: 'text',
                text: 'Hãy phân tích hình ảnh này giúp tôi dựa trên hồ sơ xe hiện tại.',
              });
            }
            content.push({
              type: 'image',
              data: inlineImage.data,
              mime_type: inlineImage.mimeType,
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

      const interaction = await client.interactions.create({
        model,
        store: false,
        system_instruction: systemInstruction,
        input: steps,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        throw new MotoAiError(
          'UNKNOWN',
          'Gemini AI không trả về nội dung phản hồi. Hãy thử gửi lại.'
        );
      }

      return { reply, model, mode: 'byok_direct' };
    } catch (err) {
      throw classifyDirectClientError(err);
    }
  }

  // PRIORITY 2: Vercel Serverless / Local Vite dev endpoint `/api/chat`
  let res: Response;
  try {
    res = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        messages: options.messages.slice(-16),
        imageBase64: inlineImage?.data ?? null,
        imageMimeType: inlineImage?.mimeType ?? null,
        model,
        vehicleContext: options.vehicleContext,
      }),
    });
  } catch {
    throw new MotoAiError(
      'NETWORK_ERROR',
      'Không thể kết nối tới máy chủ `/api/chat`. Hãy kiểm tra mạng hoặc nhập Gemini API Key cá nhân trong Tab Cài đặt.',
      true
    );
  }

  interface ChatApiResponseBody {
    reply?: string;
    model?: string;
    code?: string;
    error?: string;
  }

  const contentType = res.headers.get('content-type') ?? '';
  let parsedBody: ChatApiResponseBody | null = null;

  if (contentType.includes('application/json')) {
    try {
      parsedBody = (await res.json()) as ChatApiResponseBody;
    } catch {
      parsedBody = null;
    }
  }

  if (!res.ok) {
    if (res.status === 404) {
      throw new MotoAiError(
        'SERVER_UNAVAILABLE',
        'Trang web hiện đang chạy trên máy chủ tĩnh (chưa có Serverless API `/api/chat`). Hãy nhập Gemini API Key cá nhân trong Tab Cài đặt để chat trực tiếp ngay!',
        true
      );
    }

    const code = parsedBody?.code;
    const msg = parsedBody?.error;

    if (code === 'MISSING_API_KEY') {
      throw new MotoAiError(
        'MISSING_API_KEY',
        msg ||
          'Máy chủ chưa cấu hình GEMINI_API_KEY. Hãy nhập API Key cá nhân trong Tab Cài đặt để sử dụng MotoAI ngay.',
        true
      );
    }

    if (code === 'INVALID_API_KEY' || res.status === 401 || res.status === 403) {
      throw new MotoAiError(
        'INVALID_API_KEY',
        msg ||
          'Gemini API Key không hợp lệ (401). Vui lòng kiểm tra lại cấu hình API Key trong Tab Cài đặt.',
        true
      );
    }

    if (code === 'RATE_LIMIT' || res.status === 429) {
      throw new MotoAiError(
        'RATE_LIMIT',
        msg ||
          'Đã chạm giới hạn lượt gọi Gemini (429). Hãy chờ một lát rồi thử lại.'
      );
    }

    if (code === 'MODEL_ERROR') {
      throw new MotoAiError(
        'MODEL_ERROR',
        msg ||
          'Tên model AI không hợp lệ. Hãy đổi về `gemini-3.5-flash-lite` (hoặc nhập mã model từ AI Studio) trong Cài đặt.',
        true
      );
    }

    throw new MotoAiError(
      'UNKNOWN',
      msg || `Máy chủ trả về lỗi HTTP ${res.status}. Vui lòng thử lại sau.`
    );
  }

  if (!parsedBody?.reply) {
    throw new MotoAiError(
      'UNKNOWN',
      'Phản hồi từ `/api/chat` không hợp lệ hoặc bị rỗng.'
    );
  }

  return {
    reply: parsedBody.reply,
    model: parsedBody.model || model,
    mode: 'server_api',
  };
}
