/**
 * Procedural CanvasTexture generators for Aleksandre's outfit:
 *   - Stone Island Spring - Summer 2026 pale ice-grey combed-cotton crewneck tee
 *     (2K back-print torso, sleeve jersey with twin-needle hem, 1×1 ribbed knit
 *     collar, and 1:1 PBR black wool-felt embroidered compass arm badge)
 *   - Tailored slim-straight dark-indigo Levi's 511 denim jeans
 *   - 1:1 Valentino Garavani Rockrunner camouflage sneaker upper PBR maps
 *     (albedo, bump, roughness) and woven tongue label
 *   - Chunky single-crochet yarn textures shared with the dachshund desk toys
 * Zero external image fetches — avoids 404s and keeps initial load fast.
 */

import * as THREE from 'three';

function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function tileNoise(u: number, v: number, period: number, seed: number): number {
  const fx = u * period;
  const fy = v * period;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fade(fx - ix);
  const ty = fade(fy - iy);
  const a = hash2(ix, iy, period, seed);
  const b = hash2(ix + 1, iy, period, seed);
  const c = hash2(ix, iy + 1, period, seed);
  const d = hash2(ix + 1, iy + 1, period, seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

function tileFbm(u: number, v: number, period: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = period;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(u, v, p, seed + i * 83) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  wrapS: THREE.Wrapping = THREE.RepeatWrapping,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export interface AlbedoBumpSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// 1. STONE ISLAND SS26 ICE-GREY GRAPHIC T-SHIRT & EMBROIDERED ARM BADGE
// ---------------------------------------------------------------------------

/** Draws curved uppercase lettering clockwise along a circular arc (canvas 2D angles). */
function drawCurvedRingText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  r: number,
  startAng: number,
  endAng: number,
  paintChar: (ch: string) => void,
): void {
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const ang = startAng + (endAng - startAng) * t;
    ctx.save();
    ctx.translate(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    ctx.rotate(ang + Math.PI / 2);
    paintChar(text[i]);
    ctx.restore();
  }
}

/**
 * Traces each half of the classic 4-point Stone Island compass star (North/East/
 * South/West). `isYellowHalf = true` corresponds to the CCW-side triangular facet
 * of each arm (left of N, top of E, right of S, bottom of W), matching the real badge.
 */
function forEachCompassFacet(
  cx: number,
  cy: number,
  rOuter: number,
  rMid: number,
  cb: (pts: [number, number][], isLeadingHalf: boolean, armIdx: number) => void,
): void {
  for (let k = 0; k < 4; k++) {
    const ang = -Math.PI / 2 + k * (Math.PI / 2);
    const tip: [number, number] = [cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter];
    const diagCCW: [number, number] = [
      cx + Math.cos(ang - Math.PI / 4) * rMid,
      cy + Math.sin(ang - Math.PI / 4) * rMid,
    ];
    const diagCW: [number, number] = [
      cx + Math.cos(ang + Math.PI / 4) * rMid,
      cy + Math.sin(ang + Math.PI / 4) * rMid,
    ];
    cb([[cx, cy], tip, diagCCW], true, k);
    cb([[cx, cy], tip, diagCW], false, k);
  }
}

/** Paints deterministic distressed marble-crack / weathered ink fracture texture. */
function makeDistressPatternCanvas(): HTMLCanvasElement {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const v = y / s;
      const n1 = tileFbm(u, v, 5, 3, 613);
      const n2 = tileFbm(u + n1 * 0.28, v - n1 * 0.22, 9, 2, 659);
      const ridge = 1 - Math.abs(n2 * 2 - 1);
      const vein = smoothstep(0.76, 0.96, ridge);
      const blotch = smoothstep(0.32, 0.72, n1);
      const idx = (y * s + x) * 4;
      // Dark weathered slate-charcoal with crisp pale unprinted marble veins
      const base = 66 + blotch * 56 + vein * 88;
      img.data[idx] = clampByte(base - 4);
      img.data[idx + 1] = clampByte(base + 1);
      img.data[idx + 2] = clampByte(base + 10);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Renders the exact Stone Island Spring - Summer 2026 distressed slate-grey
 * back graphic (large cracked compass rose + hollow outlined STONE ISLAND ring
 * lettering + monospace SS26 caption & Ravarino coordinates) onto an isotropic canvas.
 */
function createStoneIslandSS26GraphicCanvas(includeText: boolean): HTMLCanvasElement {
  const W = 512;
  const H = includeText ? 580 : 440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const cx = 256;
  const cy = 216;
  const rOuter = 194;
  const rOuterIn = 179;
  const rInnerOut = 109;
  const rInnerIn = 98;
  const rMid = 44;
  const rText = (rOuterIn + rInnerOut) * 0.5;

  const distressPat = ctx.createPattern(makeDistressPatternCanvas(), 'repeat');
  const inkDark = '#343c47';
  const inkMid = '#4c5664';

  const drawCracks = (seed: number, count: number, color: string, width: number, radius: number) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < count; i++) {
      let px = cx + (hash2(i, 1, 256, seed) * 2 - 1) * radius;
      let py = cy + (hash2(i, 2, 256, seed) * 2 - 1) * radius;
      let ang = hash2(i, 3, 256, seed) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      const segs = 4 + Math.floor(hash2(i, 4, 256, seed) * 5);
      for (let s = 0; s < segs; s++) {
        ang += (hash2(i * 11 + s, 5, 256, seed) - 0.5) * 1.35;
        const step = 10 + hash2(i * 13 + s, 6, 256, seed) * 24;
        px += Math.cos(ang) * step;
        py += Math.sin(ang) * step;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  // 1. Outer double-outlined distressed slate-grey ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.arc(cx, cy, rOuterIn, 0, Math.PI * 2, true);
  ctx.fillStyle = distressPat ?? inkMid;
  ctx.globalAlpha = 0.88;
  ctx.fill();
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = inkDark;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuterIn, 0, Math.PI * 2);
  ctx.stroke();
  // Cut subtle pale weathered crack lines across the outer ring
  ctx.clip();
  ctx.restore();

  // 2. Inner thinner distressed ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rInnerOut, 0, Math.PI * 2);
  ctx.arc(cx, cy, rInnerIn, 0, Math.PI * 2, true);
  ctx.fillStyle = distressPat ?? inkMid;
  ctx.globalAlpha = 0.80;
  ctx.fill();
  ctx.strokeStyle = inkDark;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, rInnerOut, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, rInnerIn, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Hollow outlined uppercase STONE / ISLAND / STONE / ISLAND lettering (clockwise)
  ctx.save();
  ctx.font = '800 50px "Helvetica Neue", Arial, Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const paintOutline = (ch: string) => {
    ctx.fillStyle = 'rgba(170, 178, 190, 0.22)';
    ctx.fillText(ch, 0, 0);
    ctx.strokeStyle = inkDark;
    ctx.lineWidth = 3.1;
    ctx.lineJoin = 'round';
    ctx.strokeText(ch, 0, 0);
  };
  drawCurvedRingText(ctx, 'STONE', cx, cy, rText, -Math.PI + 0.16, -Math.PI / 2 - 0.13, paintOutline);
  drawCurvedRingText(ctx, 'ISLAND', cx, cy, rText, -Math.PI / 2 + 0.13, -0.16, paintOutline);
  drawCurvedRingText(ctx, 'STONE', cx, cy, rText, 0.16, Math.PI / 2 - 0.13, paintOutline);
  drawCurvedRingText(ctx, 'ISLAND', cx, cy, rText, Math.PI / 2 + 0.13, Math.PI - 0.16, paintOutline);
  ctx.restore();

  // 4. Bold 4-point compass star with cracked marble-stone screenprint texture
  ctx.save();
  // Clear background behind star arms so rings don't bleed awkwardly through the points
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const aTip = -Math.PI / 2 + k * (Math.PI / 2);
    const aMid = aTip + Math.PI / 4;
    const tx = cx + Math.cos(aTip) * rOuter;
    const ty = cy + Math.sin(aTip) * rOuter;
    const mx = cx + Math.cos(aMid) * rMid;
    const my = cy + Math.sin(aMid) * rMid;
    if (k === 0) ctx.moveTo(tx, ty);
    else ctx.lineTo(tx, ty);
    ctx.lineTo(mx, my);
  }
  ctx.closePath();
  ctx.fillStyle = '#c5cbd6';
  ctx.fill();
  ctx.clip();

  forEachCompassFacet(cx, cy, rOuter, rMid, (pts, isLeading) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.closePath();
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rOuter);
    if (isLeading) {
      grad.addColorStop(0, 'rgba(130, 138, 148, 0.45)');
      grad.addColorStop(0.55, 'rgba(168, 174, 184, 0.25)');
      grad.addColorStop(1, 'rgba(196, 200, 208, 0.12)');
    } else {
      grad.addColorStop(0, 'rgba(72, 80, 90, 0.68)');
      grad.addColorStop(0.45, 'rgba(104, 112, 122, 0.48)');
      grad.addColorStop(1, 'rgba(148, 154, 164, 0.20)');
    }
    ctx.fillStyle = grad;
    ctx.fill();
    if (distressPat) {
      ctx.save();
      ctx.globalAlpha = isLeading ? 0.30 : 0.48;
      ctx.fillStyle = distressPat;
      ctx.fill();
      ctx.restore();
    }
  });
  // Signature crisp dark marble cracks & pale fracture veins inside the SS26 compass star
  drawCracks(701, 26, 'rgba(54, 61, 70, 0.66)', 1.9, 150);
  drawCracks(733, 22, 'rgba(210, 214, 220, 0.72)', 2.4, 165);
  // Crisp radial facet centerlines & outer star contour
  forEachCompassFacet(cx, cy, rOuter, rMid, (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(58, 65, 74, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.stroke();
  });
  ctx.restore();

  // Outer star silhouette outline + subtle overall weathered speckles across compass
  ctx.save();
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const aTip = -Math.PI / 2 + k * (Math.PI / 2);
    const aMid = aTip + Math.PI / 4;
    if (k === 0) ctx.moveTo(cx + Math.cos(aTip) * rOuter, cy + Math.sin(aTip) * rOuter);
    else ctx.lineTo(cx + Math.cos(aTip) * rOuter, cy + Math.sin(aTip) * rOuter);
    ctx.lineTo(cx + Math.cos(aMid) * rMid, cy + Math.sin(aMid) * rMid);
  }
  ctx.closePath();
  ctx.strokeStyle = inkDark;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  // Subtle light distress breaks across rings & letters
  drawCracks(787, 36, 'rgba(205, 209, 216, 0.56)', 2.1, rOuter);
  ctx.restore();

  // 5. Crisp SS26 caption & Ravarino coordinates directly beneath compass rose
  if (includeText) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2d343e';
    ctx.font = '800 18.5px ui-monospace, "SF Mono", Menlo, "Courier New", monospace';
    ctx.fillText('Spring - Summer 2026', cx, 452);
    ctx.font = '600 15.5px ui-monospace, "SF Mono", Menlo, "Courier New", monospace';
    ctx.fillText('Engineering and garment', cx, 480);
    ctx.fillText('dyeing expertise', cx, 499);
    ctx.font = '600 10.5px ui-monospace, "SF Mono", Menlo, "Courier New", monospace';
    ctx.fillStyle = '#3c4550';
    ctx.fillText('44° 43\' 23.744" N · 11° 07\' 8.504" E', cx, 524);
    ctx.restore();
  }

  return canvas;
}

