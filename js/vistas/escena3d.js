// Vista 3D de la obra: el mapa dibujado como piso, los edificios levantados
// y cada trabajador como un muñequito con casco que camina a su área (o a la bodega en el receso).
import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import DWG from "../planos/dwg-final.js";
import MATERIAL from "../planos/materiales.js";
import { sol as posSol, luna as posLuna, direccion, ambiente, NORTE_PLANO } from "./cielo.js";
import { esquinas, centro as centroFig, altoDe, ALTO_MURO, altoMuroDe, ALTO_VIDRIO, esZona, nEscalones } from "./figuras.js";
import { pisoDe, PLANTAS } from "./cotas.js";
import { medidasArea, ANCHO, ALTO, PIEZAS, CAJAS, estadoPieza, piezaEn, grupoDe, segmentos, puntas, gruesoPared, tramosPared, CHICAS, RAMPAS, rampaDe } from "./mapa-svg.js";

const ESC = 0.1;                                   // unidades del plano → metros de la escena
const VERDE = 0x2b9a57, NARANJA = 0xee8420, LIMA = 0xc4ee4a;

let E = null;   // la escena vive mientras la app esté abierta; se reutiliza al cambiar de vista

const aEscena = (x, y) => new THREE.Vector3((x - ANCHO / 2) * ESC, 0, (y - ALTO / 2) * ESC);

function crear() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, stencil: true });   // stencil: para abrir hoyos en el piso
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe3ef);
  scene.fog = new THREE.Fog(0xcfe3ef, 260, 520);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 1200);
  camera.position.set(-35, 120, 135);
  // Se mueve como un mapa: arrastrar = desplazar, dos dedos / clic derecho = girar, pellizcar / rueda = acercar hacia donde apuntas
  const controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.12; controls.maxPolarAngle = Math.PI * 0.62; controls.minDistance = 2.5;   // puede bajar y mirar hacia arriba (dentro de una estructura)
  controls.maxDistance = 360;
  controls.zoomToCursor = true; controls.screenSpacePanning = false; controls.panSpeed = 1.2; controls.rotateSpeed = 0.6;
  renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
  controls.target.set(0, 0, 5);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8f7a, 1.15); scene.add(hemi);
  const sol = new THREE.DirectionalLight(0xffffff, 1.6);
  sol.position.set(-80, 160, 60); sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -100, right: 100, top: 100, bottom: -100, near: 10, far: 400 });
  scene.add(sol); scene.add(sol.target);
  // la luna: luz suave azulada (sin sombras) y los dos discos en el cielo
  const lunaLuz = new THREE.DirectionalLight(0x9fb6e0, 0); scene.add(lunaLuz);
  const disco = (color, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color, fog: false })); m.renderOrder = -1; scene.add(m); return m; };
  const discoSol = disco(0xfff2c4, 9), discoLuna = disco(0xe8edf5, 6);
  // halo del sol
  { const cv = document.createElement("canvas"); cv.width = cv.height = 64; const x = cv.getContext("2d"), gr = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,240,190,.9)"); gr.addColorStop(1, "rgba(255,220,150,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), fog: false, depthWrite: false, transparent: true })); halo.scale.set(70, 70, 1); discoSol.add(halo); }

  // Terreno alrededor del lote
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: 0xb7c99a }));
  suelo.rotation.x = -Math.PI / 2; suelo.position.y = -1.64 * 1.6 * ESC / 0.056 - 0.05; suelo.receiveShadow = true; scene.add(suelo);

  const piso = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO * ESC, ALTO * ESC), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  piso.rotation.x = -Math.PI / 2; piso.receiveShadow = true; scene.add(piso);
  // Donde hay un hoyo, el piso no se pinta (los hoyos marcan esa parte de la pantalla antes que el piso)
  for (const m of [piso.material, suelo.material]) Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });

  const edificios = new THREE.Group(); scene.add(edificios);
  const gente = new THREE.Group(); scene.add(gente);
  const hover = new THREE.Group(), marcado = new THREE.Group(), asas = new THREE.Group(); scene.add(hover, marcado, asas);
  const tip = document.createElement("div"); tip.className = "tip"; tip.hidden = true;

  // brújula: la N apunta al norte de verdad (se gira con la cámara)
  const brujula = document.createElement("div"); brujula.className = "brujula"; brujula.title = "Norte";
  brujula.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/><path class="n" d="M20 5l5 15h-10z"/><path class="s" d="M20 35l-5-15h10z"/><text x="20" y="4.2">N</text></svg><span class="hora-cielo"></span>`;
  E = { renderer, scene, camera, controls, piso, edificios, gente, hover, marcado, asas, tip, figuras: new Map(), clave: "", corriendo: false, reloj: new THREE.Clock(),
    editar: false, hovKey: "", selKey: "", cielo: { hemi, sol, lunaLuz, discoSol, discoLuna, brujula, ultimo: 0 } };

  // Editar plano: qué pieza hay bajo el puntero (pared, grada, puerta…), o -1
  const puntoBajo = (cx, cy) => {
    const r = renderer.domElement.getBoundingClientRect();
    p.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(p, camera);
    const visible = (o) => { for (; o; o = o.parent) if (!o.visible || o.userData.techo) return false; return true; };
    const golpe = ray.intersectObjects([piso, ...edificios.children], true).find((h) => !h.object.isSprite && visible(h.object));
    return golpe ? [golpe.point.x / ESC + ANCHO / 2, golpe.point.z / ESC + ALTO / 2] : null;
  };
  const piezaBajo = (cx, cy) => {
    const r = renderer.domElement.getBoundingClientRect();
    p.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(p, camera);
    const visible = (o) => { for (; o; o = o.parent) if (!o.visible || o.userData.techo) return false; return true; };
    const golpe = ray.intersectObjects([piso, ...edificios.children], true).find((h) => !h.object.isSprite && visible(h.object));
    if (!golpe) return -1;
    const i = piezaEn(golpe.point.x / ESC + ANCHO / 2, golpe.point.z / ESC + ALTO / 2, 10);
    if (i >= 0 && E.cajasCuerpo?.some((q) => { const [x, y] = segmentos(i)[0]?.[0] || [0, 0]; return x > q[0] - 4 && x < q[2] + 4 && y > q[1] - 4 && y < q[3] + 4; })) return -1;   // dentro de una caseta de paredes de la app
    return CHICAS.has(i) ? -1 : i;   // los cuadritos sueltos del plano no se tocan en 3D
  };
  const puntoSuelo = (cx, cy) => {   // punto del mapa bajo el mouse (sobre lo que se vea primero)
    const r = renderer.domElement.getBoundingClientRect();
    p.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(p, camera);
    const visible = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const golpe = ray.intersectObjects([piso, ...edificios.children], true).find((h) => !h.object.isSprite && visible(h.object));
    return golpe ? [golpe.point.x / ESC + ANCHO / 2, golpe.point.z / ESC + ALTO / 2] : null;
  };
  // Agarraderas: se arrastran para alargar la pared (la cámara no se mueve mientras tanto)
  let arrastre = null; const plano = new THREE.Plane(), golpeP = new THREE.Vector3();
  const alPlano = (e) => { const r = renderer.domElement.getBoundingClientRect();
    p.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(p, camera);
    return ray.ray.intersectPlane(plano, golpeP) ? [golpeP.x / ESC + ANCHO / 2, golpeP.z / ESC + ALTO / 2] : null; };
  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (!asas.children.length || E.dibujo) return;   // dibujando, las bolitas solo marcan (no se arrastran)
    const r = renderer.domElement.getBoundingClientRect();
    p.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(p, camera);
    const h = ray.intersectObjects(asas.children.filter((o) => o.userData.asa !== undefined))[0]; if (!h) return;
    e.stopImmediatePropagation(); try { renderer.domElement.setPointerCapture(e.pointerId); } catch (_) {}
    plano.set(new THREE.Vector3(0, 1, 0), -h.object.position.y);
    arrastre = { idx: h.object.userData.asa, fin: null, ini: alPlano(e), base: h.object.userData.base };   // sigue al dedo desde donde se agarró
  }, { capture: true });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!arrastre) return; e.stopImmediatePropagation();
    let q = alPlano(e); if (!q) return;
    if (arrastre.ini && arrastre.base) q = [arrastre.base[0] + q[0] - arrastre.ini[0], arrastre.base[1] + q[1] - arrastre.ini[1]];
    const m = E.handlers?.asaMueve?.(arrastre.idx, q[0], q[1]); if (!m) return;
    arrastre.fin = q; ponerAsas(m.asas || m.ab);
    const r = renderer.domElement.getBoundingClientRect(); tip.innerHTML = `<b>${m.texto}</b>`; tip.hidden = false;
    tip.style.left = e.clientX - r.left + 16 + "px"; tip.style.top = e.clientY - r.top + 16 + "px";
  }, { capture: true });
  const soltar = (e) => { if (!arrastre) return; e.stopImmediatePropagation(); const a = arrastre; arrastre = null; tip.hidden = true;
    if (a.fin) E.handlers?.asaSuelta?.(a.idx, a.fin[0], a.fin[1]); };
  renderer.domElement.addEventListener("pointerup", soltar, { capture: true });
  renderer.domElement.addEventListener("pointercancel", soltar, { capture: true });

  // Dibujar con el dedo (Construir, Cortar, Zona): un dedo dibuja sobre el piso; la cámara se queda quieta
  let trazo = null; const planoT = new THREE.Plane(), golpeT = new THREE.Vector3();
  const prev = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x9fd400, transparent: true, opacity: 0.75, depthTest: false }));
  prev.renderOrder = 11; prev.visible = false; scene.add(prev);
  const enPlanoT = (e) => { const r = renderer.domElement.getBoundingClientRect();
    p.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(p, camera);
    return ray.ray.intersectPlane(planoT, golpeT) ? [golpeT.x / ESC + ANCHO / 2, golpeT.z / ESC + ALTO / 2] : null; };
  const verTrazo = (a, b, e) => {
    const d = E.dibujo, A = aEscena(...a), B = aEscena(...b), y = trazo.y + 0.15;
    prev.material.color.set(d.tipo === "cortar" ? 0x7a5230 : 0x9fd400);
    if (d.tipo === "zona") { prev.scale.set(Math.max(0.2, Math.abs(B.x - A.x)), 0.12, Math.max(0.2, Math.abs(B.z - A.z))); prev.rotation.set(0, 0, 0); prev.position.set((A.x + B.x) / 2, y, (A.z + B.z) / 2); }
    else { const L = Math.max(0.2, A.distanceTo(B)), g = Math.max(0.15, d.grosor * M);
      prev.scale.set(L, d.tipo === "cortar" ? 0.12 : Math.min(2.5 * M, 4), g); prev.rotation.set(0, -Math.atan2(B.z - A.z, B.x - A.x), 0); prev.position.set((A.x + B.x) / 2, y + (d.tipo === "cortar" ? 0 : prev.scale.y / 2), (A.z + B.z) / 2); }
    prev.visible = true;
    const t = E.handlers?.trazoMueve?.(a, b); if (t?.texto && e) { const r = renderer.domElement.getBoundingClientRect(); tip.innerHTML = `<b>${t.texto}</b>`; tip.hidden = false;
      tip.style.left = e.clientX - r.left + 16 + "px"; tip.style.top = e.clientY - r.top - 40 + "px"; }
  };
  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (!E.dibujo || e.button > 0 || arrastre || trazo) return;
    const r = renderer.domElement.getBoundingClientRect();
    p.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(p, camera);
    const h = ray.intersectObject(piso)[0]; if (!h) return;
    e.stopImmediatePropagation(); try { renderer.domElement.setPointerCapture(e.pointerId); } catch (_) {}
    let a = [h.point.x / ESC + ANCHO / 2, h.point.z / ESC + ALTO / 2];
    if (E.dibujo.tipo === "lapiz") {   // tocando una pared/puerta/figura que se ve (transparente o roja): el punto es ese, no el piso de atrás
      const vis = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
      const g = ray.intersectObjects(edificios.children, true).find((x) => !x.object.isSprite && vis(x.object) && (() => { let o = x.object; while (o && !o.userData.elemento) o = o.parent; return !!o; })());
      if (g && g.distance < h.distance + 0.01) a = [g.point.x / ESC + ANCHO / 2, g.point.z / ESC + ALTO / 2];
    }
    planoT.set(new THREE.Vector3(0, 1, 0), -h.point.y); trazo = { a, b: a, y: h.point.y }; controls.enabled = false; verTrazo(a, a, e);
  }, { capture: true });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!trazo) return; e.stopImmediatePropagation();
    const q = enPlanoT(e); if (!q) return; const t = E.handlers?.trazoMueve?.(trazo.a, q);
    trazo.b = q; verTrazo(t?.a || trazo.a, t?.b || q, e);
  }, { capture: true });
  const finTrazo = (e, vale = true) => { if (!trazo) return; e.stopImmediatePropagation(); const t = trazo; trazo = null; prev.visible = false; tip.hidden = true; controls.enabled = true;
    if (vale) E.handlers?.trazo?.(t.a, t.b); };
  renderer.domElement.addEventListener("pointerup", (e) => finTrazo(e), { capture: true });
  renderer.domElement.addEventListener("pointercancel", (e) => finTrazo(e, false), { capture: true });

  let pendiente = null;
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    if (e.buttons) { tip.hidden = true; return; }                // arrastrando: no resaltar
    const ev = { x: e.clientX, y: e.clientY };
    if (pendiente) { pendiente = ev; return; }
    pendiente = ev;
    requestAnimationFrame(() => {
      const { x, y } = pendiente; pendiente = null;
      const ob0 = E.editar ? objetoBajo(x, y) : null, ob = ob0?.tipo === "pieza" ? null : ob0;
      if (ob0?.tipo === "pieza") {   // una pared/lámina del plano que se ve: se resalta su objeto
        const g = grupoDe(ob0.i), r = renderer.domElement.getBoundingClientRect(); renderer.domElement.style.cursor = "pointer";
        if (ob0.parte) { resaltar(E.hover, null, "hovKey"); brillo(ob0.im, 0xc4ee4a, ob0.i); }   // murito o lámina: solo esa parte
        else { brillo(null); resaltar(E.hover, g, "hovKey", 0xc4ee4a, 0.5); }
        const html = E.handlers?.textoPieza?.(g, ob0.parte) || "";
        if (html) { tip.innerHTML = html; tip.hidden = false; tip.style.left = x - r.left + 14 + "px"; tip.style.top = y - r.top + 14 + "px"; }
        return;
      }
      if (ob) {   // primero lo que se ve: casa, techo, columna, pared, puerta, ventana…
        resaltar(E.hover, null, "hovKey"); brillo(ob.obj, 0xc4ee4a, ob.hk == null ? ob.parte : null); renderer.domElement.style.cursor = "pointer";
        const html = ob.tipo === "elemento" ? E.handlers?.textoElemento?.(ob.id, ob.hk, ob.punto, ob.parte) : E.handlers?.textoParte?.(ob.nombre) || `<b>${ob.nombre}</b><span>Toca para pintarlo</span>`;
        const r = renderer.domElement.getBoundingClientRect();
        if (html) { tip.innerHTML = html; tip.hidden = false; tip.style.left = x - r.left + 14 + "px"; tip.style.top = y - r.top + 14 + "px"; } else tip.hidden = true;
        return;
      }
      brillo(null);
      const q0 = E.editar ? null : puntoSuelo(x, y), i = E.editar ? piezaBajo(x, y) : q0 ? piezaEn(q0[0], q0[1], 3) : -1;
      const grupo = i < 0 || CHICAS.has(i) ? null : grupoDe(i), r = renderer.domElement.getBoundingClientRect();
      if (E.editar) { renderer.domElement.style.cursor = grupo ? "pointer" : ""; resaltar(E.hover, grupo, "hovKey", 0xc4ee4a, 0.5); }
      let html = grupo ? E.handlers?.textoPieza?.(grupo) || "" : "";
      if (!html && !E.editar) {   // sin pared bajo el mouse: el área, con sus medidas
        const p = q0, a = p && (E.areasUlt || []).filter((q) => { const X = (q.x / 100) * ANCHO, Y = (q.y / 100) * ALTO; return p[0] >= X && p[0] <= X + (q.w / 100) * ANCHO && p[1] >= Y && p[1] <= Y + (q.h / 100) * ALTO; }).sort((m, n) => m.w * m.h - n.w * n.h)[0];   // la más chica que contiene el punto
        if (a) html = `<b>${a.nombre}</b><span class="med">${medidasArea(a)}</span>`;
      }
      if (!html) { tip.hidden = true; return; }
      tip.innerHTML = html; tip.hidden = false;
      tip.style.left = x - r.left + 14 + "px"; tip.style.top = y - r.top + 14 + "px";
    });
  });
  renderer.domElement.addEventListener("pointerleave", () => { tip.hidden = true; resaltar(E.hover, null, "hovKey"); brillo(null); });

  // Lo que se ve bajo el puntero en Editar: un elemento (pared, figura, puerta/ventana) o una parte para pintar (casa, techo, columna…)
  const rayH = new THREE.Raycaster(), pH = new THREE.Vector2();
  function objetoBajo(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect(); pH.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); rayH.setFromCamera(pH, camera);
    const vis = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const hits = rayH.intersectObjects(edificios.children, true).filter((h) => !h.object.isSprite && vis(h.object) && !h.object.userData.mascara);
    const solido = (h) => { const m = [].concat(h.object.material)[0]; return !(m?.transparent && (m.opacity ?? 1) < 0.6); };
    const marcado = (o) => { while (o) { if (o.userData.elemento || o.userData.piezas) return true; o = o.parent; } return false; };
    const hit = (hits[0] && !solido(hits[0]) ? hits.find((h) => solido(h) && marcado(h.object)) : null) || hits[0];
    if (!hit) return null;
    if (hit.object.userData.idxPiezas && hit.instanceId != null) { const i = hit.object.userData.idxPiezas[hit.instanceId]; if (i != null) return { tipo: "pieza", i, parte: hit.object.userData.parte || null, im: hit.object }; }
    let o = hit.object, hk = null; while (o && !o.userData.elemento && !o.userData.piezas) { if (o.userData.hueco != null && hk == null) hk = o.userData.hueco; o = o.parent; }
    if (o?.userData.elemento) return { tipo: "elemento", obj: o, id: o.userData.elemento, hk, parte: hit.object.userData.parte || null, punto: [hit.point.x / ESC + ANCHO / 2, hit.point.z / ESC + ALTO / 2] };
    if (o?.userData.piezas) return null;   // gradas del plano: las resalta el plano
    const mat = !hit.object.isInstancedMesh && (hit.object.userData.mat0 || [].concat(hit.object.material)[0]);
    if (mat?.userData?.clave && !mat.userData.sinColor) return { tipo: "parte", obj: hit.object, nombre: mat.userData.nombre || "Pieza" };   // solo esa pieza, una por una
    return null;
  }
  // brillo encima de un objeto (para que se note qué se va a tocar)
  const capaObj = new THREE.Group(); scene.add(capaObj); let objKey = null;
  let partKey = null;
  function brillo(obj, color = 0xc4ee4a, parte = null) {
    if (objKey === obj && partKey === parte) return; objKey = obj; partKey = parte; capaObj.clear(); if (!obj) return;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, depthTest: false });
    const poner = (m, mtx = m.matrixWorld) => { const h = new THREE.Mesh(m.geometry, mat); h.matrixAutoUpdate = false; h.matrix.copy(mtx); h.renderOrder = 6; capaObj.add(h); };
    if (obj.isInstancedMesh) {   // solo los pedazos de esa pieza (parte = índice de la pieza)
      obj.updateWorldMatrix(true, false); const mi = new THREE.Matrix4();
      obj.userData.idxPiezas.forEach((i, k) => { if (i === parte) { obj.getMatrixAt(k, mi); poner(obj, mi.premultiply(obj.matrixWorld).clone()); } }); return; }
    if (obj.isMaterial) { edificios.updateWorldMatrix(true, true); edificios.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && [].concat(m.material).includes(obj) && vis2(m)) poner(m); }); return; }
    obj.updateWorldMatrix(true, true);
    obj.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && (!parte || m.userData.parte === parte)) poner(m); });
  }
  const vis2 = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  E.brillo = brillo;

  // Tocar (sin arrastrar) = seleccionar persona o área
  const ray = new THREE.Raycaster(), p = new THREE.Vector2(); let ini = null;
  renderer.domElement.addEventListener("pointerdown", (e) => (ini = [e.clientX, e.clientY]));
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!ini || Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 8) return; ini = null;
    const r = renderer.domElement.getBoundingClientRect();
    p.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (E.editar) {
      ray.setFromCamera(p, camera);   // primero: una pared o figura agregada (la que se ve primero)
      const vis = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
      // lo primero SÓLIDO que se ve: se saltan las paredes transparentes del plano ("Falta"), techos de vidrio, etc.
      const hits = ray.intersectObjects(edificios.children, true).filter((h) => !h.object.isSprite && vis(h.object) && !h.object.userData.mascara);
      const solido = (h) => { const m = [].concat(h.object.material)[0]; return !(m?.transparent && (m.opacity ?? 1) < 0.6); };
      const marcado = (o) => { while (o) { if (o.userData.elemento || o.userData.piezas) return true; o = o.parent; } return false; };
      // si lo primero es transparente y detrás hay un objeto propio (elemento o gradas), se elige ese
      const detras = hits[0] && !solido(hits[0]) ? hits.find((h) => solido(h) && marcado(h.object)) : null;
      const hit = detras || hits[0];
      // una pared/lámina del plano dibujada en 3D: se elige esa pieza
      if (hit?.object.userData.idxPiezas && hit.instanceId != null) { const i = hit.object.userData.idxPiezas[hit.instanceId]; if (i != null && E.handlers?.pieza) { tip.hidden = true; return E.handlers.pieza(i, hit.object.userData.parte || null); } }
      // una pieza del plano dibujada en 3D (gradas): se elige la pieza
      { let o = hit?.object; while (o && !o.userData.piezas && !o.userData.elemento) o = o.parent;
        if (o?.userData.piezas && E.handlers?.pieza) { tip.hidden = true; return E.handlers.pieza(o.userData.piezas[0]); } }
      let o = hit?.object, hk = null; while (o && !o.userData.elemento) { if (o.userData.hueco != null && hk == null) hk = o.userData.hueco; o = o.parent; }
      const qh = hit ? [hit.point.x / ESC + ANCHO / 2, hit.point.z / ESC + ALTO / 2] : null;   // dónde se tocó (en el plano)
      if (o && E.handlers?.elemento?.(o.userData.elemento, hk, qh, hit.object.userData.parte || null)) { tip.hidden = true; return; }
      const q = puntoBajo(e.clientX, e.clientY);
      // cualquier otra cosa que se ve (estante, columna, caseta, techo…): se elige para pintarla
      const mat = hit && !hit.object.isInstancedMesh && (hit.object.userData.mat0 || [].concat(hit.object.material)[0]);
      if (mat?.userData?.clave && !mat.userData.sinColor && E.handlers?.parte?.({ clave: hit.object.userData.pk || mat.userData.clave, nombre: mat.userData.nombre, color: "#" + mat.color.getHexString(), original: mat.userData.color0, dims: hit.object.userData.dim0?.toArray() }, q)) { tip.hidden = true; return; }
      if (q && E.handlers?.pared?.(q[0], q[1])) { tip.hidden = true; return; }
      const i = piezaBajo(e.clientX, e.clientY); if (i >= 0) { tip.hidden = true; return E.handlers?.pieza?.(i); }
    }
    ray.setFromCamera(p, camera);
    // tocar la puerta del sótano (o su letrero): la cámara entra; desde adentro, tocarla otra vez sale a la rampa
    { const hs = ray.intersectObjects(edificios.children, true), h = hs.find((q) => !q.object.isSprite || q.object.userData.entrar);
      if (h?.object.userData.entrar || hs.some((q) => q.object.isSprite && q.object.userData.entrar)) return entrarSotano(); }
    const golpe = ray.intersectObjects(gente.children, true)[0];
    if (golpe) { let o = golpe.object; while (o && !o.userData.id) o = o.parent; if (o) return E.handlers?.persona(o.userData.id); }
    const enPiso = ray.intersectObject(piso)[0];
    if (enPiso) E.handlers?.punto(((enPiso.point.x / ESC + ANCHO / 2) / ANCHO) * 100, ((enPiso.point.z / ESC + ALTO / 2) / ALTO) * 100);
  });

  new ResizeObserver(() => ajustar()).observe(document.body);
}

function ajustar() {
  const c = E.renderer.domElement.parentElement; if (!c) return;
  const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
  E.renderer.setSize(w, h, false); E.camera.aspect = w / h; E.camera.updateProjectionMatrix();
}

function ponerPiso(svg) {
  const img = new Image(), k = 1.4;
  const s = svg.replace('<svg class="mundo"', `<svg class="mundo" width="${ANCHO * k}" height="${ALTO * k}"`);
  img.onload = () => {
    const cv = document.createElement("canvas"); cv.width = ANCHO * k; cv.height = ALTO * k;
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = E.renderer.capabilities.getMaxAnisotropy();
    E.piso.material.map = t; E.piso.material.needsUpdate = true;
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
}

// ---------- Niveles (según secciones AR-08 / G-05) ----------
// Metros sobre el nivel de abajo (N 868.96). Calle ≈ 867.32.
const BASE_N = 868.96, CALLE = -1.64, EXAGERA = 1;   // alturas reales (antes se exageraban y los edificios quedaban más altos que en obra)
// "Acceso a taller" (junto al lavado y el basurero) NO es rampa: es plano, al nivel del patio, hasta el portón; la rampita
// para bajar a la calle está afuera, en la acera (ver ACERA_PORTON)
const ACCESO_PLANO = /acceso a taller/i;
const esRampa = (a) => a.tipo === "rampa" && !ACCESO_PLANO.test(a.nombre || "");
const caja = (a) => ({ x0: (a.x / 100) * ANCHO, y0: (a.y / 100) * ALTO, x1: ((+a.x + +a.w) / 100) * ANCHO, y1: ((+a.y + +a.h) / 100) * ALTO });
// Tres plataformas (confirmadas en obra):
//  abajo  N 868.96: taller, rebalse técnico, todo GWM y Marca 4, comedor
//  medio  N 870.00: Chery y Nissan (salas, oficinas, exhibición)
//  arriba N 871.92: patio de maniobras, rebalse, empleados, entrega de vehículos, café
//  la bodega está abajo y la casa de encima queda al nivel de arriba
const ABAJO = 0, MEDIO = 1.04, ARRIBA = 2.96;
// calle del sur, del lado este: sube parejo (G-02: ≈ N 870.86 en x 760, N 871.3 en el portón x 1020, N 871.96 en x 1330)
// afuera del portón azul (G-02 Mo4–Mo3): la acera baja en rampita del nivel del patio a la calle
const ACERA_PORTON = { c: { x0: 975, y0: 1450, x1: 1087, y1: 1480 }, eje: "y", n: [2.96, 2.4], sinRotulo: true };
const CALLE_SUR = (x) => 1.9 + ((Math.min(1388, Math.max(760, x)) - 760) / 570) * 1.1;
function nivelFijo(a) {
  const n = a.nombre || "";
  if (a.es_receso) return ABAJO;                   // bodega: abajo, al nivel del rebalse técnico
  if (ACCESO_PLANO.test(n)) return ARRIBA;         // acceso por el portón azul: al nivel del patio y del lavado
  if (/t[eé]cnico|taller|gwm|marca [34]|demo, entrega y exhibici|comedor|lockers|el[eé]ctric|compresor|repuestos|desvestid|^ba[ñn]os$/i.test(n)) return ABAJO;   // (nombres del plano 19-nov incluidos: renombrar no cambia el piso)
  if (/patio|rebalse|empleados|entrega de veh|caf[eé]|atenci|lavado/i.test(n)) return ARRIBA;   // el lavado va al nivel del patio de maniobras
  return MEDIO;
}
// Rampa del lado del lavado (franja este del plano), según fotos 23-nov: piso de adopasto que baja del patio (sur) hasta el
// nivel del taller (norte); abajo, una losita plana de concreto frente a la puerta del SÓTANO 1, pegada al piso del taller.
const RAMPA_ESTE = { c: { x0: 1264, y0: 770, x1: 1337, y1: 1312 }, eje: "y", n: [ABAJO, ARRIBA] };
const DESCANSO_ESTE = { c: { x0: 1264, y0: 705, x1: 1337, y1: 770 }, eje: "y", n: [ABAJO, ABAJO], sinRotulo: true };
// Rampa Chery (AR-01: "Rampa Chery 12%, a verificar"): solo la franja junto a las jardineras; el resto (carros demo) es plano.
// Baja hacia la calle (oeste) y sube hacia el proyecto (este, nivel Chery).
const RAMPA_CHERY = { c: { x0: 140, y0: 748, x1: 325, y1: 813 }, eje: "x", n: [ABAJO, MEDIO] };
// Lado del boulevard (AR-01), más bajo que las salas; lo separa un murito con barandal en la orilla de las salas (x 330):
//  carriles, carros demo y estacionamiento de clientes: N 868.97 junto a Marca 4 → N 868.15 a medio camino → N 868.32 abajo
//  Exhibición exterior (3) a N 868.32; "Rampa existente" de Carros demo Nissan sube de N 868.32 a Entrega de vehículos (N 869.95)
const LADO_BOULEVARD = [
  { c: { x0: 85, y0: 715, x1: 330, y1: 1310 }, eje: "y", n: [0.01, -0.64], sinRotulo: true },   // baja parejo, sin hundirse en medio (no es rampa)
  { c: { x0: 85, y0: 1310, x1: 352, y1: 1446 }, eje: "y", n: [-0.64, -0.64], sinRotulo: true },
  // G-02 + foto 20-nov: rampa frente a la oficina. La calle del sur va en pendiente: junto a las gradas el piso está en N 869.95
  // y hacia la calle sube hasta casi el nivel del pasillo (al final del pasillo queda casi al ras). Esquinas: [NO, NE, SO, SE]
  // foto marcada 20-nov: la rampa sube pareja hacia el este (x 352 → 530) y arriba queda un descanso angosto frente al pasillo
  // (x 530 → 555) al nivel de la plataforma; hacia el sur (junto a la valla) el descanso se levanta un poco. Esquinas [NO, NE, SO, SE]
  //   (las gradas, elemento de la app, van de la esquina del muro a lo largo de la rampa hasta el descanso)
  { c: { x0: 352, y0: 1318, x1: 530, y1: 1446 }, esq: [-0.64, 1.04, -0.64, 1.3], n: [-0.64, 1.3] },
  { c: { x0: 530, y0: 1318, x1: 556, y1: 1446 }, esq: [1.04, 1.04, 1.3, 1.42], n: [1.04, 1.42], sinRotulo: true },
  // calle del sur (video 20-nov): sigue la orilla de la rampa, sin escalón: abajo al oeste (adoquín) y sube hacia el este
  { c: { x0: 330, y0: 1446, x1: 530, y1: 1520 }, eje: "x", n: [-0.64, 1.3], sinRotulo: true },
  { c: { x0: 530, y0: 1446, x1: 760, y1: 1520 }, eje: "x", n: [1.3, 1.9], sinRotulo: true },
  // y sigue subiendo hacia el este (G-02: curvas 871.00 → 872.00 frente a Mo5…Mo1; junto al portón del acceso al taller ≈ 871.3)
  { c: { x0: 760, y0: 1446, x1: 1388, y1: 1520 }, eje: "x", n: [1.9, CALLE_SUR(1388)], sinRotulo: true },
  // GWM junto al boulevard (G-02 entre Mo16 y Mo18 + AR-01): el estacionamiento de clientes está hundido (N 867.90) y a cada lado
  // una rampa (los triángulos del plano) que sube de la acera (N 867.37) a la exhibición (N 868.95)
  { c: { x0: 85, y0: 276, x1: 245, y1: 482 }, eje: "x", n: [-1.06, -1.06], sinRotulo: true },
  { c: { x0: 85, y0: 129, x1: 253, y1: 274 }, eje: "x", n: [-1.59, 0] },
  { c: { x0: 85, y0: 485, x1: 253, y1: 592 }, eje: "x", n: [-1.59, 0] },
];
// Estado de una rampa del plano: el de la mayoría de sus rayas (se marcan juntas)
const rayasDe = (r) => RAMPAS.find((q) => q.c.x0 < r.c.x1 && q.c.x1 > r.c.x0 && q.c.y0 < r.c.y1 && q.c.y1 > r.c.y0);
function estadoRampa(r, piezas) {
  const q = rayasDe(r); if (!q) return "existe";
  const n = {}; for (const i of q.piezas) { const e = estadoPieza(i, piezas); n[e] = (n[e] || 0) + 1; }
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0][0];
}
// Losa inclinada de una rampa (para la que falta o va a medias, y para resaltarla)
function losaRampa(r, mat, alza = 0.04) {
  const n0 = r.n[0] * EXAGERA * M, n1 = r.n[1] * EXAGERA * M, a = aEscena(r.c.x0, r.c.y0), b = aEscena(r.c.x1, r.c.y1);
  const geo = new THREE.BufferGeometry(), x = r.eje === "x";
  const h = (sx, sz) => (x ? (sx === a.x ? n0 : n1) : (sz === a.z ? n0 : n1)) + alza;
  const v = [[a.x, a.z], [b.x, a.z], [b.x, b.z], [a.x, b.z]].flatMap(([sx, sz]) => [sx, h(sx, sz), sz]);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.setIndex([0, 2, 1, 0, 3, 2]); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.material.side = THREE.DoubleSide; return m;
}
// Prepara la función de altura del terreno: cada área a su nivel; las rampas suben de un nivel al otro
function prepararNiveles(areas, piezas = {}) {
  const planas = areas.filter((a) => !esRampa(a) && !esZona(a)).map((a) => ({ a, c: caja(a), n: nivelFijo(a) }));   // las zonas agregadas no cambian el piso
  const fuera = (x, y) => x < 0.06 * ANCHO || y > 0.955 * ALTO;   // calle y acera
  const plano = (x, y) => {
    if (fuera(x, y)) return x > 760 && y > 0.955 * ALTO ? CALLE_SUR(x) : CALLE;   // la calle del sur al este va alta (el acceso al taller no es un hoyo)
    let mejor = null, d = Infinity;
    for (const p of planas) {
      const dx = Math.max(p.c.x0 - x, 0, x - p.c.x1), dy = Math.max(p.c.y0 - y, 0, y - p.c.y1), dd = 25 * dx * dx + dy * dy;   // fuera de las áreas manda la que está arriba/abajo: los cortes salen rectos, no en diagonal
      if (dd < d || (dd === d && dd === 0 && p.n > mejor.n)) { d = dd; mejor = p; }
    }
    return mejor ? mejor.n : 0;
  };
  const rampas = areas.filter(esRampa).map((a) => {
    const c = caja(a), mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2, m = 12;
    const ex = [plano(c.x0 - m, my), plano(c.x1 + m, my)], ey = [plano(mx, c.y0 - m), plano(mx, c.y1 + m)];
    const dx = Math.abs(ex[1] - ex[0]), dy = Math.abs(ey[1] - ey[0]);
    // sube por el lado que cambia de nivel; si los dos cambian igual, por lo largo de la rampa
    const eje = Math.abs(dx - dy) < 0.3 ? (c.x1 - c.x0 >= c.y1 - c.y0 ? "x" : "y") : dx > dy ? "x" : "y";
    // los lados de la rampa llegan hasta la pared de al lado (la de la bodega): sin zanja entre la rampa y la pared
    const L = 5, cc = eje === "y" ? { ...c, x0: c.x0 - L, x1: c.x1 } : { ...c, y0: c.y0 - L, y1: c.y1 + L };
    if (/circulaci[oó]n central/i.test(a.nombre || "")) return { a, c: { ...cc, y0: 713 }, eje: "y", n: [ABAJO, ARRIBA] };   // sube parejo de punta a punta, sin descanso
    return { a, c: cc, eje, n: eje === "x" ? ex : ey };
  });
  rampas.unshift(DESCANSO_ESTE, RAMPA_ESTE, ACERA_PORTON, ...LADO_BOULEVARD);
  if (estadoRampa(RAMPA_CHERY, piezas) === "existe") rampas.unshift(RAMPA_CHERY);   // mientras no esté hecha, esa franja queda plana
  E.altura = (x, y) => EXAGERA * alturaReal(x, y);
  const alturaReal = (x, y) => {
    for (const r of rampas) if (x >= r.c.x0 && x <= r.c.x1 && y >= r.c.y0 && y <= r.c.y1) {
      if (r.esq) { const u = (x - r.c.x0) / (r.c.x1 - r.c.x0), v = (y - r.c.y0) / (r.c.y1 - r.c.y0), [a, b, c, d] = r.esq;
        return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v; }
      const t = r.eje === "x" ? (x - r.c.x0) / (r.c.x1 - r.c.x0) : (y - r.c.y0) / (r.c.y1 - r.c.y0);
      return r.n[0] + (r.n[1] - r.n[0]) * t;
    }
    return plano(x, y);
  };
  E.niveles = { planas, rampas };
}
const M = ESC / 0.056;                                         // metros → unidades de la escena
const hEscena = (sx, sz) => E.altura(sx / ESC + ANCHO / 2, sz / ESC + ALTO / 2) * M;

// Terreno: una malla que sube y baja con los niveles; los desniveles se ven como taludes grises
function ponerTerreno() {
  const nx = 230, ny = 252, g = new THREE.PlaneGeometry(ANCHO * ESC, ALTO * ESC, nx, ny);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), hs = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) { hs[i] = hEscena(pos.getX(i), pos.getZ(i)); pos.setY(i, hs[i]); }
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const k = j * (nx + 1) + i, h = hs[k];
    const v = [i > 0 ? hs[k - 1] : h, i < nx ? hs[k + 1] : h, j > 0 ? hs[k - nx - 1] : h, j < ny ? hs[k + nx + 1] : h];
    const salto = Math.max(...v.map((o) => Math.abs(o - h))), c = salto > 1.2 ? 0.5 : 1;
    col.set([c, c, c * 0.98], k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  E.piso.geometry.dispose(); E.piso.geometry = g; E.piso.rotation.x = 0;
  E.piso.material.vertexColors = true;
  // En los taludes (caras casi verticales) no se pinta el plano: si no, sus líneas se estiran hacia abajo como rayas
  // Sótano 1: el terreno no se dibuja por debajo del nivel del rebalse dentro del sótano ni en su puerta (si no, el talud
  // del terreno tapa la puerta y se mete al cuarto)
  const r1 = [aEscena(SOTANO1.x0, SOTANO1.y0), aEscena(SOTANO1.x1, SOTANO1.y1)], r2 = [aEscena(1254, 735), aEscena(1267, 769)], hy = ARRIBA * M - 0.05;
  const vec = (v) => `vec4(${[r1, r2][v][0].x.toFixed(3)}, ${[r1, r2][v][0].z.toFixed(3)}, ${[r1, r2][v][1].x.toFixed(3)}, ${[r1, r2][v][1].z.toFixed(3)})`;
  E.piso.material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vNY;\nvarying vec3 vWP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvNY = normal.y;\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vNY;\nvarying vec3 vWP;
bool dentroR(vec4 r) { return vWP.x > r.x && vWP.x < r.z && vWP.z > r.y && vWP.z < r.w; }`)
      .replace("void main() {", `void main() {\n  if (vWP.y < ${hy.toFixed(3)} && (dentroR(${vec(0)}) || dentroR(${vec(1)}))) discard;`)
      .replace("#include <map_fragment>", "#ifdef USE_MAP\nvec4 sampledDiffuseColor = vNY < 0.55 ? vec4(0.8, 0.79, 0.76, 1.0) : texture2D(map, vMapUv);\ndiffuseColor *= sampledDiffuseColor;\n#endif");
  };
  E.piso.material.needsUpdate = true;
}

