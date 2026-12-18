import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DESK, FLOOR_Y } from '../dimensions';
import { createWoodGrainTexture } from '../cafeTextures';

/**
 * Minimal Scandinavian light-oak desk with clean beveled lines, recessed
 * structural apron, gently splayed tapered oak legs, and matte-black floor
 * glides resting flush at y = 0.
 */
export function Desk() {
  const { gl } = useThree();
  const { topGeometry, legLength, oakTexture } = useMemo(() => {
    const r = 0.022;
    const hw = DESK.width / 2 - r;
    const hd = DESK.depth / 2 - r;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hd - r);
    shape.lineTo(hw, -hd - r);
    shape.quadraticCurveTo(hw + r, -hd - r, hw + r, -hd);
    shape.lineTo(hw + r, hd);
    shape.quadraticCurveTo(hw + r, hd + r, hw, hd + r);
    shape.lineTo(-hw, hd + r);
    shape.quadraticCurveTo(-hw - r, hd + r, -hw - r, hd);
    shape.lineTo(-hw - r, -hd);
    shape.quadraticCurveTo(-hw - r, -hd - r, -hw, -hd - r);

    const bevel = 0.003;
    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: DESK.topThickness - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 10,
    });
    // Orient extrusion vertically so top sits cleanly at local y = DESK.topThickness / 2
    extrude.rotateX(-Math.PI / 2);
    extrude.center();
    extrude.computeVertexNormals();

    const undersideY = DESK.topY - DESK.topThickness;
    const splayX = 0.024;
    const splayZ = 0.018;
    const glideH = 0.006;
    const verticalSpan = undersideY - FLOOR_Y - glideH;
    const len = Math.hypot(verticalSpan, splayX, splayZ);

    const oakTex = createWoodGrainTexture('oak', 0.85, 0.85, gl.capabilities.getMaxAnisotropy());
    return { topGeometry: extrude, legLength: len, oakTexture: oakTex };
  }, [gl]);

  useEffect(() => {
    return () => {
      topGeometry.dispose();
      oakTexture.dispose();
    };
  }, [topGeometry, oakTexture]);

  const undersideY = DESK.topY - DESK.topThickness;
  const glideH = 0.006;
  const splayX = 0.024;
  const splayZ = 0.018;
  const verticalSpan = undersideY - FLOOR_Y - glideH;
  const tiltZ = Math.atan2(splayX, verticalSpan);
  const tiltX = Math.atan2(splayZ, verticalSpan);

  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  return (
    <group name="minimal-desk" position={[0, 0, DESK.centerZ]}>
      {/* Beveled light oak tabletop */}
      <mesh
        geometry={topGeometry}
        position={[0, DESK.topY - DESK.topThickness / 2, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#ffffff"
          map={oakTexture}
          roughness={0.54}
          metalness={0}
          envMapIntensity={0.38}
        />
      </mesh>

      {/* Recessed slim structural apron frame */}
      <mesh
        position={[0, undersideY - DESK.apronHeight / 2 + 0.002, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry
          args={[DESK.legInsetX * 2 + 0.01, DESK.apronHeight, DESK.legInsetZ * 2 + 0.01]}
        />
        <meshStandardMaterial
          color="#c2a276"
          roughness={0.68}
          metalness={0}
          envMapIntensity={0.3}
        />
      </mesh>

      {/* Four gently splayed tapered oak legs + matte-black steel brackets & glides */}
      {corners.map(([sx, sz], idx) => {
        const topX = sx * DESK.legInsetX;
        const topZ = sz * DESK.legInsetZ;
        const botX = topX + sx * splayX;
        const botZ = topZ + sz * splayZ;
        const midX = (topX + botX) / 2;
        const midZ = (topZ + botZ) / 2;
        const midY = FLOOR_Y + glideH + verticalSpan / 2;

        return (
          <group key={idx}>
            {/* Upper matte-black mounting collar */}
            <mesh position={[topX, undersideY - 0.01, topZ]} castShadow>
              <cylinderGeometry args={[DESK.legTopRadius + 0.004, DESK.legTopRadius + 0.002, 0.02, 20]} />
              <meshStandardMaterial color="#23252a" roughness={0.45} metalness={0.4} />
            </mesh>

            {/* Tapered light oak leg */}
            <mesh
              position={[midX, midY, midZ]}
              rotation={[-sz * tiltX, 0, sx * tiltZ]}
              castShadow
              receiveShadow
            >
              <cylinderGeometry args={[DESK.legTopRadius, DESK.legBottomRadius, legLength, 24]} />
              <meshStandardMaterial
                color="#caa97e"
                roughness={0.58}
                metalness={0}
                envMapIntensity={0.32}
              />
            </mesh>

            {/* Matte-black felt floor glide resting flush at y = 0 */}
            <mesh position={[botX, FLOOR_Y + glideH / 2, botZ]} castShadow receiveShadow>
              <cylinderGeometry args={[DESK.legBottomRadius, DESK.legBottomRadius * 0.96, glideH, 20]} />
              <meshStandardMaterial color="#1f2126" roughness={0.85} metalness={0.05} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
