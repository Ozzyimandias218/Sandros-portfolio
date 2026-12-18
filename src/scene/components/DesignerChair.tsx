import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CHAIR, FLOOR_Y } from '../dimensions';
import { createRattanShadowTexture, createRattanWeaveTextures } from '../cafeTextures';
import { createContactShadowTexture } from '../proceduralTextures';

export interface DesignerChairProps {
  /** World-space bottom-center pivot (defaults to the hero desk chair). */
  position?: [number, number, number];
  /** Rotation around Y in radians (0 = open front faces -Z, backrest at +Z). */
  rotationY?: number;
}

/**
 * Evaluates a point on the continuous sculpted scoop shell of the café's
 * armless black woven-rattan dining chair.
 *   u in [-1, 1]: left (-X) to right (+X)
 *   t in [0, 1]:  front waterfall lip (0) -> seat -> smooth lumbar curve -> backrest top (1)
 */
function sampleScoopShell(
  u: number,
  t: number,
  spineCurve: THREE.CatmullRomCurve3,
): THREE.Vector3 {
  const c = spineCurve.getPointAt(t);
  const tan = spineCurve.getTangentAt(t);

  // Subtle inward-upward normal perpendicular to the spine in the YZ plane
  const ny = tan.z;
  const nz = -tan.y;
  const nLen = Math.hypot(ny, nz) || 1;
  const inY = ny / nLen;
  const inZ = nz / nLen;

  // Width profile: wider comfortable seat, gentle ergonomic waist at the bend, softly flared back
  const seatWidth = 0.228;
  const waistPinch = Math.exp(-Math.pow((t - 0.5) / 0.16, 2)) * 0.028;
  const backTaper = t > 0.5 ? (t - 0.5) * 0.018 : 0;
  const frontTaper = t < 0.08 ? (1 - t / 0.08) * 0.014 : 0;
  let halfW = seatWidth - waistPinch - backTaper - frontTaper;

  // Softly rounded front and top-backrest corners matching the café chair silhouette
  if (t < 0.1) {
    const lt = 1 - t / 0.1;
    halfW *= Math.sqrt(Math.max(0.28, 1 - lt * lt * 0.5));
  } else if (t > 0.88) {
    const lt = (t - 0.88) / 0.12;
    halfW *= Math.sqrt(Math.max(0.28, 1 - lt * lt * 0.48));
  }

  // Gentle ergonomic side cupping (stronger across the lumbar & upper backrest)
  const cupStrength = 0.016 + smoothstep(0.32, 0.72, t) * 0.036;
  const cup = u * u * cupStrength;

  // Very slight arched crown along the top edge of the backrest
  const topCrown = t > 0.85 ? (1 - u * u) * ((t - 0.85) / 0.15) * 0.008 : 0;

  return new THREE.Vector3(u * halfW, c.y + inY * cup + topCrown, c.z + inZ * cup);
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Creates a slim cylinder strut oriented precisely between points a and b. */
function buildStrutGeometry(a: THREE.Vector3, b: THREE.Vector3, radius: number, radialSegs = 8) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegs, 1);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize(),
  );
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  return geo;
}

/** Merges multiple indexed/non-indexed BufferGeometries into one draw call. */
function mergeSimpleGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    const norm = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices.push(g.index.getX(i) + vertexOffset);
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices.push(i + vertexOffset);
      }
    }
    vertexOffset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setIndex(indices);
  return merged;
}

interface SharedChairAssets {
  shellGeo: THREE.BufferGeometry;
  rimGeo: THREE.BufferGeometry;
  ribsGeo: THREE.BufferGeometry;
  wireBaseGeo: THREE.BufferGeometry;
  feetGeo: THREE.BufferGeometry;
  footCoords: [number, number][];
  rattanTex: ReturnType<typeof createRattanWeaveTextures>;
  rattanShadowTex: THREE.CanvasTexture;
  footShadowTex: THREE.CanvasTexture;
  refCount: number;
}

let cachedAssets: SharedChairAssets | null = null;

