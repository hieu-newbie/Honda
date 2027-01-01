import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Clock,
  MessageSquare,
  MessageSquarePlus,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatSession } from '../../types/motodash';
import { MAX_SESSIONS_PER_VEHICLE } from '../../lib/aiClient';

interface ChatHistoryDrawerProps {
  open: boolean;
  vehicleName: string;
  sessions: ChatSession[];
  activeSessionId: string | null;
  onClose: () => void;
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
  onDeleteSession: (sessionId: string) => void;
  onRequestClearAll: () => void;
}

function formatSessionTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (isSameDay) {
    return `Hôm nay ${hh}:${mm}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) {
    return `Hôm qua ${hh}:${mm}`;
  }

  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm}`;
}

export function ChatHistoryDrawer({
  open,
  vehicleName,
  sessions,
  activeSessionId,
  onClose,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  onRequestClearAll,
}: ChatHistoryDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chat-history-drawer-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          {/* Slide-over Panel */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
            className="relative z-10 flex h-full w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-[#232936] dark:bg-[#141821]"
          >
            {/* Header */}
            <div className="shrink-0 border-b border-slate-200/80 px-4 py-4 dark:border-[#232936]">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-teal-500" />
                    <h3
                      id="chat-history-drawer-title"
                      className="truncate text-sm font-bold text-slate-950 dark:text-white"
                    >
                      Lịch sử chat MotoAI
                    </h3>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {vehicleName} •{' '}
                    <span className="font-numeric">
                      {sessions.length}/{MAX_SESSIONS_PER_VEHICLE} phiên
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng lịch sử chat"
                  className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onNewSession();
                  onClose();
                }}
                className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-500 to-sky-500 px-4 text-xs font-bold text-slate-950 shadow-sm transition-opacity hover:opacity-95 cursor-pointer"
              >
                <MessageSquarePlus className="h-4 w-4 stroke-[2.3]" />
                <span>Cuộc trò chuyện mới</span>
              </button>
            </div>

            {/* Session List */}
            <div className="flex-1 overflow-y-auto px-3 py-3">
              {sessions.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-[#0E121A] dark:text-slate-500">
                    <MessageSquare className="h-5 w-5" />
                  </span>
                  <p className="mt-3 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Chưa có cuộc trò chuyện nào
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    Các phiên hỏi đáp với MotoAI cho xe này sẽ tự động lưu tại đây (tối đa {MAX_SESSIONS_PER_VEHICLE} phiên gần nhất).
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {sessions.map((session) => {
                    const isActive = session.id === activeSessionId;
                    return (
                      <div
                        key={session.id}
                        className={`group flex items-center gap-2 rounded-2xl border p-2.5 transition-colors ${
                          isActive
                            ? 'border-teal-500/60 bg-teal-500/10 dark:border-teal-400/50 dark:bg-teal-500/12'
                            : 'border-slate-200/80 bg-slate-50/70 hover:border-slate-300 dark:border-[#232936] dark:bg-[#0E121A] dark:hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSession(session.id);
                            onClose();
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {session.title}
                            </p>
                            {isActive && (
                              <span className="shrink-0 rounded-md bg-teal-500/20 px-1.5 py-0.5 text-[9px] font-bold text-teal-700 dark:text-teal-300">
                                Đang mở
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2 font-numeric text-[10.5px] text-slate-500 dark:text-slate-400">
                            <span>{session.messages.length} tin nhắn</span>
                            <span>•</span>
                            <span>{formatSessionTimestamp(session.updatedAt)}</span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteSession(session.id)}
                          aria-label={`Xóa phiên chat ${session.title}`}
                          title="Xóa phiên này"
                          className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer: Clear All */}
            {sessions.length > 0 && (
              <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/80 p-3 dark:border-[#232936] dark:bg-[#10141C]">
                <button
                  type="button"
                  onClick={onRequestClearAll}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Xóa tất cả lịch sử chat ({sessions.length})</span>
                </button>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
