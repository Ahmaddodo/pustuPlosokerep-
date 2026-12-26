const CACHE_NAME = "pustu-plosokerep-app-v1";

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
    url.hostname.endsWith(".googleusercontent.com") && url.pathname.includes("/macros/")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Cache satu per satu agar jika ada aset opsional yang belum tersedia, install tetap berhasil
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

  // Abaikan protokol selain http/https
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return;
  }

  // Data dari Google Apps Script HARUS selalu langsung ke jaringan, jangan pernah di-cache
  if (isAppsScriptRequest(url)) {
    return;
  }

  // Hanya cache file dari origin yang sama (file aplikasi)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Jangan cache file sw.js agar pembaruan versi selalu terdeteksi
  if (url.pathname.endsWith("/sw.js")) {
    return;
  }

  // Navigasi halaman: utamakan jaringan agar versi terbaru selalu didapat, fallback ke cache saat offline
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(new URL("./index.html", self.registration.scope).toString(), networkResponse.clone());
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

  // File statis aplikasi (JS, CSS, gambar, manifest): stale-while-revalidate sederhana
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);

      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        return cached;
      }

      const fresh = await networkFetch;
      if (fresh) {
        return fresh;
      }

      return new Response("", { status: 503, statusText: "Offline" });
    })()
  );
});