/** Paints a fast tileable cool pale ice-grey combed-cotton jersey swatch (albedo & bump). */
function createCottonJerseySwatch(): { map: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 128;
  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = size;
  cMap.height = cBump.height = size;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');
  if (ctxM && ctxB) {
    const iM = ctxM.createImageData(size, size);
    const iB = ctxB.createImageData(size, size);
    for (let py = 0; py < size; py++) {
      const v = py / size;
      for (let px = 0; px < size; px++) {
        const u = px / size;
        // Ultra-fine smooth single-jersey cotton knit (subtle vertical wales, not waffle piqué)
        const wale = Math.sin(u * Math.PI * 2 * 48) * 0.5 + 0.5;
        const course = Math.sin(v * Math.PI * 2 * 64 + (px & 1) * 0.9) * 0.5 + 0.5;
        const slub = (tileFbm(u, v, 8, 2, 149) - 0.5) * 0.22;
        const h = Math.max(0, Math.min(1, wale * 0.42 + course * 0.26 + 0.32 + slub));
        // Cool pale ice-blue-grey cotton (#bac1cd -> #cdd4e0, matches SIbluetshirt5 under warm café light)
        const idx = (py * size + px) * 4;
        iM.data[idx] = clampByte(184 + h * 19);
        iM.data[idx + 1] = clampByte(191 + h * 19);
        iM.data[idx + 2] = clampByte(204 + h * 20);
        iM.data[idx + 3] = 255;
        const hb = clampByte((0.36 + h * 0.34) * 255);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = hb;
        iB.data[idx + 3] = 255;
      }
    }
    ctxM.putImageData(iM, 0, 0);
    ctxB.putImageData(iB, 0, 0);
  }
  return { map: cMap, bump: cBump };
}

/** Tileable cool pale ice-grey combed-cotton jersey for the short sleeves & shoulder caps. */
export function createTeeJerseyTextures(
  repeatX = 3,
  repeatY = 2.4,
  maxAnisotropy = 4,
): AlbedoBumpSet {
  const { map: cMap, bump: cBump } = createCottonJerseySwatch();
  const map = configureTexture(cMap, true, maxAnisotropy, THREE.RepeatWrapping, THREE.RepeatWrapping, repeatX, repeatY);
  const bumpMap = configureTexture(cBump, false, maxAnisotropy, THREE.RepeatWrapping, THREE.RepeatWrapping, repeatX, repeatY);
  return { map, bumpMap, dispose: () => { map.dispose(); bumpMap.dispose(); } };
}

/**
 * Matching pale ice-grey cotton jersey sleeve texture with delicate twin-needle
 * coverstitch hem along the bottom cuff (`v = 0` at shoulder `-Y`, `v = 1` at cuff `+Y`).
 */
