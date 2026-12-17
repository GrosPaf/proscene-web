// Service worker de la version web de ProScene.
// - media/… : images privées, lues dans le compte Supabase avec le jeton de session, puis gardées en cache.
// - assets/… : fichiers versionnés de l'appli, cache d'abord (jeu possible hors ligne).
// - le reste (index.html…) : réseau d'abord, cache si hors ligne.
const SUPA = "https://ixfuakodpptkpwoewbdl.supabase.co";
const KEY = "sb_publishable_la_EYLQ964He_Z3stL3zUg_h2xg6ojx";
const APP = "ps-app-v1";
const MEDIA = "ps-media-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function token() {
  const c = await caches.open("ps-auth");
  const r = await c.match(new URL("./__token", self.registration.scope).href);
  return r ? r.text() : null;
}

async function media(path, req) {
  const c = await caches.open(MEDIA);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const t = await token();
  if (!t) return new Response("", { status: 401 });
  try {
    const r = await fetch(`${SUPA}/storage/v1/object/authenticated/media/${path}`, { headers: { Authorization: "Bearer " + t, apikey: KEY } });
    if (!r.ok) return new Response("", { status: r.status });
    const body = await r.blob();
    const res = new Response(body, { headers: { "Content-Type": r.headers.get("Content-Type") || "image/webp" } });
    await c.put(req, res.clone());
    return res;
  } catch {
    return new Response("", { status: 504 });
  }
}

async function cacheFirst(req) {
  const c = await caches.open(APP);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) c.put(req, r.clone());
  return r;
}

async function networkFirst(req) {
  const c = await caches.open(APP);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch {
    return (await c.match(req, { ignoreSearch: true })) || (await c.match(new URL("./", self.registration.scope).href)) || Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== "GET") return;
  const rel = u.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (rel.startsWith("media/")) e.respondWith(media(rel.slice(6), e.request));
  else if (rel.startsWith("assets/")) e.respondWith(cacheFirst(e.request));
  else e.respondWith(networkFirst(e.request));
});