// ---------- Paredes y columnas del plano (cada pieza con su estado: hecho, en construcción o falta) ----------
// Alturas del AR-08: salas 6.45 (ventanería 3.00 + franja 1.25 + 2.20 a la fascia, fachada y sección A-A),
// oficinas 3.72 (sección B-B), lavado 4.51 con techo al 8% (sección B-B). Taller: estructura propia (ver estructuraTaller).
// ALTO_MURO (metros por tipo de área) viene de figuras.js; receso = ARRIBA × EXAGERA (la bodega llega al nivel de arriba)
const tipoEn = (areas, x, y) => { const a = areaDe(areas, x, y); return a ? (a.es_receso ? "receso" : a.tipo) : null; };
const altoMuroEn = (areas, x, y) => { const a = areaDe(areas, x, y); return a?.es_receso ? ALTO_MURO.receso : altoMuroDe(a); };   // metros, o undefined si no hay área con alto
function areaDe(areas, x, y) {
  return areas.filter((a) => { const c = caja(a); return !esZona(a) && x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1; }).sort((p, q) => p.w * p.h - q.w * q.h)[0];
}
function polilineas(d) {
  const t = d.match(/[MLCZ]|-?\d+\.?\d*/g) || [], out = []; let cur = null, i = 0;
  while (i < t.length) {
    const c = t[i++];
    if (c === "M") { cur = [[+t[i], +t[i + 1]]]; out.push(cur); i += 2; }
    else if (c === "L") { cur.push([+t[i], +t[i + 1]]); i += 2; }
    else if (c === "C") { cur.push([+t[i + 4], +t[i + 5]]); i += 6; }
    else if (c === "Z") { if (cur) cur.push(cur[0]); }
    else { cur?.push([+c, +t[i]]); i += 1; }
  }
  return out;
}
const MAT = {
  existe: new THREE.MeshStandardMaterial({ color: 0xd5cfc3, roughness: 0.9 }),
  en_proceso: new THREE.MeshStandardMaterial({ color: 0xc98a2c, roughness: 0.8 }),
  existe_tr: new THREE.MeshStandardMaterial({ color: 0xeceae5, roughness: 0.7 }),   // tablaroca: lisa y blanca
  falta: new THREE.MeshStandardMaterial({ color: 0x5f88b3, transparent: true, opacity: 0.27, depthWrite: false }),
};
function ponerParedes(areas, piezas) {
  const lista = { existe: [], existe_tr: [], en_proceso: [], falta: [] }, vidMuros = [];
  const esVidrio = (i) => MATERIAL[i] === "vidrio" || MATERIAL[i] === "ventana";   // capas del DWG final
  PIEZAS.forEach(([clase, , , d], i) => {
    if (clase !== "muro" && clase !== "columna") return;
    if (CHICAS.has(i)) return;   // cuadritos sueltos del plano (bases, postes): no son paredes
    const est = estadoPieza(i, piezas), c = CAJAS[i], cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
    if (!lista[est]) return;   // "no va"
    const tipo = tipoEn(areas, cx, cy), base = E.altura(cx, cy) * M;
    // supervisor, casita del comedor y fila norte se dibujan aparte (fotos); pero lo NUEVO del plano (lo que no existe hoy)
    // sí se dibuja aquí, con su estado, para que lo que se marca en 2D se vea igual en 3D
    const especial = enSupervisor(cx, cy) || enFilaNorte(cx, cy);
    if (especial && PIEZAS[i][4]) return;
    if (clase === "columna") {
      if (enTaller(cx, cy) || enGalera(cx, cy)) return;   // las del taller son de acero y van con su estructura (ver estructuraTaller)
      // cada columna con SU medida del plano (de 0.25 a 0.50 m); si el plano la dibujó como una raya, cuadrada con su lado largo
      const alto = (altoMuroEn(areas, cx, cy) || 4.5) * M * (est === "en_proceso" ? 0.5 : 1);
      let w = (c.x1 - c.x0) * 0.056, h = (c.y1 - c.y0) * 0.056; const mx = Math.max(w, h, 0.15); if (w < 0.08) w = mx; if (h < 0.08) h = mx;
      lista[est].push([cx, cy, Math.min(1.4, w) * M, Math.min(1.4, h) * M, 0, base, alto, i]); return;
    }
    const alto = (especial ? 2.72 : altoMuroEn(areas, cx, cy) || 1.1) * M * (est === "en_proceso" ? 0.5 : 1);   // adentro de las casitas: hasta el cielo (2.72 m, G-06)
    const tr = MATERIAL[i] === "tablaroca", vid = esVidrio(i) && !especial;
    for (const pl of polilineas(d)) for (let k = 1; k < pl.length; k++) {
      const [x0, y0] = pl[k - 1], [x1, y1] = pl[k], L = Math.hypot(x1 - x0, y1 - y0);
      if (L < 1.5) continue;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      if (vid) { vidMuros.push({ mx, my, L, ang: Math.atan2(y1 - y0, x1 - x0), est, i }); continue; }   // el DWG dice que aquí va vidrio fijo
      lista[tr && est === "existe" ? "existe_tr" : est].push([mx, my, L * ESC + (tr ? 0.1 : 0.35), tr || tipo === "oficinas" ? 0.22 : 0.38, Math.atan2(y1 - y0, x1 - x0), enCafe(cx, cy) ? ARRIBA * EXAGERA * M : E.altura(mx, my) * M, enCafe(cx, cy) ? 2.6 * M : alto, i]);
    }
  });
  // el plano dibuja cada pared con dos rayas (sus dos caras): en 3D va UNA sola pared, no dos o tres pegadas
  for (const est of Object.keys(lista)) {
    const ok = [];
    for (const it of lista[est]) {
      const gemela = ok.find((o) => Math.abs(Math.sin(o[4] - it[4])) < 0.05 && Math.abs(o[2] - it[2]) < 3 * ESC && Math.hypot(o[0] - it[0], o[1] - it[1]) < 3.2);
      if (!gemela) ok.push(it);
    }
    lista[est] = ok;
  }
  ponerLamina(piezas, lista);
  // frentes de vidrio de las oficinas: el plano los dibuja con dos rayas finas pegadas (≈5 cm); en 3D va un vidrio
  const vidrios = { existe: [], en_proceso: [], falta: [] }, finos = [];
  const VIDRIO_FALTA = new THREE.MeshStandardMaterial({ color: 0x8fc4e6, transparent: true, opacity: 0.16, depthWrite: false });
  PIEZAS.forEach(([clase, , , d], i) => {
    if (clase !== "fino") return;
    const c = CAJAS[i], cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
    if (tipoEn(areas, cx, cy) !== "oficinas" && !esVidrio(i)) return;
    const est = estadoPieza(i, piezas); if (!vidrios[est]) return;
    for (const pl of polilineas(d)) for (let k = 1; k < pl.length; k++) {
      const [x0, y0] = pl[k - 1], [x1, y1] = pl[k], L = Math.hypot(x1 - x0, y1 - y0);
      if (L < 8) continue;
      const hz = Math.abs(y1 - y0) < 0.3, vt = Math.abs(x1 - x0) < 0.3; if (!hz && !vt) continue;
      finos.push({ hz, a: hz ? Math.min(x0, x1) : Math.min(y0, y1), b: hz ? Math.max(x0, x1) : Math.max(y0, y1), o: hz ? (y0 + y1) / 2 : (x0 + x1) / 2, i, est });
    }
  });
  // muros que en el DWG son vidrio fijo / ventanal: un solo vidrio por par de rayas
  const yaV = [];
  for (const v of vidMuros) {
    if (yaV.some((o) => Math.abs(Math.sin(o.ang - v.ang)) < 0.05 && Math.hypot(o.mx - v.mx, o.my - v.my) < 2.5 && Math.abs(o.L - v.L) < 3)) continue;
    yaV.push(v);
    const muro = altoMuroEn(areas, v.mx, v.my) || ALTO_MURO.oficinas, nuevo = v.est !== "existe" && muro > ALTO_VIDRIO;
    vidrios[v.est].push([v.mx, v.my, v.L * ESC, 0.12, v.ang, E.altura(v.mx, v.my) * M, (nuevo ? ALTO_VIDRIO : muro) * M * (v.est === "en_proceso" ? 0.5 : 1), v.i]);
    if (v.est === "falta" && nuevo) lista.falta.push([v.mx, v.my, v.L * ESC, 0.22, v.ang, E.altura(v.mx, v.my) * M + ALTO_VIDRIO * M, (muro - ALTO_VIDRIO) * M, v.i]);
  }
  const usados = new Set();
  for (const f of finos) {
    if (usados.has(f)) continue;
    const par = finos.find((g) => g !== f && !usados.has(g) && g.hz === f.hz && Math.abs(g.o - f.o) > 0.2 && Math.abs(g.o - f.o) < 1.6 && Math.min(f.b, g.b) - Math.max(f.a, g.a) > 6);
    if (!par) continue;
    usados.add(f); usados.add(par);
    const a = Math.max(f.a, par.a), b = Math.min(f.b, par.b), o = (f.o + par.o) / 2, mx = f.hz ? (a + b) / 2 : o, my = f.hz ? o : (a + b) / 2;
    // si en ese lugar ya hay una pared del plano, no se pone vidrio encima
    if (Object.values(lista).some((L) => L.some((w) => Math.hypot(w[0] - mx, w[1] - my) < 3 && Math.abs(w[2] - (b - a) * ESC) < 4 * ESC))) continue;
    const muro = altoMuroEn(areas, mx, my) || ALTO_MURO.oficinas, nuevo = f.est !== "existe" && muro > ALTO_VIDRIO;
    vidrios[f.est].push([mx, my, (b - a) * ESC, 0.12, f.hz ? 0 : Math.PI / 2, E.altura(mx, my) * M, (nuevo ? ALTO_VIDRIO : muro) * M * (f.est === "en_proceso" ? 0.5 : 1), f.i]);
    // lo nuevo: vidrio hasta 2.10 m y encima la división (secciones D2 y D3 del AR-08)
    if (f.est === "falta" && nuevo) lista.falta.push([mx, my, (b - a) * ESC, 0.22, f.hz ? 0 : Math.PI / 2, E.altura(mx, my) * M + ALTO_VIDRIO * M, (muro - ALTO_VIDRIO) * M, f.i]);
  }
  const geo = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 1, 0);
  for (const [est, items] of Object.entries(vidrios)) {
    if (!items.length) continue;
    const im = new THREE.InstancedMesh(geo, est === "falta" ? VIDRIO_FALTA : MAT_VIDRIO, items.length);
    items.forEach(([x, y, largo, grueso, ang, base, alto], k) => { const p = aEscena(x, y); p.y = base + alto / 2; q.setFromAxisAngle(eje, -ang); im.setMatrixAt(k, m4.compose(p, q, new THREE.Vector3(largo, alto, grueso))); });
    im.userData.idxPiezas = items.map((it) => it[7]); im.receiveShadow = true; E.edificios.add(im);
  }
  for (const [est, items] of Object.entries(lista)) {
    if (!items.length) continue;
    const im = new THREE.InstancedMesh(geo, MAT[est], items.length);
    items.forEach(([x, y, largo, grueso, ang, base, alto], k) => {
      const p = aEscena(x, y); p.y = base + alto / 2; q.setFromAxisAngle(eje, -ang);
      im.setMatrixAt(k, m4.compose(p, q, new THREE.Vector3(largo, alto, grueso)));
    });
    im.userData.idxPiezas = items.map((it) => it[7]);
    im.castShadow = est !== "falta"; im.receiveShadow = true; E.edificios.add(im);
  }
}

// Paredes del taller de murito de block con lámina encima (como en obra). Lo que falta o está en construcción va con el estilo de siempre.
const MURITO = 1.2, ALTO_LAMINA = 6;   // metros
const MAT_MURITO = new THREE.MeshStandardMaterial({ color: 0xd8c48c, roughness: 0.95 });
const MAT_LAMINA = new THREE.MeshStandardMaterial({ color: 0x8b949b, roughness: 0.55, metalness: 0.45 });
function ponerLamina(piezas, lista) {
  const murito = [], lamina = [];
  PIEZAS.forEach(([clase, , , d], i) => {
    if (clase !== "lamina") return;
    if (enSupervisor(...centro(i))) return;
    const est = estadoPieza(i, piezas);
    if (est === "quitado") return;
    if (est === "existe" && enTaller(...centro(i)) && (centro(i)[0] < 945 || centro(i)[0] > 1320)) return;   // las paredes oeste y este del taller ya las dibuja filaNorteTaller
    for (const pl of polilineas(d)) for (let k = 1; k < pl.length; k++) {
      const [x0, y0] = pl[k - 1], [x1, y1] = pl[k], L = Math.hypot(x1 - x0, y1 - y0);
      if (L < 1.5) continue;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ang = Math.atan2(y1 - y0, x1 - x0), largo = L * ESC + 0.2;
      const base = E.altura(mx, my) * M;
      if (est !== "existe") { lista[est].push([mx, my, largo, 0.38, ang, base, ALTO_LAMINA * M * (est === "en_proceso" ? 0.5 : 1), i]); continue; }
      murito.push([mx, my, largo, 0.5, ang, base, MURITO * M, i]);
      lamina.push([mx, my, largo, 0.18, ang, base + MURITO * M, (ALTO_LAMINA - MURITO) * M, i]);
    }
  });
  const geo = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 1, 0);
  for (const [items, mat] of [[murito, MAT_MURITO], [lamina, MAT_LAMINA]]) {
    if (!items.length) continue;
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach(([x, y, largo, grueso, ang, base, alto], k) => {
      const p = aEscena(x, y); p.y = base + alto / 2; q.setFromAxisAngle(eje, -ang);
      im.setMatrixAt(k, m4.compose(p, q, new THREE.Vector3(largo, alto, grueso)));
    });
    im.userData.idxPiezas = items.map((it) => it[7]);   // qué pieza del plano es cada pedazo (para tocarla)
    im.userData.parte = mat === MAT_MURITO ? "murito" : "lamina";   // se puede borrar solo el murito o solo la lámina
    im.castShadow = true; im.receiveShadow = true; E.edificios.add(im);
  }
}

// ---------- Gradas: escalones de verdad, de un nivel al otro, con pasamanos ----------
function ponerGradas(piezas) {
  PIEZAS.forEach(([clase, , , d], i) => {
    if (clase !== "grada") return;
    const est = estadoPieza(i, piezas), lineas = polilineas(d).filter((l) => l.length === 2);
    if (!MAT[est]) return;
    // los escalones son las rayas cortas paralelas; las largas son los lados y el pasamanos
    const horiz = lineas.filter(([a, b]) => Math.abs(a[1] - b[1]) < 1), vert = lineas.filter(([a, b]) => Math.abs(a[0] - b[0]) < 1);
    const largo = (l) => Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]);
    const ejeY = horiz.length >= vert.length;                  // escalones horizontales → se sube en Y
    const pasos = (ejeY ? horiz : vert).filter((l) => largo(l) < 40);
    if (pasos.length < 2) return;
    const c = CAJAS[i], k = ejeY ? 1 : 0, o = 1 - k;
    const pos = pasos.map((l) => l[0][k]).sort((a, b) => a - b);
    const ancho0 = Math.min(...pasos.map((l) => Math.min(l[0][o], l[1][o]))), ancho1 = Math.max(...pasos.map((l) => Math.max(l[0][o], l[1][o])));
    const paso = (pos[pos.length - 1] - pos[0]) / (pos.length - 1);
    const ini = pos[0] - paso, fin = pos[pos.length - 1] + paso, mid = (ancho0 + ancho1) / 2;
    const punto = (t, extra = 0) => (ejeY ? [mid, t + extra] : [t + extra, mid]);
    // el nivel se mide pasando el descanso (la grada completa, con pasamanos), no solo los escalones
    const cIni = ejeY ? c.y0 : c.x0, cFin = ejeY ? c.y1 : c.x1;
    let hIni = E.altura(...punto(cIni, -8)) * M, hFin = E.altura(...punto(cFin, 8)) * M;
    if (Math.abs(hFin - hIni) < 0.5) hIni = hFin + 0.6 * EXAGERA * M;   // mismo nivel: unos escalones de banqueta
    const baja = Math.min(hIni, hFin), sube = Math.abs(hFin - hIni), n = Math.max(pos.length + 1, Math.round(sube / (0.18 * EXAGERA * M)));
    const mat = MAT[est], g = new THREE.Group(), fondo = (fin - ini) / n, ancho = (ancho1 - ancho0) * ESC;
    g.userData.piezas = [i];   // para elegirla tocando la escalera y resaltarla entera
    for (let s = 0; s < n; s++) {
      const t = hFin > hIni ? ini + fondo * (s + 0.5) : fin - fondo * (s + 0.5), alto = (sube * (s + 1)) / n;
      const p = aEscena(...punto(t));
      const m = new THREE.Mesh(new THREE.BoxGeometry(ejeY ? ancho : fondo * ESC, alto, ejeY ? fondo * ESC : ancho), mat);
      m.position.set(p.x, baja + alto / 2, p.z); m.castShadow = est !== "falta"; m.receiveShadow = true; g.add(m);
    }
    // descanso arriba, a nivel del piso alto
    const [d0, d1] = hFin > hIni ? [fin, cFin] : [cIni, ini];
    if (d1 - d0 > 1) {
      const p = aEscena(...punto((d0 + d1) / 2)), largoD = (d1 - d0) * ESC;
      const m = new THREE.Mesh(new THREE.BoxGeometry(ejeY ? ancho : largoD, sube, ejeY ? largoD : ancho), mat);
      m.position.set(p.x, baja + sube / 2, p.z); m.castShadow = est !== "falta"; m.receiveShadow = true; g.add(m);
    }
    // pasamanos a los dos lados
    const largoRun = (fin - ini) * ESC, inc = Math.hypot(largoRun, sube), barra = 0.9 * M;
    const matP = new THREE.MeshStandardMaterial({ color: est === "falta" ? 0x6f93b8 : 0x3b4046, transparent: est === "falta", opacity: est === "falta" ? 0.3 : 1, metalness: 0.5 });
    for (const lado of [ancho0, ancho1]) {
      const centro = aEscena(...(ejeY ? [lado, (ini + fin) / 2] : [(ini + fin) / 2, lado]));
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, inc), matP);
      r.position.set(centro.x, baja + sube / 2 + barra, centro.z);
      const ang = Math.atan2(sube, largoRun) * (hFin > hIni ? -1 : 1);
      if (ejeY) r.rotation.x = ang; else { r.rotation.order = "YXZ"; r.rotation.y = Math.PI / 2; r.rotation.x = ang; }
      g.add(r);
      for (const t of [ini, fin]) {
        const q = aEscena(...(ejeY ? [lado, t] : [t, lado])), hq = (t === ini) === (hFin > hIni) ? baja : baja + sube;
        const poste = new THREE.Mesh(new THREE.BoxGeometry(0.15, barra, 0.15), matP); poste.position.set(q.x, hq + barra / 2, q.z); g.add(poste);
      }
    }
    E.edificios.add(g);
  });
}

// ---------- Techos: dos aguas en salas y taller, planos en oficinas ----------
function techo(a, base, alto) {
  const c = caja(a), w = (c.x1 - c.x0) * ESC, h = (c.y1 - c.y0) * ESC, ctr = aEscena((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
  const op = a.estado === "falta" ? 0.1 : a.estado === "en_proceso" ? 0.3 : 0.45;
  const mat = new THREE.MeshStandardMaterial({ color: a.estado === "falta" ? 0x6f93b8 : 0xaab3bb, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, metalness: 0.3, roughness: 0.6 });
  const g = new THREE.Group(), y = base + alto;
  if (a.tipo === "sala" || a.tipo === "taller") {
    const sube = 1.4 * M, largoX = w >= h, ancho = (largoX ? h : w) / 2, inc = Math.atan2(sube, ancho), lado = Math.hypot(ancho, sube);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(largoX ? w : lado, largoX ? lado : h), mat);
      m.rotation.x = -Math.PI / 2;
      if (largoX) { m.rotation.x += s * -inc; m.position.set(ctr.x, y + sube / 2, ctr.z + s * ancho / 2); }
      else { m.rotation.y = s * inc; m.position.set(ctr.x + s * ancho / 2, y + sube / 2, ctr.z); }
      g.add(m);
    }
  } else { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, h), mat); m.position.set(ctr.x, y + 0.15, ctr.z); g.add(m); }
  const borde = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.3, h)), new THREE.LineBasicMaterial({ color: 0x3b4046, transparent: true, opacity: a.estado === "falta" ? 0.25 : 0.6 }));
  borde.position.set(ctr.x, y + 0.15, ctr.z); g.add(borde);
  return g;
}

