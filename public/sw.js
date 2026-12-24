// Keeps the directory usable on a weak or lost connection. Pages for signed-in people are never stored.
const FILES = "files-v2", PAGES = "pages-v2", LIST = "list-v2"; // Apart, so clearing one leaves the others.
const MAX = { [FILES]: 200, [PAGES]: 60, [LIST]: 1 };
const PRIVATE = /^\/(my-mosque|moderate|invite|reset|forgot|sign-in|add)(\/|$)|\/(claim|correct|report)$/;
const keepOffline = () => caches.open(PAGES).then((c) => c.add("/offline"));
self.addEventListener("install", (e) => e.waitUntil(keepOffline().then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !(k in MAX)).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => { if (e.data === "forget pages") e.waitUntil(caches.delete(PAGES).then(keepOffline).catch(() => {})); });

/** Stores a copy beside the answer. A full phone or a failed write never costs the visitor the page itself. */
function save(e, name, key, res) {
  if (res.status !== 200 || res.redirected) return res;
  const copy = res.clone();
  e.waitUntil((async () => {
    const cache = await caches.open(name);
    await cache.put(key, copy);
    const keys = (await cache.keys()).filter((k) => !/\/(offline)?$/.test(new URL(k.url).pathname));
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX[name])).map((k) => cache.delete(k)));
  })().catch(() => {}));
  return res;
}
self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (/^\/(_next\/static|maplibre)\/|^\/icon/.test(url.pathname)) return e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((r) => save(e, FILES, request, r))));
  // Fresh when online, the last copy when not. A hidden mosque therefore disappears as soon as the phone reconnects.
  if (url.pathname === "/api/mosques") return e.respondWith(fetch(request).then((r) => save(e, LIST, request, r)).catch(async () => (await caches.match(request)) || Response.error()));
  if (request.mode === "navigate") {
    if (PRIVATE.test(url.pathname)) return e.respondWith(fetch(request).catch(() => caches.match("/offline")));
    // The home page reads its search from the address, so one plain copy serves them all.
    const key = url.pathname === "/" ? "/" : request;
    e.respondWith(fetch(request).then((r) => (url.search ? r : save(e, PAGES, key, r))).catch(async () => (await caches.match(key)) || caches.match("/offline")));
  }
});
