// Medidas en el plano 2D: largo de cada pared, ancho de puertas y ventanas, medida libre de un cuarto y regla de punto a punto.
// También separa lo de arriba y lo de abajo donde hay dos plantas. Todo en unidades del mapa (1 unidad = 5.6 cm).
import { dibujarObra, PIEZAS, CAJAS, estadoPieza, grupoDe, segmentos, puntas, gruesoPared, tramosPared, CHICAS, rampaDe, ANCHO, ALTO } from "./mapa-svg.js";
const M = 0.056;
export const fmCota = (u) => { const m = u * M; return m >= 10 ? m.toFixed(1) : m.toFixed(2); };

// ---------- Dos plantas ----------
// Bodega: abajo la bodega del receso (portón al norte), arriba el café. Estacionamiento de rebalse: abajo el sótano 1.
export const PLANTAS = [
  { id: "bodega", x0: 722, y0: 713, x1: 807, y1: 912, corte: 2.5, arriba: "Café, sala de espera y caja", abajo: "Bodega (receso)" },
  { id: "sotano", x0: 929, y0: 711, x1: 1257, y1: 905, corte: null, arriba: "", abajo: "Sótano 1" },
];
export const plantaEn = (x, y) => PLANTAS.find((p) => x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1);
const dentro = (p, x, y) => x > p.x0 + 4 && x < p.x1 - 2 && y > p.y0 + 4 && y < p.y1 + 1;
const SOLO_ARRIBA = new Set(PIEZAS.map((_, i) => i).filter((i) => { const c = CAJAS[i]; return PLANTAS.some((p) => dentro(p, (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2)); }));
// piso: "arriba", "abajo" o null (todo junto, como lo usa el 3D)
export const piezaVisible = (i, piso) => piso !== "abajo" || !SOLO_ARRIBA.has(i);
// planta de un elemento: la suya, o la de arriba si quedó adentro de una zona de dos plantas sin decir cuál
export function pisoDe(e) {
  if (e.piso) return e.piso; if (e.material === "caseta") return null;
  let x, y; if (e.trazo) { const [a, b] = puntas(e.trazo); x = (a[0] + b[0]) / 2; y = (a[1] + b[1]) / 2; } else { x = (+e.x + +e.w / 2) / 100 * ANCHO; y = (+e.y + +e.h / 2) / 100 * ALTO; }
  return PLANTAS.some((p) => dentro(p, x, y)) ? "arriba" : null;
}
export const elementoVisible = (e, piso) => !piso || !pisoDe(e) || pisoDe(e) === piso;
export const piezasDePiso = (piezas, piso) => piso !== "abajo" ? piezas : { ...piezas, ...Object.fromEntries([...SOLO_ARRIBA].map((i) => [i, "oculta"])) };
const CUARTOS = [["CAFÉ", 742, 741, 6], ["BAÑO", 790, 730, 5], ["SALA DE ESPERA", 754, 790, 6], ["EJECUTIVA SVC", 766, 880, 5], ["CAJA", 748, 898, 5]];   // AR-XX 19-nov
const rot2 = (t, x, y, fs) => `<text class="et" style="stroke-width:${fs / 4}px" x="${x}" y="${y}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle">${t}</text>`;
// El plano en 2D con una sola planta a la vista
export function vistaPiso(S, piso) {
  const R = (p) => `M${p.x0} ${p.y0}H${p.x1}V${p.y1}H${p.x0}Z`, s1 = PLANTAS[1];
  const encima = piso === "arriba" ? CUARTOS.map((c) => rot2(...c)).join("")
    : `<path fill="#f4f2ec" fill-opacity=".72" fill-rule="evenodd" d="M0 0H${ANCHO}V${ALTO}H0Z${PLANTAS.map(R).join("")}"/>
      <path d="${R(s1)}" fill="#e6e8ea" stroke="#1f2327" stroke-width="3.4"/>${rot2("SÓTANO 1", (s1.x0 + s1.x1) / 2, 790, 20)}
      <path d="M${PORTON_BODEGA.x0} ${PORTON_BODEGA.y}H${PORTON_BODEGA.x1}" stroke="#fbe3c8" stroke-width="5"/><path d="M${PORTON_BODEGA.x0} ${PORTON_BODEGA.y + 2}H${PORTON_BODEGA.x1}" stroke="#6c5a3d" stroke-width="1.4" stroke-dasharray="4 2"/>
      ${rot2("PORTÓN", (PORTON_BODEGA.x0 + PORTON_BODEGA.x1) / 2, 733, 5)}${rot2("BODEGA", 764, 806, 12)}${rot2("(RECESO)", 764, 819, 8)}`;
  const els = S.elementos.filter((e) => elementoVisible(e, piso)).map((e) => huecosDePiso(e, piso));
  return dibujarObra(S.areas, els, piezasDePiso(S.piezas, piso), { sinReceso: true, encima });
}
export function huecosDePiso(e, piso) {   // ventanas y puertas de la bodega: las altas son de arriba, las bajas de abajo
  if (!piso || e.material !== "caseta" || !e.huecos?.length) return e;
  const [a, b] = puntas(e.trazo), p = PLANTAS[0], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
  if (x < p.x0 - 5 || x > p.x1 + 5 || y < p.y0 - 5 || y > p.y1 + 5) return e;
  return { ...e, huecos: e.huecos.filter((h) => ((h.d ?? 0) >= p.corte) === (piso === "arriba")) };
}
export const PORTON_BODEGA = { x0: 757, x1: 798, y: 714.9 };   // portón de abajo (cara norte, fotos 15-dic)

// ---------- Paredes que detienen la medida ----------
const PARED = new Set(["muro", "lamina", "borde", "fino"]);
let cache = { clave: null, segs: null, cotas: null };
const datos = (S, piso) => {
  const clave = piso + JSON.stringify([S.piezas, S.elementos.map((e) => [e.id, e.trazo, e.grueso, e.huecos, e.estado, e.piso, e.x, e.y])]);
  if (cache.clave !== clave) cache = { clave, segs: segmentosPared(S, piso), cotas: null };
  return cache;
};
function segmentosPared(S, piso) {
  const out = [];
  PIEZAS.forEach(([c, , , d], i) => {
    if (!PARED.has(c) || /C/.test(d) || rampaDe(i) || estadoPieza(i, S.piezas) === "quitado" || !piezaVisible(i, piso)) return;
    if (c === "fino" && CAJAS[i].largo < 14) return;
    for (const s of segmentos(i)) out.push(s);
  });
  for (const e of S.elementos) {
    if (!e.trazo || !elementoVisible(e, piso)) continue;
    const [a, b] = puntas(e.trazo), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, g = gruesoPared(e) / M / 2, n = [-(b[1] - a[1]) / L * g, (b[0] - a[0]) / L * g];
    out.push([[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]]], [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]]]);
  }
  return out;
}
// Medida libre desde un punto: hasta la primera pared a cada lado (izquierda, derecha, arriba, abajo)
export function libre(S, piso, x, y) {
  const r = { x0: null, x1: null, y0: null, y1: null };
  for (const [a, b] of datos(S, piso).segs) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.abs(dy) > 0.5 && (a[1] - y) * (b[1] - y) <= 0) { const q = a[0] + (dx * (y - a[1])) / dy; if (q <= x && (r.x0 == null || q > r.x0)) r.x0 = q; if (q > x && (r.x1 == null || q < r.x1)) r.x1 = q; }
    if (Math.abs(dx) > 0.5 && (a[0] - x) * (b[0] - x) <= 0) { const q = a[1] + (dy * (x - a[0])) / dx; if (q <= y && (r.y0 == null || q > r.y0)) r.y0 = q; if (q > y && (r.y1 == null || q < r.y1)) r.y1 = q; }
  }
  return { x, y, ...r, w: r.x0 != null && r.x1 != null ? r.x1 - r.x0 : null, h: r.y0 != null && r.y1 != null ? r.y1 - r.y0 : null };
}

