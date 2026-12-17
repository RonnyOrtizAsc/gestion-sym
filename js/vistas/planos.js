// Las otras vistas del plano 2D (techos, cortes, cielos, acabados…): hojas del arquitecto tal cual, para acercarse con los dedos.
// Cada hoja es un archivo cifrado (planos/*.bin) partido en cuadritos a varios tamaños; la lista y la clave están en la base
// de datos (tabla planos) y solo las puede leer quien tiene acceso a la app.
import { sb } from "../datos.js";
import { esc } from "../util.js";

const GUARDADOS = "sym-planos";   // las hojas ya vistas quedan en el celular y abren sin bajarlas otra vez (siguen cifradas)
let lista = null, raiz = null, actual = null, hoja = null, v = null, turno = 0, cuadro = 0;
const vistas = {};   // dónde se quedó viendo cada hoja
const fichas = new Map();   // cuadritos ya abiertos
const el = (q) => raiz.querySelector(q);

// Las plantas acotadas no salen en la lista: sus cotas ya están dibujadas en el plano 2D
const EN_EL_2D = new Set(["nuevo-planta", "nuevo-marca3", "ar-01", "ar-05", "ar-06", "ar-07"]);
export async function hojasPlanos() {
  if (!lista) { const { data, error } = await sb.from("planos").select("*").order("orden"); if (error || !data?.length) return null; lista = data.filter((p) => !EN_EL_2D.has(p.id)).map((p) => (p.id === "nuevo-techo" ? { ...p, grupo: "Techos" } : p)); }
  return lista;
}
export const hojasListas = () => lista;
export async function montarPlanos(cont, id) {
  if (raiz) { cont.replaceChildren(raiz); if (actual?.id === id) medir(); else abrirHoja(id); return; }
  raiz = document.createElement("div"); raiz.className = "planos";
  raiz.innerHTML = `<p class="planos-nota" hidden></p>
    <div class="planos-visor"><canvas aria-label="Plano"></canvas><p class="cargando"></p>
      <div class="flot flot-abajo"><button class="flot-btn icono" data-pz="1" aria-label="Acercar">+</button><button class="flot-btn icono" data-pz="-1" aria-label="Alejar">−</button>
        <button class="flot-btn icono" data-pz="0" aria-label="Ver la hoja completa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div>
      <button class="flot-btn planos-grande" aria-pressed="false">Pantalla completa</button></div>`;
  cont.replaceChildren(raiz); eventos();
  await abrirHoja(id);
}
async function abrirHoja(id) {
  if (!(await hojasPlanos())) return aviso("No se pudieron cargar los planos. Revisa el internet y toca aquí para intentar otra vez.", () => abrirHoja(id));
  abrir(id);
}
function aviso(texto, otra = null) { const p = el(".cargando"); p.hidden = !texto; p.textContent = texto || ""; p.onclick = otra; }

async function bajar(p) {
  const url = new URL(`../../planos/${p.id}.bin?v=${p.version}`, import.meta.url).href; let c = null;
  try { c = await caches.open(GUARDADOS); const r = await c.match(url); if (r) return await r.arrayBuffer(); } catch (e) {}
  const r = await fetch(url); if (!r.ok) throw new Error("hoja " + r.status);
  const copia = r.clone(), datos = await r.arrayBuffer();
  if (c) try { for (const k of await c.keys()) if (k.url.includes(`/${p.id}.bin`)) await c.delete(k); await c.put(url, copia); } catch (e) {}
  return datos;
}
async function abrir(id) {
  const p = lista.find((q) => q.id === id), yo = ++turno; if (!p) return;
  if (actual && v) vistas[actual.id] = { ...v };
  actual = p; hoja = null; v = null; fichas.forEach((f) => f.close?.()); fichas.clear(); pintar();
  const n = el(".planos-nota"); n.hidden = !p.nota;
  n.textContent = p.nota || "";
  aviso("Abriendo el plano…"); medir();
  try {
    const d = new Uint8Array(await bajar(p)), k = await crypto.subtle.importKey("raw", Uint8Array.from(p.clave.match(/../g), (h) => parseInt(h, 16)), "AES-GCM", false, ["decrypt"]);
    const a = await crypto.subtle.decrypt({ name: "AES-GCM", iv: d.subarray(0, 12) }, k, d.subarray(12)); if (yo !== turno) return;
    const largo = new DataView(a).getUint32(0, true);
    hoja = { ...JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, largo))), a, ini: 4 + largo };
    aviso(""); v = vistas[id] ? { ...vistas[id] } : null; medir();
  } catch (e) { if (yo === turno) aviso("No se pudo abrir esta hoja. Toca aquí para intentar otra vez.", () => abrir(id)); }
}