function acquireChairAssets(maxAnisotropy: number): SharedChairAssets {
  if (cachedAssets) {
    cachedAssets.refCount += 1;
    return cachedAssets;
  }

  // Spine profile from front waterfall lip (-Z) to reclined backrest top (+Z)
  // Seat surface rests at CHAIR.seatTopY (0.455m) and lumbar clears the seated avatar cleanly
  const sy = CHAIR.seatTopY;
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, sy - 0.022, -0.205), // Soft rolled front waterfall lip
    new THREE.Vector3(0, sy - 0.002, -0.155), // Front seat edge
    new THREE.Vector3(0, sy - 0.014, -0.015), // Gently dipped center seat
    new THREE.Vector3(0, sy - 0.008, 0.135), // Rear seat before lumbar bend
    new THREE.Vector3(0, sy + 0.055, 0.212), // Smooth rounded lumbar transition
    new THREE.Vector3(0, sy + 0.195, 0.252), // Mid reclined backrest
    new THREE.Vector3(0, CHAIR.backTopY, 0.288), // Top backrest rim
  ]);

  // 1. Sculpted parametric woven-rattan scoop shell
  const segU = 22;
  const segT = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let it = 0; it <= segT; it++) {
    const t = it / segT;
    for (let iu = 0; iu <= segU; iu++) {
      const u = (iu / segU) * 2 - 1;
      const p = sampleScoopShell(u, t, spineCurve);
      positions.push(p.x, p.y, p.z);
      uvs.push(iu / segU, t);
    }
  }
  for (let it = 0; it < segT; it++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = it * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shellGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  shellGeo.setIndex(indices);
  shellGeo.computeVertexNormals();

  // 2. Continuous wrapped tubular outer perimeter rim around the entire scoop shell
  const rimPts: THREE.Vector3[] = [];
  for (let i = 0; i < segU; i++) {
    rimPts.push(sampleScoopShell((i / segU) * 2 - 1, 0, spineCurve));
  }
  for (let i = 0; i < segT; i++) {
    rimPts.push(sampleScoopShell(1, i / segT, spineCurve));
  }
  for (let i = segU; i > 0; i--) {
    rimPts.push(sampleScoopShell((i / segU) * 2 - 1, 1, spineCurve));
  }
  for (let i = segT; i > 0; i--) {
    rimPts.push(sampleScoopShell(-1, i / segT, spineCurve));
  }
  const rimCurve = new THREE.CatmullRomCurve3(rimPts, true, 'centripetal', 0.35);
  const rimGeo = new THREE.TubeGeometry(rimCurve, 96, 0.0085, 8, true);

  // 3. Slim curved vertical structural support ribs running flush along the underside/back
  const ribGeos: THREE.BufferGeometry[] = [];
  const ribUs = [-0.72, -0.44, -0.15, 0.15, 0.44, 0.72];
  for (const ru of ribUs) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = 0.03 + (i / 14) * 0.94;
      const p = sampleScoopShell(ru, t, spineCurve);
      // Offset 2.5mm outward (down under seat, slightly back on backrest)
      const outY = t < 0.5 ? -0.0028 : -0.0008;
      const outZ = t > 0.4 ? 0.0028 : 0.0005;
      pts.push(new THREE.Vector3(p.x, p.y + outY, p.z + outZ));
    }
    ribGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0028, 5, false));
  }
  const ribsGeo = mergeSimpleGeometries(ribGeos);

  // 4. Airy matte-black Eiffel-style splayed thin-rod steel base (matches reference photo)
  const topY = sy - 0.022;
  const footH = 0.008;
  const topFL = new THREE.Vector3(-0.145, topY, -0.135);
  const topFR = new THREE.Vector3(0.145, topY, -0.135);
  const topRL = new THREE.Vector3(-0.138, topY, 0.135);
  const topRR = new THREE.Vector3(0.138, topY, 0.135);

  const botFL = new THREE.Vector3(-0.228, footH, -0.228);
  const botFR = new THREE.Vector3(0.228, footH, -0.228);
  const botRL = new THREE.Vector3(-0.232, footH, 0.258);
  const botRR = new THREE.Vector3(0.232, footH, 0.258);

  const braceT = 0.62; // ~y = 0.165m up from floor (matching the lower-third cross-weld in photo)
  const midFL = new THREE.Vector3().lerpVectors(topFL, botFL, braceT);
  const midFR = new THREE.Vector3().lerpVectors(topFR, botFR, braceT);
  const midRL = new THREE.Vector3().lerpVectors(topRL, botRL, braceT);
  const midRR = new THREE.Vector3().lerpVectors(topRR, botRR, braceT);

  const centerLow = new THREE.Vector3(0, midFL.y + 0.028, 0.01);
  const topMidF = new THREE.Vector3(0, topY, -0.115);
  const topMidB = new THREE.Vector3(0, topY, 0.115);
  const topMidL = new THREE.Vector3(-0.12, topY, 0);
  const topMidR = new THREE.Vector3(0.12, topY, 0);

  const legR = 0.0048;
  const frameR = 0.0046;
  const wireR = 0.0029;

  const baseParts: THREE.BufferGeometry[] = [
    // Four slender splayed outer steel legs
    buildStrutGeometry(topFL, botFL, legR, 8),
    buildStrutGeometry(topFR, botFR, legR, 8),
    buildStrutGeometry(topRL, botRL, legR, 8),
    buildStrutGeometry(topRR, botRR, legR, 8),
    // Under-seat rectangular wire mounting frame + central X-bars
    buildStrutGeometry(topFL, topFR, frameR, 6),
    buildStrutGeometry(topRL, topRR, frameR, 6),
    buildStrutGeometry(topFL, topRL, frameR, 6),
    buildStrutGeometry(topFR, topRR, frameR, 6),
    buildStrutGeometry(topMidF, topMidB, frameR * 0.9, 6),
    buildStrutGeometry(topMidL, topMidR, frameR * 0.9, 6),
    // Lower slightly-lifted X-cross connecting diagonally opposite legs
    buildStrutGeometry(midFL, centerLow, wireR, 6),
    buildStrutGeometry(midRR, centerLow, wireR, 6),
    buildStrutGeometry(midFR, centerLow, wireR, 6),
    buildStrutGeometry(midRL, centerLow, wireR, 6),
    // Delicate diagonal Eiffel V-struts rising from each leg weld to the under-seat frame
    buildStrutGeometry(midFL, topMidF, wireR, 6),
    buildStrutGeometry(midFR, topMidF, wireR, 6),
    buildStrutGeometry(midRL, topMidB, wireR, 6),
    buildStrutGeometry(midRR, topMidB, wireR, 6),
    buildStrutGeometry(midFL, topMidL, wireR, 6),
    buildStrutGeometry(midRL, topMidL, wireR, 6),
    buildStrutGeometry(midFR, topMidR, wireR, 6),
    buildStrutGeometry(midRR, topMidR, wireR, 6),
  ];
  const wireBaseGeo = mergeSimpleGeometries(baseParts);

  // 5. Four tiny matte-black protective floor glide caps resting flush at y = 0
  const feetPoints = [botFL, botFR, botRL, botRR];
  const footGeos = feetPoints.map((fp) => {
    const cap = new THREE.CylinderGeometry(0.0062, 0.0082, footH, 10);
    cap.translate(fp.x, footH * 0.5, fp.z);
    return cap;
  });
  const feetGeo = mergeSimpleGeometries(footGeos);

  cachedAssets = {
    shellGeo,
    rimGeo,
    ribsGeo,
    wireBaseGeo,
    feetGeo,
    footCoords: feetPoints.map((p) => [p.x, p.z]),
    rattanTex: createRattanWeaveTextures(2.3, 4.0, maxAnisotropy),
    rattanShadowTex: createRattanShadowTexture(),
    footShadowTex: createContactShadowTexture(),
    refCount: 1,
  };
  return cachedAssets;
}

