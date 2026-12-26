const CACHE_NAME = "pustu-plosokerep-v2";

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

  // Navigasi halaman: utamakan jaringan agar HTML terbaru selalu didapat, fallback ke cache saat offline
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(
              new URL("./index.html", self.registration.scope).toString(),
              networkResponse.clone()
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
          throw new Error("Offline dan halaman belum tersimpan di cache.");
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