// ---------- Dibujo ---------- v = { x, y, e }: punto de la hoja en el centro y escala (pixeles de pantalla por pixel de la hoja)
const tam = () => { const r = el(".planos-visor").getBoundingClientRect(); return [r.width, r.height]; };
const minima = () => { const [w, h] = tam(); return Math.min(w / hoja.w, h / hoja.h) * 0.98; };
const ajustar = () => { const [w, h] = tam(), m = minima(); v.e = Math.max(m, Math.min(1.6, v.e));
  const lim = (c, t, p) => (t * v.e <= p ? t / 2 : Math.max(p / 2 / v.e, Math.min(t - p / 2 / v.e, c))); v.x = lim(v.x, hoja.w, w); v.y = lim(v.y, hoja.h, h); };
function medir() {
  if (!raiz?.isConnected) return; const vi = el(".planos-visor");
  if (vi.classList.contains("grande")) vi.style.height = "";   // si no, hasta donde empieza la barra de abajo
  else { const nav = document.querySelector("nav.tabs"), alto = innerHeight - (vi.getBoundingClientRect().top + scrollY) - (nav?.offsetHeight || 0) - 10; vi.style.height = Math.max(340, Math.round(alto)) + "px"; }
  const [w, h] = tam(), c = el("canvas"), d = Math.min(3, devicePixelRatio || 1);
  if (!w || !h) return; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  if (hoja) { if (!v) v = { x: hoja.w / 2, y: hoja.h / 2, e: 0 }; ajustar(); } pintar();
}
function pintar() { if (!cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; dibujar(); }); }
function dibujar() {
  const c = el("canvas"), g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  if (!hoja || !v) return; const [w] = tam(), d = c.width / w, e = v.e * d, x0 = c.width / 2 - v.x * e, y0 = c.height / 2 - v.y * e;
  let n = 0; while (n < hoja.n.length - 1 && e * 2 ** (n + 1) <= 1.15) n++;   // el tamaño que le toca a la pantalla
  g.imageSmoothingQuality = "high";
  for (let k = hoja.n.length - 1; k >= n; k--) {   // primero lo borroso (ya está listo) y encima lo nítido
    if (k !== n && k !== hoja.n.length - 1) continue;
    const N = hoja.n[k], f = hoja.w / N.w, T = hoja.t * f * e, cols = Math.ceil(N.w / hoja.t), filas = Math.ceil(N.h / hoja.t);
    const a = Math.max(0, Math.floor(-x0 / T)), b = Math.min(cols - 1, Math.floor((c.width - x0) / T)), s = Math.max(0, Math.floor(-y0 / T)), z = Math.min(filas - 1, Math.floor((c.height - y0) / T));
    for (let j = s; j <= z; j++) for (let i = a; i <= b; i++) { const im = ficha(k, j * cols + i); const X = Math.round(x0 + i * T), Y = Math.round(y0 + j * T);
      if (im === "blanco") { g.fillStyle = "#fff"; g.fillRect(X, Y, Math.round(x0 + Math.min(N.w, (i + 1) * hoja.t) * f * e) - X, Math.round(y0 + Math.min(N.h, (j + 1) * hoja.t) * f * e) - Y); }
      else if (im) g.drawImage(im, X, Y, Math.round(x0 + (i * hoja.t + im.width) * f * e) - X, Math.round(y0 + (j * hoja.t + im.height) * f * e) - Y); }
  }
}
function ficha(k, i) {
  const id = k + "/" + i, f = fichas.get(id); if (f) { fichas.delete(id); fichas.set(id, f); return f === "pide" ? null : f; }
  const [o, l] = hoja.n[k].t[i], yo = turno; if (!l) return "blanco";
  fichas.set(id, "pide");
  createImageBitmap(new Blob([new Uint8Array(hoja.a, hoja.ini + o, l)], { type: "image/webp" })).then((im) => {
    if (yo !== turno) return im.close(); fichas.set(id, im);
    for (const [q, m] of fichas) { if (fichas.size <= 110) break; if (m !== "pide" && !q.startsWith(hoja.n.length - 1 + "/")) { m.close(); fichas.delete(q); } }
    pintar();
  }).catch(() => fichas.delete(id));
  return null;
}