// ===================== Zona del boulevard: lo existente, según fotos (10-nov), G-01 (techos) y G-02 (niveles) =====================
// Techo grande: dos aguas al 9% (cumbrera N-S en x 527) sobre las columnas x 333 y 713; cerchas de celosía BLANCAS de lado a lado,
// largueros ROJOS a lo largo, franjas de lámina traslúcida, orilla roja y, encima de las orillas sur y oeste, el marco blanco
// de la fascia vieja (sin forro; al oeste con malla). Columnas amarillas: base roja; las del muro del oeste, base azul.
// Alero (x 205–333): techo más bajo sobre la franja de abajo, cae 4% hacia el techo grande; celosías AMARILLAS, largueros rojos.
const TECHO_EXISTENTE = [{ x0: 333, y0: 718, x1: 725, y1: 1256 }];
const ALEROS = [{ x0: 205, y0: 718, x1: 333, y1: 1256 }];
const ALTO_TECHO_EXISTENTE = 7;   // metros sobre la plataforma (N 869.9); la fascia nueva va a 6.45–6.70 (AR-08)
const matE = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.25, ...extra });
function barraE(g, a, b, s, mat, s2 = s) { const v = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.BoxGeometry(s, s2, v.length()), mat); m.position.copy(a).addScaledVector(v, 0.5); m.lookAt(b); m.castShadow = true; g.add(m); return m; }
function panelE(g, pts, mat) { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m); return m; }
const PA = (x, y, yAbs) => { const v = aEscena(x, y); v.y = yAbs; return v; };   // punto con altura absoluta (escena)
function marcoFascia(g, a, b, alto, malla) {   // marco blanco de la fascia vieja, de a a b (puntos de la escena, abajo)
  const blanco = matE(0xf2f2ee), L = a.distanceTo(b), n = Math.max(2, Math.round(L / (1.5 * M))), up = new THREE.Vector3(0, alto, 0);
  barraE(g, a, b, 0.12, blanco); barraE(g, a.clone().add(up), b.clone().add(up), 0.12, blanco);
  for (let k = 0; k <= n; k++) { const p = a.clone().lerp(b, k / n); barraE(g, p, p.clone().add(up), 0.09, blanco); }
  if (malla) panelE(g, [a, b, b.clone().add(up), a.clone().add(up)], new THREE.MeshStandardMaterial({ color: 0x9aa0a4, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
}
function techoExistente() {
  // el techo (lámina, cerchas, largueros) se esconde al editar; las columnas NO: sostienen la galera y deben verse siempre
  const g = new THREE.Group(); g.userData.techo = true; const est = new THREE.Group(); est.userData.estructura = true;
  const y = (MEDIO * EXAGERA + ALTO_TECHO_EXISTENTE) * M, m2 = (u) => u * 0.056 * M;
  const lamina = new THREE.MeshStandardMaterial({ color: 0xc3c8cc, metalness: 0.5, roughness: 0.45, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
  const luz = new THREE.MeshStandardMaterial({ color: 0xf3d36b, emissive: 0x4a3a08, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
  const blanco = matE(0xeeeeea), rojo = matE(0xb8352b), amarillo = matE(0xe8b81f), azul = matE(0x2d5fb0);
  for (const c of TECHO_EXISTENTE) {
    const XC = 527, hC = y + 0.09 * m2(XC - c.x0), yE = hC - 0.09 * m2(c.x1 - XC);
    const h = (x) => (x <= XC ? y + ((hC - y) * (x - c.x0)) / (XC - c.x0) : hC + ((yE - hC) * (x - XC)) / (c.x1 - XC));
    panelE(g, [PA(c.x0, c.y0, y), PA(XC, c.y0, hC), PA(XC, c.y1, hC), PA(c.x0, c.y1, y)], lamina);
    panelE(g, [PA(XC, c.y0, hC), PA(c.x1, c.y0, yE), PA(c.x1, c.y1, yE), PA(XC, c.y1, hC)], lamina);
    const nB = Math.max(1, Math.round((c.y1 - c.y0) / 107));   // tramos de ~6 m
    for (let k = 0; k <= nB; k++) {   // cerchas blancas de lado a lado
      const yy = c.y0 + ((c.y1 - c.y0) * k) / nB;
      celosia(g, PA(c.x0, yy, y - 0.15), PA(XC, yy, hC - 0.15), 0.8 * M, blanco, 0.1);
      celosia(g, PA(XC, yy, hC - 0.15), PA(c.x1, yy, yE - 0.15), 0.8 * M, blanco, 0.1);
      if (k < nB) for (const [t0, t1] of [[0.25, 0.4], [0.6, 0.75]]) for (const [xa, xb] of [[c.x0, XC], [XC, c.x1]]) {   // tragaluces
        const x0 = xa + (xb - xa) * t0, x1 = xa + (xb - xa) * t1, y0 = yy + 15, y1 = yy + 107 * 0.75;
        panelE(g, [PA(x0, y0, h(x0) + 0.03), PA(x1, y0, h(x1) + 0.03), PA(x1, y1, h(x1) + 0.03), PA(x0, y1, h(x0) + 0.03)], luz);
      }
    }
    for (let x = c.x0; x <= c.x1 + 0.1; x += 27) barraE(g, PA(x, c.y0, h(x) - 0.12), PA(x, c.y1, h(x) - 0.12), 0.14, rojo, 0.25);   // largueros rojos (~1.5 m)
    for (const x of [c.x0, XC, c.x1]) celosia(g, PA(x, c.y0, h(x) - 0.1), PA(x, c.y1, h(x) - 0.1), 0.8 * M, blanco, 0.1);   // vigas a lo largo
    // orilla roja y marco de la fascia vieja (sur y oeste)
    for (const yy of [c.y0, c.y1]) { barraE(g, PA(c.x0, yy, y), PA(XC, yy, hC), 0.12, rojo, 0.5 * M); barraE(g, PA(XC, yy, hC), PA(c.x1, yy, yE), 0.12, rojo, 0.5 * M); }
    for (const x of [c.x0, c.x1]) barraE(g, PA(x, c.y0, h(x)), PA(x, c.y1, h(x)), 0.5 * M, rojo, 0.12);
    marcoFascia(g, PA(c.x0, c.y1, y + 0.1), PA(XC, c.y1, hC + 0.1), 2.2 * M); marcoFascia(g, PA(XC, c.y1, hC + 0.1), PA(c.x1, c.y1, yE + 0.1), 2.2 * M);
    marcoFascia(g, PA(c.x0, c.y0, y + 0.1), PA(c.x0, c.y1, y + 0.1), 2.2 * M, true);
  }
  // alero, más bajo
  for (const c of ALEROS) {
    const hE = y - 1.4 * M, hO = hE + 0.04 * m2(c.x1 - c.x0);
    panelE(g, [PA(c.x0, c.y0, hO), PA(c.x1, c.y0, hE), PA(c.x1, c.y1, hE), PA(c.x0, c.y1, hO)], lamina);
    const nB = Math.max(1, Math.round((c.y1 - c.y0) / 107));
    for (let k = 0; k <= nB; k++) { const yy = c.y0 + ((c.y1 - c.y0) * k) / nB; celosia(g, PA(c.x0, yy, hO - 0.1), PA(c.x1, yy, hE - 0.1), 0.7 * M, amarillo, 0.1); }
    for (let x = c.x0; x <= c.x1 + 0.1; x += 26) { const hx = hO + ((hE - hO) * (x - c.x0)) / (c.x1 - c.x0); barraE(g, PA(x, c.y0, hx - 0.1), PA(x, c.y1, hx - 0.1), 0.14, rojo, 0.25); }
    celosia(g, PA(c.x0, c.y0, hO - 0.1), PA(c.x0, c.y1, hO - 0.1), 0.7 * M, amarillo, 0.1);
    barraE(g, PA(c.x0, c.y0, hO), PA(c.x0, c.y1, hO), 0.4 * M, rojo, 0.12);
    for (const cy of [739, 988, 1237]) {   // columnas del alero sobre la franja de abajo
      const base = E.altura(c.x0 + 4, cy) * M, v = aEscena(c.x0 + 4, cy), alto = hO - 0.2 - base;
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, alto, 0.55), amarillo); col.position.set(v.x, base + alto / 2, v.z); col.castShadow = true; est.add(col);
      const pie = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6 * M, 0.6), azul); pie.position.set(v.x, base + 0.8 * M, v.z); est.add(pie);
    }
  }
  // columnas del techo grande
  for (const cx of [333, 713]) for (const cy of [739, 988, 1237]) {
    const base = E.altura(cx + (cx === 333 ? 4 : 0), cy) * M, alto = y - base, v = aEscena(cx, cy);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.8, alto, 0.8), amarillo); col.position.set(v.x, base + alto / 2, v.z); col.castShadow = true; est.add(col);
    const pie = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.6 * M, 0.85), cx === 333 && cy !== 1237 ? azul : rojo); pie.position.set(v.x, base + 0.8 * M, v.z); est.add(pie);
  }
  const todo = new THREE.Group(); todo.add(g, est); return todo;
}

// Portón azul del acceso al taller (G-02: hueco entre Mo4 y Mo3 = x 979 → 1083 en la línea del lindero sur, y 1448.8; fotos 23-nov):
// dos pilastras de block pintadas de azul, dos hojas de ~2.9 m que abren hacia adentro y cierran al centro con pasador.
// Cada hoja: marco de tubo cuadrado, lámina azul de costilla vertical abajo (~1.75 m) y barrotes con punta de lanza arriba (~2.65 m),
// dividida en dos paños por un parante. Junto a la pilastra del oeste queda la caseta de vigilancia.
function portonTaller() {
  const g = new THREE.Group(), Y = 1448.8, X0 = 979.1, X1 = 1082.7, base = E.altura((X0 + X1) / 2, Y - 2) * M;
  const azul = matE(0x1f57c3, { metalness: 0.35, roughness: 0.45 }), azulP = matE(0x2a63c8, { metalness: 0, roughness: 0.85 });
  const lam = (() => { const cv = document.createElement("canvas"); cv.width = 16; cv.height = 4; const x = cv.getContext("2d");
    x.fillStyle = "#1f57c3"; x.fillRect(0, 0, 16, 4); x.fillStyle = "#174399"; x.fillRect(0, 0, 3, 4); x.fillStyle = "#3a74d8"; x.fillRect(8, 0, 2, 4);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const bx = (x0, x1, h0, h1, dz, gz = 0, mat = azul) => { const a = aEscena(x0, Y), c = aEscena(x1, Y), w = Math.max(0.02, Math.abs(c.x - a.x));
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, (h1 - h0) * M, dz * M), mat); m.position.set((a.x + c.x) / 2, base + ((h0 + h1) / 2) * M, a.z + gz * M);
    m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const u = 1 / 0.056;   // unidades del plano por metro
  // pilastras (0.4 m), un poco más altas que el portón
  bx(X0 - 0.4 * u, X0, 0, 2.75, 0.4, 0, azulP); bx(X1, X1 + 0.4 * u, 0, 2.75, 0.4, 0, azulP);
  const hoja = (x0, x1) => {
    const L = (x1 - x0) / u;
    bx(x0, x1, 0.05, 0.11, 0.06); bx(x0, x1, 1.72, 1.78, 0.06); bx(x0, x1, 2.32, 2.38, 0.05);   // travesaños
    for (const xx of [x0, (x0 + x1) / 2, x1]) bx(xx - 0.03 * u, xx + 0.03 * u, 0.05, 2.45, 0.06);   // parantes
    const t = lam.clone(); t.needsUpdate = true; t.repeat.set(L / 0.12, 1);
    bx(x0 + 0.03 * u, x1 - 0.03 * u, 0.11, 1.72, 0.02, 0.01, new THREE.MeshStandardMaterial({ map: t, metalness: 0.3, roughness: 0.5 }));   // lámina
    const n = Math.round(L / 0.13);
    for (let k = 1; k < n; k++) { const xx = x0 + ((x1 - x0) * k) / n; bx(xx - 0.009 * u, xx + 0.009 * u, 1.78, 2.6, 0.018);   // barrotes
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.025 * M, 0.1 * M, 4), azul), a = aEscena(xx, Y); p.position.set(a.x, base + 2.65 * M, a.z); g.add(p); }   // punta de lanza
  };
  const xm = (X0 + X1) / 2; hoja(X0 + 0.02 * u, xm - 0.01 * u); hoja(xm + 0.01 * u, X1 - 0.02 * u);
  bx(xm - 0.15 * u, xm + 0.15 * u, 0.95, 1.05, 0.08, -0.04, matE(0x8b8f94, { metalness: 0.8 }));   // pasador / chapa al centro
  return g;
}

// Lo de abajo del techo grande (fotos): muros de contención con mural, baranda, caseta amarilla, gradas, rótulo y valla de lámina.
function zonaBoulevard() {
  const g = new THREE.Group(), suelo = (x, y) => E.altura(x, y) * M, plat = MEDIO * EXAGERA * M;
  const concreto = matE(0xe6e5df, { roughness: 0.9, metalness: 0 }), mural = matE(0x3f7fcf, { roughness: 0.85, metalness: 0 }), mural2 = matE(0x9a7fc4, { roughness: 0.85, metalness: 0 });
  const caja = (x0, y0, x1, y1, b, t, mat) => { const a = aEscena(x0, y0), c = aEscena(x1, y1), m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.12, Math.abs(c.x - a.x)), Math.max(0.02, t - b), Math.max(0.12, Math.abs(c.z - a.z))), mat);
    m.position.set((a.x + c.x) / 2, (b + t) / 2, (a.z + c.z) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // muro del oeste (x 330), de la franja de abajo a la plataforma; el tramo sur pintado (mural)
  for (let y0 = 718; y0 < 1316; y0 += 18) { const y1 = Math.min(1316, y0 + 18), b = suelo(322, (y0 + y1) / 2); caja(328, y0, 332, y1, b, plat + 0.3 * M, concreto); }
  // muro del sur (y 1316), de x 330 a 450: se va haciendo bajo porque la rampa sube hacia la oficina; con mural
  // muro del sur (y 1316) detrás de las gradas: un solo muro liso de concreto que llega al nivel de la plataforma
  { const a = aEscena(330, 1312), c = aEscena(530, 1319.5), b0 = -0.75 * M, L = Math.abs(c.x - a.x), z = (a.z + c.z) / 2, d = Math.abs(c.z - a.z);
    const geo = new THREE.BufferGeometry(), x0 = a.x, x1 = c.x, y0 = b0, yt = plat;
    const v = [x0, y0, z - d / 2, x1, y0, z - d / 2, x1, yt, z - d / 2, x0, yt, z - d / 2, x0, y0, z + d / 2, x1, y0, z + d / 2, x1, yt, z + d / 2, x0, yt, z + d / 2];
    geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.setIndex([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3]); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, concreto); m.material.side = THREE.DoubleSide; m.castShadow = m.receiveShadow = true; g.add(m); void L; }
  // baranda sobre los muros, cerca de la caseta (gris con barrotes amarillos)
  const gris = matE(0xa9b0b5, { metalness: 0.5 }), amar = matE(0xe2b72c);
  const baranda = (pa, pb) => { const alt = (p) => (p[1] === 1316 ? plat : plat + 0.3 * M), a = PA(pa[0], pa[1], alt(pa)), b = PA(pb[0], pb[1], alt(pb)), up = new THREE.Vector3(0, 1.1 * M, 0), L = a.distanceTo(b), n = Math.round(L / (0.12 * M));
    barraE(g, a.clone().add(up), b.clone().add(up), 0.09, gris); barraE(g, a.clone().addScaledVector(up, 0.1), b.clone().addScaledVector(up, 0.1), 0.07, gris);
    for (let k = 0; k <= n; k++) { const p = a.clone().lerp(b, k / n); barraE(g, p, p.clone().add(up), k % 12 ? 0.04 : 0.09, k % 12 ? amar : gris); } };
  baranda([330, 1150], [330, 1316]); baranda([330, 1316], [530, 1316]);
  // caseta de vigilancia (fotos y video 23-nov): bajo el techo grande, al este de la columna amarilla de base roja (x 333, y 1237),
  // con la baranda detrás. Forma y medidas del levantamiento G-02 (planta arquitectónica existente, 1:300), pasado al plano con
  // la columna y el muro del oeste: ~1.75 m (este-oeste) × 1.45 m, la cara SUR (a la rampa) es CURVA. 2.5 m de alto.
  //  · Forro de lámina acanalada PERFORADA: gris abajo, amarilla arriba (corte a ~1.2 m); zócalo negro; techito de lámina acanalada.
  //  · Cara ESTE (hacia la plataforma): dos ventanas corredizas con marco de aluminio blanco y un paño amarillo junto a la puerta.
  //  · Cara SUR curva (la que da a la rampa): sigue la franja de ventanas desde la esquina sureste, en tramos.
  //  · Cara NORTE: puerta de dos hojas (la angosta junto a la esquina noreste, abre hacia afuera) y un paño fijo al oeste.
  //  · Cara OESTE: una ventana chica junto a la esquina noroeste.
  const pc = plat;
  // esquinas (G-02 → plano) y la curva del sur, de la esquina sureste a la suroeste
  const NW = [341.3, 1208.2], NE = [372.5, 1206.7], SE = [374.4, 1233.1], SW = [341.3, 1233.0];
  const CURVA = [SE, [369.6, 1234.8], [364.4, 1236.1], [358.9, 1236.7], [352.8, 1237.2], [346.6, 1235.9], SW];
  const perforada = (c1, largoM, altoM) => {   // acanalado vertical (≈7.6 cm) con agujeros redondos, como la foto de cerca
    const cv = document.createElement("canvas"); cv.width = 32; cv.height = 32; const x = cv.getContext("2d");
    const gr = x.createLinearGradient(0, 0, 32, 0); gr.addColorStop(0, c1); gr.addColorStop(0.5, "#ffffff22"); gr.addColorStop(1, c1);
    x.fillStyle = c1; x.fillRect(0, 0, 32, 32); x.globalAlpha = 0.16; x.fillStyle = "#000"; x.fillRect(0, 0, 4, 32); x.fillRect(28, 0, 4, 32);
    x.globalAlpha = 0.25; x.fillStyle = "#fff"; x.fillRect(13, 0, 5, 32); x.globalAlpha = 1; x.fillStyle = "#1d1f1c";
    for (const [cx, cy] of [[8, 8], [24, 8], [16, 24], [0, 24], [32, 24]]) { x.beginPath(); x.arc(cx, cy, 2.2, 0, Math.PI * 2); x.fill(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, largoM / 0.076), Math.max(1, altoM / 0.076)); t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.1 }); };
  const negro = matE(0x2a2d30, { metalness: 0.2 }), marcoB = matE(0xf2f2ee, { metalness: 0.3 }), oscuroP = matE(0x1d2022, { metalness: 0.3 });
  const vidrio = new THREE.MeshStandardMaterial({ color: 0x33403f, metalness: 0.5, roughness: 0.08, transparent: true, opacity: 0.82 });
  // un paño recto entre dos puntos del plano (cualquier dirección), de la altura b a la t (metros sobre el piso de la caseta)
  const pano = (p0, p1, b, t, mat, grueso = 0.05, saca = 0) => {
    const a = aEscena(...p0), c = aEscena(...p1), L = Math.hypot(c.x - a.x, c.z - a.z); if (L < 0.01) return null;
    const m = new THREE.Mesh(new THREE.BoxGeometry(L, (t - b) * M, grueso * M), mat), ang = Math.atan2(c.z - a.z, c.x - a.x);
    const nx = -(c.z - a.z) / L, nz = (c.x - a.x) / L;   // normal (hacia afuera según el sentido del recorrido)
    m.position.set((a.x + c.x) / 2 + nx * saca * M, pc + ((b + t) / 2) * M, (a.z + c.z) / 2 + nz * saca * M); m.rotation.y = -ang;
    m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const enT = (p0, p1, t) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
  const largoM = (p0, p1) => Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * 0.056;
  const CORTE = 1.05, ALTO = 2.4, ZOC = 0.19, VB = 1.05, VT = 1.8;   // foto: el gris llega justo al marco de abajo; ventanas de ~0.75 m   // corte gris/amarillo, alto, zócalo, franja de ventanas
  // forro de una cara (recorrido en sentido horario visto desde arriba: la normal queda hacia afuera)
  const forro = (p0, p1, conVentanas = false, nV = 0) => { const L = largoM(p0, p1);
    pano(p0, p1, ZOC, conVentanas ? VB : CORTE, perforada("#7d8388", L, 1));
    if (conVentanas) {   // ventana corrediza de aluminio blanco: marco delgado, vidrio oscuro (adentro está oscuro), hojas verticales
      pano(p0, p1, VT, ALTO, perforada("#f6d512", L, ALTO - VT));
      pano(p0, p1, VB, VB + 0.045, marcoB, 0.08, -0.01); pano(p0, p1, VT - 0.045, VT, marcoB, 0.08, -0.01);
      const n = nV || Math.max(2, Math.round(L / 0.42)), d = 0.018 / Math.max(0.1, L);
      for (let k = 0; k < n; k++) {   // cada hoja en su riel (una adentro, otra afuera): así corren y se abren
        const a = enT(p0, p1, k / n), b = enT(p0, p1, (k + 1) / n), sa = k % 2 ? 0.02 : -0.02;
        pano(a, b, VB + 0.045, VT - 0.045, vidrio, 0.012, sa);
        for (const t of [k / n, (k + 1) / n]) pano(enT(p0, p1, Math.max(0, t - d)), enT(p0, p1, Math.min(1, t + d)), VB + 0.045, VT - 0.045, marcoB, 0.035, sa); } }
    else pano(p0, p1, CORTE, ALTO, perforada("#f6d512", L, ALTO - CORTE)); };
  const planta = (pts, crece, b, alto, mat) => {   // losa con la forma de la caseta (extruida), agrandada "crece" desde el centro
    const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length;
    const sh = new THREE.Shape(pts.map(([x, y]) => { const v = aEscena(cx + (x - cx) * crece, cy + (y - cy) * crece); return new THREE.Vector2(v.x, -v.z); }));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: alto * M, bevelEnabled: false }), mat); m.rotation.x = -Math.PI / 2; m.position.y = pc + b * M;
    m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const contorno = [NW, NE, ...CURVA];
  planta(contorno, 1, 0, ZOC, negro);   // zócalo negro
  // ESTE: paño amarillo junto a la puerta y dos ventanas corredizas hasta la esquina
  { const b = enT(NE, SE, 0.2); forro(NE, b); forro(b, SE, true, 3); }   // tres hojas (una fija y dos corredizas)
  // SUR curva (a la rampa): ventanas en los tramos desde la esquina sureste; hacia la columna, cerrado
  for (let k = 0; k < CURVA.length - 1; k++) forro(CURVA[k], CURVA[k + 1], k < 2, 1);   // dos hojas angostas en la curva (foto)
  // OESTE: ventana chica cerca de la esquina noroeste
  { const a = enT(SW, NW, 0.62), b = enT(SW, NW, 0.92);
    forro(SW, a); forro(b, NW); forro(a, b, true, 2); }
  // NORTE: paño fijo (oeste), hoja ancha y hoja angosta (junto a la esquina noreste); juntas oscuras, chapa y bisagras
  { const f = enT(NW, NE, 0.38), m2 = enT(NW, NE, 0.73);
    forro(NW, f); forro(f, m2); forro(m2, NE);
    for (const t of [0.38, 0.73, 0.997]) pano(enT(NW, NE, t - 0.004), enT(NW, NE, Math.min(1, t + 0.004)), ZOC, 2.24, oscuroP, 0.04, -0.03);   // juntas de las hojas
    pano(enT(NW, NE, 0.38), NE, 2.21, 2.24, oscuroP, 0.04, -0.03);   // dintel de las hojas
    pano(enT(NW, NE, 0.70), enT(NW, NE, 0.715), 1.0, 1.15, matE(0xb9bcbf, { metalness: 0.8 }), 0.1, 0.04); }   // chapa
  // esquineros; en la esquina sureste la ventana sigue de corrido (curva + este): ahí el esquinero se corta y queda el parante blanco
  for (const q of [NW, NE, SE, SW]) for (const [h0, h1] of q === SE ? [[ZOC, VB], [VT, ALTO]] : [[ZOC, ALTO]]) {
    const v = aEscena(...q), pt = new THREE.Mesh(new THREE.BoxGeometry(0.07 * M, (h1 - h0) * M, 0.07 * M), matE(0xd9b80f));
    pt.position.set(v.x, pc + ((h0 + h1) / 2) * M, v.z); g.add(pt); }
  // techito: lámina acanalada amarillenta con alero, siguiendo la forma (también la curva)
  { const a = aEscena(NW[0], NW[1]), c = aEscena(SE[0], SE[1]), w = Math.abs(c.x - a.x);
    const cv = document.createElement("canvas"); cv.width = 16; cv.height = 4; const x = cv.getContext("2d"); x.fillStyle = "#d9c45a"; x.fillRect(0, 0, 16, 4); x.fillStyle = "#a8973f"; x.fillRect(0, 0, 4, 4); x.fillStyle = "#efe08a"; x.fillRect(8, 0, 3, 4);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / M / 0.076, 1);
    t.repeat.set(1 / 0.076 / M, 1); t.offset.set(0, 0);   // UV de la losa extruida = coordenadas de la escena
    planta(contorno, 1.14, ALTO, 0.05, new THREE.MeshStandardMaterial({ map: t, metalness: 0.5, roughness: 0.4 })); void w; }
  // las gradas de la entrada son un elemento de la app ("Gradas de la entrada"): se mueven y editan en 2D y 3D
  // piso: la rampa es de concreto ranurado (rayas a lo ancho) y abajo, hacia la calle, adoquín
  const piel = (x0, y0, x1, y1, mat, nx = 24, ny = 16) => {
    const geo = new THREE.PlaneGeometry(1, 1, nx, ny), pos = geo.attributes.position, a = aEscena(x0, y0), c = aEscena(x1, y1);
    for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) + 0.5, v = 0.5 - pos.getY(i), px = x0 + (x1 - x0) * u, py = y0 + (y1 - y0) * v;
      pos.setXYZ(i, a.x + (c.x - a.x) * u, suelo(px, py) + 0.03, a.z + (c.z - a.z) * v); }
    geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.material.side = THREE.DoubleSide; g.add(m); };
  const textura = (dibujar, rx, ry) => { const cv = document.createElement("canvas"); cv.width = cv.height = 64; dibujar(cv.getContext("2d"));
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }); };
  const ranurado = textura((x) => { x.fillStyle = "#d8d5ce"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#8f8b82"; for (let k = 0; k < 64; k += 16) x.fillRect(k, 0, 5, 64); }, 60, 1);
  const adoquin = textura((x) => { x.fillStyle = "#9a978f"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#b9b5ab";
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) x.fillRect(i * 16 + (j % 2) * 8 + 1, j * 16 + 1, 14, 14); }, 30, 25);
  piel(352, 1340, 530, 1446, ranurado); piel(530, 1318, 556, 1446, concreto, 4, 12);
  piel(220, 1318, 352, 1446, adoquin, 6, 6);
  // rótulo: columna alta amarilla con base azul y marco blanco arriba (fotos 5 y 7), junto a la calle
  for (const [x, yy] of [[255, 1432]]) {
    const b = suelo(x, yy), v = aEscena(x, yy), h = 9 * M;
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, h, 0.6), matE(0xe8b81f)); col.position.set(v.x, b + h / 2, v.z); g.add(col);
    const pie = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2 * M, 0.65), matE(0x2d5fb0)); pie.position.set(v.x, b + M, v.z); g.add(pie);
    marcoFascia(g, PA(x - 60, yy, b + h - 3 * M), PA(x + 60, yy, b + h - 3 * M), 3 * M);
  }
  // valla de lámina de la obra, por el boulevard y la calle de abajo
  const valla = matE(0xb8bec3, { metalness: 0.55, roughness: 0.4 });
  for (let y0 = 0; y0 < 1440; y0 += 24) { const b = suelo(84, y0 + 12); caja(80, y0, 82, Math.min(1446, y0 + 24), b, b + 2.4 * M, valla); }
  for (let x0 = 82; x0 < 560; x0 += 24) { const b = suelo(x0 + 12, 1442); caja(x0, 1446, x0 + 24, 1448, b, b + 2.4 * M, valla); }
  return g;
}

// Oficina existente de block (G-02 x 555–727 / y 1245–1447; fotos 13:36). Cuerpo azul marino con dos ventanales grandes al oeste.
// Al sur, el pórtico: piso levantado con zócalo de mosaico y gradas al oeste, vitrina de vidrio metida, losa con cielo blanco
// y fascia amarilla (pintura vieja) en la orilla oeste y sur, cargada por dos columnas azul marino en la esquina del pórtico.
const OFI_NISSAN = { x0: 538, x1: 722, y0: 1243, y1: 1449 };
function oficinaExistente() {
  // G-02 (cotas) + fotos 14:10. Edificio de block x 573–720 / y 1245–1447, dos oficinas (muro en y 1345) y baños al noreste.
  // Cara norte: azul marino con el ventanal grande ("VIDRIO" del plano, con persiana clara) y una ventanita.
  // Cara oeste: frente de vidrio (x 573) con dos puertas de 2.50 (y 1318–1338 y 1425–1445); delante el pasillo (x 555–573)
  // levantado con zócalo de mosaico, sus gradas en la esquina noroeste (G-02), una columna, losa con cielo blanco y la fascia
  // amarilla despintada a todo lo largo del frente. Arriba todo termina a la misma altura.
  const g = new THREE.Group(), base = MEDIO * EXAGERA * M, PL = 0.55 * M, TOP = base + PL + 3.4 * M, FAS = 0.95 * M;
  const X0 = 555, XV = 573, X1 = 720, Y0 = 1245, Y1 = 1447;
  const caja = (x0, y0, x1, y1, b, t, mat) => { const a = aEscena(x0, y0), c = aEscena(x1, y1), m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.05, Math.abs(c.x - a.x)), Math.max(0.02, t - b), Math.max(0.05, Math.abs(c.z - a.z))), mat);
    m.position.set((a.x + c.x) / 2, (b + t) / 2, (a.z + c.z) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const marino = matE(0x575e73, { metalness: 0 }), columna = matE(0x8d93a6, { metalness: 0 }), blanco = matE(0xf4f3ef, { metalness: 0 }), amarillo = matE(0xd9b746, { metalness: 0 });
  const mosaico = cuadros("#ddd2bf", "#cbbca2", [2, 30]), piso = matE(0xe7e2d8, { metalness: 0 }), persiana = matE(0xdfe6d2, { metalness: 0 });
  const vidrio = new THREE.MeshStandardMaterial({ color: 0xa9c2cc, metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false });
  const oscuro = new THREE.MeshStandardMaterial({ color: 0x1d2328, metalness: 0.6, roughness: 0.1 }), F = base + PL;
  // piso del edificio y pasillo (zócalo de mosaico)
  const YG = 1260;   // G-02: las gradas ocupan la punta norte del pasillo (y 1245–1265) y bajan hacia el norte
  caja(X0, YG, XV, Y1, base, F, mosaico); caja(X0, YG, XV, Y1, F - 0.01, F, piso); caja(XV, Y0, X1, Y1, base, F, marino); caja(XV + 0.4, Y0 + 1.2, X1 - 1.2, Y1 - 1.2, F - 0.01, F + 0.01, piso);   // piso de las oficinas
  // muros: norte, este, sur (azul marino) y el divisorio entre las dos oficinas
  caja(XV, Y0, X1, Y0 + 1.2, F, TOP, marino); caja(X1 - 1.2, Y0, X1, Y1, F, TOP, marino); caja(XV, Y1 - 1.2, X1, Y1, F, TOP, marino);
  // G-06 (planta de demoliciones): lo que se va a quitar queda TRANSPARENTE hasta que se quite
  const quitar = (m) => { const q = m.clone(); q.transparent = true; q.opacity = 0.28; q.depthWrite = false; return q; };
  const bloqueQ = quitar(blanco), puertaQ = quitar(matE(0x8a6a4a, { metalness: 0 })), vidrioQ = quitar(oscuro), CI = TOP - FAS;
  // pared entre las dos oficinas (y 1346–1349): tramo oeste y su puerta se demuelen; el tramo junto al baño se queda
  caja(XV, 1346, 653, 1349, F, CI, bloqueQ);
  caja(653, 1347, 673, 1348, F, F + 2.2 * M, puertaQ); caja(653, 1346, 673, 1349, F + 2.2 * M, CI, blanco);
  caja(673, 1346, 700, 1349, F, CI, blanco);
  caja(700, 1347, X1 - 1.2, 1348, F, F + 2.1 * M, puertaQ); caja(700, 1346, X1 - 1.2, 1349, F + 2.1 * M, CI, blanco);   // puerta del baño de abajo
  caja(691, 1349, 697, 1373, F, CI, bloqueQ);                                                     // tabla roca (G-06)
  // baño de arriba (esquina noreste): pared oeste con su puerta y pared sur; se desmonta completo por dentro (se quedan los muros)
  caja(691, Y0 + 1.2, 694, 1283, F, CI, blanco); caja(692, 1283, 693, 1302, F, F + 2.1 * M, puertaQ); caja(691, 1283, 694, 1302, F + 2.1 * M, CI, blanco);
  caja(684, 1303, X1 - 1.2, 1306, F, CI, blanco);
  caja(700, Y0 - 0.6, 714, Y0, F + 1.82 * M, F + 2.42 * M, vidrioQ);                              // ventanita del baño (se desmonta)
  // baño de abajo: su pared oeste; el tramo de tabla roca (y 1328–1346) se demuele
  caja(681, 1306, 684, 1328, F, CI, blanco); caja(681, 1328, 684, 1346, F, CI, bloqueQ);
  // construcción existente al este de la oficina (G-02); el G-06 la demuele
  { const b2 = E.altura(758, 1353) * M, lam = quitar(matE(0xb8bec3, { metalness: 0.5, roughness: 0.4 }));
    caja(723, 1325, 794, 1382, b2, b2 + 2.6 * M, lam); }
  caja(XV, Y0, X1, Y1, TOP - FAS, TOP, marino).userData.techo = true;   // la losa se esconde al editar para ver por dentro                                                  // tapa (losa)
  // vidrio reflejante con marco de aluminio oscuro (fotos 20-nov marcadas)
  const cristal = new THREE.MeshStandardMaterial({ color: 0x3a4a55, metalness: 0.6, roughness: 0.08, transparent: true, opacity: 0.55, depthWrite: false });
  const marco = matE(0x2a2e33, { metalness: 0.5 });
  const ventN = (x0, x1, h0, h1) => { caja(x0, Y0 - 0.5, x1, Y0, h0, h1, cristal);   // ventana en la cara norte, con su marco
    caja(x0 - 0.6, Y0 - 0.7, x1 + 0.6, Y0, h0 - 0.06 * M, h0, marco); caja(x0 - 0.6, Y0 - 0.7, x1 + 0.6, Y0, h1, h1 + 0.06 * M, marco);
    caja(x0 - 0.6, Y0 - 0.7, x0, Y0, h0, h1, marco); caja(x1, Y0 - 0.7, x1 + 0.6, Y0, h0, h1, marco); };
  // cara norte: VENTANAL grande desde la esquina del pasillo hasta más de la mitad; la persiana clara en la mitad del lado del pasillo
  ventN(577, 656, F + 0.45 * M, F + 2.8 * M); caja(616.2, Y0 - 0.75, 617.8, Y0, F + 0.45 * M, F + 2.8 * M, marco);
  caja(578, Y0 - 0.15, 616, Y0 + 0.2, F + 0.5 * M, F + 2.75 * M, persiana);
  caja(XV, Y0 - 0.5, X1 + 0.3, Y0, TOP - 0.45 * M, TOP - 0.41 * M, marco);                      // raya de la viga arriba de la cara norte
  ventN(707, 715, F + 2.0 * M, F + 2.5 * M);                                                      // ventanita junto a la esquina este
  // frente oeste, de norte a sur (foto 20-nov marcada = G-02): ventanal, puerta abierta, pared, ventanal y puerta de vidrio
  const CI2 = TOP - FAS, vano = matE(0x15181b, { metalness: 0 }), gris = matE(0xc9cdd3, { metalness: 0 });
  const DIN = F + 2.1 * M;   // arriba de ventanas y puertas va una viga blanca maciza hasta el cielo (foto marcada): no es vidrio hasta arriba
  caja(XV - 0.3, Y0 + 1.5, XV + 1.2, 1445, DIN, CI2, blanco);
  const ventO = (a, b, h0 = F + 0.08 * M, h1 = DIN) => { caja(XV, a, XV + 0.4, b, h0, h1, cristal);
    caja(XV - 0.2, a, XV + 0.6, a + 0.7, h0, h1, marco); caja(XV - 0.2, b - 0.7, XV + 0.6, b, h0, h1, marco); caja(XV - 0.2, a, XV + 0.6, b, h0 - 0.06 * M, h0, marco); };
  caja(XV, Y0, XV + 1.2, Y0 + 1.5, F, CI2, marino);              // esquina de block
  // abajo de los ventanales va un murito de mosaico como el del pasillo (foto marcada con puntitos); las puertas sí llegan al piso
  const SOL = F + 0.4 * M;
  caja(XV - 0.3, Y0 + 1.5, XV + 1.2, 1318, F, SOL, mosaico); caja(XV - 0.3, 1352, XV + 1.2, 1425, F, SOL, mosaico);
  ventO(Y0 + 1.5, 1318, SOL);                                    // ventanal (oficina de arriba)
  // PUERTA abierta: marco grueso, hoja abierta hacia adentro y el vano oscuro
  caja(XV + 0.3, 1319, XV + 0.6, 1337, F, DIN, vano);
  caja(XV - 0.3, 1318, XV + 0.7, 1319.2, F, DIN, marco); caja(XV - 0.3, 1336.8, XV + 0.7, 1338, F, DIN, marco);
  caja(XV - 0.3, 1318, XV + 0.7, 1338, DIN - 0.08 * M, DIN, marco);
  { const hoja = new THREE.Mesh(new THREE.BoxGeometry(18 * ESC, 2.05 * M, 0.08), matE(0x3a3f45, { metalness: 0.3 })), q = aEscena(XV + 0.6, 1337);
    hoja.geometry.translate(-9 * ESC, 0, 0); hoja.position.set(q.x, F + 1.04 * M, q.z); hoja.rotation.y = Math.PI / 2 + 1.1; g.add(hoja); }
  caja(XV - 0.6, 1338, XV + 1.2, 1352, F, DIN, gris);            // PARED (el machón gris claro entre las dos oficinas)
  ventO(1352, 1425, SOL);                                        // ventanal (oficina de abajo)
  // PUERTA de vidrio al final, con marco grueso y manija
  caja(XV, 1426, XV + 0.4, 1444, F + 0.02 * M, DIN - 0.08 * M, cristal);
  caja(XV - 0.3, 1425, XV + 0.7, 1426.3, F, DIN, marco); caja(XV - 0.3, 1443.7, XV + 0.7, 1445, F, DIN, marco);
  caja(XV - 0.3, 1425, XV + 0.7, 1445, F, F + 0.12 * M, marco); caja(XV - 0.3, 1425, XV + 0.7, 1445, DIN - 0.08 * M, DIN, marco);
  caja(XV - 0.7, 1440.5, XV - 0.3, 1441.3, F + 0.8 * M, F + 1.5 * M, matE(0xd8dadc, { metalness: 0.8 }));        // manija
  caja(XV, 1445, XV + 1.2, Y1, F, CI2, marino);
  // pasillo: losa con cielo blanco y fascia amarilla (sin columna: lo gris claro es la pared del frente)
  caja(X0, Y0 + 1.5, XV, Y1, TOP - FAS, TOP - FAS + 0.15 * M, blanco);
  caja(X0 - 1.2, Y0 - 3, X0, Y1, TOP - FAS, TOP + 0.08 * M, amarillo);
  for (let y = Y0 + 22; y < Y1; y += 25) caja(X0 - 1.4, y - 0.3, X0 - 1.1, y + 0.3, TOP - FAS, TOP + 0.08 * M, matE(0x8a7430, { metalness: 0 }));   // juntas de los paneles del rótulo
  // al final del pasillo el piso de afuera ya llega casi al ras (la calle sube): no lleva rampita
  // las gradas del pasillo (3 escalones, foto) son un elemento de la app ("Gradas del pasillo de la oficina")
  return g;
}