function releaseChairAssets(): void {
  if (!cachedAssets) return;
  cachedAssets.refCount -= 1;
  if (cachedAssets.refCount <= 0) {
    cachedAssets.shellGeo.dispose();
    cachedAssets.rimGeo.dispose();
    cachedAssets.ribsGeo.dispose();
    cachedAssets.wireBaseGeo.dispose();
    cachedAssets.feetGeo.dispose();
    cachedAssets.rattanTex.dispose();
    cachedAssets.rattanShadowTex.dispose();
    cachedAssets.footShadowTex.dispose();
    cachedAssets = null;
  }
}

/**
 * Armless matte-black woven rattan scoop dining chair on an airy splayed
 * Eiffel-style steel wire base — copied directly from the café reference photo.
 * Shares GPU geometries and procedural weave maps across hero & flanking chairs.
 */
export function DesignerChair({
  position = [CHAIR.centerX, FLOOR_Y, CHAIR.centerZ],
  rotationY = 0,
}: DesignerChairProps) {
  const { gl } = useThree();
  const assets = useMemo(
    () => acquireChairAssets(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  useEffect(() => {
    return () => releaseChairAssets();
  }, [assets]);

  return (
    <group name="woven-rattan-chair" position={position} rotation={[0, rotationY, 0]}>
      {/* Delicate latticed wicker floor shadow offset consistently opposite the key light */}
      <group rotation={[0, -rotationY, 0]}>
        <mesh
          position={[-0.08, 0.004, -0.05]}
          rotation={[-Math.PI / 2, 0, rotationY + 0.08]}
          renderOrder={2}
        >
          <planeGeometry args={[0.78, 0.84]} />
          <meshBasicMaterial
            map={assets.rattanShadowTex}
            transparent
            opacity={0.78}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      </group>

      {/* Crisp small contact dots directly beneath the four splayed leg glides */}
      {assets.footCoords.map(([fx, fz], idx) => (
        <mesh
          key={idx}
          position={[fx, 0.0048, fz]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={3}
        >
          <planeGeometry args={[0.075, 0.075]} />
          <meshBasicMaterial
            map={assets.footShadowTex}
            transparent
            opacity={0.58}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-3}
          />
        </mesh>
      ))}

      {/* Sculpted woven black rattan scoop shell with crisp hairline open slits */}
      <mesh geometry={assets.shellGeo} castShadow receiveShadow>
        <meshStandardMaterial
          color="#ffffff"
          map={assets.rattanTex.map}
          alphaMap={assets.rattanTex.alphaMap}
          alphaTest={0.44}
          bumpMap={assets.rattanTex.bumpMap}
          bumpScale={0.0038}
          roughnessMap={assets.rattanTex.roughnessMap}
          roughness={1}
          metalness={0.06}
          envMapIntensity={0.62}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Wrapped tubular matte-black outer perimeter rim */}
      <mesh geometry={assets.rimGeo} castShadow receiveShadow>
        <meshStandardMaterial
          color="#1d1f24"
          roughness={0.46}
          metalness={0.18}
          envMapIntensity={0.68}
        />
      </mesh>

      {/* Curved slim vertical steel/rattan support ribs behind the shell */}
      <mesh geometry={assets.ribsGeo} castShadow>
        <meshStandardMaterial
          color="#181a1f"
          roughness={0.4}
          metalness={0.42}
          envMapIntensity={0.65}
        />
      </mesh>

      {/* Airy splayed Eiffel-style steel wire base */}
      <mesh geometry={assets.wireBaseGeo} castShadow receiveShadow>
        <meshStandardMaterial
          color="#191b20"
          roughness={0.34}
          metalness={0.68}
          envMapIntensity={0.82}
        />
      </mesh>

      {/* Four protective matte-black rubber floor glides flush at y = 0 */}
      <mesh geometry={assets.feetGeo} castShadow>
        <meshStandardMaterial color="#121316" roughness={0.88} metalness={0.05} />
      </mesh>
    </group>
  );
}
