import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatBytesCompact, getReceiptImage } from '../../lib/imageDb';

interface ImageLightboxModalProps {
  imageId: string | null;
  title?: string;
  subtitle?: string;
  onClose: () => void;
}

export function ImageLightboxModal({
  imageId,
  title,
  subtitle,
  onClose,
}: ImageLightboxModalProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [sizeBytes, setSizeBytes] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!imageId) {
      setImageUrl(null);
      setSizeBytes(null);
      setNotFound(false);
      setZoomed(false);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    setLoading(true);
    setNotFound(false);
    setZoomed(false);

    void getReceiptImage(imageId)
      .then((record) => {
        if (cancelled) return;
        if (!record || !record.blob) {
          setImageUrl(null);
          setSizeBytes(null);
          setNotFound(true);
          return;
        }
        objectUrl = URL.createObjectURL(record.blob);
        setImageUrl(objectUrl);
        setSizeBytes(record.blob.size);
      })
      .catch(() => {
        if (!cancelled) {
          setImageUrl(null);
          setSizeBytes(null);
          setNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [imageId]);

  useEffect(() => {
    if (!imageId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [imageId, onClose]);

  return (
    <AnimatePresence>
      {imageId && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={title ? `Ảnh đính kèm: ${title}` : 'Xem ảnh hóa đơn'}
        >
          {/* Top Bar */}
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.18 }}
            className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-black/50 px-4 py-3 text-white"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">
                {title || 'Ảnh hóa đơn / Đồng hồ ODO'}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                {subtitle && <span className="truncate">{subtitle}</span>}
                {sizeBytes !== null && (
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-numeric text-[10px] text-teal-300">
                    JPEG • {formatBytesCompact(sizeBytes)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  aria-label={zoomed ? 'Thu nhỏ ảnh' : 'Phóng to ảnh'}
                  title={zoomed ? 'Thu nhỏ (1x)' : 'Phóng to (2x)'}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20 cursor-pointer"
                >
                  {zoomed ? (
                    <ZoomOut className="h-5 w-5" />
                  ) : (
                    <ZoomIn className="h-5 w-5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng xem ảnh"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-rose-500/80 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </motion.div>

          {/* Image Canvas Area */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                onClose();
              }
            }}
            className={`flex flex-1 overflow-auto p-4 ${
              zoomed ? 'items-start justify-start' : 'items-center justify-center'
            }`}
          >
            {loading ? (
              <div className="flex flex-col items-center gap-2 text-slate-300">
                <Loader2 className="h-7 w-7 animate-spin text-teal-400" />
                <span className="text-xs">Đang tải ảnh từ bộ nhớ thiết bị...</span>
              </div>
            ) : notFound || !imageUrl ? (
              <div className="max-w-xs rounded-2xl border border-white/15 bg-slate-900/90 p-5 text-center text-white">
                <AlertCircle className="mx-auto h-7 w-7 text-amber-400" />
                <p className="mt-2.5 text-sm font-bold">
                  Không tìm thấy ảnh trên thiết bị này
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Ảnh hóa đơn chỉ lưu cục bộ trong IndexedDB của máy đã chụp (không nằm trong file sao lưu JSON).
                </p>
              </div>
            ) : (
              <motion.img
                src={imageUrl}
                alt={title || 'Ảnh hóa đơn MotoDash'}
                onClick={() => setZoomed((z) => !z)}
                animate={{ scale: 1 }}
                transition={{ duration: 0.2 }}
                className={`rounded-xl shadow-2xl transition-all duration-200 select-none ${
                  zoomed
                    ? 'mx-auto max-w-none w-[180%] sm:w-[150%] cursor-zoom-out'
                    : 'max-h-[78vh] max-w-full object-contain cursor-zoom-in'
                }`}
              />
            )}
          </motion.div>

          {/* Bottom hint */}
          {imageUrl && (
            <div className="shrink-0 pb-4 pt-1 text-center text-[11px] text-slate-400">
              Chạm vào ảnh để {zoomed ? 'thu về kích thước chuẩn' : 'phóng to chi tiết'} • Chạm nền tối hoặc ESC để đóng
            </div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
}
