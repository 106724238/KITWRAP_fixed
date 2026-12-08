// Physically-based materials tuned for a dark studio environment.
import * as THREE from 'three';

export const COLORWAYS = {
  black: { label: 'Midnight Black', shell: 0x15171c, bezel: 0x2d3038, glass: 0x040506, strap: 0x141519, logo: '#e9edf3' },
  white: { label: 'Pearl White', shell: 0xe6e8ec, bezel: 0xb9bec7, glass: 0x0a0b0e, strap: 0xdfe2e7, logo: '#e9edf3' },
  pink: { label: 'Blush Pink', shell: 0xd9a7b4, bezel: 0xc9a0a6, glass: 0x0b0a0c, strap: 0xd49aaa, logo: '#f6e8ec' },
};

const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);

export function createMaterials() {
  const m = {
    // enclosure
    shell: phys({ color: 0x15171c, roughness: 0.42, metalness: 0.0, clearcoat: 0.55, clearcoatRoughness: 0.28, side: THREE.FrontSide }),
    cavity: std({ color: 0x0b0c0f, roughness: 0.85, metalness: 0, side: THREE.BackSide }),
    glass: phys({ color: 0x040506, roughness: 0.03, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.52, reflectivity: 0.6, specularIntensity: 1 }),
    bezel: phys({ color: 0x2d3038, roughness: 0.22, metalness: 1.0, clearcoat: 0.3 }),
    chrome: std({ color: 0xd8dce3, roughness: 0.12, metalness: 1.0 }),
    steel: std({ color: 0x9aa1ab, roughness: 0.3, metalness: 1.0 }),
    strap: phys({ color: 0x141519, roughness: 0.62, metalness: 0, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x30343c) }),
    cord: std({ color: 0x101114, roughness: 0.85, metalness: 0 }),
    key: phys({ color: 0x24272e, roughness: 0.3, metalness: 0.6, clearcoat: 0.6 }),
    keyAccent: std({ color: 0xe14b3b, emissive: 0xe14b3b, emissiveIntensity: 0.25, roughness: 0.4 }),
    window: phys({ color: 0x1a2a3a, roughness: 0.05, metalness: 0, transmission: 0.6, thickness: 0.6, transparent: true, opacity: 0.8 }),
    // electronics
    pcbGreen: std({ color: 0x0f4f33, roughness: 0.48, metalness: 0.05 }),
    pcbBlack: std({ color: 0x111317, roughness: 0.5, metalness: 0.05 }),
    pcbBlue: std({ color: 0x123f7a, roughness: 0.48, metalness: 0.05 }),
    pcbPurple: std({ color: 0x3b1f5c, roughness: 0.48, metalness: 0.05 }),
    gold: std({ color: 0xd6ad5c, roughness: 0.28, metalness: 1.0 }),
    copper: std({ color: 0xc27a45, roughness: 0.35, metalness: 1.0 }),
    epoxy: std({ color: 0x15161a, roughness: 0.55, metalness: 0.0 }),
    ceramic: std({ color: 0xd9d3c3, roughness: 0.6, metalness: 0.0 }),
    cap: std({ color: 0xb08a5a, roughness: 0.5, metalness: 0.1 }),
    tin: std({ color: 0xc9ccd1, roughness: 0.25, metalness: 1.0 }),
    lipo: phys({ color: 0xc9ced6, roughness: 0.32, metalness: 0.85, clearcoat: 0.2 }),
    kapton: phys({ color: 0xe0a21a, roughness: 0.3, metalness: 0, clearcoat: 0.6, transparent: true, opacity: 0.92 }),
    wireRed: std({ color: 0xc8312a, roughness: 0.5 }),
    wireBlack: std({ color: 0x121214, roughness: 0.5 }),
    wireYellow: std({ color: 0xe0b02a, roughness: 0.5 }),
    wireBlue: std({ color: 0x2e6fd6, roughness: 0.5 }),
    plasticWhite: std({ color: 0xe9e7e1, roughness: 0.55 }),
    // lights
    led: std({ color: 0x3d7dff, emissive: 0x3d7dff, emissiveIntensity: 2.2, roughness: 0.2 }),
    ledRed: std({ color: 0xff2d2d, emissive: 0xff2d2d, emissiveIntensity: 1.2, roughness: 0.2 }),
    ledIR: std({ color: 0x4a1020, emissive: 0x8a1530, emissiveIntensity: 0.6, roughness: 0.2 }),
  };
  return m;
}

export function applyColorway(m, key) {
  const c = COLORWAYS[key] || COLORWAYS.black;
  m.shell.color.setHex(c.shell);
  m.bezel.color.setHex(c.bezel);
  m.glass.color.setHex(c.glass);
  m.strap.color.setHex(c.strap);
  m.shell.roughness = key === 'black' ? 0.42 : 0.36;
  m.bezel.roughness = key === 'black' ? 0.22 : 0.16;
  return c;
}

/** Laser-etched style logo (shield + heart + wordmark) on a transparent canvas. */
export function logoTexture(color = '#e9edf3', wordmark = true) {
  const W = 1024, H = wordmark ? 640 : 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.strokeStyle = color; g.fillStyle = color; g.lineJoin = 'round'; g.lineCap = 'round';
  const cx = W / 2, top = 70, s = 2.3;
  g.lineWidth = 15;
  g.beginPath();
  g.moveTo(cx, top);
  g.lineTo(cx + 34 * s, top + 12 * s);
  g.lineTo(cx + 34 * s, top + 40 * s);
  g.bezierCurveTo(cx + 34 * s, top + 64 * s, cx + 18 * s, top + 82 * s, cx, top + 92 * s);
  g.bezierCurveTo(cx - 18 * s, top + 82 * s, cx - 34 * s, top + 64 * s, cx - 34 * s, top + 40 * s);
  g.lineTo(cx - 34 * s, top + 12 * s);
  g.closePath();
  g.stroke();
  g.lineWidth = 13;
  const hy = top + 38 * s;
  g.beginPath();
  g.moveTo(cx, hy + 30 * s);
  g.bezierCurveTo(cx - 30 * s, hy + 8 * s, cx - 20 * s, hy - 16 * s, cx, hy - 4 * s);
  g.bezierCurveTo(cx + 20 * s, hy - 16 * s, cx + 30 * s, hy + 8 * s, cx, hy + 30 * s);
  g.stroke();
  if (wordmark) {
    g.font = '600 112px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    if ('letterSpacing' in g) g.letterSpacing = '10px';
    g.fillText('KITWRAP', cx, H - 70);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { texture: t, aspect: W / H };
}

/** Tiny laser marking for chips. */
export function markingTexture(lines, color = '#9aa0aa') {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  const size = lines.length > 2 ? 34 : 42;
  g.font = `600 ${size}px ui-monospace, Menlo, Consolas, monospace`;
  lines.forEach((l, i) => g.fillText(l, 128, 128 + (i - (lines.length - 1) / 2) * size * 1.25));
  g.beginPath(); g.arc(40, 40, 10, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
