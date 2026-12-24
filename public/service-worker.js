const CACHE_NAME = "gestion-stock-shell-v2";
const APP_SHELL_URL = new URL("/auth", self.location.origin).href;
const STATIC_ASSET = /\.(?:css|ico|jpe?g|js|mjs|png|svg|ttf|webmanifest|webp|woff2?)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const shellResponse = await fetch(APP_SHELL_URL, { cache: "reload" });
      if (!shellResponse.ok) {
        throw new Error(`Impossible de mettre en cache l’application (${shellResponse.status}).`);
      }

      const shellHtml = await shellResponse.clone().text();
      await cache.put(APP_SHELL_URL, shellResponse);

      const assetUrls = new Set();
      for (const match of shellHtml.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
        const assetUrl = new URL(match[1], self.location.origin);
        if (assetUrl.origin === self.location.origin && STATIC_ASSET.test(assetUrl.pathname)) {
          assetUrls.add(assetUrl.href);
        }
      }

      await Promise.all(
        [...assetUrls].map(async (assetUrl) => {
          const response = await fetch(assetUrl, { cache: "reload" });
          if (!response.ok) {
            throw new Error(`Impossible de mettre en cache ${assetUrl} (${response.status}).`);
          }
          await cache.put(assetUrl, response);
        }),
      );

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith("gestion-stock-shell-") && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  if (request.method !== "GET" || requestUrl.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const shell = await caches.match(APP_SHELL_URL);
          if (shell) return shell;
          return new Response("Connectez-vous une première fois avec Internet pour activer le mode hors ligne.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }

  if (STATIC_ASSET.test(requestUrl.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;

        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      })(),
    );
  }
});
