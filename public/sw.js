// Keeps the public pages on the phone for weak or missing connections. Forecasts are kept by the app itself, which
// checks their date. Nothing from /api, /team or the email links is ever kept.
const PAGES = ["/", "/map", "/reports", "/alerts", "/first-aid"];
const CACHE = "heatwave-2";
const KEEP = 160;
const PATIENCE = 6000;

/** Saves a page with the scripts, styles and fonts it names. The page goes last, so a half-saved version never replaces one that works. */
async function savePage(path, response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) ?? [])];
  await Promise.all(files.map(async (file) => {
    if (await cache.match(file)) return;
    const res = await fetch(file);
    if (!res.ok) throw new Error(`${file} answered ${res.status}`);
    await cache.put(file, res);
  }));
  await cache.put(path, response);
  // Files from old versions pile up, so the oldest go first.
  const old = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith("/_next/"));
  await Promise.all(old.slice(0, Math.max(0, old.length - KEEP)).map((r) => cache.delete(r)));
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(Promise.all(PAGES.map(async (path) => {
    const res = await fetch(path, { cache: "no-store" }).catch(() => null);
    if (res?.ok) await savePage(path, res).catch(() => {});
  })));
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

async function openPage(event, path) {
  const saved = await caches.match(path);
  // The browser's own cache may answer with a page from another version, whose scripts are not here.
  const fresh = fetch(event.request.url, { cache: "no-store" }).then((res) => {
    if (res.ok) event.waitUntil(savePage(path, res.clone()).catch(() => {}));
    return res;
  });
  if (!saved) return fresh;
  const slow = new Promise((done) => setTimeout(() => done(saved), PATIENCE));
  return Promise.race([fresh.catch(() => saved), slow]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate" && PAGES.includes(url.pathname)) event.respondWith(openPage(event, url.pathname));
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(caches.match(request).then((saved) => saved ?? fetch(request)));
});
