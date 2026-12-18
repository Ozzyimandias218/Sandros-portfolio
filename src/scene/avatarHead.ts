/**
 * Sculpted stylized-realistic 3D head, face, hair, and eye asset builder
 * modeled closely on Aleksandre Shanidze's portrait:
 *   - Youthful smooth rounded-oval face with gentle lifted rosy apple cheeks,
 *     softly curving U-oval jawline, and compact rounded chin with a subtle cleft
 *   - Dense grown-out (#5) fuzzy dark cool-ash-brown buzz cut with plush crown
 *     and temple volume, softly feathered rounded-square forehead hairline,
 *     slim tapered sideburns, and a deep smooth natural barber fade down the nape
 *   - Low, gently rising, softly feathered cool medium-dark ash-brown eyebrows
 *   - Deep-set, warm, hooded horizontal-almond dark olive-hazel-brown eyes with
 *     sculpted eyelid folds, plump smiling lower-eyelid puffs, seamless curved
 *     almond lens meshes (zero polygon stair-stepping), true circular irises,
 *     consistent catchlights, and clean animated upper-eyelid blink shutters
 *   - Natural straight slender-bridged nose with a softly rounded, gently
 *     downward-angled tip, compact tucked nostril wings, and subtle alar creases
 *   - Wide, warm closed-lip friendly smile with a sleek thin upper lip, fuller
 *     pillowy muted dusty-rose lower lip, upturned smile-corner dimples, and soft
 *     curved nasolabial folds
 *
 * Local head space (placed inside ProceduralAvatar's `rotation={[0, Math.PI, 0]}`):
 *   +Z = face front, +Y = up, +X = viewer's right (avatar's left), -X = viewer's left.
 *
 * Zero external fetches — 100% deterministic procedural geometry & PBR canvases.
 */

import * as THREE from 'three';

/** Matching warm-fair peachy skin base hex for seamless neck, ears, arms & hands. */
export const HEAD_SKIN_HEX = '#e8bfa3';

