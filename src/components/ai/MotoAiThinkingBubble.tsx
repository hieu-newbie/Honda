import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Image as ImageIcon, Sparkles } from 'lucide-react';

interface MotoAiThinkingBubbleProps {
  hasImage: boolean;
  vehicleName?: string;
}

const IMAGE_STATUS_STEPS = [
  'Đang đọc ảnh hóa đơn / đồng hồ ODO...',
  'Đang trích xuất thông số từ hình ảnh...',
];

const TEXT_STATUS_STEPS = [
  'MotoAI đang phân tích dữ liệu xe...',
  'Đang đối chiếu ODO & lịch bảo dưỡng...',
];

export function MotoAiThinkingBubble({
  hasImage,
  vehicleName,
}: MotoAiThinkingBubbleProps) {
  const prefersReducedMotion = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);

  const steps = hasImage ? IMAGE_STATUS_STEPS : TEXT_STATUS_STEPS;

  useEffect(() => {
    setStepIdx(0);
    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % steps.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [hasImage, steps.length]);

  const statusText = steps[stepIdx] ?? steps[0];

  return (
    <motion.div
      layout="position"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      role="status"
      aria-live="polite"
      aria-label={statusText}
      className="flex items-start gap-2.5"
    >
      {/* Glowing rotating MotoAI Sparkles Avatar */}
      <div className="relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center">
        {!prefersReducedMotion && (
          <motion.span
            aria-hidden="true"
            animate={{ opacity: [0.25, 0.65, 0.25], scale: [0.95, 1.18, 0.95] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-0 rounded-xl bg-gradient-to-br from-cyan-400/40 via-emerald-400/35 to-teal-500/40 blur-[5px]"
          />
        )}
        <span className="relative flex h-8 w-8 items-center justify-center rounded-xl border border-teal-400/50 bg-gradient-to-br from-teal-500/20 via-cyan-500/15 to-emerald-500/20 text-teal-600 shadow-sm dark:border-cyan-400/40 dark:text-cyan-300">
          <Sparkles className="motoai-star-spin h-4 w-4" />
        </span>
      </div>

      {/* Thinking Card with Context Status + Shimmer Skeleton Lines */}
      <div className="relative w-full max-w-[84%] overflow-hidden rounded-2xl rounded-tl-md border border-teal-500/30 bg-white/90 px-4 py-3.5 shadow-sm sm:max-w-[380px] dark:border-cyan-400/25 dark:bg-[#0E131D]/95">
        {/* Subtle top cyan-emerald edge sheen inside bubble */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-cyan-400/70 via-emerald-400/70 to-teal-400/20"
        />

        {/* Header line: pulsing dot + animated status label */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex h-2 w-2 shrink-0">
              {!prefersReducedMotion && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-65" />
              )}
              <span className="relative inline-flex h-2 w-2 rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" />
            </span>

            <div className="min-w-0 flex-1 overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={statusText}
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.22 }}
                  className="truncate text-xs font-semibold text-teal-800 dark:text-cyan-200"
                >
                  {statusText}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>

          {hasImage && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
              <ImageIcon className="h-2.5 w-2.5" />
              Ảnh
            </span>
          )}
        </div>

        {/* 3 Shimmer Skeleton Bars simulating incoming answer */}
        <div aria-hidden="true" className="mt-3 space-y-2">
          <div className="motoai-shimmer-bar h-2.5 w-[90%]" />
          <div className="motoai-shimmer-bar motoai-shimmer-delay-1 h-2.5 w-[72%]" />
          <div className="motoai-shimmer-bar motoai-shimmer-delay-2 h-2.5 w-[48%]" />
        </div>

        {/* Tiny subtle vehicle context footer */}
        {vehicleName && (
          <p className="mt-2.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
            Đang đồng bộ ngữ cảnh: {vehicleName}
          </p>
        )}
      </div>
    </motion.div>
  );
}
