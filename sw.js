// Service worker: lets the app open from the home screen, also with no signal or a weak one.
// It asks the network first, so updates show on the next open. If the network has not
// answered in 3 seconds, it opens the saved copy and keeps loading the new one for next time.
const CACHE = "training-v1";
// The login library and the fonts sit at addresses whose content never changes: saved copy first.
const FIXED = ["cdn.jsdelivr.net", "fonts.gstatic.com"];

self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(self.clients.claim()); });

function keep(req, res) {
  if (res && (res.ok || res.type === "opaque")) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (FIXED.indexOf(url.hostname) >= 0) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => keep(req, res))));
    return;
  }
  if (url.hostname === "fonts.googleapis.com") {
    // the font list: saved copy at once, refreshed behind it
    const net = fetch(req).then((res) => keep(req, res)).catch(() => null);
    e.respondWith(caches.match(req).then((hit) => hit || net.then((res) => res || Response.error())));
    return;
  }
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  const fresh = fetch(req).then((res) => keep(req, res));
  const saved = () => caches.match(req).then((r) => r || caches.match("/"));
  const slow = new Promise((done) => setTimeout(done, 3000));
  e.respondWith(
    Promise.race([fresh.catch(() => null), slow])
      .then((res) => res || saved().then((copy) => copy || fresh))
  );
});
