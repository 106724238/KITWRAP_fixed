// Electronic modules, modelled in the CAD frame (mm, Z up) with the same
// footprints and local origins as the OpenSCAD modules in cad/.
import * as THREE from 'three';
import { rbox, cylZ, wire } from './geometry.js';
import { markingTexture } from './materials.js';

export function mk(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

const box = (sx, sy, sz) => new THREE.BoxGeometry(sx, sy, sz);

/** Bare PCB (centred, thickness t) with optional castellated edge pads. */
function pcb(M, x, y, t, mat, castellated = 0) {
  const g = new THREE.Group();
  g.add(mk(rbox(x, y, t, 0.5, 2), mat));
  if (castellated) {
    const pitch = (y - 2.4) / (castellated - 1);
    for (let i = 0; i < castellated; i++) {
      const yy = -y / 2 + 1.2 + i * pitch;
      for (const sx of [-1, 1]) {
        g.add(mk(box(1.1, 1.0, 0.06), M.gold, sx * (x / 2 - 0.55), yy, t / 2 + 0.02, false));
        g.add(mk(cylZ(0.42, t + 0.02, 12), M.gold, sx * (x / 2 - 0.05), yy, 0, false));
      }
    }
  }
  return g;
}

function smd(M, g, x, y, z, sx = 1.0, sy = 0.5, mat) {
  g.add(mk(box(sx * 0.7, sy, 0.35), mat || M.epoxy, x, y, z + 0.17, false));
  for (const dx of [-1, 1]) g.add(mk(box(sx * 0.18, sy, 0.36), M.tin, x + dx * sx * 0.42, y, z + 0.18, false));
}

function qfn(M, g, x, y, z, s, h, lines) {
  const chip = mk(rbox(s, s, h, 0.12, 1), M.epoxy, x, y, z + h / 2);
  g.add(chip);
  if (lines) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.92, s * 0.92), new THREE.MeshBasicMaterial({ map: markingTexture(lines), transparent: true, depthWrite: false }));
    p.position.set(x, y, z + h + 0.01);
    g.add(p);
  }
}

/** ESP32-C3 Super Mini: 22.5 × 18 mm board, USB-C at +Y, ceramic antenna at −Y. */
export function esp32(M) {
  const g = new THREE.Group();
  g.add(pcb(M, 18, 22.5, 1.0, M.pcbBlack, 8));
  // USB-C receptacle overhanging the +Y edge
  // mid-mount receptacle: body straddles the board (top ≈ 1.6 mm above copper)
  g.add(mk(rbox(8.9, 7.4, 3.0, 1.3, 3), M.steel, 0, 8.6, 0.1));
  g.add(mk(rbox(7.0, 0.4, 1.9, 0.85, 2), M.epoxy, 0, 12.25, 0.1, false));
  // MCU (ESP32-C3FH4, QFN32 5 × 5 mm)
  qfn(M, g, 0, 1.5, 0.5, 5, 0.85, ['ESP32-C3', 'FH4']);
  // 40 MHz crystal
  g.add(mk(rbox(2.0, 1.6, 0.55, 0.15), M.tin, 4.2, 1.6, 0.5 + 0.28));
  // ceramic chip antenna near −Y edge
  g.add(mk(rbox(5.2, 1.6, 1.0, 0.15), M.ceramic, 0, -9.6, 0.5 + 0.5));
  g.add(mk(box(1.0, 1.7, 0.08), M.tin, -2.9, -9.6, 0.54, false));
  g.add(mk(box(1.0, 1.7, 0.08), M.tin, 2.9, -9.6, 0.54, false));
  // LDO regulator, BOOT/RESET buttons, LED and passives
  g.add(mk(rbox(2.9, 1.6, 1.1, 0.1), M.epoxy, -4.6, 4.6, 0.5 + 0.55));
  for (const bx of [-5.4, 5.4]) {
    g.add(mk(rbox(3.0, 2.2, 0.9, 0.2), M.tin, bx, -4.6, 0.5 + 0.45));
    g.add(mk(cylZ(0.55, 0.5, 16), M.epoxy, bx, -4.6, 0.5 + 1.1));
  }
  g.add(mk(box(1.0, 0.6, 0.35), M.led, 4.6, 5.6, 0.5 + 0.18, false));
  smd(M, g, -1.8, 5.6, 0.5); smd(M, g, 1.8, 5.6, 0.5, 1.0, 0.5, M.cap); smd(M, g, -3.2, -1.8, 0.5, 1, 0.5, M.cap);
  smd(M, g, 3.4, -1.8, 0.5); smd(M, g, -1.5, -6.6, 0.5, 1, 0.5, M.cap); smd(M, g, 1.5, -6.6, 0.5);
  return g;
}

