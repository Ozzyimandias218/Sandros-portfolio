import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AVATAR, DESK, FLOOR_Y } from '../dimensions';
import {
  createConcreteBumpTexture,
  createMarbleTexture,
  createMenuCardTexture,
  createPlasterConcreteTexture,
  createWallAoTexture,
  createWarmGlowTexture,
  createWoodGrainTexture,
} from '../cafeTextures';
import { createContactShadowTexture } from '../proceduralTextures';
import { DesignerChair } from './DesignerChair';
import { CafeGreenery } from './CafeGreenery';

/** Shared architectural metrics for the warm industrial-botanical café interior. */
export const CAFE_BOUNDS = {
  wallLeftX: -2.65,
  wallRightX: 6.4,
  wallBackZ: -3.65,
  wallFrontZ: 6.2,
  ceilingY: 3.22,
  pergolaBeamY: 2.34,
  pergolaSlatY: 2.39,
  pergolaOuterX: -0.18,
  ductX: 0.22,
  ductY: 2.68,
  ductRadius: 0.24,
} as const;

/** Edison globe pendant drops hanging cleanly below the ferns along the banquette axis. */
export const PENDANT_POSITIONS: ReadonlyArray<{ x: number; y: number; z: number }> = [
  { x: -1.16, y: 1.72, z: 0.92 },
  { x: -1.16, y: 1.75, z: 0.06 },
  { x: -1.16, y: 1.74, z: -0.78 },
  { x: -1.16, y: 1.76, z: -1.62 },
  { x: -1.16, y: 1.74, z: -2.42 },
  { x: -1.16, y: 1.75, z: -3.12 },
];

/** Flanking round white-marble bistro tables positioned clear of the hero desk & chair. */
const BISTRO_TABLES: ReadonlyArray<{ z: number; chairYawOffset: number; menuAngle: number }> = [
  { z: 1.52, chairYawOffset: 0.08, menuAngle: 0.35 },
  { z: -1.08, chairYawOffset: -0.06, menuAngle: -0.24 },
  { z: -1.96, chairYawOffset: 0.05, menuAngle: 0.18 },
  { z: -2.84, chairYawOffset: -0.08, menuAngle: -0.32 },
];

