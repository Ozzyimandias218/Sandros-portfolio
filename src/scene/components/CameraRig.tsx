import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  CAMERA_FOV_DEG,
  INTRO_POSE,
  NOTE_ZOOM_CONTROL_POINT,
  ZOOM_CONTROL_POINT,
  easeInOutCubic,
  easeOutCubic,
  evalQuadBezier,
  getNotepadZoomPose,
  getResponsiveHeroPose,
  getScreenZoomPose,
  lerpVec3,
  type CameraPose,
  type SceneMode,
  type Vec3Tuple,
} from '../cameraMath';

interface CameraRigProps {
  mode: SceneMode;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  onDollyComplete: () => void;
  onZoomInComplete: () => void;
  onZoomOutComplete: () => void;
  onNoteZoomInComplete: () => void;
  onNoteZoomOutComplete: () => void;
  onUserInteract: () => void;
}

interface TransitionState {
  active: boolean;
  kind: 'dolly' | 'zoomIn' | 'zoomOut' | 'zoomNoteIn' | 'zoomNoteOut' | null;
  elapsed: number;
  duration: number;
  fromPos: Vec3Tuple;
  fromTarget: Vec3Tuple;
  toPos: Vec3Tuple;
  toTarget: Vec3Tuple;
  controlPos: Vec3Tuple | null;
  completedNotified: boolean;
}

const _offset = new THREE.Vector3();

/** Reads an optional `?view=px,py,pz,tx,ty,tz` pose override for direct camera inspection. */
function readViewOverride(): CameraPose | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('view');
  if (!raw) return null;
  const nums = raw.split(',').map((s) => Number(s));
  if (nums.length !== 6 || nums.some((n) => !Number.isFinite(n))) return null;
  return {
    position: [nums[0], nums[1], nums[2]],
    target: [nums[3], nums[4], nums[5]],
  };
}

/**
 * Manages smooth camera choreography across intro, dolly-in, idle drift +
 * mouse parallax + orbit-limited dragging, and Bezier zoom into/out of the
 * MacBook Pro display.
 */
