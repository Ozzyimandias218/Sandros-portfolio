import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AVATAR, FLOOR_Y } from '../dimensions';
import { sampleTypingState, solveTwoBoneIK } from '../avatarKinematics';
import type { Vec3Tuple } from '../cameraMath';
import { createContactShadowTexture } from '../proceduralTextures';
import {
  HEAD_EAR_SHADOW_HEX,
  HEAD_SKIN_HEX,
  createAvatarHeadAssets,
} from '../avatarHead';
import {
  createJeanLegTextures,
  createJeanPelvisTextures,
  createStoneIslandBadgeTextures,
  createTeeJerseyTextures,
  createTeeRibTextures,
  createTeeSleeveTextures,
  createTeeTorsoTextures,
} from '../avatarOutfitTextures';
import {
  TEE_BADGE_ARM_T,
  TEE_SLEEVE_END_T,
  createCrewneckCollarGeometry,
  createForearmSkinGeometry,
  createSeatedJeanLegGeometry,
  createSeatedJeanPelvisGeometry,
  createSkinnedTeeTorso,
  createStoneIslandBadgeGeometry,
  createTeeSleeveGeometry,
} from '../avatarClothingGeometry';
import { RockrunnerSneaker, createRockrunnerAssets } from './RockrunnerSneaker';

interface ProceduralAvatarProps {
  reducedMotion: boolean;
}

// Reusable scratch math objects so the render loop allocates zero garbage
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3(1, 0, 0);
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _badgeUp = new THREE.Vector3();
const _badgeOut = new THREE.Vector3();
const _badgeRight = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _shoulderWorld = new THREE.Vector3();

/** Orients a unit-height Y-axis mesh/group cleanly between world points a and b. */
function placeSegment(
  obj: THREE.Object3D | null,
  a: Vec3Tuple,
  b: Vec3Tuple,
  tStart = 0,
  tEnd = 1,
): void {
  if (!obj) return;
  _vA.set(
    a[0] + (b[0] - a[0]) * tStart,
    a[1] + (b[1] - a[1]) * tStart,
    a[2] + (b[2] - a[2]) * tStart,
  );
  _vB.set(
    a[0] + (b[0] - a[0]) * tEnd,
    a[1] + (b[1] - a[1]) * tEnd,
    a[2] + (b[2] - a[2]) * tEnd,
  );
  _dir.subVectors(_vB, _vA);
  const len = _dir.length();
  if (len < 1e-5) return;
  _mid.addVectors(_vA, _vB).multiplyScalar(0.5);
  obj.position.copy(_mid);
  obj.scale.set(1, len, 1);
  _dir.divideScalar(len);
  _quat.setFromUnitVectors(_up, _dir);
  obj.quaternion.copy(_quat);
}



/**
 * Stylized clay-render procedural 3D avatar of Aleksandre Shanidze:
 *   - Short dark brown/black buzz cut, dark brown eyes, thick dark eyebrows,
 *     fair skin, rounded face, light friendly smile
 *   - Relaxed-fit Stone Island Spring - Summer 2026 pale ice-grey combed-cotton
 *     crewneck t-shirt with distressed slate-grey compass back graphic, caption
 *     text, 1×1 ribbed crewneck band, discreet left-chest micro-compass, and the
 *     curved embroidered black/yellow/teal felt badge buttoned on the right sleeve
 *   - Tailored slim-straight dark-indigo Levi's 511 jeans sculpted as continuous
 *     smooth seated legs resting flush on the woven rattan chair
 *   - 1:1 sculpted Valentino Garavani Rockrunner camouflage low-top sneakers
 *   - Genuine SkinnedMesh spine + analytical 2-bone IK arms + 10 animated
 *     typing fingers + subtle head/shoulder motion + periodic eye blink
 */
