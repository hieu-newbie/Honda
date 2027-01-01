import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Bike,
  Bot,
  Camera,
  History,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  MessageSquarePlus,
  Send,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type {
  AiChatMessage,
  ChatSession,
  ExtractedLogDraft,
} from '../../types/motodash';
import { useMotoStore } from '../../store/useMotoStore';
import {
  AI_CONFIG_CHANGED_EVENT,
  clearVehicleChatHistory,
  createEmptyChatSession,
  DEFAULT_CHAT_SESSION_TITLE,
  deriveChatSessionTitle,
  loadLocalAiConfig,
  loadVehicleChatSessions,
  MotoAiError,
  saveVehicleChatSessions,
  sendMotoAiMessage,
} from '../../lib/aiClient';
import { buildVehicleAiContext } from '../../utils/aiContext';
import { parseLogExtractFromAiReply } from '../../utils/aiLogExtract';
import {
  compressChatImage,
  type CompressedChatImage,
} from '../../utils/aiImage';
import { formatBytesCompact } from '../../lib/imageDb';
import { formatKm } from '../../utils/format';
import { ChatHistoryDrawer } from './ChatHistoryDrawer';
import { LogExtractActionCard } from './LogExtractActionCard';
import { MarkdownMessage } from './MarkdownMessage';
import { MotoAiThinkingBubble } from './MotoAiThinkingBubble';
import { SystemActionCard } from './SystemActionCard';

interface MotoAiChatViewProps {
  onOpenAiSettings: () => void;
  onNotify?: (msg: string) => void;
}

const QUICK_PROMPTS = [
  {
    label: 'Ghi nhanh đổ xăng bằng chữ',
    prompt: 'Hôm nay tôi đổ xăng 80k',
    hint: 'Nhắn tự nhiên, MotoAI tự tính lít & hỏi lưu',
  },
  {
    label: 'Đọc hóa đơn xăng',
    prompt: 'Đọc giúp tôi số tiền và số lít trên hóa đơn xăng này',
    hint: 'Gửi kèm ảnh hóa đơn hoặc màn hình trụ bơm',
  },
  {
    label: 'Đèn báo lỗi đồng hồ',
    prompt: 'Đèn báo lỗi trên mặt đồng hồ này là gì?',
    hint: 'Chụp mặt đồng hồ xe đang báo đèn',
  },
  {
    label: 'Hạng mục sắp bảo dưỡng',
    prompt: 'Xe tôi sắp đến kỳ bảo dưỡng hạng mục nào?',
    hint: 'Phân tích theo đúng ODO & lịch xe',
  },
];

function formatChatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function base64ToBlob(base64: string, mimeType: string = 'image/jpeg'): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob | null> {
  try {
    const res = await fetch(dataUrl);
    return await res.blob();
  } catch {
    return null;
  }
}