/** Subtle warm-rosy inner/rim ear tint. */
export const HEAD_EAR_SHADOW_HEX = '#d49d84';

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/** NaN-safe fractional power (always operates on |x| so negative inputs never yield NaN). */
function powAbs(x: number, p: number): number {
  return Math.pow(Math.abs(x), p);
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash3(x: number, y: number, z: number, seed: number): number {
  let n =
    Math.imul(x, 374761393) +
    Math.imul(y, 668265263) +
    Math.imul(z, 2147483647) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 3D value noise on the unit sphere (zero UV pole pinching or seams). */
function noise3(x: number, y: number, z: number, freq: number, seed: number): number {
  const fx = x * freq;
  const fy = y * freq;
  const fz = z * freq;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const ty = fy - iy;
  const tz = fz - iz;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);
  const uz = tz * tz * (3 - 2 * tz);

  const c000 = hash3(ix, iy, iz, seed);
  const c100 = hash3(ix + 1, iy, iz, seed);
  const c010 = hash3(ix, iy + 1, iz, seed);
  const c110 = hash3(ix + 1, iy + 1, iz, seed);
  const c001 = hash3(ix, iy, iz + 1, seed);
  const c101 = hash3(ix + 1, iy, iz + 1, seed);
  const c011 = hash3(ix, iy + 1, iz + 1, seed);
  const c111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

function fbm3(x: number, y: number, z: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += noise3(x, y, z, f, seed + i * 71) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.04;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------
// Shared anatomical landmark equations in unit-sphere (nx, ny, nz) space
// ---------------------------------------------------------------------------

const HEAD_BASE_RX = 0.089;
const HEAD_BASE_RY = 0.115;
const HEAD_BASE_RZ = 0.098;

const EYE_CENTER_X = 0.335;
const EYE_HALF_W = 0.168;

/** Evaluates relaxed horizontal-almond upper & lower eyelid `ny` at `t` in [-1 inner, +1 outer]. */
function evalEyeLids(t: number): { yUpper: number; yLower: number; yMid: number; yCrease: number } {
  const ct = clamp(t, -1, 1);
  const u = (ct + 1) * 0.5; // 0 = inner corner (near nose), 1 = outer corner (near temple)
  const sinU = Math.sin(u * Math.PI);
  // Subtle gentle upward tilt toward outer corner + warm relaxed almond aperture
  const baseline = 0.062 + 0.017 * u;
  // Slightly fuller medial-center upper arch (natural hooded expression)
  const archSkew = Math.sin(powAbs(u, 0.90) * Math.PI);
  const upperLift = powAbs(Math.max(0, archSkew), 0.76) * 0.049;
  // Gently flattened lower lid pushed softly upward by the lifted smiling cheeks
  const lowerDrop = powAbs(Math.max(0, sinU), 0.90) * 0.032;
  const yUpper = baseline + upperLift;
  const yLower = baseline - lowerDrop;
  // Natural low hooded upper-eyelid crease tucking closely toward the inner corner
  const creaseGap = 0.018 + powAbs(Math.max(0, sinU), 0.85) * 0.020 + u * 0.007;
  return {
    yUpper,
    yLower,
    yMid: (yUpper + yLower) * 0.5,
    yCrease: yUpper + creaseGap,
  };
}

/** Evaluates signed distance above the grown-out buzz-cut hairline (+ = inside hair). */
function evalHairlineInfo(nx: number, ny: number, nz: number): {
  dist: number;
  fadeWidth: number;
  crownWeight: number;
} {
  const ax = Math.abs(nx);
  // Broad, gently rounded-square forehead hairline with full natural vertical temples
  const templeDrop = smoothstep(0.47, 0.73, ax) * 0.135;
  const softWave =
    Math.cos(ax * Math.PI * 2.2) * 0.008 - Math.exp(-Math.pow((nx + 0.08) / 0.22, 2)) * 0.010;
  const frontLine = 0.455 + softWave - templeDrop;

  // Natural low ear arch + slim tapered sideburn just ahead of each tucked ear
  const earArch = Math.exp(-Math.pow((nz + 0.08) / 0.22, 2)) * 0.155;
  const sideburnDip = Math.exp(-Math.pow((nz - 0.30) / 0.115, 2)) * -0.175;
  const sideLine = -0.11 + earArch + sideburnDip;

  // Deep natural occiput & nape coverage fading smoothly down the lower back of the head
  const backLine = -0.71 + powAbs(ax, 1.85) * 0.24;

  const fw = smoothstep(0.22, 0.66, nz);
  const bw = smoothstep(-0.12, -0.52, nz);
  const sw = Math.max(0, 1 - fw - bw);
  const hairline = frontLine * fw + sideLine * sw + backLine * bw;

  // Crisp feathered fringe at forehead, smooth low taper fade at sides and back nape
  const fadeWidth = 0.044 * fw + 0.125 * sw + 0.245 * bw;
  // Plush fullness across top crown AND upper temples/sides (matches IMG_4444)
  const crownWeight =
    smoothstep(-0.08, 0.68, ny) * (0.72 + 0.28 * smoothstep(-0.8, 0.4, nz * 0.5 + 0.5));
  return { dist: ny - hairline, fadeWidth, crownWeight };
}

/** Evaluates center parting curve & upper/lower lip thickness for the wide friendly closed-lip smile. */
function evalSmileMouth(nx: number): {
  partY: number;
  upperH: number;
  lowerH: number;
  tNorm: number;
} {
  const halfW = 0.395;
  const ax = Math.abs(nx);
  const tNorm = clamp(ax / halfW, 0, 1);
  // Subtle natural friendly warmth
  const asym = nx > 0 ? 0.003 * tNorm * tNorm : 0;
  // Wide warm upturned closed-lip smile curve
  const partY = -0.506 + powAbs(tNorm, 1.92) * 0.078 + asym;
  const env = powAbs(Math.max(0, 1 - tNorm * tNorm), 0.78);
  // Sleek thin upper lip with subtle soft Cupid's bow peaks
  const bow =
    0.88 +
    0.16 * Math.exp(-Math.pow((tNorm - 0.24) / 0.16, 2)) -
    0.12 * Math.exp(-Math.pow(tNorm / 0.11, 2));
  const upperH = 0.025 * env * bow;
  // Signature fuller, softly pillowed lower lip matching the portrait
  const lowerFull = 0.86 + 0.20 * Math.exp(-Math.pow(tNorm / 0.52, 2));
  const lowerH = 0.074 * powAbs(Math.max(0, 1 - tNorm * tNorm), 0.68) * lowerFull;
  return { partY, upperH, lowerH, tNorm };
}

/** Evaluates Aleksandre's low, gently rising, softly feathered friendly brow spine. */
function evalBrow(ax: number): { y: number; halfH: number; mask: number } {
  // Inner head starts close & low near glabella, sweeps gently upward to soft rounded peak, tapers softly
  const t = clamp((ax - 0.125) / (0.615 - 0.125), 0, 1);
  const y =
    0.172 +
    t * 0.048 +
    Math.exp(-Math.pow((t - 0.66) / 0.28, 2)) * 0.020 -
    smoothstep(0.68, 1.0, t) * 0.020;
  // Natural soft fullness through inner-mid brow, gently tapered tail
  const halfH =
    0.036 *
    smoothstep(0.0, 0.18, t) *
    (1 - smoothstep(0.58, 1.0, t) * 0.58) *
    (1.0 - t * 0.10);
  const mask = smoothstep(0.10, 0.16, ax) * smoothstep(0.64, 0.56, ax);
  return { y, halfH, mask };
}

/**
 * Evaluates a point on the continuous sculpted head surface.
 * Guaranteed finite for every unit-sphere direction `(nx, ny, nz)`.
 */
export function sculptHeadPoint(
  nx: number,
  ny: number,
  nz: number,
  includeHairLift: boolean,
  softEyeRecess: boolean,
): [number, number, number] {
  const ax = Math.abs(nx);
  const sx = nx >= 0 ? 1 : -1;

  // Youthful smooth rounded-oval base cranium (meters; balanced natural proportions with body)
  let rx = HEAD_BASE_RX;
  let ry = HEAD_BASE_RY;
  let rz = HEAD_BASE_RZ;

  // Gentle natural fullness at upper temples/forehead and rear occiput
  if (ny > 0.10 && ny < 0.62 && ax > 0.58) {
    rx += smoothstep(0.58, 0.94, ax) * Math.exp(-Math.pow((ny - 0.36) / 0.22, 2)) * 0.0036;
  }
  if (ny > 0.02 && nz < -0.18) {
    rz += smoothstep(0.02, 0.62, ny) * smoothstep(-0.18, -0.74, nz) * 0.0085;
  }
  // Gentle flat-rounded youthful upper forehead plane
  if (nz > 0.42 && ny > 0.24 && ny < 0.72) {
    rz += smoothstep(0.42, 0.88, nz) * Math.exp(-Math.pow((ny - 0.44) / 0.20, 2)) * 0.0024;
  }

  // Smooth continuous youthful cheek fullness (gentle oval contour — never protruding sharply!)
  if (nz > 0.02 && ny < 0.24 && ny > -0.66) {
    const cheekSide =
      smoothstep(0.02, 0.68, nz) *
      Math.exp(-Math.pow((ny + 0.14) / 0.34, 2)) *
      smoothstep(0.22, 0.82, ax);
    rx += cheekSide * 0.0034;
    rz += cheekSide * 0.0032;
  }

  // Soft, smooth rounded U-oval jawline sweeping naturally into a compact rounded chin
  if (ny < -0.26) {
    const jawT = smoothstep(-0.26, -0.94, ny);
    rx -= powAbs(jawT, 1.38) * 0.0145;
    if (nz < -0.05) {
      rz -= jawT * smoothstep(-0.05, -0.70, nz) * 0.014;
    }
  }

  let x = nx * rx;
  let y = ny * ry;
  let z = nz * rz;

  // Front-face sculptural anatomy (strictly smooth & continuous)
  if (nz > 0.25) {
    const front = smoothstep(0.25, 0.72, nz);

    // 1. Subtle low brow ridge & glabella shelf (creates natural deep-set warm eyes)
    const brow = evalBrow(ax);
    if (brow.mask > 0.001) {
      const bEnv = Math.exp(-Math.pow((ny - brow.y) / 0.088, 2)) * brow.mask;
      z += bEnv * 0.0044 * front;
    }
    const glabella = Math.exp(-Math.pow(ax / 0.13, 2)) * Math.exp(-Math.pow((ny - 0.185) / 0.072, 2));
    z += glabella * 0.0034 * front;

    // 2. Smooth orbital eye socket + sculpted hooded upper lid & plump smiling lower-lid puff
    const eyeT = (ax - EYE_CENTER_X) / EYE_HALF_W;
    if (Math.abs(eyeT) < 1.55 && ny > -0.14 && ny < 0.24) {
      const dSock = Math.hypot((ax - EYE_CENTER_X) / 0.205, (ny - 0.084) / 0.098);
      if (dSock < 1.0) {
        const c = Math.cos(dSock * Math.PI * 0.5);
        z -= c * c * 0.0056 * front;
      }

      const lids = evalEyeLids(eyeT);
      const tEnv = smoothstep(1.22, 0.80, Math.abs(eyeT));
      // Soft hooded upper eyelid fold pad
      const upperFold = Math.exp(-Math.pow((ny - (lids.yUpper + 0.022)) / 0.024, 2)) * tEnv;
      z += upperFold * 0.0028 * front;
      // Subtle raised upper & lower lid rims framing the almond
      const upperRim = Math.exp(-Math.pow((ny - (lids.yUpper + 0.005)) / 0.012, 2)) * tEnv;
      const lowerRim = Math.exp(-Math.pow((ny - (lids.yLower - 0.005)) / 0.012, 2)) * tEnv;
      z += (upperRim * 0.0014 + lowerRim * 0.0013) * front;
      // Warm plump smiling lower-eyelid puff ("aegyo-sal") + subtle under-eye tear trough
      const lowerPuff = Math.exp(-Math.pow((ny - (lids.yLower - 0.028)) / 0.022, 2)) * tEnv;
      const tearTrough = Math.exp(-Math.pow((ny - (lids.yLower - 0.058)) / 0.018, 2)) * tEnv;
      z += (lowerPuff * 0.0022 - tearTrough * 0.0014) * front;

      // Gentle smooth recess under the seamless curved almond eye lens (never jagged!)
      if (softEyeRecess) {
        const halfH = Math.max(0.004, (lids.yUpper - lids.yLower) * 0.5);
        const dy = (ny - lids.yMid) / (halfH * 1.15);
        if (Math.abs(eyeT) < 1.04 && Math.abs(dy) < 1.0) {
          const cup = (1 - dy * dy) * smoothstep(1.04, 0.65, Math.abs(eyeT));
          z -= cup * 0.0018 * front;
        }
      }
    }

    // 3. Natural straight slender-bridged nose with softly rounded slightly downward tip (~2.1cm projection)
    if (ax < 0.34 && ny < 0.24 && ny > -0.40) {
      // Soft subtle nasion indentation between the inner eyes
      const nasion = Math.exp(-Math.pow(ax / 0.095, 2) - Math.pow((ny - 0.13) / 0.055, 2));
      z -= nasion * 0.0016 * front;

      const bridgeUp = smoothstep(0.19, 0.08, ny);
      const bridgeDown = smoothstep(-0.345, -0.245, ny);
      const bridgeSpan = bridgeUp * bridgeDown;
      const downT = clamp((0.14 - ny) / (0.14 - -0.255), 0, 1);

      // Slender straight ridge narrowing slightly mid-bridge, rounding smoothly into tip
      const ridgeW = 0.062 - Math.sin(downT * Math.PI) * 0.008 + powAbs(downT, 2.0) * 0.022;
      const ridgeHeight = 0.0026 + powAbs(downT, 0.92) * 0.0108;
      const ridge = Math.exp(-powAbs(ax / ridgeW, 2.1)) * bridgeSpan;
      // Soft tapered nasal sidewalls blending seamlessly into cheeks & inner eyes
      const wallW = ridgeW * 2.1 + downT * 0.036;
      const wall = Math.exp(-Math.pow(ax / wallW, 2)) * bridgeSpan;
      z += (ridge * ridgeHeight + wall * (0.0018 + downT * 0.0034)) * front;

      // Softly rounded, gently downward-angled nasal tip lobe (NaN-safe powAbs!)
      const tipEnv = Math.exp(-powAbs(ax / 0.088, 2.0) - powAbs((ny + 0.255) / 0.072, 2.0));
      z += tipEnv * 0.0044 * front;
      y -= tipEnv * 0.0022 * front;

      // Compact rounded softly tucked nostril wings (alae)
      const alaEnv = Math.exp(-Math.pow((ax - 0.118) / 0.062, 2) - Math.pow((ny + 0.268) / 0.052, 2));
      z += alaEnv * 0.0052 * front;
      x += sx * alaEnv * 0.0022 * front;

      // Subtle alar crease groove where nostril wing meets cheek
      const alarGroove = Math.exp(-Math.pow((ax - 0.186) / 0.026, 2) - Math.pow((ny + 0.268) / 0.050, 2));
      z -= alarGroove * 0.0014 * front;

      // Subtle recessed nostril pockets tucked underneath
      const nostril = Math.exp(-Math.pow((ax - 0.082) / 0.030, 2) - Math.pow((ny + 0.312) / 0.020, 2));
      z -= nostril * 0.0024 * front;
      y += nostril * 0.0010 * front;
    }

    // 4. Lifted soft apple-cheek mounds + curved nasolabial smile folds
    if (ny < 0.08 && ny > -0.56) {
      const apple = Math.exp(-Math.pow((ax - 0.45) / 0.22, 2) - Math.pow((ny + 0.16) / 0.18, 2));
      z += apple * 0.0058 * front;
      y += apple * 0.0014 * front;

      // Curved nasolabial fold descending from nose wing past upturned mouth corner
      const foldT = clamp((-0.24 - ny) / 0.24, 0, 1);
      const foldX = 0.20 + powAbs(foldT, 0.88) * 0.255;
      const foldSpan = smoothstep(-0.21, -0.28, ny) * smoothstep(-0.52, -0.43, ny);
      const foldCrease = Math.exp(-Math.pow((ax - foldX) / 0.030, 2)) * foldSpan;
      const foldRoll = Math.exp(-Math.pow((ax - (foldX + 0.056)) / 0.058, 2)) * foldSpan;
      z += (-foldCrease * 0.0016 + foldRoll * 0.0026) * front;
    }

    // 5. Subtle philtrum groove & wide warm closed-lip smile mounds
    if (ax < 0.49 && ny < -0.30 && ny > -0.66) {
      const philtrum = Math.exp(-Math.pow(ax / 0.036, 2) - Math.pow((ny + 0.39) / 0.050, 2));
      z -= philtrum * 0.0011 * front;

      const muzzle = Math.exp(-Math.pow(ax / 0.40, 2) - Math.pow((ny + 0.49) / 0.15, 2));
      z += muzzle * 0.0038 * front;

      const mouth = evalSmileMouth(nx);
      if (mouth.tNorm < 1.0) {
        const dy = ny - mouth.partY;
        const cornerFade = smoothstep(1.0, 0.72, mouth.tNorm);
        const partGroove = Math.exp(-Math.pow(dy / 0.010, 2)) * cornerFade;
        z -= partGroove * 0.0022 * front;
        if (dy > 0 && mouth.upperH > 0.002) {
          const u = dy / mouth.upperH;
          if (u < 1.0) z += Math.sin(u * Math.PI) * 0.0024 * cornerFade * front;
        }
        if (dy < 0 && mouth.lowerH > 0.002) {
          const u = -dy / mouth.lowerH;
          if (u < 1.0) z += Math.sin(powAbs(u, 0.85) * Math.PI) * 0.0046 * cornerFade * front;
        }
      }
      const cornerDimple = Math.exp(-Math.pow((ax - 0.415) / 0.040, 2) - Math.pow((ny + 0.428) / 0.034, 2));
      z -= cornerDimple * 0.0022 * front;
    }

    // 6. Mentolabial crease & soft rounded compact chin with tiny subtle center cleft
    if (ny < -0.56) {
      const mento = Math.exp(-Math.pow(ax / 0.22, 2) - Math.pow((ny + 0.635) / 0.044, 2));
      z -= mento * 0.0022 * front;

      const chin = Math.exp(-Math.pow(ax / 0.28, 2) - Math.pow((ny + 0.805) / 0.14, 2));
      z += chin * 0.0068 * front;
      y -= chin * 0.0022 * front;

      const cleft = Math.exp(-Math.pow(ax / 0.045, 2) - Math.pow((ny + 0.815) / 0.060, 2));
      z -= cleft * 0.0012 * front;
    }
  }

  // Plush grown-out (#5) fuzzy buzz-cut hair volume (thickest on crown & upper temples, smooth taper fade)
  if (includeHairLift) {
    const { dist, fadeWidth, crownWeight } = evalHairlineInfo(nx, ny, nz);
    if (dist > 0) {
      const fill = smoothstep(0, fadeWidth * 1.45, dist);
      const microFuzz = (fbm3(nx, ny, nz, 32, 3, 211) - 0.5) * 0.0018 * fill;
      const lift = fill * (0.0062 + crownWeight * 0.0072) + microFuzz;
      const len = Math.hypot(nx, ny, nz) || 1;
      x += (nx / len) * lift;
      y += (ny / len) * lift * (1.0 + crownWeight * 0.22);
      z += (nz / len) * lift;
    }
  }

  return [
    Number.isFinite(x) ? x : 0,
    Number.isFinite(y) ? y : 0,
    Number.isFinite(z) ? z : 0,
  ];
}

/**
 * Builds the high-density front-face-clustered sculpted head mesh (seamless
 * periodic wrap with welded seam normals and exact equirectangular UVs).
 */
export function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const segU = 96;
  const segV = 72;
  const stride = segU + 1;
  const pos = new Float32Array((segV + 1) * stride * 3);
  const uv = new Float32Array((segV + 1) * stride * 2);
  const idx: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const vLin = 1 - iv / segV; // 1 (+Y north pole) -> 0 (-Y south pole)
    const vWarp = clamp(vLin + 0.078 * Math.sin(vLin * Math.PI * 2), 0, 1);
    const theta = (1 - vWarp) * Math.PI;
    const sinT = Math.sin(theta);
    const ny = Math.cos(theta);

    for (let iu = 0; iu <= segU; iu++) {
      const uLin = iu / segU;
      const uWarp = uLin - 0.092 * Math.sin((uLin - 0.25) * Math.PI * 2);
      const phi = uWarp * Math.PI * 2;
      const nx = -Math.cos(phi) * sinT;
      const nz = Math.sin(phi) * sinT;

      const [x, y, z] = sculptHeadPoint(nx, ny, nz, true, true);
      const vi = iv * stride + iu;
      pos[vi * 3] = x;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = z;
      uv[vi * 2] = uWarp;
      uv[vi * 2 + 1] = vWarp;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  // Weld seam normals between iu = 0 and iu = segU and guard against zero-length pole normals
  const norm = geo.attributes.normal;
  for (let i = 0; i < norm.count; i++) {
    const x = norm.getX(i);
    const y = norm.getY(i);
    const z = norm.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      norm.setXYZ(i, 0, i < stride * 2 ? 1 : -1, 0);
    }
  }
  for (let iv = 0; iv <= segV; iv++) {
    const i0 = iv * stride;
    const i1 = i0 + segU;
    const mx = norm.getX(i0) + norm.getX(i1);
    const my = norm.getY(i0) + norm.getY(i1);
    const mz = norm.getZ(i0) + norm.getZ(i1);
    const l = Math.hypot(mx, my, mz) || 1;
    norm.setXYZ(i0, mx / l, my / l, mz / l);
    norm.setXYZ(i1, mx / l, my / l, mz / l);
  }
  norm.needsUpdate = true;
  return geo;
}

/**
 * Tight feathered velvet-fuzz outer hair shell hugging the dense grown-out buzz cut
 * so the crown & temple silhouette reads softly plush without any floating halo ring.
 */
export function createHairFuzzShellGeometry(): THREE.BufferGeometry {
  const segU = 72;
  const segV = 46;
  const stride = segU + 1;
  const pos = new Float32Array((segV + 1) * stride * 3);
  const uv = new Float32Array((segV + 1) * stride * 2);
  const idx: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const vLin = 1 - (iv / segV) * 0.86;
    const theta = (1 - vLin) * Math.PI;
    const sinT = Math.sin(theta);
    const ny = Math.cos(theta);

    for (let iu = 0; iu <= segU; iu++) {
      const uLin = iu / segU;
      const phi = uLin * Math.PI * 2;
      const nx = -Math.cos(phi) * sinT;
      const nz = Math.sin(phi) * sinT;

      const [bx, by, bz] = sculptHeadPoint(nx, ny, nz, true, false);
      const { dist, fadeWidth, crownWeight } = evalHairlineInfo(nx, ny, nz);
      const fill = smoothstep(0, fadeWidth * 1.35, dist);
      const tuft = (fbm3(nx, ny, nz, 54, 2, 509) - 0.35) * 0.0014;
      const offset = fill * (0.0008 + crownWeight * 0.0014 + tuft);
      const vi = iv * stride + iu;
      pos[vi * 3] = bx + nx * offset;
      pos[vi * 3 + 1] = by + ny * offset;
      pos[vi * 3 + 2] = bz + nz * offset;
      uv[vi * 2] = uLin;
      uv[vi * 2 + 1] = vLin;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates high-resolution 1536×768 equirectangular PBR head maps (albedo, bump,
 * roughness, plus stippled fuzzy hair alpha) evaluated directly in exact unit-sphere
 * `(nx, ny, nz)` coordinates so every brow stroke, eyelid crease, rosy apple cheek,
 * nasal sidewall shadow, nasolabial fold, lip tint, and buzz-cut fade locks
 * pixel-for-pixel onto `createSculptedHeadGeometry()`.
 */
function createHeadPbrTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  fuzzMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const W = 1536;
  const H = 768;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const cMap = make();
  const cBump = make();
  const cRough = make();
  const cFuzz = make();
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const ctxR = cRough.getContext('2d');
  const ctxF = cFuzz.getContext('2d');

  if (ctxM && ctxB && ctxR && ctxF) {
    const iM = ctxM.createImageData(W, H);
    const iB = ctxB.createImageData(W, H);
    const iR = ctxR.createImageData(W, H);
    const iF = ctxF.createImageData(W, H);

    // Fair warm-peachy ivory-pink base matching Aleksandre's portrait under warm café lighting
    const baseSkinR = 235;
    const baseSkinG = 194;
    const baseSkinB = 166;

    const sinPhiArr = new Float32Array(W);
    const cosPhiArr = new Float32Array(W);
    for (let px = 0; px < W; px++) {
      const phi = (px / (W - 1)) * Math.PI * 2;
      sinPhiArr[px] = Math.sin(phi);
      cosPhiArr[px] = Math.cos(phi);
    }

    for (let py = 0; py < H; py++) {
      const v = 1 - py / (H - 1);
      const theta = (1 - v) * Math.PI;
      const sinT = Math.sin(theta);
      const ny = Math.cos(theta);

      for (let px = 0; px < W; px++) {
        const nx = -cosPhiArr[px] * sinT;
        const nz = sinPhiArr[px] * sinT;
        const ax = Math.abs(nx);

        // Subtle organic living skin micro-variation (never flat plastic)
        const skinVar = (noise3(nx, ny, nz, 12, 31) - 0.5) * 5;
        let r = baseSkinR + skinVar;
        let g = baseSkinG + skinVar * 0.85;
        let b = baseSkinB + skinVar * 0.8;
        let bump = 128 + (noise3(nx, ny, nz, 64, 47) - 0.5) * 8;
        let rough = 196; // velvety soft fair skin (~0.77)

        // Subtle natural warmth/shading on forehead and lower jaw
        const foreheadWarm = smoothstep(0.18, 0.72, ny) * smoothstep(0.25, 0.78, nz) * 0.06;
        r += foreheadWarm * 10;
        g += foreheadWarm * 4;
        b -= foreheadWarm * 3;

        const jawShade = smoothstep(-0.62, -0.96, ny) * 0.13;
        r *= 1 - jawShade;
        g *= 1 - jawShade * 1.07;
        b *= 1 - jawShade * 1.12;

        // --- Front-face portrait coloring & fine anatomical shading ---
        if (nz > 0.25) {
          const front = smoothstep(0.25, 0.68, nz);

          // 1. Healthy natural rosy-pink flush across the lifted smiling apple cheeks
          const cheek =
            Math.exp(-Math.pow((ax - 0.44) / 0.25, 2) - Math.pow((ny + 0.16) / 0.20, 2)) *
            0.34 *
            front;
          r += (220 - r) * cheek;
          g += (138 - g) * cheek;
          b += (128 - b) * cheek;

          // Subtle rosy-peach warmth on the nose tip & lower nose
          const noseTipRosy =
            Math.exp(-Math.pow(ax / 0.135, 2) - Math.pow((ny + 0.23) / 0.14, 2)) * 0.22 * front;
          r += (226 - r) * noseTipRosy;
          g += (154 - g) * noseTipRosy;
          b += (138 - b) * noseTipRosy;

          // Soft warm nasal sidewall shading defining the straight slender bridge from straight on
          const noseSide =
            Math.exp(-Math.pow((ax - 0.105) / 0.044, 2)) *
            smoothstep(0.17, 0.04, ny) *
            smoothstep(-0.30, -0.18, ny) *
            0.16 *
            front;
          r += (178 - r) * noseSide;
          g += (132 - g) * noseSide;
          b += (112 - b) * noseSide;

          // Soft dorsal catchlight along straight nose bridge & gentle tip sheen
          const bridgeLit =
            Math.exp(-Math.pow(ax / 0.042, 2)) *
            smoothstep(0.16, 0.02, ny) *
            smoothstep(-0.29, -0.17, ny) *
            0.10 *
            front;
          r += bridgeLit * 22;
          g += bridgeLit * 18;
          b += bridgeLit * 14;
          rough -= noseTipRosy * 34;

          // Subtle crisp nostril wing creases & compact shaded nostril openings underneath
          const alarShade =
            Math.exp(-Math.pow((ax - 0.184) / 0.024, 2) - Math.pow((ny + 0.266) / 0.048, 2)) *
            0.22 *
            front;
          r *= 1 - alarShade * 0.72;
          g *= 1 - alarShade * 1.02;
          b *= 1 - alarShade * 1.08;

          const underNose =
            Math.exp(-Math.pow(ax / 0.16, 2) - Math.pow((ny + 0.322) / 0.028, 2)) * 0.24 * front;
          r *= 1 - underNose * 0.70;
          g *= 1 - underNose * 0.94;
          b *= 1 - underNose * 1.00;

          const nostril =
            Math.exp(-Math.pow((ax - 0.082) / 0.026, 2) - Math.pow((ny + 0.310) / 0.014, 2)) * front;
          if (nostril > 0.12) {
            const na = smoothstep(0.12, 0.65, nostril) * 0.72;
            r += (90 - r) * na;
            g += (52 - g) * na;
            b += (44 - b) * na;
            bump -= na * 48;
          }

          // 2. Soft warm under-eye hollows, orbital depth, hooded crease & smiling lower-lid puff
          const eyeT = (ax - EYE_CENTER_X) / EYE_HALF_W;
          if (Math.abs(eyeT) < 1.55 && ny > -0.15 && ny < 0.26) {
            const lids = evalEyeLids(eyeT);
            const tEnv = smoothstep(1.20, 0.76, Math.abs(eyeT));

            // Warm natural under-eye tear-trough shadow (signature expression cue in IMG_4444)
            const underEye =
              Math.exp(-Math.pow((ny - (lids.yLower - 0.052)) / 0.032, 2)) *
              smoothstep(1.30, 0.52, Math.abs(eyeT)) *
              0.27 *
              front;
            r += (168 - r) * underEye;
            g += (118 - g) * underEye;
            b += (100 - b) * underEye;

            // Soft inner-canthus orbital shadow right beside nose bridge
            const innerShade =
              Math.exp(-Math.pow((ax - 0.145) / 0.068, 2) - Math.pow((ny - 0.072) / 0.065, 2)) *
              0.22 *
              front;
            r *= 1 - innerShade * 0.70;
            g *= 1 - innerShade * 0.96;
            b *= 1 - innerShade * 1.04;

            // Soft gentle upper-socket warmth just under the brow bone
            const upperSocket =
              Math.exp(-Math.pow((ny - (lids.yCrease + 0.024)) / 0.032, 2)) *
              smoothstep(1.22, 0.55, Math.abs(eyeT)) *
              0.14 *
              front;
            r += (182 - r) * upperSocket;
            g += (134 - g) * upperSocket;
            b += (114 - b) * upperSocket;

            // Soft brighter highlight on the smiling lower-eyelid puff ("aegyo-sal")
            const puffLit =
              Math.exp(-Math.pow((ny - (lids.yLower - 0.022)) / 0.015, 2)) * tEnv * 0.11 * front;
            r += puffLit * 18;
            g += puffLit * 14;
            b += puffLit * 12;

            // Crisp soft hooded upper-eyelid crease line
            const crease =
              Math.exp(-Math.pow((ny - lids.yCrease) / 0.0085, 2)) *
              smoothstep(1.08, 0.62, Math.abs(eyeT)) *
              0.44 *
              front;
            r += (128 - r) * crease;
            g += (86 - g) * crease;
            b += (70 - b) * crease;
            bump -= crease * 30;

            // Subtle warm pinkish-shadow eyelid rim just framing the smooth almond eye lens
            const upperLidShade =
              Math.exp(-Math.pow((ny - (lids.yUpper + 0.006)) / 0.011, 2)) * tEnv * 0.28 * front;
            r += (126 - r) * upperLidShade;
            g += (88 - g) * upperLidShade;
            b += (76 - b) * upperLidShade;
          }

          // 3. Low, gently rising, softly feathered cool medium-dark ash-brown eyebrows
          const brow = evalBrow(ax);
          if (brow.mask > 0.001 && Math.abs(ny - brow.y) < 0.064) {
            const dy = Math.abs(ny - brow.y) / Math.max(0.004, brow.halfH);
            if (dy < 1.55) {
              // Feathery angled individual brow-hair striations sweeping gently up-outward
              const strand = noise3(ax * 0.55 - ny * 0.85, ax * 1.65 + ny * 0.65, nz, 108, 97);
              const micro = noise3(nx, ny, nz, 176, 113);
              const density =
                smoothstep(1.48, 0.20, dy) *
                brow.mask *
                (0.46 + strand * 0.38 + micro * 0.20);
              const lowerCore = smoothstep(0.026, -0.016, ny - brow.y) * 0.18;
              const innerSoft = 0.62 + smoothstep(0.13, 0.30, ax) * 0.38;
              const ba = clamp(
                (density + lowerCore * brow.mask * smoothstep(1.25, 0.25, dy)) *
                  innerSoft *
                  0.66 *
                  front,
                0,
                0.74,
              );
              // Cool medium-dark ash-brown matching IMG_4444 (never harsh drawn-on black)
              const br = 82 + strand * 26;
              const bg = 71 + strand * 23;
              const bb = 62 + strand * 20;
              r += (br - r) * ba;
              g += (bg - g) * ba;
              b += (bb - b) * ba;
              bump += ba * (18 + strand * 20);
              rough += (238 - rough) * ba;
            }
          }

          // 4. Soft curved nasolabial smile folds
          if (ny < -0.19 && ny > -0.54) {
            const foldT = clamp((-0.24 - ny) / 0.24, 0, 1);
            const foldX = 0.20 + powAbs(foldT, 0.88) * 0.255;
            const foldSpan = smoothstep(-0.21, -0.28, ny) * smoothstep(-0.52, -0.43, ny);
            const foldShade =
              Math.exp(-Math.pow((ax - foldX) / 0.028, 2)) * foldSpan * 0.20 * front;
            r += (168 - r) * foldShade;
            g += (118 - g) * foldShade;
            b += (100 - b) * foldShade;
          }

          // 5. Wide warm closed-lip friendly smile (thin upper lip + fuller muted dusty-rose lower lip)
          if (ax < 0.48 && ny < -0.34 && ny > -0.66) {
            const mouth = evalSmileMouth(nx);
            if (mouth.tNorm < 1.0) {
              const dy = ny - mouth.partY;
              const cornerSoft = smoothstep(1.0, 0.82, mouth.tNorm);
              let lipAlpha = 0;
              let lipR = 178;
              let lipG = 108;
              let lipB = 106;

              if (dy >= 0 && mouth.upperH > 0.002) {
                const u = dy / mouth.upperH;
                lipAlpha = smoothstep(1.14, 0.68, u) * cornerSoft * 0.72;
                lipR = 176;
                lipG = 106;
                lipB = 104;
              } else if (dy < 0 && mouth.lowerH > 0.002) {
                const u = -dy / mouth.lowerH;
                lipAlpha = smoothstep(1.12, 0.62, u) * cornerSoft * 0.78;
                const pillowLit = Math.exp(-Math.pow((u - 0.36) / 0.28, 2)) * (1 - mouth.tNorm * 0.45);
                const fineLine = (noise3(nx * 2.2, ny * 0.35, nz, 130, 173) - 0.5) * 9;
                lipR = 174 + pillowLit * 30 + fineLine;
                lipG = 106 + pillowLit * 24 + fineLine * 0.7;
                lipB = 108 + pillowLit * 22 + fineLine * 0.7;
                bump += pillowLit * 12 + fineLine * 0.5;
              }

              lipAlpha *= front;
              if (lipAlpha > 0.005) {
                r += (lipR - r) * lipAlpha;
                g += (lipG - g) * lipAlpha;
                b += (lipB - b) * lipAlpha;
                rough += (134 - rough) * lipAlpha; // gentle natural lip sheen (~0.52)
              }

              // Crisp warm-dark lip-parting line
              const partLine =
                Math.exp(-Math.pow(dy / 0.0080, 2)) *
                smoothstep(1.02, 0.78, mouth.tNorm) *
                0.80 *
                front;
              r += (82 - r) * partLine;
              g += (42 - g) * partLine;
              b += (42 - b) * partLine;
              bump -= partLine * 42;
            }

            // Cute tucked upturned smile-corner crease shadows
            const cornerShadow =
              Math.exp(-Math.pow((ax - 0.412) / 0.032, 2) - Math.pow((ny + 0.428) / 0.025, 2)) *
              0.34 *
              front;
            r += (138 - r) * cornerShadow;
            g += (90 - g) * cornerShadow;
            b += (78 - b) * cornerShadow;
          }

          // 6. Soft mentolabial shadow below lower lip + subtle chin highlight & tiny center cleft
          if (ny < -0.56) {
            const mento =
              Math.exp(-Math.pow(ax / 0.21, 2) - Math.pow((ny + 0.632) / 0.038, 2)) * 0.18 * front;
            r *= 1 - mento * 0.68;
            g *= 1 - mento * 0.94;
            b *= 1 - mento * 1.00;

            const chinLit =
              Math.exp(-Math.pow((ax - 0.08) / 0.14, 2) - Math.pow((ny + 0.795) / 0.095, 2)) *
              0.08 *
              front;
            r += chinLit * 20;
            g += chinLit * 16;
            b += chinLit * 14;

            const cleft =
              Math.exp(-Math.pow(ax / 0.036, 2) - Math.pow((ny + 0.815) / 0.052, 2)) * 0.14 * front;
            r *= 1 - cleft * 0.72;
            g *= 1 - cleft * 0.96;
            b *= 1 - cleft * 1.02;
          }

          // 7. Delicate tiny natural beauty marks matching IMG_4444
          const mark1 = Math.exp(-Math.pow((nx - 0.44) / 0.0095, 2) - Math.pow((ny - 0.285) / 0.0095, 2));
          const mark2 = Math.exp(-Math.pow((nx + 0.015) / 0.0075, 2) - Math.pow((ny - 0.050) / 0.0075, 2));
          const mark = Math.min(1, mark1 + mark2 * 0.68) * 0.32 * front;
          r += (118 - r) * mark;
          g += (80 - g) * mark;
          b += (64 - b) * mark;
        }

        // --- Dense grown-out (#5) fuzzy dark cool-ash-brown buzz cut with smooth natural fade ---
        const { dist, fadeWidth, crownWeight } = evalHairlineInfo(nx, ny, nz);
        let fuzzAlpha = 0;
        let hairR = 64;
        let hairG = 59;
        let hairB = 54;
        if (dist > -0.05) {
          // Soft fine organic feather jitter (no spiky sawtooth bangs)
          const edgeJitter =
            (noise3(nx, ny, nz, 42, 307) - 0.5) * 0.018 +
            (noise3(nx, ny, nz, 148, 331) - 0.5) * 0.014 +
            (noise3(nx, ny, nz, 290, 349) - 0.5) * 0.008;
          const dJit = dist + edgeJitter;
          const hairAlpha = smoothstep(0, fadeWidth, dJit);

          if (hairAlpha > 0.002) {
            // Rich multi-scale fuzzy cool-ash-brown texture with soft lighter ash-grey/taupe tip sheen
            const macro = fbm3(nx, ny, nz, 16, 2, 353);
            const clump = noise3(nx, ny, nz, 62, 379);
            const fine = noise3(nx, ny, nz, 168, 401);
            const micro = noise3(nx, ny, nz, 310, 419);
            const tipSparkle = smoothstep(0.58, 0.90, fine * 0.55 + micro * 0.25 + clump * 0.20);
            const ashSheen =
              smoothstep(0.25, 0.85, ny) * smoothstep(0.52, 0.84, macro * 0.5 + clump * 0.5) * 0.35;

            const shade = 0.26 + macro * 0.22 + clump * 0.24 + fine * 0.16 + crownWeight * 0.10;
            hairR = 36 + shade * 58 + tipSparkle * 46 + ashSheen * 34;
            hairG = 33 + shade * 54 + tipSparkle * 43 + ashSheen * 32;
            hairB = 30 + shade * 50 + tipSparkle * 40 + ashSheen * 31;

            // At very light fade edges (sides/nape), stipple slightly like genuine short tapered buzz hair
            const stipple =
              hairAlpha < 0.75 ? 0.78 + (fine * 0.6 + micro * 0.4) * 0.32 : 1.0;
            const effAlpha = clamp(hairAlpha * stipple, 0, 1);

            r += (hairR - r) * effAlpha;
            g += (hairG - g) * effAlpha;
            b += (hairB - b) * effAlpha;
            bump += (68 + clump * 96 + fine * 84 - bump) * effAlpha;
            rough += (248 - rough) * effAlpha; // plush matte velvet hair (~0.97)

            // Crisp stippled micro-tuft fuzz alpha (no smooth soap-bubble halo!)
            const shellFill = smoothstep(fadeWidth * 0.35, fadeWidth * 1.45, dJit);
            const tuftMask = smoothstep(0.44, 0.82, fine * 0.5 + micro * 0.3 + clump * 0.2);
            fuzzAlpha = clamp(shellFill * tuftMask * 0.42, 0, 0.46);
          }
        }

        const idx = (py * W + px) * 4;
        iM.data[idx] = clampByte(r);
        iM.data[idx + 1] = clampByte(g);
        iM.data[idx + 2] = clampByte(b);
        iM.data[idx + 3] = 255;

        const hb = clampByte(bump);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = hb;
        iB.data[idx + 3] = 255;

        const hr = clampByte(rough);
        iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = hr;
        iR.data[idx + 3] = 255;

        iF.data[idx] = clampByte(hairR + 14);
        iF.data[idx + 1] = clampByte(hairG + 13);
        iF.data[idx + 2] = clampByte(hairB + 12);
        iF.data[idx + 3] = clampByte(fuzzAlpha * 255);
      }
    }

    ctxM.putImageData(iM, 0, 0);
    ctxB.putImageData(iB, 0, 0);
    ctxR.putImageData(iR, 0, 0);
    ctxF.putImageData(iF, 0, 0);
  }

  const configure = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  const map = configure(cMap, true);
  const bumpMap = configure(cBump, false);
  const roughnessMap = configure(cRough, false);
  const fuzzMap = configure(cFuzz, true);
  return {
    map,
    bumpMap,
    roughnessMap,
    fuzzMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      fuzzMap.dispose();
    },
  };
}

/**
 * Generates a pixel-accurate 256×128 RGBA almond-UV eye texture for `side`
 * (-1 = viewer's left / avatar's right, +1 = viewer's right / avatar's left).
 * Evaluating the iris directly in physical head-meter `(nx, ny)` space ensures:
 *   - 100% mathematically circular warm dark olive-hazel-brown iris & pupil
 *   - Top ~18% of iris tucked naturally behind the smooth hooded upper eyelid
 *   - Consistent upper-left warm-white catchlight + secondary glint on both eyes
 *   - Subtle warm rosy inner tear-duct caruncle at the medial corner (`u01 = 0`)
 *   - Silky-smooth dark-brown upper lash line & soft feathered alpha edge (zero
 *     polygon stair-stepping against the head skin at any zoom!)
 */
function createEyeAlmondTexture(side: -1 | 1, maxAnisotropy: number): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const img = ctx.createImageData(W, H);
    // Physical iris center & radii (meters) — exact 11.4mm adult iris on a 178mm head
    const irisNx = side * (EYE_CENTER_X - 0.008);
    const irisNy = 0.084;
    const rIris = 0.0057;
    const rPupil = 0.0024;
    // Consistent catchlight world-local +X/+Y offset for both eyes (matches warm right window light)
    const catchDx = 0.0018;
    const catchDy = 0.0019;

    const padY = 0.0045;
    for (let py = 0; py < H; py++) {
      // Three.js flipY=true maps py=0 (top of canvas) to v=1 (upper eyelid)
      const f = 1 - py / (H - 1);
      for (let px = 0; px < W; px++) {
        // u01 = 0 is inner corner (near nose), u01 = 1 is outer corner (near temple)
        const u01 = px / (W - 1);
        const t = u01 * 2 - 1;
        const lids = evalEyeLids(t);
        const span = Math.max(0.001, lids.yUpper - lids.yLower);
        const ny = lids.yLower - padY + f * (span + padY * 2);
        const nx = side * (EYE_CENTER_X + EYE_HALF_W * t);

        // Signed distance inside the exact smooth almond opening (+ = inside, 0 = lid margin)
        const dTop = lids.yUpper - ny;
        const dBot = ny - lids.yLower;
        const cornerSoft = smoothstep(0.0, 0.055, u01) * smoothstep(1.0, 0.945, u01);
        const insideMask = smoothstep(-0.0022, 0.0022, dTop) * smoothstep(-0.0020, 0.0020, dBot) * cornerSoft;

        // Soft warm off-white sclera shading slightly rose-taupe toward corners
        const cornerShade = Math.pow(Math.abs(t), 1.65);
        let r = 236 - cornerShade * 42;
        let g = 228 - cornerShade * 54;
        let b = 220 - cornerShade * 62;

        // Delicate rosy inner tear-duct caruncle at medial corner (u01 near 0)
        const caruncle = Math.exp(-Math.pow((u01 - 0.065) / 0.055, 2) - Math.pow((ny - lids.yMid) / 0.016, 2));
        r += (196 - r) * caruncle * 0.72;
        g += (124 - g) * caruncle * 0.72;
        b += (116 - b) * caruncle * 0.72;

        // Physical distance from iris center (true circle on the 3D head surface)
        const dxM = (nx - irisNx) * HEAD_BASE_RX;
        const dyM = (ny - irisNy) * HEAD_BASE_RY;
        const distM = Math.hypot(dxM, dyM);

        if (distM < rIris * 1.10) {
          const rn = distM / rIris;
          const irisMask = smoothstep(1.06, 0.94, rn);
          const ang = Math.atan2(dyM, dxM);
          // Fine organic radial golden-olive-hazel & dark-espresso stroma fibers
          const f1 = Math.sin(ang * 24 + 0.7) * 0.5 + 0.5;
          const f2 = Math.sin(ang * 47 - 1.9 + rn * 2.5) * 0.5 + 0.5;
          const f3 = Math.cos(ang * 13 + 2.2) * 0.5 + 0.5;
          const fiber = f1 * 0.45 + f2 * 0.35 + f3 * 0.20;

          // Rich warm dark olive-hazel-brown iris matching IMG_4444 (clearly brown, never dead black!)
          const centerWarm = smoothstep(0.92, 0.28, rn);
          const limbal = smoothstep(0.76, 0.98, rn);
          let ir = 58 + centerWarm * 42 + fiber * 30 - limbal * 44;
          let ig = 44 + centerWarm * 31 + fiber * 22 - limbal * 36;
          let ib = 28 + centerWarm * 16 + fiber * 12 - limbal * 24;

          // Crisp deep jet-black pupil
          const pupilMask = smoothstep(rPupil * 1.14, rPupil * 0.88, distM);
          ir += (10 - ir) * pupilMask;
          ig += (8 - ig) * pupilMask;
          ib += (6 - ib) * pupilMask;

          r += (ir - r) * irisMask;
          g += (ig - g) * irisMask;
          b += (ib - b) * irisMask;
        }

        // Rich soft upper-eyelid ambient occlusion shadow casting across top of sclera & iris
        const lidAo = smoothstep(0.022, -0.002, dTop) * 0.52;
        r *= 1 - lidAo;
        g *= 1 - lidAo * 1.04;
        b *= 1 - lidAo * 1.08;

        // Subtle soft lower-eyelid wetness shadow
        const botAo = smoothstep(0.008, -0.001, dBot) * 0.16;
        r *= 1 - botAo;
        g *= 1 - botAo;
        b *= 1 - botAo;

        // Crisp lifelike warm-white catchlight + tiny opposite glint (drawn above lidAo)
        const c1 = Math.hypot((dxM - catchDx) / 0.00135, (dyM - catchDy) / 0.0011);
        const glint1 = smoothstep(1.12, 0.55, c1) * 0.92;
        const c2 = Math.hypot((dxM + catchDx * 0.82) / 0.00058, (dyM + catchDy * 0.78) / 0.00058);
        const glint2 = smoothstep(1.15, 0.45, c2) * 0.34;
        const glint = Math.min(1, glint1 + glint2) * insideMask;
        r += (255 - r) * glint;
        g += (252 - g) * glint;
        b += (246 - b) * glint;

        // Sleek dark-brown upper lash line hugging exact smooth upper almond margin
        const lashUpper =
          Math.exp(-Math.pow((dTop + 0.0008) / 0.0038, 2)) *
          smoothstep(0.0, 0.14, u01) *
          smoothstep(1.0, 0.86, u01) *
          0.86;
        // Soft natural warm-brown lower lash rim
        const lashLower =
          Math.exp(-Math.pow((dBot + 0.0006) / 0.0026, 2)) *
          smoothstep(0.02, 0.18, u01) *
          smoothstep(0.98, 0.82, u01) *
          0.34;

        let alpha = Math.max(insideMask, lashUpper * 0.92, lashLower * 0.65);
        if (lashUpper > 0.001) {
          r += (42 - r) * lashUpper;
          g += (32 - g) * lashUpper;
          b += (26 - b) * lashUpper;
        }
        if (lashLower > 0.001) {
          r += (112 - r) * lashLower;
          g += (80 - g) * lashLower;
          b += (68 - b) * lashLower;
        }
        // Softly feather outer frame edge to 0 so the quad boundary is completely invisible
        alpha *= smoothstep(0.0, 0.025, u01) * smoothstep(1.0, 0.975, u01);

        const idx = (py * W + px) * 4;
        img.data[idx] = clampByte(r);
        img.data[idx + 1] = clampByte(g);
        img.data[idx + 2] = clampByte(b);
        img.data[idx + 3] = clampByte(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds one smooth curved almond-bounded eye lens dome seated cleanly over the
 * gently recessed orbital socket (zero stair-step corner gaps or clipping!) and
 * its matching curved upper-eyelid skin blink shutter for `side`.
 */
function createEyeAndShutterGeometry(side: -1 | 1): {
  eyeGeo: THREE.BufferGeometry;
  shutterGeo: THREE.BufferGeometry;
  shutterPivot: [number, number, number];
} {
  const segU = 28;
  const segV = 14;
  const stride = segU + 1;
  const padY = 0.0045;

  const ePos: number[] = [];
  const eUv: number[] = [];
  const eIdx: number[] = [];

  const sampleUnit = (nx: number, ny: number): [number, number, number] => {
    const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
    return [nx, ny, nz];
  };

  for (let iv = 0; iv <= segV; iv++) {
    const f = iv / segV; // 0 = lower padded margin, 1 = upper padded margin
    for (let iu = 0; iu <= segU; iu++) {
      const tRaw = (iu / segU) * 2 - 1;
      const t = side === 1 ? tRaw : -tRaw; // keep +X running viewer left->right for consistent winding
      const u01 = (t + 1) * 0.5; // 0 = inner corner near nose, 1 = outer corner near temple
      const lids = evalEyeLids(t);
      const ny = lids.yLower - padY + f * (lids.yUpper - lids.yLower + padY * 2);
      const nx = side * (EYE_CENTER_X + EYE_HALF_W * t);
      const [ux, uy, uz] = sampleUnit(nx, ny);
      const [bx, by, bz] = sculptHeadPoint(ux, uy, uz, false, false);

      // Gentle smooth cornea convexity sitting cleanly flush in front of the soft orbital recess
      const bulge = Math.sin(u01 * Math.PI) * Math.sin(f * Math.PI) * 0.0022;
      ePos.push(bx, by, bz + 0.0004 + bulge);
      eUv.push(u01, f);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      eIdx.push(a, b, c, b, d, c);
    }
  }
  const eyeGeo = new THREE.BufferGeometry();
  eyeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ePos, 3));
  eyeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(eUv, 2));
  eyeGeo.setIndex(eIdx);
  eyeGeo.computeVertexNormals();

  // Thin curved upper-eyelid skin shutter anchored at upper lid margin (scales cleanly in Y during blink)
  const midLids = evalEyeLids(0);
  const [px, py, pz] = sculptHeadPoint(...sampleUnit(side * EYE_CENTER_X, midLids.yUpper + 0.004), false, false);
  const shutterPivot: [number, number, number] = [px, py, pz];

  const sPos: number[] = [];
  const sUv: number[] = [];
  const sIdx: number[] = [];
  for (let iv = 0; iv <= segV; iv++) {
    const f = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const tRaw = (iu / segU) * 2 - 1;
      const t = side === 1 ? tRaw : -tRaw;
      const u01 = (t + 1) * 0.5;
      const lids = evalEyeLids(t);
      const ny = lids.yUpper + 0.005 - f * (lids.yUpper - lids.yLower + 0.011);
      const nx = side * (EYE_CENTER_X + EYE_HALF_W * t * 1.01);
      const [ux, uy, uz] = sampleUnit(nx, ny);
      const [bx, by, bz] = sculptHeadPoint(ux, uy, uz, false, false);
      const bulge = Math.sin(u01 * Math.PI) * Math.sin(f * Math.PI) * 0.0024;
      sPos.push(bx - px, by - py, bz - pz + 0.0014 + bulge);
      sUv.push(iu / segU, f);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      sIdx.push(a, c, b, b, c, d);
    }
  }
  const shutterGeo = new THREE.BufferGeometry();
  shutterGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  shutterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  shutterGeo.setIndex(sIdx);
  shutterGeo.computeVertexNormals();

  return { eyeGeo, shutterGeo, shutterPivot };
}

export interface AvatarHeadAssets {
  headGeo: THREE.BufferGeometry;
  hairFuzzGeo: THREE.BufferGeometry;
  leftEyeGeo: THREE.BufferGeometry;
  rightEyeGeo: THREE.BufferGeometry;
  leftShutterGeo: THREE.BufferGeometry;
  rightShutterGeo: THREE.BufferGeometry;
  leftShutterPivot: [number, number, number];
  rightShutterPivot: [number, number, number];
  headMat: THREE.MeshPhysicalMaterial;
  hairFuzzMat: THREE.MeshStandardMaterial;
  leftEyeMat: THREE.MeshPhysicalMaterial;
  rightEyeMat: THREE.MeshPhysicalMaterial;
  eyelidMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/** Creates and owns all sculpted head, hair-fuzz, eye, and eyelid blink assets. */
export function createAvatarHeadAssets(maxAnisotropy: number): AvatarHeadAssets {
  const headGeo = createSculptedHeadGeometry();
  const hairFuzzGeo = createHairFuzzShellGeometry();
  const pbr = createHeadPbrTextures(maxAnisotropy);
  const leftIrisTex = createEyeAlmondTexture(1, maxAnisotropy);
  const rightIrisTex = createEyeAlmondTexture(-1, maxAnisotropy);

  // Note: viewer's right (+X) is avatar's left eye; viewer's left (-X) is avatar's right eye
  const leftEye = createEyeAndShutterGeometry(1);
  const rightEye = createEyeAndShutterGeometry(-1);

  const headMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: pbr.map,
    bumpMap: pbr.bumpMap,
    bumpScale: 0.0012,
    roughnessMap: pbr.roughnessMap,
    roughness: 1,
    metalness: 0,
    sheen: 0.18,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color('#f4d8c8'),
    envMapIntensity: 0.24,
  });

  const hairFuzzMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: pbr.fuzzMap,
    transparent: true,
    depthWrite: false,
    roughness: 0.98,
    metalness: 0,
    envMapIntensity: 0.12,
  });

  const makeEyeMat = (map: THREE.CanvasTexture) =>
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map,
      transparent: true,
      depthWrite: false,
      roughness: 0.08,
      metalness: 0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 0.52,
    });

  const leftEyeMat = makeEyeMat(leftIrisTex);
  const rightEyeMat = makeEyeMat(rightIrisTex);

  const eyelidMat = new THREE.MeshStandardMaterial({
    color: '#d8aa90',
    roughness: 0.78,
    metalness: 0,
    envMapIntensity: 0.20,
  });

  return {
    headGeo,
    hairFuzzGeo,
    leftEyeGeo: leftEye.eyeGeo,
    rightEyeGeo: rightEye.eyeGeo,
    leftShutterGeo: leftEye.shutterGeo,
    rightShutterGeo: rightEye.shutterGeo,
    leftShutterPivot: leftEye.shutterPivot,
    rightShutterPivot: rightEye.shutterPivot,
    headMat,
    hairFuzzMat,
    leftEyeMat,
    rightEyeMat,
    eyelidMat,
    dispose: () => {
      headGeo.dispose();
      hairFuzzGeo.dispose();
      leftEye.eyeGeo.dispose();
      rightEye.eyeGeo.dispose();
      leftEye.shutterGeo.dispose();
      rightEye.shutterGeo.dispose();
      pbr.dispose();
      leftIrisTex.dispose();
      rightIrisTex.dispose();
      headMat.dispose();
      hairFuzzMat.dispose();
      leftEyeMat.dispose();
      rightEyeMat.dispose();
      eyelidMat.dispose();
    },
  };
}