export function ProceduralAvatar({ reducedMotion }: ProceduralAvatarProps) {
  const rootRef = useRef<THREE.Group | null>(null);
  const headRigRef = useRef<THREE.Group | null>(null);
  const collarRigRef = useRef<THREE.Group | null>(null);
  const leftEyelidRef = useRef<THREE.Mesh | null>(null);
  const rightEyelidRef = useRef<THREE.Mesh | null>(null);

  // Left & right relaxed short-sleeve tee + natural bare arm IK mesh refs
  const lSleeveRef = useRef<THREE.Mesh | null>(null);
  const lUpperSkinRef = useRef<THREE.Mesh | null>(null);
  const lElbowRef = useRef<THREE.Mesh | null>(null);
  const lForearmRef = useRef<THREE.Mesh | null>(null);
  const lHandRef = useRef<THREE.Group | null>(null);
  const lFingerRefs = useRef<(THREE.Group | null)[]>([null, null, null, null, null]);

  const rSleeveRef = useRef<THREE.Mesh | null>(null);
  const rBadgeRef = useRef<THREE.Group | null>(null);
  const rUpperSkinRef = useRef<THREE.Mesh | null>(null);
  const rElbowRef = useRef<THREE.Mesh | null>(null);
  const rForearmRef = useRef<THREE.Mesh | null>(null);
  const rHandRef = useRef<THREE.Group | null>(null);
  const rFingerRefs = useRef<(THREE.Group | null)[]>([null, null, null, null, null]);

  const elapsedRef = useRef(0);
  const { gl } = useThree();

  const assets = useMemo(() => {
    const aniso = gl.capabilities.getMaxAnisotropy();
    const teeTorsoTex = createTeeTorsoTextures(aniso);
    const teeSleeveTex = createTeeSleeveTextures(aniso);
    const teeJerseyTex = createTeeJerseyTextures(2.4, 2.0, aniso);
    const teeRibTex = createTeeRibTextures(18, aniso);
    const badgeTex = createStoneIslandBadgeTextures(aniso);
    const jeanLegTex = createJeanLegTextures(aniso);
    const jeanPelvisTex = createJeanPelvisTextures(aniso);
    const head = createAvatarHeadAssets(aniso);
    const shadowTex = createContactShadowTexture();

    const makeCottonMat = (tex: ReturnType<typeof createTeeJerseyTextures>, doubleSide = false) =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        map: tex.map,
        bumpMap: tex.bumpMap,
        bumpScale: 0.0010,
        roughness: 0.92,
        metalness: 0,
        sheen: 0.24,
        sheenRoughness: 0.85,
        sheenColor: new THREE.Color('#dfe3ea'),
        envMapIntensity: 0.20,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });

    const teeTorsoMat = makeCottonMat(teeTorsoTex, false);
    const teeSleeveMat = makeCottonMat(teeSleeveTex, true);
    const teeCapMat = makeCottonMat(teeJerseyTex, false);
    const teeCollarMat = makeCottonMat(teeRibTex, true);
    const badgeFrontMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: badgeTex.map,
      bumpMap: badgeTex.bumpMap,
      bumpScale: 0.0018,
      roughnessMap: badgeTex.roughnessMap,
      roughness: 1,
      metalness: 0.04,
      envMapIntensity: 0.42,
    });
    const badgeEdgeMat = new THREE.MeshStandardMaterial({
      color: '#17191d',
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.22,
    });
    const badgeButtonMat = new THREE.MeshStandardMaterial({
      color: '#14161a',
      roughness: 0.42,
      metalness: 0.16,
      envMapIntensity: 0.55,
    });

    const makeDenimMat = (tex: ReturnType<typeof createJeanLegTextures>) =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        map: tex.map,
        bumpMap: tex.bumpMap,
        bumpScale: 0.0014,
        roughness: 0.93,
        metalness: 0,
        sheen: 0.18,
        sheenRoughness: 0.88,
        sheenColor: new THREE.Color('#5a6d82'),
        envMapIntensity: 0.18,
      });
    const jeanLegMat = makeDenimMat(jeanLegTex);
    const jeanPelvisMat = makeDenimMat(jeanPelvisTex);

    const torso = createSkinnedTeeTorso(teeTorsoMat);
    const crewneckGeo = createCrewneckCollarGeometry();
    const teeSleeveGeo = createTeeSleeveGeometry();
    const stoneBadge = createStoneIslandBadgeGeometry();
    const forearmSkinGeo = createForearmSkinGeometry();
    const rockrunner = createRockrunnerAssets(aniso);

    // Solve static seated leg IK once to anchor the continuous organic lofted jeans legs
    const [px, py, pz] = AVATAR.pelvis;
    const lHip: Vec3Tuple = [px - AVATAR.hipHalfWidth, py - 0.01, pz - 0.015];
    const rHip: Vec3Tuple = [px + AVATAR.hipHalfWidth, py - 0.01, pz - 0.015];
    const lAnkle: Vec3Tuple = [...AVATAR.leftAnkle];
    const rAnkle: Vec3Tuple = [...AVATAR.rightAnkle];
    const lLeg = solveTwoBoneIK(lHip, lAnkle, [-0.14, 0.22, -1], AVATAR.thighLength, AVATAR.shinLength);
    const rLeg = solveTwoBoneIK(rHip, rAnkle, [0.14, 0.22, -1], AVATAR.thighLength, AVATAR.shinLength);

    const jeanPelvisGeo = createSeatedJeanPelvisGeometry();
    const jeanLeftLegGeo = createSeatedJeanLegGeometry('left', lHip, lLeg.joint, lLeg.end);
    const jeanRightLegGeo = createSeatedJeanLegGeometry('right', rHip, rLeg.joint, rLeg.end);

    const skinMat = new THREE.MeshPhysicalMaterial({
      color: HEAD_SKIN_HEX,
      roughness: 0.76,
      metalness: 0,
      sheen: 0.16,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color('#f4d6c4'),
      envMapIntensity: 0.24,
    });
    const earInnerMat = new THREE.MeshPhysicalMaterial({
      color: HEAD_EAR_SHADOW_HEX,
      roughness: 0.78,
      metalness: 0,
      envMapIntensity: 0.22,
    });

    return {
      torso,
      head,
      teeTorsoTex,
      teeSleeveTex,
      teeJerseyTex,
      teeRibTex,
      badgeTex,
      jeanLegTex,
      jeanPelvisTex,
      shadowTex,
      crewneckGeo,
      teeSleeveGeo,
      stoneBadge,
      forearmSkinGeo,
      jeanPelvisGeo,
      jeanLeftLegGeo,
      jeanRightLegGeo,
      rockrunner,
      teeTorsoMat,
      teeSleeveMat,
      teeCapMat,
      teeCollarMat,
      badgeFrontMat,
      badgeEdgeMat,
      badgeButtonMat,
      jeanLegMat,
      jeanPelvisMat,
      skinMat,
      earInnerMat,
    };
  }, [gl]);

  // Dispose every owned geometry, material, and texture on unmount
  useEffect(() => {
    return () => {
      assets.torso.mesh.geometry.dispose();
      assets.head.dispose();
      assets.teeTorsoTex.dispose();
      assets.teeSleeveTex.dispose();
      assets.teeJerseyTex.dispose();
      assets.teeRibTex.dispose();
      assets.badgeTex.dispose();
      assets.jeanLegTex.dispose();
      assets.jeanPelvisTex.dispose();
      assets.shadowTex.dispose();
      assets.crewneckGeo.dispose();
      assets.teeSleeveGeo.dispose();
      assets.stoneBadge.dispose();
      assets.forearmSkinGeo.dispose();
      assets.jeanPelvisGeo.dispose();
      assets.jeanLeftLegGeo.dispose();
      assets.jeanRightLegGeo.dispose();
      assets.rockrunner.dispose();
      assets.teeTorsoMat.dispose();
      assets.teeSleeveMat.dispose();
      assets.teeCapMat.dispose();
      assets.teeCollarMat.dispose();
      assets.badgeFrontMat.dispose();
      assets.badgeEdgeMat.dispose();
      assets.badgeButtonMat.dispose();
      assets.jeanLegMat.dispose();
      assets.jeanPelvisMat.dispose();
      assets.skinMat.dispose();
      assets.earInnerMat.dispose();
    };
  }, [assets]);

  // Update skinned spine, head/gaze, blinking, IK arms, and 10 typing fingers
  const updatePose = (t: number) => {
    const sample = sampleTypingState(t, reducedMotion);
    const { pelvisBone, spineBone, chestBone, leftShoulderAnchor, rightShoulderAnchor } =
      assets.torso;

    pelvisBone.rotation.set(-AVATAR.spineLeanRad * 0.52, 0, 0);
    spineBone.rotation.set(
      -AVATAR.spineLeanRad * 0.34 - sample.breath * 0.01,
      0,
      sample.shoulderRoll * 0.5,
    );
    chestBone.rotation.set(
      -AVATAR.spineLeanRad * 0.14 + sample.breath * 0.014,
      sample.headYaw * 0.18,
      sample.shoulderRoll,
    );
    assets.torso.mesh.updateMatrixWorld(true);
    pelvisBone.updateMatrixWorld(true);

    if (collarRigRef.current && rootRef.current) {
      chestBone.getWorldPosition(_vA);
      chestBone.getWorldQuaternion(_quat);
      collarRigRef.current.position.copy(_vA);
      collarRigRef.current.quaternion.copy(_quat);
    }

    if (headRigRef.current) {
      headRigRef.current.rotation.set(
        -0.18 + sample.headPitch,
        sample.headYaw,
        sample.headRoll,
      );
    }

    // Natural smooth upper-eyelid blink closure (hidden cleanly when fully open)
    const blinkScale = Math.max(0.01, sample.blink);
    if (leftEyelidRef.current) {
      leftEyelidRef.current.visible = sample.blink > 0.03;
      leftEyelidRef.current.scale.set(1, blinkScale, 1);
    }
    if (rightEyelidRef.current) {
      rightEyelidRef.current.visible = sample.blink > 0.03;
      rightEyelidRef.current.scale.set(1, blinkScale, 1);
    }

    // Helper positioning one relaxed short-sleeve tee arm + natural bare forearm (+ optional outer badge)
    const updateArm = (
      side: -1 | 1,
      anchor: THREE.Object3D,
      wristRest: readonly [number, number, number],
      wristOffset: Vec3Tuple,
      sleeve: THREE.Mesh | null,
      badge: THREE.Group | null,
      upperSkin: THREE.Mesh | null,
      elbow: THREE.Mesh | null,
      forearm: THREE.Mesh | null,
      hand: THREE.Group | null,
    ) => {
      anchor.getWorldPosition(_shoulderWorld);
      const shoulder: Vec3Tuple = [_shoulderWorld.x, _shoulderWorld.y, _shoulderWorld.z];
      const wrist: Vec3Tuple = [
        wristRest[0] + wristOffset[0],
        wristRest[1] + wristOffset[1],
        wristRest[2] + wristOffset[2],
      ];
      const arm = solveTwoBoneIK(
        shoulder,
        wrist,
        [side * 0.48, -0.82, 0.25],
        AVATAR.upperArmLength,
        AVATAR.forearmLength,
      );
      placeSegment(sleeve, shoulder, arm.joint, 0, TEE_SLEEVE_END_T);

      // Anchor the curved Stone Island badge concentrically on the outer lateral face of the right sleeve
      if (badge) {
        const bx = shoulder[0] + (arm.joint[0] - shoulder[0]) * TEE_BADGE_ARM_T;
        const by = shoulder[1] + (arm.joint[1] - shoulder[1]) * TEE_BADGE_ARM_T;
        const bz = shoulder[2] + (arm.joint[2] - shoulder[2]) * TEE_BADGE_ARM_T;
        badge.position.set(bx, by, bz);
        _badgeUp
          .set(shoulder[0] - arm.joint[0], shoulder[1] - arm.joint[1], shoulder[2] - arm.joint[2])
          .normalize();
        // Project world outer-right (+X) perpendicular to the upper-arm axis so badge faces straight out
        _badgeOut
          .copy(_right)
          .multiplyScalar(side)
          .addScaledVector(_badgeUp, -side * _badgeUp.x)
          .normalize();
        _badgeRight.crossVectors(_badgeUp, _badgeOut).normalize();
        _basis.makeBasis(_badgeRight, _badgeUp, _badgeOut);
        badge.quaternion.setFromRotationMatrix(_basis);
      }

      placeSegment(upperSkin, shoulder, arm.joint, 0.48, 0.99);
      if (elbow) elbow.position.set(...arm.joint);
      placeSegment(forearm, arm.joint, arm.end, 0, 1.01);
      if (hand) {
        hand.position.set(...arm.end);
        hand.rotation.set(-0.14 - wristOffset[1] * 8, side * 0.16, side * -0.08);
      }
    };

    updateArm(
      -1,
      leftShoulderAnchor,
      AVATAR.leftWristRest,
      sample.leftWristOffset,
      lSleeveRef.current,
      null,
      lUpperSkinRef.current,
      lElbowRef.current,
      lForearmRef.current,
      lHandRef.current,
    );
    updateArm(
      1,
      rightShoulderAnchor,
      AVATAR.rightWristRest,
      sample.rightWristOffset,
      rSleeveRef.current,
      rBadgeRef.current,
      rUpperSkinRef.current,
      rElbowRef.current,
      rForearmRef.current,
      rHandRef.current,
    );

    for (let i = 0; i < 5; i++) {
      const lf = lFingerRefs.current[i];
      if (lf) lf.rotation.x = -0.34 - sample.leftFingers[i] * 0.42;
      const rf = rFingerRefs.current[i];
      if (rf) rf.rotation.x = -0.34 - sample.rightFingers[i] * 0.42;
    }
  };

  useEffect(() => {
    updatePose(elapsedRef.current > 0 ? elapsedRef.current : 0.8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  useFrame((_, delta) => {
    elapsedRef.current += Math.min(delta, 0.12);
    updatePose(elapsedRef.current);
  });

  const fingerSpecs = [
    { x: 0.029, z: -0.014, len: 0.036, r: 0.0068, yaw: -0.45 },
    { x: 0.021, z: -0.033, len: 0.052, r: 0.0056, yaw: -0.04 },
    { x: 0.007, z: -0.036, len: 0.056, r: 0.0056, yaw: 0 },
    { x: -0.008, z: -0.034, len: 0.052, r: 0.0054, yaw: 0.04 },
    { x: -0.022, z: -0.029, len: 0.042, r: 0.0048, yaw: 0.08 },
  ];

  const [px, py, pz] = AVATAR.pelvis;

  return (
    <group ref={rootRef} name="procedural-avatar">
      {/* Skinned Stone Island SS26 relaxed ice-grey crewneck t-shirt torso */}
      <primitive object={assets.torso.mesh} position={[px, py - 0.008, pz]} />

      {/* Seamless relaxed shoulder caps (exact 0.0585 radius & anchor matching sleeve start), collar & head */}
      <group ref={collarRigRef}>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * (AVATAR.shoulderHalfWidth - 0.011), -0.012, 0.002]}
            material={assets.teeCapMat}
            castShadow
            receiveShadow
          >
            <sphereGeometry args={[0.0585, 28, 22]} />
          </mesh>
        ))}

        {/* Snug pale ice-grey 1×1 ribbed-knit crewneck collar band */}
        <mesh
          geometry={assets.crewneckGeo}
          material={assets.teeCollarMat}
          castShadow
          receiveShadow
        />

        {/* Natural fair neck extending cleanly down into the ribbed crewneck collar */}
        <mesh position={[0, 0.098, 0]} material={assets.skinMat} castShadow receiveShadow>
          <cylinderGeometry args={[0.0425, 0.0525, 0.132, 26]} />
        </mesh>

        {/* Sculpted portrait-matched head, fuzzy buzz-cut hair shell & recessed almond eyes */}
        <group ref={headRigRef} position={[0, 0.219, -0.005]}>
          <group rotation={[0, Math.PI, 0]}>
            <mesh
              geometry={assets.head.headGeo}
              material={assets.head.headMat}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={assets.head.hairFuzzGeo}
              material={assets.head.hairFuzzMat}
              renderOrder={2}
            />

            {/* Seamless curved glossy dark hazel-brown almond eye lenses */}
            <mesh geometry={assets.head.leftEyeGeo} material={assets.head.leftEyeMat} renderOrder={1} />
            <mesh geometry={assets.head.rightEyeGeo} material={assets.head.rightEyeMat} renderOrder={1} />

            {/* Curved upper-eyelid blink shutters anchored at upper lid margins */}
            <mesh
              ref={leftEyelidRef}
              geometry={assets.head.leftShutterGeo}
              material={assets.head.eyelidMat}
              position={assets.head.leftShutterPivot}
              renderOrder={2}
              visible={false}
            />
            <mesh
              ref={rightEyelidRef}
              geometry={assets.head.rightShutterGeo}
              material={assets.head.eyelidMat}
              position={assets.head.rightShutterPivot}
              renderOrder={2}
              visible={false}
            />

            {/* Slim, close-set softly tucked ears with subtle concha shadow */}
            {[-1, 1].map((s) => (
              <group
                key={s}
                position={[s * 0.086, -0.014, -0.014]}
                rotation={[0.08, s * 0.22, s * -0.08]}
              >
                <mesh scale={[0.30, 1.04, 0.58]} material={assets.skinMat} castShadow receiveShadow>
                  <sphereGeometry args={[0.020, 18, 14]} />
                </mesh>
                <mesh
                  position={[s * 0.0024, -0.001, 0.0018]}
                  scale={[0.24, 0.66, 0.40]}
                  material={assets.earInnerMat}
                >
                  <sphereGeometry args={[0.0155, 14, 12]} />
                </mesh>
                <mesh
                  position={[s * 0.0032, -0.0025, 0.0042]}
                  scale={[0.20, 0.34, 0.24]}
                  material={assets.earInnerMat}
                >
                  <sphereGeometry args={[0.010, 10, 10]} />
                </mesh>
              </group>
            ))}
          </group>
        </group>
      </group>

      {/* Left IK arm (relaxed short ice-grey tee sleeve + natural bare forearm) */}
      <mesh
        ref={lSleeveRef}
        geometry={assets.teeSleeveGeo}
        material={assets.teeSleeveMat}
        castShadow
        receiveShadow
      />
      <mesh ref={lUpperSkinRef} material={assets.skinMat} castShadow receiveShadow>
        <cylinderGeometry args={[0.0358, 0.041, 1, 20, 1, true]} />
      </mesh>
      <mesh ref={lElbowRef} material={assets.skinMat} castShadow receiveShadow>
        <sphereGeometry args={[0.0364, 22, 18]} />
      </mesh>
      <mesh ref={lForearmRef} geometry={assets.forearmSkinGeo} material={assets.skinMat} castShadow receiveShadow />

      {/* Left articulated typing hand & 5 fingers */}
      <group ref={lHandRef}>
        <mesh position={[0, 0, -0.014]} scale={[1, 0.34, 0.96]} material={assets.skinMat} castShadow>
          <sphereGeometry args={[0.035, 14, 12]} />
        </mesh>
        {fingerSpecs.map((f, i) => (
          <group
            key={i}
            ref={(el) => {
              lFingerRefs.current[i] = el;
            }}
            position={[f.x, -0.002, f.z]}
            rotation={[0, f.yaw, 0]}
          >
            <mesh
              position={[0, 0, -f.len / 2]}
              rotation={[Math.PI / 2, 0, 0]}
              material={assets.skinMat}
              castShadow
            >
              <capsuleGeometry args={[f.r, f.len - f.r * 2, 5, 8]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Right IK arm (relaxed short ice-grey tee sleeve + Stone Island felt badge + bare forearm) */}
      <mesh
        ref={rSleeveRef}
        geometry={assets.teeSleeveGeo}
        material={assets.teeSleeveMat}
        castShadow
        receiveShadow
      />
      {/* Classic black wool-felt Stone Island compass badge buttoned onto outer right sleeve */}
      <group ref={rBadgeRef} name="stone-island-right-badge">
        <mesh
          geometry={assets.stoneBadge.frontGeo}
          material={assets.badgeFrontMat}
          castShadow
          receiveShadow
        />
        <mesh geometry={assets.stoneBadge.edgeGeo} material={assets.badgeEdgeMat} castShadow />
        {assets.stoneBadge.buttons.map((btn, i) => (
          <mesh
            key={i}
            position={btn.pos}
            quaternion={btn.quat}
            material={assets.badgeButtonMat}
            castShadow
          >
            <cylinderGeometry args={[0.0038, 0.0040, 0.0020, 14]} />
          </mesh>
        ))}
      </group>
      <mesh ref={rUpperSkinRef} material={assets.skinMat} castShadow receiveShadow>
        <cylinderGeometry args={[0.0358, 0.041, 1, 20, 1, true]} />
      </mesh>
      <mesh ref={rElbowRef} material={assets.skinMat} castShadow receiveShadow>
        <sphereGeometry args={[0.0364, 22, 18]} />
      </mesh>
      <mesh ref={rForearmRef} geometry={assets.forearmSkinGeo} material={assets.skinMat} castShadow receiveShadow />

      {/* Right articulated typing hand & 5 mirrored fingers */}
      <group ref={rHandRef}>
        <mesh position={[0, 0, -0.014]} scale={[1, 0.34, 0.96]} material={assets.skinMat} castShadow>
          <sphereGeometry args={[0.035, 14, 12]} />
        </mesh>
        {fingerSpecs.map((f, i) => (
          <group
            key={i}
            ref={(el) => {
              rFingerRefs.current[i] = el;
            }}
            position={[-f.x, -0.002, f.z]}
            rotation={[0, -f.yaw, 0]}
          >
            <mesh
              position={[0, 0, -f.len / 2]}
              rotation={[Math.PI / 2, 0, 0]}
              material={assets.skinMat}
              castShadow
            >
              <capsuleGeometry args={[f.r, f.len - f.r * 2, 5, 8]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Tailored slim-straight vintage-washed indigo denim jeans (chair-flush & seamless) */}
      <mesh
        geometry={assets.jeanPelvisGeo}
        material={assets.jeanPelvisMat}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={assets.jeanLeftLegGeo}
        material={assets.jeanLegMat}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={assets.jeanRightLegGeo}
        material={assets.jeanLegMat}
        castShadow
        receiveShadow
      />

      {/* 1:1 Valentino Garavani Rockrunner Camouflage low-top sneakers */}
      <RockrunnerSneaker
        side="left"
        position={[AVATAR.leftAnkle[0], FLOOR_Y, AVATAR.leftAnkle[2] - 0.016]}
        rotationY={0.12}
        assets={assets.rockrunner}
        shadowTexture={assets.shadowTex}
      />
      <RockrunnerSneaker
        side="right"
        position={[AVATAR.rightAnkle[0], FLOOR_Y, AVATAR.rightAnkle[2] - 0.016]}
        rotationY={-0.1}
        assets={assets.rockrunner}
        shadowTexture={assets.shadowTex}
      />
    </group>
  );
}
