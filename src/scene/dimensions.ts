/**
 * Shared physical dimensions and anchor coordinates for the 3D scene (meters).
 * All props pivot from bottom-center and rest flush on their supporting planes.
 * Coordinate system: +X right, +Y up (0 = floor), +Z toward the seated avatar.
 */

export const FLOOR_Y = 0;

export const DESK = {
  width: 1.48,
  depth: 0.72,
  topThickness: 0.032,
  topY: 0.74,
  centerZ: -0.08,
  apronHeight: 0.028,
  legInsetX: 0.63,
  legInsetZ: 0.26,
  legTopRadius: 0.024,
  legBottomRadius: 0.017,
} as const;

/** MacBook Pro 15-inch inspired proportions, opened to exactly 110 degrees. */
export const MACBOOK = {
  width: 0.36,
  depth: 0.248,
  baseHeight: 0.011,
  footHeight: 0.002,
  lidHeight: 0.238,
  lidThickness: 0.0055,
  bezelSide: 0.007,
  bezelTop: 0.011,
  bezelBottom: 0.013,
  /** Angle between closed base (+Z) and open lid (degrees). */
  openAngleDeg: 110,
  centerX: 0,
  centerZ: -0.04,
} as const;

/** Derived MacBook hinge and active display dimensions. */
export const MACBOOK_DERIVED = {
  baseBottomY: DESK.topY + MACBOOK.footHeight,
  baseTopY: DESK.topY + MACBOOK.footHeight + MACBOOK.baseHeight,
  hingeY: DESK.topY + MACBOOK.footHeight + MACBOOK.baseHeight,
  hingeZ: MACBOOK.centerZ - MACBOOK.depth / 2 + 0.006,
  /** Lid tilts backward around +X by (90 - openAngleDeg) = -20 deg. */
  lidTiltRad: ((90 - MACBOOK.openAngleDeg) * Math.PI) / 180,
  screenWidth: MACBOOK.width - MACBOOK.bezelSide * 2,
  screenHeight: MACBOOK.lidHeight - MACBOOK.bezelTop - MACBOOK.bezelBottom,
  screenLocalCenterY:
    MACBOOK.bezelBottom +
    (MACBOOK.lidHeight - MACBOOK.bezelTop - MACBOOK.bezelBottom) / 2,
} as const;

export const PROPS = {
  plant: {
    x: -0.54,
    z: -0.14,
    potHeight: 0.125,
    potTopRadius: 0.068,
    potBottomRadius: 0.052,
  },
  mug: {
    x: 0.42,
    z: 0.11,
    height: 0.094,
    radius: 0.041,
    rotationY: 0.48,
  },
  notepad: {
    x: 0.56,
    z: -0.09,
    width: 0.155,
    length: 0.215,
    thickness: 0.013,
    rotationY: -0.18,
  },
} as const;

export const CHAIR = {
  centerX: 0,
  centerZ: 0.54,
  seatTopY: 0.455,
  seatWidth: 0.46,
  seatDepth: 0.42,
  backTopY: 0.845,
} as const;

export const AVATAR = {
  pelvis: [0, 0.495, 0.53] as const,
  /** Forward lean of the straight spine in radians (~11 degrees). */
  spineLeanRad: 0.19,
  shoulderHalfWidth: 0.172,
  hipHalfWidth: 0.098,
  upperArmLength: 0.295,
  forearmLength: 0.255,
  thighLength: 0.39,
  shinLength: 0.405,
  headApproxZ: 0.41,
  /** Home-row wrist anchors directly above the MacBook palm rests. */
  leftWristRest: [-0.068, MACBOOK_DERIVED.baseTopY + 0.028, MACBOOK.centerZ + 0.068] as const,
  rightWristRest: [0.068, MACBOOK_DERIVED.baseTopY + 0.028, MACBOOK.centerZ + 0.068] as const,
  /** Ankles positioned so sneaker soles rest flush at y = 0. */
  leftAnkle: [-0.108, 0.072, 0.195] as const,
  rightAnkle: [0.108, 0.072, 0.175] as const,
} as const;