/** MAX30102 breakout (14 × 14 mm). Optical face is +Z (flipped when mounted). */
export function max30102(M) {
  const g = new THREE.Group();
  g.add(pcb(M, 14, 14, 1.2, M.pcbPurple));
  g.add(mk(rbox(5.6, 3.3, 1.55, 0.15), M.epoxy, 0, 1, 0.6 + 0.78));
  const glass = mk(rbox(4.8, 2.5, 0.1, 0.05), new THREE.MeshPhysicalMaterial({ color: 0x111820, roughness: 0.05, clearcoat: 1 }), 0, 1, 0.6 + 1.58, false);
  g.add(glass);
  g.add(mk(cylZ(0.55, 0.1, 16), M.ledRed, -1.3, 1, 0.6 + 1.62, false));
  g.add(mk(cylZ(0.55, 0.1, 16), M.ledIR, 0, 1, 0.6 + 1.62, false));
  g.add(mk(box(1.3, 1.3, 0.1), M.pcbBlue, 1.35, 1, 0.6 + 1.62, false));
  g.add(mk(rbox(2, 2, 0.8, 0.1), M.epoxy, -4, -3.5, 0.6 + 0.4));
  g.add(mk(rbox(2, 2, 0.8, 0.1), M.epoxy, 4, -3.5, 0.6 + 0.4));
  smd(M, g, -4.5, 4.2, 0.6); smd(M, g, 4.5, 4.2, 0.6, 1, 0.5, M.cap);
  for (const xx of [-5.2, -1.7, 1.7, 5.2]) g.add(mk(box(1.5, 0.9, 0.08), M.gold, xx, -6.2, 0.64, false));
  return { group: g, glow: glass };
}

/** MPU6050 / GY-521 style breakout (21 × 16 mm). */
export function mpu6050(M) {
  const g = new THREE.Group();
  g.add(pcb(M, 21, 16, 1.2, M.pcbBlue));
  qfn(M, g, 0, 0.5, 0.6, 4, 0.9, ['MPU', '6050']);
  g.add(mk(rbox(2.9, 1.6, 1.1, 0.1), M.epoxy, -6.2, 3.2, 0.6 + 0.55));
  for (const [x, y] of [[-6, -3.6], [6, 4.5], [6, -3.6], [3.2, 4.8]]) smd(M, g, x, y, 0.6, 1, 0.5, x > 0 ? M.cap : M.epoxy);
  g.add(mk(box(1.0, 0.6, 0.35), M.ledRed, -3.4, -4.8, 0.78, false));
  for (const xx of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) {
    g.add(mk(box(1.6, 1.0, 0.07), M.gold, xx, -7, 0.64, false));
    g.add(mk(cylZ(0.5, 1.25, 12), M.epoxy, xx, -7, 0, false));
  }
  return g;
}

/** TP4056 USB-C single-cell charger (26 × 17 mm). Port at −X. */
export function tp4056(M) {
  const g = new THREE.Group();
  g.add(pcb(M, 26, 17, 1.2, M.pcbBlue));
  g.add(mk(rbox(7.4, 9.0, 3.2, 1.3, 3), M.steel, -9.7, 0, 0.6 + 1.6));
  g.add(mk(rbox(0.4, 7.0, 2.0, 0.9, 2), M.epoxy, -13.45, 0, 2.2, false));
  // TP4056 SOP-8 + DW01A + FS8205 protection
  g.add(mk(rbox(5.0, 4.0, 1.5, 0.15), M.epoxy, 2, 3, 0.6 + 0.75));
  for (let i = 0; i < 4; i++) for (const sy of [-1, 1]) g.add(mk(box(0.4, 1.0, 0.25), M.tin, 0.5 + i * 1.27 - 0.4, 3 + sy * 2.4, 0.72, false));
  g.add(mk(rbox(3.0, 1.6, 1.0, 0.1), M.epoxy, 8, -3.5, 0.6 + 0.5));
  g.add(mk(rbox(3.0, 3.0, 0.9, 0.1), M.epoxy, 3, -3.5, 0.6 + 0.45));
  g.add(mk(box(1.6, 0.8, 0.4), M.ledRed, 9, 6, 0.8, false));
  g.add(mk(box(1.6, 0.8, 0.4), new THREE.MeshStandardMaterial({ color: 0x1dbd56, emissive: 0x1dbd56, emissiveIntensity: 0.6 }), 9, 3.9, 0.8, false));
  smd(M, g, 5, 6, 0.6); smd(M, g, -1.4, -6, 0.6, 1, 0.5, M.cap); smd(M, g, -3.2, 5.6, 0.6, 1.2, 0.6, M.cap);
  for (const [x, y] of [[12, 6], [12, -6], [12, 2], [12, -2]]) g.add(mk(box(1.8, 2.2, 0.07), M.gold, x, y, 0.64, false));
  return g;
}

/** Li-Po pouch cell 28 × 18 × 4 mm with protection strip and leads (+X end). */
export function battery(M) {
  const g = new THREE.Group();
  g.add(mk(rbox(28, 18, 4, 1.4, 4), M.lipo, 0, 0, 2));
  g.add(mk(rbox(5.2, 18.4, 4.3, 0.6, 2), M.kapton, 11.8, 0, 2.05));
  const lbl = mk(rbox(13, 9, 0.12, 0.2, 1), new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.6 }), -3, 0, 4.03, false);
  g.add(lbl);
  const t = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshBasicMaterial({ map: markingTexture(['3.7V Li-Po', '28x18x4']), transparent: true, depthWrite: false }));
  t.position.set(-3, 0, 4.1); g.add(t);
  g.add(mk(wire([[14, 3.5, 2], [16.5, 3.8, 2.4], [18.5, 5, 4]], 0.35), M.wireRed));
  g.add(mk(wire([[14, -3.5, 2], [16.5, -3.8, 2.4], [18.5, -5, 4]], 0.35), M.wireBlack));
  return g;
}

