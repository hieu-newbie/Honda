import { Info, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useMotoStore } from '../../store/useMotoStore';

export function SampleDataBanner() {
  const isSampleData = useMotoStore((s) => s.isSampleData);
  const dismissed = useMotoStore((s) => s.sampleBannerDismissed);
  const dismiss = useMotoStore((s) => s.dismissSampleBanner);

  return (
    <AnimatePresence>
      {isSampleData && !dismissed && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, height: 0, marginBottom: 0 }}
          transition={{ duration: 0.22 }}
          className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-sky-500/25 bg-sky-500/10 px-4 py-2.5 text-sm text-sky-900 dark:border-sky-400/20 dark:bg-sky-500/10 dark:text-sky-100"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300">
              <Info className="h-4 w-4" />
            </span>
            <p className="text-xs sm:text-sm leading-snug">
              <span className="font-semibold">Đang dùng dữ liệu mẫu:</span>{' '}
              <span className="text-sky-800/90 dark:text-sky-200/85">
                1 xe mẫu, 6 lần đổ xăng (3 tháng gần nhất) &amp; 3 lần bảo dưỡng để trải nghiệm trực quan.
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Ẩn thông báo dữ liệu mẫu"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-sky-700 transition-colors hover:bg-sky-500/15 dark:text-sky-300"
          >
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