// ---------- Techos existentes del lado de GWM y Marca 4 (G-01) ----------
// Mismo sistema que el techo grande (largueros rojos, celosías blancas), sobre los pedestales del G-02.
// Los triángulos del G-01/G-02 en x 70–310 / y 480–595 y en x 275–548 / y 1316–1445 son RAMPAS, no techos.
const TECHOS_OESTE = [
  { c: { x0: 181, y0: 6, x1: 715, y1: 184 }, t: "agua", baja: "n", pend: 0.09 },        // exhibición GWM
  { c: { x0: 246, y0: 264, x1: 605, y1: 487 }, t: "dos", cumbre: 376, pend: 0.19 },     // entrega y carros demo GWM (fila central de pedestales en y 366)
  { c: { x0: 182, y0: 579, x1: 711, y1: 712 }, t: "agua", baja: "s", pend: 0.21 },      // exhibición Marca 4
  { c: { x0: 136, y0: 273, x1: 236, y1: 485 }, t: "agua", baja: "o", pend: 0.05, alto: 3.8 },   // marquesina junto al boulevard (foto 5)
];
function techosOeste() {
  const g = new THREE.Group(); g.userData.techo = true; const est = new THREE.Group(); est.userData.estructura = true;   // postes: siempre a la vista
  const lam = new THREE.MeshStandardMaterial({ color: 0xc3c8cc, metalness: 0.45, roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.7, depthWrite: false });
  const blanco = matE(0xeeeeea), rojo = matE(0xb8352b), m2 = (u) => u * 0.056;
  for (const r of TECHOS_OESTE) {
    const c = r.c, ALERO = r.alto || 4.5, base = E.altura((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2) * M, P = (x, y, h) => { const v = aEscena(x, y); v.y = base + h * M; return v; };
    if (r.t === "agua") {
      const ancho = r.baja === "n" || r.baja === "s" ? c.y1 - c.y0 : c.x1 - c.x0, alto = ALERO + r.pend * m2(ancho);
      const h = (x, y) => r.baja === "n" ? ALERO + (alto - ALERO) * (y - c.y0) / (c.y1 - c.y0) : r.baja === "s" ? alto - (alto - ALERO) * (y - c.y0) / (c.y1 - c.y0)
        : r.baja === "o" ? ALERO + (alto - ALERO) * (x - c.x0) / (c.x1 - c.x0) : alto - (alto - ALERO) * (x - c.x0) / (c.x1 - c.x0);
      panelE(g, [P(c.x0, c.y0, h(c.x0, c.y0)), P(c.x1, c.y0, h(c.x1, c.y0)), P(c.x1, c.y1, h(c.x1, c.y1)), P(c.x0, c.y1, h(c.x0, c.y1))], lam);
      const ns = r.baja === "n" || r.baja === "s";
      for (let k = 0; k <= 6; k++) { const t = k / 6; if (ns) { const x = c.x0 + (c.x1 - c.x0) * t; celosia(g, P(x, c.y0, h(x, c.y0) - 0.05), P(x, c.y1, h(x, c.y1) - 0.05), 0.5 * M, blanco, 0.08); }
        else { const y = c.y0 + (c.y1 - c.y0) * t; celosia(g, P(c.x0, y, h(c.x0, y) - 0.05), P(c.x1, y, h(c.x1, y) - 0.05), 0.4 * M, blanco, 0.08); } }
      if (ns) for (let y = c.y0; y <= c.y1; y += 27) barraE(g, P(c.x0, y, h(0, y) - 0.1), P(c.x1, y, h(0, y) - 0.1), 0.12, rojo, 0.22);
      else for (let x = c.x0; x <= c.x1; x += 27) barraE(g, P(x, c.y0, h(x, 0) - 0.1), P(x, c.y1, h(x, 0) - 0.1), 0.12, rojo, 0.22);
      if (r.alto) for (const [x, y] of [[c.x0, c.y0], [c.x0, c.y1], [c.x1, c.y0], [c.x1, c.y1]]) barraE(est, P(x, y, 0), P(x, y, h(x, y)), 0.15, blanco);
    } else {
      const hc = ALERO + r.pend * m2(Math.max(r.cumbre - c.y0, c.y1 - r.cumbre));
      panelE(g, [P(c.x0, c.y0, ALERO), P(c.x1, c.y0, ALERO), P(c.x1, r.cumbre, hc), P(c.x0, r.cumbre, hc)], lam);
      panelE(g, [P(c.x0, r.cumbre, hc), P(c.x1, r.cumbre, hc), P(c.x1, c.y1, ALERO), P(c.x0, c.y1, ALERO)], lam);
      for (let k = 0; k <= 5; k++) { const x = c.x0 + (c.x1 - c.x0) * k / 5; celosia(g, P(x, c.y0, ALERO - 0.05), P(x, r.cumbre, hc - 0.05), 0.5 * M, blanco, 0.08); celosia(g, P(x, r.cumbre, hc - 0.05), P(x, c.y1, ALERO - 0.05), 0.5 * M, blanco, 0.08); }
      for (let y = c.y0; y <= c.y1; y += 27) { const hy = y < r.cumbre ? ALERO + (hc - ALERO) * (y - c.y0) / (r.cumbre - c.y0) : hc - (hc - ALERO) * (y - r.cumbre) / (c.y1 - r.cumbre); barraE(g, P(c.x0, y, hy - 0.1), P(c.x1, y, hy - 0.1), 0.12, rojo, 0.22); }
    }
  }
  const todo = new THREE.Group(); todo.add(g, est); return todo;
}

// Techo a dos aguas: cumbrera a lo largo del lado más largo y las dos caras cayendo hacia afuera con "pendiente" en %.
// "y" es la altura del alero. En construcción: solo la armazón.
function dosAguas(g, e, c, y, w, h, marco) {
  const enX = w >= h, largo = enX ? w : h, medio = (enX ? h : w) / 2, sube = medio * (+e.pendiente / 100);
  const P = (s, t) => new THREE.Vector3(c.x + (enX ? s * largo / 2 : t * medio), y + sube * (1 - Math.abs(t)), c.z + (enX ? t * medio : s * largo / 2));   // s: a lo largo, t: −1 alero, 0 cumbrera, 1 alero
  const n = Math.max(1, Math.round(largo / (3 * M)));
  for (const t of [-1, 0, 1]) barraE(g, P(-1, t), P(1, t), 0.3, marco);
  for (let k = 0; k <= n; k++) { const s = -1 + (2 * k) / n; for (const t of [-1, 1]) barraE(g, P(s, t), P(s, 0), 0.25, marco); }
  if (e.estado === "en_proceso") return;
  const lam = e.estado === "existe" ? new THREE.MeshStandardMaterial({ color: 0xd3d7da, metalness: 0.35, roughness: 0.45 }) : MAT.falta.clone();
  lam.side = THREE.DoubleSide;
  const sobre = (v) => { v.y += 0.2; return v; };
  for (const t of [-1, 1]) panelE(g, [P(-1, t), P(1, t), P(1, 0), P(-1, 0)].map(sobre), lam);
}

// Techo agregado en el plano (p. ej. el de Entrega de vehículos): lámina sobre una armazón, a "alto" metros.
// Falta: transparente. En construcción: solo la armazón. Hecho: armazón y lámina.
function techoElemento(e) {
  const X = (e.x / 100) * ANCHO, Y = (e.y / 100) * ALTO, W = (e.w / 100) * ANCHO, H = (e.h / 100) * ALTO;
  const g = new THREE.Group(); g.userData.techo = true; g.userData.elemento = e.id;
  const c = aEscena(X + W / 2, Y + H / 2), y = E.altura(X + W / 2, Y + H / 2) * M + (+e.alto || 4.5) * M, w = W * ESC, h = H * ESC;
  const marco = e.estado === "falta" ? MAT.falta : e.estado === "en_proceso" ? MAT.en_proceso : new THREE.MeshStandardMaterial({ color: 0x8b949b, metalness: 0.4, roughness: 0.5 });
  if (+e.pendiente > 0) { dosAguas(g, e, c, y, w, h, marco); return g; }
  const viga = (lx, lz, px, pz) => { const v = new THREE.Mesh(new THREE.BoxGeometry(lx, 0.45, lz), marco); v.position.set(c.x + px, y - 0.3, c.z + pz); v.castShadow = e.estado !== "falta"; g.add(v); };
  if (e.estado === "existe") {   // ya está (fotos): lámina gris claro, vigas macomber (celosía) blancas en las orillas y polines por debajo
    const blanco = new THREE.MeshStandardMaterial({ color: 0xeceeef, metalness: 0.3, roughness: 0.5 });
    const P = (dx, dz) => new THREE.Vector3(c.x + dx, y - 0.02, c.z + dz);
    for (const [a1, b1] of [[P(-w / 2, -h / 2), P(w / 2, -h / 2)], [P(w / 2, -h / 2), P(w / 2, h / 2)], [P(w / 2, h / 2), P(-w / 2, h / 2)], [P(-w / 2, h / 2), P(-w / 2, -h / 2)]]) celosia(g, a1, b1, 0.55 * M, blanco, 0.09);
    const largoZ = h >= w, n = Math.max(2, Math.round((largoZ ? h : w) / (1.4 * M)));
    for (let k = 1; k < n; k++) { const t = -0.5 + k / n, v = new THREE.Mesh(new THREE.BoxGeometry(largoZ ? w : 0.12 * M, 0.18 * M, largoZ ? 0.12 * M : h), blanco);
      v.position.set(c.x + (largoZ ? 0 : t * w), y - 0.1 * M, c.z + (largoZ ? t * h : 0)); g.add(v); }
    const lam = new THREE.MeshStandardMaterial({ color: 0xd3d7da, metalness: 0.35, roughness: 0.45, side: THREE.DoubleSide, emissive: 0x3a3d40 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.08, h + 0.3), lam); m.position.set(c.x, y + 0.04, c.z); m.castShadow = m.receiveShadow = true; g.add(m);
    return g;
  }
  viga(w, 0.3, 0, -h / 2); viga(w, 0.3, 0, h / 2); viga(0.3, h, -w / 2, 0); viga(0.3, h, w / 2, 0);
  const n = Math.max(1, Math.round(h / (3 * M))); for (let k = 1; k < n; k++) viga(w, 0.22, 0, -h / 2 + (h * k) / n);   // largueros cada ~3 m
  if (e.estado !== "en_proceso") {
    const lam = e.estado === "falta" ? MAT.falta : new THREE.MeshStandardMaterial({ color: 0xb9c0c6, metalness: 0.5, roughness: 0.45, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, h), lam); m.position.set(c.x, y + 0.1, c.z); g.add(m);
  }
  return g;
}

// ---------- Figuras agregadas (se pueden deformar): bloque, columna, gradas, hoyo, montón de tierra, techo ----------
const COL_FIG = { grada: 0x8a8f96, jardinera: 0x5f9a45, bano: 0x4f9fd0, muro: 0x3b4046, puerta: 0x6c5a3d, columna: 0x8d8a80, bodega: 0xee8420, otro: 0x7d6bb3,
  losa: 0xa5a196, monticulo: 0xb98d4f, techo: 0xb9c0c6, inodoro: 0xf4f4f2, lavamanos: 0xe6e4df, mueble: 0x8a6a45, locker: 0x9aa4ad };
const MAT_TIERRA = new THREE.MeshLambertMaterial({ color: 0x7a5636, side: THREE.DoubleSide });
const MAT_FONDO = new THREE.MeshLambertMaterial({ color: 0x5a3e27 });
const MAT_MASCARA = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1,
  stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp });
const forma2d = (pts) => new THREE.Shape(pts.map(([x, y]) => { const v = aEscena(x, y); return new THREE.Vector2(v.x, -v.z); }));
// Una tapa plana con la forma de la figura a la altura y
function tapa(pts, y, mat) { const g = new THREE.ShapeGeometry(forma2d(pts)); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.y = y; return m; }

function figura3d(e) {
  const pts = esquinas(e), g = new THREE.Group(); g.userData.elemento = e.id;
  const pisos = pts.map(([x, y]) => E.altura(x, y) * M), base = Math.min(...pisos), arriba = Math.max(...pisos);
  const falta = e.estado === "falta", proceso = e.estado === "en_proceso";
  if (e.tipo === "hoyo") {
    const hondo = altoDe(e) * M * (proceso ? 0.5 : 1);
    if (falta) {   // por excavar: solo se marca en el piso
      const m = tapa(pts, arriba + 0.06, new THREE.MeshBasicMaterial({ color: 0x7a5230, transparent: true, opacity: 0.35, depthWrite: false })); g.add(m);
    } else {
      const masc = tapa(pts, arriba + 0.04, MAT_MASCARA); masc.renderOrder = -10; masc.userData.mascara = true; g.add(masc);   // abre el piso
      const fondo = base - hondo, pos = [];
      pts.forEach(([x, y], i) => {   // paredes de tierra, de la orilla al fondo
        const [x2, y2] = pts[(i + 1) % pts.length], a = aEscena(x, y), b = aEscena(x2, y2), ha = pisos[i], hb = pisos[(i + 1) % pts.length];
        pos.push(a.x, ha, a.z, b.x, hb, b.z, b.x, fondo, b.z, a.x, ha, a.z, b.x, fondo, b.z, a.x, fondo, a.z);
      });
      const gp = new THREE.BufferGeometry(); gp.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); gp.computeVertexNormals();
      const paredes = new THREE.Mesh(gp, MAT_TIERRA); paredes.receiveShadow = true; g.add(paredes);
      const f = tapa(pts, fondo, MAT_FONDO); f.receiveShadow = true; g.add(f);
    }
    return g;
  }
  const alto = altoDe(e) * M * (proceso ? 0.5 : 1);
  const mat = new THREE.MeshStandardMaterial({ color: proceso ? 0xc98a2c : COL_FIG[e.tipo] || 0x7d6bb3, roughness: 0.9,
    transparent: falta || proceso && e.tipo === "techo", opacity: falta ? 0.2 : e.tipo === "techo" && proceso ? 0.6 : 1, depthWrite: !falta,
    flatShading: e.tipo === "monticulo", side: e.tipo === "techo" ? THREE.DoubleSide : THREE.FrontSide });
  if (e.tipo === "monticulo") {   // pirámide de tierra: cada esquina sube a la punta en el centro
    const c = centroFig(pts), cv = aEscena(c[0], c[1]), top = arriba + alto, pos = [];
    pts.forEach(([x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length], a = aEscena(x, y), b = aEscena(x2, y2);
      pos.push(a.x, pisos[i], a.z, cv.x, top, cv.z, b.x, pisos[(i + 1) % pts.length], b.z); });
    const gm = new THREE.BufferGeometry(); gm.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); gm.computeVertexNormals();
    mat.side = THREE.DoubleSide; const m = new THREE.Mesh(gm, mat); m.castShadow = !falta; m.receiveShadow = true; g.add(m); return g;
  }
  if (e.tipo === "columna" && !falta && !proceso && !(e.nombre || "").match(/concreto/i)) mat.color.set(0xdfe2e3);   // columnas de acero pintadas claro (fotos)
  if (e.tipo === "inodoro" || e.tipo === "lavamanos" || e.tipo === "mueble" || e.tipo === "locker") { g.add(mueble3d(e, pts, base, alto, mat)); return g; }
  if (e.tipo === "grada") {   // escalones: suben del lado 0–3 al lado 1–2, cada uno un bloque de la forma
    const n = nEscalones(e), [p0, p1, p2, p3] = pts, en = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (!falta && !proceso) mat.color.set(0xd9d6cf);
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, q = [en(p0, p1, t0), en(p0, p1, t1), en(p3, p2, t1), en(p3, p2, t0)];
      const h = alto * (k + 1) / n, gq = new THREE.ExtrudeGeometry(forma2d(q), { depth: h + (base - Math.min(...q.map(([x, y]) => E.altura(x, y) * M))) + 0.05, bevelEnabled: false });
      gq.rotateX(-Math.PI / 2); const m = new THREE.Mesh(gq, mat); m.position.y = Math.min(...q.map(([x, y]) => E.altura(x, y) * M)) - 0.05; m.castShadow = !falta; m.receiveShadow = true; g.add(m);
    }
    return g;
  }
  if (e.tipo === "techo") {   // lámina a la altura del techo, con vigas en las orillas
    const y = base + alto, viga = falta ? MAT.falta : proceso ? MAT.en_proceso : new THREE.MeshStandardMaterial({ color: 0x8b949b, metalness: 0.4, roughness: 0.5 });
    g.userData.techo = true;
    if (!proceso) g.add(tapa(pts, y + 0.1, mat));
    if (!falta && !proceso) {   // ya está: lámina gris claro con vigas de celosía blancas en las orillas y polines por debajo (foto)
      mat.color.set(0xd7dadc); mat.metalness = 0.2; mat.roughness = 0.5; mat.emissive = new THREE.Color(0x55595c);   // por debajo se ve claro, como en la foto
      const blanco = new THREE.MeshStandardMaterial({ color: 0xe9ebec, metalness: 0.3, roughness: 0.5 });
      pts.forEach(([x, yy], i) => { const [x2, y2] = pts[(i + 1) % pts.length], a = aEscena(x, yy), b = aEscena(x2, y2); a.y = b.y = y - 0.05; celosia(g, a, b, 0.6 * M, blanco, 0.07); });
      const [p0, p1, p2, p3] = pts, largo01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) >= Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
      const [A0, A1, B0, B1] = largo01 ? [p0, p1, p3, p2] : [p0, p3, p1, p2], n = Math.max(2, Math.round(Math.hypot(A1[0] - A0[0], A1[1] - A0[1]) / 22));
      for (let k = 1; k < n; k++) { const t = k / n, a = aEscena(A0[0] + (A1[0] - A0[0]) * t, A0[1] + (A1[1] - A0[1]) * t), b = aEscena(B0[0] + (B1[0] - B0[0]) * t, B0[1] + (B1[1] - B0[1]) * t);
        const v = new THREE.Mesh(new THREE.BoxGeometry(a.distanceTo(b), 0.2 * M, 0.1 * M), blanco); v.position.set((a.x + b.x) / 2, y - 0.15 * M, (a.z + b.z) / 2); v.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); g.add(v); }
    } else pts.forEach(([x, yy], i) => { const [x2, y2] = pts[(i + 1) % pts.length], a = aEscena(x, yy), b = aEscena(x2, y2), L = a.distanceTo(b);
      const v = new THREE.Mesh(new THREE.BoxGeometry(L, 0.45, 0.3), viga); v.position.set((a.x + b.x) / 2, y - 0.3, (a.z + b.z) / 2); v.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); g.add(v); });
    return g;
  }
  // bloque: la forma levantada desde lo más bajo del piso (para no flotar) hasta su alto sobre lo más alto
  const geo = new THREE.ExtrudeGeometry(forma2d(pts), { depth: alto + (arriba - base), bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat); m.position.y = base; m.castShadow = !falta; m.receiveShadow = true; g.add(m);
  return g;
}

// Muebles: se arman en los ejes de la figura (lado 0→1 = ancho, lado 0→3 = fondo, la espalda va en el lado 0→1)
function mueble3d(e, pts, base, alto, mat) {
  const g = new THREE.Group(), a = aEscena(...pts[0]), b = aEscena(...pts[1]), d = aEscena(...pts[3]);
  const W = a.distanceTo(b), D = a.distanceTo(d), ang = -Math.atan2(b.z - a.z, b.x - a.x);
  const c = new THREE.Vector3((b.x + d.x) / 2, base, (b.z + d.z) / 2);
  const caja = (w, h, dd, x, y, z, m = mat) => { const o = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, dd)), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const oscuro = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.3, metalness: 0.4, transparent: mat.transparent, opacity: mat.opacity });
  // z local: 0 = espalda (lado 0→1), D = frente
  if (e.tipo === "inodoro") {
    caja(W, alto, D * 0.25, 0, alto / 2, -D / 2 + D * 0.125);                                   // tanque
    const taza = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.45, W * 0.38, alto * 0.5, 16), mat);
    taza.scale.z = (D * 0.75) / (W * 0.9); taza.position.set(0, alto * 0.25, D * 0.12); taza.castShadow = true; g.add(taza);
    caja(W * 0.85, 0.03 * M, D * 0.7, 0, alto * 0.52, D * 0.12, oscuro);                          // tapa
  } else if (e.tipo === "lavamanos") {
    caja(W, 0.05 * M, D, 0, alto, 0);                                                              // mesón
    caja(W, alto - 0.05 * M, D * 0.15, 0, (alto - 0.05 * M) / 2, -D / 2 + D * 0.075);             // faldón contra la pared
    const n = Math.max(1, Math.round((W / M) / 0.7));                                              // un lavamanos cada 70 cm
    for (let k = 0; k < n; k++) { const x = -W / 2 + (W * (k + 0.5)) / n;
      caja(Math.min(0.45 * M, (W / n) * 0.7), 0.06 * M, D * 0.55, x, alto + 0.03 * M, D * 0.05, oscuro);
      caja(0.04 * M, 0.25 * M, 0.04 * M, x, alto + 0.15 * M, -D / 2 + D * 0.12, oscuro); }       // chorro
  } else if (e.tipo === "locker") {   // fila de casilleros: un bloque con las rayas de cada puertita (cada ~40 cm) y su rejilla
    caja(W, alto, D, 0, alto / 2, 0);
    const n = Math.max(1, Math.round((W / M) / 0.4));
    for (let k = 1; k < n; k++) caja(0.015 * M, alto * 0.98, 0.01, -W / 2 + (W * k) / n, alto / 2, D / 2 + 0.005, oscuro);
    caja(W * 0.99, 0.015 * M, 0.01, 0, alto / 2, D / 2 + 0.005, oscuro);   // dos alturas de casilleros
  } else {
    caja(W, 0.05 * M, D, 0, alto, 0);                                                              // tablero
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) caja(0.05 * M, alto, 0.05 * M, sx * (W / 2 - 0.05 * M), alto / 2, sz * (D / 2 - 0.05 * M));
  }
  g.position.copy(c); g.rotation.y = ang; return g;
}

// ---------- Taller: estructura de acero gris perla (como en obra) ----------
// Columnas en 4 filas de norte a sur (AR-01): pared oeste x 941, dos por dentro x 1083 y x 1190, pared este x 1331.
// Techos del G-01 (ver abajo): lados casi planos y el centro levantado a dos aguas.
const TALLER = { x0: 933, x1: 1337, y0: 60, y1: 715 };
const enTaller = (x, y) => x > TALLER.x0 - 8 && x < TALLER.x1 + 8 && y > TALLER.y0 - 8 && y < TALLER.y1 + 8;
const COLUMNAS_TALLER = [
  ...[64, 177, 356, 535, 710].map((y) => [941, y]),
  ...[356, 536, 709].map((y) => [1083, y]),
  ...[218, 356, 535, 710].map((y) => [1190, y]),
  ...[87, 176, 264, 354, 444, 534].map((y) => [1331, y]),
];
const ALTO_TALLER = 6, SUBE_CENTRO = 1.6;   // metros: aleros de los techos y cumbrera de las cerchas
function estructuraTaller(base) {
  const g = new THREE.Group();
  const perla = new THREE.MeshStandardMaterial({ color: 0xe0b022, metalness: 0.3, roughness: 0.55 });   // columnas y vigas amarillas (foto)
  perla.userData = { clave: "estructura-taller", nombre: "Columnas y vigas del taller" };
  const lamina = new THREE.MeshStandardMaterial({ color: 0xb4babf, metalness: 0.45, roughness: 0.5, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const y = base + ALTO_TALLER * M, z0 = aEscena(0, TALLER.y0 + 5).z, z1 = aEscena(0, TALLER.y1 - 5).z, largo = z1 - z0, zc = (z0 + z1) / 2;
  const X = (x) => aEscena(x, 0).x;
  const concretoT = new THREE.MeshStandardMaterial({ color: 0x92958f, roughness: 0.95 }); concretoT.userData = { clave: "columnas-concreto-taller", nombre: "Columnas de concreto del taller" };
  for (const [cx, cy] of COLUMNAS_TALLER) {   // columnas delgadas de acero
    const v = aEscena(cx, cy), b = E.altura(cx, cy) * M, alto = y - b;
    const este = cx === 1331, col = new THREE.Mesh(new THREE.BoxGeometry(este ? 0.8 : 0.45, alto, este ? 0.8 : 0.45), este ? concretoT : perla); col.position.set(v.x, b + alto / 2, v.z); col.castShadow = true; col.userData.estructura = true; E.edificios.add(col);   // las columnas se ven también al editar
  }
  const baseAm = new THREE.MeshStandardMaterial({ color: 0xe8a81c, roughness: 0.6 }); baseAm.userData = { clave: "base-columnas-taller", nombre: "Base amarilla de las columnas del taller" };
  for (const [cx, cy] of COLUMNAS_TALLER) {   // los primeros 1.5 m, amarillos (fotos 15-dic); las del este son de concreto y no llevan
    if (cx === 1331) continue;
    const v = aEscena(cx, cy), b = E.altura(cx, cy) * M, m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.5 * M, 0.5), baseAm); m.position.set(v.x, b + 0.75 * M, v.z); m.userData.estructura = true; E.edificios.add(m);
  }
  // Techos según G-01: franja oeste (941–1085) cae al 2% hacia el oeste; franja este (1192–1331) al 3% hacia el este;
  // el centro (1085–1192) va levantado: paredes cortas abiertas (entra luz y aire) y encima dos aguas al 21% con cumbrera en x 1138.
  const za = aEscena(0, TALLER.y0 + 5).z, zb = aEscena(0, TALLER.y1 - 5).z;
  const Pt = (x, h, z) => new THREE.Vector3(X(x), base + h * M, z);
  const panel = (p0, p1, mat) => {   // franja de lámina de p0 a p1 (en el corte), a todo lo largo
    const geo = new THREE.BufferGeometry(), v = [Pt(p0[0], p0[1], za), Pt(p1[0], p1[1], za), Pt(p1[0], p1[1], zb), Pt(p0[0], p0[1], zb)];
    geo.setAttribute("position", new THREE.Float32BufferAttribute(v.flatMap((q) => [q.x, q.y, q.z]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m);
  };
  const barra = (a, b, s) => { const v = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.BoxGeometry(s, s, v.length()), perla); m.position.copy(a).addScaledVector(v, 0.5); m.lookAt(b); m.castShadow = true; g.add(m); };
  const m2 = (u) => u * 0.056, H = ALTO_TALLER, CLARO = 1.4, CUMBRE = 0.21 * m2(1138 - 1085);
  const hO = H - 0.02 * m2(1085 - 941), hE = H - 0.03 * m2(1331 - 1192), hC = H + CLARO;
  panel([941, hO], [1085, H], lamina); panel([1192, H], [1331, hE], lamina);                       // franjas de los lados
  panel([1085, hC], [1138, hC + CUMBRE], lamina); panel([1138, hC + CUMBRE], [1192, hC], lamina);   // centro levantado y techado (foto)
  const claro = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  panel([1085, H], [1085, hC], claro); panel([1192, H], [1192, hC], claro);   // paredes cortas de la parte levantada (entra luz)
  const paso = 5 * M, n = Math.max(2, Math.round((zb - za) / paso));
  // vigas de celosía: todas las varillas van en una sola malla instanciada (livianas para el celular)
  const varillas = [], cel = (a, b, alto) => { const baja = (p) => p.clone().setY(p.y - alto * M), L = a.distanceTo(b), nn = Math.max(2, Math.round(L / (alto * M * 1.1)));
    varillas.push([a, b, 0.14], [baja(a), baja(b), 0.14]);
    for (let i = 0; i < nn; i++) { const p = a.clone().lerp(b, i / nn), q = a.clone().lerp(b, (i + 0.5) / nn), r = a.clone().lerp(b, (i + 1) / nn); varillas.push([p, baja(q), 0.07], [baja(q), r, 0.07]); } };
  for (let k = 0; k <= n; k++) {   // marcos cada ~5 m: uno de celosía y uno de viga lisa (fotos y video 15-dic)
    const z = za + ((zb - za) * k) / n;
    if (k % 2 === 0) {
      cel(Pt(941, hO - 0.1, z), Pt(1085, H - 0.1, z), 0.45); cel(Pt(1192, H - 0.1, z), Pt(1331, hE - 0.1, z), 0.45);
      barra(Pt(1085, H - 0.3, z), Pt(1085, hC, z), 0.3); barra(Pt(1192, H - 0.3, z), Pt(1192, hC, z), 0.3);
      cel(Pt(1085, hC - 0.05, z), Pt(1138, hC + CUMBRE - 0.05, z), 0.35); cel(Pt(1138, hC + CUMBRE - 0.05, z), Pt(1192, hC - 0.05, z), 0.35);
      cel(Pt(1085, hC - 0.55, z), Pt(1192, hC - 0.55, z), 0.35); continue;
    }
    barra(Pt(941, hO - 0.3, z), Pt(1085, H - 0.3, z), 0.4); barra(Pt(1192, H - 0.3, z), Pt(1331, hE - 0.3, z), 0.4);
    barra(Pt(1085, H - 0.3, z), Pt(1085, hC, z), 0.3); barra(Pt(1192, H - 0.3, z), Pt(1192, hC, z), 0.3);       // paralelos de la parte levantada
    barra(Pt(1085, hC - 0.25, z), Pt(1138, hC + CUMBRE - 0.25, z), 0.4); barra(Pt(1138, hC + CUMBRE - 0.25, z), Pt(1192, hC - 0.25, z), 0.4);
    barra(Pt(1085, H - 0.3, z), Pt(1192, H - 0.3, z), 0.25);                                                   // cuerda de abajo
  }
  for (const [x, h] of [[941, hO], [1085, hC], [1138, hC + CUMBRE], [1192, hC], [1331, hE]]) barra(Pt(x, h - 0.2, za), Pt(x, h - 0.2, zb), 0.22);   // largueros a lo largo
  cel(Pt(1085, H - 0.02, za), Pt(1085, H - 0.02, zb), 0.7); cel(Pt(1192, H - 0.02, za), Pt(1192, H - 0.02, zb), 0.7);   // las dos que cargan la parte levantada
  { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), perla, varillas.length), ob = new THREE.Object3D();
    varillas.forEach(([a, b, s], i) => { ob.position.copy(a).add(b).multiplyScalar(0.5); ob.lookAt(b); ob.scale.set(s, s, a.distanceTo(b)); ob.updateMatrix(); im.setMatrixAt(i, ob.matrix); });
    im.frustumCulled = false; g.add(im); }
  filaNorteTaller(base, H);
  rampaEste(); sotano1();
  g.userData.techo = true;   // al editar el plano se esconde, igual que los techos
  return g;
}

