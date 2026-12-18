/**
 * Tailored parametric clothing & limb geometry builders for ProceduralAvatar:
 *   - Skinned 3-bone Stone Island SS26 relaxed-fit crewneck t-shirt torso with
 *     smooth sloping shoulders, subtle organic cloth folds, and level hem
 *   - Snug 360° 1×1 ribbed-knit crewneck collar band with gentle front scoop
 *   - Relaxed short tee sleeve with smooth rolled inward cuff hem & curved
 *     3D arched Stone Island wool-felt arm badge with twin button mounts
 *   - Anatomically tapered bare forearm seamlessly meeting the elbow sphere
 *   - Sleek seated jeans pelvis saddle & single continuous lofted bent jeans leg
 *     resting flush on the woven rattan chair with a leveled ankle hem
 */

import * as THREE from 'three';
import { AVATAR, CHAIR } from './dimensions';
import type { Vec3Tuple } from './cameraMath';

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the exact approximate woven-rattan chair seat top Y in world space
 * for a given world Z (derived directly from DesignerChair's spineCurve) so the
 * seated pelvis & thigh undersides rest flush with zero poke-through.
 */
function chairSeatWorldY(worldZ: number): number {
  const lz = worldZ - CHAIR.centerZ;
  const sy = CHAIR.seatTopY;
  // Center dip at lz = -0.015 (sy - 0.014), rising gently to front lip (-0.155) & rear (0.135)
  const frontRise = smoothstep(-0.02, -0.155, lz) * 0.012;
  const rearRise = smoothstep(-0.02, 0.135, lz) * 0.006;
  return sy - 0.012 + frontRise + rearRise;
}

export const TEE_SLEEVE_END_T = 0.59;
export const TEE_BADGE_ARM_T = 0.33;

export interface SkinnedTeeTorso {
  mesh: THREE.SkinnedMesh;
  pelvisBone: THREE.Bone;
  spineBone: THREE.Bone;
  chestBone: THREE.Bone;
  leftShoulderAnchor: THREE.Object3D;
  rightShoulderAnchor: THREE.Object3D;
}

const TEE_HEIGHT = 0.502;

/**
 * Evaluates a point on the relaxed-fit Stone Island SS26 short-sleeve crewneck
 * cotton jersey t-shirt torso (`-Z` = front, `+Z` = back, `+X` = avatar's right).
 */
function evalTeeTorsoSurface(t: number, nx: number, nz: number): [number, number, number] {
  const ct = Math.max(0, Math.min(1, t));
  let rx: number;
  let rz: number;
  if (ct < 0.32) {
    const k = ct / 0.32;
    // Relaxed clean straight streetwear drape over the jeans waistband
    rx = 0.158 - Math.sin(k * Math.PI * 0.7) * 0.002 + (1 - k) * 0.005;
    rz = 0.114 - Math.sin(k * Math.PI * 0.7) * 0.002 + (1 - k) * 0.004;
  } else if (ct < 0.79) {
    const k = (ct - 0.32) / 0.47;
    rx = 0.156 + smoothstep(0, 1, k) * 0.032;
    rz = 0.112 + Math.sin(Math.pow(k, 0.85) * Math.PI * 0.82) * 0.015;
  } else {
    const k = (ct - 0.79) / 0.21;
    // Clean softly sloped relaxed drop-shoulder line into the ribbed crewneck
    const drop = Math.pow(smoothstep(0, 1, k), 1.02);
    rx = 0.188 - drop * 0.130;
    rz = 0.120 - drop * 0.060;
  }

  // Subtle natural boxy shoulder/ribcage fullness (authentic heavyweight tee drape)
  const boxness = Math.pow(Math.abs(nx * nz) * 2, 1.2) * 0.011 * smoothstep(0.95, 0.28, ct);
  rx += boxness;
  rz += boxness * 0.58;

  // Soft natural seated-posture cloth drape ripples around lower waist
  const angle = Math.atan2(nx, nz);
  const waistEnv = Math.exp(-Math.pow((ct - 0.20) / 0.13, 2));
  const drape = Math.sin(ct * Math.PI * 15 + Math.cos(angle * 2) * 1.1) * waistEnv * 0.0022;

  const x = nx * (rx + drape);
  let z = nz * (rz + drape * 0.85);

  if (nz < -0.1 && ct > 0.44 && ct < 0.82) {
    z -= smoothstep(0.44, 0.68, ct) * smoothstep(0.84, 0.72, ct) * Math.abs(nz) * 0.008;
  }
  if (nz > 0.2 && ct > 0.14 && ct < 0.84) {
    // Smooth clean upper-back canvas for the SS26 compass graphic + gentle lumbar clearance
    const lumbar = Math.exp(-Math.pow((ct - 0.27) / 0.17, 2)) * 0.008;
    z -= (nz - 0.2) * lumbar;
    const blade =
      Math.exp(-Math.pow((ct - 0.68) / 0.15, 2)) *
      Math.exp(-Math.pow((Math.abs(nx) - 0.46) / 0.28, 2)) *
      0.0035;
    z += blade;
  }

  let y = ct * TEE_HEIGHT;
  // Clean straight level t-shirt hem (tiny front ease when seated so it doesn't poke into thighs)
  if (ct < 0.20) {
    const fadeUp = 1 - smoothstep(0.0, 0.20, ct);
    const frontLift = smoothstep(0.1, -0.85, nz) * 0.009 * fadeUp;
    y += frontLift - 0.006 * fadeUp;
  }

  if (ct > 0.82) {
    const k = (ct - 0.82) / 0.18;
    y += (1 - k) * Math.abs(nx) * 0.006;
  }

  // Classic gentle round crewneck neckline scoop (shallower & rounder than a polo V-neck)
  if (ct > 0.80) {
    const frontMask = Math.pow(smoothstep(0.15, -1.0, nz), 1.35);
    const topMask = Math.pow(smoothstep(0.80, 1.0, ct), 1.25);
    y -= frontMask * topMask * 0.024;
  }

  return [x, y, z];
}

/** Builds a sleek 3-bone SkinnedMesh torso for the relaxed Stone Island SS26 crewneck tee. */
export function createSkinnedTeeTorso(teeTorsoMat: THREE.Material): SkinnedTeeTorso {
  const height = TEE_HEIGHT;
  const radialSegs = 60;
  const heightSegs = 40;
  const geo = new THREE.CylinderGeometry(1, 1, height, radialSegs, heightSegs, true);
  geo.translate(0, height / 2, 0);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const yRaw = pos.getY(i);
    const uz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, yRaw / height));
    const rLen = Math.hypot(ux, uz) || 1;
    const nx = ux / rLen;
    const nz = uz / rLen;

    const [x, y, z] = evalTeeTorsoSurface(t, nx, nz);
    pos.setXYZ(i, x, y, z);
    uv.setY(i, t);

    let w0 = 0;
    let w1 = 0;
    let w2 = 0;
    if (t < 0.44) {
      w1 = smoothstep(0.05, 0.44, t);
      w0 = 1 - w1;
    } else {
      w2 = smoothstep(0.44, 0.86, t);
      w1 = 1 - w2;
    }
    skinIndices.push(0, 1, 2, 0);
    skinWeights.push(w0, w1, w2, 0);
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.computeVertexNormals();

  const pelvisBone = new THREE.Bone();
  pelvisBone.name = 'pelvis';
  pelvisBone.position.set(0, 0, 0);

  const spineBone = new THREE.Bone();
  spineBone.name = 'spine';
  spineBone.position.set(0, 0.215, 0);
  pelvisBone.add(spineBone);

  const chestBone = new THREE.Bone();
  chestBone.name = 'chest';
  chestBone.position.set(0, 0.205, 0);
  spineBone.add(chestBone);

  const leftShoulderAnchor = new THREE.Object3D();
  leftShoulderAnchor.position.set(-(AVATAR.shoulderHalfWidth - 0.011), -0.012, 0.002);
  chestBone.add(leftShoulderAnchor);

  const rightShoulderAnchor = new THREE.Object3D();
  rightShoulderAnchor.position.set(AVATAR.shoulderHalfWidth - 0.011, -0.012, 0.002);
  chestBone.add(rightShoulderAnchor);

  const mesh = new THREE.SkinnedMesh(geo, teeTorsoMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.add(pelvisBone);
  pelvisBone.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([pelvisBone, spineBone, chestBone]));

  return {
    mesh,
    pelvisBone,
    spineBone,
    chestBone,
    leftShoulderAnchor,
    rightShoulderAnchor,
  };
}