export function MotoAiChatView({
  onOpenAiSettings,
  onNotify,
}: MotoAiChatViewProps) {
  const vehicles = useMotoStore((s) => s.vehicles);
  const activeVehicleId = useMotoStore((s) => s.activeVehicleId);
  const fuelLogs = useMotoStore((s) => s.fuelLogs);
  const maintenanceLogs = useMotoStore((s) => s.maintenanceLogs);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0],
    [vehicles, activeVehicleId]
  );

  const vehicleContext = useMemo(
    () => buildVehicleAiContext(activeVehicle, fuelLogs, maintenanceLogs),
    [activeVehicle, fuelLogs, maintenanceLogs]
  );

  const [aiConfig, setAiConfig] = useState(() => loadLocalAiConfig());

  // Multi-session state per activeVehicleId
  const initialSessionState = useMemo(
    () => loadVehicleChatSessions(activeVehicle?.id ?? ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [sessions, setSessions] = useState<ChatSession[]>(
    initialSessionState.sessions
  );
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    initialSessionState.activeSessionId
  );
  const [draftSession, setDraftSession] = useState<ChatSession>(() =>
    createEmptyChatSession()
  );
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);

  const [inputText, setInputText] = useState('');
  const [pendingImage, setPendingImage] = useState<CompressedChatImage | null>(
    null
  );
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSendingWithImage, setIsSendingWithImage] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const [chatError, setChatError] = useState<{
    message: string;
    needsSettings: boolean;
  } | null>(null);
  const [confirmClearAllOpen, setConfirmClearAllOpen] = useState(false);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activeVehicleIdRef = useRef<string>(activeVehicle?.id ?? '');
  activeVehicleIdRef.current = activeVehicle?.id ?? '';
  // Keep 1024px JPEG Blobs in memory for the current session so 1-tap save attaches high-res receipts to IndexedDB
  const sentImageBlobsRef = useRef<Map<string, Blob>>(new Map());

  const activeSession = useMemo(() => {
    if (activeSessionId) {
      const found = sessions.find((s) => s.id === activeSessionId);
      if (found) return found;
    }
    return draftSession;
  }, [activeSessionId, sessions, draftSession]);

  const messages = activeSession.messages;

  // Sync local AI config whenever updated in Settings tab
  useEffect(() => {
    const syncConfig = () => setAiConfig(loadLocalAiConfig());
    window.addEventListener(AI_CONFIG_CHANGED_EVENT, syncConfig);
    window.addEventListener('storage', syncConfig);
    return () => {
      window.removeEventListener(AI_CONFIG_CHANGED_EVENT, syncConfig);
      window.removeEventListener('storage', syncConfig);
    };
  }, []);

  // Load isolated multi-session chat state whenever active vehicle changes
  useEffect(() => {
    const loaded = loadVehicleChatSessions(activeVehicle?.id ?? '');
    setSessions(loaded.sessions);
    setActiveSessionId(loaded.activeSessionId);
    setDraftSession(createEmptyChatSession());
    setHistoryDrawerOpen(false);
    setChatError(null);
    setPendingImage(null);
  }, [activeVehicle?.id]);

  // Smooth auto-scroll on new messages, session switch, or typing state
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activeSession.id, isSending]);

  const persistSessions = (
    nextSessions: ChatSession[],
    nextActiveId: string | null
  ) => {
    if (!activeVehicle?.id) {
      setSessions(nextSessions);
      setActiveSessionId(nextActiveId);
      return;
    }
    const saved = saveVehicleChatSessions(activeVehicle.id, {
      activeSessionId: nextActiveId,
      sessions: nextSessions,
    });
    setSessions(saved.sessions);
    setActiveSessionId(saved.activeSessionId);
  };

  const handleStartNewSession = () => {
    const freshDraft = createEmptyChatSession();
    setDraftSession(freshDraft);
    setActiveSessionId(null);
    setChatError(null);
    setPendingImage(null);
    if (activeVehicle?.id) {
      saveVehicleChatSessions(activeVehicle.id, {
        activeSessionId: null,
        sessions,
      });
    }
    window.setTimeout(() => textareaRef.current?.focus(), 80);
  };

  const handleSelectSession = (sessionId: string) => {
    if (!sessions.some((s) => s.id === sessionId)) return;
    setChatError(null);
    setPendingImage(null);
    persistSessions(sessions, sessionId);
  };

  const handleDeleteSession = (sessionId: string) => {
    const remaining = sessions.filter((s) => s.id !== sessionId);
    const nextActiveId =
      activeSessionId === sessionId ? (remaining[0]?.id ?? null) : activeSessionId;
    if (nextActiveId === null) {
      setDraftSession(createEmptyChatSession());
    }
    persistSessions(remaining, nextActiveId);
    onNotify?.('Đã xóa phiên trò chuyện');
  };

  const urgentCount = useMemo(
    () =>
      (vehicleContext?.maintenanceSummary ?? []).filter(
        (m) => m.status === 'overdue' || m.status === 'warning'
      ).length,
    [vehicleContext]
  );

  const handleAttachBlob = async (file: File | Blob) => {
    if (file.type && !file.type.startsWith('image/')) {
      setChatError({
        message: 'Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP...).',
        needsSettings: false,
      });
      return;
    }

    setIsCompressing(true);
    setChatError(null);
    try {
      const compressed = await compressChatImage(file);
      setPendingImage(compressed);
    } catch (err) {
      setChatError({
        message:
          err instanceof Error
            ? err.message
            : 'Không thể nén hình ảnh. Vui lòng thử ảnh khác.',
        needsSettings: false,
      });
    } finally {
      setIsCompressing(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void handleAttachBlob(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          void handleAttachBlob(blob);
          return;
        }
      }
    }
  };

  const handleSendMessage = async (overridePrompt?: string) => {
    if (isSending || isCompressing) return;

    const textToSend = (overridePrompt ?? inputText).trim();
    const attached = pendingImage;

    if (!textToSend && !attached) return;

    const nowIso = new Date().toISOString();
    const userMsg: AiChatMessage = {
      id: `msg-u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text:
        textToSend ||
        'Hãy phân tích hình ảnh này giúp tôi dựa trên thông số xe đang chọn.',
      imageThumbnail: attached?.thumbnailDataUrl,
      hadImage: Boolean(attached),
      imageMeta: attached
        ? `${attached.width}×${attached.height} • ${formatBytesCompact(attached.sizeBytes)}`
        : undefined,
      createdAt: nowIso,
    };

    if (attached) {
      try {
        sentImageBlobsRef.current.set(
          userMsg.id,
          base64ToBlob(attached.base64Data, attached.mimeType)
        );
      } catch {
        // Fallback to thumbnail dataUrl when saving to IndexedDB
      }
    }

    const vehicleIdAtSend = activeVehicle?.id ?? '';
    const isExistingSession =
      activeSessionId !== null &&
      sessions.some((s) => s.id === activeSessionId);
    const targetSessionId = isExistingSession
      ? activeSessionId!
      : draftSession.id;
    const baseSession = isExistingSession
      ? sessions.find((s) => s.id === targetSessionId)!
      : draftSession;

    const nextMessages = [...baseSession.messages, userMsg];
    const nextTitle =
      baseSession.messages.length === 0 ||
      baseSession.title === DEFAULT_CHAT_SESSION_TITLE
        ? deriveChatSessionTitle(textToSend, Boolean(attached))
        : baseSession.title;

    const updatedSessionAfterUser: ChatSession = {
      ...baseSession,
      title: nextTitle,
      updatedAt: nowIso,
      messages: nextMessages,
    };

    const sessionsAfterUser = isExistingSession
      ? sessions.map((s) =>
          s.id === targetSessionId ? updatedSessionAfterUser : s
        )
      : [updatedSessionAfterUser, ...sessions];

    persistSessions(sessionsAfterUser, targetSessionId);
    setInputText('');
    setPendingImage(null);
    setChatError(null);
    setIsSendingWithImage(Boolean(attached));
    setIsSending(true);

    try {
      // Strictly send ONLY messages from the currently active session + current vehicle context
      const response = await sendMotoAiMessage({
        messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
        imageBase64: attached?.base64Data ?? null,
        imageMimeType: attached?.mimeType ?? null,
        vehicleContext,
      });

      const parsed = parseLogExtractFromAiReply(response.reply);

      const assistantMsg: AiChatMessage = {
        id: `msg-a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text:
          parsed.cleanText ||
          (parsed.actionProposal
            ? 'Tôi đã chuẩn bị đề xuất chỉnh sửa bên dưới. Bạn có muốn tôi áp dụng chỉnh sửa này lên hệ thống không?'
            : parsed.extract
              ? 'Tôi đã ghi nhận thông tin giao dịch. Bạn có muốn lưu giao dịch này vào lịch sử không?'
              : response.reply),
        modelUsed: response.model,
        logExtract: parsed.extract,
        actionProposal: parsed.actionProposal,
        logActionStatus: null,
        sourceUserMsgId: attached ? userMsg.id : undefined,
        createdAt: new Date().toISOString(),
      };

      const finalMessages = [...nextMessages, assistantMsg];
      const latestStored = loadVehicleChatSessions(vehicleIdAtSend);
      // Do not resurrect the session if user explicitly deleted it or cleared chat mid-request
      if (latestStored.sessions.some((s) => s.id === targetSessionId)) {
        const nextSessionsAfterReply = latestStored.sessions.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                updatedAt: assistantMsg.createdAt,
                messages: finalMessages,
              }
            : s
        );

        const saved = saveVehicleChatSessions(vehicleIdAtSend, {
          activeSessionId: latestStored.activeSessionId,
          sessions: nextSessionsAfterReply,
        });
        if (vehicleIdAtSend === activeVehicleIdRef.current) {
          setSessions(saved.sessions);
          setActiveSessionId(saved.activeSessionId);
        }
      }
    } catch (err) {
      if (err instanceof MotoAiError) {
        setChatError({
          message: err.message,
          needsSettings: err.needsSettings,
        });
      } else {
        setChatError({
          message:
            err instanceof Error
              ? err.message
              : 'Đã có lỗi xảy ra khi trò chuyện với MotoAI.',
          needsSettings: false,
        });
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleUpdateExtractStatus = (
    assistantMsgId: string,
    nextStatus: 'saved' | 'dismissed'
  ) => {
    const targetId = activeSession.id;
    const nextSessions = sessions.map((session) => {
      if (session.id !== targetId) return session;
      return {
        ...session,
        messages: session.messages.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                logActionStatus: nextStatus,
                fuelSavedLogId:
                  nextStatus === 'saved'
                    ? `saved-${Date.now()}`
                    : m.fuelSavedLogId,
              }
            : m
        ),
      };
    });
    persistSessions(nextSessions, activeSessionId);
  };

  const resolveLinkedPhotoBlob = async (
    sourceUserMsgId?: string
  ): Promise<Blob | null> => {
    if (!sourceUserMsgId) return null;
    const cachedBlob = sentImageBlobsRef.current.get(sourceUserMsgId);
    if (cachedBlob) return cachedBlob;
    const linkedMsg = messages.find((m) => m.id === sourceUserMsgId);
    if (linkedMsg?.imageThumbnail) {
      return dataUrlToBlob(linkedMsg.imageThumbnail);
    }
    return null;
  };

  const handleClearAllChats = () => {
    if (activeVehicle?.id) {
      clearVehicleChatHistory(activeVehicle.id);
    }
    sentImageBlobsRef.current.clear();
    setSessions([]);
    setActiveSessionId(null);
    setDraftSession(createEmptyChatSession());
    setChatError(null);
    setPendingImage(null);
    setHistoryDrawerOpen(false);
    setConfirmClearAllOpen(false);
    onNotify?.('Đã xóa toàn bộ lịch sử chat của xe hiện tại');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Top Vehicle Context & API Mode Header Bar */}
      <section className="moto-card rounded-3xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500/20 via-sky-500/20 to-indigo-500/20 text-teal-600 ring-1 transition-shadow duration-300 dark:text-teal-300 ${
                isSending
                  ? 'ring-cyan-400/60 shadow-[0_0_16px_-2px_rgba(34,211,238,0.45)]'
                  : 'ring-teal-500/30'
              }`}
            >
              <Sparkles
                className={`h-5 w-5 ${isSending ? 'motoai-star-spin' : ''}`}
              />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  MotoAI — Trợ lý kỹ thuật xe máy
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    aiConfig.apiKey
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  <KeyRound className="h-2.5 w-2.5" />
                  {aiConfig.apiKey ? 'Key cá nhân (BYOK)' : 'Server API (/api/chat)'}
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-numeric text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-300">
                  {aiConfig.model}
                </span>
              </div>
              {activeVehicle && (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                    <Bike className="h-3 w-3 text-teal-500" />
                    Ngữ cảnh tự nạp: {activeVehicle.name}
                  </span>
                  <span className="font-numeric">
                    • ODO {formatKm(activeVehicle.currentOdo)}
                  </span>
                  {urgentCount > 0 && (
                    <span className="font-semibold text-amber-600 dark:text-amber-300">
                      • {urgentCount} mục cần chú ý
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleStartNewSession}
              aria-label="Cuộc trò chuyện mới"
              title="Bắt đầu cuộc trò chuyện mới"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 px-3 text-xs font-bold text-slate-950 shadow-sm transition-opacity hover:opacity-95 cursor-pointer"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 stroke-[2.3]" />
              <span>+ Mới</span>
            </button>

            <button
              type="button"
              onClick={() => setHistoryDrawerOpen(true)}
              aria-label="Mở lịch sử chat"
              title="Lịch sử các phiên chat"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-teal-500/40 hover:text-teal-700 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-200 dark:hover:text-teal-300 cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              <span>Lịch sử chat</span>
              {sessions.length > 0 && (
                <span className="rounded-md bg-teal-500/15 px-1.5 py-0.5 font-numeric text-[10px] font-bold text-teal-700 dark:text-teal-300">
                  {sessions.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenAiSettings}
              aria-label="Cấu hình API Key"
              title="Cấu hình Gemini API Key & Model"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 sm:px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-teal-500/40 hover:text-teal-700 dark:border-slate-700 dark:bg-[#0E121A] dark:text-slate-200 dark:hover:text-teal-300 cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">API Key</span>
            </button>
          </div>
        </div>

        {/* Active session title bar (when viewing an existing conversation) */}
        {activeSessionId && messages.length > 0 && (
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="truncate">
              Phiên đang mở:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {activeSession.title}
              </strong>
            </span>
            <span className="shrink-0 font-numeric text-[10px]">
              {messages.length} tin nhắn
            </span>
          </div>
        )}
      </section>

      {/* Main Chat Container with Ambient Border Glow & Radial Pulse when loading */}
      <div
        className="motoai-shell"
        data-loading={isSending ? 'true' : 'false'}
      >
        {/* 4-edge soft ambient outer halo (300ms fade-in/out) */}
        <div aria-hidden="true" className="motoai-ambient-halo" />

        {/* Clipped rotating cyan -> emerald -> teal gradient border */}
        <div className="motoai-border-track shadow-[0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.55)]">
          <div aria-hidden="true" className="motoai-border-spinner" />

          <section
            aria-label="Khung trò chuyện MotoAI"
            aria-busy={isSending}
            className="relative z-10 flex min-h-[58vh] max-h-[72vh] flex-col overflow-hidden rounded-[calc(1.5rem-1.5px)] bg-white shadow-[inset_0_1px_0_0_var(--border-highlight)] dark:bg-[#141821] lg:min-h-[64vh] lg:max-h-[74vh]"
          >
            {/* Ambient radial glow layer pulsing softly (opacity 0.08 -> 0.18) while waiting */}
            <div aria-hidden="true" className="motoai-ambient-layer">
              <div className="motoai-ambient-orb" />
            </div>

            {/* Scrollable Messages Area */}
            <div className="relative z-10 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-3xl bg-gradient-to-br from-teal-500/20 via-sky-500/15 to-slate-800/20 text-teal-500 ring-1 ring-teal-500/30 dark:text-teal-300">
                <Bot className="h-7 w-7" />
              </div>
              <h3 className="mt-3.5 text-base font-bold text-slate-950 dark:text-white">
                Xin chào! Tôi là MotoAI
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Tôi đã nắm rõ thông số kỹ thuật, ODO và lịch bảo dưỡng của{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {activeVehicle?.name ?? 'xe bạn'}
                </strong>
                . Bạn có thể hỏi bất cứ điều gì hoặc gửi ảnh hóa đơn xăng, mặt đồng hồ báo lỗi (hỗ trợ dán ảnh{' '}
                <kbd className="rounded bg-slate-200 px-1 py-0.5 font-numeric text-[10px] dark:bg-slate-800">
                  Ctrl+V
                </kbd>
                ).
              </p>

              {/* Quick Prompts */}
              <div className="mt-5 grid w-full max-w-2xl grid-cols-1 gap-2 sm:grid-cols-2">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    onClick={() => void handleSendMessage(qp.prompt)}
                    disabled={isSending}
                    className="group rounded-2xl border border-slate-200/90 bg-slate-50/80 p-3.5 text-left transition-all hover:border-teal-500/50 hover:bg-teal-500/5 dark:border-[#232936] dark:bg-[#0E121A] dark:hover:border-teal-400/45 cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-slate-900 group-hover:text-teal-700 dark:text-slate-100 dark:group-hover:text-teal-300">
                      “{qp.prompt}”
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {qp.hint}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg, msgIdx) => {
                const isUser = msg.role === 'user';
                // Safe unified parse (handles new motodash_log_extract and legacy motodash_fuel_extract)
                const safeParsed = !isUser
                  ? parseLogExtractFromAiReply(msg.text)
                  : null;
                const displayText = isUser
                  ? msg.text
                  : safeParsed?.cleanText || msg.text;

                const legacyFuelExtract: ExtractedLogDraft | null =
                  msg.fuelExtract
                    ? { recordType: 'fuel', ...msg.fuelExtract }
                    : null;
                const activeExtract: ExtractedLogDraft | null = !isUser
                  ? msg.logExtract ??
                    legacyFuelExtract ??
                    safeParsed?.extract ??
                    null
                  : null;

                const activeActionProposal = !isUser
                  ? msg.actionProposal ?? safeParsed?.actionProposal ?? null
                  : null;

                const resolvedActionStatus: 'saved' | 'dismissed' | null =
                  msg.logActionStatus ??
                  (msg.fuelSavedLogId ? 'saved' : null);

                // Resolve linked user photo (either explicit sourceUserMsgId or immediately preceding user message with photo)
                const linkedSourceId =
                  msg.sourceUserMsgId ??
                  (!isUser &&
                  msgIdx > 0 &&
                  messages[msgIdx - 1]?.role === 'user' &&
                  messages[msgIdx - 1]?.imageThumbnail
                    ? messages[msgIdx - 1].id
                    : undefined);
                const hasLinkedPhoto = Boolean(
                  linkedSourceId &&
                    (sentImageBlobsRef.current.has(linkedSourceId) ||
                      messages.find((m) => m.id === linkedSourceId)
                        ?.imageThumbnail)
                );

                return (
                  <motion.div
                    key={msg.id}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 10, scale: 0.985 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                    className={`flex items-start gap-2.5 ${
                      isUser ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    {/* Avatar */}
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        isUser
                          ? 'bg-gradient-to-br from-teal-500 to-sky-500 text-slate-950'
                          : 'border border-teal-500/30 bg-teal-500/12 text-teal-600 dark:text-teal-300'
                      }`}
                    >
                      {isUser ? (
                        <User className="h-4 w-4" />
                      ) : (
                        <Bot className="h-4 w-4" />
                      )}
                    </span>

                    {/* Bubble + Optional 1-Tap Fuel Action Card */}
                    <div
                      className={`max-w-[88%] sm:max-w-[80%] ${
                        isUser ? '' : 'flex-1 sm:flex-initial sm:min-w-[300px]'
                      }`}
                    >
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 ${
                          isUser
                            ? 'rounded-tr-md bg-gradient-to-br from-teal-500/18 to-sky-500/15 border border-teal-500/30 text-slate-900 dark:text-slate-100'
                            : 'rounded-tl-md border border-slate-200/90 bg-slate-50/90 text-slate-800 dark:border-[#232936] dark:bg-[#0E121A] dark:text-slate-200'
                        }`}
                      >
                        {msg.imageThumbnail ? (
                          <button
                            type="button"
                            onClick={() => setLightboxImageUrl(msg.imageThumbnail!)}
                            className="mb-2 block overflow-hidden rounded-xl border border-slate-300/70 dark:border-slate-700 cursor-zoom-in"
                          >
                            <img
                              src={msg.imageThumbnail}
                              alt="Ảnh đính kèm trong tin nhắn"
                              className="max-h-48 w-auto max-w-full object-cover"
                            />
                            {msg.imageMeta && (
                              <span className="block bg-black/55 px-2 py-0.5 text-left font-numeric text-[10px] text-slate-200">
                                {msg.imageMeta}
                              </span>
                            )}
                          </button>
                        ) : msg.hadImage ? (
                          <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-teal-500/25 bg-teal-500/10 px-2.5 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-200">
                            <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              [Đã gửi 1 ảnh{msg.imageMeta ? ` • ${msg.imageMeta}` : ''}]
                            </span>
                          </div>
                        ) : null}

                        {isUser ? (
                          <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">
                            {displayText}
                          </p>
                        ) : (
                          <MarkdownMessage content={displayText} />
                        )}

                        <div
                          className={`mt-1.5 flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 ${
                            isUser ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <span className="font-numeric">
                            {formatChatTime(msg.createdAt)}
                          </span>
                          {!isUser && msg.modelUsed && (
                            <span className="font-numeric opacity-80">
                              • {msg.modelUsed}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Unified 1-Tap Save / Dismiss Confirmation Card (Fuel & Maintenance) */}
                      {!isUser && activeExtract && activeVehicle && (
                        <LogExtractActionCard
                          extract={activeExtract}
                          vehicle={activeVehicle}
                          actionStatus={resolvedActionStatus}
                          hasAttachedPhoto={hasLinkedPhoto}
                          resolveImageBlob={() =>
                            resolveLinkedPhotoBlob(linkedSourceId)
                          }
                          onMarkSaved={() =>
                            handleUpdateExtractStatus(msg.id, 'saved')
                          }
                          onDismiss={() =>
                            handleUpdateExtractStatus(msg.id, 'dismissed')
                          }
                          onNotify={onNotify}
                        />
                      )}

                      {/* System Edit / Delete Confirmation Card (`motodash_action`) */}
                      {!isUser &&
                        !activeExtract &&
                        activeActionProposal &&
                        activeVehicle && (
                          <SystemActionCard
                            proposal={activeActionProposal}
                            vehicle={activeVehicle}
                            actionStatus={resolvedActionStatus}
                            onMarkApplied={() =>
                              handleUpdateExtractStatus(msg.id, 'saved')
                            }
                            onDismiss={() =>
                              handleUpdateExtractStatus(msg.id, 'dismissed')
                            }
                            onNotify={onNotify}
                          />
                        )}
                    </div>
                  </motion.div>
                );
              })}

              {/* Contextual Thinking Bubble with Rotating Star & Shimmer Skeleton */}
              <AnimatePresence initial={false}>
                {isSending && (
                  <MotoAiThinkingBubble
                    key="motoai-thinking"
                    hasImage={isSendingWithImage}
                    vehicleName={activeVehicle?.name}
                  />
                )}
              </AnimatePresence>

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Error Banner */}
        <AnimatePresence initial={false}>
          {chatError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="relative z-10 border-t border-rose-500/25 bg-rose-500/10 px-4 py-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <p className="leading-relaxed">{chatError.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  {chatError.needsSettings && (
                    <button
                      type="button"
                      onClick={onOpenAiSettings}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-teal-500 px-3 text-xs font-bold text-slate-950 shadow-sm hover:opacity-95 cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Mở Cài đặt API Key</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setChatError(null)}
                    aria-label="Đóng thông báo lỗi"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Composer Footer with Animated Cyan -> Emerald -> Teal Accent Sweep */}
        <div className="motoai-composer-bar relative z-10 shrink-0 border-t border-slate-200/80 bg-slate-50/90 p-3 sm:p-4 dark:border-[#232936] dark:bg-[#10141C]">
          <span aria-hidden="true" className="motoai-composer-sweep" />
          {/* Attached Image Preview Strip */}
          <AnimatePresence initial={false}>
            {(pendingImage || isCompressing) && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="mb-2.5 flex items-center gap-3 rounded-2xl border border-teal-500/30 bg-white p-2 dark:bg-[#0B0D12]"
              >
                {isCompressing ? (
                  <div className="flex items-center gap-2 px-2 py-2 text-xs text-slate-600 dark:text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin text-teal-500" />
                    <span>Đang nén ảnh (tối đa 1024px JPEG)...</span>
                  </div>
                ) : (
                  pendingImage && (
                    <>
                      <img
                        src={pendingImage.previewDataUrl}
                        alt="Ảnh chờ gửi"
                        className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Ảnh đã nén sẵn sàng gửi
                        </p>
                        <p className="mt-0.5 font-numeric text-[11px] text-teal-600 dark:text-teal-300">
                          {pendingImage.width}×{pendingImage.height} px • JPEG •{' '}
                          {formatBytesCompact(pendingImage.sizeBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingImage(null)}
                        aria-label="Gỡ ảnh trước khi gửi"
                        className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500 dark:border-slate-700 dark:bg-[#141821] dark:text-slate-300 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Input Row */}
          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              className="hidden"
              aria-label="Chọn hoặc chụp ảnh gửi cho MotoAI"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSending || isCompressing}
              title="Chọn ảnh / Chụp ảnh (hoặc dán Ctrl+V)"
              aria-label="Chọn hoặc chụp ảnh"
              className="flex min-h-[46px] min-w-[46px] shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 transition-colors hover:border-teal-500/50 hover:text-teal-600 disabled:opacity-50 dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-300 dark:hover:text-teal-300 cursor-pointer"
            >
              <Camera className="h-5 w-5" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder='VD: "Hôm nay đổ xăng 80k", "Thay nhớt 150k ở HEAD" hoặc dán ảnh (Ctrl+V)...'
              aria-label="Nhập câu hỏi cho MotoAI"
              className={`max-h-32 min-h-[46px] flex-1 resize-none rounded-2xl border bg-white px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 transition-[border-color,box-shadow] duration-300 focus:border-teal-500 focus:outline-none dark:bg-[#0B0D12] dark:text-white ${
                isSending
                  ? 'border-teal-500/55 shadow-[0_0_16px_-4px_rgba(34,211,238,0.32)] dark:border-cyan-400/45'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            />

            <button
              type="button"
              onClick={() => void handleSendMessage()}
              disabled={
                isSending ||
                isCompressing ||
                (!inputText.trim() && !pendingImage)
              }
              aria-label="Gửi tin nhắn cho MotoAI"
              className="flex min-h-[46px] min-w-[46px] shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-sky-500 text-slate-950 shadow-md transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer"
            >
              {isSending ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-4 w-4 stroke-[2.4]" />
              )}
            </button>
          </div>
        </div>
          </section>
        </div>
      </div>

      {/* Multi-session Chat History Drawer */}
      <ChatHistoryDrawer
        open={historyDrawerOpen}
        vehicleName={activeVehicle?.name ?? 'Xe của tôi'}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onClose={() => setHistoryDrawerOpen(false)}
        onSelectSession={handleSelectSession}
        onNewSession={handleStartNewSession}
        onDeleteSession={handleDeleteSession}
        onRequestClearAll={() => setConfirmClearAllOpen(true)}
      />

      {/* Clear All Chat History Confirmation Modal */}
      <AnimatePresence>
        {confirmClearAllOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-chat-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmClearAllOpen(false)}
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-[#232936] dark:bg-[#141821]"
            >
              <h3
                id="clear-chat-title"
                className="text-base font-bold text-slate-950 dark:text-white"
              >
                Xóa tất cả lịch sử chat?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Toàn bộ <strong>{sessions.length} phiên trò chuyện</strong> MotoAI của xe{' '}
                <strong>{activeVehicle?.name}</strong> sẽ bị xóa khỏi trình duyệt. Dữ liệu xăng và bảo dưỡng không bị ảnh hưởng.
              </p>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearAllOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleClearAllChats}
                  className="min-h-[44px] rounded-xl bg-rose-500 px-4 text-xs font-bold text-white shadow-sm hover:bg-rose-600 cursor-pointer"
                >
                  Xóa tất cả
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Fullscreen Preview Lightbox for Sent Chat Images */}
      <AnimatePresence>
        {lightboxImageUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label="Xem lớn ảnh đính kèm"
            onClick={() => setLightboxImageUrl(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxImageUrl(null)}
              aria-label="Đóng xem ảnh"
              className="fixed right-4 top-4 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/15 text-white hover:bg-rose-500/80 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <motion.img
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              src={lightboxImageUrl}
              alt="Xem ảnh trong đoạn chat"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[84vh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
