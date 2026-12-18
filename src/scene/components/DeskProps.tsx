import { type RefObject, useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DESK, PROPS } from '../dimensions';
import { createCrochetTextures } from '../avatarOutfitTextures';
import {
  createContactShadowTexture,
  createNotepadPageTexture,
} from '../proceduralTextures';

/** Creates a gently arched oval botanical leaf BufferGeometry pivoting at its stem. */
function createLeafGeometry(): THREE.BufferGeometry {
  const segX = 4;
  const segY = 7;
  const length = 0.072;
  const maxWidth = 0.036;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const widthProfile = Math.sin(Math.pow(v, 0.72) * Math.PI) * maxWidth;
    const archY = Math.sin(v * Math.PI * 0.85) * 0.016 - v * v * 0.012;
    const z = v * length;

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const centered = u * 2 - 1;
      const x = centered * widthProfile;
      const cupY = Math.abs(centered) * 0.004 * Math.sin(v * Math.PI);
      positions.push(x, archY + cupY, z);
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

/** Tapered rounded amigurumi snout oriented along +Y (rotate +PI/2 around X to point +Z). */
function createSnoutGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0148, 0),
    new THREE.Vector2(0.0156, 0.005),
    new THREE.Vector2(0.0138, 0.014),
    new THREE.Vector2(0.0108, 0.022),
    new THREE.Vector2(0.0082, 0.027),
    new THREE.Vector2(0.0044, 0.0295),
    new THREE.Vector2(0, 0.0302),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

/** Plump scalloped teardrop floppy ear hanging downward from y = 0 to y = -0.038. */
function createFloppyEarGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 16, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // t = 0 at top ear attachment, t = 1 at plump lower ear tip
    const t = (1 - y) * 0.5;
    const width = 0.009 + Math.sin(Math.pow(t, 0.72) * Math.PI * 0.88) * 0.0068;
    const thick = 0.0048 + Math.sin(t * Math.PI) * 0.003;
    // Soft hand-crocheted organic scallop ridge along the outer edge
    const ripple = 1 + Math.sin(t * Math.PI * 6) * 0.035;
    pos.setXYZ(i, x * thick, -t * 0.039, z * width * ripple);
  }
  geo.computeVertexNormals();
  return geo;
}

interface DachshundSharedAssets {
  bodyGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  snoutGeo: THREE.BufferGeometry;
  earGeo: THREE.BufferGeometry;
  legGeo: THREE.BufferGeometry;
  pawGeo: THREE.BufferGeometry;
  tailCurvedGeo: THREE.BufferGeometry;
  tailUprightGeo: THREE.BufferGeometry;
  blackMat: THREE.MeshPhysicalMaterial;
  caramelMat: THREE.MeshPhysicalMaterial;
  tanMat: THREE.MeshPhysicalMaterial;
  glossBlackMat: THREE.MeshPhysicalMaterial;
  catchlightMat: THREE.MeshBasicMaterial;
  shadowTexture: THREE.Texture;
}

interface CrochetDachshundProps {
  variant: 'black-tan' | 'caramel';
  position: [number, number, number];
  rotationY: number;
  scale?: number;
  assets: DachshundSharedAssets;
}

/**
 * Palm-sized hand-crocheted amigurumi dachshund desk toy resting flush on y = 0,
 * facing local +Z (matching the two facing dachshunds in the user's photo).
 */
