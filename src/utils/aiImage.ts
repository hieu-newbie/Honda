export interface CompressedChatImage {
  /** Raw base64 string without data: prefix (for Gemini API payload) */
  base64Data: string;
  mimeType: 'image/jpeg';
  /** Full 1024px JPEG data URL for immediate preview */
  previewDataUrl: string;
  /** Compact 320px JPEG data URL for lightweight localStorage chat history */
  thumbnailDataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

const CHAT_MAX_WIDTH = 1024;
const CHAT_JPEG_QUALITY = 0.75;
const THUMB_MAX_WIDTH = 320;
const THUMB_JPEG_QUALITY = 0.6;

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
    };
    img.src = url;
  });
}

function renderResizedDataUrl(
  img: HTMLImageElement,
  maxWidth: number,
  quality: number
): { dataUrl: string; width: number; height: number } {
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  if (srcWidth <= 0 || srcHeight <= 0) {
    throw new Error('Kích thước hình ảnh không hợp lệ.');
  }

  const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ Canvas 2D để nén ảnh.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return { dataUrl, width, height };
}

/**
 * Resize image to max width 1024px (JPEG 0.75) before sending to Gemini / Vercel Serverless,
 * plus generate a tiny 320px thumbnail for storing safely in localStorage chat history.
 */
export async function compressChatImage(
  file: File | Blob
): Promise<CompressedChatImage> {
  const img = await loadImageFromBlob(file);
  const full = renderResizedDataUrl(img, CHAT_MAX_WIDTH, CHAT_JPEG_QUALITY);
  const thumb = renderResizedDataUrl(img, THUMB_MAX_WIDTH, THUMB_JPEG_QUALITY);

  const commaIdx = full.dataUrl.indexOf(',');
  const base64Data =
    commaIdx >= 0 ? full.dataUrl.slice(commaIdx + 1) : full.dataUrl;
  const sizeBytes = Math.round((base64Data.length * 3) / 4);

  return {
    base64Data,
    mimeType: 'image/jpeg',
    previewDataUrl: full.dataUrl,
    thumbnailDataUrl: thumb.dataUrl,
    width: full.width,
    height: full.height,
    sizeBytes,
  };
}
