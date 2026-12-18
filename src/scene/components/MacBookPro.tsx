import { useEffect, useMemo, useRef, useState } from 'react';
import { type ThreeEvent, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DESK, MACBOOK, MACBOOK_DERIVED } from '../dimensions';
import {
  createContactShadowTexture,
  createMacBookScreenTexture,
  createScreenGlowTexture,
} from '../proceduralTextures';

interface MacBookProProps {
  interactive: boolean;
  onOpen: () => void;
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const r = Math.min(radius, width / 2, height / 2);
  const hw = width / 2 - r;
  const hh = height / 2 - r;
  const s = new THREE.Shape();
  s.moveTo(-hw, -hh - r);
  s.lineTo(hw, -hh - r);
  s.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  s.lineTo(hw + r, hh);
  s.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  s.lineTo(-hw, hh + r);
  s.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  s.lineTo(-hw - r, -hh);
  s.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);
  return s;
}

interface KeycapSpec {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** Builds a clean ANSI MacBook Pro keyboard layout (72 chiclet keys). */
function buildKeycapSpecs(): KeycapSpec[] {
  const specs: KeycapSpec[] = [];
  const deckW = 0.278;
  const deckD = 0.112;
  const gap = 0.0026;
  const rows: number[][] = [
    // Function row
    [1.4, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.1],
    // Number row
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.65],
    // QWERTY
    [1.65, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    // ASDF
    [1.9, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.8],
    // ZXCV
    [2.35, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.35],
    // Bottom modifiers + spacebar + arrows
    [1.1, 1.1, 1.1, 1.35, 5.2, 1.35, 1.1, 1, 1, 1],
  ];

  const rowWeights = [0.72, 1, 1, 1, 1, 1.05];
  const totalRowWeight = rowWeights.reduce((a, b) => a + b, 0);
  const availD = deckD - gap * (rows.length - 1);
  let curZ = -deckD / 2;

  rows.forEach((row, rIdx) => {
    const rowH = (rowWeights[rIdx] / totalRowWeight) * availD;
    const sumW = row.reduce((a, b) => a + b, 0);
    const availW = deckW - gap * (row.length - 1);
    let curX = -deckW / 2;
    row.forEach((units) => {
      const kw = (units / sumW) * availW;
      specs.push({
        x: curX + kw / 2,
        z: curZ + rowH / 2,
        w: kw,
        d: rowH,
      });
      curX += kw + gap;
    });
    curZ += rowH + gap;
  });

  return specs;
}

/**
 * Slim Space Grey MacBook Pro opened to exactly 110 degrees, featuring a
 * beveled anodized unibody chassis, instanced chiclet keycaps, glass Force
 * Touch trackpad, tiny top camera notch, and a glowing portfolio preview screen.
 */
export function MacBookPro({ interactive, onOpen }: MacBookProProps) {
  const { gl } = useThree();
  const [hovered, setHovered] = useState(false);
  const keysRef = useRef<THREE.InstancedMesh | null>(null);

  const keySpecs = useMemo(() => buildKeycapSpecs(), []);

  const {
    baseGeometry,
    lidGeometry,
    screenTexture,
    glowTexture,
    shadowTexture,
  } = useMemo(() => {
    const bevel = 0.0018;
    const baseShape = createRoundedRectShape(MACBOOK.width - bevel * 2, MACBOOK.depth - bevel * 2, 0.014);
    const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
      depth: MACBOOK.baseHeight - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 10,
    });
    baseGeo.rotateX(-Math.PI / 2);
    baseGeo.center();
    baseGeo.computeVertexNormals();

    const lidBevel = 0.0012;
    const lidShape = createRoundedRectShape(
      MACBOOK.width - lidBevel * 2,
      MACBOOK.lidHeight - lidBevel * 2,
      0.014,
    );
    const lidGeo = new THREE.ExtrudeGeometry(lidShape, {
      depth: MACBOOK.lidThickness - lidBevel * 2,
      bevelEnabled: true,
      bevelThickness: lidBevel,
      bevelSize: lidBevel,
      bevelSegments: 2,
      curveSegments: 10,
    });
    lidGeo.center();
    // Shift lid so its bottom edge pivots cleanly at y = 0 (the hinge)
    lidGeo.translate(0, MACBOOK.lidHeight / 2, 0);
    lidGeo.computeVertexNormals();

    return {
      baseGeometry: baseGeo,
      lidGeometry: lidGeo,
      screenTexture: createMacBookScreenTexture(gl.capabilities.getMaxAnisotropy()),
      glowTexture: createScreenGlowTexture(),
      shadowTexture: createContactShadowTexture(),
    };
  }, [gl]);

  // Populate instanced chiclet keycaps once
  useEffect(() => {
    const mesh = keysRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    keySpecs.forEach((k, i) => {
      dummy.position.set(k.x, 0, k.z);
      dummy.scale.set(k.w, 1, k.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [keySpecs]);

  // Manage pointer cursor on hover when interactive
  useEffect(() => {
    if (!interactive && hovered) {
      setHovered(false);
    }
  }, [interactive, hovered]);

  useEffect(() => {
    if (!interactive || !hovered) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [interactive, hovered]);

  // Dispose owned GPU resources
  useEffect(() => {
    return () => {
      baseGeometry.dispose();
      lidGeometry.dispose();
      screenTexture.dispose();
      glowTexture.dispose();
      shadowTexture.dispose();
    };
  }, [baseGeometry, lidGeometry, screenTexture, glowTexture, shadowTexture]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive) return;
    e.stopPropagation();
    // Ignore pointer releases after dragging to orbit
    if (e.delta > 6) return;
    onOpen();
  };

  const footOffsets: [number, number][] = [
    [-MACBOOK.width / 2 + 0.032, -MACBOOK.depth / 2 + 0.028],
    [MACBOOK.width / 2 - 0.032, -MACBOOK.depth / 2 + 0.028],
    [-MACBOOK.width / 2 + 0.032, MACBOOK.depth / 2 - 0.028],
    [MACBOOK.width / 2 - 0.032, MACBOOK.depth / 2 - 0.028],
  ];

  const keyboardCenterZ = -0.024;
  const localHingeZ = -MACBOOK.depth / 2 + 0.006;
  const localHingeY = MACBOOK.footHeight + MACBOOK.baseHeight;

  return (
    <group
      name="macbook-pro"
      position={[MACBOOK.centerX, DESK.topY, MACBOOK.centerZ]}
    >
      {/* Soft grounded desk contact shadow */}
      <mesh position={[-0.015, 0.0012, -0.008]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[MACBOOK.width + 0.14, MACBOOK.depth + 0.14]} />
        <meshBasicMaterial
          map={shadowTexture}
          transparent
          opacity={0.46}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Four low-profile dark rubber feet resting flush on the oak tabletop */}
      {footOffsets.map(([fx, fz], i) => (
        <mesh key={i} position={[fx, MACBOOK.footHeight / 2, fz]}>
          <cylinderGeometry args={[0.011, 0.012, MACBOOK.footHeight, 14]} />
          <meshStandardMaterial color="#151619" roughness={0.9} metalness={0} />
        </mesh>
      ))}

      {/* Slim anodized Space Grey unibody base */}
      <mesh
        geometry={baseGeometry}
        position={[0, MACBOOK.footHeight + MACBOOK.baseHeight / 2, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#464a52"
          metalness={0.84}
          roughness={0.28}
          envMapIntensity={0.95}
        />
      </mesh>

      {/* Recessed matte-black anodized keyboard well */}
      <mesh position={[0, localHingeY + 0.0002, keyboardCenterZ]} receiveShadow>
        <boxGeometry args={[0.288, 0.0006, 0.12]} />
        <meshStandardMaterial color="#16181c" roughness={0.78} metalness={0.15} />
      </mesh>

      {/* Instanced chiclet keycaps (single draw call) */}
      <instancedMesh
        ref={keysRef}
        args={[undefined, undefined, keySpecs.length]}
        position={[0, localHingeY + 0.0012, keyboardCenterZ]}
        castShadow
      >
        <boxGeometry args={[1, 0.0018, 1]} />
        <meshStandardMaterial color="#1d1f24" roughness={0.62} metalness={0.08} />
      </instancedMesh>

      {/* Subtle speaker grille recesses left and right of keyboard */}
      {[-0.16, 0.16].map((sx, i) => (
        <mesh key={i} position={[sx, localHingeY + 0.0002, keyboardCenterZ]}>
          <boxGeometry args={[0.016, 0.0004, 0.11]} />
          <meshStandardMaterial color="#2f3238" roughness={0.75} metalness={0.5} />
        </mesh>
      ))}

      {/* Glass Force Touch trackpad */}
      <mesh position={[0, localHingeY + 0.00025, 0.074]}>
        <boxGeometry args={[0.132, 0.0004, 0.078]} />
        <meshPhysicalMaterial
          color="#3f434a"
          roughness={0.16}
          metalness={0.65}
          clearcoat={0.5}
          envMapIntensity={0.8}
        />
      </mesh>

      {/* Subtle front thumb-notch cutout */}
      <mesh position={[0, localHingeY - 0.0016, MACBOOK.depth / 2 - 0.001]}>
        <boxGeometry args={[0.056, 0.0028, 0.004]} />
        <meshStandardMaterial color="#2a2d33" roughness={0.5} metalness={0.7} />
      </mesh>

      {/* Matte-black rear clutch hinge */}
      <mesh
        position={[0, localHingeY + 0.0018, localHingeZ + 0.001]}
        rotation={[0, 0, Math.PI / 2]}
      >
        <cylinderGeometry args={[0.0036, 0.0036, 0.24, 14]} />
        <meshStandardMaterial color="#18191d" roughness={0.55} metalness={0.3} />
      </mesh>

      {/* Hinged lid opened to exactly 110 degrees (tilted -20 deg from vertical) */}
      <group
        position={[0, localHingeY, localHingeZ]}
        rotation={[MACBOOK_DERIVED.lidTiltRad, 0, 0]}
      >
        {/* Space Grey aluminum display enclosure */}
        <mesh geometry={lidGeometry} castShadow receiveShadow>
          <meshStandardMaterial
            color="#464a52"
            metalness={0.86}
            roughness={0.25}
            envMapIntensity={1.0}
          />
        </mesh>

        {/* Glossy matte-black front glass bezel */}
        <mesh position={[0, MACBOOK.lidHeight / 2, MACBOOK.lidThickness / 2 + 0.0002]}>
          <planeGeometry args={[MACBOOK.width - 0.004, MACBOOK.lidHeight - 0.004]} />
          <meshPhysicalMaterial
            color="#0e0f12"
            roughness={0.14}
            metalness={0.1}
            clearcoat={0.85}
          />
        </mesh>

        {/* Glowing active Liquid Retina portfolio preview display */}
        <mesh
          position={[
            0,
            MACBOOK_DERIVED.screenLocalCenterY,
            MACBOOK.lidThickness / 2 + 0.0006,
          ]}
        >
          <planeGeometry
            args={[MACBOOK_DERIVED.screenWidth, MACBOOK_DERIVED.screenHeight]}
          />
          <meshStandardMaterial
            color="#000000"
            emissive="#ffffff"
            emissiveMap={screenTexture}
            emissiveIntensity={hovered && interactive ? 0.96 : 0.85}
            roughness={1}
            metalness={0}
            envMapIntensity={0}
            toneMapped={false}
          />
        </mesh>

        {/* Signature slim centered camera notch */}
        <mesh
          position={[
            0,
            MACBOOK.lidHeight - MACBOOK.bezelTop - 0.0032,
            MACBOOK.lidThickness / 2 + 0.0009,
          ]}
        >
          <planeGeometry args={[0.044, 0.0072]} />
          <meshBasicMaterial color="#0b0c0e" />
        </mesh>

        {/* Subtle luminous screen halo visible on all devices (enhances hover feedback) */}
        <mesh
          position={[
            0,
            MACBOOK_DERIVED.screenLocalCenterY,
            MACBOOK.lidThickness / 2 + 0.0014,
          ]}
          renderOrder={5}
        >
          <planeGeometry
            args={[MACBOOK_DERIVED.screenWidth + 0.1, MACBOOK_DERIVED.screenHeight + 0.08]}
          />
          <meshBasicMaterial
            map={glowTexture}
            transparent
            opacity={hovered && interactive ? 0.14 : 0.05}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Generous invisible interaction hitbox for easy clicking without clutter */}
      <mesh
        position={[0, 0.125, -0.025]}
        onPointerOver={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onClick={handleClick}
      >
        <boxGeometry args={[MACBOOK.width + 0.08, 0.28, MACBOOK.depth + 0.16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}
