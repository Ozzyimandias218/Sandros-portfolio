/**
 * Pure analytical 2-bone IK solver and procedural typing/blink kinematics.
 * Keeps the avatar's hands accurately grounded on the MacBook keyboard and
 * drives subtle, organic looping motion from elapsed time alone.
 */

import type { Vec3Tuple } from './cameraMath';

export interface TwoBoneIKResult {
  joint: Vec3Tuple;
  end: Vec3Tuple;
}

export interface TypingSample {
  /** Finger curl/tap offsets in [0, 1] for 5 left fingers (thumb..pinky). */
  leftFingers: [number, number, number, number, number];
  /** Finger curl/tap offsets in [0, 1] for 5 right fingers (thumb..pinky). */
  rightFingers: [number, number, number, number, number];
  leftWristOffset: Vec3Tuple;
  rightWristOffset: Vec3Tuple;
  /** Subtle head rotations in radians relative to neutral downward gaze. */
  headYaw: number;
  headPitch: number;
  headRoll: number;
  /** Breathing expansion scalar in [-1, 1]. */
  breath: number;
  /** Subtle shoulder sway in radians. */
  shoulderRoll: number;
  /** Eyelid closure in [0 = open, 1 = closed]. */
  blink: number;
}

/**
 * Exact analytical 2-bone IK using the Law of Cosines.
 * Guarantees |joint - root| === len1 and |end - joint| === len2 whenever the
 * target is within [|len1 - len2|, len1 + len2].
 */
export function solveTwoBoneIK(
  root: Vec3Tuple,
  target: Vec3Tuple,
  poleDir: Vec3Tuple,
  len1: number,
  len2: number,
): TwoBoneIKResult {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  const dz = target[2] - root[2];
  const rawDist = Math.hypot(dx, dy, dz);

  const minDist = Math.abs(len1 - len2) + 1e-4;
  const maxDist = len1 + len2 - 1e-4;
  const dist = Math.max(minDist, Math.min(maxDist, rawDist));

  const invRaw = rawDist > 1e-6 ? 1 / rawDist : 1;
  const dirX = rawDist > 1e-6 ? dx * invRaw : 0;
  const dirY = rawDist > 1e-6 ? dy * invRaw : -1;
  const dirZ = rawDist > 1e-6 ? dz * invRaw : 0;

  const cosAlpha = Math.max(
    -1,
    Math.min(1, (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist)),
  );
  const along = len1 * cosAlpha;
  const perp = Math.sqrt(Math.max(0, len1 * len1 - along * along));

  // Project pole direction orthogonal to root -> target axis
  const dot = poleDir[0] * dirX + poleDir[1] * dirY + poleDir[2] * dirZ;
  let bx = poleDir[0] - dirX * dot;
  let by = poleDir[1] - dirY * dot;
  let bz = poleDir[2] - dirZ * dot;
  let bLen = Math.hypot(bx, by, bz);

  if (bLen < 1e-5) {
    // Fallback axis if pole aligns with limb direction
    bx = Math.abs(dirY) < 0.9 ? 0 : 1;
    by = Math.abs(dirY) < 0.9 ? 1 : 0;
    bz = 0;
    const fDot = bx * dirX + by * dirY + bz * dirZ;
    bx -= dirX * fDot;
    by -= dirY * fDot;
    bz -= dirZ * fDot;
    bLen = Math.hypot(bx, by, bz) || 1;
  }

  bx /= bLen;
  by /= bLen;
  bz /= bLen;

  return {
    joint: [
      root[0] + dirX * along + bx * perp,
      root[1] + dirY * along + by * perp,
      root[2] + dirZ * along + bz * perp,
    ],
    end: [root[0] + dirX * dist, root[1] + dirY * dist, root[2] + dirZ * dist],
  };
}