function CrochetDachshund({ variant, position, rotationY, scale = 1, assets }: CrochetDachshundProps) {
  const isBlackTan = variant === 'black-tan';
  const mainMat = isBlackTan ? assets.blackMat : assets.caramelMat;
  const pawMat = isBlackTan ? assets.tanMat : assets.caramelMat;
  const snoutMat = isBlackTan ? assets.tanMat : assets.caramelMat;
  const tailGeo = isBlackTan ? assets.tailCurvedGeo : assets.tailUprightGeo;
  const tailTipPos: [number, number, number] = isBlackTan
    ? [0, 0.064, -0.044]
    : [0, 0.067, -0.0385];

  const legCoords: [number, number][] = [
    [-0.013, 0.022],
    [0.013, 0.022],
    [-0.013, -0.024],
    [0.013, -0.024],
  ];

  return (
    <group
      name={`crochet-dachshund-${variant}`}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
    >
      {/* Soft radial contact shadow grounding all four tiny paws */}
      <mesh position={[-0.004, 0.0012, 0.002]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.088, 0.14]} />
        <meshBasicMaterial
          map={assets.shadowTexture}
          transparent
          opacity={0.42}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Four tiny stubby crocheted legs & rounded paws flush on y = 0 */}
      {legCoords.map(([lx, lz], i) => (
        <group key={i} position={[lx, 0, lz]}>
          <mesh
            geometry={assets.pawGeo}
            position={[0, 0.0052, 0.001]}
            material={pawMat}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={assets.legGeo}
            position={[0, 0.016, 0]}
            material={mainMat}
            castShadow
            receiveShadow
          />
        </group>
      ))}

      {/* Elongated plump crocheted sausage body */}
      <mesh
        geometry={assets.bodyGeo}
        position={[0, 0.0335, -0.001]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[0.96, 1.0, 0.94]}
        material={mainMat}
        castShadow
        receiveShadow
      />

      {/* Plump short crocheted chest/neck connecting body to head */}
      <mesh
        position={[0, 0.047, 0.027]}
        rotation={[0.14, 0, 0]}
        material={mainMat}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.0155, 0.0178, 0.024, 14]} />
      </mesh>

      {/* Rounded amigurumi head */}
      <mesh
        geometry={assets.headGeo}
        position={[0, 0.061, 0.029]}
        scale={[0.98, 0.94, 1.02]}
        material={mainMat}
        castShadow
        receiveShadow
      />

      {/* Tapered snout (tan lower/tip + black upper bridge on black-and-tan dog) */}
      <mesh
        geometry={assets.snoutGeo}
        position={[0, 0.0525, 0.037]}
        rotation={[Math.PI / 2 - 0.14, 0, 0]}
        scale={[0.96, 1, 0.92]}
        material={snoutMat}
        castShadow
        receiveShadow
      />
      {isBlackTan && (
        <mesh
          position={[0, 0.0598, 0.0485]}
          rotation={[0.18, 0, 0]}
          scale={[0.88, 0.56, 1.32]}
          material={assets.blackMat}
          castShadow
        >
          <sphereGeometry args={[0.0132, 14, 12]} />
        </mesh>
      )}

      {/* Glossy black button nose right at the snout tip */}
      <mesh
        position={[0, 0.057, 0.0665]}
        scale={[1.15, 0.88, 0.92]}
        material={assets.glossBlackMat}
      >
        <sphereGeometry args={[0.0052, 12, 10]} />
      </mesh>

      {/* Glossy black beaded safety eyes with crisp tiny white catchlights */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.0138, 0.064, 0.0475]}>
          <mesh material={assets.glossBlackMat}>
            <sphereGeometry args={[0.0046, 12, 10]} />
          </mesh>
          <mesh
            position={[side * 0.0014, 0.0016, 0.0038]}
            material={assets.catchlightMat}
          >
            <sphereGeometry args={[0.0014, 8, 8]} />
          </mesh>
        </group>
      ))}

      {/* Two plump floppy crocheted ears hanging gently down the cheeks */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          geometry={assets.earGeo}
          position={[side * 0.0225, 0.071, 0.024]}
          rotation={[0.06, side * 0.16, side * -0.24]}
          material={mainMat}
          castShadow
          receiveShadow
        />
      ))}

      {/* Cute upturned stubby crocheted tail with rounded tip */}
      <mesh geometry={tailGeo} material={mainMat} castShadow />
      <mesh position={tailTipPos} material={mainMat} castShadow>
        <sphereGeometry args={[0.0052, 10, 8]} />
      </mesh>
    </group>
  );
}

interface LeafPlacement {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
  color: string;
}

/**
 * Desk props resting flush on the oak tabletop:
 *   1. Small potted green plant (stoneware pot + instanced curved foliage)
 *   2. White ceramic mug (thick-walled lathe + curved tube handle + coffee)
 *   3. Minimalist notepad (backing board + stacked sheets + linen top binding)
 *   4. Pair of hand-crocheted amigurumi dachshunds (black-and-tan & caramel-brown)
 *      standing nose-to-nose in the open space beside the MacBook
 */
