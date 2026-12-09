// KITWRAP 3D Studio — interactive product viewer + live alert scenarios.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMaterials, applyColorway, COLORWAYS } from './materials.js';
import { buildPendant, buildWristband, PART_INFO } from './products.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const canvas = $('c');
const mobile = matchMedia('(max-width: 820px), (pointer: coarse)').matches;

// ------------------------------------------------------------------ renderer
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  $('webglError').hidden = false;
  $('loading').hidden = true;
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(30, 1, 1, 2000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 55;
controls.maxDistance = 420;
controls.zoomSpeed = 0.8;
controls.rotateSpeed = 0.75;
controls.autoRotateSpeed = 0.9;
controls.screenSpacePanning = true;

// Studio lighting: key + fill + rim, soft shadow on an invisible floor.
const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(-70, 140, 90);
key.castShadow = true;
key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 400 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.25;
key.shadow.radius = 6;
scene.add(key);
const fill = new THREE.DirectionalLight(0xbcd2ff, 0.55);
fill.position.set(110, 40, 60);
scene.add(fill);
const rim = new THREE.DirectionalLight(0x7aa7ff, 1.6);
rim.position.set(30, 60, -140);
scene.add(rim);
scene.add(new THREE.HemisphereLight(0x9fb4d8, 0x08090c, 0.35));

const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShadowMaterial({ opacity: 0.42 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// --------------------------------------------------------------- materials
const M = createMaterials();
const shellMats = [M.shell, M.glass, M.bezel, M.strap, M.key, M.keyAccent, M.cavity, M.cord, M.window];
shellMats.forEach((m) => { m.userData.base = { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite }; });
const ghost = new THREE.MeshStandardMaterial({ color: 0x8ea2c4, transparent: true, opacity: 0.07, depthWrite: false, roughness: 0.4 });
const highlight = new THREE.MeshStandardMaterial({ color: 0x4c8dff, emissive: 0x4c8dff, emissiveIntensity: 0.35, roughness: 0.4 });
const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

// ------------------------------------------------------------------- state
const S = {
  product: 'pendant', color: 'black', mode: 'assembled', explode: 0, explodeTarget: 0,
  labels: true, dims: false, focus: null, hover: null,
  ble: false, hr: false, bpm: 0, sos: 0, fallT: -1, gps: 0, connected: false, busy: false, pos: null,
};
let P = null; // current product
const rig = new THREE.Group(); // animated for the fall scenario
scene.add(rig);

function frameFor(product) {
  // world placement: wristband lies display-up; pendant hangs facing the camera
  const g = new THREE.Group();
  if (product.isWrist) { g.rotation.x = -Math.PI / 2; g.position.y = 0; }
  else { g.position.y = 0; }
  return g;
}

function build(productKey) {
  if (P) { rig.remove(P.frame); disposeTree(P.frame); }
  const colorway = applyColorway(M, S.color);
  const prod = productKey === 'wristband' ? buildWristband(M, colorway) : buildPendant(M, colorway);
  prod.frame = frameFor(prod);
  prod.frame.add(prod.root);
  rig.add(prod.frame);
  prod.frame.updateMatrixWorld(true);
  // floor under the lowest point
  const box = new THREE.Box3().setFromObject(prod.frame);
  prod.worldBox = box;
  floor.position.y = prod.isWrist ? box.min.y - 0.2 : box.min.y - 30;
  floor.visible = prod.isWrist; // the pendant hangs from its cord
  // per-part local centres for labels / focus
  prod.labelAnchors = {};
  prod.parts.forEach((p) => {
    const k = p.userData.key;
    if (k === 'Shell') return;
    const b = new THREE.Box3().setFromObject(p);
    const c = b.getCenter(new THREE.Vector3());
    if (!prod.labelAnchors[k]) prod.labelAnchors[k] = { obj: p, local: p.worldToLocal(c.clone()) };
  });
  prod.dimsGroup = buildDims(prod);
  prod.root.add(prod.dimsGroup);
  P = prod;
  renderPartList();
  applyMode();
  applyFocus();
  $('dimChip').textContent = prod.dims.label + ' · prototype envelope (CAD)';
  setView(prod.isWrist ? 'iso' : 'front', true);
  syncScenarioButtons();
  return prod;
}

function disposeTree(o) {
  o.traverse((n) => {
    if (n.geometry) n.geometry.dispose();
    if (n.material && n.material.map && n.material !== ghost) n.material.map.dispose();
  });
}

// --------------------------------------------------------------- dimensions
function buildDims(prod) {
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: 0x9fb0c9, transparent: true, opacity: 0.85 });
  const L = prod.L, d = prod.dims;
  const lines = [];
  const seg = (a, b) => lines.push(new THREE.Vector3(...a), new THREE.Vector3(...b));
  const tick = (p, axis) => {
    const t = 1.6, o = [0, 0, 0]; o[axis] = t;
    seg([p[0] - o[0], p[1] - o[1], p[2] - o[2]], [p[0] + o[0], p[1] + o[1], p[2] + o[2]]);
  };
  const y0 = -d.h / 2 - 8, x0 = -d.w / 2 - 8, z0 = L.fb;
  seg([-d.w / 2, y0, z0], [d.w / 2, y0, z0]); tick([-d.w / 2, y0, z0], 1); tick([d.w / 2, y0, z0], 1);
  seg([x0, -d.h / 2, z0], [x0, d.h / 2, z0]); tick([x0, -d.h / 2, z0], 0); tick([x0, d.h / 2, z0], 0);
  const x1 = d.w / 2 + 8;
  seg([x1, y0, L.fb], [x1, y0, L.zt]); tick([x1, y0, L.fb], 0); tick([x1, y0, L.zt], 0);
  const geo = new THREE.BufferGeometry().setFromPoints(lines);
  g.add(new THREE.LineSegments(geo, mat));
  g.userData.labels = [
    { text: prod.isWrist ? '48 mm' : 'Ø48 mm', pos: new THREE.Vector3(0, y0 - 3, z0) },
    { text: prod.isWrist ? '36 mm' : '48 mm', pos: new THREE.Vector3(x0 - 3, 0, z0) },
    { text: (L.zt - L.fb).toFixed(1) + ' mm', pos: new THREE.Vector3(x1 + 3, y0, (L.fb + L.zt) / 2) },
  ];
  g.visible = false;
  return g;
}

// ------------------------------------------------------------- view modes
function setShellLook(mode) {
  const xray = mode === 'xray' || mode === 'exploded' || !!S.focus;
  for (const m of shellMats) {
    const b = m.userData.base;
    if (xray && m !== M.cavity) {
      m.transparent = true;
      m.opacity = m === M.strap || m === M.cord ? 0.18 : m === M.glass ? 0.16 : 0.12;
      m.depthWrite = false;
    } else {
      m.transparent = b.transparent; m.opacity = b.opacity; m.depthWrite = b.depthWrite;
    }
    m.needsUpdate = true;
  }
  M.cavity.visible = !(xray);
  renderer.clippingPlanes = mode === 'cutaway' ? [clipPlane] : [];
}

function applyMode() {
  setShellLook(S.mode);
  S.explodeTarget = S.mode === 'exploded' ? Number($('explode').value) / 100 : 0;
  $('explodeWrap').hidden = S.mode !== 'exploded';
  document.querySelectorAll('#modeSeg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === S.mode)));
  if (P && P.logo) P.logo.visible = S.mode !== 'xray' && S.mode !== 'exploded';
}

function applyFocus() {
  if (!P) return;
  const focus = S.focus;
  P.parts.forEach((p) => {
    const k = p.userData.key;
    p.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.orig === undefined) o.userData.orig = o.material;
      if (focus && k !== focus && k !== 'Shell') o.material = ghost;
      else o.material = o.userData.orig;
    });
  });
  P.wires.visible = !focus && S.explode < 0.05;
  setShellLook(S.mode);
  document.querySelectorAll('#partList button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === focus)));
  const info = focus ? PART_INFO[focus] : null;
  $('partCard').hidden = !info;
  if (info) { $('partTitle').textContent = info.title; $('partBody').textContent = info.body; }
}

