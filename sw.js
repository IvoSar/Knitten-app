// KNITTEN offline support.
// Once opened, the app keeps working with no connection (Mac mini off, airplane mode).
//  - The page itself: try the network first (to pick up updates), fall back to the saved copy.
//  - Everything else (scripts, styles, icons): use the saved copy, fetch only if missing.
// Her counts are stored on the phone, never on the server, so they're unaffected either way.
const CACHE = "knitten-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const res = await fetch("./", { cache: "no-store" });
      const html = await res.clone().text();
      await cache.put("./", res);
      // Also save the scripts/styles the page uses, so the very first visit works offline too.
      const assets = [...html.matchAll(/(?:src|href)="(\.?\/?(?:assets|icons)\/[^"]+|\.?\/?manifest\.webmanifest)"/g)].map((m) => m[1]);
      await cache.addAll([...new Set(assets)]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const fresh = await fetch(req, { cache: "no-store" });
          if (fresh.ok) {
            await cache.put("./", fresh.clone());
            return fresh;
          }
        } catch {
          /* offline: use the saved page */
        }
        return (await cache.match("./")) || Response.error();
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    })(),
  );
});