interface DeskPropsComponentProps {
  interactive?: boolean;
  onOpenNotes?: () => void;
  noteHoveredRef?: RefObject<boolean>;
}

export function DeskProps({
  interactive = false,
  onOpenNotes,
  noteHoveredRef,
}: DeskPropsComponentProps) {
  const { gl } = useThree();
  const leavesRef = useRef<THREE.InstancedMesh | null>(null);
  const notepadLiftRef = useRef<THREE.Group | null>(null);
  const notepadPageMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const notepadShadowMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const localHoveredRef = useRef(false);

  const setHovered = (hovered: boolean) => {
    localHoveredRef.current = hovered;
    if (noteHoveredRef) {
      (noteHoveredRef as { current: boolean }).current = hovered;
    }
    document.body.style.cursor = hovered && interactive ? 'pointer' : 'auto';
  };

  useEffect(() => {
    if (!interactive && localHoveredRef.current) {
      localHoveredRef.current = false;
      if (noteHoveredRef) {
        (noteHoveredRef as { current: boolean }).current = false;
      }
      document.body.style.cursor = 'auto';
    }
    return () => {
      if (localHoveredRef.current) {
        localHoveredRef.current = false;
        document.body.style.cursor = 'auto';
      }
    };
  }, [interactive, noteHoveredRef]);

  useFrame((_, delta) => {
    const hovered = Boolean(interactive && (localHoveredRef.current || noteHoveredRef?.current));
    const dt = Math.min(delta, 0.1);
    const k = 1 - Math.exp(-14 * dt);

    const group = notepadLiftRef.current;
    if (group) {
      const targetY = hovered ? 0.004 : 0;
      group.position.y += (targetY - group.position.y) * k;
    }
    const pageMat = notepadPageMatRef.current;
    if (pageMat) {
      const targetEmissive = hovered ? 0.09 : 0;
      pageMat.emissiveIntensity += (targetEmissive - pageMat.emissiveIntensity) * k;
    }
    const shadowMat = notepadShadowMatRef.current;
    if (shadowMat) {
      const targetOpacity = hovered ? 0.48 : 0.38;
      shadowMat.opacity += (targetOpacity - shadowMat.opacity) * k;
    }
  });

  const {
    potGeometry,
    leafGeometry,
    stemGeometries,
    mugBodyGeometry,
    mugHandleGeometry,
    notepadTexture,
    shadowTexture,
    dachshundAssets,
    crochetTextures,
  } = useMemo(() => {
    const ph = PROPS.plant.potHeight;
    const rTop = PROPS.plant.potTopRadius;
    const rBot = PROPS.plant.potBottomRadius;
    const potPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(rBot * 0.92, 0),
      new THREE.Vector2(rBot, 0.005),
      new THREE.Vector2(rTop, ph - 0.008),
      new THREE.Vector2(rTop + 0.002, ph - 0.002),
      new THREE.Vector2(rTop - 0.003, ph),
      new THREE.Vector2(rTop - 0.009, ph - 0.004),
      new THREE.Vector2(rTop - 0.011, ph - 0.024),
    ];
    const potGeo = new THREE.LatheGeometry(potPts, 32);
    potGeo.computeVertexNormals();

    const stemCurves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, ph - 0.02, 0),
        new THREE.Vector3(-0.008, ph + 0.035, 0.006),
        new THREE.Vector3(-0.014, ph + 0.088, 0.01),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.008, ph - 0.02, -0.005),
        new THREE.Vector3(0.022, ph + 0.028, -0.016),
        new THREE.Vector3(0.034, ph + 0.072, -0.024),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.01, ph - 0.02, -0.008),
        new THREE.Vector3(-0.024, ph + 0.025, -0.022),
        new THREE.Vector3(-0.036, ph + 0.06, -0.032),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.006, ph - 0.02, 0.012),
        new THREE.Vector3(0.018, ph + 0.024, 0.028),
        new THREE.Vector3(0.026, ph + 0.056, 0.042),
      ]),
    ];
    const stems = stemCurves.map((c) => new THREE.TubeGeometry(c, 10, 0.0032, 6, false));

    const mh = PROPS.mug.height;
    const mr = PROPS.mug.radius;
    const mugPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(mr * 0.84, 0),
      new THREE.Vector2(mr * 0.94, 0.005),
      new THREE.Vector2(mr, 0.016),
      new THREE.Vector2(mr, mh - 0.005),
      new THREE.Vector2(mr - 0.0022, mh),
      new THREE.Vector2(mr - 0.0052, mh - 0.0025),
      new THREE.Vector2(mr - 0.0062, mh - 0.012),
      new THREE.Vector2(mr - 0.0066, 0.012),
      new THREE.Vector2(0, 0.012),
    ];
    const mugGeo = new THREE.LatheGeometry(mugPts, 32);
    mugGeo.computeVertexNormals();

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(mr - 0.003, mh * 0.78, 0),
      new THREE.Vector3(mr + 0.022, mh * 0.78, 0),
      new THREE.Vector3(mr + 0.027, mh * 0.5, 0),
      new THREE.Vector3(mr + 0.02, mh * 0.24, 0),
      new THREE.Vector3(mr - 0.003, mh * 0.24, 0),
    ]);
    const handleGeo = new THREE.TubeGeometry(handleCurve, 20, 0.0052, 10, false);

    const contactShadow = createContactShadowTexture();

    // Shared crochet amigurumi dachshund assets (disposed on unmount)
    const blackTex = createCrochetTextures('#272a32', '#111317', '#444954', 3.5, 3.5);
    const caramelTex = createCrochetTextures('#b86c36', '#7a411a', '#db9055', 3.5, 3.5);
    const tanTex = createCrochetTextures('#b46630', '#773d18', '#d6884c', 2.4, 2.4);

    const makeYarnMat = (
      tex: ReturnType<typeof createCrochetTextures>,
      sheenColor: string,
      sheen: number,
    ) =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        map: tex.map,
        bumpMap: tex.bumpMap,
        bumpScale: 0.0032,
        roughness: 0.92,
        metalness: 0,
        sheen,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color(sheenColor),
        envMapIntensity: 0.26,
      });

    const tailCurvedGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.043, -0.036),
        new THREE.Vector3(0, 0.054, -0.041),
        new THREE.Vector3(0, 0.064, -0.044),
      ]),
      10,
      0.0052,
      8,
      false,
    );
    const tailUprightGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.043, -0.036),
        new THREE.Vector3(0, 0.055, -0.038),
        new THREE.Vector3(0, 0.067, -0.0385),
      ]),
      10,
      0.0052,
      8,
      false,
    );

    const sharedDogs: DachshundSharedAssets = {
      bodyGeo: new THREE.CapsuleGeometry(0.0195, 0.046, 8, 18),
      headGeo: new THREE.SphereGeometry(0.0235, 18, 16),
      snoutGeo: createSnoutGeometry(),
      earGeo: createFloppyEarGeometry(),
      legGeo: new THREE.CylinderGeometry(0.0082, 0.0076, 0.014, 12),
      pawGeo: new THREE.CylinderGeometry(0.0076, 0.0082, 0.0104, 12),
      tailCurvedGeo,
      tailUprightGeo,
      blackMat: makeYarnMat(blackTex, '#6d7380', 0.74),
      caramelMat: makeYarnMat(caramelTex, '#ecb280', 0.65),
      tanMat: makeYarnMat(tanTex, '#e8a876', 0.65),
      glossBlackMat: new THREE.MeshPhysicalMaterial({
        color: '#0b0c0f',
        roughness: 0.1,
        metalness: 0.04,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
      }),
      catchlightMat: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      shadowTexture: contactShadow,
    };

    return {
      potGeometry: potGeo,
      leafGeometry: createLeafGeometry(),
      stemGeometries: stems,
      mugBodyGeometry: mugGeo,
      mugHandleGeometry: handleGeo,
      notepadTexture: createNotepadPageTexture(gl.capabilities.getMaxAnisotropy()),
      shadowTexture: contactShadow,
      dachshundAssets: sharedDogs,
      crochetTextures: [blackTex, caramelTex, tanTex],
    };
  }, [gl]);

  const leafPlacements = useMemo<LeafPlacement[]>(() => {
    const ph = PROPS.plant.potHeight;
    const greens = ['#3f6243', '#496e4c', '#355439', '#537a55', '#426646'];
    const items: LeafPlacement[] = [];
    const goldenAngle = 2.3999632;
    const count = 24;

    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const angle = i * goldenAngle;
      const radius = (1 - t * 0.72) * 0.032;
      const y = ph + 0.004 + t * 0.088;
      const pitch = -0.08 - t * 0.85 + Math.sin(i * 1.7) * 0.14;
      const roll = Math.cos(i * 2.3) * 0.22;
      const scale = (1.1 - t * 0.42) * (0.9 + ((i * 37) % 10) * 0.02);
      items.push({
        pos: [Math.cos(angle) * radius, y, Math.sin(angle) * radius],
        rot: [pitch, -angle + Math.PI / 2, roll],
        scale,
        color: greens[i % greens.length],
      });
    }
    return items;
  }, []);

  useEffect(() => {
    const mesh = leavesRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    leafPlacements.forEach((lp, i) => {
      dummy.position.set(lp.pos[0], lp.pos[1], lp.pos[2]);
      dummy.rotation.set(lp.rot[0], lp.rot[1], lp.rot[2]);
      dummy.scale.setScalar(lp.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(lp.color);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [leafPlacements]);

  useEffect(() => {
    return () => {
      potGeometry.dispose();
      leafGeometry.dispose();
      stemGeometries.forEach((g) => g.dispose());
      mugBodyGeometry.dispose();
      mugHandleGeometry.dispose();
      notepadTexture.dispose();
      shadowTexture.dispose();
      dachshundAssets.bodyGeo.dispose();
      dachshundAssets.headGeo.dispose();
      dachshundAssets.snoutGeo.dispose();
      dachshundAssets.earGeo.dispose();
      dachshundAssets.legGeo.dispose();
      dachshundAssets.pawGeo.dispose();
      dachshundAssets.tailCurvedGeo.dispose();
      dachshundAssets.tailUprightGeo.dispose();
      dachshundAssets.blackMat.dispose();
      dachshundAssets.caramelMat.dispose();
      dachshundAssets.tanMat.dispose();
      dachshundAssets.glossBlackMat.dispose();
      dachshundAssets.catchlightMat.dispose();
      crochetTextures.forEach((t) => t.dispose());
    };
  }, [
    potGeometry,
    leafGeometry,
    stemGeometries,
    mugBodyGeometry,
    mugHandleGeometry,
    notepadTexture,
    shadowTexture,
    dachshundAssets,
    crochetTextures,
  ]);

  return (
    <group name="desk-props">
      {/* 1. Small potted green plant */}
      <group position={[PROPS.plant.x, DESK.topY, PROPS.plant.z]}>
        <mesh position={[-0.012, 0.0012, -0.008]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.24, 0.24]} />
          <meshBasicMaterial
            map={shadowTexture}
            transparent
            opacity={0.45}
            depthWrite={false}
          />
        </mesh>

        <mesh geometry={potGeometry} castShadow receiveShadow>
          <meshStandardMaterial
            color="#eceae4"
            roughness={0.72}
            metalness={0}
            envMapIntensity={0.45}
          />
        </mesh>

        <mesh position={[0, PROPS.plant.potHeight - 0.016, 0]} receiveShadow>
          <cylinderGeometry
            args={[PROPS.plant.potTopRadius - 0.01, PROPS.plant.potTopRadius - 0.012, 0.012, 24]}
          />
          <meshStandardMaterial color="#2f261e" roughness={0.96} metalness={0} />
        </mesh>

        {stemGeometries.map((geo, idx) => (
          <mesh key={idx} geometry={geo} castShadow>
            <meshStandardMaterial color="#3c4f37" roughness={0.85} metalness={0} />
          </mesh>
        ))}

        <instancedMesh
          ref={leavesRef}
          args={[leafGeometry, undefined, leafPlacements.length]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color="#ffffff"
            roughness={0.44}
            metalness={0}
            side={THREE.DoubleSide}
            envMapIntensity={0.45}
          />
        </instancedMesh>
      </group>

      {/* 2. White ceramic mug */}
      <group
        position={[PROPS.mug.x, DESK.topY, PROPS.mug.z]}
        rotation={[0, PROPS.mug.rotationY, 0]}
      >
        <mesh position={[-0.01, 0.0012, -0.006]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.17, 0.17]} />
          <meshBasicMaterial
            map={shadowTexture}
            transparent
            opacity={0.42}
            depthWrite={false}
          />
        </mesh>

        <mesh geometry={mugBodyGeometry} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#f5f4f0"
            roughness={0.18}
            metalness={0}
            clearcoat={0.82}
            clearcoatRoughness={0.12}
            envMapIntensity={0.75}
          />
        </mesh>

        <mesh geometry={mugHandleGeometry} castShadow>
          <meshPhysicalMaterial
            color="#f5f4f0"
            roughness={0.18}
            metalness={0}
            clearcoat={0.82}
            clearcoatRoughness={0.12}
            envMapIntensity={0.75}
          />
        </mesh>

        <mesh position={[0, PROPS.mug.height - 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[PROPS.mug.radius - 0.0065, 24]} />
          <meshPhysicalMaterial
            color="#2b1b12"
            roughness={0.12}
            metalness={0}
            clearcoat={0.9}
          />
        </mesh>
      </group>

      {/* 3. Clickable "REVIEW" notepad with subtle floating pen indicator */}
      <group
        name="review-notepad"
        position={[PROPS.notepad.x, DESK.topY, PROPS.notepad.z]}
        rotation={[0, PROPS.notepad.rotationY, 0]}
      >
        <mesh position={[-0.01, 0.0012, -0.006]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[PROPS.notepad.width + 0.09, PROPS.notepad.length + 0.09]} />
          <meshBasicMaterial
            ref={notepadShadowMatRef}
            map={shadowTexture}
            transparent
            opacity={0.38}
            depthWrite={false}
          />
        </mesh>

        <group ref={notepadLiftRef}>
          <mesh position={[0, 0.0014, 0]} castShadow receiveShadow>
            <boxGeometry args={[PROPS.notepad.width, 0.0028, PROPS.notepad.length]} />
            <meshStandardMaterial color="#2a2d33" roughness={0.88} metalness={0} />
          </mesh>

          <mesh position={[0, 0.0028 + 0.005, 0.0005]} castShadow receiveShadow>
            <boxGeometry
              args={[PROPS.notepad.width - 0.003, 0.01, PROPS.notepad.length - 0.003]}
            />
            <meshStandardMaterial color="#f2f1ec" roughness={0.92} metalness={0} />
          </mesh>

          <mesh
            position={[0, 0.0131, 0.0005]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry
              args={[PROPS.notepad.width - 0.0035, PROPS.notepad.length - 0.0035]}
            />
            <meshStandardMaterial
              ref={notepadPageMatRef}
              map={notepadTexture}
              emissive="#faf9f5"
              emissiveIntensity={0}
              roughness={0.88}
              metalness={0}
            />
          </mesh>

          <mesh position={[0, 0.0074, -PROPS.notepad.length / 2 + 0.009]} castShadow>
            <boxGeometry args={[PROPS.notepad.width + 0.0006, 0.0124, 0.018]} />
            <meshStandardMaterial color="#1d1f24" roughness={0.82} metalness={0.05} />
          </mesh>
        </group>

        {/* Invisible hitbox for comfortable clicking without crowding neighboring props */}
        <mesh
          position={[0, 0.044, 0]}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => {
            if (!interactive) return;
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            if (!interactive) return;
            e.stopPropagation();
            if (e.delta > 6) return;
            onOpenNotes?.();
          }}
        >
          <boxGeometry args={[PROPS.notepad.width + 0.055, 0.088, PROPS.notepad.length + 0.055]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      </group>

      {/* 4. Pair of hand-crocheted amigurumi dachshunds facing nose-to-nose beside the MacBook */}
      <CrochetDachshund
        variant="black-tan"
        position={[0.35, DESK.topY, -0.19]}
        rotationY={2.37}
        scale={1.08}
        assets={dachshundAssets}
      />
      <CrochetDachshund
        variant="caramel"
        position={[0.47, DESK.topY, -0.32]}
        rotationY={-0.77}
        scale={1.08}
        assets={dachshundAssets}
      />
    </group>
  );
}
