/**
 * Procedural CanvasTexture generators for the warm industrial-botanical café
 * interior and the matte-black woven rattan wire-leg chair.
 * Zero external image fetches — avoids 404 errors and keeps loads lightweight.
 */

import * as THREE from 'three';

/** Deterministic integer hash returning [0, 1) for seamless periodic noise. */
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

/** Seamless tileable 2D value noise in [0, 1]. */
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

  const ab = a + (b - a) * tx;
  const cd = c + (d - c) * tx;
  return ab + (cd - ab) * ty;
}

function tileFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(u, v, p, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Tileable troweled limewash / microcement plaster albedo map for the café
 * walls and seamless poured concrete floor, plus a shared micro-relief bump map.
 */
export function createPlasterConcreteTexture(
  variant: 'wall' | 'floor' | 'ceiling',
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Palette sampled from the reference café's warm, richly mottled limewash & concrete
  const palette =
    variant === 'wall'
      ? { dark: [142, 124, 102], light: [198, 179, 153], warm: [192, 165, 130], seed: 11 }
      : variant === 'floor'
        ? { dark: [144, 127, 105], light: [195, 177, 151], warm: [188, 163, 131], seed: 53 }
        : { dark: [158, 157, 154], light: [188, 186, 182], warm: [178, 174, 168], seed: 89 };

  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let py = 0; py < size; py++) {
      const v = py / size;
      for (let px = 0; px < size; px++) {
        const u = px / size;
        // Domain-warped organic trowel cloudiness
        const warpU = u + (tileFbm(u, v, 3, 3, palette.seed + 7) - 0.5) * 0.14;
        const warpV = v + (tileFbm(u, v, 3, 3, palette.seed + 23) - 0.5) * 0.14;
        const cloud = tileFbm(warpU, warpV, 4, 4, palette.seed);
        const fine = tileFbm(u, v, 24, 2, palette.seed + 41);
        const warmMix = tileFbm(u, v, 2, 3, palette.seed + 67);
        const t = Math.max(0, Math.min(1, cloud * 0.8 + fine * 0.2));

        let r = palette.dark[0] + (palette.light[0] - palette.dark[0]) * t;
        let g = palette.dark[1] + (palette.light[1] - palette.dark[1]) * t;
        let b = palette.dark[2] + (palette.light[2] - palette.dark[2]) * t;

        const wAmt = (warmMix - 0.42) * 0.42;
        if (wAmt > 0) {
          r += (palette.warm[0] - r) * wAmt;
          g += (palette.warm[1] - g) * wAmt;
          b += (palette.warm[2] - b) * wAmt;
        }

        // Subtle trowel streak & mineral speckle
        const speckle = (hash2(px, py, size, palette.seed + 131) - 0.5) * (variant === 'ceiling' ? 6 : 9);
        const idx = (py * size + px) * 4;
        data[idx] = clampByte(r + speckle);
        data[idx + 1] = clampByte(g + speckle * 0.96);
        data[idx + 2] = clampByte(b + speckle * 0.9);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Broad soft diagonal limewash brush clouds (wrapped for tileability)
    if (variant !== 'ceiling') {
      ctx.globalCompositeOperation = 'soft-light';
      for (let i = 0; i < 34; i++) {
        const cx = hash2(i, 1, 97, palette.seed) * size;
        const cy = hash2(i, 2, 97, palette.seed) * size;
        const rad = 48 + hash2(i, 3, 97, palette.seed) * 115;
        const bright = hash2(i, 4, 97, palette.seed) > 0.5;
        const col = bright ? 'rgba(255, 244, 224, 0.16)' : 'rgba(68, 52, 34, 0.16)';
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            const x = cx + ox;
            const y = cy + oy;
            if (x + rad < 0 || x - rad > size || y + rad < 0 || y - rad > size) continue;
            const grad = ctx.createRadialGradient(x, y, rad * 0.08, x, y, rad);
            grad.addColorStop(0, col);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad;
            ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Shared grayscale tileable bump map for plaster/concrete micro-relief. */
export function createConcreteBumpTexture(repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    for (let py = 0; py < size; py++) {
      const v = py / size;
      for (let px = 0; px < size; px++) {
        const u = px / size;
        const n = tileFbm(u, v, 8, 4, 307);
        const grain = hash2(px, py, size, 401) * 0.14;
        const val = clampByte((n * 0.86 + grain) * 255);
        const idx = (py * size + px) * 4;
        img.data[idx] = val;
        img.data[idx + 1] = val;
        img.data[idx + 2] = val;
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/** Natural pale timber grain for the overhead pergola slats and light-oak desk. */
export function createWoodGrainTexture(
  tone: 'pine' | 'oak',
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const base =
    tone === 'pine'
      ? { lo: [138, 106, 68], hi: [184, 150, 104], seed: 71 }
      : { lo: [148, 116, 78], hi: [184, 150, 108], seed: 113 };

  if (ctx) {
    const img = ctx.createImageData(w, h);
    for (let py = 0; py < h; py++) {
      const v = py / h;
      for (let px = 0; px < w; px++) {
        const u = px / w;
        const wave = tileFbm(u * 0.5, v * 2.0, 4, 3, base.seed) * 0.28;
        const rings = Math.sin((v * 18 + wave * 6.5) * Math.PI * 2) * 0.5 + 0.5;
        const fiber = tileFbm(u, v * 8, 16, 2, base.seed + 19);
        const t = Math.max(0, Math.min(1, Math.pow(rings, 1.35) * 0.65 + fiber * 0.35));
        const idx = (py * w + px) * 4;
        img.data[idx] = clampByte(base.lo[0] + (base.hi[0] - base.lo[0]) * t);
        img.data[idx + 1] = clampByte(base.lo[1] + (base.hi[1] - base.lo[1]) * t);
        img.data[idx + 2] = clampByte(base.lo[2] + (base.hi[2] - base.lo[2]) * t);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Soft white-and-warm-grey Carrara-style marble for the round café bistro tops. */
export function createMarbleTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    for (let py = 0; py < size; py++) {
      const v = py / size;
      for (let px = 0; px < size; px++) {
        const u = px / size;
        const turb = tileFbm(u, v, 4, 4, 223);
        const vein1 = Math.abs(Math.sin((u * 2.1 + v * 1.4 + turb * 1.65) * Math.PI));
        const vein2 = Math.abs(Math.sin((u * 1.2 - v * 2.6 + turb * 1.9) * Math.PI));
        const sharp1 = Math.pow(Math.max(0, 1 - vein1), 6.5);
        const sharp2 = Math.pow(Math.max(0, 1 - vein2), 9.0) * 0.55;
        const cloud = (tileFbm(u, v, 3, 3, 251) - 0.5) * 14;
        const vMix = Math.min(1, sharp1 * 0.55 + sharp2 * 0.45);
        const idx = (py * size + px) * 4;
        img.data[idx] = clampByte(224 - vMix * 64 + cloud);
        img.data[idx + 1] = clampByte(221 - vMix * 66 + cloud);
        img.data[idx + 2] = clampByte(216 - vMix * 68 + cloud);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export interface RattanTextureSet {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Tileable PBR texture set depicting the exact tightly-woven horizontal black
 * synthetic-rattan strands interlaced over spaced vertical ribs, with crisp
 * hairline open slits so warm café light peeks naturally through the chair shell.
 */
export function createRattanWeaveTextures(
  repeatX = 3.0,
  repeatY = 5.5,
  maxAnisotropy = 4,
): RattanTextureSet {
  const size = 256;
  const rows = 16; // Horizontal rattan strands per tile
  const ribs = 4; // Vertical structural ribs per tile

  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  };

  const cMap = makeCanvas();
  const cAlpha = makeCanvas();
  const cBump = makeCanvas();
  const cRough = makeCanvas();

  const ctxMap = cMap.getContext('2d');
  const ctxAlpha = cAlpha.getContext('2d');
  const ctxBump = cBump.getContext('2d');
  const ctxRough = cRough.getContext('2d');

  if (ctxMap && ctxAlpha && ctxBump && ctxRough) {
    const iMap = ctxMap.createImageData(size, size);
    const iAlpha = ctxAlpha.createImageData(size, size);
    const iBump = ctxBump.createImageData(size, size);
    const iRough = ctxRough.createImageData(size, size);

    for (let py = 0; py < size; py++) {
      const v = py / size;
      const rowPos = v * rows;
      const rowIdx = Math.floor(rowPos);
      const ry = rowPos - rowIdx; // [0, 1) across one strand + gap
      // Slight natural horizontal strand width variation
      const rowJitter = (hash2(rowIdx, 3, rows, 17) - 0.5) * 0.04;
      const strandFill = 0.76 + rowJitter; // Crisp horizontal rattan bands with hairline open slits
      const distY = Math.abs(ry - 0.5) / (strandFill * 0.5);
      const inStrand = distY <= 1.0;
      const strandProfile = inStrand ? Math.sqrt(Math.max(0, 1 - distY * distY)) : 0;

      for (let px = 0; px < size; px++) {
        const u = px / size;
        const ribPos = u * ribs;
        const ribIdx = Math.floor(ribPos);
        const rx = ribPos - ribIdx;
        const distX = Math.abs(rx - 0.5) / 0.14; // Slim vertical structural rib
        const inRib = distX <= 1.0;
        const ribProfile = inRib ? Math.sqrt(Math.max(0, 1 - distX * distX)) : 0;

        // Alternating over-under weave undulation where horizontal strands cross ribs
        const overUnder = Math.sin((u * ribs + (rowIdx % 2) * 0.5) * Math.PI * 2);
        const weaveHeight = 0.8 + overUnder * 0.2;
        const micro = (hash2(px, rowIdx, size, 91) - 0.5) * 6;

        let alpha = 0;
        let height = 0;
        let shade = 16;
        let rough = 210;

        if (inStrand) {
          const hStrand = strandProfile * weaveHeight;
          const hRib = ribProfile * (1.0 - weaveHeight * 0.45);
          const ribOnTop = inRib && hRib > hStrand * 0.72;
          height = ribOnTop ? 0.55 + ribProfile * 0.42 : 0.22 + hStrand * 0.75;
          // Raised rounded charcoal-black crowns catch warm Edison specular highlights
          const crown = ribOnTop ? ribProfile : strandProfile * (0.72 + overUnder * 0.28);
          shade = 20 + crown * 48 + micro;
          rough = 188 - crown * 92; // ~0.37 satin crowns, ~0.74 matte crevices
          alpha = distY < 0.88 ? 255 : clampByte(((1 - distY) / 0.12) * 255);
        } else if (inRib) {
          height = 0.18 + ribProfile * 0.42;
          shade = 16 + ribProfile * 26;
          rough = 165 - ribProfile * 45;
          alpha = distX < 0.82 ? 255 : clampByte(((1 - distX) / 0.18) * 255);
        }

        const idx = (py * size + px) * 4;
        // Very subtle cool-graphite tint matching black PE-rattan in the photo
        iMap.data[idx] = clampByte(shade * 0.98);
        iMap.data[idx + 1] = clampByte(shade);
        iMap.data[idx + 2] = clampByte(shade * 1.05);
        iMap.data[idx + 3] = 255;

        iAlpha.data[idx] = alpha;
        iAlpha.data[idx + 1] = alpha;
        iAlpha.data[idx + 2] = alpha;
        iAlpha.data[idx + 3] = 255;

        const hb = clampByte(height * 255);
        iBump.data[idx] = hb;
        iBump.data[idx + 1] = hb;
        iBump.data[idx + 2] = hb;
        iBump.data[idx + 3] = 255;

        const rb = clampByte(rough);
        iRough.data[idx] = rb;
        iRough.data[idx + 1] = rb;
        iRough.data[idx + 2] = rb;
        iRough.data[idx + 3] = 255;
      }
    }

    ctxMap.putImageData(iMap, 0, 0);
    ctxAlpha.putImageData(iAlpha, 0, 0);
    ctxBump.putImageData(iBump, 0, 0);
    ctxRough.putImageData(iRough, 0, 0);
  }

  const configure = (c: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  const map = configure(cMap, true);
  const alphaMap = configure(cAlpha, false);
  const bumpMap = configure(cBump, false);
  const roughnessMap = configure(cRough, false);

  return {
    map,
    alphaMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      alphaMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Subtle latticed oval shadow disc mirroring the delicate wicker shadow cast
 * by the woven black rattan chairs onto the smooth concrete floor.
 */
export function createRattanShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    // Soft ambient oval pool
    const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size * 0.48);
    grad.addColorStop(0, 'rgba(38, 30, 22, 0.34)');
    grad.addColorStop(0.52, 'rgba(38, 30, 22, 0.16)');
    grad.addColorStop(1, 'rgba(38, 30, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Faint woven wicker stripes clipped inside a rounded oval
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(size / 2, size / 2, size * 0.32, size * 0.36, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(24, 19, 14, 0.24)';
    ctx.lineWidth = 2.6;
    for (let y = 32; y < size - 32; y += 7.5) {
      ctx.beginPath();
      ctx.moveTo(32, y);
      ctx.lineTo(size - 32, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(24, 19, 14, 0.16)';
    ctx.lineWidth = 2;
    for (let x = 44; x < size - 44; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x, size - 32);
      ctx.stroke();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft warm golden-amber radial halo sprite for the bare Edison globe bulbs. */
export function createWarmGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 242, 204, 0.98)');
    grad.addColorStop(0.2, 'rgba(255, 198, 106, 0.68)');
    grad.addColorStop(0.5, 'rgba(248, 166, 68, 0.22)');
    grad.addColorStop(1, 'rgba(245, 156, 56, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft linear dark edge-occlusion strip for grounding walls and the banquette plinth. */
export function createWallAoTexture(): THREE.CanvasTexture {
  const w = 32;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(32, 24, 16, 0.52)');
    grad.addColorStop(0.35, 'rgba(32, 24, 16, 0.18)');
    grad.addColorStop(1, 'rgba(32, 24, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Feathery pinnate hanging fern frond (albedo + crisp alpha mask). */
export function createFernFrondTextures(): {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 128;
  const h = 256;
  const cMap = document.createElement('canvas');
  cMap.width = w;
  cMap.height = h;
  const cAlpha = document.createElement('canvas');
  cAlpha.width = w;
  cAlpha.height = h;

  const drawFrond = (ctx: CanvasRenderingContext2D, isAlpha: boolean) => {
    ctx.fillStyle = isAlpha ? '#000000' : '#35592b';
    ctx.fillRect(0, 0, w, h);

    // Central rachis stem running from v = 0 (bottom of canvas = base) to top (tip)
    const cx = w / 2;
    ctx.strokeStyle = isAlpha ? '#ffffff' : '#3d5e2f';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, h - 4);
    ctx.lineTo(cx, 12);
    ctx.stroke();

    const pairs = 19;
    for (let i = 0; i < pairs; i++) {
      const t = i / (pairs - 1); // 0 = base, 1 = tip
      const y = h - 18 - t * (h - 32);
      const env = Math.sin(Math.pow(t, 0.62) * Math.PI * 0.94);
      const len = (10 + env * 46) * (0.9 + ((i * 19) % 5) * 0.04);
      const wid = Math.max(3.2, 5.4 - t * 2.2);

      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, y + (side === 1 ? -3 : 0));
        ctx.rotate(side * (-0.32 - t * 0.28));
        ctx.beginPath();
        ctx.ellipse(side * len * 0.52, 0, len * 0.54, wid, 0, 0, Math.PI * 2);
        if (isAlpha) {
          ctx.fillStyle = '#ffffff';
        } else {
          const g = ctx.createLinearGradient(0, 0, side * len, 0);
          g.addColorStop(0, '#193014');
          g.addColorStop(0.62, '#2d4d20');
          g.addColorStop(1, t > 0.65 ? '#486c2f' : '#3a5c27');
          ctx.fillStyle = g;
        }
        ctx.fill();
        ctx.restore();
      }
    }
  };

  const ctxM = cMap.getContext('2d');
  const ctxA = cAlpha.getContext('2d');
  if (ctxM) drawFrond(ctxM, false);
  if (ctxA) drawFrond(ctxA, true);

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const alphaMap = new THREE.CanvasTexture(cAlpha);
  alphaMap.colorSpace = THREE.NoColorSpace;
  alphaMap.needsUpdate = true;

  return {
    map,
    alphaMap,
    dispose: () => {
      map.dispose();
      alphaMap.dispose();
    },
  };
}

/** Broad glossy split-leaf Monstera deliciosa texture (albedo + alpha mask). */
export function createMonsteraLeafTextures(): {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const cAlpha = document.createElement('canvas');
  cAlpha.width = size;
  cAlpha.height = size;

  const drawLeaf = (ctx: CanvasRenderingContext2D, isAlpha: boolean) => {
    ctx.fillStyle = isAlpha ? '#000000' : '#264f29';
    ctx.fillRect(0, 0, size, size);

    const cx = size / 2;
    // Heart-shaped outer silhouette (base near bottom y = size - 22, tip near y = 14)
    ctx.beginPath();
    ctx.moveTo(cx, size - 36);
    ctx.bezierCurveTo(cx - 52, size - 8, 18, size - 54, 22, size * 0.48);
    ctx.bezierCurveTo(26, 62, cx - 50, 26, cx, 12);
    ctx.bezierCurveTo(cx + 50, 26, size - 26, 62, size - 22, size * 0.48);
    ctx.bezierCurveTo(size - 18, size - 54, cx + 52, size - 8, cx, size - 36);
    ctx.closePath();

    if (isAlpha) {
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    } else {
      const g = ctx.createRadialGradient(cx, size * 0.56, 12, cx, size * 0.52, size * 0.5);
      g.addColorStop(0, '#2c5328');
      g.addColorStop(0.55, '#1d3c1e');
      g.addColorStop(1, '#122914');
      ctx.fillStyle = g;
      ctx.fill();
    }

    // Subtle paler veins
    if (!isAlpha) {
      ctx.strokeStyle = 'rgba(138, 182, 112, 0.36)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx, size - 36);
      ctx.lineTo(cx, 24);
      ctx.stroke();

      ctx.lineWidth = 2;
      for (const yFrac of [0.3, 0.45, 0.6, 0.74]) {
        const y = size * yFrac;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx, y);
          ctx.quadraticCurveTo(cx + side * 46, y - 14, cx + side * 88, y - 34 + (yFrac > 0.65 ? 26 : 0));
          ctx.stroke();
        }
      }
    }

    // Clean characteristic side fenestration splits
    if (isAlpha) {
      ctx.fillStyle = '#000000';
      const cuts: Array<{ y: number; side: number; len: number; angle: number; w: number }> = [
        { y: 78, side: -1, len: 52, angle: -0.42, w: 6 },
        { y: 122, side: -1, len: 68, angle: -0.25, w: 8 },
        { y: 168, side: -1, len: 62, angle: -0.02, w: 8 },
        { y: 84, side: 1, len: 50, angle: 0.4, w: 6 },
        { y: 130, side: 1, len: 66, angle: 0.22, w: 8 },
        { y: 174, side: 1, len: 58, angle: 0.04, w: 7.5 },
      ];
      for (const cut of cuts) {
        ctx.save();
        ctx.translate(cx + cut.side * 108, cut.y);
        ctx.rotate(cut.angle);
        ctx.beginPath();
        ctx.ellipse(-cut.side * cut.len * 0.42, 0, cut.len * 0.62, cut.w, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  const ctxM = cMap.getContext('2d');
  const ctxA = cAlpha.getContext('2d');
  if (ctxM) drawLeaf(ctxM, false);
  if (ctxA) drawLeaf(ctxA, true);

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const alphaMap = new THREE.CanvasTexture(cAlpha);
  alphaMap.colorSpace = THREE.NoColorSpace;
  alphaMap.needsUpdate = true;

  return {
    map,
    alphaMap,
    dispose: () => {
      map.dispose();
      alphaMap.dispose();
    },
  };
}

/** Minimal editorial café menu card print matching the small standing table cards. */
export function createMenuCardTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2d3136';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d9dad8';
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    ctx.fillStyle = '#f2f1ed';
    ctx.font = '700 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('COFFEE', 14, 48);
    ctx.fillText('& BAKE', 14, 76);
    ctx.fillStyle = 'rgba(242,241,237,0.7)';
    ctx.fillRect(14, 92, 54, 3);
    ctx.fillStyle = '#3a3e44';
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('DAILY MENU', 14, h * 0.78);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
