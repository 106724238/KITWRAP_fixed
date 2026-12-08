// Geometry helpers. All dimensions are millimetres in the CAD frame (Z up),
// matching cad/kitwrap_live_demo.scad.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Rounded box centred at origin (CAD Z-up: sx along X, sy along Y, sz along Z). */
export function rbox(sx, sy, sz, r = 0.3, seg = 3) {
  const rr = Math.max(0.01, Math.min(r, sx / 2 - 0.01, sy / 2 - 0.01, sz / 2 - 0.01));
  return new RoundedBoxGeometry(sx, sy, sz, seg, rr);
}

/**
 * Plan-view rounded rectangle extruded along +Z with rounded (bevelled) edges.
 * Final footprint is exactly w × h and height is exactly d, starting at z = 0.
 */
export function slab(w, h, d, cornerR, edgeR, curveSeg = 10, bevelSeg = 5) {
  const b = Math.min(edgeR, d / 2 - 0.01, w / 2 - 0.5, h / 2 - 0.5);
  const shape = roundedRectShape(w - 2 * b, h - 2 * b, Math.max(0.2, cornerR - b));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b,
    bevelSegments: bevelSeg, curveSegments: curveSeg,
  });
  g.translate(0, 0, b);
  g.computeVertexNormals();
  return g;
}

/** Cylinder whose axis is CAD Z. */
export function cylZ(r, h, seg = 32, rTop) {
  const g = new THREE.CylinderGeometry(rTop == null ? r : rTop, r, h, seg);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Lathe around CAD Z from (radius, z) points. */
export function latheZ(points, seg = 96) {
  const g = new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Points along a quarter-circle fillet, for lathe profiles. */
export function arc(cx, cz, r, a0, a1, n = 8) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return out;
}

/**
 * Sweeps a rounded-rectangle cross-section (width along X, thickness in the
 * curve plane) along a curve lying in the CAD Y–Z plane. Used for straps.
 */
export function sweepBand(curve, width, thickness, segments = 160, closed = false) {
  const prof = [];
  const pr = Math.min(thickness / 2, 1.1);
  const pn = 4;
  const hw = width / 2, ht = thickness / 2;
  const corners = [[hw - pr, ht - pr, 0], [-hw + pr, ht - pr, Math.PI / 2], [-hw + pr, -ht + pr, Math.PI], [hw - pr, -ht + pr, Math.PI * 1.5]];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= pn; i++) {
      const a = a0 + (Math.PI / 2) * (i / pn);
      prof.push([cx + Math.cos(a) * pr, cy + Math.sin(a) * pr]);
    }
  }
  const pos = [], idx = [];
  const P = prof.length;
  const N = segments;
  const pt = new THREE.Vector3(), tan = new THREE.Vector3(), nrm = new THREE.Vector3();
  const X = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i <= N; i++) {
    const t = closed ? i / N : i / N;
    curve.getPointAt(t % 1 === 0 && closed && i === N ? 0 : t, pt);
    curve.getTangentAt(t % 1 === 0 && closed && i === N ? 0 : t, tan);
    nrm.crossVectors(X, tan).normalize(); // in-plane normal
    for (let j = 0; j < P; j++) {
      const [px, py] = prof[j];
      pos.push(pt.x + px, pt.y + nrm.y * py, pt.z + nrm.z * py);
    }
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < P; j++) {
      const a = i * P + j, b = i * P + ((j + 1) % P), c = (i + 1) * P + j, d = (i + 1) * P + ((j + 1) % P);
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Flexible wire between points (CAD frame). */
export function wire(points, radius = 0.32) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.4);
  return new THREE.TubeGeometry(curve, Math.max(12, points.length * 10), radius, 8, false);
}