/** Coin vibration motor Ø8 × 2.7 mm. */
export function motor(M) {
  const g = new THREE.Group();
  g.add(mk(cylZ(4, 2.7, 40), M.steel, 0, 0, 1.35));
  g.add(mk(cylZ(3.7, 0.12, 40), M.chrome, 0, 0, 2.76, false));
  g.add(mk(cylZ(1.8, 0.1, 24), new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.6 }), 0, 0, 2.84, false));
  g.add(mk(wire([[-3.6, 1.2, 0.6], [-6, 1.6, 1.2], [-7.5, 3, 3]], 0.25), M.wireRed));
  g.add(mk(wire([[-3.6, -1.2, 0.6], [-6, -1.6, 1.2], [-7.5, -3, 3]], 0.25), M.wireBlue));
  return g;
}

/** Motor driver mini-board: S8050 transistor (TO-92) + 1N4148 + 1 kΩ. */
export function driver(M) {
  const g = new THREE.Group();
  g.add(mk(rbox(7, 5, 1, 0.4), M.pcbGreen, 0, 0, 0.5));
  const to92 = new THREE.CylinderGeometry(1.5, 1.5, 1.8, 20, 1, false, 0, Math.PI * 1.25);
  to92.rotateX(Math.PI / 2);
  g.add(mk(to92, M.epoxy, -1.2, 0, 1.9));
  const d = new THREE.CylinderGeometry(0.6, 0.6, 2.2, 14); d.rotateZ(Math.PI / 2);
  g.add(mk(d, new THREE.MeshPhysicalMaterial({ color: 0xc8502a, roughness: 0.1, transmission: 0.3, transparent: true, opacity: 0.9 }), 1.8, 0, 1.3));
  g.add(mk(box(0.4, 1.25, 1.22), M.epoxy, 1.0, 0, 1.3, false));
  smd(M, g, 1.8, 1.7, 1.0);
  return g;
}

/** Slide power switch. */
export function slideSwitch(M) {
  const g = new THREE.Group();
  g.add(mk(rbox(8.6, 3.8, 3.2, 0.4), M.steel, 0, 0, 0));
  g.add(mk(rbox(2.8, 1.8, 1.6, 0.3), M.epoxy, 1.2, 0, 2.0));
  return g;
}

/** 6 × 6 mm tactile switch for the SOS key (plunger along +X). */
export function tact(M) {
  const g = new THREE.Group();
  g.add(mk(rbox(6, 6, 3.5, 0.3), M.epoxy, 0, 0, 0));
  g.add(mk(rbox(0.4, 6.2, 3.7, 0.1), M.steel, 2.6, 0, 0, false));
  const p = new THREE.CylinderGeometry(1.7, 1.7, 1.4, 20); p.rotateZ(Math.PI / 2);
  g.add(mk(p, M.epoxy, 3.6, 0, 0));
  return g;
}

/** Interconnect wiring between modules, in product coordinates. */
export function harness(M, isWrist, L) {
  const g = new THREE.Group();
  const r = 0.28;
  // TP4056 out → ESP32 5V/GND
  g.add(mk(wire([[L.tp_x + 11, 6, L.z_tp + 0.8], [L.tp_x + 13, 7, L.z_tp + 3], [6, 8.2, L.z_esp - 1.4]], r), M.wireRed));
  g.add(mk(wire([[L.tp_x + 11, -6, L.z_tp + 0.8], [L.tp_x + 13.5, -7.5, L.z_tp + 3], [6, -8.2, L.z_esp - 1.4]], r), M.wireBlack));
  // I²C bus: MPU6050 → ESP32 (SDA/SCL)
  const mx = L.mpu_x;
  g.add(mk(wire([[mx - 1.5, -7, L.z_mpu + 0.9], [mx - 6, -11, L.z_mpu + 5], [-4, -12.2, L.z_esp - 4], [-8, -8.2, L.z_esp - 0.8]], r), M.wireYellow));
  g.add(mk(wire([[mx + 1.5, -7, L.z_mpu + 0.9], [mx - 3, -12, L.z_mpu + 6], [-2, -13, L.z_esp - 4], [-8, -6.2, L.z_esp - 0.8]], r), M.wireBlue));
  if (isWrist) {
    g.add(mk(wire([[L.hr_x + 1.7, 6.2, L.z_hr - 0.9], [L.hr_x - 3, 11, L.z_hr + 6], [-9, 9, L.z_esp - 3], [-8, 6.2, L.z_esp - 0.8]], r), M.wireYellow));
  }
  return g;
}
