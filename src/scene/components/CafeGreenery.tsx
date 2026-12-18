import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FLOOR_Y } from '../dimensions';
import {
  createFernFrondTextures,
  createMonsteraLeafTextures,
  createWoodGrainTexture,
} from '../cafeTextures';

/** Deterministic pseudo-random helper returning [0, 1). */
function rand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Curved arched quad strip for cascading fern fronds (base at y = 0, droops toward +Z/-Y). */
function createArchedFrondGeometry(): THREE.BufferGeometry {
  const segX = 2;
  const segY = 7;
  const width = 0.16;
  const length = 0.44;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 = pot attachment, 1 = drooping tip
    // Graceful upward fountain rise near base then smooth downward cascade
    const y = Math.sin(v * Math.PI * 0.72) * 0.085 - Math.pow(v, 2.05) * 0.28;
    const z = v * length * (1 - v * 0.24);
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = (u - 0.5) * width;
      const slightV = Math.abs(u - 0.5) * 0.014;
      positions.push(x, y + slightV, z);
      uvs.push(u, v);
    }
  }
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Gently cupped heart/quad geometry for alpha-masked Monstera leaves. */
function createMonsteraQuadGeometry(): THREE.BufferGeometry {
  const segX = 4;
  const segY = 5;
  const size = 0.26;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 = stem base, 1 = leaf tip
    const z = v * size;
    const droop = Math.sin(v * Math.PI * 0.85) * 0.028 - v * v * 0.052;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const centered = u * 2 - 1;
      const x = centered * size * 0.5;
      const cup = Math.abs(centered) * 0.014 * Math.sin(v * Math.PI);
      positions.push(x, droop + cup, z);
      uvs.push(u, v);
    }
  }
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Glossy arched oval botanical leaf for dense philodendron / ficus / ZZ foliage. */
function createBroadLeafGeometry(): THREE.BufferGeometry {
  const segX = 3;
  const segY = 6;
  const length = 0.165;
  const maxWidth = 0.072;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const w = Math.sin(Math.pow(v, 0.72) * Math.PI) * maxWidth;
    const y = Math.sin(v * Math.PI * 0.86) * 0.032 - v * v * 0.034;
    const z = v * length;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const c = u * 2 - 1;
      positions.push(c * w, y + Math.abs(c) * 0.008 * Math.sin(v * Math.PI), z);
      uvs.push(u, v);
    }
  }
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface HangingBasketSpec {
  x: number;
  y: number;
  z: number;
  scale: number;
  fronds: number;
  trailing: boolean;
}

const HANGING_BASKETS: HangingBasketSpec[] = [
  // Hero lush foreground-left cascading Boston fern framing above the first Edison bulb
  { x: -1.52, y: 2.12, z: 0.96, scale: 1.18, fronds: 40, trailing: true },
  // Slender airy trailing fern tucked slightly lower beside the hero fern
  { x: -1.82, y: 2.02, z: 0.42, scale: 0.72, fronds: 20, trailing: true },
  // Smaller compact fern higher up above the mid banquette (leaves breathing room & bare wall)
  { x: -1.68, y: 2.18, z: -0.28, scale: 0.78, fronds: 24, trailing: false },
  // Compact trailing fern suspended higher over the middle-back tables
  { x: -1.62, y: 2.14, z: -1.16, scale: 0.76, fronds: 24, trailing: true },
  // Rounded mossy-fern cluster peeking higher in the third bay
  { x: -1.76, y: 2.12, z: -1.96, scale: 0.78, fronds: 24, trailing: false },
  // Fuller sweeping back-bay cascading fern matching the reference photo's far pergola cluster
  { x: -1.54, y: 2.16, z: -2.68, scale: 1.04, fronds: 34, trailing: true },
];

interface LeafInstance {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
  color: string;
}

const PERGOLA_SLAT_Y = 2.38;
const PLANTER_MIN_X = -2.62;
const PLANTER_MAX_X = -2.14;
const PLANTER_MIN_Z = -3.48;
const PLANTER_MAX_Z = 2.15;
const PLANTER_TOP_Y = 0.78;

/**
 * Instanced lush café greenery matching the reference photo:
 *  - 6 hanging fern & trailing baskets anchored to the wood-slat pergola by thin twine
 *  - Built-in oak-trimmed rear planter trough packed with glossy broadleaf tropical plants
 *  - Fenestrated Monstera deliciosa leaves crowning the planter & the far-left corner
 */
