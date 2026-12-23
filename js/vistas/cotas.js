// Medidas en el plano 2D: largo de cada pared, ancho de puertas y ventanas, medida libre de un cuarto y regla de punto a punto.
// También separa lo de arriba y lo de abajo donde hay dos plantas. Todo en unidades del mapa (1 unidad = 5.6 cm).
import { dibujarObra, PIEZAS, CAJAS, estadoPieza, segmentos, puntas, gruesoPared, tramosPared, CHICAS, rampaDe, ANCHO, ALTO } from "./mapa-svg.js";
import { COTAS } from "../planos/cotas-ar.js";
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
const CUARTOS = [["CAFÉ", 741, 728, 5.5], ["BAÑO", 790, 730, 5], ["SALA DE ESPERA", 754, 790, 6], ["EJECUTIVA SVC", 766, 880, 5], ["CAJA", 748, 898, 5]];   // AR-XX 19-nov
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
  return dibujarObra(S.areas, els, piezasDePiso(S.piezas, piso), { sinReceso: true, encima, piso });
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
let cache = { clave: null, segs: null };
const datos = (S, piso) => {
  const clave = piso + JSON.stringify([S.piezas, S.elementos.map((e) => [e.id, e.trazo, e.grueso, e.huecos, e.estado, e.piso, e.x, e.y])]);
  if (cache.clave !== clave) cache = { clave, segs: segmentosPared(S, piso) };
  return cache;
};
// caras de adentro de la bodega según AR-XX y AR-07 (4.55 m libres): su pared dibujada es la de afuera, por las fotos
const CARA_ADENTRO = { "Bodega · cara oeste": [[725.9, 714.9], [725.9, 911.1]], "Bodega · cara este": [[807.1, 714.9], [807.1, 911.1]], "Bodega · cara norte": [[722.5, 717.2], [809, 717.2]], "Bodega · cara sur": [[722.5, 910.2], [809, 910.2]] };
function segmentosPared(S, piso) {
  const out = [];
  PIEZAS.forEach(([c, , , d], i) => {
    if (!PARED.has(c) || /C/.test(d) || rampaDe(i) || estadoPieza(i, S.piezas) === "quitado" || !piezaVisible(i, piso)) return;
    if (c === "fino" && CAJAS[i].largo < 14) return;
    for (const s of segmentos(i)) out.push(s);
  });
  for (const e of S.elementos) {
    if (!e.trazo || !elementoVisible(e, piso)) continue;
    if (CARA_ADENTRO[e.nombre]) { out.push(CARA_ADENTRO[e.nombre]); continue; }
    const [a, b] = puntas(e.trazo), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, g = gruesoPared(e) / M / 2, n = [-(b[1] - a[1]) / L * g, (b[0] - a[0]) / L * g];
    out.push([[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]]], [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]]]);
  }
  return out;
}
function rayos(segs, x, y) {   // primera pared a cada lado de un punto
  const r = { x0: -Infinity, x1: Infinity, y0: -Infinity, y1: Infinity };
  for (const [a, b] of segs) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.abs(dy) > 0.5 && (a[1] - y) * (b[1] - y) <= 0) { const q = a[0] + (dx * (y - a[1])) / dy; if (q <= x) r.x0 = Math.max(r.x0, q); else r.x1 = Math.min(r.x1, q); }
    if (Math.abs(dx) > 0.5 && (a[0] - x) * (b[0] - x) <= 0) { const q = a[1] + (dy * (x - a[0])) / dx; if (q <= y) r.y0 = Math.max(r.y0, q); else r.y1 = Math.min(r.y1, q); }
  }
  return r;
}
// Medida libre de un cuarto desde el punto tocado. Se mide por 7 líneas juntas y vale la de en medio: así no se sale por una puerta
export function libre(S, piso, x, y) {
  const segs = datos(S, piso).segs, c = rayos(segs, x, y), F = [-3, -2, -1, 0, 1, 2, 3].map((i) => (i / 3) * (1.2 / M));
  const corre = (f, menos, mas) => f < 0 ? Math.max(f, -menos * 0.8 * Math.abs(f) / (1.2 / M)) : Math.min(f, mas * 0.8 * f / (1.2 / M)), med = (l) => l.sort((p, q) => p - q)[3];
  const H = F.map((f) => rayos(segs, x, y + corre(f, y - c.y0, c.y1 - y))), V = F.map((f) => rayos(segs, x + corre(f, x - c.x0, c.x1 - x), y));
  const n = (v) => (Number.isFinite(v) ? v : null), r = { x0: n(med(H.map((q) => q.x0))), x1: n(med(H.map((q) => q.x1))), y0: n(med(V.map((q) => q.y0))), y1: n(med(V.map((q) => q.y1))) };
  return { x, y, ...r, w: r.x0 != null && r.x1 != null ? r.x1 - r.x0 : null, h: r.y0 != null && r.y1 != null ? r.y1 - r.y0 : null };
}

