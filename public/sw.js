/* 最简 Service Worker：让浏览器认为可安装（添加到主屏幕），网络优先、不缓存页面 HTML */
const CACHE = "xiaodian-v1";
const STATIC_PREFIXES = ["/_next/static/", "/icon-", "/apple-touch-icon", "/manifest.webmanifest"];

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const cacheable = STATIC_PREFIXES.some((p) => url.pathname.startsWith(p));

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (cacheable && res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        return new Response("当前离线，请联网后再试。", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      })
  );
});
