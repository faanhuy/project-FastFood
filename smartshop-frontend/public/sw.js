// Service worker cho SmartShop PWA.
// __BUILD_VERSION__ được thay bằng script stamp-sw.mjs ở bước build để mỗi
// bản deploy có cache riêng và cache cũ bị xoá khi activate.
const CACHE_NAME = 'smartshop-__BUILD_VERSION__';
const APP_SHELL = '/index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll([APP_SHELL]))
  );
  // Không skipWaiting: chờ user bấm "Cập nhật" để không reload giữa lúc đang mua.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('smartshop-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // CDN, font, VNPay...
  if (url.pathname.startsWith('/api/')) return; // API: luôn network-only, không trả dữ liệu cũ

  // Navigation: network-first để deploy mới tới ngay; offline mới dùng app shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(APP_SHELL, clone));
          return response;
        })
        .catch(() =>
          caches.match(APP_SHELL).then((cached) => cached || caches.match('/'))
        )
    );
    return;
  }

  // Asset tĩnh (tên đã hash) và ảnh/icon: cache-first.
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
    )
  );
});