/** Sculpted plump softly-rounded throw cushion geometry for the emerald velvet banquette. */
function createPillowGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(0.145, 0.31, 0.35, 8, 12, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = y / 0.155;
    const nz = z / 0.175;
    const r2 = ny * ny + nz * nz;
    const puff = Math.max(0.08, 1 - 0.56 * r2);
    const softEdge = 1 - 0.08 * Math.pow(Math.min(1, r2 * 0.5), 2);
    const pinch = 1 + 0.05 * Math.abs(ny * nz);
    const droop = -0.014 * ny * ny * (1 - Math.abs(nz) * 0.5);
    pos.setXYZ(i, x * (0.22 + puff * 1.18), y * softEdge * pinch + droop, z * softEdge * pinch);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Full warm industrial-botanical café interior inspired directly by the
 * attached reference photo:
 *  - Continuous troweled warm beige-greige limewash plaster walls, projecting
 *    structural pilaster, and seamless microcement floor
 *  - Matte-black square steel pergola portal frames carrying an instanced
 *    natural pale-pine wood-slat canopy
 *  - Exposed light-grey industrial concrete ceiling with beams, oversized
 *    matte-black cylindrical HVAC duct, perforated cable tray, and black
 *    track lighting with warm glowing spot heads
 *  - Six receding warm Edison globe pendant lights with flat brushed-brass discs
 *  - Deep emerald-green velvet vertically-channeled banquette with terracotta pillows
 *  - Flanking round white-veined marble bistro tables & matching woven rattan chairs
 */
export function CafeRoom() {
  const { gl } = useThree();
  const slatsRef = useRef<THREE.InstancedMesh | null>(null);
  const flutesRef = useRef<THREE.InstancedMesh | null>(null);

  const slatCount = 36;
  const fluteCount = 40;

  const assets = useMemo(() => {
    const aniso = gl.capabilities.getMaxAnisotropy();
    const floorTex = createPlasterConcreteTexture('floor', 3.6, 3.8, aniso);
    const wallLeftTex = createPlasterConcreteTexture('wall', 3.4, 1.15, aniso);
    const wallPilasterTex = wallLeftTex.clone();
    wallPilasterTex.repeat.set(0.24, 1.15);
    wallPilasterTex.needsUpdate = true;
    const wallBackTex = createPlasterConcreteTexture('wall', 3.15, 1.15, aniso);
    const ceilingTex = createPlasterConcreteTexture('ceiling', 3.0, 3.2, aniso);
    const floorBump = createConcreteBumpTexture(4.0, 4.2);
    const wallBump = createConcreteBumpTexture(3.6, 1.4);
    const pineTex = createWoodGrainTexture('pine', 1.8, 0.3, aniso);
    const rimWoodTex = createWoodGrainTexture('pine', 3.0, 0.25, aniso);
    const marbleTex = createMarbleTexture(aniso);
    const menuTex = createMenuCardTexture();
    const glowTex = createWarmGlowTexture();
    const aoTex = createWallAoTexture();
    const shadowTex = createContactShadowTexture();
    const pillowGeo = createPillowGeometry();

    const roomW = CAFE_BOUNDS.wallRightX - CAFE_BOUNDS.wallLeftX;
    const roomD = CAFE_BOUNDS.wallFrontZ - CAFE_BOUNDS.wallBackZ;

    // Rounded vertical channel for the velvet banquette backrest
    const fluteGeo = new THREE.CapsuleGeometry(0.068, 0.33, 6, 12);
    fluteGeo.scale(1.05, 1, 0.98);

    // Rounded bevelled velvet banquette seat slab
    const banqLen = 5.42;
    const banqSeatDepth = 0.62;
    const seatShape = new THREE.Shape();
    const hw = banqSeatDepth / 2 - 0.04;
    const hh = 0.145;
    seatShape.moveTo(-hw, -hh);
    seatShape.lineTo(hw, -hh);
    seatShape.quadraticCurveTo(hw + 0.04, -hh, hw + 0.04, -hh + 0.04);
    seatShape.lineTo(hw + 0.04, hh - 0.04);
    seatShape.quadraticCurveTo(hw + 0.04, hh, hw, hh);
    seatShape.lineTo(-hw, hh);
    seatShape.lineTo(-hw, -hh);
    const seatGeo = new THREE.ExtrudeGeometry(seatShape, {
      depth: banqLen,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    seatGeo.center();
    seatGeo.computeVertexNormals();

    return {
      floorTex,
      wallLeftTex,
      wallPilasterTex,
      wallBackTex,
      ceilingTex,
      floorBump,
      wallBump,
      pineTex,
      rimWoodTex,
      marbleTex,
      menuTex,
      glowTex,
      aoTex,
      shadowTex,
      pillowGeo,
      fluteGeo,
      seatGeo,
      roomW,
      roomD,
      roomMidX: (CAFE_BOUNDS.wallLeftX + CAFE_BOUNDS.wallRightX) * 0.5,
      roomMidZ: (CAFE_BOUNDS.wallBackZ + CAFE_BOUNDS.wallFrontZ) * 0.5,
    };
  }, [gl]);

  // Populate instanced wood pergola slats & fluted emerald velvet backrest channels
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    if (slatsRef.current) {
      const slatStartZ = 2.25;
      const slatEndZ = -3.55;
      const slatCenterX = (CAFE_BOUNDS.wallLeftX + CAFE_BOUNDS.pergolaOuterX + 0.1) * 0.5;
      const tints = ['#ffffff', '#f7efe3', '#efe2ce', '#fbf5ec', '#e9d8bf'];
      for (let i = 0; i < slatCount; i++) {
        const t = i / (slatCount - 1);
        const z = slatStartZ + (slatEndZ - slatStartZ) * t;
        dummy.position.set(slatCenterX, CAFE_BOUNDS.pergolaSlatY, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        slatsRef.current.setMatrixAt(i, dummy.matrix);
        col.set(tints[i % tints.length]);
        slatsRef.current.setColorAt(i, col);
      }
      slatsRef.current.instanceMatrix.needsUpdate = true;
      if (slatsRef.current.instanceColor) slatsRef.current.instanceColor.needsUpdate = true;
      slatsRef.current.computeBoundingSphere();
    }

    if (flutesRef.current) {
      const startZ = -3.26;
      const endZ = 2.04;
      for (let i = 0; i < fluteCount; i++) {
        const t = i / (fluteCount - 1);
        const z = startZ + (endZ - startZ) * t;
        dummy.position.set(-2.02, 0.67, z);
        dummy.rotation.set(0, 0, 0.11);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        flutesRef.current.setMatrixAt(i, dummy.matrix);
        // Subtle tonal sheen ripple across neighboring vertical velvet channels
        const shade = 0.94 + ((i % 3) - 1) * 0.04;
        col.setRGB(shade, shade, shade);
        flutesRef.current.setColorAt(i, col);
      }
      flutesRef.current.instanceMatrix.needsUpdate = true;
      if (flutesRef.current.instanceColor) flutesRef.current.instanceColor.needsUpdate = true;
      flutesRef.current.computeBoundingSphere();
    }
  }, []);

  useEffect(() => {
    return () => {
      assets.floorTex.dispose();
      assets.wallLeftTex.dispose();
      assets.wallPilasterTex.dispose();
      assets.wallBackTex.dispose();
      assets.ceilingTex.dispose();
      assets.floorBump.dispose();
      assets.wallBump.dispose();
      assets.pineTex.dispose();
      assets.rimWoodTex.dispose();
      assets.marbleTex.dispose();
      assets.menuTex.dispose();
      assets.glowTex.dispose();
      assets.aoTex.dispose();
      assets.shadowTex.dispose();
      assets.pillowGeo.dispose();
      assets.fluteGeo.dispose();
      assets.seatGeo.dispose();
    };
  }, [assets]);

  const portalZs = [1.72, 0.08, -1.56, -3.22];
  const pergolaSpanX = CAFE_BOUNDS.pergolaOuterX - CAFE_BOUNDS.wallLeftX;
  const pergolaMidX = (CAFE_BOUNDS.wallLeftX + CAFE_BOUNDS.pergolaOuterX) * 0.5;
  const slatSpanX = pergolaSpanX + 0.12;

  const legPositions: [number, number][] = [
    [-DESK.legInsetX - 0.025, DESK.centerZ - DESK.legInsetZ - 0.02],
    [DESK.legInsetX + 0.025, DESK.centerZ - DESK.legInsetZ - 0.02],
    [-DESK.legInsetX - 0.025, DESK.centerZ + DESK.legInsetZ + 0.02],
    [DESK.legInsetX + 0.025, DESK.centerZ + DESK.legInsetZ + 0.02],
  ];

  const trackSpotZs = [1.65, 0.55, -0.55, -1.65, -2.75];
  const ductRingZs = [2.4, 1.1, -0.2, -1.5, -2.8];
  const ceilingBeamZs = [2.1, 0.15, -1.75, -3.35];

  return (
    <group name="cafe-room">
      {/* 1. Seamless warm troweled microcement floor */}
      <mesh
        position={[assets.roomMidX, FLOOR_Y, assets.roomMidZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[assets.roomW, assets.roomD]} />
        <meshStandardMaterial
          color="#ffffff"
          map={assets.floorTex}
          bumpMap={assets.floorBump}
          bumpScale={0.0022}
          roughness={0.68}
          metalness={0}
          envMapIntensity={0.34}
        />
      </mesh>

      {/* Soft perimeter AO strips grounding the banquette plinth and back wall */}
      <mesh
        position={[-1.34, FLOOR_Y + 0.0025, -0.62]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        renderOrder={1}
      >
        <planeGeometry args={[5.7, 0.42]} />
        <meshBasicMaterial
          map={assets.aoTex}
          transparent
          opacity={0.88}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>
      <mesh
        position={[assets.roomMidX, FLOOR_Y + 0.002, CAFE_BOUNDS.wallBackZ + 0.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={1}
      >
        <planeGeometry args={[assets.roomW, 0.44]} />
        <meshBasicMaterial
          map={assets.aoTex}
          transparent
          opacity={0.55}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Soft radial contact shadows under the hero desk, its 4 legs, and the avatar's sneakers */}
      <mesh
        position={[-0.2, FLOOR_Y + 0.0028, DESK.centerZ - 0.08]}
        rotation={[-Math.PI / 2, 0, 0.14]}
        renderOrder={1}
      >
        <planeGeometry args={[2.15, 1.32]} />
        <meshBasicMaterial
          map={assets.shadowTex}
          transparent
          opacity={0.62}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>
      {legPositions.map(([lx, lz], idx) => (
        <mesh
          key={idx}
          position={[lx - 0.012, FLOOR_Y + 0.0042, lz - 0.01]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={3}
        >
          <planeGeometry args={[0.19, 0.19]} />
          <meshBasicMaterial
            map={assets.shadowTex}
            transparent
            opacity={0.58}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-3}
          />
        </mesh>
      ))}
      <mesh
        position={[AVATAR.leftAnkle[0], FLOOR_Y + 0.0046, AVATAR.leftAnkle[2] - 0.065]}
        rotation={[-Math.PI / 2, 0, 0.1]}
        renderOrder={3}
      >
        <planeGeometry args={[0.19, 0.34]} />
        <meshBasicMaterial
          map={assets.shadowTex}
          transparent
          opacity={0.62}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>
      <mesh
        position={[AVATAR.rightAnkle[0], FLOOR_Y + 0.0046, AVATAR.rightAnkle[2] - 0.065]}
        rotation={[-Math.PI / 2, 0, -0.08]}
        renderOrder={3}
      >
        <planeGeometry args={[0.19, 0.34]} />
        <meshBasicMaterial
          map={assets.shadowTex}
          transparent
          opacity={0.62}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>

      {/* 2. Left (-X) warm limewash feature wall + projecting structural pilaster */}
      <mesh
        position={[CAFE_BOUNDS.wallLeftX, CAFE_BOUNDS.ceilingY * 0.5, assets.roomMidZ]}
        rotation={[0, Math.PI / 2, 0]}
        receiveShadow
      >
        <planeGeometry args={[assets.roomD, CAFE_BOUNDS.ceilingY + 0.1]} />
        <meshStandardMaterial
          color="#ffffff"
          map={assets.wallLeftTex}
          bumpMap={assets.wallBump}
          bumpScale={0.003}
          roughness={0.89}
          metalness={0}
          envMapIntensity={0.22}
        />
      </mesh>
      {/* Projecting concrete limewash pilaster dividing the pergola bays (matches photo) */}
      <mesh
        position={[CAFE_BOUNDS.wallLeftX + 0.14, CAFE_BOUNDS.ceilingY * 0.5, -0.58]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[0.28, CAFE_BOUNDS.ceilingY + 0.05, 0.58]} />
        <meshStandardMaterial
          color="#ffffff"
          map={assets.wallPilasterTex}
          bumpMap={assets.wallBump}
          bumpScale={0.0035}
          roughness={0.89}
          metalness={0}
          envMapIntensity={0.22}
        />
      </mesh>
      {/* Subtle vertical AO seam strips flanking the projecting pilaster */}
      {[-0.87, -0.29].map((pz, idx) => (
        <mesh
          key={idx}
          position={[CAFE_BOUNDS.wallLeftX + 0.008, CAFE_BOUNDS.ceilingY * 0.5, pz + (idx === 0 ? -0.14 : 0.14)]}
          rotation={[0, Math.PI / 2, idx === 0 ? Math.PI / 2 : -Math.PI / 2]}
        >
          <planeGeometry args={[CAFE_BOUNDS.ceilingY, 0.28]} />
          <meshBasicMaterial map={assets.aoTex} transparent opacity={0.32} depthWrite={false} />
        </mesh>
      ))}

      {/* Subtle warm golden wall-wash pools behind the receding Edison bulbs */}
      {PENDANT_POSITIONS.map((p, idx) => (
        <mesh
          key={idx}
          position={[CAFE_BOUNDS.wallLeftX + 0.009, p.y - 0.14, p.z]}
          rotation={[0, Math.PI / 2, 0]}
          renderOrder={1}
        >
          <planeGeometry args={[1.75, 1.95]} />
          <meshBasicMaterial
            map={assets.glowTex}
            transparent
            opacity={0.09}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Continuous warm limewash back (-Z) wall spanning the full café width */}
      <mesh
        position={[assets.roomMidX, CAFE_BOUNDS.ceilingY * 0.5, CAFE_BOUNDS.wallBackZ]}
        receiveShadow
      >
        <planeGeometry args={[assets.roomW, CAFE_BOUNDS.ceilingY + 0.1]} />
        <meshStandardMaterial
          color="#ffffff"
          map={assets.wallBackTex}
          bumpMap={assets.wallBump}
          bumpScale={0.003}
          roughness={0.88}
          metalness={0}
          envMapIntensity={0.22}
        />
      </mesh>
      {/* Subtle corner vertical AO strip meeting -X and -Z limewash walls */}
      <mesh
        position={[CAFE_BOUNDS.wallLeftX + 0.18, CAFE_BOUNDS.ceilingY * 0.5, CAFE_BOUNDS.wallBackZ + 0.006]}
        rotation={[0, 0, Math.PI / 2]}
      >
        <planeGeometry args={[CAFE_BOUNDS.ceilingY, 0.36]} />
        <meshBasicMaterial map={assets.aoTex} transparent opacity={0.34} depthWrite={false} />
      </mesh>

      {/* Enclosing rear (+X and +Z) walls behind camera so orbiting never reveals empty void */}
      <mesh
        position={[CAFE_BOUNDS.wallRightX, CAFE_BOUNDS.ceilingY * 0.5, assets.roomMidZ]}
        rotation={[0, -Math.PI / 2, 0]}
      >
        <planeGeometry args={[assets.roomD, CAFE_BOUNDS.ceilingY + 0.1]} />
        <meshStandardMaterial color="#a4927a" roughness={0.92} metalness={0} />
      </mesh>
      <mesh
        position={[assets.roomMidX, CAFE_BOUNDS.ceilingY * 0.5, CAFE_BOUNDS.wallFrontZ]}
        rotation={[0, Math.PI, 0]}
      >
        <planeGeometry args={[assets.roomW, CAFE_BOUNDS.ceilingY + 0.1]} />
        <meshStandardMaterial color="#a29078" roughness={0.92} metalness={0} />
      </mesh>

      {/* 3. Matte-black square steel pergola portal frames */}
      {portalZs.map((pz, idx) => (
        <group key={idx} position={[0, 0, pz]}>
          {/* Outer & inner vertical steel posts flush against the left limewash wall */}
          <mesh position={[CAFE_BOUNDS.wallLeftX + 0.025, 1.56, 0]} castShadow>
            <boxGeometry args={[0.036, 1.62, 0.036]} />
            <meshStandardMaterial color="#181a1e" roughness={0.36} metalness={0.58} />
          </mesh>
          <mesh position={[CAFE_BOUNDS.wallLeftX + 0.18, 1.56, 0]}>
            <boxGeometry args={[0.026, 1.6, 0.026]} />
            <meshStandardMaterial color="#1c1e22" roughness={0.4} metalness={0.52} />
          </mesh>
          {/* Cantilevered horizontal square steel cross-beam */}
          <mesh position={[pergolaMidX, CAFE_BOUNDS.pergolaBeamY, 0]} castShadow>
            <boxGeometry args={[pergolaSpanX, 0.038, 0.038]} />
            <meshStandardMaterial color="#17191d" roughness={0.34} metalness={0.62} />
          </mesh>
          {/* Exposed brushed-chrome tube end-cap matching the reference detail */}
          <mesh
            position={[CAFE_BOUNDS.pergolaOuterX + 0.006, CAFE_BOUNDS.pergolaBeamY, 0]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.017, 0.017, 0.012, 12]} />
            <meshStandardMaterial color="#b9bec5" roughness={0.22} metalness={0.88} />
          </mesh>
          {/* Subtle angled corner gusset brace where post meets overhead beam */}
          <mesh
            position={[CAFE_BOUNDS.wallLeftX + 0.16, CAFE_BOUNDS.pergolaBeamY - 0.14, 0]}
            rotation={[0, 0, -Math.PI / 4]}
          >
            <boxGeometry args={[0.26, 0.018, 0.018]} />
            <meshStandardMaterial color="#1a1c20" roughness={0.4} metalness={0.55} />
          </mesh>
          {/* Slim steel hanger rod tying cantilevered beam tip up to the ceiling slab */}
          <mesh
            position={[
              CAFE_BOUNDS.pergolaOuterX - 0.08,
              (CAFE_BOUNDS.pergolaBeamY + CAFE_BOUNDS.ceilingY) * 0.5,
              0,
            ]}
          >
            <cylinderGeometry
              args={[0.005, 0.005, CAFE_BOUNDS.ceilingY - CAFE_BOUNDS.pergolaBeamY, 6]}
            />
            <meshStandardMaterial color="#2a2d32" roughness={0.4} metalness={0.7} />
          </mesh>
        </group>
      ))}
      {/* Longitudinal matte-black steel pergola runner rails */}
      {[-0.28, -1.46].map((rx, idx) => (
        <mesh key={idx} position={[rx, CAFE_BOUNDS.pergolaBeamY - 0.004, -0.7]}>
          <boxGeometry args={[0.032, 0.032, 5.85]} />
          <meshStandardMaterial color="#17191d" roughness={0.34} metalness={0.62} />
        </mesh>
      ))}

      {/* 4. Instanced natural pale-pine wood-slat pergola canopy */}
      <instancedMesh
        ref={slatsRef}
        args={[undefined, undefined, slatCount]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <boxGeometry args={[slatSpanX, 0.03, 0.072]} />
        <meshStandardMaterial
          color="#ffffff"
          map={assets.pineTex}
          roughness={0.74}
          metalness={0}
          envMapIntensity={0.28}
        />
      </instancedMesh>
      {/* Longitudinal pine ledger battens tying the wood slats cleanly together */}
      {[-2.38, -1.36, -0.32].map((bx, idx) => (
        <mesh key={idx} position={[bx, CAFE_BOUNDS.pergolaSlatY + 0.03, -0.66]}>
          <boxGeometry args={[0.048, 0.032, 5.88]} />
          <meshStandardMaterial
            color="#ffffff"
            map={assets.pineTex}
            roughness={0.78}
            metalness={0}
          />
        </mesh>
      ))}

      {/* 5. Exposed light-grey industrial upper ceiling, beams, black HVAC duct & track lights */}
      <mesh
        position={[assets.roomMidX, CAFE_BOUNDS.ceilingY, assets.roomMidZ]}
        rotation={[Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[assets.roomW, assets.roomD]} />
        <meshStandardMaterial
          color="#ffffff"
          map={assets.ceilingTex}
          roughness={0.92}
          metalness={0}
          envMapIntensity={0.18}
        />
      </mesh>
      {ceilingBeamZs.map((bz, idx) => (
        <mesh key={idx} position={[assets.roomMidX, CAFE_BOUNDS.ceilingY - 0.1, bz]}>
          <boxGeometry args={[assets.roomW, 0.2, 0.22]} />
          <meshStandardMaterial color="#c4c3bf" roughness={0.9} metalness={0} />
        </mesh>
      ))}

      {/* Iconic oversized matte-black cylindrical spiral HVAC duct */}
      <group position={[CAFE_BOUNDS.ductX, CAFE_BOUNDS.ductY, -0.05]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry
            args={[CAFE_BOUNDS.ductRadius, CAFE_BOUNDS.ductRadius, 7.2, 24]}
          />
          <meshStandardMaterial
            color="#1b1d21"
            roughness={0.44}
            metalness={0.42}
            envMapIntensity={0.55}
          />
        </mesh>
        {ductRingZs.map((rz, idx) => (
          <group key={idx} position={[0, 0, rz]}>
            <mesh rotation={[0, 0, 0]}>
              <torusGeometry args={[CAFE_BOUNDS.ductRadius + 0.005, 0.009, 8, 24]} />
              <meshStandardMaterial color="#26292e" roughness={0.36} metalness={0.62} />
            </mesh>
            <mesh position={[0, (CAFE_BOUNDS.ceilingY - CAFE_BOUNDS.ductY) * 0.5, 0]}>
              <cylinderGeometry
                args={[0.0045, 0.0045, CAFE_BOUNDS.ceilingY - CAFE_BOUNDS.ductY, 6]}
              />
              <meshStandardMaterial color="#3c4046" roughness={0.4} metalness={0.75} />
            </mesh>
          </group>
        ))}
        {/* Slim matte-black wall collar flange where the duct meets the back limewash wall */}
        <mesh position={[0, 0, -3.58]}>
          <torusGeometry args={[CAFE_BOUNDS.ductRadius + 0.012, 0.014, 10, 28]} />
          <meshStandardMaterial color="#202328" roughness={0.38} metalness={0.58} />
        </mesh>
      </group>

      {/* Matte-black track lighting rails with angled warm-LED spot cans */}
      {[0.76, 1.88].map((tx, rIdx) => (
        <group key={rIdx} position={[tx, 2.86, -0.1]}>
          <mesh>
            <boxGeometry args={[0.028, 0.028, 7.0]} />
            <meshStandardMaterial color="#16181c" roughness={0.42} metalness={0.55} />
          </mesh>
          {trackSpotZs.map((sz, sIdx) => (
            <group key={sIdx} position={[0, -0.055, sz]}>
              <mesh position={[0, 0.028, 0]}>
                <boxGeometry args={[0.022, 0.026, 0.036]} />
                <meshStandardMaterial color="#181a1e" roughness={0.45} metalness={0.5} />
              </mesh>
              <group rotation={[sIdx % 2 === 0 ? 0.32 : -0.18, 0, rIdx === 0 ? -0.45 : -0.25]}>
                <mesh>
                  <cylinderGeometry args={[0.03, 0.03, 0.1, 14]} />
                  <meshStandardMaterial color="#191b1f" roughness={0.38} metalness={0.52} />
                </mesh>
                <mesh position={[0, -0.051, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.023, 12]} />
                  <meshStandardMaterial
                    color="#fff0d4"
                    emissive="#f6c778"
                    emissiveIntensity={1.28}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            </group>
          ))}
        </group>
      ))}

      {/* Galvanized perforated overhead industrial cable tray */}
      <group position={[1.66, 3.04, -0.1]}>
        <mesh>
          <boxGeometry args={[0.24, 0.008, 7.0]} />
          <meshStandardMaterial color="#d0d2d4" roughness={0.48} metalness={0.55} />
        </mesh>
        {[-0.12, 0.12].map((fx, fi) => (
          <mesh key={fi} position={[fx, 0.026, 0]}>
            <boxGeometry args={[0.008, 0.052, 7.0]} />
            <meshStandardMaterial color="#c6c8cb" roughness={0.46} metalness={0.58} />
          </mesh>
        ))}
      </group>

      {/* 6. Six receding bare Edison globe pendant lights with flat brushed-brass discs */}
      {PENDANT_POSITIONS.map((p, idx) => {
        const cordLen = CAFE_BOUNDS.pergolaSlatY - (p.y + 0.055);
        return (
          <group key={idx} position={[p.x, p.y, p.z]}>
            {/* Slim black braided cord rising cleanly into the wood pergola */}
            <mesh position={[0, 0.055 + cordLen * 0.5, 0]}>
              <cylinderGeometry args={[0.0032, 0.0032, cordLen, 6]} />
              <meshStandardMaterial color="#151619" roughness={0.78} metalness={0.1} />
            </mesh>
            {/* Brushed brass lamp socket */}
            <mesh position={[0, 0.05, 0]}>
              <cylinderGeometry args={[0.015, 0.017, 0.036, 14]} />
              <meshStandardMaterial color="#cfa962" roughness={0.26} metalness={0.86} />
            </mesh>
            {/* Signature thin flat brushed-brass disc reflector collar above bulb */}
            <mesh position={[0, 0.032, 0]}>
              <cylinderGeometry args={[0.086, 0.086, 0.004, 24]} />
              <meshStandardMaterial color="#d8b672" roughness={0.28} metalness={0.84} />
            </mesh>
            {/* Glowing warm Edison globe bulb */}
            <mesh position={[0, -0.014, 0]}>
              <sphereGeometry args={[0.046, 18, 14]} />
              <meshStandardMaterial
                color="#fff0cf"
                emissive="#f4ad48"
                emissiveIntensity={1.52}
                roughness={0.14}
                toneMapped={false}
              />
            </mesh>
            {/* Soft camera-facing warm additive halo sprite */}
            <sprite position={[0, -0.014, 0]} scale={[0.32, 0.32, 1]} renderOrder={6}>
              <spriteMaterial
                map={assets.glowTex}
                transparent
                opacity={0.28}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </sprite>
          </group>
        );
      })}

      {/* 7. Deep emerald-green velvet vertically-channeled banquette sofa */}
      <group name="emerald-banquette">
        {/* Recessed matte-black toe-kick plinth resting flush at y = 0 */}
        <mesh position={[-1.88, 0.058, -0.61]} castShadow receiveShadow>
          <boxGeometry args={[0.56, 0.116, 5.4]} />
          <meshStandardMaterial color="#131518" roughness={0.86} metalness={0.05} />
        </mesh>
        {/* Plush rounded deep forest-emerald velvet bench seat */}
        <mesh
          geometry={assets.seatGeo}
          position={[-1.81, 0.275, -0.61]}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial
            color="#091f14"
            roughness={0.89}
            metalness={0}
            sheen={0.58}
            sheenRoughness={0.62}
            sheenColor="#1d4a33"
            envMapIntensity={0.2}
          />
        </mesh>
        {/* Solid backing panel behind the fluted cushions so zero gaps leak through */}
        <mesh position={[-2.09, 0.65, -0.61]} rotation={[0, 0, 0.11]} receiveShadow>
          <boxGeometry args={[0.08, 0.48, 5.42]} />
          <meshStandardMaterial color="#06160e" roughness={0.94} metalness={0} />
        </mesh>
        {/* Instanced 3D vertically-channeled velvet backrest cushions */}
        <instancedMesh
          ref={flutesRef}
          args={[assets.fluteGeo, undefined, fluteCount]}
          castShadow
          receiveShadow
          frustumCulled={false}
        >
          <meshPhysicalMaterial
            color="#0b2518"
            roughness={0.88}
            metalness={0}
            sheen={0.64}
            sheenRoughness={0.58}
            sheenColor="#205238"
            envMapIntensity={0.22}
          />
        </instancedMesh>

        {/* Sculpted muted dusty-rose / terracotta velvet throw pillows (matches photo) */}
        {[
          { z: 0.72, color: '#7e433c', sheen: '#b07168', rotZ: 0.24, rotY: 0.14 },
          { z: -0.52, color: '#753d36', sheen: '#a86a61', rotZ: 0.26, rotY: -0.18 },
          { z: -1.78, color: '#9c8369', sheen: '#c9b49e', rotZ: 0.22, rotY: 0.12 },
          { z: -2.62, color: '#7a4039', sheen: '#ad6d64', rotZ: 0.25, rotY: -0.1 },
        ].map((pillow, idx) => (
          <mesh
            key={idx}
            geometry={assets.pillowGeo}
            position={[-1.84, 0.56, pillow.z]}
            rotation={[0.06 * (idx % 2 === 0 ? 1 : -1), pillow.rotY, pillow.rotZ]}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial
              color={pillow.color}
              roughness={0.88}
              metalness={0}
              sheen={0.52}
              sheenRoughness={0.62}
              sheenColor={pillow.sheen}
              envMapIntensity={0.22}
            />
          </mesh>
        ))}
      </group>

      {/* 8. Flanking round white-veined marble bistro tables & matching woven rattan chairs */}
      {BISTRO_TABLES.map((tb, idx) => (
        <group key={idx}>
          <group position={[-1.12, FLOOR_Y, tb.z]}>
            {/* Contact shadow beneath stepped cast-iron pedestal base */}
            <mesh position={[-0.03, 0.0032, -0.02]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
              <planeGeometry args={[0.56, 0.56]} />
              <meshBasicMaterial
                map={assets.shadowTex}
                transparent
                opacity={0.52}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-2}
              />
            </mesh>
            {/* Stepped circular matte-black cast-iron base */}
            <mesh position={[0, 0.012, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.175, 0.215, 0.024, 24]} />
              <meshStandardMaterial color="#16181c" roughness={0.42} metalness={0.55} />
            </mesh>
            {/* Slim cylindrical steel pedestal column */}
            <mesh position={[0, 0.365, 0]} castShadow>
              <cylinderGeometry args={[0.028, 0.03, 0.685, 16]} />
              <meshStandardMaterial color="#181a1e" roughness={0.38} metalness={0.62} />
            </mesh>
            {/* Under-top mounting spider */}
            <mesh position={[0, 0.702, 0]}>
              <cylinderGeometry args={[0.085, 0.035, 0.018, 16]} />
              <meshStandardMaterial color="#16181c" roughness={0.45} metalness={0.55} />
            </mesh>
            {/* Round marble tabletop with warm pale-wood outer rim band */}
            <mesh position={[0, 0.722, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.292, 0.292, 0.026, 28, 1, true]} />
              <meshStandardMaterial
                color="#ffffff"
                map={assets.rimWoodTex}
                roughness={0.62}
                metalness={0}
              />
            </mesh>
            <mesh position={[0, 0.735, 0]} rotation={[-Math.PI / 2, 0, idx * 1.1]} receiveShadow>
              <circleGeometry args={[0.292, 28]} />
              <meshStandardMaterial
                color="#ffffff"
                map={assets.marbleTex}
                roughness={0.22}
                metalness={0.02}
                envMapIntensity={0.65}
              />
            </mesh>
            {/* Tiny underside cap */}
            <mesh position={[0, 0.709, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.292, 24]} />
              <meshStandardMaterial color="#b59870" roughness={0.78} metalness={0} />
            </mesh>

            {/* Small matte sage-green cylindrical votive glass candle holder */}
            <group position={[0.095, 0.735, 0.04]}>
              <mesh position={[0, 0.026, 0]} castShadow>
                <cylinderGeometry args={[0.027, 0.025, 0.052, 16]} />
                <meshPhysicalMaterial
                  color="#95be9c"
                  roughness={0.28}
                  metalness={0}
                  clearcoat={0.55}
                  envMapIntensity={0.55}
                />
              </mesh>
              <mesh position={[0, 0.0525, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.021, 14]} />
                <meshStandardMaterial color="#6e9675" roughness={0.45} metalness={0} />
              </mesh>
            </group>

            {/* Slim standing café menu card in a tiny pale-oak block holder */}
            <group position={[-0.085, 0.735, -0.05]} rotation={[0, Math.PI / 2 + tb.menuAngle, 0]}>
              <mesh position={[0, 0.01, 0]}>
                <boxGeometry args={[0.082, 0.02, 0.032]} />
                <meshStandardMaterial color="#c9aa80" roughness={0.72} metalness={0} />
              </mesh>
              <mesh position={[0, 0.092, 0]} castShadow>
                <boxGeometry args={[0.088, 0.148, 0.006]} />
                <meshStandardMaterial
                  color="#ffffff"
                  map={assets.menuTex}
                  roughness={0.72}
                  metalness={0}
                />
              </mesh>
            </group>
          </group>

          {/* Matching copied woven black rattan chair facing the marble table (-X) */}
          <DesignerChair
            position={[-0.64, FLOOR_Y, tb.z + 0.02]}
            rotationY={Math.PI / 2 + tb.chairYawOffset}
          />
        </group>
      ))}

      {/* 9. Lush hanging ferns, rear tropical planter bed & corner monstera */}
      <CafeGreenery />
    </group>
  );
}
