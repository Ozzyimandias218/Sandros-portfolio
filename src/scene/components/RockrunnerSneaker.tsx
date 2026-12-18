import * as THREE from 'three';
import {
  ROCKRUNNER_UV_H_MAX,
  ROCKRUNNER_UV_H_MIN,
  createRockrunnerTongueTexture,
  createRockrunnerUpperTextures,
  type PbrTextureSet,
} from '../avatarOutfitTextures';
import type { Vec3Tuple } from '../cameraMath';

// 1:1 Valentino Garavani Rockrunner proportions (EU 42-43, meters; toe -Z, heel +Z)
const Z_TOE = -0.200;
const Z_HEEL = 0.088;
const SHOE_LEN = Z_HEEL - Z_TOE; // 0.288m

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

/** Normalized longitudinal parameter f in [0 = toe tip, 1 = heel back]. */
function zToF(z: number): number {
  return clamp((z - Z_TOE) / SHOE_LEN, 0, 1);
}

/**
 * Evaluates a sleek, athletic Italian low-top runner half-width at normalized
 * longitudinal coordinate f in [0 = toe tip, 1 = heel back].
 * Rounded almond toe (never blocky), snug sculpted arch, tailored heel.
 */
function sampleHalfWidth(f: number): number {
  if (f <= 0 || f >= 1) return 0;
  // Crisp blunt-rounded Italian runner toe curve (matches Turn 5 front-3/4 photo)
  const toeCurve = f < 0.28 ? Math.pow(Math.sin((f / 0.28) * Math.PI * 0.5), 0.56) : 1;
  // Smooth rounded heel curve (f = 0.78..1.0)
  const heelCurve = f > 0.78 ? Math.pow(Math.sin(((1 - f) / 0.22) * Math.PI * 0.5), 0.68) : 1;
  // Ball-of-foot fullness around f = 0.30, slim gently nipped waist at f = 0.58, heel at f = 0.80
  const base =
    0.042 +
    Math.exp(-Math.pow((f - 0.30) / 0.20, 2)) * 0.0085 -
    Math.exp(-Math.pow((f - 0.58) / 0.14, 2)) * 0.0036 -
    smoothstep(0.62, 0.90, f) * 0.0038;
  return base * toeCurve * heelCurve;
}

/** Evaluates a closed perimeter point for angle theta in [0, 2*PI) (0 = heel +Z, PI = toe -Z). */
function samplePerimeter(theta: number, scaleX = 1, scaleZ = 1): [number, number] {
  const ca = Math.cos(theta); // +1 heel, -1 toe
  const sa = Math.sin(theta); // +1 right (+X), -1 left (-X)
  const f = (1 + ca) * 0.5;
  const zMid = (Z_TOE + Z_HEEL) * 0.5;
  const z = zMid + ca * (SHOE_LEN * 0.5) * scaleZ;
  const hw = sampleHalfWidth(f) * scaleX;
  const x = Math.sign(sa) * hw;
  return [x, z];
}

/** Sporty upward toe spring (front rocker) and subtle rear heel bevel lift. */
function outsoleBottomY(f: number): number {
  const toeRock = Math.pow(smoothstep(0.20, 0.0, f), 1.95) * 0.0095;
  const heelRock = Math.pow(smoothstep(0.92, 1.0, f), 1.9) * 0.0032;
  return toeRock + heelRock;
}

/** Sharp triangular sawtooth tread profile matching the Rockrunner rubber sole. */
function sawtoothOffset(f: number): number {
  const toothCount = 19;
  const phase = (f * toothCount) % 1;
  const tri = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
  const env = smoothstep(0.008, 0.055, f) * smoothstep(0.992, 0.945, f);
  return (1 - tri) * 0.0052 * env;
}

/** Top seam of the serrated matte-black rubber outsole with subtle wrapped toe-tip bumper. */
function outsoleTopY(f: number): number {
  const base = outsoleBottomY(f) + 0.0072 + smoothstep(0.55, 0.96, f) * 0.0022;
  const tipWrap = f < 0.045 ? Math.pow(1 - f / 0.045, 1.35) * 0.0115 : 0;
  return base + tipWrap;
}

/** Top seam of the signature warm biscuit-tan tapered EVA midsole (measured 1:1 from side photo). */
function midsoleTopY(f: number): number {
  const bot = outsoleTopY(f);
  // Crisp slim forefoot (~6.8mm) flaring smoothly into a classic runner heel wedge (~21.5mm)
  const archWave = -Math.exp(-Math.pow((f - 0.42) / 0.14, 2)) * 0.0012;
  const thickness =
    0.0068 +
    smoothstep(0.14, 0.88, f) * 0.0148 +
    archWave -
    (f < 0.07 ? Math.pow(1 - f / 0.07, 1.6) * 0.0042 : 0);
  return bot + Math.max(0.0022, thickness);
}

/**
 * Centerline/collar upper height profile hTop(f) measured 1:1 from the side photo:
 *   - Plump steep rounded athletic-runner toe nose (f = 0..0.18)
 *   - Smooth gentle vamp slope to eyestay start (f = 0.18..0.30)
 *   - Steady diagonal lacing instep climb up to top eyelet peak (f = 0.30..0.62)
 *   - Sleek low-cut scooped ankle-bone U-dip (f = 0.62..0.82)
 *   - Crisp curved Achilles rear heel-counter peak (f = 0.82..0.95)
 */