// Azulejo a cuadros (foto del taller): textura de dos colores
function cuadros(c1, c2, rep = [40, 4]) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 32; const x = cv.getContext("2d");
  x.fillStyle = c1; x.fillRect(0, 0, 32, 32); x.fillStyle = c2; x.fillRect(0, 0, 16, 16); x.fillRect(16, 16, 16, 16);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.magFilter = THREE.NearestFilter;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); m.userData.tipo = "azulejo"; return m;
}
// SÓTANO 1 (bodega), debajo del rebalse. G-02: el bloque del rebalse (N 871.92) va de x 929 a 1257 y de y 711 a 905
// (≈ 18.4 × 10.9 m); "SÓTANO 1" entra por la rampa este (puerta en y 737–767) y la chimenea está en la cara norte (x 1157).
// Fotos y video 23-nov: piso de concreto al nivel del taller, todo pintado de blanco; cielo de tablero (losa) a ~2.6 m;
// vigas de concreto con cartelas en las orillas (se ven como arcos ochavados), columnas debajo de las de la galera (y 746),
// lámparas fluorescentes dobles y, al fondo (oeste), una puerta de vidrio con marco blanco que da a la rampa central.
const SOTANO1 = { x0: 941, x1: 1262, y0: 717, y1: 905, cielo: 2.6 };   // caras de adentro un poco metidas: el talud del terreno queda afuera
const enSotano = (x, y) => x > SOTANO1.x0 && x < SOTANO1.x1 && y > SOTANO1.y0 && y < SOTANO1.y1;
// Mete (o saca) la cámara al sótano por la puerta de la rampa este
function entrarSotano() {
  const c = E.camera.position, adentro = enSotano(c.x / ESC + ANCHO / 2, c.z / ESC + ALTO / 2) && c.y < (ABAJO + SOTANO1.cielo) * M;
  const P = (x, y, h) => { const v = aEscena(x, y); v.y = h * M; return v; };
  if (adentro) { E.controls.target.copy(P(1258, 752, 1.2)); c.copy(P(1318, 790, 4.5)); }
  else { E.controls.target.copy(P(1150, 790, ABAJO + 1.1)); c.copy(P(1250, 760, ABAJO + 1.5)); }
  E.controls.update();
}
function sotano1() {
  const S1 = SOTANO1, g = new THREE.Group(), b = ABAJO * M, C = b + S1.cielo * M;
  const caja = (x0, y0, x1, y1, h0, h1, mat) => { const a = aEscena(x0, y0), c = aEscena(x1, y1), m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.04, Math.abs(c.x - a.x)), Math.max(0.02, h1 - h0), Math.max(0.04, Math.abs(c.z - a.z))), mat);
    m.position.set((a.x + c.x) / 2, (h0 + h1) / 2, (a.z + c.z) / 2); g.add(m); return m; };   // adentro no entra el sol: sin sombras
  // las lámparas lo alumbran parejo: un poco de brillo propio para que no se vea gris oscuro
  const luzP = { emissive: 0x8a8984 };
  const blanco = new THREE.MeshStandardMaterial({ color: 0xf1f0ec, roughness: 0.9, ...luzP });
  const tex = (dib, rx, ry) => { const cv = document.createElement("canvas"); cv.width = cv.height = 64; const x = cv.getContext("2d"); dib(x);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
  const L = (S1.x1 - S1.x0) * 0.056, W = (S1.y1 - S1.y0) * 0.056;
  const piso = new THREE.MeshStandardMaterial({ map: tex((x) => { x.fillStyle = "#9b9a95"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#8d8c87"; for (let k = 0; k < 40; k++) x.fillRect(Math.random() * 64, Math.random() * 64, 3, 2); }, L / 2, W / 2), roughness: 0.95, emissive: 0x2e2d2a });
  const cielo = new THREE.MeshStandardMaterial({ map: tex((x) => { x.fillStyle = "#f3f2ee"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#d9d8d3"; x.fillRect(0, 0, 64, 2); }, 1, W / 0.6), roughness: 0.95, ...luzP });
  const pared = new THREE.MeshStandardMaterial({ map: tex((x) => { x.fillStyle = "#f2f1ed"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#e4e3de"; x.fillRect(0, 31, 64, 2); x.fillRect(31, 0, 2, 32); x.fillRect(0, 63, 64, 1); x.fillRect(63, 32, 1, 32); }, L / 0.4, S1.cielo / 0.4), roughness: 0.9, ...luzP });
  caja(S1.x0, S1.y0, S1.x1 - 2, S1.y1, b - 0.1 * M, b + 0.03 * M, piso);                    // piso
  caja(S1.x0, S1.y0, S1.x1 - 2, S1.y1, C, C + 0.25 * M, cielo);                              // cielo (losa)
  caja(S1.x0, S1.y0 - 2, S1.x1, S1.y0, b, C, pared);                                         // norte
  caja(S1.x0, S1.y1, S1.x1, S1.y1 + 2, b, C, pared);                                         // sur
  caja(1261.5, S1.y0, 1262, 737, b, C, blanco); caja(1261.5, 767, 1262, S1.y1, b, C, blanco); caja(1261.5, 737, 1262, 767, b + 2.2 * M, C, blanco);   // este (cara de adentro, con el vano)
  // oeste: pared blanca y, cerca del norte, puerta de vidrio con marco blanco (da a la rampa central)
  const vidrio = new THREE.MeshStandardMaterial({ color: 0xcfe6f2, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.2, depthWrite: false });
  caja(S1.x0 - 2, S1.y0, S1.x0, 722, b, C, pared); caja(S1.x0 - 2, 760, S1.x0, S1.y1, b, C, pared); caja(S1.x0 - 2, 722, S1.x0, 760, b + 2.25 * M, C, pared);
  caja(S1.x0 - 1.2, 722, S1.x0 - 0.8, 760, b, b + 2.25 * M, vidrio);
  for (const y of [722, 741, 760]) caja(S1.x0 - 1.4, y - 0.6, S1.x0 - 0.6, y + 0.6, b, b + 2.25 * M, blanco);
  caja(S1.x0 - 1.4, 722, S1.x0 - 0.6, 760, b + 2.2 * M, b + 2.28 * M, blanco);
  // columnas (debajo de las de la galera) y vigas con cartelas: una de este a oeste por las columnas y una de norte a sur en cada columna
  const COLS = [954, 1100, 1243], YC = 748, CAN = 0.42, CART = 0.9;   // canto de la viga y largo de la cartela (m)
  for (const x of COLS) caja(x - 4, YC - 4, x + 4, YC + 4, b, C, blanco);
  const viga = (x0, y0, x1, y1, ancho) => {   // perfil: canto CAN, que en las puntas baja otro tanto en diagonal (cartela)
    const a = aEscena(x0, y0), c = aEscena(x1, y1), len = Math.hypot(c.x - a.x, c.z - a.z), k = CART * M, d = CAN * M;
    const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(len, 0), new THREE.Vector2(len, -d - k * 0.8), new THREE.Vector2(len - k, -d), new THREE.Vector2(k, -d), new THREE.Vector2(0, -d - k * 0.8)]);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: ancho * M, bevelEnabled: false }); geo.translate(0, 0, -ancho * M / 2);
    const m = new THREE.Mesh(geo, blanco); m.position.set(a.x, C, a.z); m.rotation.y = -Math.atan2(c.z - a.z, c.x - a.x); g.add(m); };
  viga(S1.x0, YC, COLS[2], YC, 0.35);   // termina en la última columna: su cartela no tapa la puerta
  for (const x of COLS) viga(x, S1.y0, x, S1.y1, 0.35);
  viga(1165, YC, 1165, S1.y1, 0.3);   // la de en medio del claro grande (video: dos arcos seguidos)
  // lámparas fluorescentes dobles
  const lampara = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffbea, emissiveIntensity: 0.9 }), canal = new THREE.MeshStandardMaterial({ color: 0xdedfdc, metalness: 0.4 });
  for (const [x, y] of [[1010, 728], [1170, 728], [1010, 820], [1130, 820], [1215, 820], [1010, 880], [1170, 880]]) {
    caja(x - 11, y - 1.6, x + 11, y + 1.6, C - 0.06 * M, C, canal); caja(x - 10.5, y - 1.1, x + 10.5, y - 0.4, C - 0.09 * M, C - 0.05 * M, lampara); caja(x - 10.5, y + 0.4, x + 10.5, y + 1.1, C - 0.09 * M, C - 0.05 * M, lampara); }
  // tubo blanco junto a la entrada
  caja(1240, 732, 1261, 733.5, C - 0.25 * M, C - 0.15 * M, blanco);
  // la puerta (y el letrero) se pueden tocar para entrar
  const toque = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const pu = caja(1261, 737, 1267, 767, b, b + 2.2 * M, toque); pu.userData.entrar = "sotano1";
  const luz = new THREE.PointLight(0xfff8e8, 1.4, 30 * M); const v = aEscena(1100, 800); luz.position.set(v.x, C - 0.4 * M, v.z); g.add(luz);
  E.edificios.add(g);
}

// Rampa del lado este (foto 20-nov + G-06): pasillo angosto entre el muro del vecino (con contrafuertes de concreto) y el muro
// de contención de block del rebalse; piso de adopasto (bloque con zacate). Abajo, junto al taller, la puerta del SÓTANO 1
// (G-06: "Sótano 1", con su chimenea) que queda debajo del rebalse.
function rampaEste() {
  const r = RAMPA_ESTE, g = E.edificios, h = (x, y) => E.altura(x, y) * M;
  const caja = (x0, y0, x1, y1, b, t, mat) => { const a = aEscena(x0, y0), c = aEscena(x1, y1), m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.05, Math.abs(c.x - a.x)), Math.max(0.02, t - b), Math.max(0.05, Math.abs(c.z - a.z))), mat);
    m.position.set((a.x + c.x) / 2, (b + t) / 2, (a.z + c.z) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // piso de adopasto: losa inclinada con cuadros de concreto y zacate
  const cv = document.createElement("canvas"); cv.width = cv.height = 32; const x = cv.getContext("2d");
  x.fillStyle = "#6f8a3c"; x.fillRect(0, 0, 32, 32); x.fillStyle = "#8d8f86"; for (const [a, b] of [[2, 2], [18, 2], [2, 18], [18, 18]]) x.fillRect(a, b, 12, 12);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 60); t.magFilter = THREE.NearestFilter;
  const a = aEscena(r.c.x0 - 1, r.c.y0), b = aEscena(r.c.x1 + 0.5, r.c.y1), y0 = r.n[0] * M + 0.04, y1 = r.n[1] * M + 0.04;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([a.x, y0, a.z, b.x, y0, a.z, b.x, y1, b.z, a.x, y1, b.z], 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 2, 1, 0, 3, 2]); geo.computeVertexNormals();
  const piso = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide })); piso.receiveShadow = true; g.add(piso);
  // losita de concreto frente al sótano (plana, al nivel del taller)
  const losa = new THREE.MeshStandardMaterial({ color: 0x9a9a94, roughness: 0.95 });
  caja(1263, DESCANSO_ESTE.c.y0 + 2, 1300, DESCANSO_ESTE.c.y1, r.n[0] * M, r.n[0] * M + 0.05 * M, losa);
  // muro de contención de block (oeste): del piso hasta el nivel del rebalse (arriba va la lámina de la galera)
  const block = cuadros("#8f918b", "#83857f", [60, 4]), concreto = new THREE.MeshStandardMaterial({ color: 0x8c8b84, roughness: 0.95 });
  // (con el hueco de la puerta del sótano, y 737–767, de 2.2 m)
  caja(1262, DESCANSO_ESTE.c.y0, 1264, 737, r.n[0] * M, ARRIBA * M + 0.3 * M, block); caja(1262, 767, 1264, r.c.y1, r.n[0] * M, ARRIBA * M + 0.3 * M, block);
  caja(1262, 737, 1264, 767, r.n[0] * M + 2.2 * M, ARRIBA * M + 0.3 * M, block);
  // arriba del muro de block: el forro de lámina acanalada de las galeras del rebalse (foto: llega hasta el techo)
  const cvL = document.createElement("canvas"); cvL.width = 16; cvL.height = 4; const xl = cvL.getContext("2d");
  xl.fillStyle = "#c3c9ce"; xl.fillRect(0, 0, 16, 4); xl.fillStyle = "#9aa1a7"; xl.fillRect(0, 0, 3, 4); xl.fillStyle = "#e1e5e8"; xl.fillRect(8, 0, 2, 4);
  for (const [y0, y1, t0, t1] of [[712, 892, 5.6, 6.6], [892, 1216, 4.2, 4.2]]) for (let y = y0; y < y1; y += 30) {
    const ya = y, yb = Math.min(y1, y + 30), tt = (t0 + ((t1 - t0) * ((ya + yb) / 2 - y0)) / (y1 - y0));
    const tx = new THREE.CanvasTexture(cvL); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(((yb - ya) * 0.056) / 0.076, 1);
    caja(1262.3, ya, 1263.3, yb, ARRIBA * M + 0.3 * M, ARRIBA * M + tt * M, new THREE.MeshStandardMaterial({ map: tx, metalness: 0.45, roughness: 0.5 })); }
  // muro del vecino (este): block alto con alambre de púas arriba; abajo, junto al taller, 5 contrafuertes de concreto y la
  // parte de arriba del muro sale hasta la cara de los contrafuertes (foto)
  const vecino = cuadros("#7c7e79", "#6f716c", [40, 6]), TOPE = ARRIBA * M + 3.3 * M;
  for (let y = DESCANSO_ESTE.c.y0; y < r.c.y1; y += 20) { const y1 = Math.min(r.c.y1, y + 20); caja(1337, y, 1339.5, y1, h(1334, (y + y1) / 2) - 0.2 * M, TOPE, vecino); }
  const CF = [745, 767, 789, 811, 833];
  for (const y of CF) { const hh = h(1334, y); caja(1331.5, y - 2.5, 1337, y + 2.5, hh, hh + 2.5 * M, concreto); }
  for (let y = CF[0] - 6; y < CF[4] + 6; y += 11) { const hh = h(1334, y + 5.5); caja(1331.5, y, 1337, y + 11, hh + 2.5 * M, TOPE, vecino); }
  // puerta del sótano: vano de ~1.7 × 2.2 m sin puerta, orillas pintadas de blanco; adentro blanco y oscuro
  const p0 = 737, p1 = 767, hb = r.n[0] * M, vano = new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 1 }), blanco = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.8 });
  void vano;   // sin tapa: por la puerta se ve el sótano (ver sotano1)
  caja(1262, p0 - 0.5, 1264.4, p0, hb, hb + 2.25 * M, blanco); caja(1262, p1, 1264.4, p1 + 0.5, hb, hb + 2.25 * M, blanco); caja(1262, p0 - 0.5, 1264.4, p1 + 0.5, hb + 2.2 * M, hb + 2.3 * M, blanco);
  const rot = etiqueta("Sótano 1 (bodega) · tocar para entrar", "#24435e"); rot.userData.entrar = "sotano1"; rot.scale.set(8, 0.75, 1); const v = aEscena(1268, (p0 + p1) / 2); rot.position.set(v.x, hb + 2.9 * M, v.z); g.add(rot);
}

// Paredes del taller y la fila del norte (Model.pdf para las medidas, fotos para materiales):
//  lámina en los cuatro lados, con franja gris oscuro abajo (fotos 15-dic; antes era azulejo).
//  Fila norte (y 5–62): estantería de repuestos (x 1028–1143) abierta; bodega y lockers (1144–1251) y baños (1252–1336)
//  con pared blanca y naranja abajo, ventanas y puertas como el Model.pdf.
const FILA_NORTE = { x0: 1025, x1: 1338, y0: 3, y1: 66 };
const enFilaNorte = (x, y) => x > FILA_NORTE.x0 && x < FILA_NORTE.x1 && y > FILA_NORTE.y0 && y < FILA_NORTE.y1;
function filaNorteTaller(base, H) {
  const g = E.edificios;
  const caja = (x0, y0, x1, y1, h0, h1, mat) => { const a = aEscena(x0, y0), b = aEscena(x1, y1), m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.15, Math.abs(b.x - a.x)), (h1 - h0) * M, Math.max(0.15, Math.abs(b.z - a.z))), mat);
    m.position.set((a.x + b.x) / 2, base + ((h0 + h1) / 2) * M, (a.z + b.z) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const lam = new THREE.MeshStandardMaterial({ color: 0x8f969c, metalness: 0.45, roughness: 0.55 });
  const blanco = new THREE.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.85 }), naranja = new THREE.MeshStandardMaterial({ color: 0xe8792a, roughness: 0.8 });
  const oscuro = new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.4 }), azul = new THREE.MeshStandardMaterial({ color: 0x2f6fc2, metalness: 0.3, roughness: 0.5 });
  azul.userData = { clave: "estanteria-repuestos", nombre: "Estantería de repuestos" };
  lam.userData = { clave: "lamina-taller", nombre: "Lámina de las paredes del taller" };
  // paredes perimetrales
  // Fotos 15-dic: ya sin azulejo, todo pintado en dos grises (oscuro abajo, claro arriba).
  const grisOsc = new THREE.MeshStandardMaterial({ color: 0x4a5052, roughness: 0.85 }), grisCla = new THREE.MeshStandardMaterial({ color: 0xb4b9b9, roughness: 0.85 });
  grisOsc.userData = { clave: "zocalo-taller", nombre: "Franja gris oscuro del taller" }; grisCla.userData = { clave: "pared-clara-taller", nombre: "Pared gris claro del taller" };
  // oeste: lámina desde el supervisor (y 260, AR-XX) hasta el fondo; de la esquina norte al supervisor queda abierto (va la cortina del AR-09)
  caja(934, 260, 943, 712, 0, 1.6, grisOsc); caja(934, 260, 943, 712, 1.6, H - 0.1, lam);
  caja(1329, 66, 1333, 712, 0, 2.0, grisOsc); caja(1329, 66, 1333, 712, 2.0, H - 0.1, lam);
  // sur: lámina con la franja pintada; junto a la pared este, el vano a la rampa con su portón corredizo (por dentro, a medio abrir en la foto)
  caja(943, 706, 1264, 708, 0, 1.6, grisOsc); caja(943, 706, 1264, 708, 1.6, H - 0.1, lam); caja(1264, 706, 1329, 708, 3.15, H - 0.1, lam);
  const marcoP = new THREE.MeshStandardMaterial({ color: 0x8d9393, metalness: 0.3, roughness: 0.6 }), P = [1222, 1293];
  marcoP.userData = { clave: "porton-taller", nombre: "Marco del portón corredizo del taller" };
  caja(P[0], 703.6, P[1], 704.2, 0.06, 1.6, grisOsc); caja(P[0], 703.6, P[1], 704.2, 1.6, 3.1, grisCla);
  for (let k = 0; k <= 8; k++) { const x = P[0] + ((P[1] - P[0]) * k) / 8; caja(x - 0.5, 702.6, x + 0.5, 703.6, 0.06, 3.1, marcoP); }
  for (const h of [0.06, 1.6, 2.3, 3.02]) caja(P[0], 702.6, P[1], 703.6, h, h + 0.08, marcoP);
  caja(1224, 701.9, 1225, 702.6, 0.1, 2.0, marcoP); caja(1240, 701.9, 1241, 702.6, 0.1, 2.0, marcoP); caja(1224, 701.9, 1241, 702.6, 1.94, 2.02, marcoP);   // puerta peatonal del portón
  // este: viga a lo largo sobre ménsulas, una en cada columna; sur: paneles lisos montados sobre la lámina
  const acero = new THREE.MeshStandardMaterial({ color: 0xaeb3b3, metalness: 0.3, roughness: 0.6 }); acero.userData = { clave: "viga-mensulas-taller", nombre: "Viga sobre ménsulas del taller" };
  caja(1317, 70, 1320, 700, 3.4, 3.65, acero); for (const y of [87, 176, 264, 354, 444, 534, 620, 695]) { caja(1316, y - 1, 1329, y + 1, 3.28, 3.4, acero); caja(1327.5, y - 1, 1329, y + 1, 2.8, 3.3, acero); }
  for (let x = 956; x < 1205; x += 19) { if ([1083, 1190].some((c) => Math.abs(x + 7.3 - c) < 9)) continue; caja(x, 704.6, x + 14.6, 706, 0.7, 1.6, grisOsc); caja(x, 704.6, x + 14.6, 706, 1.6, 2.4, grisCla); }
  // norte: lámina arriba de la fila (bodega, lockers y baños); y los dos tímpanos de la parte levantada
  caja(1028, 60.2, 1329, 61.8, 3.0, H - 0.1, lam);
  const lamT = lam.clone(); lamT.side = THREE.DoubleSide; lamT.userData = { ...lam.userData };
  for (const yT of [61, 707]) { const z = aEscena(0, yT).z, q = (x, h) => [aEscena(x, 0).x, base + h * M, z], geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([q(1085, H - 0.1), q(1192, H - 0.1), q(1192, H + 1.4), q(1138, H + 2.02), q(1085, H + 1.4)].flat(), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]); geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, lamT)); }
  caja(925, 3, 1336, 6, 0, H, lam);
  // pared sur de la fila (de x 1144 a 1336) con huecos: [desde, hasta] en x, tipo
  const ALTO = 3.0, yS = 61, pared = (x0, x1) => { if (x1 - x0 < 0.5) return; caja(x0, yS - 1, x1, yS + 1, 0, 1.7, grisOsc); caja(x0, yS - 1, x1, yS + 1, 1.7, ALTO, grisCla); };
  const huecos = [[1186, 1204, "puerta"], [1300, 1316, "puerta"]], ventanas = [[1150, 1166, 1.3, 1.0], [1262, 1276, 2.0, 0.5]];
  if (editable("Fila norte")) pared(1144, 1336);   // puertas y ventanas: de la cara guardada (se editan en la app)
  else { let x = 1144; for (const [a, b] of huecos) { pared(x, a); caja(a, yS - 1, b, yS + 1, 2.4, ALTO, blanco); x = b; } pared(x, 1336);
    for (const [a, b, desde, alto] of ventanas) caja(a, yS - 1.4, b, yS + 1.4, desde, desde + alto, oscuro); }
  // divisiones entre bodega, lockers y baños, y el fondo
  for (const xd of [1143.5, 1251.5]) { caja(xd - 1, 6, xd + 1, yS, 0, 1.2, naranja); caja(xd - 1, 6, xd + 1, yS, 1.2, ALTO, blanco); }
  // baños: cubículos (Model.pdf) y el mueble del lavamanos frente a la puerta
  for (const xc of [1282, 1303]) caja(xc - 0.6, 6, xc + 0.6, 26, 0, 2.1, blanco);
  const estante = (x0, y0, x1, y1, niveles, alto, mat = azul) => {   // postes cada ~1.4 m a los dos lados y sus repisas
    const largoX = x1 - x0 >= y1 - y0, L = largoX ? x1 - x0 : y1 - y0, n = Math.max(1, Math.round(L / 25));
    for (let k = 0; k <= n; k++) { const t = k / n;
      const pts = largoX ? [[x0 + (x1 - x0) * t, y0], [x0 + (x1 - x0) * t, y1]] : [[x0, y0 + (y1 - y0) * t], [x1, y0 + (y1 - y0) * t]];
      for (const [px, py] of pts) caja(px - 0.4, py - 0.4, px + 0.4, py + 0.4, 0, alto, mat); }
    for (const h of niveles) { caja(x0, y0, x1, y1, h, h + 0.04, mat); caja(x0, largoX ? y1 - 0.5 : y0, x1, y1, h - 0.06, h + 0.04, mat); }
  };
  const cieloLam = new THREE.MeshStandardMaterial({ color: 0xa9afb3, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide });
  const celosia = (xw, y0, y1, h0, h1) => { caja(xw - 1.3, y0, xw + 1.3, y1, h0, h1, oscuro);
    for (let h = h0 + 0.08; h < h1 - 0.05; h += 0.1) for (const sx of [-1.4, 1.1]) caja(xw + sx, y0 + 0.6, xw + sx + 0.3, y1 - 0.6, h, h + 0.04, new THREE.MeshStandardMaterial({ color: 0xd8dcd8, metalness: 0.5 })); };
  // 1 · BODEGA DE REPUESTOS (x 1028–1143, fotos 20-nov): cerrada al taller con malla en marco gris perla; adentro estantería en L
  // (pared norte de block y la pared del fondo), estantes al frente con un tapanco de tablas arriba; cielo de lámina con vigas.
  // La ventana de celosía está en la pared del fondo (la que da a los lockers): por ahí se ven los estantes desde el 2.
  // malla desplegada (rombos), como en la foto: textura con huecos
  const mallaTex = (rx, ry) => { const cv = document.createElement("canvas"); cv.width = cv.height = 32; const x = cv.getContext("2d");
    x.strokeStyle = "#d6d7d3"; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 16); x.lineTo(16, 0); x.lineTo(32, 16); x.lineTo(16, 32); x.closePath(); x.stroke();
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, transparent: true, metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide }); m.userData = azul.userData; return m; };
  const malla = mallaTex(60, 30);
  caja(1029, 6, 1143, 7.2, 0, 3.0, new THREE.MeshStandardMaterial({ color: 0xc6c1b5, roughness: 0.95 }));   // block visto
  // frente de malla (hacia el taller), entero
  for (let x = 1030; x <= 1142; x += 18.6) caja(x - 0.6, 57.4, x + 0.6, 58.6, 0, 3.0, azul);
  for (const h of [0.05, 1.0, 2.0, 2.95]) caja(1030, 57.4, 1142.6, 58.6, h, h + 0.08, azul);
  caja(1030, 57.8, 1142.6, 58.2, 0.05, 3.0, malla);
  // costado oeste de malla con la PUERTA al centro (foto marcada 20-nov), hoja de malla con marco abierta hacia afuera
  const P0 = 24, P1 = 41;
  for (const y of [7, P0, P1, 58]) caja(1029.3, y - 0.7, 1030.7, y + 0.7, 0, 3.0, azul);
  for (const h of [0.05, 1.0, 2.0, 2.95]) { caja(1029.4, 7, 1030.6, P0, h, h + 0.08, azul); caja(1029.4, P1, 1030.6, 58.6, h, h + 0.08, azul); }
  caja(1029.4, P0, 1030.6, P1, 2.25, 2.33, azul); caja(1029.4, P0, 1030.6, P1, 2.95, 3.03, azul);
  const mallaC = mallaTex(30, 30);
  caja(1029.8, 7, 1030.2, P0, 0.05, 3.0, mallaC); caja(1029.8, P1, 1030.2, 58.6, 0.05, 3.0, mallaC); caja(1029.8, P0, 1030.2, P1, 2.33, 2.95, mallaC);
  { const hoja = new THREE.Group(), w = (P1 - P0 - 1) * ESC, hh = 2.15 * M, marcoH = (ww, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ww, h, 0.07), azul); m.position.set(x, y, 0); m.castShadow = true; hoja.add(m); };
    marcoH(0.08, hh, -0.04, hh / 2); marcoH(0.08, hh, -w + 0.04, hh / 2); marcoH(w, 0.08, -w / 2, 0.04); marcoH(w, 0.08, -w / 2, hh - 0.04); marcoH(w, 0.06, -w / 2, hh * 0.55);
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, hh - 0.1), mallaTex(10, 12)); pm.position.set(-w / 2, hh / 2, 0); hoja.add(pm);
    const bis = aEscena(1029.2, P1 - 0.7); hoja.position.set(bis.x, base + 0.08 * M, bis.z); hoja.rotation.y = Math.PI / 2 - 1.2; E.edificios.add(hoja); }
  estante(1032, 7.5, 1131, 18, [0.3, 0.9, 1.5, 2.1], 2.2);          // a lo largo de la pared norte (block)
  estante(1131, 7.5, 1142.5, 50, [0.55, 1.15, 1.75], 1.85);         // en el fondo, debajo de la ventana
  caja(1131.5, 18, 1142.5, 50, 0, 0.3, new THREE.MeshStandardMaterial({ color: 0xb08a55, roughness: 0.8 }));
  estante(1032, 47, 1128, 57, [0.5, 1.2, 1.9], 2.6);                // estantes al frente (se ven detrás de la malla)
  caja(1032, 40, 1128, 57, 2.6, 2.66, new THREE.MeshStandardMaterial({ color: 0xa8784a, roughness: 0.8 }));   // tapanco de tablas
  celosia(1143.5, 34, 52, 1.4, 2.5);
  caja(1029, 6, 1143, 59, 3.0, 3.05, cieloLam).userData.techo = true;
  for (const yv of [6.5, 33, 58]) caja(1029, yv - 0.5, 1143, yv + 0.5, 2.85, 3.0, azul).userData.techo = true;
  // 2 · LOCKERS (x 1144–1251, foto 20-nov): cuarto vacío de vestidor, piso de cerámica blanca, paredes repelladas, una repisa
  // de metal alta junto a la ventana y cielo de lámina con vigas
  caja(1144.6, 6.2, 1250.4, 60, 0, 0.03, cuadros("#efeeea", "#e2e0da", [30, 15]));
  const gris = new THREE.MeshStandardMaterial({ color: 0x8e9499, metalness: 0.5, roughness: 0.45 });
  caja(1145, 44, 1149, 60, 2.25, 2.3, gris); caja(1145, 44, 1146, 45, 1.9, 2.3, gris); caja(1145, 59, 1146, 60, 1.9, 2.3, gris);
  caja(1144.6, 6, 1250.4, 60, ALTO, ALTO + 0.05, cieloLam).userData.techo = true;
  for (const xv of [1170, 1197, 1224]) caja(xv - 0.5, 6, xv + 0.5, 60, ALTO - 0.15, ALTO, gris).userData.techo = true;

}

