import { type RefObject, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PenLine } from 'lucide-react';
import * as THREE from 'three';
import { CAMERA_FOV_DEG, INTRO_POSE, type SceneMode } from '../cameraMath';
import { DESK, PROPS } from '../dimensions';
import { StudioLighting } from './StudioLighting';
import { CafeRoom } from './CafeRoom';
import { Desk } from './Desk';
import { MacBookPro } from './MacBookPro';
import { DeskProps } from './DeskProps';
import { DesignerChair } from './DesignerChair';
import { AvatarLoader } from './AvatarLoader';
import { CameraRig } from './CameraRig';

interface PortfolioSceneProps {
  mode: SceneMode;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  onSceneReady: () => void;
  onOpenScreen: () => void;
  onOpenNotes: () => void;
  onDollyComplete: () => void;
  onZoomInComplete: () => void;
  onZoomOutComplete: () => void;
  onNoteZoomInComplete: () => void;
  onNoteZoomOutComplete: () => void;
  onUserInteract: () => void;
  onContextLost: () => void;
}

/**
 * On software WebGL (SwiftShader / llvmpipe / WARP), paces frames using a
 * WebGL2 fenceSync + 80ms rest after each CPU draw completes so the main
 * thread and browser UI never stall while animations still advance in real time.
 */
function SoftwareGlPacer({
  active,
  onFirstFrame,
}: {
  active: boolean;
  onFirstFrame: () => void;
}) {
  const { gl, advance } = useThree();
  const readyFiredRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let timerId = 0;

    const afterDraw = (cb: () => void) => {
      const ctx = gl.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext) {
        const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        ctx.flush();
        const poll = () => {
          if (cancelled) {
            if (sync) ctx.deleteSync(sync);
            return;
          }
          const status = sync ? ctx.getSyncParameter(sync, ctx.SYNC_STATUS) : ctx.SIGNALED;
          if (status === ctx.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) ctx.deleteSync(sync);
            timerId = window.setTimeout(cb, 85);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(cb, 100);
      }
    };

    const step = () => {
      if (cancelled) return;
      advance(performance.now());
      if (!readyFiredRef.current) {
        readyFiredRef.current = true;
        onFirstFrame();
      }
      if (active) {
        afterDraw(step);
      }
    };

    // Always draw at least one frame so the first image is ready immediately
    timerId = window.setTimeout(step, 16);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [active, advance, gl, onFirstFrame]);

  return null;
}

/** Notifies parent after the GPU renderer completes its first frame. */
function ReadyNotifier({ onReady }: { onReady: () => void }) {
  const firedRef = useRef(false);
  useEffect(() => {
    if (firedRef.current) return;
    const id = requestAnimationFrame(() => {
      firedRef.current = true;
      onReady();
    });
    return () => cancelAnimationFrame(id);
  }, [onReady]);
  return null;
}

const _noteAnchor = new THREE.Vector3();

/**
 * Projects the 3D desk notepad's top-binding anchor onto a native DOM button
 * outside the R3F canvas (avoids nested React 19 roots from drei <Html> and
 * keeps 60Hz camera motion free of React re-renders).
 */
function NotepadMarkerProjector({
  visible,
  markerRef,
  hoveredRef,
}: {
  visible: boolean;
  markerRef: RefObject<HTMLButtonElement | null>;
  hoveredRef: RefObject<boolean>;
}) {
  const { camera, size } = useThree();

  useFrame(() => {
    const el = markerRef.current;
    if (!el) return;
    if (!visible) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }

    // Anchor at the notepad's top linen binding so the "REVIEW" heading stays unobstructed
    const bindingOffset = -PROPS.notepad.length * 0.42;
    const sinR = Math.sin(PROPS.notepad.rotationY);
    const cosR = Math.cos(PROPS.notepad.rotationY);
    const wx = PROPS.notepad.x + bindingOffset * sinR;
    const wz = PROPS.notepad.z + bindingOffset * cosR;
    const wy = DESK.topY + PROPS.notepad.thickness + 0.014;

    camera.updateMatrixWorld();
    _noteAnchor.set(wx, wy, wz).project(camera);

    const onScreen =
      Number.isFinite(_noteAnchor.x) &&
      Number.isFinite(_noteAnchor.y) &&
      _noteAnchor.z >= -1 &&
      _noteAnchor.z <= 1 &&
      _noteAnchor.x >= -0.92 &&
      _noteAnchor.x <= 0.92 &&
      _noteAnchor.y >= -0.82 &&
      _noteAnchor.y <= 0.88;

    if (!onScreen) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }

    const sx = (_noteAnchor.x * 0.5 + 0.5) * size.width;
    const sy = (-_noteAnchor.y * 0.5 + 0.5) * size.height;
    const hoverLift = hoveredRef.current ? 3 : 0;
    el.style.transform = `translate3d(${sx.toFixed(1)}px, ${(sy - hoverLift).toFixed(1)}px, 0) translate(-50%, -100%)`;
    el.style.opacity = '1';
    el.style.pointerEvents = 'auto';
  });

  return null;
}