function renderPartList() {
  const ul = $('partList');
  ul.innerHTML = '';
  const keys = ['ESP32-C3', 'MAX30102', 'MPU6050', 'Battery', 'TP4056', 'Motor', 'Switch'].filter((k) => P.labelAnchors[k]);
  keys.forEach((k) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.key = k; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = '<span class="dot"></span><span></span>';
    b.lastChild.textContent = PART_INFO[k].title;
    b.onclick = () => focusPart(S.focus === k ? null : k);
    li.appendChild(b); ul.appendChild(li);
  });
  if (!P.isWrist) {
    const li = document.createElement('li');
    li.className = 'muted note';
    li.textContent = 'Pendant has no MAX30102: the optical heart-rate sensor needs skin contact, so it lives in the wristband.';
    ul.appendChild(li);
  }
}

function focusPart(k) {
  S.focus = k;
  if (k && S.mode === 'assembled') { S.mode = 'xray'; applyMode(); }
  applyFocus();
  if (k) flyTo(k);
}

// ----------------------------------------------------------------- camera
const tween = { active: false, t: 0, fromPos: new THREE.Vector3(), toPos: new THREE.Vector3(), fromTgt: new THREE.Vector3(), toTgt: new THREE.Vector3() };
function animateCamera(pos, tgt, instant) {
  if (instant) { camera.position.copy(pos); controls.target.copy(tgt); controls.update(); return; }
  tween.active = true; tween.t = 0;
  tween.fromPos.copy(camera.position); tween.toPos.copy(pos);
  tween.fromTgt.copy(controls.target); tween.toTgt.copy(tgt);
}
function productCenter() {
  const b = new THREE.Box3();
  P.parts.forEach((p) => b.expandByObject(p));
  return b.getCenter(new THREE.Vector3());
}
function setView(v, instant) {
  if (!P) return;
  const c = productCenter();
  const fitDist = (mobile && window.innerWidth < 600 ? 1.35 : 1) * (S.mode === 'exploded' ? 1.35 : 1) * (P.isWrist ? 190 : 150);
  const dirs = {
    front: P.isWrist ? [0, 0.35, 1] : [0, 0.05, 1],
    side: [1, P.isWrist ? 0.25 : 0.05, 0.02],
    top: P.isWrist ? [0, 1, 0.02] : [0, 1, 0.25],
    back: P.isWrist ? [0, -0.6, 0.6] : [0, 0.05, -1],
    iso: P.isWrist ? (S.mode === 'exploded' ? [0.9, 0.45, 0.9] : [0.75, 0.75, 0.95]) : [0.75, 0.35, 1],
  };
  const d = new THREE.Vector3(...(dirs[v] || dirs.iso)).normalize().multiplyScalar(fitDist);
  animateCamera(c.clone().add(d), c, instant);
  document.querySelectorAll('#viewBtns button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
}
function flyTo(k) {
  const a = P.labelAnchors[k];
  if (!a) return;
  const w = a.obj.localToWorld(a.local.clone());
  const dir = camera.position.clone().sub(controls.target).normalize();
  animateCamera(w.clone().add(dir.multiplyScalar(110)), w);
}

// --------------------------------------------------------------- labels
const labelsEl = $('labels');
const leader = $('leader');
const labelEls = {};
const dimEls = [];
function ensureLabel(k) {
  if (labelEls[k]) return labelEls[k];
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'tag';
  el.textContent = PART_INFO[k].title;
  el.onclick = () => focusPart(S.focus === k ? null : k);
  labelsEl.appendChild(el);
  labelEls[k] = el;
  return el;
}
const tmp = new THREE.Vector3();
function project(v, w, h) {
  tmp.copy(v).project(camera);
  return { x: (tmp.x * 0.5 + 0.5) * w, y: (-tmp.y * 0.5 + 0.5) * h, behind: tmp.z > 1 };
}
function updateLabels() {
  const w = stage.clientWidth, h = stage.clientHeight;
  leader.setAttribute('viewBox', `0 0 ${w} ${h}`);
  let paths = '';
  const showParts = S.labels && P && (S.mode !== 'assembled' || S.focus) && w > 360;
  Object.values(labelEls).forEach((el) => { el.hidden = true; });
  if (showParts) {
    const center = project(productCenter(), w, h);
    const items = [];
    for (const k of Object.keys(P.labelAnchors)) {
      if (S.focus && k !== S.focus) continue;
      const a = P.labelAnchors[k];
      const p = project(a.obj.localToWorld(tmp.copy(a.local)).clone(), w, h);
      if (p.behind) continue;
      items.push({ k, p, side: p.x >= center.x ? 1 : -1 });
    }
    const colX = { 1: Math.min(w - 16, center.x + Math.min(w * 0.3, 260)), '-1': Math.max(16, center.x - Math.min(w * 0.3, 260)) };
    for (const side of [1, -1]) {
      const list = items.filter((i) => i.side === side).sort((a, b) => a.p.y - b.p.y);
      let lastY = -Infinity;
      for (const it of list) {
        const y = Math.max(it.p.y, lastY + 34);
        lastY = y;
        const el = ensureLabel(it.k);
        el.hidden = false;
        el.classList.toggle('right', side === 1);
        el.classList.toggle('active', S.focus === it.k);
        const lx = colX[side];
        const tx = side === 1 ? Math.min(lx, w - el.offsetWidth - 8) : Math.max(8, lx - el.offsetWidth);
        el.style.transform = `translate(${tx}px, ${y - 14}px)`;
        paths += `<path d="M${it.p.x.toFixed(1)} ${it.p.y.toFixed(1)} L${(lx - side * 18).toFixed(1)} ${y.toFixed(1)} L${lx.toFixed(1)} ${y.toFixed(1)}"/><circle cx="${it.p.x.toFixed(1)}" cy="${it.p.y.toFixed(1)}" r="2.6"/>`;
      }
    }
  }
  // dimension labels
  const dl = S.dims && P ? P.dimsGroup.userData.labels : [];
  while (dimEls.length < dl.length) { const e = document.createElement('span'); e.className = 'dimtag'; labelsEl.appendChild(e); dimEls.push(e); }
  dimEls.forEach((e, i) => {
    if (i >= dl.length) { e.hidden = true; return; }
    const p = project(P.root.localToWorld(dl[i].pos.clone()), w, h);
    e.hidden = p.behind; e.textContent = dl[i].text;
    e.style.transform = `translate(${p.x - e.offsetWidth / 2}px, ${p.y - 11}px)`;
  });
  leader.innerHTML = paths;
}

// ---------------------------------------------------------- hover/picking
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let downAt = null;
function pick(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const targets = [];
  P.parts.forEach((p) => { if (p.userData.key !== 'Shell' || S.mode === 'assembled') targets.push(p); });
  const hits = ray.intersectObjects(targets, true);
  for (const h of hits) {
    if (h.object.material === ghost) continue;
    let o = h.object;
    while (o && !o.userData.key) o = o.parent;
    if (!o) continue;
    if (o.userData.key === 'Shell' && S.mode !== 'assembled') continue;
    return o.userData.key;
  }
  return null;
}
canvas.addEventListener('pointermove', (e) => {
  if (!P || e.pointerType === 'touch') return;
  const k = pick(e);
  S.hover = k;
  canvas.style.cursor = k ? 'pointer' : 'grab';
  const tip = $('tip');
  if (k && PART_INFO[k]) {
    tip.hidden = false;
    tip.textContent = PART_INFO[k].title;
    const r = stage.getBoundingClientRect();
    tip.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top + 14}px)`;
  } else tip.hidden = true;
});
canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; });
canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  const k = pick(e);
  if (k && k !== 'Shell') focusPart(S.focus === k ? null : k);
  else if (!k && S.focus) focusPart(null);
});
controls.addEventListener('start', () => { tween.active = false; });

// ------------------------------------------------------------- effects
const fx = new THREE.Group();
scene.add(fx);
const rings = [];
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(new THREE.RingGeometry(1, 1.04, 96), new THREE.MeshBasicMaterial({ color: 0x4c8dff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  fx.add(m); rings.push(m);
}
const pin = new THREE.Group();
const pinMat = new THREE.MeshStandardMaterial({ color: 0xf05252, emissive: 0xf05252, emissiveIntensity: 0.5, roughness: 0.3 });
const cone = new THREE.Mesh(new THREE.ConeGeometry(4, 12, 32), pinMat); cone.rotation.x = Math.PI; cone.position.y = 6;
const head = new THREE.Mesh(new THREE.SphereGeometry(4.6, 32, 16), pinMat); head.position.y = 14;
pin.add(cone, head); pin.visible = false; fx.add(pin);
const gpsRing = new THREE.Mesh(new THREE.RingGeometry(5, 5.6, 64), new THREE.MeshBasicMaterial({ color: 0xf05252, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
gpsRing.rotation.x = -Math.PI / 2; gpsRing.visible = false; fx.add(gpsRing);
const sosLight = new THREE.PointLight(0xff3b30, 0, 120, 1.5);
scene.add(sosLight);

const ledBase = M.led.color.clone();
function updateFx(t, dt) {
  if (!P) return;
  const box = P.worldBox;
  // BLE rings on the floor around the product
  rings.forEach((r, i) => {
    r.position.y = floor.position.y + 0.3;
    if (!S.ble) { r.material.opacity = 0; return; }
    const k = (t * 0.00045 + i / 3) % 1;
    r.scale.setScalar(30 + k * 60);
    r.material.opacity = (1 - k) * 0.45;
  });
  // heartbeat: LED (and sensor LEDs on the wristband) pulse with bpm
  const b = S.hr ? (S.bpm || 70) : 0;
  let beat = 0;
  if (b) { const ph = ((t / 1000) * b / 60) % 1; beat = Math.exp(-ph * 7); }
  const idle = 0.5 + 0.5 * Math.sin(t * 0.002);
  M.led.emissiveIntensity = b ? 1.2 + beat * 5 : 1.4 + idle * 1.2;
  if (P.ledGlow) P.ledGlow.material.opacity = b ? 0.35 + beat * 0.65 : 0.45 + idle * 0.25;
  if (P.ledGlow) P.ledGlow.scale.setScalar(b ? 6 + beat * 5 : 6 + idle);
  M.ledRed.emissiveIntensity = b ? 0.6 + beat * 4 : 1.2;
  // SOS: key travel + red pulse
  if (S.sos > 0) {
    S.sos -= dt;
    const p = (Math.sin(t * 0.018) + 1) / 2;
    M.led.color.setHex(0xff3b30); M.led.emissive.setHex(0xff3b30);
    sosLight.intensity = 400 * p;
    sosLight.position.copy(P.sosKey.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 10, 18));
    M.keyAccent.emissiveIntensity = 0.5 + p * 3;
    P.sosKey.position.x = P.sosKey.userData.x0 - (S.sos > 1.0 ? 0.7 : 0);
    if (S.sos <= 0) { M.led.color.copy(ledBase); M.led.emissive.copy(ledBase); sosLight.intensity = 0; M.keyAccent.emissiveIntensity = 0.25; P.sosKey.position.x = P.sosKey.userData.x0; }
  }
  // fall: drop, tumble and bounce
  if (S.fallT >= 0) {
    S.fallT += dt;
    const f = S.fallT, drop = 60;
    const y = Math.max(0, 1 - f * f * 3.2);
    rig.position.y = y * drop - drop;
    rig.rotation.z = Math.min(f * 3, 1.45) * (P.isWrist ? 0.6 : 1);
    rig.rotation.x = Math.min(f * 1.4, 0.8) * (P.isWrist ? 0.4 : -0.6);
    if (y === 0 && f < 1.3) rig.position.y = -drop + Math.abs(Math.sin((f - 0.56) * 13)) * 8 * Math.exp(-(f - 0.56) * 5);
    if (f > 1.3) rig.position.y = -drop;
  }
  // GPS beacon
  if (S.gps > 0) {
    S.gps -= dt;
    pin.visible = gpsRing.visible = true;
    pin.position.set(box.max.x + 22, floor.position.y + Math.abs(Math.sin(t * 0.004)) * 4, 0);
    gpsRing.position.set(pin.position.x, floor.position.y + 0.3, 0);
    const k = (t * 0.0012) % 1;
    gpsRing.scale.setScalar(1 + k * 4); gpsRing.material.opacity = (1 - k) * 0.8;
    if (S.gps <= 0) pin.visible = gpsRing.visible = false;
  }
}

// ---------------------------------------------------------- main loop
let last = performance.now();
let running = true;
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
function loop(t) {
  if (!running) return;
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (tween.active) {
    tween.t = Math.min(1, tween.t + dt * 1.6);
    const e = 1 - Math.pow(1 - tween.t, 3);
    camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
    controls.target.lerpVectors(tween.fromTgt, tween.toTgt, e);
    if (tween.t >= 1) tween.active = false;
  }
  // explode easing
  const prev = S.explode;
  S.explode += (S.explodeTarget - S.explode) * Math.min(1, dt * 6);
  if (P && Math.abs(prev - S.explode) > 1e-4) {
    P.parts.forEach((p) => { p.position.z = p.userData.base.z + p.userData.explode * S.explode * 1.05; });
    P.wires.visible = !S.focus && S.explode < 0.05;
    if (P.strapParts) P.strapParts.forEach((c) => { c.visible = S.explode < 0.05; });
  }
  if (P) {
    P.dimsGroup.visible = S.dims;
    if (S.mode === 'cutaway') {
      // keep the half facing away from the camera
      const camLocal = P.root.worldToLocal(camera.position.clone());
      const local = new THREE.Plane(new THREE.Vector3(0, camLocal.y >= 0 ? -1 : 1, 0), 0);
      clipPlane.copy(local).applyMatrix4(P.root.matrixWorld);
    }
  }
  controls.update();
  updateFx(t, dt);
  renderer.render(scene, camera);
  updateLabels();
  requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange', () => {
  running = !document.hidden;
  if (running) { last = performance.now(); requestAnimationFrame(loop); }
});

// ------------------------------------------------------------ UI wiring
function pressed(sel, attr, value) {
  document.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === value)));
}
document.querySelectorAll('#prodSeg button').forEach((b) => b.addEventListener('click', () => {
  if (S.busy || S.product === b.dataset.product) return;
  S.product = b.dataset.product; S.focus = null;
  pressed('#prodSeg button', 'product', S.product);
  build(S.product);
  if (S.connected) $('btSt').textContent = 'Connected · KITWRAP-' + (S.product === 'wristband' ? 'BAND' : 'PEND') + ' (virtual)';
  log('Product: ' + (S.product === 'wristband' ? 'Wristband' : 'Pendant'));
}));
document.querySelectorAll('#colorSeg button').forEach((b) => b.addEventListener('click', () => {
  S.color = b.dataset.color;
  pressed('#colorSeg button', 'color', S.color);
  const cw = applyColorway(M, S.color);
  $('colorName').textContent = cw.label;
}));
document.querySelectorAll('#modeSeg button').forEach((b) => b.addEventListener('click', () => {
  S.mode = b.dataset.mode;
  if (S.mode === 'assembled') S.focus = null;
  applyMode(); applyFocus();
  if (S.mode === 'exploded') setView('iso');
}));
$('explode').addEventListener('input', () => { S.explodeTarget = Number($('explode').value) / 100; });
document.querySelectorAll('#viewBtns button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
function toggle(id, keyName, after) {
  const el = $(id);
  el.addEventListener('click', () => {
    S[keyName] = !S[keyName];
    el.setAttribute('aria-pressed', String(S[keyName]));
    if (after) after(S[keyName]);
  });
}
toggle('tRotate', 'rotate', (on) => { controls.autoRotate = on; });
toggle('tLabels', 'labels');
toggle('tDims', 'dims', (on) => { if (on && S.mode !== 'assembled') { S.mode = 'assembled'; S.focus = null; applyMode(); applyFocus(); } });
$('btnReset').onclick = () => { S.focus = null; S.mode = 'assembled'; $('explode').value = 100; applyMode(); applyFocus(); setView(P.isWrist ? 'iso' : 'front'); };
$('btnShot').onclick = () => {
  renderer.render(scene, camera);
  canvas.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kitwrap-${S.product}-${S.mode}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
};
$('btnFull').onclick = () => {
  const el = $('stage');
  if (document.fullscreenElement) document.exitFullscreen();
  else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
};
if (!document.fullscreenEnabled) $('btnFull').hidden = true;
window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select')) return;
  const map = { 1: 'front', 2: 'side', 3: 'top', 4: 'back', 5: 'iso' };
  if (map[e.key]) setView(map[e.key]);
  if (e.key === 'Escape' && S.focus) focusPart(null);
  if (e.key === 'r' || e.key === 'R') $('tRotate').click();
});

// ------------------------------------------------------- live scenarios
function log(m) { $('log').textContent = `[${new Date().toLocaleTimeString([], { hour12: false })}] ${m}\n` + $('log').textContent; }
let bannerTimer;
function banner(text, kind) {
  const b = $('banner');
  b.textContent = text; b.className = 'banner on ' + (kind || '');
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { b.className = 'banner'; }, 3500);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let signedIn = false;

async function initAuth() {
  if (!window.KitAuth) return;
  try {
    const client = await window.KitAuth.ready();
    const upd = (s) => { signedIn = !!s; $('loginNote').hidden = signedIn; };
    upd(await window.KitAuth.session());
    client.auth.onAuthStateChange((_e, s) => upd(s));
  } catch (e) {
    $('loginNote').hidden = false;
    $('loginNote').textContent = 'Telegram delivery unavailable: ' + e.message;
  }
}
async function send(type) {
  if (!signedIn) { $('tg').textContent = 'Telegram: sign in to deliver'; log(`${type}: simulated only (not signed in).`); return; }
  try {
    const j = await window.KitAuth.api('/api/alert', { method: 'POST', body: { type, device: S.product, bpm: S.bpm || null, lat: S.pos ? S.pos.lat : null, lng: S.pos ? S.pos.lng : null } });
    $('tg').textContent = j.demo ? 'Telegram: demo mode (no bot token on server)' : `Telegram: delivered to ${j.sent}${j.failed ? ` · ${j.failed} failed` : ''}`;
    log(`Telegram ✓ ${type} (${j.sent} sent${j.failed ? ', ' + j.failed + ' failed' : ''})`);
    banner(j.demo ? 'Recorded (demo mode)' : 'Sent to Telegram ✓', 'ok');
  } catch (e) {
    $('tg').textContent = 'Telegram: ' + e.message;
    log('Send failed: ' + e.message);
    banner(e.message, 'bad');
  }
}
function getPos() {
  return new Promise((res) => {
    const fallback = () => res({ lat: 10.7769, lng: 106.7009, sim: true });
    if (!navigator.geolocation) return fallback();
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), fallback, { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 });
  });
}
function syncScenarioButtons() {
  const ids = ['aHR', 'aHigh', 'aFall', 'aGPS', 'aSOS'];
  ids.forEach((i) => { $(i).disabled = S.busy || !S.connected; });
  const noHR = P && !P.isWrist;
  ['aHR', 'aHigh'].forEach((i) => { if (noHR) $(i).disabled = true; $(i).title = noHR ? 'Wristband only (MAX30102)' : ''; });
  $('hrNote').hidden = !noHR;
}
function lock(v) { S.busy = v; syncScenarioButtons(); }

$('btBtn').onclick = async () => {
  if (S.connected) return;
  $('btBtn').disabled = true; $('btSt').textContent = 'Scanning for KITWRAP…'; log('Bluetooth: scanning (virtual device)…');
  await sleep(1100); $('btSt').textContent = 'Pairing…'; await sleep(800);
  S.connected = true; S.ble = true;
  $('btSt').textContent = 'Connected · KITWRAP-' + (S.product === 'wristband' ? 'BAND' : 'PEND') + ' (virtual)';
  $('btBtn').textContent = 'Connected'; $('btBtn').classList.add('on');
  lock(false); log('Bluetooth connected (virtual).'); banner('Bluetooth connected', 'ok');
  getPos().then((p) => { S.pos = p; $('gps').textContent = `GPS: ${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}${p.sim ? ' (simulated)' : ''}`; });
};
async function measure(target) {
  S.hr = true; S.bpm = 0; $('bpm').textContent = '…'; banner('Measuring heart rate…');
  for (let i = 0; i < 10; i++) {
    await sleep(320);
    S.bpm = Math.round(target ? 62 + (target - 62) * (i + 1) / 10 : 68 + Math.random() * 9);
    $('bpm').textContent = S.bpm;
  }
  S.bpm = target || S.bpm; $('bpm').textContent = S.bpm;
}
$('aHR').onclick = async () => {
  lock(true); await measure(); log('Heart rate: ' + S.bpm + ' bpm'); await send('HR_REPORT'); lock(false);
  (function live() { if (!S.hr) return; S.bpm = Math.max(60, Math.min(95, S.bpm + Math.round((Math.random() - 0.5) * 4))); $('bpm').textContent = S.bpm; setTimeout(live, 1200); })();
};
$('aHigh').onclick = async () => {
  lock(true); await measure(165); log('Abnormal heart rate: 165 bpm'); banner('Heart rate 165 bpm — abnormal', 'bad');
  await send('HR_HIGH'); await sleep(1500); S.hr = false; lock(false);
};
$('aSOS').onclick = async () => {
  lock(true); P.sosKey.userData.x0 = P.sosKey.userData.x0 ?? P.sosKey.position.x; S.sos = 2.2;
  window.KitSiren?.start(8); // loud siren (stops after 8 s or via the Stop siren button)
  log('SOS key double-pressed'); banner('SOS', 'bad'); await sleep(500); await send('SOS'); await sleep(1400); lock(false);
};
$('aGPS').onclick = async () => {
  lock(true); banner('Getting GPS position from the phone…');
  S.pos = await getPos();
  $('gps').textContent = `GPS: ${S.pos.lat.toFixed(4)}, ${S.pos.lng.toFixed(4)}${S.pos.sim ? ' (simulated)' : ''}`;
  S.gps = 4.5; log($('gps').textContent); await send('LOCATION'); await sleep(1200); lock(false);
};
$('aFall').onclick = async () => {
  lock(true); S.fallT = 0; S.hr = false;
  log('IMU: strong impact followed by stillness'); banner('Fall detected!', 'bad');
  const btn = $('aFall');
  let cancelled = false;
  const handler = () => { cancelled = true; };
  btn.removeEventListener('click', btn._fall);
  for (let i = 5; i > 0 && !cancelled; i--) {
    btn.disabled = false; btn.textContent = `I’m okay (${i}s)`; btn.onclick = handler;
    await sleep(1000);
  }
  btn.onclick = fallHandler; btn.textContent = 'Fall';
  if (cancelled) { log('User pressed “I’m okay” — cancelled'); banner('Alert cancelled', 'ok'); } else await send('FALL');
  await sleep(1300);
  S.fallT = -1; rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0);
  lock(false);
};
const fallHandler = $('aFall').onclick;

// ------------------------------------------------------------------ boot
build(S.product);
pressed('#prodSeg button', 'product', S.product);
pressed('#colorSeg button', 'color', S.color);
$('colorName').textContent = COLORWAYS[S.color].label;
resize();
requestAnimationFrame((t) => { last = t; loop(t); });
$('loading').hidden = true;
syncScenarioButtons();
initAuth();
window.__kitwrap = { S, scene, camera, renderer, setView, build }; // debugging hook
