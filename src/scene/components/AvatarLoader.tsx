import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { hasLocalAvatarGlb } from 'virtual:avatar-check';
import { PORTFOLIO_CONFIG } from '../../config/portfolio';
import { ProceduralAvatar } from './ProceduralAvatar';

interface AvatarLoaderProps {
  reducedMotion: boolean;
}

/**
 * Renders a user-supplied `/avatar.glb` when present (detected automatically
 * from `public/avatar.glb` at dev/build time, or via `avatar.forceLoadGlb` /
 * `?avatar=1`), falling back cleanly to the procedural clay-render avatar with
 * zero 404 console errors when no GLB file is provided.
 */
export function AvatarLoader({ reducedMotion }: AvatarLoaderProps) {
  const [gltf, setGltf] = useState<GLTF | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shouldAttemptLoad =
      hasLocalAvatarGlb ||
      PORTFOLIO_CONFIG.avatar.forceLoadGlb ||
      params.get('avatar') === '1';

    if (!shouldAttemptLoad) return;

    let cancelled = false;
    const loader = new GLTFLoader();

    (async () => {
      try {
        const res = await fetch(PORTFOLIO_CONFIG.avatar.glbUrl);
        if (!res.ok) return;
        const contentType = res.headers.get('content-type') ?? '';
        // Reject SPA HTML fallback responses cleanly before invoking GLTFLoader
        if (contentType.includes('text/html')) return;
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength < 12) return;
        // Verify GLB binary magic header ('glTF' = 0x46546C67)
        const magic = new DataView(buffer).getUint32(0, true);
        if (magic !== 0x46546c67) return;

        loader.parse(
          buffer,
          '',
          (parsed) => {
            if (cancelled) return;
            parsed.scene.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
              }
            });
            if (parsed.animations.length > 0 && !reducedMotion) {
              const mixer = new THREE.AnimationMixer(parsed.scene);
              mixer.clipAction(parsed.animations[0]).play();
              mixerRef.current = mixer;
            }
            setGltf(parsed);
          },
          () => {
            // Invalid GLB — silently fall back to the procedural avatar
          },
        );
      } catch {
        // Network error — keep procedural avatar active
      }
    })();

    return () => {
      cancelled = true;
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
    };
  }, [reducedMotion]);

  useFrame((_, delta) => {
    if (mixerRef.current && !reducedMotion) {
      mixerRef.current.update(Math.min(delta, 0.1));
    }
  });

  if (gltf) {
    return (
      <group
        name="custom-glb-avatar"
        position={PORTFOLIO_CONFIG.avatar.positionOffset}
        scale={PORTFOLIO_CONFIG.avatar.scale}
      >
        <primitive object={gltf.scene} />
      </group>
    );
  }

  return <ProceduralAvatar reducedMotion={reducedMotion} />;
}
