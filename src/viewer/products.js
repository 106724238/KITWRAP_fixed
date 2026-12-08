// Product assemblies built from the OpenSCAD layout (cad/kitwrap_live_demo.scad).
import * as THREE from 'three';
import { slab, cylZ, latheZ, arc, rbox, sweepBand } from './geometry.js';
import { mk, esp32, max30102, mpu6050, tp4056, battery, motor, driver, slideSwitch, tact, harness } from './parts.js';
import { logoTexture } from './materials.js';

/** Layout constants copied from the CAD model (mm). */
export function layout(isWrist) {
  const L = {
    fb: -0.9, ft: 0, cav_top: 14.8, lid_t: isWrist ? 2.5 : 1.0,
    hr_x: -12, mpu_x: isWrist ? 9 : 0, tp_x: -4.2, bat_x: -4, mot_x: 16, drv: [14.5, -9],
    z_hr: 1.9, z_mpu: 0.6, z_bat: 2.8, z_tp: 8.0, z_esp: 12.75,
  };
  L.zt = L.cav_top + L.lid_t;
  return L;
}

export const PART_INFO = {
  'ESP32-C3': { title: 'ESP32-C3 Super Mini', body: '22.5 × 18 mm module · 32-bit RISC-V MCU with Bluetooth LE. Runs the firmware and streams heart-rate and event packets to the phone.' },
  'MAX30102': { title: 'MAX30102 sensor', body: 'Optical pulse sensor (red + IR LEDs, photodiode) behind the underside window. Wristband only.' },
  'MPU6050': { title: 'MPU6050 IMU', body: '6-axis accelerometer + gyroscope. Fall detection: impact above 2.5 g followed by ~2 s of stillness.' },
  Battery: { title: 'Li-Po cell', body: '3.7 V pouch, 28 × 18 × 4 mm (CAD envelope, ~250–300 mAh class). Capacity depends on the cell actually fitted.' },
  TP4056: { title: 'TP4056 charger', body: 'USB-C single-cell Li-Po charger with protection. Reached through the side port.' },
  Motor: { title: 'Vibration motor', body: 'Ø8 × 2.7 mm coin motor, driven by an S8050 transistor stage. Buzzes during the alert countdown.' },
  Switch: { title: 'SOS key & power switch', body: '6 × 6 mm tactile switch behind the side key (double-press = SOS) and a slide power switch.' },
  Shell: { title: 'Enclosure', body: 'Two-part shell. Prototype envelope set by off-the-shelf modules; a custom PCB would allow a much thinner product.' },
};

function shadowAll(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
}

/** Wraps a module so it can be exploded along CAD Z and labelled. */
function part(key, obj, x, y, z, explode) {
  const g = new THREE.Group();
  g.name = key;
  g.add(obj);
  g.position.set(x, y, z);
  g.userData = { key, base: new THREE.Vector3(x, y, z), explode };
  return g;
}

function logoDecal(color, w, wordmark = true) {
  const { texture, aspect } = logoTexture(color, wordmark);
  const mat = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.25, metalness: 0.4, emissive: new THREE.Color(0xffffff), emissiveMap: texture, emissiveIntensity: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / aspect), mat);
  return m;
}

function ledGlow() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(140,180,255,1)'); grd.addColorStop(0.25, 'rgba(76,141,255,.55)'); grd.addColorStop(1, 'rgba(76,141,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.set(7, 7, 1);
  return s;
}

function internals(M, isWrist, L, out) {
  const parts = [];
  parts.push(part('ESP32-C3', esp32(M), 0, 0, L.z_esp, 20));
  parts.push(part('Switch', tact(M), 17.8, 0, L.z_esp, 20));
  parts.push(part('TP4056', tp4056(M), L.tp_x, 0, L.z_tp, 10));
  parts.push(part('Switch', slideSwitch(M), 15, 8, L.z_tp + 0.9, 10));
  parts.push(part('Battery', battery(M), L.bat_x, 0, L.z_bat, 0));
  parts.push(part('Motor', motor(M), L.mot_x, 0, L.z_bat, 0));
  parts.push(part('Motor', driver(M), L.drv[0], L.drv[1], L.z_bat, 0));
  parts.push(part('MPU6050', mpu6050(M), L.mpu_x, 0, L.z_mpu, -10));
  if (isWrist) {
    const hr = max30102(M);
    hr.group.rotation.x = Math.PI; // optical face down through the window
    const p = part('MAX30102', hr.group, L.hr_x, 0, L.z_hr, -20);
    parts.push(p);
    out.hrGlass = hr.glow;
  }
  const wires = harness(M, isWrist, L);
  wires.name = 'harness';
  parts.forEach((p) => shadowAll(p));
  return { parts, wires };
}

