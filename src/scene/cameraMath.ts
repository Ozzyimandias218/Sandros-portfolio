/**
 * Pure camera choreography math and view-mode state transitions.
 * Kept free of DOM/WebGL imports so it can be deterministically unit-tested.
 */

import { DESK, MACBOOK, MACBOOK_DERIVED, PROPS } from './dimensions';

export type Vec3Tuple = [number, number, number];

export type SceneMode =
  | 'intro'
  | 'dolly'
  | 'room'
  | 'zoomingIn'
  | 'screen'
  | 'zoomingOut'
  | 'zoomingToNote'
  | 'notes'
  | 'zoomingFromNote';

export type SceneEvent =
  | 'START'
  | 'AUTOSTART'
  | 'DOLLY_DONE'
  | 'OPEN_SCREEN'
  | 'ZOOM_IN_DONE'
  | 'CLOSE_SCREEN'
  | 'ZOOM_OUT_DONE'
  | 'OPEN_NOTES'
  | 'ZOOM_NOTE_IN_DONE'
  | 'CLOSE_NOTES'
  | 'ZOOM_NOTE_OUT_DONE'
  | 'USER_INTERACT';

export interface CameraPose {
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export const CAMERA_FOV_DEG = 43;

/** Initial wide establishing shot behind the dark intro curtain. */
export const INTRO_POSE: CameraPose = {
  position: [3.48, 1.76, 3.24],
  target: [-0.14, 0.9, -0.08],
};

/** Default hero 3/4 rear-side framing showing desk, woven chair, sneakers, and full café backdrop. */
export const HERO_POSE: CameraPose = {
  position: [2.8, 1.36, 2.62],
  target: [-0.14, 0.92, -0.08],
};

/** Shoulder-clearing midpoint so the zoom glides smoothly past the avatar into the screen. */
export const ZOOM_CONTROL_POINT: Vec3Tuple = [0.68, 1.06, 0.22];

/** Elevated arc midpoint so the camera glides cleanly above the desk into the notepad. */
export const NOTE_ZOOM_CONTROL_POINT: Vec3Tuple = [0.82, 1.24, 0.42];

/** Finite state machine governing scene camera & overlay phases. */
export function transitionSceneMode(
  current: SceneMode,
  event: SceneEvent,
): SceneMode {
  switch (event) {
    case 'AUTOSTART':
      return 'room';
    case 'START':
      return current === 'intro' ? 'dolly' : current;
    case 'DOLLY_DONE':
    case 'USER_INTERACT':
      return current === 'dolly' ? 'room' : current;
    case 'OPEN_SCREEN':
      if (
        current === 'room' ||
        current === 'dolly' ||
        current === 'zoomingOut' ||
        current === 'zoomingFromNote'
      ) {
        return 'zoomingIn';
      }
      return current;
    case 'ZOOM_IN_DONE':
      return current === 'zoomingIn' ? 'screen' : current;
    case 'CLOSE_SCREEN':
      if (current === 'screen' || current === 'zoomingIn') {
        return 'zoomingOut';
      }
      return current;
    case 'ZOOM_OUT_DONE':
      return current === 'zoomingOut' ? 'room' : current;
    case 'OPEN_NOTES':
      if (
        current === 'room' ||
        current === 'dolly' ||
        current === 'zoomingOut' ||
        current === 'zoomingFromNote' ||
        current === 'screen'
      ) {
        return 'zoomingToNote';
      }
      return current;
    case 'ZOOM_NOTE_IN_DONE':
      return current === 'zoomingToNote' ? 'notes' : current;
    case 'CLOSE_NOTES':
      if (current === 'notes' || current === 'zoomingToNote') {
        return 'zoomingFromNote';
      }
      return current;
    case 'ZOOM_NOTE_OUT_DONE':
      return current === 'zoomingFromNote' ? 'room' : current;
    default:
      return current;
  }
}

/** Computes world-space MacBook active display center and outward normal. */
export function getMacBookScreenFrame(): {
  center: Vec3Tuple;
  normal: Vec3Tuple;
} {
  const tilt = MACBOOK_DERIVED.lidTiltRad; // -20 deg for 110 deg open angle
  const localY = MACBOOK_DERIVED.screenLocalCenterY;
  // Slightly offset forward along screen normal (lid thickness / 2 + display plane)
  const localZ = MACBOOK.lidThickness * 0.52;

  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);