// ---------- Cotas (solo de lo que se toca) ----------
// Qué pared está bajo el dedo: sus puntas y los cortes de sus puertas y ventanas
export function paredEn(S, piso, x, y, radio) {
  const dist = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
  let mejor = null, d = radio;
  for (const e0 of S.elementos) {
    if (!e0.trazo || !elementoVisible(e0, piso)) continue;
    const e = huecosDePiso(e0, piso), { a, b, L, u, huecos } = tramosPared(e), q = dist(a, b) - 1;   // a igual distancia gana la pared editable: esa sabe sus puertas
    if (q >= d) continue; d = q;
    const s = [0, ...huecos.flatMap((h) => [h.s0, h.s1]), L].filter((v, i, l) => !i || v - l[i - 1] > 1);
    mejor = { a, b, cortes: s.map((v) => [a[0] + u[0] * v, a[1] + u[1] * v]) };
  }
  PIEZAS.forEach(([c], i) => {
    if (!["muro", "lamina"].includes(c) || CHICAS.has(i) || estadoPieza(i, S.piezas) === "quitado" || !piezaVisible(i, piso)) return;
    if (!segmentos(i).some(([a, b]) => dist(a, b) < d)) return;
    const l = segmentos(i).reduce((m, q) => { const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]); return L > m.L ? { L, q } : m; }, { L: 0, q: null });
    if (l.q && l.L * M > 0.3) { d = Math.min(...segmentos(i).map(([a, b]) => dist(a, b))); mejor = { a: l.q[0], b: l.q[1], cortes: [] }; }
  });
  return mejor;
}
// Una cota de plano: líneas de referencia desde lo medido, línea de cota con rayitas a 45° y el número encima.
// lado: hacia dónde se separa (1 o -1 sobre la normal); sep: separación en pixeles; k: unidades del mapa por pixel
function cota(a, b, k, lado = 1, sep = 20, txt = null) {
  if (a[0] > b[0] + 0.01 || (Math.abs(a[0] - b[0]) <= 0.01 && a[1] < b[1])) { [a, b] = [b, a]; lado = -lado; }   // se lee de izquierda a derecha o de abajo hacia arriba
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [u[1] * lado, -u[0] * lado];
  const P = (q, d, t = 0) => [q[0] + n[0] * d * k + u[0] * t * k, q[1] + n[1] * d * k + u[1] * t * k], f = (q) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`, Ln = (p, q) => `M${f(p)}L${f(q)}`;
  const raya = (q) => { const c = P(q, sep), t = 4 * k, v = [(u[0] + u[1]) * 0.707 * t, (u[1] - u[0]) * 0.707 * t]; return Ln([c[0] - v[0], c[1] - v[1]], [c[0] + v[0], c[1] + v[1]]); };
  const num = txt ?? fmCota(L), cabe = L / k > num.length * 7 + 4, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = P(m, sep), sube = (cabe ? 8 : 20) * k;   // si no cabe entre las rayitas, el número va más arriba
  const t = [c[0] + u[1] * sube, c[1] - u[0] * sube], g = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
  return `<path class="ref" stroke-width="${0.8 * k}" d="${Ln(P(a, 3), P(a, sep + 5))}${Ln(P(b, 3), P(b, sep + 5))}"/><path class="linea" stroke-width="${1.2 * k}" d="${Ln(P(a, sep, -4), P(b, sep, 4))}"/><path class="linea" stroke-width="${2 * k}" d="${raya(a)}${raya(b)}"/>
    <text font-size="${12 * k}" stroke-width="${3.5 * k}" text-anchor="middle" dominant-baseline="central" transform="translate(${f(t)}) rotate(${g.toFixed(1)})">${num}</text>`;
}
// k: unidades del mapa por pixel de pantalla; v: lo que se ve del mapa { x0, y0, x1, y1 }, para poner la cota del lado que se alcanza a ver
export function capaCotas(m, k, v) {
  let s = ""; const L = m.libre, R = m.regla, W = m.pared, aire = 40 * k;
  if (L) {
    const x0 = L.x0 ?? L.x, x1 = L.x1 ?? L.x, y0 = L.y0 ?? L.y, y1 = L.y1 ?? L.y;
    if (L.w != null && L.h != null) s += `<rect class="cuarto" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/>`;
    if (L.w != null) { const y = y0 - aire > v.y0 ? [y0, 1] : y1 + aire < v.y1 ? [y1, -1] : [L.y, 1]; s += cota([x0, y[0]], [x1, y[0]], k, y[1], y[0] === L.y ? 0 : 20); }
    if (L.h != null) { const x = x0 - aire > v.x0 ? [x0, 1] : x1 + aire < v.x1 ? [x1, -1] : [L.x, 1]; s += cota([x[0], y1], [x[0], y0], k, x[1], x[0] === L.x ? 0 : 20); }
  }
  if (W) {
    const hz = Math.abs(W.b[0] - W.a[0]) >= Math.abs(W.b[1] - W.a[1]), total = W.cortes.length > 2, hondo = (total ? 72 : 40) * k;
    let [a, b] = [W.a, W.b]; if (hz ? a[0] > b[0] : a[1] < b[1]) [a, b] = [b, a];
    const lado = (hz ? Math.min(a[1], b[1]) - hondo > v.y0 : Math.min(a[0], b[0]) - hondo > v.x0) ? 1 : -1;
    s += `<path class="tocada" stroke-width="${5 * k}" d="M${W.a}L${W.b}"/>`;
    if (total) { let c = W.cortes; if ((hz ? c[0][0] > c.at(-1)[0] : c[0][1] < c.at(-1)[1])) c = [...c].reverse(); for (let i = 1; i < c.length; i++) s += cota(c[i - 1], c[i], k, lado, 20); }
    s += cota(a, b, k, lado, total ? 52 : 20);
  }
  if (R?.a) s += (R.b ? cota(R.a, R.b, k, 1, 0) : "") + [R.a, R.b].filter(Boolean).map((q) => `<circle cx="${q[0]}" cy="${q[1]}" r="${4 * k}"/>`).join("");
  return `<svg class="capa-cotas" viewBox="0 0 ${ANCHO} ${ALTO}" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
}
export const textoPared = (w) => `${fmCota(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]))} m de largo`;
export const textoLibre = (L) => L.w != null && L.h != null ? `${fmCota(L.w)} × ${fmCota(L.h)} m · ${(L.w * L.h * M * M).toFixed(1)} m²` : L.w != null ? `${fmCota(L.w)} m de ancho` : L.h != null ? `${fmCota(L.h)} m de largo` : "Aquí no hay paredes cerca";

