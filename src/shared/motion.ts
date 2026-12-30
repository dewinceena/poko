export type MotionBehavior = 'patrol' | 'roam';

export interface MotionState {
  mode: MotionBehavior;
  phase: 'walk' | 'pause';
  dx: number;
  dy: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  phaseElapsed: number;
  phaseDuration: number;
  facingLeft: boolean;
  direction: 1 | -1;
  rngState: number;
}

export interface MotionStepOutput {
  dx: number;
  dy: number;
  facingLeft: boolean;
  phase: 'walk' | 'pause';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function hashSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

function nextRand(state: MotionState): number {
  // Deterministic xorshift32 so tests are reproducible and motion feels organic.
  let x = state.rngState >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rngState = (x >>> 0) || 1;
  return (state.rngState >>> 0) / 0xffffffff;
}

function computeHorizontalBounds(homeX: number, viewW: number, petWidth: number): [number, number] {
  const margin = Math.max(24, petWidth * 0.55);
  const minDx = Math.min(0, margin - homeX);
  const maxDx = Math.max(0, viewW - margin - homeX);
  return [minDx, maxDx];
}

function computeVerticalBounds(homeY: number, viewH: number, petHeight: number): [number, number] {
  const topMargin = Math.max(28, petHeight * 0.9);
  const bottomMargin = Math.max(20, petHeight * 0.16);
  const minDy = Math.min(0, topMargin - homeY);
  const maxDy = Math.max(0, viewH - bottomMargin - homeY);
  return [minDy, maxDy];
}

export function createMotionState(
  id: string,
  mode: MotionBehavior,
  seedOverride?: number
): MotionState {
  const seed = seedOverride !== undefined ? (seedOverride >>> 0) || 1 : hashSeed(id);
  const state: MotionState = {
    mode,
    phase: 'pause',
    dx: 0,
    dy: 0,
    startX: 0,
    startY: 0,
    targetX: 0,
    targetY: 0,
    phaseElapsed: 0,
    phaseDuration: 0.4,
    facingLeft: (seed & 1) === 1,
    direction: (seed & 1) === 1 ? -1 : 1,
    rngState: seed,
  };
  state.phaseDuration = 0.25 + nextRand(state) * 0.65;
  return state;
}

export function stepMotion(
  state: MotionState,
  dtSec: number,
  opts: {
    energy: number;
    homeX: number;
    homeY: number;
    viewW: number;
    viewH: number;
    petSize: number;
    rangePx?: number;
  }
): MotionStepOutput {
  const safeDt = Math.max(0, Math.min(0.25, Number.isFinite(dtSec) ? dtSec : 0));
  const energy = clamp(Number.isFinite(opts.energy) ? opts.energy : 1, 0.2, 2.0);
  const [minDx, maxDx] = computeHorizontalBounds(opts.homeX, Math.max(100, opts.viewW), opts.petSize);
  const [minDy, maxDy] = computeVerticalBounds(opts.homeY, Math.max(100, opts.viewH), opts.petSize);

  state.phaseElapsed += safeDt;

  if (state.phase === 'walk') {
    const progress = state.phaseDuration > 0 ? clamp(state.phaseElapsed / state.phaseDuration, 0, 1) : 1;
    const eased = smoothstep(progress);
    state.dx = clamp(state.startX + (state.targetX - state.startX) * eased, minDx, maxDx);
    state.dy =
      state.mode === 'patrol'
        ? 0
        : clamp(state.startY + (state.targetY - state.startY) * eased, minDy, maxDy);

    if (progress >= 1) {
      state.phase = 'pause';
      state.phaseElapsed = 0;
      const basePause = state.mode === 'patrol' ? 1.1 + nextRand(state) * 2.2 : 1.4 + nextRand(state) * 2.6;
      state.phaseDuration = basePause / (0.65 + energy * 0.35);
      // Occasional look-around turn during longer pauses.
      if (nextRand(state) < 0.28) {
        state.facingLeft = !state.facingLeft;
      }
    }
  } else {
    state.dx = clamp(state.dx, minDx, maxDx);
    state.dy = state.mode === 'patrol' ? 0 : clamp(state.dy, minDy, maxDy);

    if (state.phaseElapsed >= state.phaseDuration) {
      state.startX = state.dx;
      state.startY = state.dy;
      state.phaseElapsed = 0;
      state.phase = 'walk';

      if (state.mode === 'patrol') {
        const range = clamp(Number.isFinite(opts.rangePx) ? opts.rangePx! : 135, 40, 360);
        let nextX = clamp(state.direction * (range * (0.62 + nextRand(state) * 0.38)), minDx, maxDx);
        // Flip if we're already close to this edge.
        if (Math.abs(nextX - state.dx) < 28) {
          state.direction = state.direction === 1 ? -1 : 1;
          nextX = clamp(state.direction * (range * (0.62 + nextRand(state) * 0.38)), minDx, maxDx);
        }
        state.targetX = nextX;
        state.targetY = 0;
        if (Math.abs(nextX - state.dx) > 4) {
          state.facingLeft = nextX < state.dx;
        }
        const dist = Math.abs(nextX - state.dx);
        const speedPxPerSec = 38 + energy * 34;
        state.phaseDuration = clamp(dist / speedPxPerSec, 0.8, 5.5);
        state.direction = state.direction === 1 ? -1 : 1;
      } else {
        const baseRange = clamp(Number.isFinite(opts.rangePx) ? opts.rangePx! : 135, 40, 360);
        const rx = Math.round(baseRange * 0.815);
        const ry = Math.round(baseRange * 0.46);
        const nextX = clamp((nextRand(state) * 2 - 1) * rx, minDx, maxDx);
        const nextY = clamp((nextRand(state) * 2 - 1) * ry, minDy, maxDy);
        state.targetX = nextX;
        state.targetY = nextY;
        if (Math.abs(nextX - state.dx) > 6) {
          state.facingLeft = nextX < state.dx;
        }
        const dist = Math.hypot(nextX - state.dx, nextY - state.dy);
        const speedPxPerSec = 30 + energy * 28;
        state.phaseDuration = clamp(dist / speedPxPerSec, 1.0, 5.5);
      }
    }
  }

  return {
    dx: state.dx,
    dy: state.dy,
    facingLeft: state.facingLeft,
    phase: state.phase,
  };
}