// ---------- Cotas de paredes ----------
function cotas(S, piso) {
  const D = datos(S, piso); if (D.cotas) return D.cotas;
  const out = [], vistos = new Set();
  const poner = (a, b, t) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L * M >= 0.3) out.push({ a, b, L, t }); };
  PIEZAS.forEach(([c], i) => {
    if (!["muro", "lamina"].includes(c) || vistos.has(i) || CHICAS.has(i) || estadoPieza(i, S.piezas) === "quitado" || !piezaVisible(i, piso)) return;
    grupoDe(i).forEach((k) => vistos.add(k));
    const s = segmentos(i).reduce((m, q) => { const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]); return L > m.L ? { L, q } : m; }, { L: 0, q: null });
    if (s.q && s.L * M >= 0.6) poner(s.q[0], s.q[1], "pared");
  });
  for (const e0 of S.elementos) {
    if (!e0.trazo || !elementoVisible(e0, piso)) continue;
    const e = huecosDePiso(e0, piso), { a, u, L, huecos } = tramosPared(e), P = (s) => [a[0] + u[0] * s, a[1] + u[1] * s];
    if (L * M >= 0.6) poner(P(0), P(L), "pared");
    for (const h of huecos) poner(P(h.s0), P(h.s1), "hueco");
  }
  // lo mismo dibujado dos veces (pared del plano y pared editable): una sola cota
  out.sort((p, q) => q.L - p.L); const fin = [];
  for (const c of out) { const m = [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2], hz = Math.abs(c.b[0] - c.a[0]) > Math.abs(c.b[1] - c.a[1]);
    if (!fin.some((f) => f.t === c.t && f.hz === hz && Math.abs(f.L - c.L) < Math.max(4, c.L * 0.06) && Math.hypot(f.m[0] - m[0], f.m[1] - m[1]) < 8)) fin.push({ ...c, m, hz }); }
  return (D.cotas = fin);
}
const flecha = (a, b, k) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], t = 4 * k, n = [-u[1] * t, u[0] * t];
  return `M${a[0]} ${a[1]}L${b[0]} ${b[1]}M${a[0] + n[0]} ${a[1] + n[1]}L${a[0] - n[0]} ${a[1] - n[1]}M${b[0] + n[0]} ${b[1] + n[1]}L${b[0] - n[0]} ${b[1] - n[1]}`; };