function upperTopY(f: number): number {
  if (f <= 0) return midsoleTopY(0) + 0.007;
  const toeStart = midsoleTopY(0.02) + 0.004;
  // Steep circular-arc rise right at the nose so the charcoal toe cap reads plump & rounded, never pointy!
  const toeArc = f < 0.18 ? Math.pow(Math.sin((f / 0.18) * Math.PI * 0.5), 0.34) : 1;
  const noseRise = toeArc * 0.0315;
  const vampSlope = smoothstep(0.16, 0.30, f) * 0.011;
  const instepClimb = smoothstep(0.28, 0.61, f) * 0.036;
  const ankleDip = -Math.exp(-Math.pow((f - 0.77) / 0.092, 2)) * 0.024;
  const heelPeak = smoothstep(0.78, 0.945, f) * 0.028;
  const backRoll = -Math.pow(smoothstep(0.945, 1.0, f), 1.5) * 0.010;
  return toeStart + noseRise + vampSlope + instepClimb + ankleDip + heelPeak + backRoll;
}

/** Half-width of the collar throat opening / lace gap at f in [0, 1] (0 over closed vamp). */
function openingHalfWidth(f: number): number {
  if (f < 0.27) return 0;
  const laceOpen = smoothstep(0.27, 0.60, f) * 0.0165;
  const collarBulge = Math.exp(-Math.pow((f - 0.77) / 0.115, 2)) * 0.0115;
  const heelClose = f > 0.87 ? Math.pow(smoothstep(1.0, 0.87, f), 0.72) : 1;
  return (laceOpen + collarBulge) * heelClose;
}

/**
 * Evaluates a point on the exact silky-smooth 3D Rockrunner shoe upper surface:
 *   f in [0, 1]: longitudinal toe -> heel
 *   side in {-1, +1}: medial / lateral side
 *   s in [0, 1]: 0 at midsole edge -> 1 at vamp centerline / eyestay edge / collar rim
 */
function evalUpperPoint(f: number, side: number, s: number): [number, number, number] {
  const cf = clamp(f, 0.001, 0.999);
  const zBase = Z_TOE + cf * SHOE_LEN;
  const hw = sampleHalfWidth(cf) * 0.975;
  const yBot = midsoleTopY(cf) - 0.0015;
  const yTop = upperTopY(cf);
  const openHW = openingHalfWidth(cf);

  // Subtle inward-forward heel lean at the very top Achilles peak (signature runner silhouette!)
  const heelLeanZ = -smoothstep(0.75, 1.0, cf) * Math.pow(s, 1.35) * 0.0165;
  // Minimal late top-edge roll-back so the lower leather toe bumper stays proud & steep!
  const toeRollZ = smoothstep(0.11, 0.0, cf) * Math.pow(s, 2.2) * 0.0075;
  const z = zBase + heelLeanZ + toeRollZ;

  // Plump athletic runner cross-section across the toe cap, crisp sculpted quarter & heel walls
  const isVamp = smoothstep(0.40, 0.06, cf);
  const isHeel = smoothstep(0.68, 0.94, cf);

  const ang = s * Math.PI * 0.5;
  const expX = 1.48 - isVamp * 0.44 + isHeel * 0.48;
  const expY = 1.08 - isVamp * 0.14 - isHeel * 0.08;

  const xBlend = Math.pow(Math.cos(ang), expX);
  const yBlend = Math.pow(Math.sin(ang), expY);

  const x = side * (openHW + (hw - openHW) * xBlend);
  const y = yBot + (yTop - yBot) * yBlend;
  return [x, y, z];
}