/** Deterministic organic blink curve (0 = open, 1 = fully shut). */
export function sampleBlinkAmount(timeSec: number): number {
  const cycle = 4.1;
  const t = ((timeSec % cycle) + cycle) % cycle;
  const cycleIndex = Math.floor(timeSec / cycle);

  const evalSingleBlink = (local: number): number => {
    const closeDur = 0.065;
    const openDur = 0.115;
    if (local < 0 || local > closeDur + openDur) return 0;
    if (local <= closeDur) {
      const u = local / closeDur;
      return u * u;
    }
    const u = (local - closeDur) / openDur;
    return 1 - u * u;
  };

  let amount = evalSingleBlink(t - 0.9);
  // Occasional gentle double-blink every third cycle
  if (((cycleIndex % 3) + 3) % 3 === 1) {
    amount = Math.max(amount, evalSingleBlink(t - 1.24));
  }
  return Math.max(0, Math.min(1, amount));
}

const LEFT_PHASES = [0.0, 1.35, 2.7, 4.1, 5.2] as const;
const RIGHT_PHASES = [0.68, 2.05, 3.45, 4.75, 5.9] as const;
const FINGER_SPEEDS = [2.4, 5.8, 6.4, 5.1, 4.2] as const;

/** Computes a subtle, natural typing pose at elapsed time `timeSec`. */
export function sampleTypingState(timeSec: number, reducedMotion = false): TypingSample {
  if (reducedMotion) {
    return {
      leftFingers: [0.1, 0.15, 0.15, 0.12, 0.1],
      rightFingers: [0.1, 0.15, 0.15, 0.12, 0.1],
      leftWristOffset: [0, 0, 0],
      rightWristOffset: [0, 0, 0],
      headYaw: 0,
      headPitch: 0,
      headRoll: 0,
      breath: 0,
      shoulderRoll: 0,
      blink: 0,
    };
  }

  // Smooth cadence envelope with brief 0.7s thoughtful reading pauses every ~5.6s
  const burstPhase = ((timeSec % 5.6) + 5.6) % 5.6;
  let activity = 1;
  if (burstPhase > 4.4 && burstPhase < 5.2) {
    const u = (burstPhase - 4.4) / 0.8;
    activity = 1 - Math.sin(u * Math.PI) * 0.88;
  }

  const leftFingers = [0, 0, 0, 0, 0] as [number, number, number, number, number];
  const rightFingers = [0, 0, 0, 0, 0] as [number, number, number, number, number];

  for (let i = 0; i < 5; i++) {
    const waveL = Math.sin(timeSec * FINGER_SPEEDS[i] + LEFT_PHASES[i]);
    const waveR = Math.sin(timeSec * FINGER_SPEEDS[i] * 1.04 + RIGHT_PHASES[i]);
    // Sharp finger tap pulse using positive lobe cubed
    leftFingers[i] = Math.pow(Math.max(0, waveL), 3) * activity;
    rightFingers[i] = Math.pow(Math.max(0, waveR), 3) * activity;
  }

  const leftWristOffset: Vec3Tuple = [
    Math.sin(timeSec * 1.7 + 0.4) * 0.008 * activity,
    Math.sin(timeSec * 6.2) * 0.0035 * activity,
    Math.cos(timeSec * 2.1) * 0.005 * activity,
  ];
  const rightWristOffset: Vec3Tuple = [
    Math.sin(timeSec * 1.9 + 2.2) * 0.009 * activity,
    Math.sin(timeSec * 6.5 + 1.9) * 0.0035 * activity,
    Math.cos(timeSec * 2.3 + 1.1) * 0.005 * activity,
  ];

  return {
    leftFingers,
    rightFingers,
    leftWristOffset,
    rightWristOffset,
    headYaw: Math.sin(timeSec * 0.55) * 0.045 + Math.sin(timeSec * 1.3) * 0.012,
    headPitch: Math.sin(timeSec * 0.42 + 0.8) * 0.024 + (1 - activity) * 0.02,
    headRoll: Math.sin(timeSec * 0.37 + 1.7) * 0.018,
    breath: Math.sin(timeSec * 1.55),
    shoulderRoll: Math.sin(timeSec * 0.85) * 0.012 * activity,
    blink: sampleBlinkAmount(timeSec),
  };
}