/**
 * Snug, clean ~1.9cm ribbed-knit crewneck collar band wrapping continuously 360°
 * around the neck in `collarRigRef` (`chestBone` origin; local -Z is front).
 * Matches the classic heavyweight Stone Island crewneck rib binding from the photo.
 */
export function createCrewneckCollarGeometry(): THREE.BufferGeometry {
  const segU = 48;
  const segV = 12;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = tucked inside neck rim -> 0.35 top rounded lip -> 1.0 outer stitch onto tee
    let baseR: number;
    let baseY: number;
    if (v <= 0.35) {
      const k = v / 0.35;
      baseR = 0.049 + Math.sin(k * Math.PI * 0.5) * 0.0085;
      baseY = 0.068 + k * 0.019;
    } else {
      const k = (v - 0.35) / 0.65;
      const roll = Math.sin(k * Math.PI * 0.5);
      baseR = 0.0575 + roll * 0.0175;
      baseY = 0.087 + Math.sin(k * Math.PI) * 0.0028 - Math.pow(k, 1.15) * 0.0185;
    }

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = u * Math.PI * 2; // 0 = rear (+Z), PI = front (-Z)
      const cs = Math.cos(theta);
      const sn = Math.sin(theta);
      // Gentle natural front crewneck scoop following the upper sternum/collarbone
      const frontMask = Math.pow(smoothstep(0.15, -1.0, cs), 1.35);
      const frontDip = frontMask * 0.022;
      const frontEaseR = frontMask * 0.004;
      const r = baseR + frontEaseR;
      const x = sn * r * 1.04;
      const z = cs * r * 1.02;
      const y = baseY - frontDip;

      pos.push(x, y, z);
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

/** Evaluates exact outer radius of the relaxed tee short sleeve for `s` in [0 = shoulder, 1 = cuff]. */
export function sampleTeeSleeveRadius(s: number): number {
  const cs = Math.max(0, Math.min(1, s));
  const base = 0.0585 * (1 - cs) + 0.0538 * cs;
  const ease = 1 + Math.sin(cs * Math.PI) * 0.018;
  const hemLip = smoothstep(0.92, 0.99, cs) * 0.0012;
  return base * ease + hemLip;
}

/**
 * Relaxed-fit Stone Island short tee sleeve (`y = -0.5` shoulder -> `y = +0.5` cuff).
 * Open-ended at the shoulder (zero hard flat cap crease) with a crisp turned-inward
 * sleeve hem return ring at the cuff so the relaxed opening has realistic fabric depth.
 */
export function createTeeSleeveGeometry(): THREE.BufferGeometry {
  const segU = 32;
  const segV = 12;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const s = iv / segV;
    const y = s - 0.5;
    const r = sampleTeeSleeveRadius(s);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const th = u * Math.PI * 2;
      pos.push(Math.sin(th) * r, y, Math.cos(th) * r);
      uv.push(u, s);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  // Separate turned-inward hem return rings (unshared vertices at the cuff edge keep
  // the outer sleeve normals crisp and smooth with zero dark 180° normal-averaging band!)
  const rCuff = sampleTeeSleeveRadius(1);
  const rInner = rCuff - 0.015;
  const lipStart = pos.length / 3;
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const th = u * Math.PI * 2;
    pos.push(Math.sin(th) * rCuff, 0.5, Math.cos(th) * rCuff);
    uv.push(u, 0.99);
  }
  const innerRimStart = pos.length / 3;
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const th = u * Math.PI * 2;
    pos.push(Math.sin(th) * (rCuff - 0.0028), 0.496, Math.cos(th) * (rCuff - 0.0028));
    uv.push(u, 0.995);
  }
  const innerStart = pos.length / 3;
  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const th = u * Math.PI * 2;
    pos.push(Math.sin(th) * rInner, 0.42, Math.cos(th) * rInner);
    uv.push(u, 0.995);
  }
  for (let iu = 0; iu < segU; iu++) {
    idx.push(lipStart + iu, lipStart + iu + 1, innerRimStart + iu);
    idx.push(lipStart + iu + 1, innerRimStart + iu + 1, innerRimStart + iu);
    idx.push(innerRimStart + iu, innerRimStart + iu + 1, innerStart + iu);
    idx.push(innerRimStart + iu + 1, innerStart + iu + 1, innerStart + iu);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export interface StoneIslandBadgeAssetGeo {
  frontGeo: THREE.BufferGeometry;
  edgeGeo: THREE.BufferGeometry;
  buttons: Array<{ pos: Vec3Tuple; quat: THREE.Quaternion }>;
  dispose: () => void;
}

/**
 * Builds the curved, slightly arched, beveled 3D Stone Island black wool-felt
 * arm badge (centered on the sleeve axis in local space: `+Y` = up toward shoulder,
 * `+Z` = outward lateral right face, `+X` = forward around sleeve circumference).
 */
export function createStoneIslandBadgeGeometry(): StoneIslandBadgeAssetGeo {
  const sBadge = TEE_BADGE_ARM_T / TEE_SLEEVE_END_T;
  const rBase = sampleTeeSleeveRadius(sBadge) + 0.0009;
  const thick = 0.0025;
  const widthArc = 0.080; // ~8.0cm wide wrapping cleanly across outer right sleeve
  const height = 0.041;   // classic ~2:1 Stone Island badge aspect ratio
  const arcSpan = widthArc / rBase;
  const segU = 18;
  const segV = 8;

  const evalBadgePt = (u: number, v: number, rOffset: number): [number, number, number] => {
    const ang = (u - 0.5) * arcSpan;
    // Slight authentic upward center arch matching the attached Stone Island badge photo
    const archY = Math.cos((u - 0.5) * Math.PI) * 0.0018;
    const y = (v - 0.5) * height + archY;
    // Softly bevel the very outer felt rim so the merrowed border catches crisp light
    const edgeDist = Math.min(u, 1 - u, v * 0.55, (1 - v) * 0.55);
    const bevel = smoothstep(0.0, 0.06, edgeDist);
    const r = rBase + rOffset * (0.45 + bevel * 0.55);
    return [Math.sin(ang) * r, y, Math.cos(ang) * r];
  };

  // Textured embroidered front face
  const fPos: number[] = [];
  const fUv: number[] = [];
  const fIdx: number[] = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      fPos.push(...evalBadgePt(u, v, thick));
      fUv.push(u, v);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      fIdx.push(a, b, c, b, d, c);
    }
  }
  const frontGeo = new THREE.BufferGeometry();
  frontGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  frontGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  frontGeo.setIndex(fIdx);
  frontGeo.computeVertexNormals();

  // Solid black felt perimeter side walls (gives genuine crisp 2.4mm embroidered patch thickness!)
  const ePos: number[] = [];
  const eIdx: number[] = [];
  const addEdgeRing = (pts: Array<[number, number]>, flip: boolean) => {
    const start = ePos.length / 3;
    for (const [u, v] of pts) {
      ePos.push(...evalBadgePt(u, v, -0.0012));
      ePos.push(...evalBadgePt(u, v, thick));
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = start + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (flip) eIdx.push(a, c, b, b, c, d);
      else eIdx.push(a, b, c, b, d, c);
    }
  };
  const topPts: Array<[number, number]> = [];
  const botPts: Array<[number, number]> = [];
  for (let iu = 0; iu <= segU; iu++) {
    topPts.push([iu / segU, 1]);
    botPts.push([iu / segU, 0]);
  }
  const leftPts: Array<[number, number]> = [];
  const rightPts: Array<[number, number]> = [];
  for (let iv = 0; iv <= segV; iv++) {
    leftPts.push([0, iv / segV]);
    rightPts.push([1, iv / segV]);
  }
  addEdgeRing(topPts, false);
  addEdgeRing(botPts, true);
  addEdgeRing(leftPts, false);
  addEdgeRing(rightPts, true);

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ePos, 3));
  edgeGeo.setIndex(eIdx);
  edgeGeo.computeVertexNormals();

  // Two small authentic matte-black Stone Island shank buttons centered on the yellow buttonholes
  const up = new THREE.Vector3(0, 1, 0);
  const buttons = [82 / 512, (512 - 82) / 512].map((ub) => {
    const ang = (ub - 0.5) * arcSpan;
    const [bx, by, bz] = evalBadgePt(ub, 0.5, thick + 0.0011);
    const nOut = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)).normalize();
    return {
      pos: [bx, by, bz] as Vec3Tuple,
      quat: new THREE.Quaternion().setFromUnitVectors(up, nOut),
    };
  });

  return {
    frontGeo,
    edgeGeo,
    buttons,
    dispose: () => {
      frontGeo.dispose();
      edgeGeo.dispose();
    },
  };
}