/** Reverses triangle winding and mirrors X so left/right shoes stay FrontSide-clean. */
function mirrorGeometryX(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = src.clone();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, -pos.getX(i));
  }
  if (geo.index) {
    const arr = geo.index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    geo.index.needsUpdate = true;
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
      pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
      pos.setXYZ(i + 2, x1, y1, z1);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Builds a closed, sharply detailed serrated matte-black rubber outsole. */
function createOutsoleGeometry(): THREE.BufferGeometry {
  const segs = 128; // high ring resolution so every single sawtooth lug is crisp!
  const pos: number[] = [];
  const idx: number[] = [];

  const botRing = 0;
  for (let i = 0; i < segs; i++) {
    const th = (i / segs) * Math.PI * 2;
    const [x, z] = samplePerimeter(th, 1.035, 1.016);
    const f = zToF(z);
    // Crisp integrated triangular shark-tooth lugs (no boxy bars!)
    const y = Math.max(0, outsoleBottomY(f) + sawtoothOffset(f));
    pos.push(x, y, z);
  }
  const topRing = segs;
  for (let i = 0; i < segs; i++) {
    const th = (i / segs) * Math.PI * 2;
    const [x, z0] = samplePerimeter(th, 1.022, 1.015);
    const f = zToF(z0);
    // Subtle crisp tiny bumper lug projection right at the rounded toe nose
    const tipLug = f < 0.035 ? (sawtoothOffset(f) > 0.0015 ? -0.0014 : 0) : 0;
    pos.push(x, outsoleTopY(f), z0 + tipLug);
  }
  const botCenter = pos.length / 3;
  pos.push(0, 0.0025, -0.045);
  const topCenter = pos.length / 3;
  pos.push(0, 0.0085, -0.045);

  for (let i = 0; i < segs; i++) {
    const n = (i + 1) % segs;
    // Outward sidewall
    idx.push(botRing + i, botRing + n, topRing + i);
    idx.push(botRing + n, topRing + n, topRing + i);
    // Top cap (+Y)
    idx.push(topCenter, topRing + i, topRing + n);
    // Bottom cap (-Y)
    idx.push(botCenter, botRing + n, botRing + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Builds the crisp beveled biscuit-tan/camel tapered EVA midsole with classic runner heel flare. */
function createMidsoleGeometry(): THREE.BufferGeometry {
  const segs = 72;
  const pos: number[] = [];
  const idx: number[] = [];

  const rings = [
    { t: 0.0, sx: 1.026, sz: 1.014, heelFlare: 0.0045 },
    { t: 0.14, sx: 1.032, sz: 1.016, heelFlare: 0.0048 }, // crisp bottom bevel edge
    { t: 0.84, sx: 1.002, sz: 1.004, heelFlare: 0.0012 }, // slight sleek upward taper
    { t: 1.0, sx: 0.968, sz: 0.992, heelFlare: -0.0005 }, // crisp chamfer tucking into upper
  ];

  const ringStarts: number[] = [];
  for (const r of rings) {
    ringStarts.push(pos.length / 3);
    for (let i = 0; i < segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const [x, z0] = samplePerimeter(th, r.sx, r.sz);
      const f = zToF(z0);
      const z = z0 + smoothstep(0.76, 1.0, f) * r.heelFlare;
      const y = outsoleTopY(f) - 0.0008 + (midsoleTopY(f) - (outsoleTopY(f) - 0.0008)) * r.t;
      pos.push(x, y, z);
    }
  }
  const botCenter = pos.length / 3;
  pos.push(0, 0.008, -0.045);
  const topCenter = pos.length / 3;
  pos.push(0, 0.022, -0.045);

  for (let ri = 0; ri < rings.length - 1; ri++) {
    const a0 = ringStarts[ri];
    const b0 = ringStarts[ri + 1];
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      idx.push(a0 + i, a0 + n, b0 + i, a0 + n, b0 + n, b0 + i);
    }
  }
  const first = ringStarts[0];
  const last = ringStarts[rings.length - 1];
  for (let i = 0; i < segs; i++) {
    const n = (i + 1) % segs;
    idx.push(topCenter, last + i, last + n);
    idx.push(botCenter, first + n, first + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the single silky-smooth closed Rockrunner shoe upper mesh (both sides
 * seamlessly meeting at the toe nose, vamp centerline, and rear heel seam)
 * mapped 1:1 to our 1024×512 side-profile PBR canvas.
 */
function createShoeUpperGeometry(): THREE.BufferGeometry {
  const segF = 60;
  const segS = 22;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let is = 0; is <= segS; is++) {
      const s = is / segS;
      for (let iF = 0; iF <= segF; iF++) {
        // Non-uniform spacing clusters extra smoothness at the curved toe & heel tips
        const lin = iF / segF;
        const f = 0.5 - 0.5 * Math.cos(lin * Math.PI);
        const [x, y, z] = evalUpperPoint(f, side, s);
        pos.push(x, y, z);

        // Side-profile 1:1 UV projection with gentle dome lift so the charcoal toe cap
        // and crisp 7.5mm olive-brown suede mudguard band stay accurate from side & front-3/4!
        const isVamp = smoothstep(0.38, 0.02, f);
        const domeLift = isVamp * Math.pow(s, 2.2) * 0.0085;
        const fUv = clamp(zToF(z) + isVamp * Math.pow(s, 2.2) * 0.012, 0, 1);
        const hUv = y + domeLift;
        const vUv = clamp((hUv - ROCKRUNNER_UV_H_MIN) / (ROCKRUNNER_UV_H_MAX - ROCKRUNNER_UV_H_MIN), 0, 1);
        uv.push(fUv, vUv);
      }
    }
    for (let is = 0; is < segS; is++) {
      for (let iF = 0; iF < segF; iF++) {
        const a = base + is * (segF + 1) + iF;
        const b = a + 1; // +f (+Z)
        const c = a + (segF + 1); // +s (+Y)
        const d = c + 1;
        // For side = +1: dF = +Z, dS = +Y -> cross(+Y, +Z) = +X outward => (a, c, b)
        if (side === 1) {
          idx.push(a, c, b, b, c, d);
        } else {
          idx.push(a, b, c, b, d, c);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sleek low-profile 13.5mm-tall beveled 3D Rockstud heel stabilizer clip hugging
 * flush against `evalUpperPoint` right along the midsole rim (f in [0.70, 1.0])
 * + 11 crisp outward-facing square-base pyramid Rockstud transforms.
 */
function createRockstudClipAndStuds(): {
  clipGeo: THREE.BufferGeometry;
  studTransforms: Array<{ pos: Vec3Tuple; quat: THREE.Quaternion }>;
} {
  const fStart = 0.705;
  const clipHeightMeters = 0.0138;
  const segHalf = 20;
  const totalU = segHalf * 2;

  /** Solves surface parameter `s` matching a target absolute height `hAboveSole` above midsoleTopY(f). */
  const sForHeightAboveSole = (f: number, hAboveSole: number): number => {
    const span = Math.max(0.02, upperTopY(f) - midsoleTopY(f));
    const frac = clamp(hAboveSole / span, 0, 0.6);
    const isHeel = smoothstep(0.68, 0.94, f);
    const expY = 1.08 - isHeel * 0.08;
    return clamp((2 / Math.PI) * Math.asin(Math.pow(frac, 1 / expY)), 0, 0.85);
  };

  const sampleClipArc = (idxU: number) => {
    const isOuter = idxU <= segHalf;
    const t = isOuter ? idxU / segHalf : (totalU - idxU) / segHalf;
    const f = fStart + (1 - fStart) * (1 - Math.pow(1 - t, 1.32));
    const side = isOuter ? 1 : -1;
    // Crisp pill-rounded front nose matching Valentino's molded horizontal TPU strap
    const nose = Math.pow(smoothstep(0, 0.095, t), 0.58);
    const hTop = 0.002 + nose * clipHeightMeters;
    const sBot = 0.0;
    const sTop = sForHeightAboveSole(f, hTop);
    const outThick = 0.0008 + nose * 0.0022;
    return { f, side, t, sBot, sTop, outThick };
  };

  const outNormalAt = (f: number, side: number, s: number): THREE.Vector3 => {
    const p = evalUpperPoint(f, side, s);
    const pf = evalUpperPoint(Math.min(0.999, f + 0.008), side, s);
    const ps = evalUpperPoint(f, side, Math.min(0.99, s + 0.03));
    const tf = new THREE.Vector3(pf[0] - p[0], pf[1] - p[1], pf[2] - p[2]);
    const ts = new THREE.Vector3(ps[0] - p[0], ps[1] - p[1], ps[2] - p[2]);
    const n = side === 1 ? ts.cross(tf) : tf.cross(ts);
    if (n.lengthSq() < 1e-10 || f > 0.995) {
      return new THREE.Vector3(side * 0.02, 0.02, 1).normalize();
    }
    return n.normalize();
  };

  const pos: number[] = [];
  const idx: number[] = [];
  const addRow = (sFrac: number, thickMult: number, inset = 0) => {
    const start = pos.length / 3;
    for (let i = 0; i <= totalU; i++) {
      const { f, side, sBot, sTop, outThick } = sampleClipArc(i);
      const s = sBot + (sTop - sBot) * sFrac;
      const p = evalUpperPoint(f, side, s);
      const n = outNormalAt(f, side, s);
      const d = outThick * thickMult - inset;
      pos.push(p[0] + n.x * d, p[1] + n.y * d, p[2] + n.z * d);
    }
    return start;
  };

  const rInBot = addRow(0.0, 0, 0.002);
  const rOutBot = addRow(0.0, 1.04);
  const rOutMid = addRow(0.84, 1.0);
  const rOutTop = addRow(1.0, 0.56);
  const rInTop = addRow(1.0, 0, 0.002);

  const stitchStrip = (a0: number, b0: number) => {
    for (let i = 0; i < totalU; i++) {
      idx.push(a0 + i, b0 + i, a0 + i + 1, a0 + i + 1, b0 + i, b0 + i + 1);
    }
  };
  stitchStrip(rOutBot, rOutMid);
  stitchStrip(rOutMid, rOutTop);
  stitchStrip(rOutTop, rInTop);
  stitchStrip(rInBot, rOutBot);
  idx.push(rInBot, rInTop, rOutBot, rOutBot, rInTop, rOutTop);
  idx.push(rInBot + totalU, rOutBot + totalU, rInTop + totalU, rOutBot + totalU, rOutTop + totalU, rInTop + totalU);

  const clipGeo = new THREE.BufferGeometry();
  clipGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  clipGeo.setIndex(idx);
  clipGeo.computeVertexNormals();

  // 9 crisp full-sized square-base pyramid Rockstuds (4 outer, 1 center rear, 4 inner — exact side photo rhythm)
  const zAxis = new THREE.Vector3(0, 0, 1);
  const upAxis = new THREE.Vector3(0, 1, 0);
  const studTransforms: Array<{ pos: Vec3Tuple; quat: THREE.Quaternion }> = [];
  const studFracU = [
    0.115, 0.215, 0.315, 0.415,
    0.50,
    0.585, 0.685, 0.785, 0.885,
  ];
  for (const fu of studFracU) {
    const isOuter = fu <= 0.5;
    const t = isOuter ? fu / 0.5 : (1 - fu) / 0.5;
    const f = fu === 0.5 ? 0.998 : fStart + (1 - fStart) * (1 - Math.pow(1 - t, 1.32));
    const side = fu === 0.5 ? 1 : isOuter ? 1 : -1;
    const sMid = sForHeightAboveSole(f, clipHeightMeters * 0.54);
    const p = evalUpperPoint(f, side, sMid);
    const n = outNormalAt(f, side, sMid);
    const horizN = new THREE.Vector3(n.x, 0.02, n.z).normalize();
    const right = new THREE.Vector3().crossVectors(upAxis, horizN).normalize();
    const orthoUp = new THREE.Vector3().crossVectors(horizN, right).normalize();
    const basis = new THREE.Matrix4().makeBasis(right, orthoUp, horizN);
    const quat = new THREE.Quaternion().setFromRotationMatrix(basis);
    if (horizN.lengthSq() < 0.01) quat.setFromUnitVectors(zAxis, horizN);
    studTransforms.push({
      pos: [p[0] + n.x * 0.0053, p[1] + n.y * 0.001 + 0.0002, p[2] + n.z * 0.0053],
      quat,
    });
  }

  return { clipGeo, studTransforms };
}

/** Plush rounded matte-black padded ankle collar piping & recessed dark inner lining cavity. */
function createCollarAndLining(): {
  collarRimGeo: THREE.BufferGeometry;
  liningGeo: THREE.BufferGeometry;
} {
  const rimPts: THREE.Vector3[] = [];
  const fMin = 0.58;
  const fMax = 0.994;
  const steps = 18;
  // Outer side front->heel
  for (let i = 0; i <= steps; i++) {
    const f = fMin + (fMax - fMin) * (i / steps);
    const [x, y, z] = evalUpperPoint(f, 1, 0.995);
    rimPts.push(new THREE.Vector3(x * 0.99, y + 0.0024, z));
  }
  // Inner side heel->front
  for (let i = steps - 1; i >= 0; i--) {
    const f = fMin + (fMax - fMin) * (i / steps);
    const [x, y, z] = evalUpperPoint(f, -1, 0.995);
    rimPts.push(new THREE.Vector3(x * 0.99, y + 0.0024, z));
  }
  const curve = new THREE.CatmullRomCurve3(rimPts, true, 'centripetal', 0.4);
  const collarRimGeo = new THREE.TubeGeometry(curve, 48, 0.0058, 10, true);

  // Recessed hollow inner ankle lining dropping from the collar rim down to the footbed
  const seg = rimPts.length;
  const pos: number[] = [];
  const idx: number[] = [];
  const sampled = curve.getPoints(seg);
  for (let i = 0; i < seg; i++) {
    const p = sampled[i];
    pos.push(p.x * 0.92, p.y - 0.001, p.z);
  }
  for (let i = 0; i < seg; i++) {
    const p = sampled[i];
    pos.push(p.x * 0.72, 0.026, p.z * 0.88 + 0.004);
  }
  const floorIdx = pos.length / 3;
  pos.push(0, 0.026, 0.028);
  for (let i = 0; i < seg; i++) {
    const n = (i + 1) % seg;
    // Inward-facing lining wall
    idx.push(i, i + 1 === seg ? 0 : i + 1, seg + i);
    idx.push(n, seg + n, seg + i);
    idx.push(floorIdx, seg + n, seg + i);
  }
  const liningGeo = new THREE.BufferGeometry();
  liningGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  liningGeo.setIndex(idx);
  liningGeo.computeVertexNormals();

  return { collarRimGeo, liningGeo };
}

/** Sculpted curved padded calfskin tongue rising smoothly beneath the laces & eyestay. */
function createTongueGeometry(): THREE.BufferGeometry {
  const segU = 12;
  const segV = 18;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = tucked down at vamp throat, 1 = rounded crown tip rising above laces
    const f = 0.275 + v * 0.43;
    const crownLift = Math.pow(smoothstep(0.58, 1.0, v), 1.25) * 0.026;
    const [, yRef, zRef] = evalUpperPoint(Math.min(0.65, f), 1, 1.0);
    const z = zRef + Math.pow(smoothstep(0.70, 1.0, v), 1.35) * 0.009;
    const yBase = yRef + crownLift - 0.002;
    const roundTip = v > 0.78 ? Math.sqrt(Math.max(0.20, 1 - Math.pow((v - 0.78) / 0.22, 2))) : 1;
    const halfW = (0.016 + smoothstep(0.0, 0.75, v) * 0.0095) * roundTip;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const c = u * 2 - 1;
      const arch = (1 - c * c) * (0.0065 + smoothstep(0.3, 0.9, v) * 0.0035);
      pos.push(c * halfW, yBase + arch, z - (1 - c * c) * 0.004);
      uv.push(u, v);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates realistic flat woven ribbon geometry along a 3D curve (authentic
 * flat cotton sneaker laces rather than boxy bars or round ropes).
 */
function createFlatRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  halfWidth: number,
  halfThick: number,
  segLen = 14,
): THREE.BufferGeometry {
  const pts = curve.getPoints(segLen);
  const up = new THREE.Vector3(0, 1, 0);
  const pos: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= segLen; i++) {
    const p = pts[i];
    const tan = curve.getTangent(i / segLen).normalize();
    const ref = Math.abs(tan.y) > 0.92 ? new THREE.Vector3(0, 0, 1) : up;
    const bin = new THREE.Vector3().crossVectors(tan, ref).normalize();
    const norm = new THREE.Vector3().crossVectors(bin, tan).normalize();

    // 4-corner rounded-feeling flat oval ribbon cross-section
    const corners: [number, number][] = [
      [-halfWidth, 0],
      [0, halfThick],
      [halfWidth, 0],
      [0, -halfThick],
    ];
    for (const [cw, ct] of corners) {
      pos.push(
        p.x + bin.x * cw + norm.x * ct,
        p.y + bin.y * cw + norm.y * ct,
        p.z + bin.z * cw + norm.z * ct,
      );
    }
  }
  for (let i = 0; i < segLen; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      idx.push(a + k, b + k, a + kn, b + k, b + kn, a + kn);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Merges simple position/index BufferGeometries (matching attributes) into one draw call. */
function mergeIndexed(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];
  let offset = 0;
  for (const g of geos) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      norm.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + offset);
    }
    offset += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  out.setIndex(idx);
  return out;
}

/** Builds 6 pairs of criss-crossed flat woven laces + realistic tied bow (merged into 1 mesh). */
function createLacesAndBowGeometry(): {
  lacesGeo: THREE.BufferGeometry;
  eyeletsGeo: THREE.BufferGeometry;
} {
  const fRows = [0.305, 0.358, 0.412, 0.466, 0.520, 0.574];
  const eyeletPtsL: THREE.Vector3[] = [];
  const eyeletPtsR: THREE.Vector3[] = [];
  const eyeletParts: THREE.BufferGeometry[] = [];

  for (const f of fRows) {
    for (const side of [-1, 1]) {
      const [x, y, z] = evalUpperPoint(f, side, 0.90);
      const v = new THREE.Vector3(x * 0.98, y + 0.0005, z);
      if (side === -1) eyeletPtsL.push(v);
      else eyeletPtsR.push(v);
      const ring = new THREE.TorusGeometry(0.0022, 0.00075, 5, 10);
      ring.rotateX(Math.PI / 2 - 0.34);
      ring.rotateY(side * -0.4);
      ring.translate(x * 1.01, y + 0.001, z);
      eyeletParts.push(ring);
    }
  }

  const laceParts: THREE.BufferGeometry[] = [];
  const hw = 0.0033;
  const ht = 0.00115;

  // Bottom straight bar lace across lowest eyelets (classic factory Valentino lacing!)
  {
    const a = eyeletPtsL[0];
    const b = eyeletPtsR[0];
    const mid = new THREE.Vector3().lerpVectors(a, b, 0.5);
    mid.y += 0.0052;
    mid.z -= 0.0015;
    laceParts.push(createFlatRibbonGeometry(new THREE.CatmullRomCurve3([a, mid, b]), hw, ht, 10));
  }

  // Criss-crossing alternating under-over flat woven laces up to top eyelet pair
  for (let i = 0; i < fRows.length - 1; i++) {
    const a1 = eyeletPtsL[i];
    const b1 = eyeletPtsR[i + 1];
    const m1 = new THREE.Vector3().lerpVectors(a1, b1, 0.5);
    m1.y += 0.0072;
    laceParts.push(createFlatRibbonGeometry(new THREE.CatmullRomCurve3([a1, m1, b1]), hw, ht, 10));

    const a2 = eyeletPtsR[i];
    const b2 = eyeletPtsL[i + 1];
    const m2 = new THREE.Vector3().lerpVectors(a2, b2, 0.5);
    m2.y += 0.0086; // tiny crisp offset so overlapping lace strands stack cleanly
    laceParts.push(createFlatRibbonGeometry(new THREE.CatmullRomCurve3([a2, m2, b2]), hw, ht, 10));
  }

  // Tied top bow matching Turn 5 close-up photo: snug knot + 2 plump drooping loops + 2 tails
  const topL = eyeletPtsL[fRows.length - 1];
  const topR = eyeletPtsR[fRows.length - 1];
  const knot = new THREE.Vector3(0, (topL.y + topR.y) * 0.5 + 0.0095, (topL.z + topR.z) * 0.5);
  laceParts.push(
    createFlatRibbonGeometry(
      new THREE.CatmullRomCurve3([
        topL,
        knot.clone().add(new THREE.Vector3(-0.004, 0.001, -0.001)),
        knot,
      ]),
      hw,
      ht,
      6,
    ),
    createFlatRibbonGeometry(
      new THREE.CatmullRomCurve3([
        topR,
        knot.clone().add(new THREE.Vector3(0.004, 0.001, -0.001)),
        knot,
      ]),
      hw,
      ht,
      6,
    ),
  );
  // Central compact knot wrap
  const knotSphere = new THREE.SphereGeometry(0.0052, 10, 8);
  knotSphere.scale(1.15, 0.72, 0.92);
  knotSphere.translate(knot.x, knot.y + 0.001, knot.z);
  laceParts.push(knotSphere);

  // Two softly drooping rounded flat lace bow loops
  for (const side of [-1, 1]) {
    const loopCurve = new THREE.CatmullRomCurve3([
      knot.clone(),
      knot.clone().add(new THREE.Vector3(side * 0.015, 0.010, -0.006)),
      knot.clone().add(new THREE.Vector3(side * 0.029, 0.002, -0.014)),
      knot.clone().add(new THREE.Vector3(side * 0.021, -0.006, -0.008)),
      knot.clone().add(new THREE.Vector3(side * 0.006, -0.002, -0.002)),
    ]);
    laceParts.push(createFlatRibbonGeometry(loopCurve, hw * 0.95, ht, 14));

    // Gently curved hanging lace tail resting over the side eyestay
    const tailCurve = new THREE.CatmullRomCurve3([
      knot.clone().add(new THREE.Vector3(side * 0.002, -0.001, -0.001)),
      knot.clone().add(new THREE.Vector3(side * 0.011, -0.004, -0.018)),
      knot.clone().add(new THREE.Vector3(side * 0.019, -0.014, -0.034)),
    ]);
    laceParts.push(createFlatRibbonGeometry(tailCurve, hw * 0.85, ht, 8));
  }

  return {
    lacesGeo: mergeIndexed(laceParts),
    eyeletsGeo: mergeIndexed(eyeletParts),
  };
}

export interface RockrunnerAssets {
  outsoleGeo: THREE.BufferGeometry;
  midsoleGeo: THREE.BufferGeometry;
  upperGeo: THREE.BufferGeometry;
  upperGeoMirrored: THREE.BufferGeometry;
  clipGeo: THREE.BufferGeometry;
  studGeo: THREE.BufferGeometry;
  studTransforms: Array<{ pos: Vec3Tuple; quat: THREE.Quaternion }>;
  collarRimGeo: THREE.BufferGeometry;
  liningGeo: THREE.BufferGeometry;
  tongueGeo: THREE.BufferGeometry;
  lacesGeo: THREE.BufferGeometry;
  eyeletsGeo: THREE.BufferGeometry;
  upperTex: PbrTextureSet;
  tongueTex: THREE.CanvasTexture;
  outsoleMat: THREE.MeshStandardMaterial;
  midsoleMat: THREE.MeshStandardMaterial;
  upperMat: THREE.MeshStandardMaterial;
  clipMat: THREE.MeshStandardMaterial;
  studMat: THREE.MeshStandardMaterial;
  collarMat: THREE.MeshStandardMaterial;
  tongueMat: THREE.MeshStandardMaterial;
  laceMat: THREE.MeshStandardMaterial;
  eyeletMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createRockrunnerAssets(maxAnisotropy: number): RockrunnerAssets {
  const outsoleGeo = createOutsoleGeometry();
  const midsoleGeo = createMidsoleGeometry();
  const upperGeo = createShoeUpperGeometry();
  const upperGeoMirrored = mirrorGeometryX(upperGeo);
  const { clipGeo, studTransforms } = createRockstudClipAndStuds();
  const { collarRimGeo, liningGeo } = createCollarAndLining();
  const tongueGeo = createTongueGeometry();
  const { lacesGeo, eyeletsGeo } = createLacesAndBowGeometry();

  // Crisp flat-faceted square-base Valentino pyramid Rockstud oriented along local +Z
  // with subtle baked per-facet tonal contrast so all 4 pyramid planes read cleanly
  const rawStud = new THREE.ConeGeometry(0.0064, 0.0052, 4);
  rawStud.rotateY(Math.PI / 4);
  rawStud.rotateX(Math.PI / 2);
  const studGeo = rawStud.toNonIndexed();
  rawStud.dispose();
  studGeo.computeVertexNormals();
  const sNorm = studGeo.attributes.normal;
  const sColors = new Float32Array(sNorm.count * 3);
  const cTmp = new THREE.Color();
  for (let i = 0; i < sNorm.count; i++) {
    const nx = sNorm.getX(i);
    const ny = sNorm.getY(i);
    const nz = sNorm.getZ(i);
    if (nz < -0.5) cTmp.set('#3e412c');
    else if (ny > 0.35) cTmp.set('#a8ae86');
    else if (ny < -0.35) cTmp.set('#323522');
    else if (nx > 0) cTmp.set('#7f845e');
    else cTmp.set('#55593d');
    sColors[i * 3] = cTmp.r;
    sColors[i * 3 + 1] = cTmp.g;
    sColors[i * 3 + 2] = cTmp.b;
  }
  studGeo.setAttribute('color', new THREE.BufferAttribute(sColors, 3));

  const upperTex = createRockrunnerUpperTextures(maxAnisotropy);
  const tongueTex = createRockrunnerTongueTexture(maxAnisotropy);

  const outsoleMat = new THREE.MeshStandardMaterial({
    color: '#1b1d20',
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.25,
  });
  // Authentic warm sandy biscuit-tan EVA midsole
  const midsoleMat = new THREE.MeshStandardMaterial({
    color: '#d8ae78',
    roughness: 0.78,
    metalness: 0,
    envMapIntensity: 0.22,
  });
  // Single silky-smooth multi-material upper driven by calibrated 1024×512 PBR maps
  const upperMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: upperTex.map,
    bumpMap: upperTex.bumpMap,
    bumpScale: 0.0020,
    roughnessMap: upperTex.roughnessMap,
    roughness: 1,
    metalness: 0.03,
    envMapIntensity: 0.48,
  });
  const clipMat = new THREE.MeshStandardMaterial({
    color: '#4e5137',
    roughness: 0.56,
    metalness: 0.06,
    envMapIntensity: 0.42,
  });
  const studMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.38,
    metalness: 0.10,
    flatShading: true,
    envMapIntensity: 0.55,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#141619',
    roughness: 0.84,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const tongueMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: tongueTex,
    roughness: 0.44,
    metalness: 0.04,
    envMapIntensity: 0.48,
    side: THREE.DoubleSide,
  });
  const laceMat = new THREE.MeshStandardMaterial({
    color: '#343c24',
    roughness: 0.88,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const eyeletMat = new THREE.MeshStandardMaterial({
    color: '#28251a',
    roughness: 0.42,
    metalness: 0.35,
  });

  return {
    outsoleGeo,
    midsoleGeo,
    upperGeo,
    upperGeoMirrored,
    clipGeo,
    studGeo,
    studTransforms,
    collarRimGeo,
    liningGeo,
    tongueGeo,
    lacesGeo,
    eyeletsGeo,
    upperTex,
    tongueTex,
    outsoleMat,
    midsoleMat,
    upperMat,
    clipMat,
    studMat,
    collarMat,
    tongueMat,
    laceMat,
    eyeletMat,
    dispose: () => {
      outsoleGeo.dispose();
      midsoleGeo.dispose();
      upperGeo.dispose();
      upperGeoMirrored.dispose();
      clipGeo.dispose();
      studGeo.dispose();
      collarRimGeo.dispose();
      liningGeo.dispose();
      tongueGeo.dispose();
      lacesGeo.dispose();
      eyeletsGeo.dispose();
      upperTex.dispose();
      tongueTex.dispose();
      outsoleMat.dispose();
      midsoleMat.dispose();
      upperMat.dispose();
      clipMat.dispose();
      studMat.dispose();
      collarMat.dispose();
      tongueMat.dispose();
      laceMat.dispose();
      eyeletMat.dispose();
    },
  };
}

interface RockrunnerSneakerProps {
  side: 'left' | 'right';
  position: Vec3Tuple;
  rotationY: number;
  assets: RockrunnerAssets;
  shadowTexture: THREE.Texture;
}

/**
 * 1:1 sculpted Valentino Garavani Rockrunner Camouflage low-top sneaker pivoted
 * at bottom-center directly beneath the ankle (flush on y = 0, toe pointing -Z).
 */
export function RockrunnerSneaker({
  side,
  position,
  rotationY,
  assets,
  shadowTexture,
}: RockrunnerSneakerProps) {
  return (
    <group
      name={`rockrunner-sneaker-${side}`}
      position={position}
      rotation={[0, rotationY, 0]}
    >
      {/* Grounded elliptical soft contact shadow (keeps shoes planted on software WebGL too) */}
      <mesh position={[-0.006, 0.0018, -0.056]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <planeGeometry args={[0.165, 0.365]} />
        <meshBasicMaterial
          map={shadowTexture}
          transparent
          opacity={0.56}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* Clean matte charcoal-black ankle crew sock tucked neatly inside the jeans hem */}
      <mesh position={[0, 0.098, 0.022]} material={assets.collarMat} castShadow>
        <cylinderGeometry args={[0.030, 0.029, 0.058, 16]} />
      </mesh>

      {/* Single continuous serrated sawtooth matte-black rubber outsole */}
      <mesh geometry={assets.outsoleGeo} material={assets.outsoleMat} castShadow receiveShadow />

      {/* Crisp beveled warm biscuit-tan tapered EVA midsole */}
      <mesh geometry={assets.midsoleGeo} material={assets.midsoleMat} castShadow receiveShadow />

      {/* Silky-smooth anatomical upper with 1:1 1024×512 PBR camo/suede/leather panels */}
      <mesh
        geometry={side === 'right' ? assets.upperGeo : assets.upperGeoMirrored}
        material={assets.upperMat}
        castShadow
        receiveShadow
      />

      {/* Conformal beveled olive-drab Rockstud heel stabilizer clip + 11 pyramid studs */}
      <mesh geometry={assets.clipGeo} material={assets.clipMat} castShadow receiveShadow />
      {assets.studTransforms.map((st, i) => (
        <mesh
          key={i}
          geometry={assets.studGeo}
          position={st.pos}
          quaternion={st.quat}
          material={assets.studMat}
          castShadow
        />
      ))}

      {/* Plush matte-black padded ankle collar piping & recessed hollow inner lining */}
      <mesh geometry={assets.collarRimGeo} material={assets.collarMat} castShadow />
      <mesh geometry={assets.liningGeo} material={assets.collarMat} />

      {/* Sculpted curved padded leather tongue with woven VALENTINO GARAVANI label */}
      <mesh geometry={assets.tongueGeo} material={assets.tongueMat} castShadow />

      {/* Recessed eyelets & merged criss-crossed flat woven dark-olive laces + tied bow */}
      <mesh geometry={assets.eyeletsGeo} material={assets.eyeletMat} />
      <mesh geometry={assets.lacesGeo} material={assets.laceMat} castShadow />
    </group>
  );
}
