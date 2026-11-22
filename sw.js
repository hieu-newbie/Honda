// Service Worker cho ứng dụng Theo dõi bảo dưỡng xe máy (hoạt động offline)
const CACHE_NAME = 'bao-duong-xe-may-v1.1.0';

// Danh sách tài nguyên cốt lõi cần cache để chạy offline hoàn toàn
const CORE_ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/data.js',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// Cài đặt Service Worker và lưu sẵn toàn bộ tài nguyên cốt lõi
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Kích hoạt và dọn dẹp các phiên bản cache cũ
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    ).then(() => self.clients.claim())
  );
});

// Chiến lược lấy dữ liệu:
// - Tài nguyên cùng nguồn (app shell): Cache-first, tự cập nhật nền khi có mạng
// - Tài nguyên ngoài (Google Fonts, Chart.js CDN): Network-first, dự phòng cache
// - Gọi Gemini API: Luôn đi qua mạng, không cache
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Không cache yêu cầu gọi API AI
  if (url.hostname.includes('generativelanguage.googleapis.com')) {
    return;
  }

  // Tài nguyên nội bộ của ứng dụng
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetchPromise = fetch(request)
          .then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached || caches.match('./index.html'));

        return cached || fetchPromise;
      })
    );
    return;
  }

  // Tài nguyên CDN (Chart.js, Google Fonts)
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