/**
 * Top-level isolated React Three Fiber canvas container.
 * Mounted once; callbacks are kept stable so HUD state updates never recreate
 * the WebGL context.
 */
export function PortfolioScene({
  mode,
  isSoftwareGl,
  reducedMotion,
  onSceneReady,
  onOpenScreen,
  onOpenNotes,
  onDollyComplete,
  onZoomInComplete,
  onZoomOutComplete,
  onNoteZoomInComplete,
  onNoteZoomOutComplete,
  onUserInteract,
  onContextLost,
}: PortfolioSceneProps) {
  const noteMarkerRef = useRef<HTMLButtonElement | null>(null);
  const noteHoveredRef = useRef(false);
  const macbookInteractive = mode === 'room' || mode === 'dolly';
  // On software WebGL, pause continuous drawing while opaque overlays cover the canvas
  const softwareLoopActive = mode !== 'intro' && mode !== 'screen' && mode !== 'notes';

  useEffect(() => {
    if (!macbookInteractive) {
      noteHoveredRef.current = false;
    }
  }, [macbookInteractive]);

  return (
    <div
      className="fixed inset-0 h-full w-full bg-[#a4927a]"
      data-testid="scene-canvas-wrapper"
    >
      <Canvas
        shadows={!isSoftwareGl ? 'percentage' : false}
        frameloop={isSoftwareGl ? 'never' : 'always'}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        camera={{
          fov: CAMERA_FOV_DEG,
          near: 0.05,
          far: 45,
          position: INTRO_POSE.position,
        }}
        gl={{
          alpha: false,
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.88,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onCreated={({ gl, scene, camera }) => {
          gl.shadowMap.enabled = !isSoftwareGl;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
          if (!isSoftwareGl) {
            gl.compile(scene, camera);
          }
          const canvas = gl.domElement;
          canvas.addEventListener(
            'webglcontextlost',
            (e) => {
              e.preventDefault();
              onContextLost();
            },
            { once: true },
          );
        }}
      >
        <StudioLighting isSoftwareGl={isSoftwareGl} />
        <CafeRoom />
        <Desk />
        <MacBookPro interactive={macbookInteractive} onOpen={onOpenScreen} />
        <DeskProps
          interactive={macbookInteractive}
          onOpenNotes={onOpenNotes}
          noteHoveredRef={noteHoveredRef}
        />
        <DesignerChair />
        <AvatarLoader reducedMotion={reducedMotion} />
        <CameraRig
          mode={mode}
          isSoftwareGl={isSoftwareGl}
          reducedMotion={reducedMotion}
          onDollyComplete={onDollyComplete}
          onZoomInComplete={onZoomInComplete}
          onZoomOutComplete={onZoomOutComplete}
          onNoteZoomInComplete={onNoteZoomInComplete}
          onNoteZoomOutComplete={onNoteZoomOutComplete}
          onUserInteract={onUserInteract}
        />
        <NotepadMarkerProjector
          visible={macbookInteractive}
          markerRef={noteMarkerRef}
          hoveredRef={noteHoveredRef}
        />
        {isSoftwareGl ? (
          <SoftwareGlPacer active={softwareLoopActive} onFirstFrame={onSceneReady} />
        ) : (
          <ReadyNotifier onReady={onSceneReady} />
        )}
      </Canvas>

      {/* Projected clickable pin floating directly above the "REVIEW" desk notepad */}
      {macbookInteractive && (
        <button
          ref={noteMarkerRef}
          type="button"
          aria-label="Open Review notepad"
          data-testid="notepad-indicator"
          onClick={onOpenNotes}
          onMouseEnter={() => {
            noteHoveredRef.current = true;
          }}
          onMouseLeave={() => {
            noteHoveredRef.current = false;
          }}
          className="group pointer-events-none fixed top-0 left-0 z-10 flex cursor-pointer flex-col items-center opacity-0 transition-opacity duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1d1f24] focus-visible:ring-offset-2"
        >
          <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#1d1f24]/20 bg-[#faf9f5]/95 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-[#1d1f24] shadow-[0_6px_18px_rgba(20,18,15,0.24)] transition-colors whitespace-nowrap group-hover:border-[#1d1f24]/45 group-hover:bg-white">
            <PenLine className="h-3 w-3 shrink-0 text-[#1d1f24]" aria-hidden="true" />
            <span>Review</span>
          </span>
          <span aria-hidden="true" className="h-2.5 w-px bg-[#1d1f24]/60" />
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full border border-white bg-[#1d1f24] shadow-sm"
          />
        </button>
      )}
    </div>
  );
}
