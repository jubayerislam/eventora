/* Eventora service worker (C9 PWA) — hand-written, no build step.
 *
 *  static   /_next/static/*, icons, images, fonts      → cache-first (file names are content-hashed)
 *  tickets  /customer-dashboard/booking/:id/ticket      → network-first, the last good copy opens offline
 *           (+ the JS/CSS it needs, + GET .../booking/:id/ticket API responses if the browser fetches them)
 *  pages    other public pages the visitor opened        → network-first, cached copy offline
 *  else     offline fallback page (/offline.html), which lists the tickets saved on this device
 *
 * Private dashboard pages other than e-tickets are never cached. The site clears the ticket cache on logout
 * (src/lib/pwa.ts), and a ticket page that now redirects to /login is dropped from the cache.
 */
const VERSION = "v2";
const STATIC_CACHE = `cw-static-${VERSION}`;
const PAGES_CACHE = `cw-pages-${VERSION}`;
const TICKETS_CACHE = `cw-tickets-${VERSION}`;
const KEEP = [STATIC_CACHE, PAGES_CACHE, TICKETS_CACHE];

const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png", "/eventora-icon.png"];

const MAX_PAGES = 30;
const MAX_STATIC = 300;
const MAX_TICKETS = 30;

const TICKET_PAGE = /^\/customer-dashboard\/booking\/[^/]+\/ticket\/?$/;
const TICKET_API = /\/booking\/[^/]+\/ticket\/?$/;
const PRIVATE_PREFIXES = ["/customer-dashboard", "/owner-dashboard", "/admin-dashboard", "/booking", "/payment", "/login", "/register", "/forgot-password", "/reset-password", "/api"];
const STATIC_FILE = /\.(?:js|css|woff2?|ttf|png|jpe?g|gif|webp|avif|svg|ico)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("cw-") && !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_USER_CACHE") {
    event.waitUntil(Promise.all([caches.delete(TICKETS_CACHE), caches.delete(PAGES_CACHE)]));
  }
});

const trim = async (cacheName, max) => {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i += 1) await cache.delete(keys[i]);
};

const cacheable = (response) => response && response.ok && response.type === "basic" && !response.redirected;

/** Puts the JS / CSS a ticket page references into the static cache, so the page also hydrates offline. */
const warmAssets = async (html) => {
  const urls = new Set();
  const re = /(?:src|href)="(\/_next\/static\/[^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) urls.add(m[1].replace(/&amp;/g, "&"));
  if (urls.size === 0) return;
  const cache = await caches.open(STATIC_CACHE);
  await Promise.all(
    [...urls].map(async (url) => {
      if (await cache.match(url)) return;
      try {
        const res = await fetch(url, { credentials: "same-origin" });
        if (cacheable(res)) await cache.put(url, res);
      } catch {
        /* offline or blocked: skip */
      }
    }),
  );
};

const cacheFirst = async (request) => {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) {
    await cache.put(request, res.clone());
    trim(STATIC_CACHE, MAX_STATIC);
  }
  return res;
};

const offlineFallback = async () => (await caches.match(OFFLINE_URL)) || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });

/** The customer's e-ticket page: always try the network, keep the last good copy for offline use. */
const ticketPage = async (request, url) => {
  const cache = await caches.open(TICKETS_CACHE);
  const key = url.origin + url.pathname.replace(/\/$/, "");
  try {
    const res = await fetch(request);
    if (res.redirected && new URL(res.url).pathname.startsWith("/login")) {
      await cache.delete(key); // logged out: never show that ticket offline again
      return res;
    }
    if (cacheable(res)) {
      const copy = res.clone();
      const html = await res.clone().text();
      await cache.put(key, copy);
      trim(TICKETS_CACHE, MAX_TICKETS);
      warmAssets(html);
    }
    return res;
  } catch {
    return (await cache.match(key)) || offlineFallback();
  }
};

const ticketApi = async (request) => {
  const cache = await caches.open(TICKETS_CACHE);
  try {
    const res = await fetch(request);
    if (res && res.ok) await cache.put(request, res.clone());
    return res;
  } catch {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw new Error("offline");
  }
};

const publicPage = async (request, url) => {
  const cache = await caches.open(PAGES_CACHE);
  try {
    const res = await fetch(request);
    if (cacheable(res)) {
      await cache.put(url.origin + url.pathname, res.clone());
      trim(PAGES_CACHE, MAX_PAGES);
    }
    return res;
  } catch {
    return (await cache.match(url.origin + url.pathname)) || offlineFallback();
  }
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Cross-origin: only the ticket API (network-first, offline copy); everything else goes straight through.
  if (url.origin !== self.location.origin) {
    if (TICKET_API.test(url.pathname) && request.mode === "cors") event.respondWith(ticketApi(request));
    return;
  }

  // React Server Component requests for client-side navigation are not cached: when offline they fail and
  // Next.js falls back to a full page load, which is answered below from the cache.
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || (STATIC_FILE.test(url.pathname) && !url.pathname.startsWith("/_next/image"))) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode !== "navigate") return;

  if (TICKET_PAGE.test(url.pathname)) {
    event.respondWith(ticketPage(request, url));
    return;
  }
  if (PRIVATE_PREFIXES.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) {
    event.respondWith(fetch(request).catch(offlineFallback));
    return;
  }
  event.respondWith(publicPage(request, url));
});