// ---------- Dedos, mouse y botones ----------
function zoomEn(f, px, py) { if (!v) return; const [w, h] = tam(), dx = px - w / 2, dy = py - h / 2, antes = v.e; v.e = Math.max(minima(), Math.min(1.6, v.e * f));
  v.x += dx / antes - dx / v.e; v.y += dy / antes - dy / v.e; ajustar(); pintar(); }
function eventos() {
  const vi = el(".planos-visor"), c = el("canvas"), ds = new Map(); let toque = 0, movio = false;
  const loc = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c.addEventListener("pointerdown", (e) => { try { c.setPointerCapture(e.pointerId); } catch (_) {} ds.set(e.pointerId, loc(e)); if (ds.size === 1) movio = false; });
  c.addEventListener("pointermove", (e) => { const a = ds.get(e.pointerId); if (!a || !v) return; const b = loc(e);
    if (ds.size === 1) { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 3) movio = true; v.x -= (b[0] - a[0]) / v.e; v.y -= (b[1] - a[1]) / v.e; ajustar(); pintar(); }
    else if (ds.size === 2) { movio = true; const o = [...ds].find(([k]) => k !== e.pointerId)[1], m = [(b[0] + o[0]) / 2, (b[1] + o[1]) / 2];
      v.x -= (b[0] - a[0]) / 2 / v.e; v.y -= (b[1] - a[1]) / 2 / v.e; zoomEn(Math.hypot(b[0] - o[0], b[1] - o[1]) / (Math.hypot(a[0] - o[0], a[1] - o[1]) || 1), ...m); }
    ds.set(e.pointerId, b); });
  const fin = (e) => { const era = ds.delete(e.pointerId); if (!era || e.type !== "pointerup" || ds.size || movio) return;
    if (e.timeStamp - toque < 320) { toque = 0; zoomEn(v && v.e > minima() * 6 ? 0.01 : 2.5, ...loc(e)); } else toque = e.timeStamp; };   // dos toques: acercar
  c.addEventListener("pointerup", fin); c.addEventListener("pointercancel", fin);
  c.addEventListener("wheel", (e) => { e.preventDefault(); zoomEn(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), ...loc(e)); }, { passive: false });
  raiz.querySelectorAll("[data-pz]").forEach((b) => (b.onclick = () => { const [w, h] = tam(); zoomEn({ 1: 1.8, "-1": 1 / 1.8, 0: 0.001 }[b.dataset.pz], w / 2, h / 2); }));
  const g = el(".planos-grande"), grande = (si) => { vi.classList.toggle("grande", si); g.setAttribute("aria-pressed", si); g.textContent = si ? "Cerrar" : "Pantalla completa"; medir(); };
  g.onclick = () => grande(!vi.classList.contains("grande"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && vi.classList.contains("grande")) grande(false); });
  new ResizeObserver(medir).observe(vi); addEventListener("resize", medir);
}