export function CafeGreenery() {
  const fernMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const broadMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const monsteraMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const stemMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const assets = useMemo(() => {
    const fernTex = createFernFrondTextures();
    const monsteraTex = createMonsteraLeafTextures();
    const oakTex = createWoodGrainTexture('pine', 3.5, 0.5);
    const frondGeo = createArchedFrondGeometry();
    const monsteraGeo = createMonsteraQuadGeometry();
    const broadGeo = createBroadLeafGeometry();
    const stemGeo = new THREE.CylinderGeometry(0.005, 0.007, 1, 5);
    stemGeo.translate(0, 0.5, 0);

    return {
      fernTex,
      monsteraTex,
      oakTex,
      frondGeo,
      monsteraGeo,
      broadGeo,
      stemGeo,
    };
  }, []);

  const { fernInstances, broadInstances, monsteraInstances, stemInstances } = useMemo(() => {
    const ferns: LeafInstance[] = [];
    const broads: LeafInstance[] = [];
    const monsteras: LeafInstance[] = [];
    const stems: LeafInstance[] = [];

    const fernTints = ['#ffffff', '#eaf5dc', '#d5e8c2', '#c8deb4', '#f2f8e8'];
    const golden = 2.3999632;

    // 1. Hanging fern fronds (upper fountain crown + lower cascading trailing fronds)
    HANGING_BASKETS.forEach((b, bIdx) => {
      for (let i = 0; i < b.fronds; i++) {
        const seed = bIdx * 1000 + i * 17.3;
        const frac = i / Math.max(1, b.fronds - 1);
        const yaw = i * golden + rand(seed + 1) * 0.35;
        const isTrailer = b.trailing && frac > 0.56;
        const pitch = isTrailer
          ? 0.42 + rand(seed + 2) * 0.72
          : -0.58 + frac * 0.92 + (rand(seed + 3) - 0.5) * 0.24;
        const roll = (rand(seed + 4) - 0.5) * 0.38;
        const rOff = 0.015 + frac * 0.048;
        const yOff = 0.04 - frac * 0.045;
        const sLen = b.scale * (isTrailer ? 1.15 + rand(seed + 5) * 0.55 : 0.78 + rand(seed + 5) * 0.42);
        const sWid = b.scale * (isTrailer ? 0.62 + rand(seed + 6) * 0.22 : 0.85 + rand(seed + 6) * 0.32);

        ferns.push({
          pos: [b.x + Math.cos(yaw) * rOff, b.y + yOff, b.z + Math.sin(yaw) * rOff],
          rot: [pitch, -yaw + Math.PI / 2, roll],
          scale: [sWid, sLen, sLen],
          color: fernTints[Math.floor(rand(seed + 7) * fernTints.length)],
        });
      }
    });

    // 2. Dense, low glossy broadleaf bank hugging directly behind the banquette crest
    const broadGreens = ['#112814', '#18361b', '#1f4421', '#142f17', '#264d26', '#0e2210', '#2d572a'];
    const planterCenterX = (PLANTER_MIN_X + PLANTER_MAX_X) * 0.5;
    const broadCount = 300;
    for (let i = 0; i < broadCount; i++) {
      const seed = 5000 + i * 29.1;
      const z =
        PLANTER_MIN_Z +
        0.1 +
        (i / (broadCount - 1)) * (PLANTER_MAX_Z - PLANTER_MIN_Z - 0.2) +
        (rand(seed) - 0.5) * 0.16;
      const x = planterCenterX + (rand(seed + 1) - 0.36) * 0.36;
      // Avoid clipping through the projecting structural concrete pilaster around z = -0.58
      const clampedX = Math.abs(z - -0.58) < 0.34 ? Math.max(x, -2.3) : x;
      const clumpWave = Math.sin(z * 2.1) * 0.06 + Math.cos(z * 4.7) * 0.04;
      const stemH = 0.06 + rand(seed + 2) * 0.28 + clumpWave;
      const y = PLANTER_TOP_Y + 0.02 + stemH;
      // Bias yaw outward toward the room (+X) so glossy foliage opens toward the camera
      const yaw = (rand(seed + 3) - 0.5) * 2.75;
      const pitch = -0.18 + rand(seed + 4) * 0.96;
      const roll = (rand(seed + 5) - 0.5) * 0.52;
      const s = 0.92 + rand(seed + 6) * 0.72;

      broads.push({
        pos: [clampedX, y, z],
        rot: [pitch, Math.PI / 2 + yaw, roll],
        scale: [s, s, s],
        color: broadGreens[Math.floor(rand(seed + 7) * broadGreens.length)],
      });

      if (i % 5 === 0) {
        stems.push({
          pos: [clampedX - 0.015, PLANTER_TOP_Y - 0.02, z],
          rot: [(rand(seed + 8) - 0.5) * 0.24, 0, -0.1 - rand(seed + 9) * 0.2],
          scale: [1, stemH + 0.03, 1],
          color: '#1b3318',
        });
      }
    }

    // 3. Monstera deliciosa split leaves interspersed along the planter + big corner hero cluster
    const monsteraTints = ['#ffffff', '#e6f2df', '#d4e6ca', '#c6dbb9'];
    const addMonstera = (
      cx: number,
      cy: number,
      cz: number,
      count: number,
      spread: number,
      scaleMin: number,
      scaleMax: number,
      seedBase: number,
      yawBias = Math.PI / 2,
      yawSpread = 2.6,
    ) => {
      for (let i = 0; i < count; i++) {
        const seed = seedBase + i * 41.7;
        const a = i * golden + rand(seed) * 0.4;
        const r = rand(seed + 1) * spread;
        const h = 0.16 + rand(seed + 2) * 0.42;
        const px = cx + Math.cos(a) * r;
        const pz = cz + Math.sin(a) * r;
        const yaw = yawBias + (rand(seed + 3) - 0.5) * yawSpread;
        const pitch = -0.35 + rand(seed + 4) * 0.92;
        const roll = (rand(seed + 5) - 0.5) * 0.36;
        const sc = scaleMin + rand(seed + 6) * (scaleMax - scaleMin);

        monsteras.push({
          pos: [px, cy + h, pz],
          rot: [pitch, yaw, roll],
          scale: [sc, sc, sc],
          color: monsteraTints[Math.floor(rand(seed + 7) * monsteraTints.length)],
        });
        stems.push({
          pos: [cx, cy - 0.02, cz],
          rot: [(pz - cz) * 0.65, 0, -(px - cx) * 0.65],
          scale: [1.3, h + 0.06, 1.3],
          color: '#254221',
        });
      }
    };

    // Foreground-left & mid-planter monstera accents tucked lushly at the banquette crest
    addMonstera(-2.26, PLANTER_TOP_Y + 0.02, 1.38, 12, 0.2, 1.0, 1.48, 9000);
    addMonstera(-2.26, PLANTER_TOP_Y + 0.02, 0.25, 11, 0.18, 0.95, 1.38, 9500);
    addMonstera(-2.26, PLANTER_TOP_Y + 0.02, -1.25, 12, 0.2, 0.95, 1.42, 10000);
    addMonstera(-2.26, PLANTER_TOP_Y + 0.02, -2.3, 12, 0.2, 0.98, 1.45, 10500);
    // Iconic big lush far-corner monstera standing at the end of the banquette (matches photo!)
    addMonstera(-1.72, FLOOR_Y + 0.54, -3.26, 28, 0.28, 1.35, 1.98, 11000, 0.65, 3.8);

    return {
      fernInstances: ferns,
      broadInstances: broads,
      monsteraInstances: monsteras,
      stemInstances: stems,
    };
  }, []);

  useEffect(() => {
    const populate = (mesh: THREE.InstancedMesh | null, list: LeafInstance[]) => {
      if (!mesh) return;
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      list.forEach((item, i) => {
        dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
        dummy.rotation.set(item.rot[0], item.rot[1], item.rot[2]);
        dummy.scale.set(item.scale[0], item.scale[1], item.scale[2]);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        col.set(item.color);
        mesh.setColorAt(i, col);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    };

    populate(fernMeshRef.current, fernInstances);
    populate(broadMeshRef.current, broadInstances);
    populate(monsteraMeshRef.current, monsteraInstances);
    populate(stemMeshRef.current, stemInstances);
  }, [fernInstances, broadInstances, monsteraInstances, stemInstances]);

  useEffect(() => {
    return () => {
      assets.fernTex.dispose();
      assets.monsteraTex.dispose();
      assets.oakTex.dispose();
      assets.frondGeo.dispose();
      assets.monsteraGeo.dispose();
      assets.broadGeo.dispose();
      assets.stemGeo.dispose();
    };
  }, [assets]);

  const planterLen = PLANTER_MAX_Z - PLANTER_MIN_Z;
  const planterMidZ = (PLANTER_MIN_Z + PLANTER_MAX_Z) * 0.5;
  const planterDepth = PLANTER_MAX_X - PLANTER_MIN_X;
  const planterMidX = (PLANTER_MIN_X + PLANTER_MAX_X) * 0.5;

  return (
    <group name="cafe-greenery">
      {/* Built-in oak-trimmed planter trough tucked behind the emerald banquette */}
      <mesh
        position={[planterMidX, FLOOR_Y + PLANTER_TOP_Y * 0.5, planterMidZ]}
        receiveShadow
        castShadow
      >
        <boxGeometry args={[planterDepth, PLANTER_TOP_Y, planterLen]} />
        <meshStandardMaterial color="#ffffff" map={assets.oakTex} roughness={0.78} metalness={0} />
      </mesh>
      {/* Rich dark potting soil cap inside the planter */}
      <mesh position={[planterMidX, FLOOR_Y + PLANTER_TOP_Y + 0.002, planterMidZ]}>
        <boxGeometry args={[planterDepth - 0.04, 0.012, planterLen - 0.04]} />
        <meshStandardMaterial color="#271f18" roughness={0.96} metalness={0} />
      </mesh>

      {/* Matte charcoal floor planter for the big far-corner monstera */}
      <group position={[-1.72, FLOOR_Y, -3.26]}>
        <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.19, 0.56, 20]} />
          <meshStandardMaterial color="#24272b" roughness={0.76} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.55, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.02, 18]} />
          <meshStandardMaterial color="#251d16" roughness={0.96} metalness={0} />
        </mesh>
      </group>

      {/* Hanging grower baskets & thin natural twine lines tied straight up to the wood pergola */}
      {HANGING_BASKETS.map((b, idx) => {
        const cordH = Math.max(0.08, PERGOLA_SLAT_Y - b.y);
        return (
          <group key={idx} position={[b.x, b.y, b.z]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.092 * b.scale, 0.068 * b.scale, 0.11 * b.scale, 14]} />
              <meshStandardMaterial color="#2f2a24" roughness={0.86} metalness={0} />
            </mesh>
            {[-0.045, 0.045].map((ox, ci) => (
              <mesh
                key={ci}
                position={[ox * 0.55, cordH * 0.5, ci === 0 ? -0.02 : 0.02]}
                rotation={[ci === 0 ? -0.05 : 0.05, 0, ox > 0 ? 0.09 : -0.09]}
              >
                <cylinderGeometry args={[0.0018, 0.0018, cordH, 5]} />
                <meshStandardMaterial color="#b79f7d" roughness={0.9} metalness={0} />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* 1. Instanced feathery cascading fern fronds */}
      <instancedMesh
        ref={fernMeshRef}
        args={[assets.frondGeo, undefined, fernInstances.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          map={assets.fernTex.map}
          alphaMap={assets.fernTex.alphaMap}
          alphaTest={0.44}
          roughness={0.58}
          metalness={0}
          side={THREE.DoubleSide}
          envMapIntensity={0.35}
        />
      </instancedMesh>

      {/* 2. Instanced glossy broadleaf tropical leaves in the rear planter */}
      <instancedMesh
        ref={broadMeshRef}
        args={[assets.broadGeo, undefined, broadInstances.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.34}
          metalness={0}
          side={THREE.DoubleSide}
          envMapIntensity={0.48}
        />
      </instancedMesh>

      {/* 3. Instanced fenestrated Monstera deliciosa leaves */}
      <instancedMesh
        ref={monsteraMeshRef}
        args={[assets.monsteraGeo, undefined, monsteraInstances.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          map={assets.monsteraTex.map}
          alphaMap={assets.monsteraTex.alphaMap}
          alphaTest={0.44}
          roughness={0.34}
          metalness={0}
          side={THREE.DoubleSide}
          envMapIntensity={0.5}
        />
      </instancedMesh>

      {/* 4. Instanced botanical stems anchoring foliage into the planter soil */}
      <instancedMesh
        ref={stemMeshRef}
        args={[assets.stemGeo, undefined, stemInstances.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.78} metalness={0} />
      </instancedMesh>
    </group>
  );
}