// ------------------------------------------------------------------ pendant
export function buildPendant(M, colorway) {
  const L = layout(false);
  const root = new THREE.Group(); // CAD frame: +Z = face (towards viewer), +Y = bail (up)
  const out = { L, root, isWrist: false, shellMeshes: [], lidGroup: null, baseGroup: null };

  // Base shell: hollow lathe (wall 1.8 mm, floor 0.9 mm), filleted edges.
  const R = 24, Ri = 22.2;
  const profile = [
    [0, L.fb], [R - 3, L.fb], ...arc(R - 3, L.fb + 3, 3, -Math.PI / 2, 0, 10),
    [R, L.cav_top - 0.8], ...arc(R - 0.8, L.cav_top - 0.8, 0.8, 0, Math.PI / 2, 5),
    [Ri, L.cav_top], [Ri, L.ft + 0.6], ...arc(Ri - 0.6, L.ft + 0.6, 0.6, 0, -Math.PI / 2, 4), [0, L.ft],
  ];
  const base = new THREE.Group();
  const body = mk(latheZ(profile, 128), M.shell);
  base.add(body);
  out.shellMeshes.push(body);
  // bail / lug (CAD: torus at +Y)
  const lugGeo = new THREE.TorusGeometry(3.2, 1.25, 20, 48);
  lugGeo.rotateY(Math.PI / 2);
  const lug = mk(lugGeo, M.shell, 0, R + 2.4, (L.cav_top + L.fb) / 2);
  base.add(lug); out.shellMeshes.push(lug);
  const neck = mk(rbox(4.2, 4, 6, 1.4), M.shell, 0, R - 0.2, (L.cav_top + L.fb) / 2);
  base.add(neck); out.shellMeshes.push(neck);
  // side USB-C port (−X), SOS key (+X), charging pads underneath
  base.add(mk(rbox(1.4, 9.4, 3.6, 1.2), M.epoxy, -R + 0.4, 0, L.z_tp + 1.9));
  const key = mk(rbox(2.2, 8, 4.2, 1.05), M.key, R + 0.5, 0, L.z_esp - 0.4);
  base.add(key);
  base.add(mk(rbox(0.3, 3.2, 0.6, 0.15), M.keyAccent, R + 1.62, 0, L.z_esp - 0.4, false));
  for (const y of [-9, 9]) base.add(mk(cylZ(1.1, 0.4, 24), M.gold, 16, y, L.fb - 0.05));
  out.baseGroup = part('Shell', base, 0, 0, 0, -46);
  out.sosKey = key;

  // Lid: domed black glass with metal bezel, logo and status LED.
  const lid = new THREE.Group();
  const zt = L.cav_top + 0.04; // tiny gap avoids coplanar z-fighting with the shell rim
  const bezel = mk(latheZ([[R - 1.75, zt], [R, zt], ...arc(R - 0.7, zt + 0.25, 0.7, 0, Math.PI / 2, 6), [R - 1.75, zt + 0.95]], 128), M.bezel);
  lid.add(bezel);
  const dome = mk(latheZ([[0, zt + 1.75], [8, zt + 1.7], [14, zt + 1.55], [19, zt + 1.25], [21.6, zt + 0.95], [22.15, zt + 0.55], [22.1, zt + 0.02], [0, zt + 0.02]], 128), M.glass);
  lid.add(dome);
  out.shellMeshes.push(bezel, dome);
  const logo = logoDecal(colorway.logo, 15);
  logo.position.set(0, -1.8, zt + 1.77);
  lid.add(logo);
  const led = mk(cylZ(0.75, 0.2, 20), M.led, 0, 12.5, zt + 1.62, false);
  lid.add(led);
  const glow = ledGlow(); glow.position.set(0, 12.5, zt + 2.0); lid.add(glow);
  out.lidGroup = part('Shell', lid, 0, 0, 0, 34);
  out.led = led; out.ledGlow = glow; out.logo = logo;

  // Cord (two strands rising from the bail).
  const cordMat = M.cord;
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, R + 2.4 + 1.2, (L.cav_top + L.fb) / 2 + s * 0.6),
      new THREE.Vector3(s * 3, R + 12, (L.cav_top + L.fb) / 2 - 1.5),
      new THREE.Vector3(s * 11, R + 45, (L.cav_top + L.fb) / 2 - 6),
      new THREE.Vector3(s * 20, R + 90, (L.cav_top + L.fb) / 2 - 12),
    ]);
    const cord = mk(new THREE.TubeGeometry(c, 80, 0.85, 10, false), cordMat);
    root.add(cord);
    (out.strapParts = out.strapParts || []).push(cord);
  }

  const { parts, wires } = internals(M, false, L, out);
  out.parts = [out.baseGroup, out.lidGroup, ...parts];
  out.wires = wires;
  out.parts.forEach((p) => root.add(p));
  root.add(wires);
  out.dims = { label: 'Ø48 × 16.7 mm', w: 48, h: 48, d: L.zt - L.fb };
  out.bounds = { min: new THREE.Vector3(-26, -26, L.fb), max: new THREE.Vector3(26, 30, L.zt + 2) };
  return out;
}