const rotulo = (x, y, txt, k, cls, rot = 0) => { const fs = 11 * k, w = (txt.length * 0.6 + 0.7) * fs, h = 1.35 * fs;
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})${rot ? ` rotate(${rot})` : ""}"><rect class="${cls}" x="${(-w / 2).toFixed(1)}" y="${(-h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(fs * 0.3).toFixed(1)}"/><text class="${cls}" font-size="${fs.toFixed(2)}" text-anchor="middle" dominant-baseline="central">${txt}</text></g>`; };
// k: unidades del mapa por pixel de pantalla (para que la letra siempre se lea igual sin importar el zoom)
export function capaCotas(S, piso, k, medir = {}) {
  let s = ""; const cajas = [];
  const cabe = (x, y, w, h) => { if (cajas.some((c) => Math.abs(c[0] - x) < (c[2] + w) / 2 && Math.abs(c[1] - y) < (c[3] + h) / 2)) return false; cajas.push([x, y, w, h]); return true; };
  if (medir.paredes !== false) for (const c of cotas(S, piso)) {
    const txt = fmCota(c.L), px = c.L / k, ancho = (txt.length * 0.6 + 0.7) * 11; if (px < ancho + (c.t === "hueco" ? -6 : 0)) continue;
    const lado = (c.t === "hueco" ? -1 : 1) * 11 * k, x = c.m[0] + (c.hz ? 0 : lado), y = c.m[1] + (c.hz ? lado : 0);
    if (!cabe(x, y, (c.hz ? ancho : 15) * k, (c.hz ? 15 : ancho) * k)) continue;
    s += rotulo(x, y, txt, k, c.t === "hueco" ? "cota hueco" : "cota", c.hz ? 0 : -90);
  }
  const L = medir.libre;
  if (L) {
    if (L.w != null) s += `<path class="cota-linea" stroke-width="${2 * k}" d="${flecha([L.x0, L.y], [L.x1, L.y], k)}"/>`;
    if (L.h != null) s += `<path class="cota-linea" stroke-width="${2 * k}" d="${flecha([L.x, L.y0], [L.x, L.y1], k)}"/>`;
    if (L.w != null) s += rotulo((L.x0 + L.x1) / 2, L.y - 12 * k, fmCota(L.w) + " m", k * 1.15, "cota libre");
    if (L.h != null) { const arriba = L.y - L.y0 > L.y1 - L.y; s += rotulo(L.x + 13 * k, arriba ? (L.y0 + L.y) / 2 : (L.y + L.y1) / 2, fmCota(L.h) + " m", k * 1.15, "cota libre", -90); }
  }
  const R = medir.regla;
  if (R?.a) { s += `<circle class="cota-punto" cx="${R.a[0]}" cy="${R.a[1]}" r="${5 * k}"/>`;
    if (R.b) s += `<path class="cota-linea" stroke-width="${2 * k}" d="${flecha(R.a, R.b, k)}"/><circle class="cota-punto" cx="${R.b[0]}" cy="${R.b[1]}" r="${5 * k}"/>` + rotulo((R.a[0] + R.b[0]) / 2, (R.a[1] + R.b[1]) / 2 - 13 * k, fmCota(Math.hypot(R.b[0] - R.a[0], R.b[1] - R.a[1])) + " m", k * 1.15, "cota libre"); }
  return `<svg class="capa-cotas" viewBox="0 0 ${ANCHO} ${ALTO}" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
}
export const textoLibre = (L) => L.w != null && L.h != null ? `${fmCota(L.w)} × ${fmCota(L.h)} m · ${(L.w * L.h * M * M).toFixed(1)} m²` : L.w != null ? `${fmCota(L.w)} m de ancho` : L.h != null ? `${fmCota(L.h)} m de largo` : "Aquí no hay paredes cerca";