// Jardineras del plano (piezas "jardin"): cajón bajo de concreto con plantas, como en el render
function ponerJardineras(piezas = {}) {
  // Jardineras del plano (render): cajones de concreto claro, escalonados con el terreno, con zacate ornamental bajo.
  // Cada una con su estado: si falta, se ve transparente y sin plantas.
  const grupos = [];
  PIEZAS.forEach(([clase], i) => {
    if (clase !== "jardin") return;
    const c = CAJAS[i], g = grupos.find((q) => c.x0 < q.x1 + 10 && c.x1 > q.x0 - 10 && c.y0 < q.y1 + 10 && c.y1 > q.y0 - 10);
    if (g) { g.x0 = Math.min(g.x0, c.x0); g.x1 = Math.max(g.x1, c.x1); g.y0 = Math.min(g.y0, c.y0); g.y1 = Math.max(g.y1, c.y1); g.i.push(i); }
    else grupos.push({ x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, i: [i] });
  });
  const concreto = new THREE.MeshStandardMaterial({ color: 0xd6d3cc, roughness: 0.9 }), tierra = new THREE.MeshStandardMaterial({ color: 0x6b5a40, roughness: 1 });
  const zacate = new THREE.MeshStandardMaterial({ color: 0x8fae3e, roughness: 0.95 });
  for (const q of grupos) {
    const est = (() => { const n = {}; for (const i of q.i) { const e = estadoPieza(i, piezas); n[e] = (n[e] || 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]; })();
    if (est === "quitado") continue;
    const falta = est === "falta", largoX = q.x1 - q.x0 >= q.y1 - q.y0, L = largoX ? q.x1 - q.x0 : q.y1 - q.y0, nT = Math.max(1, Math.round((L * 0.056) / 2.5));   // tramos de ~2.5 m
    for (let k = 0; k < nT; k++) {
      const t0 = k / nT, t1 = (k + 1) / nT, x0 = largoX ? q.x0 + (q.x1 - q.x0) * t0 : q.x0, x1 = largoX ? q.x0 + (q.x1 - q.x0) * t1 : q.x1, y0 = largoX ? q.y0 : q.y0 + (q.y1 - q.y0) * t0, y1 = largoX ? q.y1 : q.y0 + (q.y1 - q.y0) * t1;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = (x1 - x0) * ESC - 0.1, h = (y1 - y0) * ESC - 0.1, c = aEscena(cx, cy), base = E.altura(cx, cy) * M, alto = 0.6 * M;
      const caj = new THREE.Mesh(new THREE.BoxGeometry(w, alto, h), falta ? MAT.falta : est === "en_proceso" ? MAT.en_proceso : concreto); caj.position.set(c.x, base + alto / 2, c.z); caj.castShadow = !falta; caj.receiveShadow = true; E.edificios.add(caj);
      if (est !== "existe") continue;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.06, h - 0.3), tierra); top.position.set(c.x, base + alto + 0.02, c.z); E.edificios.add(top);
      const n = Math.max(3, Math.round(w * h * 1.2));   // matas de zacate: conos bajos y finos
      for (let j = 0; j < n; j++) {
        const r = 0.18 + ((j * 37) % 5) * 0.03, m = new THREE.Mesh(new THREE.ConeGeometry(r, 0.5 + ((j * 13) % 4) * 0.1, 6), zacate);
        m.position.set(c.x + (((j * 0.618) % 1) - 0.5) * (w - 0.6), base + alto + 0.3, c.z + (((j * 0.382 + 0.17) % 1) - 0.5) * (h - 0.6)); E.edificios.add(m);
      }
    }
  }
}

// ---------- Oficina del supervisor y la casita del comedor (como están en obra, según las fotos) ----------
// Supervisor: paneles blancos con franja naranja y raya blanca. Cara sur (hacia donde termina la pared de lámina): fila de ventanas.
// Cara oeste (hacia el rebalse técnico): puerta, ventana, puerta y ventanas. Techo delgado sobre cerchas que cubre la caseta y el lado
// de las puertas y baja hacia la pared de lámina; un poste cerca de la cara sur. Sin la fascia de publicidad.
const SUPERVISOR = { x0: 829, x1: 931, y0: 175, y1: 260 }, TECHO_SUP = { x0: 797, x1: 932, y0: 168, y1: 362 }   // techo del G-01; poste en el "PEDESTAL" del G-02;
// Casita del comedor (atrás y a la izquierda): crema con franjas naranjas, techo inclinado hacia el frente (sur) con orilla amarilla.
const CASITA = { x0: 711, x1: 848, y0: 3, y1: 100 };   // G-02: "OFICINA, toda esta edificación es de block", cielo a 2.72 m
const SUBEST = { x0: 848, x1: 930, y0: 3, y1: 82 };   // G-02: "ELÉCTRICO, edificación de block" (la subestación)
const BODEGA_B = { x0: 720, x1: 809, y0: 713, y1: 912 };   // la bodega se dibuja completa (fotos); sus piezas del plano no
const enSupervisor = (x, y) => [SUPERVISOR, CASITA, SUBEST, { x0: 930, x1: 952, y0: 3, y1: 75 }, LAVADO, OFI_NISSAN, BODEGA_B].some((q) => x > q.x0 - 3 && x < q.x1 + 3 && y > q.y0 - 3 && y < q.y1 + 3);
const centro = (i) => [(CAJAS[i].x0 + CAJAS[i].x1) / 2, (CAJAS[i].y0 + CAJAS[i].y1) / 2];
// ---------- Lavado de vehículos (foto): galera abierta hacia el patio de maniobras ----------
// Techo de lámina de una caída (18% hacia la calle, G-01) sobre largueros de celosía blancos; viga de celosía al frente con fascia oxidada.
// Al fondo (sur) pared de lámina con zócalo de bloque pintado de azul; al este pared de bloque con franja azul.
// Postes de tubo blanco al frente y a lo largo del fondo. El frente (norte) queda abierto.
const LAVADO = { x0: 1085, x1: 1337, y0: 1333, y1: 1448 };   // techo del G-01
function celosia(g, a, b, alto, mat, grueso = 0.12) {   // viga de celosía de a a b (puntos de la escena, cuerda de arriba)
  const d = new THREE.Vector3().subVectors(b, a), L = d.length(), n = Math.max(2, Math.round(L / (alto * 1.2)));
  const barra = (p, q) => { const v = new THREE.Vector3().subVectors(q, p), m = new THREE.Mesh(new THREE.BoxGeometry(grueso, grueso, v.length()), mat);
    m.position.copy(p).addScaledVector(v, 0.5); m.lookAt(q); g.add(m); };
  const abajo = new THREE.Vector3(0, -alto, 0), A = a.clone().add(abajo), B = b.clone().add(abajo);
  barra(a, b); barra(A, B);
  for (let k = 0; k < n; k++) { const p = a.clone().addScaledVector(d, k / n), q = a.clone().addScaledVector(d, (k + 1) / n);
    barra(k % 2 ? p : p.clone().add(abajo), k % 2 ? q.clone().add(abajo) : q); }
}
function lavado(base) {
  const g = new THREE.Group(), q = LAVADO, m = MATS_CASETA();
  const blanco = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.6, metalness: 0.3 });
  const azul = new THREE.MeshStandardMaterial({ color: 0x2f6fb8, roughness: 0.8 }), bloque = new THREE.MeshStandardMaterial({ color: 0x9a9c98, roughness: 0.95 });
  const oxido = new THREE.MeshStandardMaterial({ color: 0xc8962e, roughness: 0.8 }), losa = new THREE.MeshStandardMaterial({ color: 0xc9c7c0, roughness: 0.95 });
  const lam = new THREE.MeshStandardMaterial({ color: 0x9da4aa, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide });
  const lamT = new THREE.MeshStandardMaterial({ color: 0xb9c0c6, metalness: 0.5, roughness: 0.45, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
  const P = (x, y, h = 0) => { const v = aEscena(x, y); v.y = base + h * M; return v; };
  const caja = (x0, x1, y0, y1, h0, h1, mat) => { const a = P(x0, y0), b = P(x1, y1), w = Math.max(0.12, Math.abs(b.x - a.x)), d = Math.max(0.12, Math.abs(b.z - a.z));
    const k = new THREE.Mesh(new THREE.BoxGeometry(w, (h1 - h0) * M, d), mat); k.position.set((a.x + b.x) / 2, base + ((h0 + h1) / 2) * M, (a.z + b.z) / 2); k.castShadow = k.receiveShadow = true; g.add(k); };
  const FRENTE = 4.51, FONDO = FRENTE - 0.18 * (q.y1 - q.y0) * 0.056,   // 18% hacia la calle (G-01)
    alto = (y) => FRENTE + ((FONDO - FRENTE) * (y - q.y0)) / (q.y1 - q.y0);
  caja(q.x0, q.x1, q.y0, q.y1, 0, 0.12, losa);                                   // losa de concreto
  // fondo: zócalo de bloque azul y lámina hasta el techo
  caja(q.x0, q.x1, q.y1 - 2, q.y1, 0, 1.2, azul); caja(q.x0, q.x1, q.y1 - 1.5, q.y1, 1.2, FONDO, lam);
  // este: bloque con franja azul abajo
  caja(q.x1 - 2.5, q.x1, q.y0 + 8, q.y1, 0, 1.5, azul); caja(q.x1 - 2.5, q.x1, q.y0 + 8, q.y1, 1.5, alto(q.y0 + 8) - 0.1, bloque);
  // postes de tubo blanco: al frente (orillas y centro) y a lo largo del fondo
  const tubo = (x, y, h) => { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, h * M, 10), blanco); const v = P(x, y, h / 2); t.position.copy(v); t.castShadow = true; g.add(t); };
  for (const x of [q.x0 + 4, (q.x0 + q.x1) / 2, q.x1 - 6]) tubo(x, q.y0 + 4, alto(q.y0 + 4) - 0.35);
  for (let k = 0; k <= 4; k++) { const x = q.x0 + 4 + ((q.x1 - q.x0 - 8) * k) / 4; tubo(x, q.y1 - 4, alto(q.y1 - 4) - 0.35); }
  // viga de celosía al frente y largueros de celosía de frente a fondo
  celosia(g, P(q.x0, q.y0 + 4, FRENTE - 0.05), P(q.x1, q.y0 + 4, FRENTE - 0.05), 0.5, blanco, 0.07);
  const nL = 6; for (let k = 0; k <= nL; k++) { const x = q.x0 + 2 + ((q.x1 - q.x0 - 4) * k) / nL; celosia(g, P(x, q.y0, FRENTE - 0.05), P(x, q.y1, FONDO - 0.05), 0.35, blanco, 0.06); }
  // lámina del techo (una caída hacia el fondo) y fascia oxidada al frente
  const a = P((q.x0 + q.x1) / 2, q.y0 - 3, FRENTE), b = P((q.x0 + q.x1) / 2, q.y1, FONDO), w = (q.x1 - q.x0 + 4) * ESC, L = a.distanceTo(b);
  const t = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, L), lamT); t.position.set(a.x, (a.y + b.y) / 2 + 0.06, (a.z + b.z) / 2); t.rotation.x = Math.atan2(a.y - b.y, b.z - a.z) * Math.sign(b.z - a.z); t.receiveShadow = true;
  const techo = new THREE.Group(); techo.userData.techo = true; techo.add(t);
  const f = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18 * M, 0.08), oxido); f.position.set(a.x, a.y - 0.1, a.z); techo.add(f);
  g.add(techo);
  return g;
}
// ---------- Galeras existentes sobre el rebalse y el patio (G-01, levantamiento: planta de techos existente) ----------
// G-01 calza con el AR-01 (ajuste con las columnas de G-02, error ≈ 13 cm). Medidas y pendientes de ahí:
//  Grande (rebalse): x 935–1263, y 712–892, una caída al 9% hacia el norte; al frente (sur, hacia el lavado) la fascia alta.
//  Pequeña (patio): x 1075–1263, y 892–1216, pegada a la grande, una caída al 8% hacia el este (alta del lado de entrega).
//  Entre las galeras y el lindero este queda la rampa, sin techo.
const GALERA = { x0: 935, x1: 1263, y0: 712, y1: 892 }, GALERA_CHICA = { x0: 1075, x1: 1263, y0: 892, y1: 1216 };
const enGalera = (x, y) => [GALERA, GALERA_CHICA].some((q) => x > q.x0 - 3 && x < q.x1 + 3 && y > q.y0 - 3 && y < q.y1 + 3);
function galeras(base) {
  const g = new THREE.Group(), tg = new THREE.Group(); tg.userData.techo = true; g.add(tg);
  const oscuro = new THREE.MeshStandardMaterial({ color: 0x3d4247, metalness: 0.5, roughness: 0.6 }), amarillo = new THREE.MeshStandardMaterial({ color: 0xd9a821, roughness: 0.6 });
  const lam = new THREE.MeshStandardMaterial({ color: 0x8e959b, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide });
  const lamT = new THREE.MeshStandardMaterial({ color: 0xb4bbc1, metalness: 0.5, roughness: 0.45, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false });
  const fascia = new THREE.MeshStandardMaterial({ color: 0x7d858c, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide });
  const blancoG = new THREE.MeshStandardMaterial({ color: 0xe6e8e6, metalness: 0.3, roughness: 0.5 });
  const bloque = new THREE.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.9, side: THREE.DoubleSide });
  const P = (x, y, h = 0) => { const v = aEscena(x, y); v.y = base + h * M; return v; };
  const barra = (grupo, a, b, s, mat) => { const v = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.BoxGeometry(s, s, v.length()), mat); m.position.copy(a).addScaledVector(v, 0.5); m.lookAt(b); m.castShadow = true; grupo.add(m); };
  const panel = (grupo, pts, mat) => {
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; grupo.add(m); return m;
  };
  const metros = (u) => u * 0.056;
  // --- grande: alta al sur, baja al norte (9%) ---
  const q = GALERA, SUR = 6.6, NORTE = SUR - 0.09 * metros(q.y1 - q.y0), hq = (y) => SUR + ((NORTE - SUR) * (q.y1 - y)) / (q.y1 - q.y0);
  panel(tg, [P(q.x0, q.y0, NORTE), P(q.x1, q.y0, NORTE), P(q.x1, q.y1, SUR), P(q.x0, q.y1, SUR)], lamT);
  const X = [q.x0 + 1, (q.x0 + q.x1) / 2, q.x1 - 1];
  for (let k = 0; k <= 6; k++) {   // vigas de norte a sur, sobre columnas en las dos orillas
    const x = q.x0 + 1 + ((q.x1 - q.x0 - 2) * k) / 6;
    barra(tg, P(x, q.y0, NORTE - 0.3), P(x, q.y1, SUR - 0.3), 0.45, oscuro);
  }
  for (const x of X) for (const y of [q.y0 + 1, q.y1 - 1]) barra(g, P(x, y, 0), P(x, y, hq(y) - 0.3), 0.4, oscuro);
  for (let k = 0; k <= 8; k++) { const y = q.y0 + ((q.y1 - q.y0) * k) / 8; barra(tg, P(q.x0, y, hq(y) - 0.12), P(q.x1, y, hq(y) - 0.12), 0.16, amarillo); }   // polines
  panel(g, [P(q.x0, q.y0, 0), P(q.x1, q.y0, 0), P(q.x1, q.y0, NORTE), P(q.x0, q.y0, NORTE)], lam);   // fondo norte de lámina
  // la pared junto a la rampa es la que dibujaste en el plano (x 1247.7)
  const yf = q.y1 + 5; panel(tg, [P(q.x0 - 1, yf, SUR - 1.4), P(q.x1 + 1, yf, SUR - 1.4), P(q.x1 + 1, yf, SUR + 1.2), P(q.x0 - 1, yf, SUR + 1.2)], fascia);   // fascia alta al frente (foto: lámina sobre viga de celosía)
  celosia(tg, P(q.x0, yf - 1, SUR - 1.4), P(q.x1, yf - 1, SUR - 1.4), 0.7 * M, oscuro, 0.12);
  // --- pequeña: alta al oeste (frente a entrega), baja al este (8%) ---
  const c = GALERA_CHICA, OESTE = 5.0, ESTE = OESTE - 0.08 * metros(c.x1 - c.x0), hc = (x) => OESTE + ((ESTE - OESTE) * (x - c.x0)) / (c.x1 - c.x0);
  panel(tg, [P(c.x0, c.y0, OESTE), P(c.x1, c.y0, ESTE), P(c.x1, c.y1, ESTE), P(c.x0, c.y1, OESTE)], lamT);
  for (let k = 0; k <= 5; k++) {
    const y = c.y0 + 1 + ((c.y1 - c.y0 - 2) * k) / 5;
    celosia(tg, P(c.x0, y, OESTE - 0.1), P(c.x1, y, ESTE - 0.1), 0.45 * M, blancoG, 0.08);   // celosías blancas (foto)
    for (const x of [c.x0 + 1, c.x1 - 1]) barra(g, P(x, y, 0), P(x, y, hc(x) - 0.25), 0.3, oscuro);
  }
  barra(tg, P(c.x0, c.y0, OESTE - 0.1), P(c.x0, c.y1, OESTE - 0.1), 0.3, fascia);   // orilla del frente
  barra(tg, P(c.x1 + 2, c.y0, ESTE - 0.2), P(c.x1 + 2, c.y1, ESTE - 0.2), 0.35, fascia);   // canal del lado bajo
  const xw = 1247.7, hw = hc(xw), y0w = 965;   // sigue la pared dibujada (x 1247.7) hasta el final de la galera pequeña
  panel(g, [P(xw, y0w, 0), P(xw, c.y1, 0), P(xw, c.y1, 1.2), P(xw, y0w, 1.2)], bloque);
  panel(g, [P(xw, y0w, 1.2), P(xw, c.y1, 1.2), P(xw, c.y1, hw), P(xw, y0w, hw)], lam);
  return g;
}
const MATS_CASETA = () => ({
  blanco: new THREE.MeshStandardMaterial({ color: 0xe8e6e1, roughness: 0.8 }), crema: new THREE.MeshStandardMaterial({ color: 0xece3cf, roughness: 0.85 }),
  naranja: new THREE.MeshStandardMaterial({ color: 0xe0662e, roughness: 0.8 }), vidrio: new THREE.MeshStandardMaterial({ color: 0x23282d, roughness: 0.3, metalness: 0.4 }),
  alum: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.6, roughness: 0.4 }), acero: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.5, roughness: 0.5 }),
  lamina: new THREE.MeshStandardMaterial({ color: 0xb9c0c6, metalness: 0.5, roughness: 0.45, side: THREE.DoubleSide }),
  amarillo: new THREE.MeshStandardMaterial({ color: 0xe8b81f, roughness: 0.6 }), rojo: new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.7 }),
});
// Caja de paredes con franja naranja (0–0.45 naranja, raya blanca, 0.57–0.95 naranja) y piezas pegadas a sus caras
// hueca = solo las 4 paredes (sin relleno), para que se vea lo que se construye adentro (p. ej. el comedor)
function caseta(g, q, base, alto, pared, m, hueca = false, clave = null) {
  if (clave && CUERPO_CARAS.has(clave) && editable(clave)) return () => {};   // la arman sus 4 paredes (elementos de la app)
  const w = (q.x1 - q.x0) * ESC, h = (q.y1 - q.y0) * ESC, c = aEscena((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2);
  // caja maciza, o anillo de 4 paredes de grosor "gr" (escena) con el mismo contorno
  const bloque = (W, H, y0, a, mat, sombra) => {
    const gr = 0.2 * M, partes = hueca ? [[W, gr, 0, -(H - gr) / 2], [W, gr, 0, (H - gr) / 2], [gr, H - 2 * gr, -(W - gr) / 2, 0], [gr, H - 2 * gr, (W - gr) / 2, 0]] : [[W, H, 0, 0]];
    for (const [pw, ph, dx, dz] of partes) { const b = new THREE.Mesh(new THREE.BoxGeometry(pw, a, ph), mat); b.position.set(c.x + dx, y0 + a / 2, c.z + dz); if (sombra) b.castShadow = b.receiveShadow = true; g.add(b); }
  };
  bloque(w, h, base, alto * M, pared, true);
  for (const [d, a, mat] of [[0, 0.45, m.naranja], [0.45, 0.12, m.blanco], [0.57, 0.38, m.naranja]]) bloque(w + 0.06, h + 0.06, base + d * M, a * M, mat, false);
  // pieza en una cara: lado "s" (sur), "n", "o" (oeste), "e"; de t0 a t1 a lo largo (unidades del mapa), de "desde" con "a" de alto (m)
  return (lado, t0, t1, desde, a, mat, salir = 0.05) => {
    const L = Math.abs(t1 - t0) * ESC, mid = (t0 + t1) / 2, y = base + (desde + a / 2) * M;
    const v = lado === "s" || lado === "n" ? aEscena(mid, lado === "s" ? q.y1 : q.y0) : aEscena(lado === "o" ? q.x0 : q.x1, mid);
    const geo = lado === "s" || lado === "n" ? new THREE.BoxGeometry(L, a * M, 0.1) : new THREE.BoxGeometry(0.1, a * M, L);
    const p = new THREE.Mesh(geo, mat); p.position.set(v.x + (lado === "o" ? -salir : lado === "e" ? salir : 0), y, v.z + (lado === "s" ? salir : lado === "n" ? -salir : 0)); g.add(p);
  };
}
const puertaV = (cara, lado, t0, t1, m) => { cara(lado, t0 - 0.8, t1 + 0.8, 0, 2.2, m.alum); cara(lado, t0, t1, 0.02, 2.1, m.vidrio, 0.07); };
const ventanas = (cara, lado, t0, t1, n, desde, a, m) => { cara(lado, t0, t1, desde, a, m.vidrio); for (let k = 0; k <= n; k++) { const t = t0 + ((t1 - t0) * k) / n; cara(lado, t - 0.3, t + 0.3, desde, a, m.alum, 0.07); } };
function supervisor(base) {
  const g = new THREE.Group(), m = MATS_CASETA();
  const cara = caseta(g, SUPERVISOR, base, 3, m.blanco, m, false, "Oficina supervisor");
  if (!editable("Oficina supervisor")) { ventanas(cara, "s", 836, 928, 5, 1.0, 0.75, m);   // cara sur: fila de ventanas
  puertaV(cara, "o", 182, 198, m); ventanas(cara, "o", 200, 220, 1, 1.0, 0.75, m); ventanas(cara, "o", 222, 241, 1, 1.0, 0.75, m); puertaV(cara, "o", 243, 259, m); }   // cara oeste: puerta (con espacio a la esquina norte), dos ventanas, puerta pegada a la esquina sur
  // techo (G-01): lámina de x 797 a 932 y de y 168 a 362, cae un poco hacia el este (la pared de lámina).
  // Lo carga el poste del "PEDESTAL" del G-02 (x 830, y 356), unos 5.4 m al frente de la cabina. Celosías por debajo.
  const t = TECHO_SUP, OESTE = 4.45, ESTE = OESTE - 0.025 * (t.x1 - t.x0) * 0.056,   // casi plano (foto): las celosías topan en las paredes del cuarto
    hT = (x) => OESTE + ((ESTE - OESTE) * (x - t.x0)) / (t.x1 - t.x0);
  const P = (x, y, h) => { const v = aEscena(x, y); v.y = base + h * M; return v; };
  const geo = new THREE.BufferGeometry(), pts = [P(t.x0, t.y0, OESTE), P(t.x1, t.y0, ESTE), P(t.x1, t.y1, ESTE), P(t.x0, t.y1, OESTE)];
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals();
  const losa = new THREE.Mesh(geo, m.lamina); losa.castShadow = losa.receiveShadow = true; g.add(losa);
  for (const y of [t.y0 + 2, t.y0 + 60, t.y0 + 120, t.y1 - 3]) celosia(g, P(t.x0 + 2, y, OESTE - 0.08), P(t.x1 - 2, y, ESTE - 0.08), 0.35 * M, m.acero, 0.07);   // de oeste a este, con la pendiente
  for (const x of [t.x0 + 3, t.x1 - 3]) celosia(g, P(x, t.y0 + 2, hT(x) - 0.08), P(x, t.y1 - 2, hT(x) - 0.08), 0.35 * M, m.acero, 0.07);
  const px = 830, py = 356, pv = aEscena(px, py), ap = (hT(px) - 0.4) * M;   // poste blanco con pie amarillo
  const poste = new THREE.Mesh(new THREE.BoxGeometry(0.2 * M, ap, 0.2 * M), new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.6 }));   // tubo cuadrado de ~20 cm (foto)
  poste.position.set(pv.x, base + ap / 2, pv.z); poste.castShadow = true; g.add(poste);
  const pie = new THREE.Mesh(new THREE.BoxGeometry(0.24 * M, 1.1 * M, 0.24 * M), m.amarillo); pie.position.set(pv.x, base + 0.55 * M, pv.z); g.add(pie);
  const placa = new THREE.Mesh(new THREE.BoxGeometry(0.5 * M, 0.12 * M, 0.5 * M), m.amarillo); placa.position.set(pv.x, base + 0.06 * M, pv.z); g.add(placa);   // pedestal
  g.add(casita());
  return g;
}
function casita() {
  // G-02 + foto: block crema con franjas naranjas; al frente (sur) ventana, puerta, ventana (ventanas de 1.60 m sobre 0.62 m);
  // ventana también al oeste. Techo de lámina que vuela poco al frente, con viga de celosía blanca y orilla roja,
  // cargado por la columna roja de perfil I del "PEDESTAL" (x 853, y 103) junto a la esquina, con su bajada de agua blanca.
  const g = new THREE.Group(), m = MATS_CASETA(), q = CASITA, base = E.altura((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2) * M;
  const cara = caseta(g, q, base, 2.9, m.crema, m, true);   // hueca: se remodela por dentro (comedor, AR-06)
  cara("s", q.x0, q.x1, 1.25, 0.2, m.naranja, 0.04); cara("o", q.y0, q.y1, 1.25, 0.2, m.naranja, 0.04); cara("e", q.y0, q.y1, 1.25, 0.2, m.naranja, 0.04);   // tercera franja
  if (!editable("Comedor")) { ventanas(cara, "s", 727, 757, 1, 0.62, 1.6, m); puertaV(cara, "s", 775, 791, m); ventanas(cara, "s", 815, 845, 1, 0.62, 1.6, m);
  ventanas(cara, "o", 38, 68, 1, 0.62, 1.6, m); }
  const rojo = new THREE.MeshStandardMaterial({ color: 0xb1281f, roughness: 0.55, metalness: 0.3 }), blanco = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.6, metalness: 0.2 });
  const T = { x0: 705, x1: 932, y0: 0, y1: 112 }, FRENTE = 4.0, ATRAS = FRENTE - 0.07 * (T.y1 - T.y0) * 0.056;
  const P = (x, y, h) => { const v = aEscena(x, y); v.y = base + h * M; return v; };
  const geo = new THREE.BufferGeometry(), pts = [P(T.x0, T.y0, ATRAS), P(T.x1, T.y0, ATRAS), P(T.x1, T.y1, FRENTE), P(T.x0, T.y1, FRENTE)];
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals();
  const tg = new THREE.Group(); tg.userData.techo = true; g.add(tg);   // el techo se esconde al editar, para ver adentro
  const lam = new THREE.Mesh(geo, m.lamina); lam.castShadow = lam.receiveShadow = true; tg.add(lam);
  const amarillo = new THREE.MeshStandardMaterial({ color: 0xd9a821, roughness: 0.6 });
  for (let x = T.x0; x <= T.x1; x += 27) barraE(tg, P(x, T.y0, ATRAS - 0.12), P(x, T.y1, FRENTE - 0.12), 0.12, amarillo, 0.22);   // polines amarillos
  celosia(tg, P(T.x0, T.y1 - 1, FRENTE - 0.05), P(T.x1, T.y1 - 1, FRENTE - 0.05), 0.7 * M, blanco, 0.08);   // viga de celosía blanca al frente
  barraE(tg, P(T.x0, T.y1, FRENTE), P(T.x1, T.y1, FRENTE), 0.1, rojo, 0.35 * M);   // orilla roja
  // columna roja de perfil I con placa, y bajada de agua blanca
  const v = P(856, 102, 0), hc = (FRENTE - 0.7) * M;
  for (const [sx, sz, dx] of [[0.32, 0.06, 0], [0.06, 0.3, 0.13], [0.06, 0.3, -0.13]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(sx, hc, sz), rojo); p.position.set(v.x, base + hc / 2, v.z + dx); p.castShadow = true; g.add(p); }
  const placa = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.5), rojo); placa.position.set(v.x, base + 0.03, v.z); g.add(placa);
  const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, FRENTE * M, 10), blanco); const vt = P(849, 102, 0); tubo.position.set(vt.x, base + (FRENTE * M) / 2, vt.z); g.add(tubo);
  g.add(subestacion(base));
  return g;
}

// Subestación (G-02 "ELÉCTRICO" + foto): recinto de block sin techo. Frente (sur): murito celeste oxidado (1.2 m) con malla
// naranja hasta ~3.2 m en marco naranja, portón de barrotes gris claro a la derecha, pilastras celestes en las esquinas.
// Adentro dos transformadores sobre su base. Al lado (este) el cuartito celeste con su puerta.
function subestacion(base) {
  const g = new THREE.Group(), q = SUBEST;
  const caja = (x0, y0, x1, y1, b, t, mat) => { const a = aEscena(x0, y0), c = aEscena(x1, y1), m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.08, Math.abs(c.x - a.x)), (t - b) * M, Math.max(0.08, Math.abs(c.z - a.z))), mat);
    m.position.set((a.x + c.x) / 2, base + ((b + t) / 2) * M, (a.z + c.z) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const celeste = new THREE.MeshStandardMaterial({ color: 0x9fc6d6, roughness: 0.9 }), block = cuadros("#a99f95", "#9f958b", [20, 8]);
  const naranja = new THREE.MeshStandardMaterial({ color: 0xec6a1e, roughness: 0.6, metalness: 0.3 }), gris = new THREE.MeshStandardMaterial({ color: 0xc9cbc8, roughness: 0.6, metalness: 0.3 });
  const malla = new THREE.MeshStandardMaterial({ color: 0xf07a2a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const yF = q.y1, xP = 905;
  caja(q.x0, q.y0, q.x0 + 2, q.y1, 0, 3.3, celeste); caja(q.x1 - 3, q.y0, q.x1, q.y1, 0, 3.3, celeste);   // pilastras / paredes laterales
  caja(q.x0, q.y0, q.x1, q.y0 + 2, 0, 3.3, block);                                                         // fondo
  caja(q.x0 + 2, yF - 2, xP, yF, 0, 1.2, celeste);                                                          // murito con óxido
  caja(q.x0 + 2, yF - 1.2, xP, yF - 0.8, 1.2, 3.2, malla);                                                  // malla
  for (const x of [q.x0 + 3, 866, 884, xP]) caja(x - 0.5, yF - 1.5, x + 0.5, yF - 0.5, 1.2, 3.2, naranja);
  for (const h of [1.2, 2.2, 3.2]) caja(q.x0 + 2, yF - 1.5, xP, yF - 0.5, h - 0.05, h + 0.05, naranja);
  // portón de barrotes
  for (let x = xP + 1; x <= q.x1 - 4; x += 2.5) caja(x - 0.3, yF - 1.4, x + 0.3, yF - 0.6, 0, 2.6, gris);
  for (const h of [0.1, 1.1, 2.0, 2.55]) caja(xP + 1, yF - 1.4, q.x1 - 4, yF - 0.6, h, h + 0.08, gris);
  caja(xP, yF - 1.2, q.x1 - 3, yF - 0.8, 2.6, 3.2, malla);
  // transformadores
  const tr = new THREE.MeshStandardMaterial({ color: 0xdfe3e4, metalness: 0.5, roughness: 0.35 });
  caja(868, 30, 920, 55, 0, 0.3, new THREE.MeshStandardMaterial({ color: 0x9a9a95 }));
  for (const x of [880, 905]) { const v = aEscena(x, 42), t = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * M, 0.55 * M, 1.4 * M, 14), tr); t.position.set(v.x, base + (0.3 + 0.7) * M, v.z); t.castShadow = true; g.add(t); }
  // cuartito celeste al este con su puerta
  caja(930, 3, 952, 75, 0, 3.6, celeste); caja(931, 75, 945, 75.6, 0, 2.1, new THREE.MeshStandardMaterial({ color: 0x7f9fae }));
  return g;
}