/**
 * Anatomically tapered bare forearm (`t = 0` at -Y = elbow, `t = 1` at +Y = wrist):
 * starts strictly circular at the elbow sphere (`r = 0.0358`) and open-ended so
 * the elbow bends seamlessly with zero harsh cap crease.
 */
export function createForearmSkinGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 22, 12, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const y = pos.getY(i);
    const uz = pos.getZ(i);
    const t = Math.max(0, Math.min(1, y + 0.5));
    const r =
      0.0358 * (1 - smoothstep(0.08, 1.0, t)) +
      0.0240 * smoothstep(0.08, 1.0, t) +
      Math.exp(-Math.pow((t - 0.28) / 0.20, 2)) * 0.0034 * smoothstep(0.0, 0.14, t);
    const ovalZ = 1 - smoothstep(0.08, 0.35, t) * 0.04;
    pos.setXYZ(i, ux * r, y, uz * r * ovalZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sleek, properly contoured seated jeans pelvis/hip saddle sculpted directly in
 * world space around `AVATAR.pelvis`.
 *   - Underside flattens cleanly onto `chairSeatWorldY(z)` (ZERO poke-through below seat!)
 *   - Rear curve stays cleanly forward of the woven chair backrest (`z <= 0.648`)
 *   - Waistband tucks neatly right inside the Polo Ralph Lauren shirt's tennis-tail hem
 *     (ZERO protruding blue bubble butt!)
 */
export function createSeatedJeanPelvisGeometry(): THREE.BufferGeometry {
  const [px, , pz] = AVATAR.pelvis;
  const segU = 36;
  const segV = 16;
  const yTop = 0.524;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = seated underside -> 1 = waistband top
    const arch = Math.sin(Math.pow(v, 0.72) * Math.PI * 0.5);
    // Slightly fuller through seated hips (v ~ 0.35), sleek slim-straight tuck at waist (v = 1)
    const hipCurve = Math.sin(Math.pow(v, 0.65) * Math.PI);
    const rx = (0.140 + hipCurve * 0.024) * (0.62 + arch * 0.38);
    const rzFront = (0.098 + hipCurve * 0.018) * (0.62 + arch * 0.38);
    const rzBack = (0.100 + hipCurve * 0.018) * (0.62 + arch * 0.38);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      // u = 0 / 1 at rear center (+Z), u = 0.25 at right (+X), u = 0.5 at front (-Z)
      const th = u * Math.PI * 2;
      const sn = Math.sin(th);
      const cs = Math.cos(th);
      const x = px + sn * rx;
      const z = pz + (cs >= 0 ? cs * rzBack : cs * rzFront);
      const seatFloor = chairSeatWorldY(z) + 0.004;
      const rawY = seatFloor + (yTop - seatFloor) * Math.pow(v, 0.88);
      // Slight gentle outward-side flattening where thighs sit on chair
      const y = Math.max(seatFloor, rawY);

      pos.push(x, y, z);
      uv.push(u, v);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const botCenterIdx = pos.length / 3;
  pos.push(px, chairSeatWorldY(pz) + 0.005, pz);
  uv.push(0.5, 0);
  for (let iu = 0; iu < segU; iu++) {
    idx.push(botCenterIdx, iu + 1, iu);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds ONE continuous, organic sculpted seated slim-straight Levi's 511 jeans leg
 * in world space (from hip -> gently seat-flattened thigh -> smoothly bent rounded
 * knee with subtle soft rear popliteal folds -> tapered calf -> slim-straight ankle
 * with tiny natural stacking & crisp turned-under hem at `y = 0.094`).
 * Eliminates the harsh cylinder + ball-knee + thick orange ankle band look completely!
 */
export function createSeatedJeanLegGeometry(
  side: 'left' | 'right',
  hip: Vec3Tuple,
  knee: Vec3Tuple,
  ankle: Vec3Tuple,
): THREE.BufferGeometry {
  const s = side === 'right' ? 1 : -1;
  // Slightly lift hip center so upper thigh clears chair cushion naturally
  const pHip = new THREE.Vector3(hip[0], 0.494, hip[2] + 0.012);
  const pMidThigh = new THREE.Vector3(
    (hip[0] + knee[0]) * 0.5,
    0.498,
    (hip[2] + knee[2]) * 0.5 + 0.02,
  );
  const pPreKnee = new THREE.Vector3(
    knee[0] - s * 0.002,
    knee[1] + 0.018,
    knee[2] + 0.068,
  );
  const pKnee = new THREE.Vector3(knee[0], knee[1] - 0.004, knee[2] - 0.008);
  const pPostKnee = new THREE.Vector3(
    knee[0],
    knee[1] - 0.072,
    knee[2] - 0.012,
  );
  const pMidShin = new THREE.Vector3(
    (knee[0] + ankle[0]) * 0.5,
    (knee[1] + ankle[1]) * 0.5 - 0.01,
    (knee[2] + ankle[2]) * 0.5 + 0.004,
  );
  // Stop hem cleanly right above the Rockrunner sneaker collar & labeled tongue (~0.108m)
  const pAnkle = new THREE.Vector3(ankle[0], 0.108, ankle[2] + 0.008);

  const spine = new THREE.CatmullRomCurve3(
    [pHip, pMidThigh, pPreKnee, pKnee, pPostKnee, pMidShin, pAnkle],
    false,
    'centripetal',
    0.5,
  );

  const segV = 44; // 0 = hip, segV = ankle hem (UV v = 1 at hip -> 0 at hem)
  const segU = 26;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  // Pre-compute twist-free reference frame using world outer lateral axis (+X for right, -X for left)
  const outerHint = new THREE.Vector3(s, 0, 0);

  for (let iv = 0; iv <= segV; iv++) {
    const t = iv / segV; // 0 = hip -> 1 = ankle
    const vUv = 1 - t; // 1 = hip -> 0 = ankle hem (matches createJeanLegTextures)
    const center = spine.getPointAt(t);
    const tan = spine.getTangentAt(t).normalize();

    // Forward/top normal lies perpendicular to tangent in the leg-bend plane:
    //   On thigh (tan ≈ -Z): cross(-Z, +X) = -Y -> negate to get +Y (top of thigh = front of leg!)
    //   On shin  (tan ≈ -Y): cross(-Y, +X) = +Z -> negate to get -Z (front of shin!)
    const frontDir = new THREE.Vector3().crossVectors(outerHint, tan).normalize();
    if (s === -1) frontDir.negate(); // ensure frontDir points +Y on thigh & -Z on shin for left leg too
    const outerDir = new THREE.Vector3().crossVectors(tan, frontDir).normalize();
    if (outerDir.x * s < 0) outerDir.negate();

    // Tailored slim-straight 511 radius profile (lateral `rOut`, front-back `rFront`)
    const thighToAnkle = smoothstep(0.0, 0.96, t);
    let rOut = 0.077 * (1 - thighToAnkle) + 0.0445 * thighToAnkle;
    let rFront = 0.068 * (1 - thighToAnkle) + 0.0485 * thighToAnkle;

    // Slight natural fuller calf drape on upper-mid shin
    const calf = Math.exp(-Math.pow((t - 0.68) / 0.12, 2));
    rOut += calf * 0.0055;
    rFront += calf * 0.005;

    // Smooth rounded knee fullness (no pinched elbow bend!)
    const kneeMask = Math.exp(-Math.pow((t - 0.49) / 0.085, 2));
    rOut += kneeMask * 0.003;
    rFront += kneeMask * 0.0055;

    // Subtle tiny turned-under cuffed hem lip thickness at very bottom (t = 0.96..1.0)
    const hemLip = smoothstep(0.955, 0.985, t) * 0.0022;
    rOut += hemLip;
    rFront += hemLip;

    // Subtle realistic soft stacking ripple right above the ankle hem
    const stackEnv = smoothstep(0.82, 0.96, t) * smoothstep(1.0, 0.975, t);
    const stack = Math.sin(t * Math.PI * 52) * stackEnv * 0.0024;
    rOut += stack;
    rFront += stack;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0 = outer seam, 0.25 = front, 0.5 = inseam, 0.75 = rear
      const th = u * Math.PI * 2;
      const co = Math.cos(th); // +1 outer, -1 inner
      const cf = Math.sin(th); // +1 front, -1 rear

      // Subtle soft popliteal crease pinch behind bent knee (cf < 0)
      const backCrease =
        cf < -0.15
          ? kneeMask * Math.abs(cf) * (-0.0065 + Math.sin(t * Math.PI * 64) * 0.0022)
          : 0;
      // Slight gentle forward knee pull & rear ankle drape
      const localROut = rOut;
      const localRFront = rFront + backCrease;

      const px = center.x + outerDir.x * co * localROut + frontDir.x * cf * localRFront;
      let py = center.y + outerDir.y * co * localROut + frontDir.y * cf * localRFront;
      const pz = center.z + outerDir.z * co * localROut + frontDir.z * cf * localRFront;

      // Softly flatten underside of seated thigh flush onto the woven rattan chair seat!
      const overSeat = smoothstep(0.32, 0.41, pz) * smoothstep(0.68, 0.54, pz) * smoothstep(0.46, 0.22, t);
      if (overSeat > 0.001) {
        const seatFloor = chairSeatWorldY(pz) + 0.004;
        if (py < seatFloor + 0.012) {
          const clamped = seatFloor + Math.max(0, (py - seatFloor) * 0.35);
          py = py * (1 - overSeat) + clamped * overSeat;
        }
      }

      // Gently level the very bottom cuff horizontally so it clears the sneaker collar evenly
      const hemLevel = smoothstep(0.88, 1.0, t);
      if (hemLevel > 0.001) {
        py = py * (1 - hemLevel) + center.y * hemLevel;
      }

      pos.push(px, py, pz);
      uv.push(u, vUv);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      // Check handedness: for right leg (s=+1), cross(dU=+Y, dV=-Z) = -X (inward), so use (a, c, b).
      // For left leg (s=-1), -X is outward, so use (a, b, c).
      if (s === 1) {
        idx.push(a, c, b, b, c, d);
      } else {
        idx.push(a, b, c, b, d, c);
      }
    }
  }

  // Tuck a clean tiny dark turned-inward hem return ring so bottom never reads paper-thin
  const hemRingStart = segV * (segU + 1);
  const innerStart = pos.length / 3;
  for (let iu = 0; iu <= segU; iu++) {
    const i = hemRingStart + iu;
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    pos.push(
      pAnkle.x + (x - pAnkle.x) * 0.82,
      y + 0.014,
      pAnkle.z + (z - pAnkle.z) * 0.82,
    );
    uv.push(iu / segU, 0.01);
  }
  for (let iu = 0; iu < segU; iu++) {
    const a = hemRingStart + iu;
    const b = a + 1;
    const c = innerStart + iu;
    const d = c + 1;
    if (s === 1) idx.push(a, b, c, b, d, c);
    else idx.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