export function CameraRig({
  mode,
  isSoftwareGl,
  reducedMotion,
  onDollyComplete,
  onZoomInComplete,
  onZoomOutComplete,
  onNoteZoomInComplete,
  onNoteZoomOutComplete,
  onUserInteract,
}: CameraRigProps) {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const smoothPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const driftTimeRef = useRef(0);
  const prevOffsetRef = useRef<{ x: number; y: number; z: number }>({ x: 0, y: 0, z: 0 });
  const initializedRef = useRef(false);

  const transitionRef = useRef<TransitionState>({
    active: false,
    kind: null,
    elapsed: 0,
    duration: 1,
    fromPos: [...INTRO_POSE.position],
    fromTarget: [...INTRO_POSE.target],
    toPos: [...INTRO_POSE.position],
    toTarget: [...INTRO_POSE.target],
    controlPos: null,
    completedNotified: false,
  });

  // Track subtle global mouse parallax without intercepting pointer events
  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointerRef.current.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerRef.current.y = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, []);

  const viewOverrideRef = useRef<CameraPose | null>(readViewOverride());

  // Place camera cleanly on initial mount
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const aspect = size.width / Math.max(1, size.height);
    const startPose =
      viewOverrideRef.current ?? (mode === 'intro' ? INTRO_POSE : getResponsiveHeroPose(aspect));
    camera.position.set(...startPose.position);
    if (controlsRef.current) {
      controlsRef.current.target.set(...startPose.target);
      if (viewOverrideRef.current) {
        controlsRef.current.minDistance = 0.2;
        controlsRef.current.minPolarAngle = 0.05;
        controlsRef.current.maxPolarAngle = Math.PI - 0.05;
        controlsRef.current.minAzimuthAngle = -Infinity;
        controlsRef.current.maxAzimuthAngle = Infinity;
      }
      controlsRef.current.update();
    } else {
      camera.lookAt(...startPose.target);
    }
  }, [camera, mode, size.height, size.width]);

  // Trigger scripted transitions whenever `mode` changes
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const hero = getResponsiveHeroPose(aspect);
    const screenPose = getScreenZoomPose(aspect, CAMERA_FOV_DEG);
    const notePose = getNotepadZoomPose();
    const curTarget: Vec3Tuple = controlsRef.current
      ? [
          controlsRef.current.target.x,
          controlsRef.current.target.y,
          controlsRef.current.target.z,
        ]
      : [...hero.target];
    const curPos: Vec3Tuple = [camera.position.x, camera.position.y, camera.position.z];

    // Reset accumulated idle/parallax offset before scripting a transition
    prevOffsetRef.current = { x: 0, y: 0, z: 0 };

    if (mode === 'dolly') {
      transitionRef.current = {
        active: true,
        kind: 'dolly',
        elapsed: 0,
        duration: reducedMotion ? 0.05 : isSoftwareGl ? 0.7 : 1.25,
        fromPos: curPos,
        fromTarget: curTarget,
        toPos: [...hero.position],
        toTarget: [...hero.target],
        controlPos: null,
        completedNotified: false,
      };
    } else if (mode === 'zoomingIn') {
      transitionRef.current = {
        active: true,
        kind: 'zoomIn',
        elapsed: 0,
        duration: reducedMotion ? 0.05 : isSoftwareGl ? 0.55 : 0.98,
        fromPos: curPos,
        fromTarget: curTarget,
        toPos: [...screenPose.position],
        toTarget: [...screenPose.target],
        controlPos: [...ZOOM_CONTROL_POINT],
        completedNotified: false,
      };
    } else if (mode === 'zoomingOut') {
      transitionRef.current = {
        active: true,
        kind: 'zoomOut',
        elapsed: 0,
        duration: reducedMotion ? 0.05 : isSoftwareGl ? 0.5 : 0.9,
        fromPos: curPos,
        fromTarget: curTarget,
        toPos: [...hero.position],
        toTarget: [...hero.target],
        controlPos: [...ZOOM_CONTROL_POINT],
        completedNotified: false,
      };
    } else if (mode === 'zoomingToNote') {
      transitionRef.current = {
        active: true,
        kind: 'zoomNoteIn',
        elapsed: 0,
        duration: reducedMotion ? 0.05 : isSoftwareGl ? 0.45 : 0.86,
        fromPos: curPos,
        fromTarget: curTarget,
        toPos: [...notePose.position],
        toTarget: [...notePose.target],
        controlPos: [...NOTE_ZOOM_CONTROL_POINT],
        completedNotified: false,
      };
    } else if (mode === 'zoomingFromNote') {
      transitionRef.current = {
        active: true,
        kind: 'zoomNoteOut',
        elapsed: 0,
        duration: reducedMotion ? 0.05 : isSoftwareGl ? 0.45 : 0.82,
        fromPos: curPos,
        fromTarget: curTarget,
        toPos: [...hero.position],
        toTarget: [...hero.target],
        controlPos: [...NOTE_ZOOM_CONTROL_POINT],
        completedNotified: false,
      };
    } else if (mode === 'room') {
      transitionRef.current.active = false;
      driftTimeRef.current = 0;
    } else if (mode === 'screen') {
      transitionRef.current.active = false;
      camera.position.set(...screenPose.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...screenPose.target);
      }
      camera.lookAt(...screenPose.target);
    } else if (mode === 'notes') {
      transitionRef.current.active = false;
      camera.position.set(...notePose.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...notePose.target);
      }
      camera.lookAt(...notePose.target);
    }
  }, [camera, isSoftwareGl, mode, reducedMotion, size.height, size.width]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.12);
    const controls = controlsRef.current;
    const tr = transitionRef.current;

    if (tr.active) {
      tr.elapsed += dt;
      const rawT = Math.min(1, tr.elapsed / tr.duration);
      const eased = tr.kind === 'dolly' ? easeOutCubic(rawT) : easeInOutCubic(rawT);

      const pos = tr.controlPos
        ? evalQuadBezier(tr.fromPos, tr.controlPos, tr.toPos, eased)
        : lerpVec3(tr.fromPos, tr.toPos, eased);
      const tgt = lerpVec3(tr.fromTarget, tr.toTarget, eased);

      camera.position.set(pos[0], pos[1], pos[2]);
      if (controls) {
        controls.target.set(tgt[0], tgt[1], tgt[2]);
      }
      camera.lookAt(tgt[0], tgt[1], tgt[2]);

      if (rawT >= 1 && !tr.completedNotified) {
        tr.completedNotified = true;
        tr.active = false;
        if (tr.kind === 'dolly') onDollyComplete();
        else if (tr.kind === 'zoomIn') onZoomInComplete();
        else if (tr.kind === 'zoomOut') onZoomOutComplete();
        else if (tr.kind === 'zoomNoteIn') onNoteZoomInComplete();
        else if (tr.kind === 'zoomNoteOut') onNoteZoomOutComplete();
      }
      return;
    }

    // Subtle idle drift + damped mouse parallax while in the interactive room
    if (
      mode === 'room' &&
      controls &&
      !draggingRef.current &&
      !reducedMotion &&
      !viewOverrideRef.current
    ) {
      driftTimeRef.current += dt;
      const damp = 1 - Math.exp(-3.6 * dt);
      smoothPointerRef.current.x +=
        (pointerRef.current.x - smoothPointerRef.current.x) * damp;
      smoothPointerRef.current.y +=
        (pointerRef.current.y - smoothPointerRef.current.y) * damp;

      // Remove previous offset cleanly so OrbitControls manual drag stays preserved
      const prev = prevOffsetRef.current;
      camera.position.x -= prev.x;
      camera.position.y -= prev.y;
      camera.position.z -= prev.z;

      const t = driftTimeRef.current;
      const driftX = Math.sin(t * 0.28) * 0.055;
      const driftY = Math.sin(t * 0.21 + 1.1) * 0.022;
      const driftZ = Math.cos(t * 0.24) * 0.04;

      const paraX = smoothPointerRef.current.x * 0.11;
      const paraY = -smoothPointerRef.current.y * 0.055;
      const paraZ = -smoothPointerRef.current.x * 0.06;

      _offset.set(driftX + paraX, driftY + paraY, driftZ + paraZ);
      camera.position.add(_offset);
      camera.position.y = Math.min(camera.position.y, 2.96);
      prevOffsetRef.current = { x: _offset.x, y: _offset.y, z: _offset.z };
      controls.update();
    }

    // Never allow dragging or zooming outside the enclosing café walls
    if ((mode === 'room' || mode === 'dolly') && !viewOverrideRef.current) {
      camera.position.x = Math.max(-2.3, Math.min(6.0, camera.position.x));
      camera.position.y = Math.max(0.55, Math.min(2.96, camera.position.y));
      camera.position.z = Math.max(-3.3, Math.min(5.8, camera.position.z));
    }
  });

  const orbitEnabled = mode === 'room' || mode === 'dolly';
  const freeLimits = Boolean(viewOverrideRef.current) || !orbitEnabled;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={orbitEnabled}
      enablePan={false}
      enableDamping={!isSoftwareGl}
      dampingFactor={0.06}
      rotateSpeed={0.55}
      zoomSpeed={0.6}
      minDistance={freeLimits ? 0.15 : 0.92}
      maxDistance={freeLimits ? 10 : 4.9}
      minPolarAngle={freeLimits ? 0.05 : 1.08}
      maxPolarAngle={freeLimits ? Math.PI - 0.05 : 1.54}
      minAzimuthAngle={freeLimits ? -Infinity : 0.08}
      maxAzimuthAngle={freeLimits ? Infinity : 2.95}
      onStart={() => {
        draggingRef.current = true;
        prevOffsetRef.current = { x: 0, y: 0, z: 0 };
        if (transitionRef.current.active && transitionRef.current.kind === 'dolly') {
          transitionRef.current.active = false;
          onUserInteract();
        }
      }}
      onEnd={() => {
        draggingRef.current = false;
      }}
    />
  );
}