export function createTeeSleeveTextures(maxAnisotropy = 4): AlbedoBumpSet {
  const W = 512;
  const H = 256;
  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = W;
  cMap.height = cBump.height = H;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const swatch = createCottonJerseySwatch();

  if (ctxM && ctxB) {
    const pM = ctxM.createPattern(swatch.map, 'repeat');
    const pB = ctxB.createPattern(swatch.bump, 'repeat');
    if (pM) { ctxM.fillStyle = pM; ctxM.fillRect(0, 0, W, H); }
    if (pB) { ctxB.fillStyle = pB; ctxB.fillRect(0, 0, W, H); }

    // Whisper-soft subtle twin-needle coverstitch hem near v = 1 (py = 0 is cuff)
    // Keep upper sleeve v -> 0 pure swatch color so it blends invisibly into the shoulder cap sphere!
    const hemShadow = ctxM.createLinearGradient(0, 0, 0, 14);
    hemShadow.addColorStop(0, 'rgba(98, 108, 122, 0.14)');
    hemShadow.addColorStop(1, 'rgba(98, 108, 122, 0)');
    ctxM.fillStyle = hemShadow;
    ctxM.fillRect(0, 0, W, 14);

    ctxM.setLineDash([4, 3]);
    ctxM.strokeStyle = 'rgba(116, 124, 136, 0.55)';
    ctxM.lineWidth = 1.1;
    ctxB.setLineDash([4, 3]);
    ctxB.strokeStyle = 'rgb(88,88,88)';
    ctxB.lineWidth = 1.4;
    for (const y of [18, 25]) {
      ctxM.beginPath(); ctxM.moveTo(0, y); ctxM.lineTo(W, y); ctxM.stroke();
      ctxB.beginPath(); ctxB.moveTo(0, y); ctxB.lineTo(W, y); ctxB.stroke();
    }
    ctxM.setLineDash([]);
    ctxB.setLineDash([]);
  }

  const map = configureTexture(cMap, true, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  const bumpMap = configureTexture(cBump, false, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  return { map, bumpMap, dispose: () => { map.dispose(); bumpMap.dispose(); } };
}

/**
 * High-resolution 2048×1024 Stone Island SS26 pale ice-grey tee torso texture:
 *   - `u = 0.0 / 1.0` at rear center `+Z` (seamless wrap so the giant distressed
 *     SS26 compass rose & `Spring - Summer 2026` copy render razor-sharp and
 *     strictly circular with zero aspect distortion or seam!)
 *   - `u = 0.5` at front center `-Z`, `u = 0.568` at left chest (tiny discreet
 *     matching micro-compass print)
 *   - Soft cool-slate seated drape folds, side seams, neckline/underarm AO, and
 *     delicate twin-needle bottom hem coverstitch
 */
export function createTeeTorsoTextures(maxAnisotropy = 4): AlbedoBumpSet {
  const W = 2048;
  const H = 1024;
  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = W;
  cMap.height = cBump.height = H;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const swatch = createCottonJerseySwatch();

  if (ctxM && ctxB) {
    // 1. Tile fine smooth ice-grey combed-cotton jersey across full 2K torso
    const pM = ctxM.createPattern(swatch.map, 'repeat');
    const pB = ctxB.createPattern(swatch.bump, 'repeat');
    if (pM) { ctxM.fillStyle = pM; ctxM.fillRect(0, 0, W, H); }
    if (pB) { ctxB.fillStyle = pB; ctxB.fillRect(0, 0, W, H); }

    // 2. Stamp giant SS26 distressed compass graphic seamlessly centered at back u = 0 / 1
    // Aspect compensation: dx/du ≈ 2π * 0.184 = 1.156m, dy/dv = 0.502m
    // Compass diameter = 0.174m (spans v ≈ 0.59..0.94, cleanly visible above chair backrest!)
    const backGraphic = createStoneIslandSS26GraphicCanvas(true);
    const drawW = 398;
    const drawH = 516;
    const compassCenterY = (1 - 0.768) * H;
    const topY = compassCenterY - (216 / 580) * drawH;
    ctxM.save();
    ctxM.globalAlpha = 0.94;
    ctxM.drawImage(backGraphic, -drawW / 2, topY, drawW, drawH);
    ctxM.drawImage(backGraphic, W - drawW / 2, topY, drawW, drawH);
    ctxM.restore();

    // Discreet tiny matching dark-slate micro-compass mark on front left chest (u = 0.57)
    const miniGraphic = createStoneIslandSS26GraphicCanvas(false);
    const miniW = 54;
    const miniH = 53;
    ctxM.save();
    ctxM.globalAlpha = 0.82;
    ctxM.drawImage(miniGraphic, W * 0.572 - miniW / 2, (1 - 0.758) * H - miniH / 2, miniW, miniH);
    ctxM.restore();

    // 3. Very subtle organic seated drape folds (multiplied gently so light cotton stays smooth, never striped)
    ctxM.save();
    ctxM.globalCompositeOperation = 'multiply';
    const foldDefs = [
      { y: 0.67, h: 34, tone: 'rgba(241,244,248,1)' },
      { y: 0.74, h: 28, tone: 'rgba(235,239,245,1)' },
      { y: 0.80, h: 36, tone: 'rgba(242,245,249,1)' },
      { y: 0.87, h: 30, tone: 'rgba(237,241,246,1)' },
    ];
    for (const f of foldDefs) {
      const fy = H * f.y;
      const g = ctxM.createLinearGradient(0, fy - f.h, 0, fy + f.h);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.5, f.tone);
      g.addColorStop(1, 'rgba(255,255,255,1)');
      ctxM.fillStyle = g;
      ctxM.fillRect(0, fy - f.h, W, f.h * 2);
    }
    // Gentle soft shoulder-blade drape & subtle collar/underarm/hem AO
    const neckAo = ctxM.createLinearGradient(0, 0, 0, H * 0.09);
    neckAo.addColorStop(0, 'rgba(182,188,198,1)');
    neckAo.addColorStop(1, 'rgba(255,255,255,1)');
    ctxM.fillStyle = neckAo;
    ctxM.fillRect(0, 0, W, H * 0.09);

    const hemAo = ctxM.createLinearGradient(0, H * 0.94, 0, H);
    hemAo.addColorStop(0, 'rgba(255,255,255,1)');
    hemAo.addColorStop(1, 'rgba(196,202,210,1)');
    ctxM.fillStyle = hemAo;
    ctxM.fillRect(0, H * 0.94, W, H * 0.06);

    for (const sx of [W * 0.25, W * 0.75]) {
      const armAo = ctxM.createRadialGradient(sx, H * 0.27, 12, sx, H * 0.27, 145);
      armAo.addColorStop(0, 'rgba(186,192,202,1)');
      armAo.addColorStop(1, 'rgba(255,255,255,1)');
      ctxM.fillStyle = armAo;
      ctxM.fillRect(sx - 150, H * 0.12, 300, 300);
    }
    ctxM.restore();

    // Crisp subtle vertical side seams at u = 0.25 and u = 0.75
    ctxM.strokeStyle = 'rgba(130, 138, 150, 0.42)';
    ctxM.lineWidth = 2.0;
    ctxB.strokeStyle = 'rgb(96,96,96)';
    ctxB.lineWidth = 2.4;
    for (const sx of [W * 0.25, W * 0.75]) {
      ctxM.beginPath(); ctxM.moveTo(sx, 0); ctxM.lineTo(sx, H); ctxM.stroke();
      ctxB.beginPath(); ctxB.moveTo(sx, 0); ctxB.lineTo(sx, H); ctxB.stroke();
    }

    // Crisp delicate twin-needle coverstitch bottom hem
    ctxM.setLineDash([5, 4]);
    ctxM.strokeStyle = 'rgba(116, 124, 136, 0.56)';
    ctxM.lineWidth = 1.6;
    for (const y of [H * 0.962, H * 0.972]) {
      ctxM.beginPath(); ctxM.moveTo(0, y); ctxM.lineTo(W, y); ctxM.stroke();
    }
    ctxM.setLineDash([]);
  }

  const map = configureTexture(cMap, true, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  const bumpMap = configureTexture(cBump, false, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  return { map, bumpMap, dispose: () => { map.dispose(); bumpMap.dispose(); } };
}

/** Fine 1×1 ribbed-knit cool pale ice-grey cotton texture for the crewneck collar band. */
export function createTeeRibTextures(repeatX = 16, maxAnisotropy = 4): AlbedoBumpSet {
  const w = 128;
  const h = 128;
  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = w;
  cMap.height = cBump.height = h;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');

  if (ctxM && ctxB) {
    const iM = ctxM.createImageData(w, h);
    const iB = ctxB.createImageData(w, h);
    for (let py = 0; py < h; py++) {
      const v = py / h;
      const seam = Math.exp(-Math.pow((v - 0.90) / 0.04, 2)) * 0.16;
      for (let px = 0; px < w; px++) {
        const u = px / w;
        const rib = Math.sin(u * Math.PI * 2 * 18) * 0.5 + 0.5;
        const val = Math.max(0, Math.min(1, 0.34 + rib * 0.54 - seam));
        const idx = (py * w + px) * 4;
        iM.data[idx] = clampByte(172 + val * 30);
        iM.data[idx + 1] = clampByte(179 + val * 31);
        iM.data[idx + 2] = clampByte(192 + val * 32);
        iM.data[idx + 3] = 255;
        const hb = clampByte(val * 255);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = hb;
        iB.data[idx + 3] = 255;
      }
    }
    ctxM.putImageData(iM, 0, 0);
    ctxB.putImageData(iB, 0, 0);
  }

  const map = configureTexture(cMap, true, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, repeatX, 1);
  const bumpMap = configureTexture(cBump, false, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, repeatX, 1);
  return { map, bumpMap, dispose: () => { map.dispose(); bumpMap.dispose(); } };
}

/**
 * High-resolution 512×256 1:1 PBR texture set (albedo, bump, roughness) for the
 * iconic classic Stone Island black wool-felt arm badge:
 *   - Velvety matte deep-black wool felt with realistic micro-fiber fuzz
 *   - Raised glossy-satin black overlocked/merrowed perimeter border
 *   - Twin horizontal golden-yellow embroidered buttonhole frames (left & right)
 *   - Center yellow double-ring embroidered compass rose with alternating
 *     golden-yellow & emerald-teal 4-point star facets and teal STONE ISLAND text
 */
export function createStoneIslandBadgeTextures(maxAnisotropy = 4): PbrTextureSet {
  const W = 512;
  const H = 256;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const cMap = make();
  const cBump = make();
  const cRough = make();
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const ctxR = cRough.getContext('2d');

  if (ctxM && ctxB && ctxR) {
    // 1. Matte deep-black wool-felt substrate with tiny fuzzy fiber flecks
    const iM = ctxM.createImageData(W, H);
    const iB = ctxB.createImageData(W, H);
    const iR = ctxR.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const fuzz = (hash2(x, y, 256, 863) - 0.5) * 18;
        const mottle = (tileFbm(x / W, y / H, 10, 2, 881) - 0.5) * 10;
        const base = 22 + fuzz * 0.45 + mottle * 0.6;
        const idx = (y * W + x) * 4;
        iM.data[idx] = clampByte(base);
        iM.data[idx + 1] = clampByte(base + 1);
        iM.data[idx + 2] = clampByte(base + 3);
        iM.data[idx + 3] = 255;
        const hb = clampByte(88 + fuzz * 1.4 + mottle);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = hb;
        iB.data[idx + 3] = 255;
        iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = 242; // matte wool felt (~0.95)
        iR.data[idx + 3] = 255;
      }
    }
    ctxM.putImageData(iM, 0, 0);
    ctxB.putImageData(iB, 0, 0);
    ctxR.putImageData(iR, 0, 0);

    // 2. Thick satin-stitched black overlocked/merrowed perimeter border
    const pad = 11;
    const rad = 16;
    const traceBorder = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.roundRect(pad, pad, W - pad * 2, H - pad * 2, rad);
    };
    ctxM.save();
    traceBorder(ctxM);
    ctxM.strokeStyle = '#202227';
    ctxM.lineWidth = 17;
    ctxM.stroke();
    // Subtle satin thread highlight right along the outer merrowed edge
    ctxM.strokeStyle = 'rgba(84, 88, 98, 0.45)';
    ctxM.lineWidth = 2.6;
    ctxM.setLineDash([3, 3]);
    traceBorder(ctxM);
    ctxM.stroke();
    ctxM.setLineDash([]);
    ctxM.strokeStyle = '#0c0d10';
    ctxM.lineWidth = 2.4;
    ctxM.beginPath();
    ctxM.roundRect(pad + 8, pad + 8, W - (pad + 8) * 2, H - (pad + 8) * 2, rad - 5);
    ctxM.stroke();
    ctxM.restore();

    ctxB.save();
    traceBorder(ctxB);
    ctxB.strokeStyle = 'rgb(218,218,218)';
    ctxB.lineWidth = 17;
    ctxB.stroke();
    ctxB.restore();

    ctxR.save();
    traceBorder(ctxR);
    ctxR.strokeStyle = 'rgb(142,142,142)'; // glossy satin merrow border (~0.56)
    ctxR.lineWidth = 17;
    ctxR.stroke();
    ctxR.restore();

    // 3. Left & right golden-yellow embroidered horizontal rectangular buttonholes
    const drawButtonhole = (bx: number) => {
      const bw = 92;
      const bh = 28;
      const x0 = bx - bw / 2;
      const y0 = H / 2 - bh / 2;
      ctxM.save();
      ctxM.fillStyle = '#e4d25c';
      ctxM.fillRect(x0, y0, bw, bh);
      // Dense vertical satin-stitch thread grooves across yellow frame
      ctxM.strokeStyle = 'rgba(132, 114, 28, 0.42)';
      ctxM.lineWidth = 1.4;
      for (let x = x0 + 2; x < x0 + bw; x += 4) {
        ctxM.beginPath(); ctxM.moveTo(x, y0); ctxM.lineTo(x, y0 + bh); ctxM.stroke();
      }
      ctxM.strokeStyle = '#9c8624';
      ctxM.lineWidth = 1.8;
      ctxM.strokeRect(x0, y0, bw, bh);
      // Deep jet-black horizontal slit cutout
      ctxM.fillStyle = '#060708';
      ctxM.fillRect(x0 + 10, H / 2 - 4, bw - 20, 8);
      ctxM.restore();

      ctxB.fillStyle = 'rgb(224,224,224)';
      ctxB.fillRect(x0, y0, bw, bh);
      ctxB.fillStyle = 'rgb(24,24,24)';
      ctxB.fillRect(x0 + 10, H / 2 - 4, bw - 20, 8);

      ctxR.fillStyle = 'rgb(122,122,122)';
      ctxR.fillRect(x0, y0, bw, bh);
    };
    drawButtonhole(82);
    drawButtonhole(W - 82);

    // 4. Center embroidered Stone Island compass rose (exact golden-yellow & teal-emerald!)
    const cx = W / 2;
    const cy = H / 2;
    const rOuter = 98;
    const rOuterIn = 84;
    const rInnerOut = 52;
    const rInnerIn = 43;
    const rMid = 22;
    const rText = (rOuterIn + rInnerOut) * 0.5;

    const yellow = '#eedc68';
    const yellowDark = '#b4a030';
    const teal = '#52b290';
    const tealDark = '#245e49';

    // Outer & inner golden-yellow satin-stitched rings
    const drawEmbroideredRing = (rA: number, rB: number) => {
      const rM = (rA + rB) * 0.5;
      const lw = rA - rB;
      ctxM.save();
      ctxM.beginPath();
      ctxM.arc(cx, cy, rM, 0, Math.PI * 2);
      ctxM.strokeStyle = yellow;
      ctxM.lineWidth = lw;
      ctxM.stroke();
      // Subtle radial satin-stitch ribbing
      ctxM.strokeStyle = 'rgba(138, 120, 26, 0.36)';
      ctxM.lineWidth = 1.2;
      const steps = Math.round(rM * 1.45);
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        ctxM.beginPath();
        ctxM.moveTo(cx + Math.cos(a) * rB, cy + Math.sin(a) * rB);
        ctxM.lineTo(cx + Math.cos(a) * rA, cy + Math.sin(a) * rA);
        ctxM.stroke();
      }
      ctxM.restore();

      ctxB.beginPath();
      ctxB.arc(cx, cy, rM, 0, Math.PI * 2);
      ctxB.strokeStyle = 'rgb(228,228,228)';
      ctxB.lineWidth = lw;
      ctxB.stroke();

      ctxR.beginPath();
      ctxR.arc(cx, cy, rM, 0, Math.PI * 2);
      ctxR.strokeStyle = 'rgb(118,118,118)';
      ctxR.lineWidth = lw;
      ctxR.stroke();
    };
    drawEmbroideredRing(rOuter, rOuterIn);
    drawEmbroideredRing(rInnerOut, rInnerIn);

    // Bold embroidered teal-green STONE / ISLAND / STONE / ISLAND lettering
    ctxM.save();
    ctxM.font = '800 24.5px "Helvetica Neue", Arial, Inter, sans-serif';
    ctxM.textAlign = 'center';
    ctxM.textBaseline = 'middle';
    const paintTeal = (ch: string) => {
      ctxM.lineWidth = 2.0;
      ctxM.strokeStyle = tealDark;
      ctxM.strokeText(ch, 0, 0);
      ctxM.fillStyle = '#53b08f';
      ctxM.fillText(ch, 0, 0);
    };
    drawCurvedRingText(ctxM, 'STONE', cx, cy, rText, -Math.PI + 0.22, -Math.PI / 2 - 0.19, paintTeal);
    drawCurvedRingText(ctxM, 'ISLAND', cx, cy, rText, -Math.PI / 2 + 0.19, -0.22, paintTeal);
    drawCurvedRingText(ctxM, 'STONE', cx, cy, rText, 0.22, Math.PI / 2 - 0.19, paintTeal);
    drawCurvedRingText(ctxM, 'ISLAND', cx, cy, rText, Math.PI / 2 + 0.19, Math.PI - 0.22, paintTeal);
    ctxM.restore();

    ctxB.save();
    ctxB.font = '800 24.5px "Helvetica Neue", Arial, Inter, sans-serif';
    ctxB.textAlign = 'center';
    ctxB.textBaseline = 'middle';
    const paintBump = (ch: string) => { ctxB.fillStyle = 'rgb(212,212,212)'; ctxB.fillText(ch, 0, 0); };
    drawCurvedRingText(ctxB, 'STONE', cx, cy, rText, -Math.PI + 0.22, -Math.PI / 2 - 0.19, paintBump);
    drawCurvedRingText(ctxB, 'ISLAND', cx, cy, rText, -Math.PI / 2 + 0.19, -0.22, paintBump);
    drawCurvedRingText(ctxB, 'STONE', cx, cy, rText, 0.22, Math.PI / 2 - 0.19, paintBump);
    drawCurvedRingText(ctxB, 'ISLAND', cx, cy, rText, Math.PI / 2 + 0.19, Math.PI - 0.22, paintBump);
    ctxB.restore();

    // Crisp 4-point compass star: CCW half = golden-yellow, CW half = emerald-teal!
    forEachCompassFacet(cx, cy, rOuter + 1, rMid, (pts, isYellow) => {
      ctxM.save();
      ctxM.beginPath();
      ctxM.moveTo(pts[0][0], pts[0][1]);
      ctxM.lineTo(pts[1][0], pts[1][1]);
      ctxM.lineTo(pts[2][0], pts[2][1]);
      ctxM.closePath();
      ctxM.fillStyle = isYellow ? yellow : teal;
      ctxM.fill();
      ctxM.clip();
      // Fine parallel satin embroidery sheen stripes along each star facet
      ctxM.strokeStyle = isYellow ? 'rgba(154, 134, 30, 0.34)' : 'rgba(20, 68, 52, 0.38)';
      ctxM.lineWidth = 1.5;
      for (let d = -120; d <= 120; d += 4) {
        ctxM.beginPath();
        ctxM.moveTo(cx + d, cy - 110);
        ctxM.lineTo(cx + d + 40, cy + 110);
        ctxM.stroke();
      }
      ctxM.restore();

      ctxM.beginPath();
      ctxM.moveTo(pts[0][0], pts[0][1]);
      ctxM.lineTo(pts[1][0], pts[1][1]);
      ctxM.lineTo(pts[2][0], pts[2][1]);
      ctxM.closePath();
      ctxM.strokeStyle = isYellow ? yellowDark : tealDark;
      ctxM.lineWidth = 1.4;
      ctxM.stroke();

      ctxB.beginPath();
      ctxB.moveTo(pts[0][0], pts[0][1]);
      ctxB.lineTo(pts[1][0], pts[1][1]);
      ctxB.lineTo(pts[2][0], pts[2][1]);
      ctxB.closePath();
      ctxB.fillStyle = isYellow ? 'rgb(242,242,242)' : 'rgb(218,218,218)';
      ctxB.fill();

      ctxR.beginPath();
      ctxR.moveTo(pts[0][0], pts[0][1]);
      ctxR.lineTo(pts[1][0], pts[1][1]);
      ctxR.lineTo(pts[2][0], pts[2][1]);
      ctxR.closePath();
      ctxR.fillStyle = 'rgb(112,112,112)';
      ctxR.fill();
    });
  }

  const map = configureTexture(cMap, true, maxAnisotropy, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
  const bumpMap = configureTexture(cBump, false, maxAnisotropy, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
  const roughnessMap = configureTexture(cRough, false, maxAnisotropy, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 2. TAILORED SLIM-STRAIGHT VINTAGE-WASHED INDIGO DENIM JEANS
// ---------------------------------------------------------------------------

/** Evaluates authentic 3x1 right-hand diagonal cotton denim twill value & subtle slub. */
function sampleDenimTwill(u: number, v: number, scaleU: number, scaleV: number): {
  twill: number;
  slub: number;
  fleck: number;
} {
  const su = u * scaleU;
  const sv = v * scaleV;
  const diag = Math.sin((su * 52 + sv * 52) * Math.PI * 2) * 0.5 + 0.5;
  const weft = Math.sin(sv * 104 * Math.PI * 2) * 0.5 + 0.5;
  const slub = tileFbm(su * 0.25, sv * 0.08, 12, 2, 311);
  const fleck = diag < 0.22 && slub > 0.58 ? 1 : 0;
  return { twill: diag * 0.68 + weft * 0.18 + slub * 0.14, slub, fleck };
}

/**
 * Continuous seated jean leg texture:
 *   u in [0, 1]: u = 0 / 1 outer side seam, u = 0.25 front, u = 0.5 inseam, u = 0.75 rear
 *   v in [0, 1]: v = 0 ankle hem -> v = 1 hip junction
 * Desaturated authentic medium-dark vintage-washed indigo (#33465d–#4a627e) so
 * the jeans read unmistakably as crisp woven Levi's denim (not flat bright blue)
 * and separate cleanly against the deeper classic navy Polo Ralph Lauren shirt.
 */
export function createJeanLegTextures(maxAnisotropy = 4): AlbedoBumpSet {
  const w = 512;
  const h = 512;
  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = w;
  cMap.height = cBump.height = h;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');

  if (ctxM && ctxB) {
    const iM = ctxM.createImageData(w, h);
    const iB = ctxB.createImageData(w, h);

    for (let py = 0; py < h; py++) {
      const v = 1 - py / (h - 1); // 0 = ankle hem, 1 = hip
      for (let px = 0; px < w; px++) {
        const u = px / w;
        const { twill, fleck } = sampleDenimTwill(u, v, 2.2, 5.2);
        const wash = tileFbm(u, v, 4, 3, 503);

        // Angular masks around leg circumference
        const frontDist = Math.abs(u - 0.25);
        const rearDist = Math.abs(u - 0.75);
        const frontMask = smoothstep(0.24, 0.0, frontDist);
        const rearMask = smoothstep(0.22, 0.0, rearDist);
        const outseamDist = Math.min(u, 1 - u);
        const inseamDist = Math.abs(u - 0.5);
        const seamDist = Math.min(outseamDist, inseamDist);

        // Soft authentic worn-in Levi's thigh & knee whisper fade (subtle, never tacky!)
        const thighFade =
          frontMask *
          Math.exp(-Math.pow((v - 0.72) / 0.17, 2)) *
          (0.11 + (wash - 0.5) * 0.05);
        const kneeFade =
          frontMask *
          Math.exp(-Math.pow((v - 0.49) / 0.085, 2)) *
          0.095;

        // Gentle seated crease honeycombs behind the bent knee & tiny ankle stacking shadows
        const kneePit =
          rearMask * Math.exp(-Math.pow((v - 0.49) / 0.068, 2));
        const honeycomb = Math.sin(v * Math.PI * 66 + (wash - 0.5) * 3.5) * kneePit * 0.12;
        const stackBand = smoothstep(0.16, 0.025, v);
        const stackWave = Math.sin(v * Math.PI * 54 + Math.cos(u * Math.PI * 2) * 1.4) * stackBand * 0.07;

        // Subtle interior-serged dark-indigo outseam & inseam groove with natural denim roping
        // (authentic Levi's 511 — no exposed bright double orange track down the outer leg!)
        const seamGroove = Math.exp(-Math.pow(seamDist / 0.0042, 2));
        const seamRope =
          Math.exp(-Math.pow((seamDist - 0.009) / 0.007, 2)) *
          (Math.sin(v * Math.PI * 76) * 0.5 + 0.5) *
          0.065;
        const seamRidge = Math.exp(-Math.pow((seamDist - 0.008) / 0.003, 2)) * 0.055;

        // Authentic turned-under chain-stitched ankle hem (v = 0..0.022) — whisper-fine single thread!
        const isHemFold = Math.exp(-Math.pow((v - 0.021) / 0.0032, 2));
        const hemRope =
          v < 0.025
            ? (Math.sin(u * Math.PI * 48 + v * 130) * 0.5 + 0.5) * 0.06
            : 0;
        const isHemStitch =
          Math.abs(v - 0.0175) < 0.00105 && (px % 4) < 2;

        const shade =
          0.24 +
          twill * 0.24 +
          (wash - 0.5) * 0.065 +
          thighFade * 0.85 +
          kneeFade * 0.85 +
          honeycomb +
          stackWave +
          seamRope +
          hemRope -
          seamGroove * 0.22 -
          isHemFold * 0.14;

        // Authentic dark charcoal-slate indigo rinse (matches Levi's 511 photo while
        // separating clearly from the richer cobalt-navy Polo Ralph Lauren piqué shirt)
        let r = 30 + shade * 40 + fleck * 8;
        let g = 42 + shade * 50 + fleck * 9;
        let b = 55 + shade * 60 + fleck * 9;

        if (isHemStitch) {
          // Subtle muted antique-bronze chain-stitch blended softly into the denim
          r = r * 0.48 + 112 * 0.52;
          g = g * 0.48 + 94 * 0.52;
          b = b * 0.48 + 68 * 0.52;
        }

        const idx = (py * w + px) * 4;
        iM.data[idx] = clampByte(r);
        iM.data[idx + 1] = clampByte(g);
        iM.data[idx + 2] = clampByte(b);
        iM.data[idx + 3] = 255;

        const hb = clampByte(
          (0.32 + twill * 0.28 + honeycomb * 1.1 + stackWave * 0.9 - seamGroove * 0.3 + seamRidge * 0.35 - isHemFold * 0.22 + (isHemStitch ? 0.18 : 0)) * 255,
        );
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = hb;
        iB.data[idx + 3] = 255;
      }
    }
    ctxM.putImageData(iM, 0, 0);
    ctxB.putImageData(iB, 0, 0);
  }

  const map = configureTexture(cMap, true, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  const bumpMap = configureTexture(cBump, false, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  return { map, bumpMap, dispose: () => { map.dispose(); bumpMap.dispose(); } };
}

/**
 * Matching tileable denim texture + rear yoke/pocket stitching baked onto the
 * sleek contoured seated hip/pelvis saddle (`u = 0.0 / 1.0` rear center `+Z`,
 * `v = 0` bottom -> `v = 1` waistband).
 */
export function createJeanPelvisTextures(maxAnisotropy = 4): AlbedoBumpSet {
  const w = 512;
  const h = 256;
  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = w;
  cMap.height = cBump.height = h;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');

  if (ctxM && ctxB) {
    const iM = ctxM.createImageData(w, h);
    const iB = ctxB.createImageData(w, h);
    for (let py = 0; py < h; py++) {
      const v = 1 - py / (h - 1);
      for (let px = 0; px < w; px++) {
        const u = px / w;
        const { twill, fleck } = sampleDenimTwill(u, v, 3.2, 2.0);
        const wash = tileFbm(u, v, 4, 2, 541);
        const waistDark = smoothstep(0.76, 0.94, v) * 0.08;
        const shade = 0.24 + twill * 0.22 + (wash - 0.5) * 0.05 - waistDark;
        const idx = (py * w + px) * 4;
        iM.data[idx] = clampByte(30 + shade * 40 + fleck * 7);
        iM.data[idx + 1] = clampByte(42 + shade * 50 + fleck * 8);
        iM.data[idx + 2] = clampByte(55 + shade * 60 + fleck * 8);
        iM.data[idx + 3] = 255;
        const hb = clampByte((0.35 + twill * 0.3) * 255);
        iB.data[idx] = iB.data[idx + 1] = iB.data[idx + 2] = hb;
        iB.data[idx + 3] = 255;
      }
    }
    ctxM.putImageData(iM, 0, 0);
    ctxB.putImageData(iB, 0, 0);

    // Subtle waistband seam + rear V-yoke & flat double-stitched pentagon back pockets
    const drawBackPocket = (cx: number) => {
      const pw = 56;
      const topY = 98;
      const sideY = 160;
      const tipY = 180;
      ctxM.save();
      ctxM.beginPath();
      ctxM.moveTo(cx - pw / 2, topY);
      ctxM.lineTo(cx + pw / 2, topY);
      ctxM.lineTo(cx + pw * 0.45, sideY);
      ctxM.lineTo(cx, tipY);
      ctxM.lineTo(cx - pw * 0.45, sideY);
      ctxM.closePath();
      ctxM.fillStyle = 'rgba(22, 30, 42, 0.16)';
      ctxM.fill();
      ctxM.strokeStyle = 'rgba(18, 25, 36, 0.55)';
      ctxM.lineWidth = 2.2;
      ctxM.stroke();

      // Delicate twin muted-ochre perimeter topstitching
      ctxM.setLineDash([4, 3]);
      ctxM.strokeStyle = 'rgba(148, 114, 68, 0.78)';
      ctxM.lineWidth = 1.4;
      ctxM.stroke();

      // Classic subtle Levi's-style curved double-arch stitching across mid-pocket
      ctxM.beginPath();
      ctxM.moveTo(cx - pw * 0.44, topY + 28);
      ctxM.quadraticCurveTo(cx - pw * 0.2, topY + 22, cx, topY + 39);
      ctxM.quadraticCurveTo(cx + pw * 0.2, topY + 22, cx + pw * 0.44, topY + 28);
      ctxM.stroke();
      ctxM.setLineDash([]);
      ctxM.restore();
    };

    // Draw rear pockets flanking u = 0 / 1 (seam at px = 0 and px = w)
    drawBackPocket(52);
    drawBackPocket(w - 52);

    // Subtle tiny crimson Levi's red tab woven onto inner seam of right back pocket (u > 0)
    ctxM.fillStyle = '#b42828';
    ctxM.fillRect(19, 112, 6, 15);

    // Subtle waistband topstitching & center rear seam
    ctxM.setLineDash([4, 3]);
    ctxM.strokeStyle = 'rgba(142, 108, 64, 0.65)';
    ctxM.lineWidth = 1.5;
    ctxM.beginPath();
    ctxM.moveTo(0, 44);
    ctxM.lineTo(w, 44);
    ctxM.stroke();
    ctxM.setLineDash([]);
  }

  const map = configureTexture(cMap, true, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  const bumpMap = configureTexture(cBump, false, maxAnisotropy, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
  return { map, bumpMap, dispose: () => { map.dispose(); bumpMap.dispose(); } };
}

/** Muted authentic tan jacron leather rear waistband patch with subtle crimson stamp. */
export function createJeansPatchTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 80;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#b47f4f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8b5d34';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.strokeStyle = '#6c4524';
    ctx.setLineDash([5, 3]);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.setLineDash([]);
    ctx.fillStyle = '#9a342a';
    ctx.fillRect(22, 17, w - 44, 6);
    ctx.fillRect(30, 30, 26, 15);
    ctx.fillRect(w - 56, 30, 26, 15);
    ctx.fillRect(24, 52, w - 48, 4);
    ctx.fillStyle = '#5e221b';
    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('511', 34, 69);
    ctx.fillText('32 30', 92, 69);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// 3. 1:1 VALENTINO GARAVANI ROCKRUNNER CAMOUFLAGE SNEAKER PBR TEXTURES
// ---------------------------------------------------------------------------

/** Shared normalized side-profile height ceiling for Rockrunner UV projection (meters). */
export const ROCKRUNNER_UV_H_MIN = 0.008;
export const ROCKRUNNER_UV_H_MAX = 0.122;

/**
 * Generates high-resolution 1024×512 multi-channel PBR maps (albedo, bump,
 * roughness) mapped 1:1 onto the Valentino Garavani Rockrunner's side-profile
 * normalized coordinates:
 *   f = 0 (toe tip, left) -> f = 1 (heel back, right)
 *   h = ROCKRUNNER_UV_H_MIN (bottom) -> ROCKRUNNER_UV_H_MAX (top)
 * Matches the user's exact olive colorway & panel CAD cuts:
 *   - Smooth satin dark charcoal leather toe cap with twin needle-stitching
 *   - Continuous warm olive-brown fuzzy suede mudguard + slanted midfoot saddle
 *     + scalloped eyestay framing the crisp trapezoidal camo mesh window
 *   - Organic multi-tone olive/sage/charcoal Valentino camouflage upper with
 *     satin leather vs matte canvas roughness contrast & twin diagonal stitch seams
 *   - Deep olive-moss suede heel counter & lighter smooth sage-olive heel tab
 *   - Crisp matte-black padded collar binding along the ankle rim
 */
export function createRockrunnerUpperTextures(maxAnisotropy = 4): PbrTextureSet {
  const W = 1024;
  const H = 512;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const cMap = make();
  const cBump = make();
  const cRough = make();
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const ctxR = cRough.getContext('2d');

  // Helper mapping normalized shoe profile (f in [0,1] toe->heel, h in meters) -> canvas px
  const sx = (f: number) => f * W;
  const sy = (h: number) =>
    H * (1 - (h - ROCKRUNNER_UV_H_MIN) / (ROCKRUNNER_UV_H_MAX - ROCKRUNNER_UV_H_MIN));

  /** Paints a tiny reusable procedural stipple/weave grain pattern canvas. */
  const makeGrainCanvas = (kind: 'mesh' | 'suede' | 'leather') => {
    const s = 64;
    const g = document.createElement('canvas');
    g.width = g.height = s;
    const gx = g.getContext('2d');
    if (!gx) return g;
    const img = gx.createImageData(s, s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        let v = 128;
        if (kind === 'mesh') {
          const w1 = (x + y) % 2 === 0 ? 18 : -16;
          const w2 = (x % 4 === 0 || y % 4 === 0) ? -14 : 10;
          v = 128 + w1 + w2;
        } else if (kind === 'suede') {
          const n1 = (hash2(x, y, s, 919) - 0.5) * 68;
          const n2 = (tileFbm(x / s, y / s, 6, 2, 947) - 0.5) * 44;
          v = 128 + n1 + n2;
        } else {
          const p = (tileFbm(x / s, y / s, 14, 2, 977) - 0.5) * 26;
          v = 128 + p;
        }
        const i = (y * s + x) * 4;
        const b = clampByte(v);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    }
    gx.putImageData(img, 0, 0);
    return g;
  };

  const traceSmoothClosed = (ctx: CanvasRenderingContext2D, pts: [number, number][]) => {
    ctx.beginPath();
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % n];
      const mx = (sx(p0[0]) + sx(p1[0])) * 0.5;
      const my = (sy(p0[1]) + sy(p1[1])) * 0.5;
      if (i === 0) {
        const prev = pts[n - 1];
        ctx.moveTo((sx(prev[0]) + sx(p0[0])) * 0.5, (sy(prev[1]) + sy(p0[1])) * 0.5);
      }
      ctx.quadraticCurveTo(sx(p0[0]), sy(p0[1]), mx, my);
    }
    ctx.closePath();
  };

  const tracePoly = (ctx: CanvasRenderingContext2D, pts: [number, number][], close = false) => {
    ctx.beginPath();
    pts.forEach(([f, h], i) => {
      if (i === 0) ctx.moveTo(sx(f), sy(h));
      else ctx.lineTo(sx(f), sy(h));
    });
    if (close) ctx.closePath();
  };

  if (ctxM && ctxB && ctxR) {
    const meshPat = ctxM.createPattern(makeGrainCanvas('mesh'), 'repeat');
    const suedePat = ctxM.createPattern(makeGrainCanvas('suede'), 'repeat');
    const leatherPat = ctxM.createPattern(makeGrainCanvas('leather'), 'repeat');

    const applyGrain = (
      ctx: CanvasRenderingContext2D,
      pat: CanvasPattern | null,
      alpha: number,
    ) => {
      if (!pat) return;
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    };

    // --- 1. BASE MATTE CHARCOAL-OLIVE NYLON CANVAS (vamp & quarter substrate) ---
    ctxM.fillStyle = '#252926';
    ctxM.fillRect(0, 0, W, H);
    ctxB.fillStyle = 'rgb(108,108,108)';
    ctxB.fillRect(0, 0, W, H);
    ctxR.fillStyle = 'rgb(218,218,218)'; // matte nylon canvas (~0.85)
    ctxR.fillRect(0, 0, W, H);

    // Subtle woven camo fabric tones matching Turn 4 + Turn 5 side & 3/4 photos
    const fillCamoLobe = (
      pts: [number, number][],
      color: string,
      roughByte: number,
      isLeather: boolean,
    ) => {
      // Albedo
      ctxM.save();
      traceSmoothClosed(ctxM, pts);
      ctxM.fillStyle = color;
      ctxM.fill();
      if (isLeather) {
        ctxM.strokeStyle = 'rgba(14, 16, 14, 0.58)';
        ctxM.lineWidth = 2.0;
        ctxM.stroke();
        ctxM.clip();
        ctxM.setLineDash([4, 4]);
        ctxM.strokeStyle = 'rgba(200, 206, 188, 0.14)';
        ctxM.lineWidth = 1.1;
        traceSmoothClosed(ctxM, pts);
        ctxM.stroke();
        ctxM.setLineDash([]);
      }
      ctxM.restore();

      // Bump (leather camo overlays sit slightly raised above woven canvas!)
      ctxB.save();
      traceSmoothClosed(ctxB, pts);
      ctxB.fillStyle = isLeather ? 'rgb(138,138,138)' : 'rgb(112,112,112)';
      ctxB.fill();
      ctxB.restore();

      // Roughness (distinct satin leather 0.40 vs matte canvas 0.85 contrast!)
      ctxR.save();
      traceSmoothClosed(ctxR, pts);
      ctxR.fillStyle = `rgb(${roughByte},${roughByte},${roughByte})`;
      ctxR.fill();
      ctxR.restore();
    };

    // --- Sinuous interlocking Valentino Garavani camouflage shapes (multi-lobed, never ovals!) ---
    // Layer A: Broad muted olive-green & sage-moss woven nylon canvas base sweeps
    fillCamoLobe(
      [
        [0.01, 0.048], [0.09, 0.044], [0.14, 0.052], [0.21, 0.045], [0.29, 0.050],
        [0.26, 0.062], [0.31, 0.072], [0.22, 0.086], [0.15, 0.076], [0.08, 0.086], [0.01, 0.070],
      ],
      '#586449', 216, false,
    );
    fillCamoLobe(
      [
        [0.24, 0.044], [0.33, 0.044], [0.41, 0.056], [0.38, 0.074],
        [0.32, 0.068], [0.26, 0.076], [0.22, 0.058],
      ],
      '#616d52', 218, false,
    );
    fillCamoLobe(
      [
        [0.42, 0.022], [0.51, 0.018], [0.55, 0.032], [0.64, 0.022], [0.73, 0.026],
        [0.70, 0.042], [0.78, 0.054], [0.72, 0.068], [0.62, 0.062], [0.56, 0.074],
        [0.46, 0.078], [0.42, 0.064], [0.49, 0.052], [0.43, 0.038],
      ],
      '#445038', 214, false,
    );
    fillCamoLobe(
      [
        [0.54, 0.050], [0.63, 0.045], [0.68, 0.056], [0.79, 0.050], [0.85, 0.066],
        [0.77, 0.078], [0.69, 0.072], [0.61, 0.082], [0.52, 0.072], [0.58, 0.062],
      ],
      '#58644a', 214, false,
    );

    // Layer B: Sleek satin forest-olive & sage-olive smooth calfskin wavy overlays
    fillCamoLobe(
      [
        [0.08, 0.052], [0.14, 0.048], [0.18, 0.058], [0.23, 0.056], [0.21, 0.070],
        [0.14, 0.074], [0.10, 0.082], [0.04, 0.070], [0.10, 0.062],
      ],
      '#394c38', 110, true,
    );
    fillCamoLobe(
      [
        [0.45, 0.046], [0.52, 0.038], [0.58, 0.046], [0.54, 0.056], [0.60, 0.064],
        [0.53, 0.074], [0.46, 0.068], [0.41, 0.076], [0.39, 0.060], [0.47, 0.056],
      ],
      '#3c4932', 112, true,
    );
    fillCamoLobe(
      [
        [0.46, 0.022], [0.53, 0.020], [0.58, 0.028], [0.55, 0.038],
        [0.62, 0.042], [0.57, 0.050], [0.49, 0.044], [0.45, 0.034],
      ],
      '#525f43', 108, true,
    );
    fillCamoLobe(
      [
        [0.63, 0.036], [0.71, 0.030], [0.78, 0.038], [0.74, 0.050],
        [0.81, 0.058], [0.73, 0.066], [0.67, 0.056], [0.61, 0.050],
      ],
      '#36412b', 112, true,
    );
    fillCamoLobe(
      [
        [0.29, 0.048], [0.36, 0.047], [0.39, 0.056], [0.34, 0.064], [0.27, 0.060],
      ],
      '#354e3c', 198, false,
    );

    // Layer C: Iconic deep charcoal-black sinuous smooth calfskin camo ribbons (bold contrast!)
    fillCamoLobe(
      [
        [0.13, 0.043], [0.19, 0.046], [0.24, 0.042], [0.27, 0.052], [0.21, 0.059],
        [0.16, 0.055], [0.11, 0.062], [0.09, 0.050],
      ],
      '#1d2124', 96, true,
    );
    fillCamoLobe(
      [
        [0.50, 0.036], [0.57, 0.030], [0.63, 0.036], [0.69, 0.028], [0.72, 0.039],
        [0.65, 0.048], [0.69, 0.056], [0.61, 0.060], [0.56, 0.050], [0.49, 0.046],
      ],
      '#1f2327', 96, true,
    );
    fillCamoLobe(
      [
        [0.44, 0.016], [0.51, 0.015], [0.54, 0.023], [0.49, 0.030], [0.43, 0.026],
      ],
      '#1e2225', 98, true,
    );
    fillCamoLobe(
      [
        [0.57, 0.064], [0.64, 0.059], [0.70, 0.067], [0.77, 0.064], [0.79, 0.074],
        [0.71, 0.080], [0.64, 0.074], [0.58, 0.080], [0.55, 0.072],
      ],
      '#212529', 96, true,
    );
    // Light pale sage-moss interlocking ribbon highlights (matches Turn 4/5 photo)
    fillCamoLobe(
      [
        [0.25, 0.055], [0.31, 0.058], [0.34, 0.067], [0.28, 0.068], [0.24, 0.062],
      ],
      '#6d775b', 216, false,
    );
    fillCamoLobe(
      [
        [0.48, 0.058], [0.54, 0.062], [0.59, 0.056], [0.63, 0.063],
        [0.57, 0.069], [0.51, 0.067], [0.47, 0.063],
      ],
      '#697356', 118, true,
    );

    // Subtle nylon weave grain across the entire camo base
    applyGrain(ctxM, meshPat, 0.24);
    applyGrain(ctxB, meshPat, 0.42);

    // --- 2. ICONIC TWIN PARALLEL DIAGONAL DOUBLE-STITCH QUARTER SEAMS ---
    // Strictly parallel to the rear edge of the slanted suede saddle (up-forward toward laces!)
    const drawQuarterStitchRibbon = (fBot: number, fTop: number) => {
      for (const df of [-0.0046, 0.0046]) {
        ctxM.save();
        ctxM.beginPath();
        ctxM.moveTo(sx(fBot + df), sy(0.016));
        ctxM.lineTo(sx(fTop + df), sy(0.084));
        ctxM.strokeStyle = 'rgba(8, 10, 8, 0.94)';
        ctxM.lineWidth = 2.6;
        ctxM.setLineDash([7, 3.8]);
        ctxM.stroke();
        ctxM.strokeStyle = 'rgba(198, 204, 178, 0.34)';
        ctxM.lineWidth = 1.2;
        ctxM.lineDashOffset = 2;
        ctxM.stroke();
        ctxM.restore();

        ctxB.save();
        ctxB.beginPath();
        ctxB.moveTo(sx(fBot + df), sy(0.016));
        ctxB.lineTo(sx(fTop + df), sy(0.084));
        ctxB.strokeStyle = 'rgb(48,48,48)';
        ctxB.lineWidth = 3.0;
        ctxB.setLineDash([7, 3.8]);
        ctxB.stroke();
        ctxB.restore();
      }
      ctxM.setLineDash([]);
      ctxB.setLineDash([]);
    };
    drawQuarterStitchRibbon(0.562, 0.448);
    drawQuarterStitchRibbon(0.638, 0.524);

    // Sleek dark satin leather upper-quarter collar strip right behind top eyelet (matches photo)
    const collarStripPts: [number, number][] = [
      [0.57, 0.080], [0.64, 0.072], [0.76, 0.068], [0.85, 0.075],
      [0.86, 0.090], [0.75, 0.082], [0.63, 0.086], [0.57, 0.092],
    ];
    ctxM.save();
    traceSmoothClosed(ctxM, collarStripPts);
    ctxM.fillStyle = 'rgba(30, 34, 36, 0.92)';
    ctxM.fill();
    ctxM.strokeStyle = 'rgba(10, 12, 13, 0.78)';
    ctxM.lineWidth = 2.0;
    ctxM.setLineDash([5, 4]);
    ctxM.stroke();
    ctxM.setLineDash([]);
    ctxM.restore();
    ctxR.save();
    traceSmoothClosed(ctxR, collarStripPts);
    ctxR.fillStyle = 'rgb(96,96,96)';
    ctxR.fill();
    ctxR.restore();

    // --- 3. WARM OLIVE-BROWN FUZZY SUEDE MUDGUARD + SLANTED SADDLE + EYESTAY ---
    // Continuous die-cut Rockrunner silhouette with crisp 4-sided trapezoidal camo window cutout
    const traceSuedeOverlay = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.moveTo(sx(-0.02), sy(0.012));
      ctx.lineTo(sx(0.506), sy(0.014));
      // Straight-ish rear edge of slanted midfoot saddle parallel to the diagonal quarter stitches
      ctx.lineTo(sx(0.408), sy(0.069));
      // Lower curved border of the scalloped eyestay rail sweeping up-back to top eyelet lobe
      ctx.quadraticCurveTo(sx(0.492), sy(0.078), sx(0.572), sy(0.080));
      ctx.quadraticCurveTo(sx(0.640), sy(0.082), sx(0.662), sy(0.090));
      ctx.quadraticCurveTo(sx(0.668), sy(0.102), sx(0.625), sy(0.112));
      ctx.lineTo(sx(0.308), sy(0.116));
      ctx.lineTo(sx(0.254), sy(0.082));
      // Crisp rounded front corner of eyestay curving down above the trapezoidal window
      ctx.quadraticCurveTo(sx(0.244), sy(0.070), sx(0.268), sy(0.063));
      ctx.lineTo(sx(0.220), sy(0.059));
      // Continuous crisp ~8.5mm olive-brown suede mudguard wrapping cleanly all the way to the toe nose
      ctx.quadraticCurveTo(sx(0.112), sy(0.058), sx(0.026), sy(0.052));
      ctx.lineTo(sx(-0.02), sy(0.048));
      ctx.closePath();

      // Inner cutout: crisp slightly angled 4-sided trapezoidal camo mesh window (matches photos!)
      ctx.moveTo(sx(0.242), sy(0.049));
      ctx.lineTo(sx(0.352), sy(0.045));
      ctx.quadraticCurveTo(sx(0.365), sy(0.045), sx(0.371), sy(0.053));
      ctx.lineTo(sx(0.391), sy(0.067));
      ctx.quadraticCurveTo(sx(0.394), sy(0.072), sx(0.380), sy(0.072));
      ctx.lineTo(sx(0.280), sy(0.062));
      ctx.quadraticCurveTo(sx(0.264), sy(0.060), sx(0.242), sy(0.052));
      ctx.closePath();
    };

    ctxM.save();
    traceSuedeOverlay(ctxM);
    ctxM.strokeStyle = 'rgba(14, 12, 8, 0.45)';
    ctxM.lineWidth = 6.5;
    ctxM.stroke();
    ctxM.restore();

    ctxM.save();
    traceSuedeOverlay(ctxM);
    const suedeGrad = ctxM.createLinearGradient(sx(0.1), sy(0.09), sx(0.55), sy(0.02));
    suedeGrad.addColorStop(0, '#73603c');
    suedeGrad.addColorStop(0.5, '#675534');
    suedeGrad.addColorStop(1, '#5b4b2d');
    ctxM.fillStyle = suedeGrad;
    ctxM.fill('evenodd');
    ctxM.clip('evenodd');
    applyGrain(ctxM, suedePat, 0.48);
    ctxM.strokeStyle = 'rgba(32, 24, 12, 0.76)';
    ctxM.lineWidth = 2.0;
    ctxM.setLineDash([6, 4]);
    traceSuedeOverlay(ctxM);
    ctxM.stroke();
    ctxM.setLineDash([]);
    ctxM.restore();

    ctxB.save();
    traceSuedeOverlay(ctxB);
    ctxB.fillStyle = 'rgb(178,178,178)';
    ctxB.fill('evenodd');
    ctxB.clip('evenodd');
    applyGrain(ctxB, suedePat, 0.65);
    ctxB.restore();

    ctxR.save();
    traceSuedeOverlay(ctxR);
    ctxR.fillStyle = 'rgb(246,246,246)';
    ctxR.fill('evenodd');
    ctxR.restore();

    // Signature rounded oval top double-eyelet lace-loop accent on eyestay rear nose
    ctxM.save();
    ctxM.translate(sx(0.598), sy(0.090));
    ctxM.rotate(0.22);
    ctxM.beginPath();
    ctxM.ellipse(0, 0, sx(0.024), 9, 0, 0, Math.PI * 2);
    ctxM.fillStyle = '#4e3f24';
    ctxM.fill();
    ctxM.strokeStyle = '#2d2414';
    ctxM.lineWidth = 1.8;
    ctxM.stroke();
    ctxM.beginPath();
    ctxM.ellipse(0, 0, sx(0.011), 3.6, 0, 0, Math.PI * 2);
    ctxM.fillStyle = '#262218';
    ctxM.fill();
    ctxM.restore();

    // --- 4. SMOOTH SATIN DARK CHARCOAL LEATHER TOE CAP (leaving crisp 7.5mm suede mudguard above!) ---
    const traceToeCap = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.moveTo(sx(-0.02), sy(0.010));
      ctx.lineTo(sx(0.308), sy(0.010));
      ctx.quadraticCurveTo(sx(0.270), sy(0.042), sx(0.212), sy(0.044));
      ctx.quadraticCurveTo(sx(0.110), sy(0.043), sx(0.026), sy(0.038));
      ctx.lineTo(sx(-0.02), sy(0.034));
      ctx.closePath();
    };

    ctxM.save();
    traceToeCap(ctxM);
    const toeGrad = ctxM.createLinearGradient(sx(0), sy(0.050), sx(0.28), sy(0.014));
    toeGrad.addColorStop(0, '#464b53');
    toeGrad.addColorStop(0.52, '#30343b');
    toeGrad.addColorStop(1, '#22252b');
    ctxM.fillStyle = toeGrad;
    ctxM.fill();
    ctxM.clip();
    applyGrain(ctxM, leatherPat, 0.16);
    ctxM.strokeStyle = 'rgba(10, 11, 13, 0.82)';
    ctxM.lineWidth = 3.0;
    traceToeCap(ctxM);
    ctxM.stroke();
    ctxM.setLineDash([5, 3.5]);
    ctxM.strokeStyle = 'rgba(165, 172, 184, 0.36)';
    ctxM.lineWidth = 1.3;
    for (const dy of [5, 10]) {
      ctxM.save();
      ctxM.translate(0, dy);
      traceToeCap(ctxM);
      ctxM.stroke();
      ctxM.restore();
    }
    ctxM.setLineDash([]);
    ctxM.restore();

    ctxB.save();
    traceToeCap(ctxB);
    ctxB.fillStyle = 'rgb(204,204,204)';
    ctxB.fill();
    ctxB.clip();
    applyGrain(ctxB, leatherPat, 0.22);
    ctxB.restore();

    ctxR.save();
    traceToeCap(ctxR);
    ctxR.fillStyle = 'rgb(88,88,88)';
    ctxR.fill();
    ctxR.restore();

    // --- 5. DEEP OLIVE-MOSS SUEDE HEEL COUNTER ---
    const traceHeelSuede = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.moveTo(sx(0.682), sy(0.016));
      ctx.lineTo(sx(1.02), sy(0.016));
      ctx.lineTo(sx(1.02), sy(0.078));
      ctx.quadraticCurveTo(sx(0.90), sy(0.074), sx(0.802), sy(0.064));
      ctx.quadraticCurveTo(sx(0.718), sy(0.054), sx(0.682), sy(0.016));
      ctx.closePath();
    };

    ctxM.save();
    traceHeelSuede(ctxM);
    ctxM.strokeStyle = 'rgba(14, 16, 10, 0.48)';
    ctxM.lineWidth = 6.0;
    ctxM.stroke();
    ctxM.fillStyle = '#42492d';
    ctxM.fill();
    ctxM.clip();
    applyGrain(ctxM, suedePat, 0.52);
    ctxM.setLineDash([5.5, 4]);
    ctxM.strokeStyle = 'rgba(24, 28, 16, 0.82)';
    ctxM.lineWidth = 1.9;
    traceHeelSuede(ctxM);
    ctxM.stroke();
    ctxM.save();
    ctxM.translate(6, 5);
    ctxM.strokeStyle = 'rgba(165, 170, 132, 0.25)';
    ctxM.lineWidth = 1.2;
    traceHeelSuede(ctxM);
    ctxM.stroke();
    ctxM.restore();
    ctxM.setLineDash([]);
    ctxM.restore();

    ctxB.save();
    traceHeelSuede(ctxB);
    ctxB.fillStyle = 'rgb(184,184,184)';
    ctxB.fill();
    ctxB.clip();
    applyGrain(ctxB, suedePat, 0.65);
    ctxB.restore();

    ctxR.save();
    traceHeelSuede(ctxR);
    ctxR.fillStyle = 'rgb(246,246,246)';
    ctxR.fill();
    ctxR.restore();

    // --- 6. SMOOTH MUTED OLIVE-LEATHER UPPER HEEL SHIELD TAB ---
    const traceHeelTab = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.moveTo(sx(0.808), sy(0.074));
      ctx.quadraticCurveTo(sx(0.875), sy(0.068), sx(1.02), sy(0.074));
      ctx.lineTo(sx(1.02), sy(0.104));
      ctx.quadraticCurveTo(sx(0.92), sy(0.105), sx(0.865), sy(0.092));
      ctx.quadraticCurveTo(sx(0.825), sy(0.083), sx(0.808), sy(0.074));
      ctx.closePath();
    };

    ctxM.save();
    traceHeelTab(ctxM);
    ctxM.strokeStyle = 'rgba(16, 18, 12, 0.52)';
    ctxM.lineWidth = 5.0;
    ctxM.stroke();
    const tabGrad = ctxM.createLinearGradient(sx(0.82), sy(0.104), sx(1.0), sy(0.07));
    tabGrad.addColorStop(0, '#626a4a');
    tabGrad.addColorStop(1, '#50573c');
    ctxM.fillStyle = tabGrad;
    ctxM.fill();
    ctxM.clip();
    applyGrain(ctxM, leatherPat, 0.16);
    ctxM.setLineDash([5, 3.5]);
    ctxM.strokeStyle = 'rgba(24, 28, 18, 0.62)';
    ctxM.lineWidth = 1.6;
    traceHeelTab(ctxM);
    ctxM.stroke();
    ctxM.setLineDash([]);
    ctxM.restore();

    ctxB.save();
    traceHeelTab(ctxB);
    ctxB.fillStyle = 'rgb(206,206,206)';
    ctxB.fill();
    ctxB.restore();

    ctxR.save();
    traceHeelTab(ctxR);
    ctxR.fillStyle = 'rgb(96,96,96)'; // crisp smooth satin leather contrast vs suede below!
    ctxR.fill();
    ctxR.restore();

    // --- 7. SUBTLE AO RIGHT ALONG THE MIDSOLE WELT LINE ---
    const weltGrad = ctxM.createLinearGradient(0, sy(0.012), 0, sy(0.036));
    weltGrad.addColorStop(0, 'rgba(10, 10, 8, 0.42)');
    weltGrad.addColorStop(1, 'rgba(10, 10, 8, 0)');
    ctxM.fillStyle = weltGrad;
    tracePoly(
      ctxM,
      [
        [-0.02, 0.008], [1.02, 0.008], [1.02, 0.042], [0.5, 0.032], [-0.02, 0.030],
      ],
      true,
    );
    ctxM.fill();
  }

  const map = configureTexture(cMap, true, maxAnisotropy, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
  const bumpMap = configureTexture(cBump, false, maxAnisotropy, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
  const roughnessMap = configureTexture(cRough, false, maxAnisotropy, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Smooth dark-olive tongue texture with woven VALENTINO GARAVANI center label & cream stripe. */
export function createRockrunnerTongueTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Smooth deep olive-green calfskin leather tongue base
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#3a412f');
    grad.addColorStop(0.5, '#4c543e');
    grad.addColorStop(1, '#363d2c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle matte black/dark-olive perimeter binding around crown tip
    ctx.strokeStyle = '#181a18';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    // Iconic thin cream/off-white woven stripe near top of tongue + woven label band
    ctx.fillStyle = '#d7d4c6';
    ctx.fillRect(8, 22, w - 16, 5);

    ctx.fillStyle = '#404735';
    ctx.fillRect(38, 10, 52, 92);
    ctx.strokeStyle = 'rgba(220, 218, 206, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(41, 13, 46, 86);

    // Tiny subtle silver-cream V rockstud emblem & VALENTINO micro-label
    ctx.strokeStyle = '#dad7ca';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(64, 38, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#dad7ca';
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('V', 64, 39);
    ctx.font = '700 7px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('VALENTINO', 64, 62);
    ctx.font = '500 5.5px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillStyle = 'rgba(218, 215, 202, 0.8)';
    ctx.fillText('GARAVANI', 64, 72);
  }

  return configureTexture(canvas, true, maxAnisotropy, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

// ---------------------------------------------------------------------------
// 4. HAND-CROCHETED AMIGURUMI YARN TEXTURES (shared with DeskProps.tsx)
// ---------------------------------------------------------------------------

/**
 * Chunky cozy single-crochet amigurumi yarn stitch albedo & bump texture set
 * for the two tiny crocheted dachshund desk toys.
 */
export function createCrochetTextures(
  baseHex: string,
  darkHex: string,
  highlightHex: string,
  repeatX = 4,
  repeatY = 4,
): AlbedoBumpSet {
  const size = 128;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const ctxM = cMap.getContext('2d');
  const ctxB = cBump.getContext('2d');

  const [br, bg, bb] = hexToRgb(baseHex);
  const [dr, dg, db] = hexToRgb(darkHex);
  const [hr, hg, hb] = hexToRgb(highlightHex);

  if (ctxM && ctxB) {
    const iM = ctxM.createImageData(size, size);
    const iB = ctxB.createImageData(size, size);
    const cols = 8;
    const rows = 8;

    for (let py = 0; py < size; py++) {
      const v = py / size;
      const rPos = v * rows;
      const rIdx = Math.floor(rPos);
      const ry = rPos - rIdx;
      for (let px = 0; px < size; px++) {
        const u = px / size;
        const cPos = (u * cols + (rIdx % 2) * 0.5) % cols;
        const rx = cPos - Math.floor(cPos);

        const dx = Math.abs(rx - 0.5);
        const dy = ry - 0.5;
        const vLeg = Math.abs(dx - (0.24 - dy * 0.22));
        const loopProfile =
          Math.exp(-Math.pow(vLeg / 0.16, 2)) * Math.exp(-Math.pow(dy / 0.42, 2));
        const puff = Math.sqrt(
          Math.max(0, 1 - Math.min(1, ((rx - 0.5) * 1.9) ** 2 + ((ry - 0.5) * 1.95) ** 2)),
        );
        const fuzz = (hash2(px, py, size, 809) - 0.5) * 0.16;
        const hVal = Math.max(0, Math.min(1, loopProfile * 0.58 + puff * 0.48 + fuzz));

        let r: number;
        let g: number;
        let b: number;
        if (hVal < 0.5) {
          const t = hVal / 0.5;
          r = dr + (br - dr) * t;
          g = dg + (bg - dg) * t;
          b = db + (bb - db) * t;
        } else {
          const t = (hVal - 0.5) / 0.5;
          r = br + (hr - br) * t;
          g = bg + (hg - bg) * t;
          b = bb + (hb - bb) * t;
        }

        const idx = (py * size + px) * 4;
        iM.data[idx] = clampByte(r);
        iM.data[idx + 1] = clampByte(g);
        iM.data[idx + 2] = clampByte(b);
        iM.data[idx + 3] = 255;

        const bump = clampByte(hVal * 255);
        iB.data[idx] = bump;
        iB.data[idx + 1] = bump;
        iB.data[idx + 2] = bump;
        iB.data[idx + 3] = 255;
      }
    }
    ctxM.putImageData(iM, 0, 0);
    ctxB.putImageData(iB, 0, 0);
  }

  const map = configureTexture(cMap, true, 1, THREE.RepeatWrapping, THREE.RepeatWrapping, repeatX, repeatY);
  const bumpMap = configureTexture(cBump, false, 1, THREE.RepeatWrapping, THREE.RepeatWrapping, repeatX, repeatY);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}
