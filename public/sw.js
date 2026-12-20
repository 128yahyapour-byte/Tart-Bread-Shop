/* سرویس‌ورکر پایهٔ نان تارت:
   ۱) ناوبری‌ها network-first؛ در نبود شبکه صفحهٔ آفلاین برند نشان داده می‌شود.
   ۲) دارایی‌های تغییرناپذیر (چانک‌های _next/static، تصاویر /content، فونت و آیکن)
      با stale-while-revalidate کش می‌شوند تا بازدید بعدی و حالت آفلاین نسبی سبک باشد.
   ۳) درخواست‌های داده (API/RSC) هرگز کش نمی‌شوند تا موجودی و قیمت همیشه زنده بماند. */
const CACHE_NAME = "tart-offline-v2";
const OFFLINE_PAGE = "/offline.html";

/* دارایی‌هایی که کش‌کردنشان بی‌خطر است: نسخه‌دار یا تغییرناپذیر */
function isCacheableAsset(url) {
  if (url.origin !== self.location.origin) return false;
  const path = url.pathname;
  if (url.search) return false;
  return (
    path.startsWith("/_next/static/") ||
    path.startsWith("/content/") ||
    path === "/favicon.svg" ||
    path === "/manifest.webmanifest" ||
    path === "/offline.html"
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.add(OFFLINE_PAGE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("tart-offline-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  /* صفحه‌ها: شبکه اول، آفلاین به‌عنوان جانشین */
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_PAGE)) || Response.error()));
    return;
  }

  /* دارایی‌های استاتیک: stale-while-revalidate، فقط همین مبدأ و بدون کوئری */
  if (isCacheableAsset(new URL(request.url))) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const update = fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === "opaque")) {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => cached);
        return cached || update;
      })
    );
  }
});

/* ─── اعلان فشاری وب (Web Push) ─────────────────────────────────────────────
   پیام سرور شامل title، body، url و tag است؛ کلیک روی اعلان همان صفحه را باز می‌کند. */
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }
  const title = typeof payload.title === "string" && payload.title ? payload.title : "نان تارت";
  const link = typeof payload.url === "string" && payload.url.startsWith("/") && !payload.url.startsWith("//")
    ? payload.url
    : "/account/notifications";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "",
    icon: "/content/tart-logo.jpg",
    badge: "/favicon.svg",
    dir: "rtl",
    lang: "fa",
    data: { url: link },
    ...(typeof payload.tag === "string" && payload.tag ? { tag: payload.tag } : {})
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/account/notifications", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url === url && "focus" in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  })());
});