// Las cotas del arquitecto sobre el 2D, en su lugar y a su tamaño, como en el plano impreso
// Cotas del arquitecto en el 2D: las líneas se ven tenues, y la medida sale al pasar el mouse (compu) o al tocar la línea (celular).
// Cada cota es su línea de medida: centrada en su número, del largo que dice el número, pegada a las marcas del plano.
const COTAS_LISTAS = {};
function cotasDe(capa) {
  if (COTAS_LISTAS[capa]) return COTAS_LISTAS[capa];
  const c = COTAS[capa], pts = [];
  for (const m of c.d.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)) pts.push([+m[1], +m[2]], [+m[3], +m[4]]);
  const pegar = (p) => { let mejor = null, dm = 4; for (const q of pts) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < dm) { dm = d; mejor = q; } } return mejor || p; };
  return (COTAS_LISTAS[capa] = c.t.map(([x, y, g, t]) => {
    const v = parseFloat(String(t).replace("R", "")), radio = String(t).startsWith("R");
    if (!(v > 0) || radio) return { x, y, g, t, a: null, b: null };
    const L = v / M / 2, ang = (g || 0) * Math.PI / 180, dx = Math.cos(ang) * L, dy = Math.sin(ang) * L;
    return { x, y, g, t, a: pegar([x - dx, y - dy]), b: pegar([x + dx, y + dy]) };
  }));
}
const r1 = (n) => Math.round(n * 10) / 10;
export function cotasPlano(piso) {
  const capas = ["todas", ...(piso === "abajo" ? [] : ["arriba"])];
  const lista = capas.flatMap(cotasDe);
  const g = lista.map((c, i) => {
    const giro = c.g ? ` transform="rotate(${c.g} ${c.x} ${c.y})"` : "", txt = /[a-z]/i.test(c.t) ? c.t : `${c.t} m`;
    if (!c.a) return `<g class="cota" data-c="${i}"><circle class="toque" cx="${c.x}" cy="${c.y}" r="6"/><text x="${c.x}" y="${c.y}"${giro}>${txt}</text></g>`;
    const [a, b] = [c.a, c.b], ln = `x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}"`;
    const ux = b[0] - a[0], uy = b[1] - a[1], l = Math.hypot(ux, uy) || 1, nx = -uy / l * 3.2, ny = ux / l * 3.2;   // marcas en las puntas
    const marcas = [a, b].map((p) => `M${r1(p[0] - nx)} ${r1(p[1] - ny)}L${r1(p[0] + nx)} ${r1(p[1] + ny)}`).join("");
    return `<g class="cota" data-c="${i}"><line class="toque" ${ln}/><line class="linea" ${ln}/><path class="puntas" d="${marcas}"/><text x="${c.x}" y="${c.y}"${giro}>${txt}</text></g>`;
  }).join("");
  return `<svg class="cotas-plano" viewBox="0 0 ${ANCHO} ${ALTO}" preserveAspectRatio="none"><path class="tenue" d="${capas.map((c) => COTAS[c].d).join("")}"/>${g}</svg>`;
}
// Que la medida se lea siempre del mismo tamaño en pantalla, esté como esté de acercado el plano
export function ajustarCotas(svg, mundo, k) {
  svg.classList.toggle("lejos", k > 2.8);
  svg.style.setProperty("--k", k);
  svg.classList.toggle("todas", k < 0.45);   // muy de cerca ya caben: se ven todos los números
}