// La bodega (edificación de block existente) con la otra construcción encima
function bodega(a, base) {
  // Fotos 13:57–13:58 + plano. Planta baja: UN solo volumen de block a todo el ancho; afuera pintado amarillo/crema, y en la
  // cara norte la parte oeste lleva azul abajo (es muro, no otra cosa) con el block gastado en la esquina. En la cara norte,
  // del lado de la rampa, el portón: por fuera se ve el hueco abierto (el portón corre por dentro), reja blanca arriba y un
  // alerito de lámina con ménsulas. Adentro: piso de concreto oscuro, paredes y cielo blancos.
  // Arriba: piso de block café sobre la parte de la rampa; su piso queda al nivel de la rampa donde está la puerta (por ahí se
  // entra). Este (rampa), de sur a norte: ventana, puerta, ventana, ventana, ventana; norte: una ventana de celosía de dos hojas.
  const c = caja(a), W = (c.x1 - c.x0) * ESC, h = (c.y1 - c.y0) * ESC, ctr = aEscena((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
  const dPuerta = 0.71, yPuerta = c.y0 + dPuerta * (c.y1 - c.y0);
  const yRampa = E.altura(c.x1 + 6, yPuerta) * M, g = new THREE.Group(), yb = Math.max(base + 2.9 * M, ARRIBA * EXAGERA * M), piso1 = yb - base, piso2 = 3.0 * M;   // el piso de arriba llega al nivel de arriba de la rampa
  const xE = ctr.x + W / 2, xO = ctr.x - W / 2, zN = ctr.z - h / 2, zS = ctr.z + h / 2, G = 0.2 * M;   // G: grueso del muro
  const box = (x0, x1, y0, y1, z0, z1, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const crema = new THREE.MeshStandardMaterial({ color: 0xe0c072, roughness: 0.9 }), azul = new THREE.MeshStandardMaterial({ color: 0x3f6aa6, roughness: 0.9 });
  const gastado = new THREE.MeshStandardMaterial({ color: 0xc9c6bf, roughness: 1 }), blanco = new THREE.MeshStandardMaterial({ color: 0xf1f0ec, roughness: 0.9 });
  const pisoOsc = new THREE.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.9 }), metal = new THREE.MeshStandardMaterial({ color: 0x2a2d30, metalness: 0.4, roughness: 0.6 });
  // planta baja hueca: muros y losa
  const ap = 2.3 * M, xp0 = xE - 0.45 * M - ap, xp1 = xE - 0.45 * M, hp = Math.min(2.4 * M, piso1 - 0.65 * M);   // portón (lado de la rampa)
  box(xO, xE, base, yb, zS - G, zS, crema);                       // sur
  box(xO, xO + G, base, yb, zN, zS, crema);                       // oeste
  box(xE - G, xE, base, yb, zN, zS, crema);                       // este (rampa)
  box(xp1, xE, base, yb, zN, zN + G, crema);                      // norte: pilar junto a la rampa
  box(xp0, xp1, base + hp, yb, zN, zN + G, crema);                // sobre el portón
  box(xO, xp0, base, yb, zN, zN + G, crema);                      // resto del norte
  const xa = xp0 - 0.4 * M;                                       // azul abajo (desde el portón hacia el oeste) y esquina gastada
  box(xO + G, xE - G, base, base + 0.03, zN + G, zS - G, pisoOsc);                       // piso adentro
  box(xO + G, xE - G, yb - 0.25, yb - 0.24, zN + G, zS - G, blanco);                      // cielo
  box(xO + G + 0.02, xE - G - 0.02, base, yb - 0.25, zS - G - 0.03, zS - G - 0.02, blanco);   // paredes de adentro (fondo y lados)
  box(xO + G, xO + G + 0.01, base, yb - 0.25, zN + G, zS - G, blanco); box(xE - G - 0.01, xE - G, base, yb - 0.25, zN + G, zS - G, blanco);
  box(xO, xE, yb - 0.12, yb, zN, zS, crema);                      // losa
  for (let k = 0; k <= 12; k++) box(xp0 + (ap * k) / 12 - 0.02, xp0 + (ap * k) / 12 + 0.02, base + hp - 0.45 * M, base + hp, zN + 0.02, zN + 0.06, blanco);   // reja
  box(xp0, xp1, base + hp - 0.05, base + hp, zN + 0.02, zN + 0.06, blanco);
  const alero = box(xp0 - 0.5 * M, xp1 + 0.5 * M, base + hp + 0.55 * M, base + hp + 0.58 * M, zN - 0.75 * M, zN, new THREE.MeshStandardMaterial({ color: 0x9ea5aa, metalness: 0.5, roughness: 0.5 }));
  alero.rotation.x = -0.1;
  for (const x of [xp0 - 0.3 * M, xp1 + 0.3 * M]) box(x - 0.02, x + 0.02, base + hp + 0.2 * M, base + hp + 0.55 * M, zN - 0.5 * M, zN, metal);   // ménsulas
  // piso de arriba: block de cara partida pintado GRIS (fotos 21-nov, ya intervenido) sobre la parte de la rampa
  const w = W, xc = xE - w / 2, block = cuadros("#9a9fa3", "#8e9397", [Math.round(h / 0.4), Math.round(piso2 / 0.4)]);
  box(xE - w, xE, yb, yb + piso2, zN, zS, block);
  box(xE - w - 0.02, xE + 0.02, yb + piso2, yb + piso2 + 0.1, zN - 0.02, zS + 0.02, new THREE.MeshStandardMaterial({ color: 0x8a8f93, roughness: 0.95 }));
  const celosia = new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 0.4, roughness: 0.45 });
  const zd = (d) => zN + d * h;   // d: fracción desde el norte
  const huecoE = (mat, an, alto, desde, d) => box(xE, xE + 0.08, yb + desde * M, yb + (desde + alto) * M, zd(d) - (an * M) / 2, zd(d) + (an * M) / 2, mat);
  if (!editable("Bodega")) {   // puertas y ventanas fijas (si la bodega tiene sus caras guardadas, salen de ahí)
    for (const [d, an] of [[0.91, 1.4], [0.5, 1.3], [0.29, 1.2], [0.09, 1.1]]) huecoE(celosia, an, 1.2, 0.9, d);
    huecoE(new THREE.MeshStandardMaterial({ color: 0xcfd2d4 }), 1.1, 2.25, 0, dPuerta); const pu = huecoE(new THREE.MeshStandardMaterial({ color: 0x2f3438 }), 0.9, 2.15, 0, dPuerta); pu.position.x += 0.02;
    box(xE, xE + 0.35 * M, yRampa - 0.2 * M, yb, zd(dPuerta) - 0.6 * M, zd(dPuerta) + 0.6 * M, new THREE.MeshStandardMaterial({ color: 0xbdbab3, roughness: 0.95 }));   // umbral
    box(xc - 0.12 * w - 0.85 * M, xc - 0.12 * w + 0.85 * M, yb + 0.9 * M, yb + 2.0 * M, zN - 0.06, zN, celosia);   // ventana del norte
  }
  return g;
}

// Rótulos de nivel ("N 871.92") sobre la plataforma más grande de cada nivel, y en las rampas
function rotulosNivel() {
  const porNivel = new Map();
  for (const p of E.niveles.planas) { const area = (p.c.x1 - p.c.x0) * (p.c.y1 - p.c.y0), o = porNivel.get(p.n); if (!o || area > o.area) porNivel.set(p.n, { p, area }); }
  const poner = (texto, x, y, n) => { const s = etiqueta(texto, "#24435e"); s.scale.set(17, 2.1, 1); const v = aEscena(x, y); s.position.set(v.x, EXAGERA * n * M + 3, v.z); E.edificios.add(s); };
  for (const [n, { p }] of porNivel) poner(`N ${(BASE_N + n).toFixed(2)}`, (p.c.x0 + p.c.x1) / 2, p.c.y0 + 18, n);
  for (const r of E.niveles.rampas) {
    if (r.sinRotulo) continue;
    const sube = r.n[1] - r.n[0];
    if (Math.abs(sube) > 0.3) poner(`Rampa ${Math.abs(sube).toFixed(1)} m`, (r.c.x0 + r.c.x1) / 2, (r.c.y0 + r.c.y1) / 2, Math.max(...r.n));
  }
}

// Pared dibujada a mano: block, lámina (con murito) o ventanal (murito + vidrio), con su alto y grueso
const MAT_AMARILLO = new THREE.MeshStandardMaterial({ color: 0xe0c46c, roughness: 0.9 });
const MAT_VIDRIO = new THREE.MeshStandardMaterial({ color: 0x9fd0ee, transparent: true, opacity: 0.38, metalness: 0.2, roughness: 0.1, depthWrite: false });
const enCafe = (x, y) => { const p = PLANTAS[0]; return x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1; };
const esCafe = (e) => { if (pisoDe(e) !== "arriba") return false; const q = e.trazo ? puntas(e.trazo) : esquinas(e); return enCafe(q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length); };
function paredDibujada(e, areas) {
  const { a, b, L, solidos, huecos } = tramosPared(e), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const g = new THREE.Group(); g.userData.elemento = e.id; if (L < 1) return g;
  // El piso puede cambiar a lo largo de la pared (rampa, escalón): arranca desde lo más bajo para no flotar, y el alto se mide desde lo más alto
  const pisos = [0, 0.25, 0.5, 0.75, 1].map((t) => E.altura(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) * M);
  const base = Math.min(...pisos), alto0 = Math.max(...pisos) - base;
  // pegada a la bodega y con alto automático: sube hasta la losa de la bodega
  const bod = areas.find((q) => q.es_receso), cb = bod && caja(bod), cerca = 5;
  const enBodega = !esCafe(e) && cb && mx > cb.x0 - cerca && mx < cb.x1 + cerca && my > cb.y0 - cerca && my < cb.y1 + cerca;
  const mat = e.material || "block";
  if (mat === "caseta") {   // la caseta ya está dibujada (fotos): aquí van solo sus puertas y ventanas, por los dos lados de la cara
    const marco = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.6, roughness: 0.4 }), hoja = new THREE.MeshStandardMaterial({ color: 0x2f3438, roughness: 0.5 }),
      vidrio = new THREE.MeshStandardMaterial({ color: 0x23282d, roughness: 0.3, metalness: 0.4 });
    // estado de cada una: ya está (normal), "abierto" (hueco hecho, sin puerta todavía), "falta" (por abrir) o "quitar" (no va)
    const fantasma = (c, o = 0.45) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false });
    const mFalta = fantasma(0x2f80c8, 0.55), mQuitar = fantasma(0xd0342c), mVano = new THREE.MeshStandardMaterial({ color: 0x0e1012, roughness: 1 });
    for (const h of tramosPared(e).huecos) {
      const puerta = h.t === "puerta", d = h.d ?? (puerta ? 0 : 1), alto = h.h ?? (puerta ? 2.1 : 1), L2 = (h.s1 - h.s0) * ESC, x = ((h.s0 + h.s1) / 2 - L / 2) * ESC;
      for (const lado of [-1, 1]) {
        if (!h.e || h.e === "abierto") { const fr = new THREE.Mesh(new THREE.BoxGeometry(L2 + 0.12, alto * M + 0.12, 0.06), marco); fr.position.set(x, (d + alto / 2) * M, lado * 0.15); fr.userData.hueco = h.k; g.add(fr); }
        const mat = h.e === "falta" ? mFalta : h.e === "quitar" ? mQuitar : h.e === "abierto" ? mVano : puerta ? hoja : vidrio;
        const p = new THREE.Mesh(new THREE.BoxGeometry(L2, alto * M, h.e === "falta" || h.e === "quitar" ? 0.3 : 0.06), mat); p.position.set(x, (d + alto / 2) * M, lado * 0.19); p.userData.hueco = h.k; g.add(p);
      }
    }
    // se mide desde el piso del CENTRO de la caseta (el mismo que usa su dibujo), no desde el borde: la cara puede estar
    // junto a un piso más alto (la bodega junto al café) o sobre un talud
    const clave = (e.nombre || "").split(" · ")[0];
    if (CUERPO_CARAS.has(clave)) {   // la pared misma: blanca con franja naranja abajo (0–0.45 naranja, raya blanca, 0.57–0.95 naranja)
      const alto = +e.alto || 3, gr = gruesoPared(e) * M, blanco = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.85 }), naranja = new THREE.MeshStandardMaterial({ color: 0xe0662e, roughness: 0.8 });
      const trozo = (s0, s1, d, h, mat, g2 = gr) => { if (s1 - s0 < 0.2 || h <= 0) return;
        const m = new THREE.Mesh(new THREE.BoxGeometry((s1 - s0) * ESC + (s0 <= 0 || s1 >= L ? gr : 0), h * M, g2), mat);
        m.position.set(((s0 + s1) / 2 - L / 2) * ESC, (d + h / 2) * M, 0); m.castShadow = m.receiveShadow = true; g.add(m); };
      const capas = (s0, s1, d0, d1) => {   // de d0 a d1 m: la franja donde toca, blanco en lo demás
        for (const [a0, a1, mt] of [[0, 0.45, naranja], [0.45, 0.57, blanco], [0.57, 0.95, naranja], [0.95, alto, blanco]]) {
          const x0 = Math.max(a0, d0), x1 = Math.min(a1, d1); if (x1 > x0) trozo(s0, s1, x0, x1 - x0, mt, mt === naranja ? gr + 0.06 : gr); } };
      for (const [s0, s1] of solidos) capas(s0, s1, 0, alto);
      for (const h of huecos) { if (h.e === "falta") { capas(h.s0, h.s1, 0, alto); continue; }
        const d = h.d ?? (h.t === "puerta" ? 0 : 1), hh = h.h ?? (h.t === "puerta" ? 2.1 : 1); capas(h.s0, h.s1, 0, d); capas(h.s0, h.s1, d + hh, alto); }
    }
    const ctr = E.centrosCaseta?.get(clave), baseC = ctr ? E.altura(ctr[0], ctr[1]) * M : base;
    const p = aEscena(mx, my); g.position.set(p.x, baseC, p.z); g.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    return g;
  }
  const altoM = +e.alto ? alto0 / M + +e.alto
    : enBodega ? Math.max(3 * M, ARRIBA * EXAGERA * M - E.altura((cb.x0 + cb.x1) / 2, (cb.y0 + cb.y1) / 2) * M) / M + (E.altura((cb.x0 + cb.x1) / 2, (cb.y0 + cb.y1) / 2) * M - base) / M
    : alto0 / M + (esCafe(e) ? 2.6 : mat === "lamina" ? ALTO_LAMINA : altoMuroEn(areas, mx, my) || 3);
  const grueso = gruesoPared(e) * M, falta = e.estado === "falta", proceso = e.estado === "en_proceso";
  // un pedazo de pared entre s0 y s1 (unidades del mapa desde la punta a), de "desde" a "desde + alto" (metros)
  const trozo = (s0, s1, desde, alto, material, gr = grueso) => {
    if (s1 - s0 < 0.2 || alto <= 0) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry((s1 - s0) * ESC + (s0 <= 0 || s1 >= L ? grueso / 2 : 0), alto * M, gr), material);
    m.position.set(((s0 + s1) / 2 - L / 2) * ESC, (desde + alto / 2) * M, 0);
    m.castShadow = material !== MAT.falta && material !== MAT_VIDRIO; m.receiveShadow = true; g.add(m); return m;
  };
  const marca = (m, parte) => { if (m) m.userData.parte = parte; };
  const tope = altoM, MITAD = altoM * 0.5, macizo = falta ? MAT.falta : proceso ? MAT.en_proceso : enBodega && !+e.alto ? MAT_AMARILLO : MAT.existe;   // la pared de abajo de la bodega está pintada de amarillo (foto)
  // en construcción: lo de abajo lleno y lo de arriba transparente, pero completa, para que se vea cómo queda (con sus puertas)
  const relleno = (s0, s1, d, alto) => { if (alto <= 0) return; if (!proceso) return void trozo(s0, s1, d, alto, macizo);
    const t = d + alto; if (d < MITAD) trozo(s0, s1, d, Math.min(t, MITAD) - d, macizo); if (t > MITAD) trozo(s0, s1, Math.max(d, MITAD), t - Math.max(d, MITAD), MAT.falta); };
  for (const [s0, s1] of solidos) {
    if (falta || proceso || mat === "block" || mat === "tablaroca" || mat === "densglass") relleno(s0, s1, 0, tope);
    else if (mat === "lamina") {   // murito abajo y lámina arriba; "quita" dice cuál ya se quitó
      if (e.quita !== "murito") marca(trozo(s0, s1, 0, MURITO, MAT_MURITO, grueso * 1.4), "murito");
      if (e.quita !== "lamina") marca(e.quita === "murito" ? trozo(s0, s1, 0, altoM, MAT_LAMINA, grueso * 0.6) : trozo(s0, s1, MURITO, altoM - MURITO, MAT_LAMINA, grueso * 0.6), "lamina"); }
    else { const ant = Math.min(0.9, altoM / 2); trozo(s0, s1, 0, ant, MAT.existe); trozo(s0, s1, ant, altoM - ant, MAT_VIDRIO, grueso * 0.5); }
  }
  // huecos: la puerta deja el paso libre hasta 2.1 m; la ventana lleva antepecho de 0.9 m, vidrio y dintel (o su repisa "d" y su alto "h", si se guardaron)
  const VIDRIO_NUEVO = new THREE.MeshStandardMaterial({ color: 0x8fc4e6, transparent: true, opacity: 0.22, depthWrite: false });
  for (const h of huecos) {
    if (h.e === "falta" || h.e === "quitar") {   // por abrir / se quita: marca transparente encima de la pared (que sigue entera o con su hueco)
      const m = new THREE.Mesh(new THREE.BoxGeometry((h.s1 - h.s0) * ESC, (h.h ?? 2.1) * M, grueso * 1.3), new THREE.MeshBasicMaterial({ color: h.e === "falta" ? 0x2f80c8 : 0xd0342c, transparent: true, opacity: h.e === "falta" ? 0.55 : 0.45, depthWrite: false }));
      m.position.set(((h.s0 + h.s1) / 2 - L / 2) * ESC, ((h.d ?? 0) + (h.h ?? 2.1) / 2) * M, 0); m.userData.hueco = h.k; g.add(m);
      if (h.e === "falta") continue;
    }
    const vent = h.t === "ventana", abajo = vent ? (h.d != null && h.h != null ? +h.d : 0.9) : +(h.d ?? 0), dintel = Math.min(h.h != null && (h.d != null || !vent) ? abajo + +h.h : 2.1, tope - 0.1);
    relleno(h.s0, h.s1, dintel, tope - dintel);
    if (abajo > 0) relleno(h.s0, h.s1, 0, Math.min(abajo, dintel));
    if (vent) { const m = trozo(h.s0, h.s1, abajo, dintel - abajo, falta || proceso ? VIDRIO_NUEVO : MAT_VIDRIO, grueso * 0.3); if (m && falta) m.castShadow = false; }
  }
  const p = aEscena(mx, my); g.position.set(p.x, base, p.z); g.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  return g;
}

// Casetas existentes con sus caras guardadas como paredes "caseta": las puertas y ventanas salen de ahí (se editan en la app)
const editable = (clave) => E.caras?.has(clave);
// casetas que son SOLO sus 4 paredes (cada pared se elige, se pinta y lleva sus puertas y ventanas); las demás aún tienen su dibujo de fotos
const CUERPO_CARAS = new Set(["Oficina supervisor"]);
function ponerEdificios(areas, elementos = [], piezas = {}) {
  E.edificios.clear(); E.areas = areas;
  E.caras = new Set(elementos.filter((e) => e.material === "caseta" && e.nombre).map((e) => e.nombre.split(" · ")[0]));
  // centro de cada caseta (promedio de las puntas de sus caras): de ahí se mide el piso de sus puertas y ventanas
  E.centrosCaseta = new Map(); E.cajasCuerpo = [];
  for (const ed of E.caras) {
    const pts = elementos.filter((e) => e.material === "caseta" && (e.nombre || "").split(" · ")[0] === ed).flatMap((e) => puntas(e.trazo));
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    E.centrosCaseta.set(ed, [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]);
    if (CUERPO_CARAS.has(ed)) (E.cajasCuerpo ||= []).push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  }
  ponerParedes(areas, piezas);
  ponerGradas(piezas);
  const eRampa = estadoRampa(RAMPA_CHERY, piezas);
  if (eRampa === "falta" || eRampa === "en_proceso") E.edificios.add(losaRampa(RAMPA_CHERY, MAT[eRampa].clone()));
  for (const a of areas) {
    if (esZona(a)) continue;   // zona para ubicar gente: no lleva edificio ni techo
    const c = caja(a), base = E.altura((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2) * M;
    if (a.es_receso) { E.edificios.add(bodega(a, base)); continue; }
    if (/^taller$/i.test(a.nombre || "")) { E.edificios.add(estructuraTaller(base)); continue; }
    if (/supervisor/i.test(a.nombre || "")) { E.edificios.add(supervisor(base)); continue; }
    if (/lavado/i.test(a.nombre || "")) { E.edificios.add(lavado(base)); continue; }
    if (/sucursal/i.test(a.nombre || "") && a.estado === "existe") { E.edificios.add(oficinaExistente()); continue; }
    if (/comedor/i.test(a.nombre || "") || (c.y1 < 110 && c.x0 > 700)) continue;   // la fila norte (comedor, eléctrico, compresor, repuestos, lockers, baños) se dibuja aparte
    if (/marca 3/i.test(a.nombre || "")) continue;   // las oficinas Marca 3 van debajo del techo GWM que ya existe (sus paredes son elementos)
    const bajoTechoExistente = TECHO_EXISTENTE.some((t) => { const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2; return cx > t.x0 && cx < t.x1 && cy > t.y0 && cy < t.y1; });
    if (ALTO_MURO[a.tipo] && !bajoTechoExistente) { const t = techo(a, base, ALTO_MURO[a.tipo] * M * (a.estado === "en_proceso" ? 0.5 : 1)); t.userData.techo = true; E.edificios.add(t); }
  }
  E.edificios.add(techoExistente());
  E.edificios.add(techosOeste());
  E.edificios.add(zonaBoulevard(), portonTaller());
  E.edificios.add(galeras(E.altura(1100, 850) * M));
  ponerJardineras(piezas);
  rotulosNivel();
  // Elementos agregados (gradas, jardineras, baños…)
  const terreno = E.altura;
  for (const e of elementos) {
    // lo que va en la planta alta de la bodega se para en ese piso, no en el de abajo
    E.altura = esCafe(e) ? () => ARRIBA * EXAGERA : terreno;
    // paredes: sobre una caseta hecha por fotos, las que ya existen las representa la caseta; las caras de caseta (puertas y
    // ventanas) y lo que falta o está en proceso sí se dibujan, para que se vea igual que en 2D
    if (e.trazo) { const [[ax, ay], [bx, by]] = puntas(e.trazo); if (e.material === "caseta" || e.estado !== "existe" || !enSupervisor((ax + bx) / 2, (ay + by) / 2)) E.edificios.add(paredDibujada(e, areas)); continue; }
    if (e.tipo === "techo" && !e.forma) { E.edificios.add(techoElemento(e)); continue; }
    E.edificios.add(figura3d(e));
  }
  E.altura = terreno;
  E.edificios.add(mueblesDWG(areas));
  // Árboles del boulevard (a nivel de calle)
  const tronco = new THREE.MeshLambertMaterial({ color: 0x7a5a3a }), copa = new THREE.MeshLambertMaterial({ color: 0x5f8f3e }), yc = CALLE * M;
  for (let i = 0; i < 12; i++) {
    const p = aEscena(45, 120 + i * 112), t = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 4), tronco);
    t.position.set(p.x, yc + 2, p.z); const c = new THREE.Mesh(new THREE.SphereGeometry(3.2 + (i % 3) * 0.5, 10, 8), copa);
    c.position.set(p.x, yc + 6, p.z); c.castShadow = true; t.castShadow = true; E.edificios.add(t, c);
  }
  E.edificios.add(rielTaller());
  partirLargos();
  prepararColores();
}

// ---------- Muebles de la planta final del arquitecto (DWG 19-nov) ----------
// Escritorios, mesas, sillas, sofás, inodoros, lavamanos, urinarios, carros y árboles, cada uno con sus medidas reales.
// Si el área donde están está por construir van en azul transparente (como las paredes que faltan); en proceso, ocre.
const COLORES_CARRO = [0xf2f3f4, 0x9aa1a8, 0x2b2f33, 0xb3261e, 0xc8ccd0, 0x1f3d6b];
function mueblesDWG(areas) {
  const g = new THREE.Group(), partes = new Map(); g.userData.muebles = true;
  const zonas = areas.filter((a) => !a.es_receso && (a.nombre || "").trim()).map((a) => { const c = caja(a); return { e: a.estado || "existe", n: a.nombre || "", ...c, s: (c.x1 - c.x0) * (c.y1 - c.y0) }; }).sort((p, q) => p.s - q.s);
  const zonaEn = (x, y) => zonas.find((z) => x > z.x0 && x < z.x1 && y > z.y0 && y < z.y1) || { e: "existe", n: "" };
  const TALLER = /taller|bodega|repuesto|lavado|bah[ií]a|electric|mantenim/i;   // ahí los muebles genéricos son de taller
  const MATS = {};
  const mat = (clave, estado) => {
    const k = estado === "falta" ? "falta" : estado === "en_proceso" ? "proceso" : clave;
    if (!MATS[k]) MATS[k] = k === "falta" ? new THREE.MeshStandardMaterial({ color: 0x3f86e0, transparent: true, opacity: 0.32, depthWrite: false })
      : k === "proceso" ? new THREE.MeshStandardMaterial({ color: 0xc98a2c, transparent: true, opacity: 0.6 })
      : clave.startsWith("carro") ? new THREE.MeshStandardMaterial({ color: COLORES_CARRO[+clave.slice(5)] ?? 0xc8ccd0, roughness: 0.35, metalness: 0.55 })
      : new THREE.MeshStandardMaterial({ color: { madera: 0xb08a5e, tablero: 0xe9e6df, oscuro: 0x2f3337, tela: 0x5d6873, loza: 0xf4f4f2, vidrio: 0x24313d, llanta: 0x161718, tronco: 0x7a5a3a, copa: 0x5f8f3e, maceta: 0xa65a3a, panel: 0x8f9aa6, granito: 0x3b3f44, metal: 0x9aa3ab }[clave] ?? 0xcccccc, roughness: clave === "loza" ? 0.25 : 0.75, metalness: clave === "metal" ? 0.5 : 0 });
    MATS[k].userData.sinColor = true;   // los muebles del plano no se pintan a mano
    return MATS[k];
  };
  const S = M;   // metros → escena
  // pieza: caja de (w, h, d) metros con centro local (x, y, z) metros; el objeto gira ang y va en (cx, base, cz)
  const pieza = (m, geo, x, y, z, ang, cx, base, cz) => {
    const mtx = new THREE.Matrix4().makeTranslation(x * S, y * S, z * S).premultiply(new THREE.Matrix4().makeRotationY(ang)).premultiply(new THREE.Matrix4().makeTranslation(cx, base, cz));
    const gg = geo.clone().applyMatrix4(mtx); (partes.get(m) || partes.set(m, []).get(m)).push(gg);
  };
  const B = (w, h, d) => new THREE.BoxGeometry(Math.max(0.01, w) * S, Math.max(0.01, h) * S, Math.max(0.01, d) * S);
  let nCarro = 0;
  for (const [t, x, y, L, W, gdeg] of DWG.objetos) {
    const z = zonaEn(x, y), e = z.e, taller = TALLER.test(z.n), p = aEscena(x, y), ang = -gdeg * Math.PI / 180;
    const arriba = x > PLANTAS[0].x0 && x < PLANTAS[0].x1 && y > PLANTAS[0].y0 && y < PLANTAS[0].y1;
    const base = (arriba ? ARRIBA * EXAGERA : E.altura(x, y)) * M;
    const P = (m, w, h, d, lx, ly, lz) => pieza(mat(m, e), B(w, h, d), lx, ly, lz, ang, p.x, base, p.z);
    if ((t === "escritorio" || t === "mesa") && taller) {   // banco de trabajo: lámina de acero, marco oscuro y repisa abajo
      P("metal", L, 0.05, W, 0, 0.88, 0); P("oscuro", L * 0.96, 0.03, W * 0.9, 0, 0.2, 0);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P("oscuro", 0.06, 0.86, 0.06, sx * (L / 2 - 0.06), 0.43, sz * (W / 2 - 0.06));
    } else if (t === "estacion") {   // banco de escritorios (asesores): cubierta corrida, divisiones bajas y patas de panel
      const largo = L >= W, Lx = largo ? L : W, Wz = largo ? W : L, rot = largo ? 0 : Math.PI / 2;
      const Q = (m, w, h, d, lx, ly, lz) => pieza(mat(m, e), B(w, h, d), lx, ly, lz, ang + rot, p.x, base, p.z);
      Q("madera", Lx, 0.04, Wz, 0, 0.74, 0); Q("panel", Lx * 0.98, 0.38, 0.03, 0, 0.95, 0);
      const n = Math.max(1, Math.round(Lx / 1.6));
      for (let k = 0; k <= n; k++) { const xx = -Lx / 2 + 0.03 + ((Lx - 0.06) * k) / n; Q("oscuro", 0.04, 0.72, Wz * 0.92, xx, 0.36, 0); if (k > 0 && k < n) Q("panel", 0.03, 0.3, Wz * 0.9, xx, 0.91, 0); }
    } else if (t === "mesa_redonda") {   // mesa de reuniones redonda: cubierta y pedestal
      const d = Math.max(L, W);
      pieza(mat("madera", e), new THREE.CylinderGeometry(d / 2 * S, d / 2 * S, 0.04 * S, 28), 0, 0.74, 0, ang, p.x, base, p.z);
      pieza(mat("oscuro", e), new THREE.CylinderGeometry(0.06 * S, 0.06 * S, 0.72 * S, 10), 0, 0.36, 0, ang, p.x, base, p.z);
      pieza(mat("oscuro", e), new THREE.CylinderGeometry(0.3 * S, 0.3 * S, 0.03 * S, 18), 0, 0.015, 0, ang, p.x, base, p.z);
    } else if (t === "mesita") {   // mesita de centro / esquinera
      P("madera", L, 0.04, W, 0, 0.44, 0); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P("oscuro", 0.04, 0.42, 0.04, sx * (L / 2 - 0.04), 0.21, sz * (W / 2 - 0.04));
    } else if (t === "mueble_fijo") {   // mueble de cocineta / barra: gabinetes abajo y cubierta de granito
      P("tablero", L, 0.84, W * 0.94, 0, 0.42, 0); P("granito", L, 0.04, W, 0, 0.88, 0);
      P("tablero", L, 0.7, Math.min(W, 0.35), 0, 1.85, -(W - Math.min(W, 0.35)) / 2);   // gabinetes de arriba
    } else if (t === "fregadero") {   // lavatrastos de acero metido en la cubierta
      P("metal", L, 0.03, W, 0, 0.905, 0); P("oscuro", L * 0.8, 0.02, W * 0.7, 0, 0.92, 0); P("metal", 0.03, 0.3, 0.03, 0, 1.05, -W / 2 + 0.05);
    } else if (t === "estante") {   // estante metálico
      for (const h of [0.15, 0.6, 1.05, 1.5, 1.95]) P("metal", L, 0.03, W, 0, h, 0);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P("oscuro", 0.04, 2.0, 0.04, sx * (L / 2 - 0.02), 1.0, sz * (W / 2 - 0.02));
    } else if (t === "planta") {   // maceta con planta
      P("maceta", 0.42, 0.45, 0.42, 0, 0.225, 0); P("copa", 0.75, 0.6, 0.75, 0, 0.8, 0); P("copa", 0.5, 0.45, 0.5, 0, 1.2, 0);
    } else if (t === "silla" && taller) {   // banco alto de taller
      P("metal", 0.36, 0.05, 0.36, 0, 0.66, 0); P("oscuro", 0.05, 0.64, 0.05, 0, 0.32, 0); P("oscuro", 0.4, 0.03, 0.05, 0, 0.02, 0); P("oscuro", 0.05, 0.03, 0.4, 0, 0.02, 0);
    } else if (t === "escritorio" || t === "mesa") {
      const alto = t === "mesa" && Math.min(L, W) > 1.2 ? 0.76 : 0.75;
      P(t === "escritorio" ? "madera" : "tablero", L, 0.04, W, 0, alto - 0.02, 0);
      if (t === "escritorio") { for (const s of [-1, 1]) P("oscuro", 0.04, alto - 0.04, W * 0.9, s * (L / 2 - 0.03), (alto - 0.04) / 2, 0); P("oscuro", L - 0.1, 0.35, 0.02, 0, alto - 0.25, -W / 2 + 0.06); }
      else for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P("metal", 0.05, alto - 0.04, 0.05, sx * (L / 2 - 0.08), (alto - 0.04) / 2, sz * (W / 2 - 0.08));
    } else if (t === "silla") {
      const s = Math.min(0.5, Math.max(0.42, Math.min(L, W)));
      P("tela", s, 0.07, s, 0, 0.45, 0); P("tela", s, 0.42, 0.06, 0, 0.7, -s / 2 + 0.03); P("metal", 0.05, 0.42, 0.05, 0, 0.21, 0); P("metal", s * 0.9, 0.03, 0.06, 0, 0.03, 0); P("metal", 0.06, 0.03, s * 0.9, 0, 0.03, 0);
    } else if (t === "sofa") {
      P("tela", L, 0.42, W, 0, 0.21, 0); P("tela", L, 0.42, W * 0.22, 0, 0.63, -W / 2 + W * 0.11); for (const s of [-1, 1]) P("tela", L * 0.1, 0.22, W, s * (L / 2 - L * 0.05), 0.53, 0);
    } else if (t === "inodoro") {
      const w = Math.min(L, W), d = Math.max(L, W); P("loza", w * 0.8, 0.4, d * 0.65, 0, 0.2, d * 0.1); P("loza", w * 0.9, 0.35, d * 0.25, 0, 0.6, -d * 0.35);
    } else if (t === "lavamanos") {
      P("loza", L, 0.06, W, 0, 0.84, 0); P("loza", L * 0.3, 0.8, W * 0.3, 0, 0.4, -W * 0.2);
    } else if (t === "urinario") {
      P("loza", Math.min(L, 0.4), 0.6, Math.min(W, 0.35), 0, 0.75, 0);
    } else if (t === "carro") {
      const k = "carro" + (nCarro++ % COLORES_CARRO.length);
      P(k, L, 0.62, W, 0, 0.52, 0); P(k, L * 0.52, 0.5, W * 0.88, -L * 0.04, 1.06, 0); P("vidrio", L * 0.5, 0.42, W * 0.9, -L * 0.04, 1.06, 0);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P("llanta", 0.62, 0.62, 0.22, sx * L * 0.32, 0.31, sz * (W / 2 - 0.1));
    } else if (t === "arbol") {
      P("tronco", 0.25, 2.2, 0.25, 0, 1.1, 0); P("copa", L * 0.8, L * 0.55, L * 0.8, 0, 2.2 + L * 0.27, 0);
    }
  }
  for (const [m, geos] of partes) { const mesh = new THREE.Mesh(mergeGeometries(geos), m); mesh.castShadow = !m.transparent; mesh.receiveShadow = true; mesh.userData.dwg = true; g.add(mesh); }
  g.userData.muebles = true; return g;
}

