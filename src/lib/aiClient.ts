import type {
  AiChatMessage,
  ChatSession,
  VehicleAiContext,
  VehicleChatSessionsState,
} from '../types/motodash';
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

export const DEFAULT_CHAT_SESSION_TITLE = 'Cuộc trò chuyện mới';
export const MAX_SESSIONS_PER_VEHICLE = 20;
const MAX_MESSAGES_PER_SESSION = 30;
const MAX_THUMBNAIL_DATA_URL_CHARS = 32_000; // Keep localStorage thumbnails ultra-light (~24 KB)
const SESSIONS_WITH_THUMBNAILS_KEPT = 3;

type StoredVehicleChatsEntry = VehicleChatSessionsState | AiChatMessage[];
type StoredChatsMap = Record<string, StoredVehicleChatsEntry>;

export function createEmptyChatSession(): ChatSession {
  const now = new Date().toISOString();
  return {
    id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: DEFAULT_CHAT_SESSION_TITLE,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

/**
 * Derive a concise session title (35-40 chars) from the first user message.
 */
export function deriveChatSessionTitle(
  firstUserText: string,
  hadImage: boolean = false
): string {
  const cleaned = firstUserText.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return hadImage ? 'Phân tích hình ảnh' : DEFAULT_CHAT_SESSION_TITLE;
  }
  const MAX_LEN = 38;
  if (cleaned.length <= MAX_LEN) {
    return cleaned;
  }
  const slice = cleaned.slice(0, MAX_LEN);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= 22 ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}…`;
}

function sanitizeMessageForStorage(
  msg: AiChatMessage,
  keepThumbnail: boolean
): AiChatMessage {
  const hadImage = Boolean(msg.hadImage || msg.imageThumbnail);
  const safeThumb =
    keepThumbnail &&
    typeof msg.imageThumbnail === 'string' &&
    msg.imageThumbnail.length <= MAX_THUMBNAIL_DATA_URL_CHARS
      ? msg.imageThumbnail
      : undefined;

  return {
    ...msg,
    hadImage: hadImage || undefined,
    imageThumbnail: safeThumb,
  };
}

/**
 * Normalize sessions: sort newest-first by `updatedAt`, cap to 20 sessions per vehicle,
 * cap messages per session, and prune heavy/older base64 thumbnails to keep localStorage safe.
 */
export function normalizeVehicleChatState(
  state: VehicleChatSessionsState,
  stripAllThumbnails: boolean = false
): VehicleChatSessionsState {
  const validSessions = (state.sessions ?? [])
    .filter(
      (s): s is ChatSession =>
        Boolean(s) &&
        typeof s.id === 'string' &&
        Array.isArray(s.messages) &&
        s.messages.length > 0
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_SESSIONS_PER_VEHICLE)
    .map((session, sessionIdx) => {
      const allowThumbInSession =
        !stripAllThumbnails && sessionIdx < SESSIONS_WITH_THUMBNAILS_KEPT;
      const trimmedMessages = session.messages
        .slice(-MAX_MESSAGES_PER_SESSION)
        .map((msg, msgIdx, arr) =>
          sanitizeMessageForStorage(
            msg,
            allowThumbInSession && msgIdx >= arr.length - 4
          )
        );

      const firstUserMsg = trimmedMessages.find((m) => m.role === 'user');
      const normalizedTitle =
        session.title && session.title !== DEFAULT_CHAT_SESSION_TITLE
          ? session.title
          : firstUserMsg
            ? deriveChatSessionTitle(
                firstUserMsg.text,
                Boolean(firstUserMsg.hadImage || firstUserMsg.imageThumbnail)
              )
            : DEFAULT_CHAT_SESSION_TITLE;

      return {
        ...session,
        title: normalizedTitle,
        messages: trimmedMessages,
      };
    });

  const activeExists =
    state.activeSessionId !== null &&
    validSessions.some((s) => s.id === state.activeSessionId);

  return {
    activeSessionId: activeExists ? state.activeSessionId : null,
    sessions: validSessions,
  };
}

/**
 * Backward-compatible migration: convert legacy flat `AiChatMessage[]` array
 * stored per vehicleId into a `VehicleChatSessionsState` with 1 initial ChatSession.
 */
export function migrateVehicleChatEntry(
  rawEntry: unknown
): { state: VehicleChatSessionsState; didMigrate: boolean } {
  // Legacy format: plain array of AiChatMessage[]
  if (Array.isArray(rawEntry)) {
    const legacyMessages = rawEntry.filter(
      (m): m is AiChatMessage =>
        Boolean(m) &&
        typeof m === 'object' &&
        typeof (m as AiChatMessage).id === 'string' &&
        ((m as AiChatMessage).role === 'user' ||
          (m as AiChatMessage).role === 'assistant')
    );

    if (legacyMessages.length === 0) {
      return {
        state: { activeSessionId: null, sessions: [] },
        didMigrate: true,
      };
    }

    const firstUser = legacyMessages.find((m) => m.role === 'user');
    const createdAt = legacyMessages[0]?.createdAt ?? new Date().toISOString();
    const updatedAt =
      legacyMessages[legacyMessages.length - 1]?.createdAt ?? createdAt;
    const migratedSession: ChatSession = {
      id: `sess-migrated-${Date.now()}`,
      title: firstUser
        ? deriveChatSessionTitle(
            firstUser.text,
            Boolean(firstUser.hadImage || firstUser.imageThumbnail)
          )
        : 'Cuộc trò chuyện trước đây',
      createdAt,
      updatedAt,
      messages: legacyMessages,
    };

    return {
      state: normalizeVehicleChatState({
        activeSessionId: migratedSession.id,
        sessions: [migratedSession],
      }),
      didMigrate: true,
    };
  }

  // Modern format: VehicleChatSessionsState
  if (rawEntry && typeof rawEntry === 'object') {
    const candidate = rawEntry as Partial<VehicleChatSessionsState>;
    if (Array.isArray(candidate.sessions)) {
      return {
        state: normalizeVehicleChatState({
          activeSessionId:
            typeof candidate.activeSessionId === 'string'
              ? candidate.activeSessionId
              : null,
          sessions: candidate.sessions,
        }),
        didMigrate: false,
      };
    }
  }

  return {
    state: { activeSessionId: null, sessions: [] },
    didMigrate: false,
  };
}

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
    // QuotaExceededError fallback: strip all inline thumbnails across every vehicle while preserving text & `[Đã gửi 1 ảnh]` flags
    const slimMap: Record<string, VehicleChatSessionsState> = {};
    for (const [vid, entry] of Object.entries(map)) {
      const { state } = migrateVehicleChatEntry(entry);
      slimMap[vid] = normalizeVehicleChatState(state, true);
    }
    try {
      window.localStorage.setItem(AI_CHATS_STORAGE_KEY, JSON.stringify(slimMap));
    } catch {
      // Last-resort cap: keep only latest 8 sessions per vehicle without thumbnails
      for (const vid of Object.keys(slimMap)) {
        slimMap[vid] = {
          ...slimMap[vid],
          sessions: slimMap[vid].sessions.slice(0, 8),
        };
      }
      try {
        window.localStorage.setItem(
          AI_CHATS_STORAGE_KEY,
          JSON.stringify(slimMap)
        );
      } catch {
        // Ignore if browser storage is completely exhausted
      }
    }
  }
}

export function loadVehicleChatSessions(
  vehicleId: string
): VehicleChatSessionsState {
  if (!vehicleId) {
    return { activeSessionId: null, sessions: [] };
  }
  const map = loadAllChatsMap();
  const { state, didMigrate } = migrateVehicleChatEntry(map[vehicleId]);
  if (didMigrate) {
    map[vehicleId] = state;
    persistAllChatsMap(map);
  }
  return state;
}

export function saveVehicleChatSessions(
  vehicleId: string,
  state: VehicleChatSessionsState
): VehicleChatSessionsState {
  const normalized = normalizeVehicleChatState(state);
  if (!vehicleId) return normalized;
  const map = loadAllChatsMap();
  map[vehicleId] = normalized;
  persistAllChatsMap(map);
  return normalized;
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
