const CACHE_NAME = "northcharts-shell-v1";
const APP_SHELL = ["/manifest.webmanifest", "/northcharts.svg"];

async function precacheApplication() {
  const cache = await caches.open(CACHE_NAME);
  const documentResponse = await fetch("/");
  if (!documentResponse.ok) throw new Error("NorthCharts app shell could not be cached.");
  await cache.put("/", documentResponse.clone());

  // Vite writes content-hashed JS/CSS URLs into the production HTML. Cache
  // those exact assets during installation so the first offline reopen works.
  const html = await documentResponse.text();
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((match) => match[1]);
  await Promise.all(assets.map(async (asset) => {
    try {
      const response = await fetch(asset);
      if (response.ok) await cache.put(asset, response);
    } catch {
      // Keep a partial shell if an optional asset is unavailable at install time.
    }
  }));

  await Promise.all(APP_SHELL.map(async (asset) => {
    try {
      const response = await fetch(asset);
      if (response.ok) await cache.put(asset, response);
    } catch {
      // The app can still open if a decorative shell asset is unavailable.
    }
  }));
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheApplication());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith("northcharts-shell-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put("/", copy));
        }
        return response;
      }).catch(async () => {
        const cached = await caches.match("/");
        if (cached) return cached;
        return new Response("NorthCharts is not available offline yet. Open it once while connected, then try again.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    })
  );
});
