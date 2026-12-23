// Permite instalar Gestión SYM como app y abrirla aunque la señal esté mala.
// Siempre intenta traer la versión nueva primero; si no hay internet, usa la guardada.
// Los datos (Supabase) nunca se guardan aquí: siempre vienen en vivo.
const CACHE = "gestion-sym-v242";
const ARCHIVOS = ["./", "index.html", "css/app.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "js/app.js", "js/config.js", "js/datos.js", "js/plan.js", "js/util.js",
  "js/planos/automall-ar01.js", "js/planos/materiales.js", "js/planos/cotas-ar.js", "js/planos/dwg-final.js", "js/planos/trabajos.js",
  "js/vistas/anticipos.js", "js/vistas/cielo.js", "js/vistas/cotas.js", "js/vistas/dashboard.js", "js/vistas/escena3d.js", "js/vistas/figuras.js",
  "js/vistas/fotos.js", "js/vistas/herramientas.js", "js/vistas/lugares.js", "js/vistas/mapa-svg.js", "js/vistas/mas.js", "js/vistas/obra.js",
  "js/vistas/perrito.js", "js/vistas/planos.js", "js/vistas/recesos.js"];
const CDN = "sym-cdn";   // three.js y supabase: llevan su versión en la dirección, así que nunca cambian

// Al publicar una versión nueva se baja TODO de una vez (sin caché del navegador) y se guarda junto.
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== CDN && k !== "sym-planos").map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// La app abre AL INSTANTE desde lo guardado (antes esperaba al internet en cada archivo: con mala señal tardaba mucho).
// Las versiones nuevas llegan solas: al publicar cambia CACHE, el celular baja todo en segundo plano y la app se recarga una vez.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.hostname === "cdn.jsdelivr.net") {
    e.respondWith(caches.open(CDN).then((c) => c.match(e.request).then((r) => r || fetch(e.request).then((n) => { if (n.ok) c.put(e.request, n.clone()); return n; }))));
    return;
  }
  if (url.origin !== location.origin || url.pathname.includes("/planos/") && url.pathname.endsWith(".bin")) return;   // las hojas de los planos las guarda planos.js
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true }).then((r) => r
    || fetch(e.request).then((n) => { if (n.ok) c.put(e.request, n.clone()); return n; })
      .catch(() => (e.request.mode === "navigate" ? c.match("index.html") : Response.error())))));
});

self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: "Gestión SYM", body: e.data?.text() || "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Gestión SYM", {
    body: d.body || "", tag: d.tag || "aviso", renotify: true, icon: "icons/icon-192.png", badge: "icons/icon-192.png",
    vibrate: [200, 100, 200], data: { url: d.url || "./#recesos" } }));
});
// Al tocar el aviso: abre la app en Recesos (o la trae al frente si ya estaba abierta)
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "./#recesos", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.startsWith(self.registration.scope));
    if (c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
