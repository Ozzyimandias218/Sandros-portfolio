import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { MACBOOK_DERIVED } from '../dimensions';

interface StudioLightingProps {
  isSoftwareGl: boolean;
}

/**
 * Generates the procedural RoomEnvironment IBL reflections and sets up
 * balanced three-point Apple studio lighting: warm white key light, cool
 * hemisphere fill, gentle rim light, subtle screen bounce light, and GPU-only
 * RectAreaLight softboxes + selective HDR MacBook screen bloom.
 */
export function StudioLighting({ isSoftwareGl }: StudioLightingProps) {
  const { gl, scene, camera, size } = useThree();

  // Procedural studio PMREM reflections on every device so anodized aluminum
  // and glossy white ceramic look identical across GPU and software WebGL.
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.31;
    roomEnv.dispose();
    pmrem.dispose();

    return () => {
      if (scene.environment === envTarget.texture) {
        scene.environment = null;
      }
      envTarget.dispose();
    };
  }, [gl, scene]);

  // Daylight window & overhead softboxes for realistic metallic/ceramic highlights (GPU only)
  useEffect(() => {
    if (isSoftwareGl) return;
    RectAreaLightUniformsLib.init();

    const windowSoftbox = new THREE.RectAreaLight('#fff3e0', 0.48, 4.4, 2.4);
    windowSoftbox.position.set(5.2, 2.05, 0.6);
    windowSoftbox.lookAt(-0.4, 0.95, -0.4);

    const overheadTrack = new THREE.RectAreaLight('#ffebd0', 0.32, 2.4, 4.8);
    overheadTrack.position.set(1.1, 2.88, -0.4);
    overheadTrack.lookAt(-0.4, 0.7, -0.5);

    scene.add(windowSoftbox, overheadTrack);
    return () => {
      scene.remove(windowSoftbox, overheadTrack);
      windowSoftbox.dispose();
      overheadTrack.dispose();
    };
  }, [isSoftwareGl, scene]);

  return (
    <>
      <color attach="background" args={['#a4927a']} />
      <fog attach="fog" args={['#a4927a', 10, 24]} />

      {/* Soft café daylight sky balanced against warm deep microcement floor bounce */}
      <hemisphereLight args={['#e5dac9', '#5a4835', 0.48]} />

      {/* Primary warm daylight key entering from upper front-right café windows */}
      <directionalLight
        position={[4.4, 3.9, 2.9]}
        intensity={0.88}
        color="#ffebd0"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.8}
        shadow-camera-far={16}
        shadow-camera-left={-3.4}
        shadow-camera-right={3.4}
        shadow-camera-top={3.2}
        shadow-camera-bottom={-2.2}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-radius={3.5}
      />

      {/* Gentle cool-neutral daylight fill/rim keeping black puffer & rattan chair sculpted */}
      <directionalLight position={[2.2, 2.1, -3.0]} intensity={0.38} color="#ccdcf4" />

      {/* Three warm amber pools representing the six receding Edison globe pendants */}
      <pointLight position={[-1.14, 1.72, 0.9]} intensity={1.65} distance={4.8} decay={2} color="#ffb452" />
      <pointLight position={[-1.14, 1.72, -0.82]} intensity={1.65} distance={4.8} decay={2} color="#ffb452" />
      <pointLight position={[-1.14, 1.72, -2.6]} intensity={1.55} distance={4.8} decay={2} color="#ffb452" />

      {/* Subtle cool-white glow bouncing from the MacBook display onto hands & face */}
      <pointLight
        position={[0, MACBOOK_DERIVED.baseTopY + 0.14, 0.04]}
        intensity={0.14}
        distance={0.9}
        decay={2}
        color="#dce8ff"
      />

      {/* Selective HDR bloom targeting the glowing Edison bulbs, track spots & MacBook screen (GPU only) */}
      {!isSoftwareGl && (
        <SelectiveScreenBloom
          gl={gl}
          scene={scene}
          camera={camera}
          width={size.width}
          height={size.height}
        />
      )}
    </>
  );
}

interface BloomProps {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  width: number;
  height: number;
}

function SelectiveScreenBloom({ gl, scene, camera, width, height }: BloomProps) {
  const { composer, bloomPass, renderTarget } = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
      type: THREE.HalfFloatType,
      samples: gl.capabilities.isWebGL2 ? 4 : 0,
    });
    const comp = new EffectComposer(gl, rt);
    const renderPass = new RenderPass(scene, camera);
    // Threshold > 1.12 keeps the sunlit limewash walls crisp while gently
    // blooming the HDR emissive Edison bulbs, track spots, and MacBook display.
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, width / 2), Math.max(1, height / 2)),
      0.14,
      0.48,
      1.32,
    );
    // Guard against any stray non-finite HDR sample propagating across bloom mip blurs
    bloom.materialHighPassFilter.fragmentShader =
      bloom.materialHighPassFilter.fragmentShader.replace(
        'vec4 texel = texture2D( tDiffuse, vUv );',
        [
          'vec4 texel = texture2D( tDiffuse, vUv );',
          'if ( any( notEqual( texel.rgb, texel.rgb ) ) ) texel.rgb = vec3( 0.0 );',
          'texel.rgb = clamp( texel.rgb, 0.0, 16.0 );',
        ].join('\n'),
      );
    bloom.materialHighPassFilter.needsUpdate = true;
    const output = new OutputPass();
    comp.addPass(renderPass);
    comp.addPass(bloom);
    comp.addPass(output);
    return { composer: comp, bloomPass: bloom, renderTarget: rt };
    // Recreate only if renderer/scene/camera instances change
  }, [gl, scene, camera]);

  useEffect(() => {
    const dpr = gl.getPixelRatio();
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    bloomPass.resolution.set(Math.max(1, width / 2), Math.max(1, height / 2));
  }, [composer, bloomPass, gl, width, height]);

  useEffect(() => {
    return () => {
      bloomPass.dispose();
      composer.dispose();
      renderTarget.dispose();
    };
  }, [bloomPass, composer, renderTarget]);

  useFrame(() => {
    composer.render();
  }, 1);

  return null;
}
