const CACHE_NAME = "pustu-plosokerep-v4";

// Daftar file inti aplikasi (relatif terhadap scope service worker)
const APP_SHELL_FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
];

function isAppsScriptRequest(url) {
  return (
    url.hostname === "script.google.com" ||
    url.hostname.endsWith(".script.google.com") ||
    url.hostname === "script.googleusercontent.com" ||
    url.href.includes("script.google.com")
  );
}

function isHtmlRequest(request, url) {
  const accept = request.headers.get("accept") || "";
  return (
    request.mode === "navigate" ||
    request.destination === "document" ||
    accept.includes("text/html") ||
    url.pathname.endsWith("/") ||
    url.pathname.endsWith(".html")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL_FILES.map(async (relativePath) => {
          const fileUrl = new URL(relativePath, self.registration.scope);
          const response = await fetch(fileUrl.toString(), { cache: "no-cache" });
          if (response.ok) {
            await cache.put(fileUrl.toString(), response);
          }
        })
      );
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Hanya tangani permintaan GET
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return;
  }

  // Permintaan ke Google Apps Script HARUS selalu ke jaringan, jangan di-cache
  if (isAppsScriptRequest(url)) {
    return;
  }

  // Hanya tangani file dari origin yang sama
  if (url.origin !== self.location.origin) {
    return;
  }

  // Jangan cache file sw.js agar pembaruan versi selalu terdeteksi
  if (url.pathname.endsWith("/sw.js")) {
    return;
  }

  // Navigasi halaman & file HTML: network-first, cache hanya cadangan saat offline
  if (isHtmlRequest(request, url)) {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request, { cache: "no-cache" });
          if (networkResponse && networkResponse.ok && networkResponse.type === "basic") {
            const cache = await caches.open(CACHE_NAME);
            const copy = networkResponse.clone();
            await cache.put(
              new URL("./index.html", self.registration.scope).toString(),
              copy
            );
          }
          return networkResponse;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const fallback =
            (await cache.match(request)) ||
            (await cache.match(new URL("./index.html", self.registration.scope).toString())) ||
            (await cache.match(new URL("./", self.registration.scope).toString()));
          if (fallback) return fallback;
          return new Response("Offline dan halaman belum tersimpan di cache.", {
            status: 503,
            statusText: "Offline",
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })()
    );
    return;
  }

  // File statis aplikasi: cache-first dengan fallback jaringan
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) {
        return cached;
      }

      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok && networkResponse.type === "basic") {
          cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        return new Response("", { status: 503, statusText: "Offline" });
      }
    })()
  );
});