  // Rotation around +X: y' = y*cos - z*sin, z' = y*sin + z*cos
  const centerY = MACBOOK_DERIVED.hingeY + localY * cosT - localZ * sinT;
  const centerZ = MACBOOK_DERIVED.hingeZ + localY * sinT + localZ * cosT;

  // Outward normal starts at (0, 0, +1) -> (0, -sinT, cosT)
  const normalY = -sinT;
  const normalZ = cosT;

  return {
    center: [MACBOOK.centerX, centerY, centerZ],
    normal: [0, normalY, normalZ],
  };
}

/**
 * Computes a camera pose aligned perpendicular to the MacBook screen so the
 * glowing display cleanly fills the viewport across desktop and portrait sizes.
 */
export function getScreenZoomPose(
  aspect: number,
  fovDeg = CAMERA_FOV_DEG,
): CameraPose {
  const safeAspect = Math.max(0.45, aspect);
  const { center, normal } = getMacBookScreenFrame();
  const halfFovRad = ((fovDeg * Math.PI) / 180) * 0.5;
  const tanHalfV = Math.tan(halfFovRad);
  const tanHalfH = tanHalfV * safeAspect;

  // Fit active display with a slight zoom fill (~0.92 factor) so it feels immersive
  const distV = (MACBOOK_DERIVED.screenHeight * 0.48) / tanHalfV;
  const distH = (MACBOOK_DERIVED.screenWidth * 0.48) / tanHalfH;
  // Clamp distance so on narrow portrait mobile we don't back into the avatar's head
  const distance = Math.min(Math.max(distV, distH), 0.46);

  return {
    position: [
      center[0] + normal[0] * distance,
      center[1] + normal[1] * distance,
      center[2] + normal[2] * distance,
    ],
    target: center,
  };
}

/** Smooth angled close-up pose directly above the "REVIEW" desk notepad. */
export function getNotepadZoomPose(): CameraPose {
  return {
    position: [
      PROPS.notepad.x + 0.08,
      DESK.topY + 0.3,
      PROPS.notepad.z + 0.18,
    ],
    target: [
      PROPS.notepad.x,
      DESK.topY + PROPS.notepad.thickness,
      PROPS.notepad.z,
    ],
  };
}

/** Pulls the hero camera slightly back on narrow portrait viewports. */
export function getResponsiveHeroPose(aspect: number): CameraPose {
  if (aspect >= 1.15) return HERO_POSE;
  const scale = Math.min(1.44, 1 + (1.15 - Math.max(0.42, aspect)) * 0.64);
  const [tx, ty, tz] = HERO_POSE.target;
  const dx = HERO_POSE.position[0] - tx;
  const dy = HERO_POSE.position[1] - ty;
  const dz = HERO_POSE.position[2] - tz;
  return {
    position: [
      tx + dx * scale,
      ty + dy * (0.96 + (scale - 1) * 0.35),
      tz + dz * scale,
    ],
    target: [tx + 0.06 * (scale - 1), ty + 0.04, tz - 0.02 * (scale - 1)],
  };
}

export function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Evaluates a quadratic Bezier point at t in [0, 1]. */
export function evalQuadBezier(
  p0: Vec3Tuple,
  p1: Vec3Tuple,
  p2: Vec3Tuple,
  t: number,
): Vec3Tuple {
  const u = clamp01(t);
  const inv = 1 - u;
  const a = inv * inv;
  const b = 2 * inv * u;
  const c = u * u;
  return [
    a * p0[0] + b * p1[0] + c * p2[0],
    a * p0[1] + b * p1[1] + c * p2[1],
    a * p0[2] + b * p1[2] + c * p2[2],
  ];
}

export function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  const u = clamp01(t);
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
  ];
}
