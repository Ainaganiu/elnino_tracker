// Keeps the public pages on the phone for weak or missing connections. Forecasts are kept by the app itself, which
// checks their date. Nothing from /api, /team or the email links is ever kept.
const PAGES = ["/", "/map", "/reports", "/alerts", "/first-aid"];
const CACHE = "heatwave-3";
const PATIENCE = 6000;

const filesIn = (html) => [...new Set((html.match(/\/_next\/static\/[^"'\\\s)?]+/g) ?? []))];

let queue = Promise.resolve();
/** One page at a time, so that tidying up after one never removes files that another is still saving. */
const savePage = (path, response) => (queue = queue.catch(() => {}).then(() => save(path, response)));

/** Saves a page with the scripts, styles and fonts it names. The page goes last, so a half-saved version never replaces one that works. */
async function save(path, response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const files = filesIn(html);
  await Promise.all(files.map(async (file) => {
    if (await cache.match(file)) return;
    const res = await fetch(file);
    if (!res.ok) throw new Error(`${file} answered ${res.status}`);
    await cache.put(file, res);
  }));
  await cache.put(path, response);
  // Files from old versions pile up, so any that no saved page names are removed.
  const used = new Set();
  for (const page of PAGES) for (const file of filesIn(await (await cache.match(page))?.text() ?? "")) used.add(file);
  for (const { url } of await cache.keys()) {
    const file = new URL(url).pathname;
    if (file.startsWith("/_next/") && !used.has(file)) await cache.delete(url);
  }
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
    const cache = await caches.open(CACHE);
    for (const name of await caches.keys()) {
      if (name === CACHE) continue;
      // A page that could not be fetched for this version, on a weak connection, is carried over with its files.
      const old = await caches.open(name);
      for (const page of PAGES) {
        const saved = await old.match(page);
        if (!saved || await cache.match(page)) continue;
        for (const file of filesIn(await saved.clone().text())) {
          const res = await old.match(file);
          if (res) await cache.put(file, res);
        }
        await cache.put(page, saved);
      }
      await caches.delete(name);
    }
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
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(caches.match(request, { ignoreSearch: true }).then((saved) => saved ?? fetch(request)));
});