// ---------------------------------------------------------------- wristband
export function buildWristband(M, colorway) {
  const L = layout(true);
  const root = new THREE.Group(); // CAD frame: +Z = display (up), straps along ±Y
  const out = { L, root, isWrist: true, shellMeshes: [] };
  const W = 48, D = 36, H = L.cav_top - L.fb;

  const base = new THREE.Group();
  const caseMesh = mk(slab(W, D, H, 9, 2.6, 16, 6), M.shell, 0, 0, L.fb);
  base.add(caseMesh); out.shellMeshes.push(caseMesh);
  const cav = mk(slab(44.4, 32.4, L.cav_top + 0.01, 7.5, 0.01, 16, 1), M.cavity, 0, 0, L.ft);
  cav.castShadow = false;
  base.add(cav);
  // strap lugs
  for (const s of [-1, 1]) {
    const lug = mk(slab(26, 9, 7.2, 3.2, 2.2, 10, 4), M.shell, 0, s * (D / 2 + 2.5), L.fb + 1.6);
    base.add(lug); out.shellMeshes.push(lug);
    const pin = new THREE.CylinderGeometry(0.9, 0.9, 23, 16); pin.rotateZ(Math.PI / 2);
    base.add(mk(pin, M.steel, 0, s * (D / 2 + 5.4), L.fb + 4.6));
  }
  // underside: optical window, sensor ring, charging pads
  const ring = mk(cylZ(7.2, 0.8, 48), M.key, L.hr_x, 0, L.fb - 0.3);
  base.add(ring);
  const win = mk(cylZ(5.5, 0.6, 48), M.window, L.hr_x, 0, L.fb - 0.55, false);
  base.add(win);
  out.hrWindow = win;
  for (const y of [-9, 9]) base.add(mk(cylZ(1.1, 0.4, 24), M.gold, 16, y, L.fb - 0.1));
  // side USB-C port (−X) and SOS key (+X)
  base.add(mk(rbox(1.4, 9.4, 3.6, 1.2), M.epoxy, -W / 2 + 0.4, 0, L.z_tp + 1.9));
  const key = mk(rbox(2.4, 8, 4.4, 1.1), M.key, W / 2 + 0.6, 0, L.z_esp - 1.4);
  base.add(key);
  base.add(mk(rbox(0.3, 3.2, 0.6, 0.15), M.keyAccent, W / 2 + 1.82, 0, L.z_esp - 1.4, false));
  out.sosKey = key;
  out.baseGroup = part('Shell', base, 0, 0, 0, -46);

  // Lid with glass display, logo and LED.
  const lid = new THREE.Group();
  const lidShell = mk(slab(W, D, L.lid_t, 9, 1.0, 16, 4), M.bezel, 0, 0, L.cav_top);
  lid.add(lidShell); out.shellMeshes.push(lidShell);
  const glass = mk(slab(W - 3.4, D - 3.4, 1.1, 7.6, 0.55, 16, 4), M.glass, 0, 0, L.zt - 0.75);
  lid.add(glass); out.shellMeshes.push(glass);
  const logo = logoDecal(colorway.logo, 15);
  logo.position.set(0, -1.6, L.zt + 0.37);
  lid.add(logo);
  const led = mk(cylZ(0.7, 0.2, 20), M.led, 0, 12.2, L.zt + 0.27, false);
  lid.add(led);
  const glow = ledGlow(); glow.position.set(0, 12.2, L.zt + 0.7); lid.add(glow);
  out.lidGroup = part('Shell', lid, 0, 0, 0, 34);
  out.led = led; out.ledGlow = glow; out.logo = logo;

  // Strap: one continuous silicone band looping under the case, with buckle.
  const zl = L.fb + 4.6, yl = D / 2 + 5.4;
  const pts = [new THREE.Vector3(0, yl, zl), new THREE.Vector3(0, yl + 5, zl - 2.2)];
  const a = 30, b = 25, c = -22;
  for (let i = 0; i <= 40; i++) {
    const th = THREE.MathUtils.degToRad(28 - (236 * i) / 40);
    pts.push(new THREE.Vector3(0, a * Math.cos(th), c + b * Math.sin(th)));
  }
  pts.push(new THREE.Vector3(0, -yl - 5, zl - 2.2), new THREE.Vector3(0, -yl, zl));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const strap = mk(sweepBand(curve, 22, 2.6, 240), M.strap);
  root.add(strap);
  out.strap = strap;
  out.strapParts = [strap];
  // buckle near the bottom of the loop
  const bp = curve.getPointAt(0.56), bt = curve.getTangentAt(0.56);
  const buckle = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 8, 4), M.chrome);
  frame.visible = false;
  const bar1 = mk(rbox(25, 2.2, 4.6, 0.9), M.chrome); bar1.position.set(0, -2.6, 0);
  const bar2 = mk(rbox(25, 2.2, 4.6, 0.9), M.chrome); bar2.position.set(0, 2.6, 0);
  const side1 = mk(rbox(1.8, 7.4, 4.6, 0.8), M.chrome); side1.position.set(12.4, 0, 0);
  const side2 = mk(rbox(1.8, 7.4, 4.6, 0.8), M.chrome); side2.position.set(-12.4, 0, 0);
  buckle.add(bar1, bar2, side1, side2, frame);
  buckle.position.copy(bp);
  buckle.rotation.x = Math.atan2(bt.z, bt.y);
  root.add(buckle);
  out.strapParts.push(buckle);
  // strap holes
  for (let i = 0; i < 6; i++) {
    const t = 0.66 + i * 0.035;
    const p = curve.getPointAt(t), tg = curve.getTangentAt(t);
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(1, 0, 0), tg).normalize();
    const hole = mk(cylZ(0.85, 0.2, 16), M.cavity.clone(), 0, 0, 0, false);
    hole.material.side = THREE.FrontSide;
    hole.position.copy(p).addScaledVector(n, -1.32);
    hole.lookAt(hole.position.clone().addScaledVector(n, -1));
    root.add(hole);
    out.strapParts.push(hole);
  }

  const { parts, wires } = internals(M, true, L, out);
  out.parts = [out.baseGroup, out.lidGroup, ...parts];
  out.wires = wires;
  out.parts.forEach((p) => root.add(p));
  root.add(wires);
  out.dims = { label: '48 × 36 × 18.2 mm', w: 48, h: 36, d: L.zt - L.fb };
  out.bounds = { min: new THREE.Vector3(-30, -36, -48), max: new THREE.Vector3(30, 36, L.zt + 1) };
  return out;
}
