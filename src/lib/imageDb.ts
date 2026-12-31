const DB_NAME = 'motodash_media_v1';
const DB_VERSION = 1;
const STORE_NAME = 'receipts';
const MAX_WIDTH_PX = 1280;
const JPEG_QUALITY = 0.75;

export const MEDIA_CHANGED_EVENT = 'motodash:media-changed';

function notifyMediaChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MEDIA_CHANGED_EVENT));
  }
}

export interface ReceiptImageRecord {
  id: string;
  blob: Blob;
  createdAt: string;
  vehicleId: string;
}

export interface ReceiptStorageStats {
  count: number;
  totalBytes: number;
}

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbSupported()) {
      reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_vehicle', 'vehicleId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Không thể mở cơ sở dữ liệu ảnh IndexedDB.'));
  });
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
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

/**
 * Resize image proportionally to max width 1280px and export as JPEG (quality 0.75)
 * via HTML5 Canvas to keep each receipt photo compact (~100-250 KB).
 */
export async function compressImageToJpegBlob(
  file: File | Blob,
  maxWidth: number = MAX_WIDTH_PX,
  quality: number = JPEG_QUALITY
): Promise<Blob> {
  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  if (srcWidth <= 0 || srcHeight <= 0) {
    throw new Error('Kích thước ảnh không hợp lệ.');
  }

  const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ Canvas 2D để nén ảnh.');
  }

  // Fill white background before drawing so PNG transparency doesn't turn black in JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (resultBlob) => {
        if (!resultBlob) {
          reject(new Error('Không thể nén ảnh sang định dạng JPEG.'));
          return;
        }
        resolve(resultBlob);
      },
      'image/jpeg',
      quality
    );
  });
}

function generateImageId(): string {
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Compress and store a receipt / ODO photo in IndexedDB (`motodash_media_v1/receipts`).
 */
export async function saveReceiptImage(
  file: File | Blob,
  vehicleId: string
): Promise<{ id: string; sizeBytes: number }> {
  const compressedBlob = await compressImageToJpegBlob(file);
  const db = await openMediaDb();

  const record: ReceiptImageRecord = {
    id: generateImageId(),
    blob: compressedBlob,
    createdAt: new Date().toISOString(),
    vehicleId,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);

    tx.oncomplete = () => {
      db.close();
      notifyMediaChanged();
      resolve({ id: record.id, sizeBytes: compressedBlob.size });
    };
    tx.onerror = () => {
      const err = tx.error;
      db.close();
      reject(err ?? new Error('Không thể lưu ảnh vào IndexedDB.'));
    };
  });
}

/**
 * Retrieve a stored receipt photo record by its imageId.
 */
export async function getReceiptImage(
  id: string
): Promise<ReceiptImageRecord | null> {
  if (!id || !isIndexedDbSupported()) return null;
  const db = await openMediaDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);

    req.onsuccess = () => {
      const result = (req.result as ReceiptImageRecord | undefined) ?? null;
      db.close();
      resolve(result);
    };
    req.onerror = () => {
      const err = req.error;
      db.close();
      reject(err ?? new Error('Không thể tải ảnh từ IndexedDB.'));
    };
  });
}

/**
 * Delete a single receipt image from IndexedDB (called when deleting/replacing a log photo).
 */
export async function deleteReceiptImage(id?: string | null): Promise<void> {
  if (!id || !isIndexedDbSupported()) return;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        notifyMediaChanged();
        resolve();
      };
      tx.onerror = () => {
        const err = tx.error;
        db.close();
        reject(err ?? new Error('Không thể xóa ảnh khỏi IndexedDB.'));
      };
    });
  } catch (err) {
    console.error('[imageDb] Failed to delete receipt image:', err);
  }
}

/**
 * Delete all receipt images belonging to a deleted vehicle.
 */
export async function deleteReceiptImagesByVehicle(
  vehicleId: string
): Promise<void> {
  if (!vehicleId || !isIndexedDbSupported()) return;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const index = store.index('by_vehicle');
      const range = IDBKeyRange.only(vehicleId);
      const cursorReq = index.openCursor(range);

      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };

      tx.oncomplete = () => {
        db.close();
        notifyMediaChanged();
        resolve();
      };
      tx.onerror = () => {
        const err = tx.error;
        db.close();
        reject(err ?? new Error('Không thể dọn ảnh của xe khỏi IndexedDB.'));
      };
    });
  } catch (err) {
    console.error('[imageDb] Failed to delete vehicle images:', err);
  }
}

/**
 * Clear every stored receipt image from IndexedDB (used on wipe-all / reset).
 */
export async function clearAllReceiptImages(): Promise<void> {
  if (!isIndexedDbSupported()) return;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        notifyMediaChanged();
        resolve();
      };
      tx.onerror = () => {
        const err = tx.error;
        db.close();
        reject(err ?? new Error('Không thể xóa toàn bộ ảnh khỏi IndexedDB.'));
      };
    });
  } catch (err) {
    console.error('[imageDb] Failed to clear all images:', err);
  }
}

/**
 * Count stored receipt images and total compressed bytes in IndexedDB.
 */
export async function getReceiptImageStats(): Promise<ReceiptStorageStats> {
  if (!isIndexedDbSupported()) {
    return { count: 0, totalBytes: 0 };
  }
  try {
    const db = await openMediaDb();
    return await new Promise<ReceiptStorageStats>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result as ReceiptImageRecord[]) ?? [];
        const totalBytes = rows.reduce(
          (sum, row) => sum + (row.blob?.size ?? 0),
          0
        );
        db.close();
        resolve({ count: rows.length, totalBytes });
      };
      req.onerror = () => {
        const err = req.error;
        db.close();
        reject(err ?? new Error('Không thể thống kê bộ nhớ ảnh.'));
      };
    });
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
