/**
 * Procedural CanvasTexture generators for grounded soft contact shadows,
 * the live-matched MacBook Pro display preview, and subtle surface detail.
 * Zero external image/HDR fetches — eliminates 404 errors and heavy downloads.
 */

import * as THREE from 'three';
import { PORTFOLIO_CONFIG } from '../config/portfolio';

/** Soft radial studio contact shadow disc for grounding on all renderers. */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.04,
      size / 2,
      size / 2,
      size * 0.5,
    );
    grad.addColorStop(0, 'rgba(18, 22, 30, 0.52)');
    grad.addColorStop(0.38, 'rgba(18, 22, 30, 0.24)');
    grad.addColorStop(0.72, 'rgba(18, 22, 30, 0.06)');
    grad.addColorStop(1, 'rgba(18, 22, 30, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft rounded rectangular glow halo around the MacBook display. */
export function createScreenGlowTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w / 2, h / 2, 18, w / 2, h / 2, w * 0.52);
    grad.addColorStop(0, 'rgba(235, 244, 255, 0.55)');
    grad.addColorStop(0.55, 'rgba(220, 234, 252, 0.16)');
    grad.addColorStop(1, 'rgba(220, 234, 252, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Fine grayscale velvet-buzz bump map for the avatar's short buzz-cut hair. */
export function createBuzzCutBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    let seed = 4219;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const v = 90 + Math.floor(((seed - 1) / 2147483646) * 140);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Smooth UV-mapped head albedo texture providing warm fair clay-render skin,
 * subtle cheek warmth, and a razor-smooth tapered buzz-cut hairline fade
 * (zero jagged polygon edges). Matches Three.js SphereGeometry UVs where
 * u = 0.25 maps to +Z (front face), u = 0.75 maps to -Z (back of head).
 */
export function createHeadSkinTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const img = ctx.createImageData(w, h);
    const skinR = 230;
    const skinG = 180;
    const skinB = 146;
    const hairR = 30;
    const hairG = 24;
    const hairB = 20;

    const sstep = (e0: number, e1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let py = 0; py < h; py++) {
      // Three.js SphereGeometry: flipY=true so canvas py=0 is v=1 (north pole +Y)
      const v = 1 - py / (h - 1);
      const theta = (1 - v) * Math.PI; // 0 at +Y, PI at -Y
      const sinT = Math.sin(theta);
      const ny = Math.cos(theta);

      for (let px = 0; px < w; px++) {
        const u = px / (w - 1);
        const phi = u * Math.PI * 2;
        const nx = -Math.cos(phi) * sinT;
        const nz = Math.sin(phi) * sinT;
        const ax = Math.abs(nx);

        // Analytical clean buzz-cut hairline (matches ProceduralAvatar)
        const frontLine = 0.42 + Math.pow(ax, 1.9) * 0.1;
        const earArch = Math.exp(-Math.pow((nz + 0.05) / 0.24, 2)) * 0.19;
        const sideburnDip = Math.exp(-Math.pow((nz - 0.3) / 0.11, 2)) * -0.17;
        const sideLine = 0.04 + earArch + sideburnDip;
        const backLine = -0.34 + Math.pow(ax, 2.2) * 0.12;

        const fw = sstep(0.26, 0.72, nz);
        const bw = sstep(-0.14, -0.58, nz);
        const sw = Math.max(0, 1 - fw - bw);
        const hairline = frontLine * fw + sideLine * sw + backLine * bw;
        const dist = ny - hairline;

        // Soft barber skin-fade width (slightly softer at nape & sideburns)
        const fadeWidth = 0.035 + (bw + sw) * 0.04;
        const hairAlpha = sstep(0, fadeWidth, dist);

        // Subtle warm healthy blush across upper cheeks (+Z front)
        const cheek =
          sstep(0.42, 0.86, nz) *
          Math.exp(-Math.pow((ny + 0.1) / 0.16, 2)) *
          Math.exp(-Math.pow((ax - 0.42) / 0.22, 2)) *
          0.18;

        // Subtle natural shading under the jaw/chin for clay depth
        const jawShade = sstep(-0.52, -0.95, ny) * 0.09;

        const baseR = (skinR + (214 - skinR) * cheek) * (1 - jawShade);
        const baseG = (skinG + (136 - skinG) * cheek) * (1 - jawShade);
        const baseB = (skinB + (112 - skinB) * cheek) * (1 - jawShade);

        const idx = (py * w + px) * 4;
        img.data[idx] = Math.round(baseR + (hairR - baseR) * hairAlpha);
        img.data[idx + 1] = Math.round(baseG + (hairG - baseG) * hairAlpha);
        img.data[idx + 2] = Math.round(baseB + (hairB - baseB) * hairAlpha);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp warm-paper desk notepad sheet titled "REVIEW" with a subtle pen icon and ruled lines. */
export function createNotepadPageTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const w = 512;
  const h = 680;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Warm matte paper sheet
    ctx.fillStyle = '#faf9f5';
    ctx.fillRect(0, 0, w, h);

    // Soft hairline shadow just below the dark linen top binding (covers y = 0..56)
    ctx.fillStyle = 'rgba(29, 31, 36, 0.07)';
    ctx.fillRect(0, 56, w, 6);

    // Bold capital heading "REVIEW"
    ctx.fillStyle = '#16181d';
    ctx.font = '800 58px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('REVIEW', 44, 146);

    // Crisp miniature dark-ink pen badge on the top right
    const bx = w - 92;
    const by = 102;
    const bs = 46;
    const br = 10;
    ctx.fillStyle = '#1d1f24';
    ctx.beginPath();
    ctx.moveTo(bx + br, by);
    ctx.lineTo(bx + bs - br, by);
    ctx.quadraticCurveTo(bx + bs, by, bx + bs, by + br);
    ctx.lineTo(bx + bs, by + bs - br);
    ctx.quadraticCurveTo(bx + bs, by + bs, bx + bs - br, by + bs);
    ctx.lineTo(bx + br, by + bs);
    ctx.quadraticCurveTo(bx, by + bs, bx, by + bs - br);
    ctx.lineTo(bx, by + br);
    ctx.quadraticCurveTo(bx, by, bx + br, by);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#faf9f5';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(bx + 13, by + 33);
    ctx.lineTo(bx + 31, by + 15);
    ctx.lineTo(bx + 35, by + 19);
    ctx.lineTo(bx + 17, by + 37);
    ctx.lineTo(bx + 11, by + 38);
    ctx.closePath();
    ctx.stroke();

    // Subtitle under heading
    ctx.fillStyle = '#5c5952';
    ctx.font = '600 20px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('LEAVE A NOTE', 46, 184);

    // Crisp masthead divider rule
    ctx.fillStyle = 'rgba(29, 31, 36, 0.28)';
    ctx.fillRect(44, 210, w - 88, 2.5);

    // Clean ruled paper lines
    ctx.strokeStyle = 'rgba(29, 31, 36, 0.11)';
    ctx.lineWidth = 1.5;
    for (let y = 264; y < h - 42; y += 38) {
      ctx.beginPath();
      ctx.moveTo(44, y + 0.5);
      ctx.lineTo(w - 44, y + 0.5);
      ctx.stroke();
    }

    // Subtle abstract ink strokes suggesting handwritten notes (no fake copy)
    const drawBar = (x: number, y: number, len: number, thick: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, len, thick, thick / 2);
      ctx.fill();
    };
    const drawDots = (x: number, y: number) => {
      ctx.fillStyle = '#b7832f';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + i * 16, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // Entry 1 sketch
    drawBar(48, 245, 168, 7, 'rgba(29, 31, 36, 0.52)');
    drawDots(390, 249);
    drawBar(48, 285, 384, 5.5, 'rgba(29, 31, 36, 0.26)');
    drawBar(48, 323, 336, 5.5, 'rgba(29, 31, 36, 0.24)');
    drawBar(48, 361, 214, 5.5, 'rgba(29, 31, 36, 0.2)');

    // Entry 2 sketch
    drawBar(48, 435, 146, 7, 'rgba(29, 31, 36, 0.48)');
    drawDots(390, 439);
    drawBar(48, 475, 366, 5.5, 'rgba(29, 31, 36, 0.24)');
    drawBar(48, 513, 310, 5.5, 'rgba(29, 31, 36, 0.22)');
    drawBar(48, 551, 180, 5.5, 'rgba(29, 31, 36, 0.18)');
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp 2D canvas preview of the portfolio UI displayed on the 3D MacBook Pro
 * screen so zooming in transitions seamlessly into the interactive HTML overlay.
 */
export function createMacBookScreenTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Crisp off-white main canvas (keeps text razor-sharp under emissive output)
    ctx.fillStyle = '#fbfbfc';
    ctx.fillRect(0, 0, w, h);

    // Subtle Apple light-grey sidebar with clear tonal contrast at room distance
    const sidebarW = 264;
    ctx.fillStyle = '#e8eaee';
    ctx.fillRect(0, 0, sidebarW, h);

    // Sidebar hairline divider
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(sidebarW, 0, 2, h);

    // Sidebar identity
    ctx.fillStyle = '#111113';
    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText(PORTFOLIO_CONFIG.profile.name, 26, 60);

    ctx.fillStyle = '#525257';
    ctx.font = '500 14px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText(PORTFOLIO_CONFIG.profile.location, 26, 84);

    // Sidebar nav items
    PORTFOLIO_CONFIG.navigation.forEach((item, idx) => {
      const y = 142 + idx * 48;
      if (idx === 0) {
        ctx.fillStyle = 'rgba(17, 17, 19, 0.11)';
        drawRoundedRect(ctx, 16, y - 27, sidebarW - 32, 40, 8);
        ctx.fill();
        ctx.fillStyle = '#111113';
        ctx.font = '700 16px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      } else {
        ctx.fillStyle = '#48484c';
        ctx.font = '500 16px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      }
      ctx.fillText(item.label, 32, y);
    });

    // Main content column (matches About view cleanly)
    const cx = sidebarW + 58;
    ctx.fillStyle = '#525257';
    ctx.font = '600 15px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('About', cx, 68);

    ctx.fillStyle = '#111113';
    ctx.font = '700 42px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('Building useful AI products', cx, 132);
    ctx.fillText('and clear stories around them.', cx, 184);

    ctx.fillStyle = '#2c2c2e';
    ctx.font = '400 20px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText(
      'Student at BTU in Tbilisi, working at the intersection',
      cx,
      248,
    );
    ctx.fillText(
      'of marketing and AI product building.',
      cx,
      278,
    );

    ctx.fillStyle = '#48484c';
    ctx.font = '400 17px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText(
      'Shipping AI tools & web apps — and growing blueberries',
      cx,
      330,
    );
    ctx.fillText(
      'on my family farm in Samtredia.',
      cx,
      356,
    );

    // Hairline rule
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(cx, 398, 636, 2);

    // Three clean unboxed facts
    PORTFOLIO_CONFIG.about.facts.forEach((fact, idx) => {
      const fx = cx + idx * 214;
      ctx.fillStyle = '#525257';
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      ctx.fillText(fact.label, fx, 438);
      ctx.fillStyle = '#111113';
      ctx.font = '700 17px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      ctx.fillText(fact.value, fx, 466);
    });

    // Primary button matching HTML CTA
    ctx.fillStyle = '#141416';
    drawRoundedRect(ctx, cx, 514, 188, 48, 9);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 16px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('Explore projects', cx + 30, 544);

    // Secondary subtle CTA
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, cx + 206, 514, 152, 48, 9);
    ctx.stroke();
    ctx.fillStyle = '#141416';
    ctx.fillText('Get in touch', cx + 234, 544);

    // Subtle sidebar bottom hint
    ctx.fillStyle = '#525257';
    ctx.font = '500 14px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
    ctx.fillText('Click to explore', 26, h - 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