// Riel negro nuevo por dentro de la pared oeste del taller (fotos 24-nov): tubo cuadrado negro a ~3 m, separado ~0.6 m de la
// pared, con ménsulas diagonales a la pared cada ~3.4 m; arranca en el cuarto del supervisor y sigue hacia el sur.
function rielTaller() {
  const g = new THREE.Group(), negro = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, metalness: 0.5, roughness: 0.5 });
  const X0 = 936, SEP = 0.6 / 0.056, Y0 = 262, Y1 = 690, H = 3.0, base = E.altura(960, 450) * M, k = M;
  const xr = X0 + SEP, a = aEscena(xr, Y0), b = aEscena(xr, Y1);
  const tubo = new THREE.Mesh(new THREE.BoxGeometry(0.1 * k, 0.1 * k, Math.abs(b.z - a.z)), negro);
  tubo.position.set(a.x, base + H * k, (a.z + b.z) / 2); tubo.castShadow = true; g.add(tubo);
  for (let y = Y0 + 8; y < Y1; y += 3.4 / 0.056) {
    const p0 = aEscena(X0 + 0.5, y), p1 = aEscena(xr, y), dx = p1.x - p0.x, dy = 0.6 * k, L = Math.hypot(dx, dy);
    const m = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06 * k, 0.06 * k), negro);
    m.position.set((p0.x + p1.x) / 2, base + (H - 0.3) * k, p0.z); m.rotation.z = Math.atan2(dy, dx); g.add(m);   // diagonal de la pared al tubo
    const h = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(dx), 0.08 * k, 0.08 * k), negro); h.position.set((p0.x + p1.x) / 2, base + H * k, p0.z); g.add(h);   // brazo recto
  }
  g.traverse((o) => { if (o.isMesh) { o.material = negro; } });
  negro.userData = { clave: "riel-taller", nombre: "Riel negro del taller", color0: "#1c1d1f" };
  return g;
}

// Paredes, láminas, bandas de azulejo, vigas… dibujadas de un tirón se parten en paños (en cada columna, o cada ~5 m si no
// hay columnas) para poder elegir, pintar o quitar un paño solo. La textura sigue igual: se ajustan las coordenadas UV.
function partirLargos() {
  const LARGO = 8 * M, PANO = 5 * M, CERCA = 1.2 * M;
  E.edificios.updateWorldMatrix(true, true);
  const cols = [];   // centros (x, z) de columnas: del plano y de lo dibujado (cajas delgadas y altas)
  PIEZAS.forEach(([clase, cx, cy]) => { if (clase === "columna") { const v = aEscena(cx, cy); cols.push([v.x, v.z]); } });
  const bx = new THREE.Box3(), sz = new THREE.Vector3(), cc = new THREE.Vector3(), lista = [];
  E.edificios.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    let g = o; while (g && !g.userData.elemento) g = g.parent; if (g) return;   // lo agregado en la app ya va por pieza
    bx.setFromObject(o).getSize(sz); bx.getCenter(cc);
    if (sz.x < 1.2 * M && sz.z < 1.2 * M && sz.y > 2.2 * M) cols.push([cc.x, cc.z]);
    const gp = o.geometry?.parameters;
    if (o.geometry?.type === "BoxGeometry" && o.rotation.x === 0 && o.rotation.y === 0 && o.rotation.z === 0 && o.scale.x === 1 && o.scale.z === 1
      && Math.max(gp.width, gp.depth) > LARGO && Math.min(gp.width, gp.depth) < 1.5 * M && !o.userData.techo) lista.push(o);
  });
  for (const o of lista) {
    const { width: W, height: H, depth: D } = o.geometry.parameters, enX = W >= D, L = enX ? W : D;
    const pa = o.parent, q = new THREE.Quaternion(); pa.getWorldQuaternion(q); if (Math.abs(q.w) < 0.9999) continue;   // solo sin girar
    const po = new THREE.Vector3(); pa.getWorldPosition(po);
    const p = o.position, ini = (enX ? p.x : p.z) - L / 2, fin = ini + L, otro = (enX ? p.z + po.z : p.x + po.x), dx = enX ? po.x : po.z;
    let cortes = cols.filter(([x, z]) => Math.abs((enX ? z : x) - otro) < CERCA).map(([x, z]) => (enX ? x : z) - dx).filter((t) => t > ini + 1.5 * M && t < fin - 1.5 * M).sort((a, b) => a - b);
    cortes = cortes.filter((t, k) => k === 0 || t - cortes[k - 1] > 1.5 * M);
    const tramos = []; let a0 = ini;
    for (const t of [...cortes, fin]) { const n = Math.max(1, Math.round((t - a0) / PANO)); for (let k = 1; k <= n; k++) tramos.push([a0 + ((t - a0) * (k - 1)) / n, a0 + ((t - a0) * k) / n]); a0 = t; }
    if (tramos.length < 2) continue;
    for (const [t0, t1] of tramos) {
      const l = t1 - t0, geo = new THREE.BoxGeometry(enX ? l : W, H, enX ? D : l), uv = geo.attributes.uv, nr = geo.attributes.normal;
      for (let k = 0; k < uv.count; k++) {   // misma textura que la pared entera: la u (o v) del paño es su parte del largo total
        const nx = nr.getX(k), ny = nr.getY(k), nz = nr.getZ(k);
        if (enX) { if (Math.abs(nx) > 0.5) continue; const crece = nz > -0.5; const u = uv.getX(k);
          uv.setX(k, crece ? (u * l + (t0 - ini)) / L : (u * l + (fin - t1)) / L); }
        else { if (Math.abs(nz) > 0.5) continue;
          if (Math.abs(nx) > 0.5) { const crece = nx < 0, u = uv.getX(k); uv.setX(k, crece ? (u * l + (t0 - ini)) / L : (u * l + (fin - t1)) / L); }
          else { const crece = ny < 0, v = uv.getY(k); uv.setY(k, crece ? (v * l + (t0 - ini)) / L : (v * l + (fin - t1)) / L); } }
      }
      const m = new THREE.Mesh(geo, o.material); m.position.copy(p); if (enX) m.position.x = (t0 + t1) / 2; else m.position.z = (t0 + t1) / 2;
      m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.userData = { ...o.userData }; o.parent.add(m);
    }
    o.parent.remove(o); o.geometry.dispose();
  }
}

// Dos esferas verdes en las puntas de la pared elegida y una línea entre ellas
const MAT_ASA = new THREE.MeshBasicMaterial({ color: 0x9fd400, depthTest: false });
const MAT_LINEA = new THREE.MeshBasicMaterial({ color: 0xc4ee4a, transparent: true, opacity: 0.8, depthTest: false });
const MAT_ASA_LADO = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
const MAT_ASA_CENTRO = new THREE.MeshBasicMaterial({ color: 0x16181a, depthTest: false });
// ab = [a, b] (pared: dos puntas) o { puntos, tipos, n } (figura: esquinas, lados y centro; las primeras n forman el contorno)
function ponerAsas(ab) {
  E.asas.children.forEach((o) => o.geometry?.dispose()); E.asas.clear();
  if (!ab) return;
  const lista = Array.isArray(ab) ? ab : ab.puntos, tipos = Array.isArray(ab) ? ab.map(() => "esquina") : ab.tipos;
  const pts = lista.map(([x, y]) => { const v = aEscena(x, y); v.y = E.altura(x, y) * M + 0.6; return v; });
  const c = tipos.at(-1) === "centro" ? pts.at(-1) : null;
  pts.forEach((v, i) => { const t = tipos[i], r = t === "esquina" ? 1.3 : t === "centro" ? 1.5 : 0.95;
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), t === "lado" ? MAT_ASA_LADO : t === "centro" ? MAT_ASA_CENTRO : MAT_ASA);
    // figura chiquita: las bolitas se separan del centro para poder agarrarlas
    const pos = v.clone(), min = c && t !== "centro" ? (t === "esquina" ? 3.4 : 2.4) : 0, dx = pos.x - (c?.x || 0), dz = pos.z - (c?.z || 0), d = Math.hypot(dx, dz);
    if (min && d < min) { if (d < 1e-6) pos.x = c.x + min; else { pos.x = c.x + (dx / d) * min; pos.z = c.z + (dz / d) * min; } }
    s.position.copy(pos); s.renderOrder = 10; s.userData.asa = i; s.userData.base = lista[i]; E.asas.add(s); });
  const n = Array.isArray(ab) ? 2 : ab.n, cerrado = !Array.isArray(ab);
  for (let i = 0; i < (cerrado ? n : 1); i++) {
    const a = pts[i], b = pts[(i + 1) % n], L = a.distanceTo(b); if (L < 0.1) continue;
    const l = new THREE.Mesh(new THREE.BoxGeometry(L, 0.25, 0.25), MAT_LINEA); l.position.copy(a).add(b).multiplyScalar(0.5);
    l.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); l.renderOrder = 9; E.asas.add(l);
  }
}

// Resalta en verde las piezas de un grupo (hover o seleccionada): paredes a su altura, lo demás como franja en el piso
function resaltar(capa, grupo, llave, color = 0x9fd400, opacidad = 0.8) {
  const k = grupo ? grupo.join(",") : "";
  if (E[llave] === k) return; E[llave] = k;
  capa.children.forEach((m) => { if (!m.userData.compartida) m.geometry?.dispose(); }); capa.clear();
  if (!grupo) return;
  // piezas que tienen su propio objeto en 3D (gradas): se resalta el objeto entero (escalones y pasamanos)
  const conObjeto = new Set();
  E.edificios.children.forEach((g) => {
    if (!g.userData.piezas?.some((i) => grupo.includes(i))) return;
    g.userData.piezas.forEach((i) => conObjeto.add(i));
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad * 0.6, depthWrite: false });
    g.updateWorldMatrix(true, true);
    g.traverse((o) => { if (!o.isMesh) return;
      const h = new THREE.Mesh(o.geometry, mat); h.userData.compartida = true; h.matrixAutoUpdate = false;
      h.matrix.copy(o.matrixWorld).multiply(new THREE.Matrix4().makeScale(1.04, 1.04, 1.04)); h.renderOrder = 5; capa.add(h); });
  });
  grupo = grupo.filter((i) => !conObjeto.has(i));
  if (!grupo.length) return;
  const r = rampaDe(grupo[0]);
  if (r) {   // la rampa se resalta entera, como una losa inclinada
    const nivel = r.c.x0 < RAMPA_CHERY.c.x1 && r.c.x1 > RAMPA_CHERY.c.x0 && r.c.y0 < RAMPA_CHERY.c.y1 && r.c.y1 > RAMPA_CHERY.c.y0 ? RAMPA_CHERY.n : [E.altura(r.c.x0, r.c.y0) / EXAGERA, E.altura(r.c.x1, r.c.y1) / EXAGERA];
    const m = losaRampa({ c: r.c, eje: r.eje, n: nivel }, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad * 0.7, depthWrite: false }), 0.12);
    m.renderOrder = 5; capa.add(m); return;
  }
  const items = [];
  for (const i of grupo) {
    const clase = PIEZAS[i][0], c = CAJAS[i], pared = ((clase === "muro" || clase === "columna") && !CHICAS.has(i)) || clase === "lamina";
    const alto = clase === "lamina" ? ALTO_LAMINA * M : pared ? (altoMuroEn(E.areas || [], (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2) || (clase === "columna" ? 4.5 : 1.1)) * M : 0.35;
    for (const [[x0, y0], [x1, y1]] of segmentos(i)) {
      const L = Math.hypot(x1 - x0, y1 - y0); if (L < 0.5) continue;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      items.push([mx, my, L * ESC + 0.5, pared ? 0.6 : 0.7, Math.atan2(y1 - y0, x1 - x0), E.altura(mx, my) * M + (pared ? 0 : 0.05), alto + (pared ? 0.15 : 0)]);
    }
  }
  if (!items.length) return;
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, depthWrite: false });
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, items.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eje = new THREE.Vector3(0, 1, 0);
  items.forEach(([x, y, largo, grueso, ang, base, alto], n) => {
    const p = aEscena(x, y); p.y = base + alto / 2; q.setFromAxisAngle(eje, -ang);
    im.setMatrixAt(n, m4.compose(p, q, new THREE.Vector3(largo, alto, grueso)));
  });
  im.renderOrder = 5; capa.add(im);
}

function etiqueta(texto, fondo = "rgba(255,255,255,.92)", tinta) {
  const W = 512, cv = document.createElement("canvas"), ctx = cv.getContext("2d"); cv.width = W; cv.height = 64;
  ctx.font = "800 32px Manrope, Arial, sans-serif";
  let t = texto; while (ctx.measureText(t).width > W - 40 && t.length > 4) t = t.slice(0, -2);
  if (t !== texto) t = t.trimEnd() + "…";
  const w = ctx.measureText(t).width + 28;
  ctx.fillStyle = fondo; ctx.beginPath(); ctx.roundRect((W - w) / 2, 8, w, 48, 12); ctx.fill();
  ctx.fillStyle = tinta || (fondo.startsWith("#") ? "#fff" : "#1d2125"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(t, W / 2, 33);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
  s.scale.set(14, 1.75, 1); s.position.y = 6.6; s.renderOrder = 10; s.userData.texto = texto; return s;
}

function figura(p) {
  const g = new THREE.Group(); g.userData.id = p.id;
  const ropa = new THREE.MeshStandardMaterial({ color: VERDE, roughness: 0.7 });
  const cuerpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 1.8, 4, 10), ropa); cuerpo.position.y = 1.8; cuerpo.castShadow = true;
  const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 10), new THREE.MeshStandardMaterial({ color: 0xc89b74 })); cabeza.position.y = 4; cabeza.castShadow = true;
  const casco = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.4 }));
  casco.position.y = 4.15;
  const aro = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.9, 24), new THREE.MeshBasicMaterial({ color: LIMA, side: THREE.DoubleSide }));
  aro.rotation.x = -Math.PI / 2; aro.position.y = 0.08; aro.visible = false;
  // Área tocable más grande que el muñequito
  const toque = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 6), new THREE.MeshBasicMaterial({ visible: false })); toque.position.y = 3;
  const et = etiqueta(p.nombre);
  g.add(cuerpo, cabeza, casco, aro, toque, et);
  Object.assign(g.userData, { ropa, aro, cuerpo, et });
  // tamaño real: ~1.75 m de alto según la escala del plano; el rótulo y el área para tocar se mantienen grandes
  g.scale.setScalar(ESCALA_P); toque.scale.setScalar(2.4); aro.scale.setScalar(1.6); ajustarEtiqueta(et);
  const pos = aEscena(p.x, p.y); pos.y = E.altura(p.x, p.y) * M; g.position.copy(pos); g.userData.destino = pos.clone();
  return g;
}

const ESCALA_P = (1.75 * (ESC / 0.056)) / 4.9;   // el muñequito mide 4.9 unidades sin escalar
function ajustarEtiqueta(et) { const k = 1.15 / ESCALA_P; et.scale.set(14 * k, 1.75 * k, 1); et.position.y = 5.2 + 1.2 * k; }

function ponerPersonas(personas) {
  const vistos = new Set();
  for (const p of personas) {
    vistos.add(p.id);
    let f = E.figuras.get(p.id);
    if (!f) { f = figura(p); E.figuras.set(p.id, f); E.gente.add(f); }
    f.userData.destino = aEscena(p.x, p.y); f.userData.destino.y = E.altura(p.x, p.y) * M;
    if (f.userData.et.userData.texto !== p.nombre) {   // cambió la actividad: nueva etiqueta
      f.remove(f.userData.et); f.userData.et.material.map.dispose(); f.userData.et.material.dispose();
      f.userData.et = etiqueta(p.nombre); ajustarEtiqueta(f.userData.et); f.add(f.userData.et);
    }
    f.userData.ropa.color.setHex(p.almuerzo ? 0x2f7fc4 : p.receso ? NARANJA : VERDE);
    f.userData.aro.visible = !!p.sel;
  }
  for (const [id, f] of E.figuras) if (!vistos.has(id)) { E.gente.remove(f); E.figuras.delete(id); }
}

// Sol, luna y luz según la hora real en la obra (se recalcula cada 30 s); la brújula sigue a la cámara
function ponerCielo() {
  const C = E.cielo, ahora = Date.now();
  const az = Math.atan2(E.camera.position.x - E.controls.target.x, E.camera.position.z - E.controls.target.z);   // hacia dónde mira la cámara
  C.brujula.querySelector("svg").style.transform = `rotate(${(az * 180) / Math.PI + NORTE_PLANO}deg)`;
  if (ahora - C.ultimo < 30000) return; C.ultimo = ahora;
  const f = new Date(), s = posSol(f), l = posLuna(f), amb = ambiente((s.alt * 180) / Math.PI), R = 330;
  const ds = direccion(s.alt, s.az), dl = direccion(l.alt, l.az);
  E.scene.background.setHex(amb.cielo); E.scene.fog.color.setHex(amb.cielo);
  C.hemi.intensity = amb.hemi; C.hemi.color.setHex(amb.dia > 0.2 ? 0xffffff : 0x8fa3c8);
  C.sol.color.setHex(amb.luzSol); C.sol.intensity = amb.fuerzaSol; C.sol.castShadow = s.alt > 0.02;
  C.sol.position.set(ds[0] * 200, Math.max(ds[1], 0.05) * 200, ds[2] * 200); C.sol.target.position.set(0, 0, 0);
  C.discoSol.visible = s.alt > -0.05; C.discoSol.position.set(ds[0] * R, ds[1] * R, ds[2] * R);
  const ilum = 1 - Math.abs(l.fase - 0.5) * 2;                   // 1 = luna llena
  C.discoLuna.visible = l.alt > -0.05; C.discoLuna.position.set(dl[0] * R, dl[1] * R, dl[2] * R);
  C.discoLuna.material.color.setHex(ilum > 0.15 ? 0xe8edf5 : 0x8d97a8);
  C.lunaLuz.intensity = l.alt > 0 && amb.dia < 0.5 ? 0.35 * ilum * (1 - amb.dia * 2) : 0; C.lunaLuz.position.set(dl[0] * 200, dl[1] * 200, dl[2] * 200);
  const h = C.brujula.querySelector(".hora-cielo"); if (h) h.textContent = (amb.dia > 0.3 ? "☀️ " : "🌙 ") + f.toLocaleTimeString("es-SV", { hour: "numeric", minute: "2-digit" });
}

function animar() {
  if (!E.renderer.domElement.isConnected) { E.corriendo = false; return; }
  requestAnimationFrame(animar);
  const dt = Math.min(0.05, E.reloj.getDelta()), t = E.reloj.elapsedTime;
  for (const f of E.figuras.values()) {
    const d = f.userData.destino, falta = d.clone().sub(f.position); falta.y = 0;
    const dist = falta.length();
    if (dist > 0.05) {
      const paso = Math.min(dist, 22 * dt); f.position.add(falta.normalize().multiplyScalar(paso)); f.position.y = hEscena(f.position.x, f.position.z);
      f.rotation.y = Math.atan2(falta.x, falta.z); f.userData.cuerpo.position.y = 1.8 + Math.abs(Math.sin(t * 14)) * 0.35;
    } else { f.userData.cuerpo.position.y = 1.8; f.position.y = d.y; }
  }
  // que la cámara no se vaya lejos del lote
  const tg = E.controls.target, bx = (ANCHO * ESC) / 2 + 10, bz = (ALTO * ESC) / 2 + 10;
  const cx = Math.max(-bx, Math.min(bx, tg.x)), cz = Math.max(-bz, Math.min(bz, tg.z));
  if (cx !== tg.x || cz !== tg.z) { E.camera.position.x += cx - tg.x; E.camera.position.z += cz - tg.z; tg.x = cx; tg.z = cz; }
  E.controls.update();
  ponerCielo();
  // la cámara nunca se mete bajo el piso: si baja de 1.5 m sobre el terreno, se queda ahí (y sigue pudiendo mirar hacia arriba)
  if (E.altura) { const c = E.camera.position, px = c.x / ESC + ANCHO / 2, py = c.z / ESC + ALTO / 2;
    const adentro = enSotano(px, py) && c.y < (ABAJO + SOTANO1.cielo - 0.2) * M;   // en el sótano: el piso es el de abajo y no se sale por el cielo
    const piso = adentro ? (ABAJO + 1.2) * M : E.altura(px, py) * M + 1.5 * M; if (c.y < piso) c.y = piso; }
  E.renderer.render(E.scene, E.camera);
}

// Pone la escena dentro del contenedor y la actualiza con los datos actuales
export function montar(contenedor, { dibujo = null, colores = null, svg, clave, areas, elementos, piezas, personas, handlers, editar = false, seleccion = null, asas = null, capas = null }) {
  if (!E) crear();
  E.handlers = handlers; E.dibujo = dibujo; E.colores = colores || {}; E.elementos = elementos;
  contenedor.appendChild(E.renderer.domElement); contenedor.appendChild(E.tip); contenedor.appendChild(E.cielo.brujula); E.tip.hidden = true; E.cielo.ultimo = 0;
  ajustar();
  E.areasUlt = areas;
  if (E.clave !== clave) { E.clave = clave; E.hovKey = E.selKey = "-"; prepararNiveles(areas, piezas); ponerTerreno(); ponerPiso(svg); ponerEdificios(areas, elementos, piezas); E.coloresUlt = JSON.stringify(E.colores); }
  else if (E.coloresUlt !== JSON.stringify(E.colores)) { E.coloresUlt = JSON.stringify(E.colores); prepararColores(); }   // solo cambió un color
  // Editando: sin techos (para ver las paredes) y con la pieza elegida resaltada
  E.editar = editar; E.gente.visible = !editar; E.renderer.domElement.style.cursor = "";
  // Capas (panel de edición): al editar, cada quien decide si ve techos, columnas y muebles. Sin editar se ve todo.
  const ver = (k, def) => !editar || (capas ? !!capas[k] : def);
  E.edificios.traverse((o) => { const u = o.userData;   // también techos dentro de grupos (casita del comedor)
    if (u.techo) o.visible = ver("techo", false); else if (u.estructura) o.visible = ver("columnas", true); else if (u.muebles) o.visible = ver("muebles", true); });
  resaltar(E.hover, null, "hovKey");
  resaltar(E.marcado, editar && seleccion?.length ? seleccion : null, "selKey");
  ponerAsas(asas);
  ponerPersonas(personas);
  if (!E.corriendo) { E.corriendo = true; E.reloj.getDelta(); animar(); }
}

export function entrar() { if (E) entrarSotano(); }
export function vistaInicial() { if (!E) return; E.camera.position.set(-35, 120, 135); E.controls.target.set(0, 0, 5); }

// Acerca la cámara a un punto del plano (unidades del mapa)
export function enfocar(x, y, dist = 30) {
  if (!E) return; const p = aEscena(x, y); p.y = E.altura(x, y) * M;
  E.controls.target.copy(p); E.camera.position.set(p.x - dist * 0.6, p.y + dist * 0.7, p.z + dist);
}

// Punto del plano que está en el centro de la vista (ahí aparece lo que se agrega)
export function centroVista() {
  if (!E) return [ANCHO / 2, ALTO / 2];
  const t = E.controls.target; return [t.x / ESC + ANCHO / 2, t.z / ESC + ALTO / 2];
}

// ---------- Colores: todo lo que se ve se puede elegir y pintar desde la app ----------
// Cada material tiene una clave estable: la que le puso el código (p. ej. "estructura-taller"), o el grupo / área donde
// está + su color original. Los colores elegidos se guardan en la obra (obras.colores = { clave: "#rrggbb" }).
const NOMBRE_COLOR = { "#e0b022": "amarillo", "#2f6fc2": "azul", "#b8352b": "rojo", "#c8202a": "rojo", "#b1281f": "rojo", "#e0662e": "naranja", "#e8792a": "naranja", "#eeeeea": "blanco", "#f1efe9": "blanco", "#d9a821": "amarillo", "#e8b81f": "amarillo" };
function prepararColores() {
  const col = E.colores || {};
  for (const m of Object.values(MAT)) if (m?.userData) m.userData.sinColor = true;   // paredes del plano: van por estado (falta / en proceso / hecho)
  const sueltos = [];
  E.edificios.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (o.userData.mat0) o.material = o.userData.mat0;   // vuelve a su material compartido; abajo se le pone su color propio si tiene
    sueltos.push(o);
    for (const m of [].concat(o.material)) {
      if (!m?.color || m.colorWrite === false || m.userData.sinColor) continue;
      if (!m.userData.color0) m.userData.color0 = "#" + m.color.getHexString();
      if (!m.userData.clave) {
        let g = o; while (g && !g.userData.grupo && !g.userData.elemento) g = g.parent;
        if (g?.userData.elemento) { m.userData.sinColor = true; continue; }   // lo agregado en la app se edita como elemento
        let gr = g?.userData.grupo;
        if (!gr) {   // sin grupo: el área donde está
          const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()), x = c.x / ESC + ANCHO / 2, y = c.z / ESC + ALTO / 2;
          const a = (E.areas || []).filter((q) => { const k = caja(q); return x >= k.x0 && x <= k.x1 && y >= k.y0 && y <= k.y1; }).sort((p, q) => p.w * p.h - q.w * q.h)[0];
          gr = { clave: a ? "area-" + a.id : "afuera", nombre: a ? (a.nombre || "Zona") : "Afuera" };
        }
        m.userData.clave = `${gr.clave}:${m.userData.color0}`;
        m.userData.nombre = `${gr.nombre} · ${m.userData.tipo || (NOMBRE_COLOR[m.userData.color0] ? "lo " + NOMBRE_COLOR[m.userData.color0] : "pieza")}`;
      }
      m.color.set(col[m.userData.clave] || m.userData.color0);
    }
  });
  // lo agregado en la app: "No va" se ve rojo transparente; si tiene color propio ("el:<id>") se pinta con él
  const NOVA = new THREE.MeshBasicMaterial({ color: 0xd0342c, transparent: true, opacity: 0.45, depthWrite: false });
  E.edificios.children.forEach((gr) => {
    const id = gr.userData.elemento; if (!id) return; const el = E.elementos?.find((q) => q.id === id), c = col["el:" + id];
    gr.traverse((o) => {
      if (!o.isMesh || o.userData.hueco != null) return;
      if (o.userData.matEl0) o.material = o.userData.matEl0; else o.userData.matEl0 = o.material;
      if (el?.estado === "quitar") { o.material = NOVA; return; }
      const m = o.material; if (!c || Array.isArray(m) || m.transparent || !m.color) return;
      const m2 = m.clone(); m2.color.set(c); if (m2.map) m2.map = null; m2.needsUpdate = true; o.material = m2; });
  });
  // cada pieza por separado (clave "p:…" = su material + dónde está): se puede pintar sola o quitar
  E.edificios.updateWorldMatrix(true, true); const bx = new THREE.Box3(), c = new THREE.Vector3();
  const FALTA_P = new THREE.MeshBasicMaterial({ color: 0x5d82a8, transparent: true, opacity: 0.3, depthWrite: false });
  for (const o of sueltos) {
    const m = o.material; if (Array.isArray(m) || !m?.userData?.clave || m.userData.sinColor) continue;
    // la clave se saca UNA vez (con su tamaño original), así no cambia aunque se agrande
    if (!o.userData.pk) { bx.setFromObject(o).getCenter(c); o.userData.pk = `p:${m.userData.clave}@${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)}`; }
    if (!o.userData.esc0) { o.geometry.computeBoundingBox(); const gb = o.geometry.boundingBox;
      o.userData.esc0 = o.scale.clone(); o.userData.pos0 = o.position.clone(); o.userData.minY = gb.min.y;
      o.userData.dim0 = gb.getSize(new THREE.Vector3()).multiply(o.scale); }
    const pk = o.userData.pk, v = col[pk], est = col["est:" + pk], t = col["tam:" + pk];
    // tamaño propio (largo, alto, ancho multiplicados); lo de abajo se queda en el piso
    const [sx, sy, sz] = t ? t.split(",").map(Number) : [1, 1, 1], e0 = o.userData.esc0;
    o.scale.set(e0.x * sx, e0.y * sy, e0.z * sz); o.position.copy(o.userData.pos0); o.position.y += o.userData.minY * (e0.y - o.scale.y);
    o.visible = v !== "quitado";
    if (est === "quitar" || est === "falta") { o.userData.mat0 = m; o.material = est === "quitar" ? NOVA : FALTA_P; continue; }
    if (v && v !== "quitado") { o.userData.mat0 = m; const m2 = m.clone(); m2.userData = { ...m.userData }; m2.color.set(v); if (est === "en_proceso") { m2.transparent = true; m2.opacity = 0.7; } o.material = m2; }
    else if (est === "en_proceso") { o.userData.mat0 = m; const m2 = m.clone(); m2.userData = { ...m.userData }; m2.transparent = true; m2.opacity = 0.6; m2.color.lerp(new THREE.Color(0xf2c230), 0.45); o.material = m2; }
  }
}
export function pintar(colores) { if (!E) return; E.colores = colores || {}; prepararColores(); }
