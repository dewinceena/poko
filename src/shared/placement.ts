import type { ScreenCorner, StageInstance } from './types';

export const CORNER_COORDS: Record<ScreenCorner, { x: number; y: number }> = {
  'top-left': { x: 14, y: 24 },
  'top-right': { x: 86, y: 24 },
  'bottom-left': { x: 14, y: 84 },
  'bottom-right': { x: 86, y: 84 },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function computeHopInstances(
  instances: StageInstance[],
  targetInstanceId?: string,
  cursorNorm?: { x: number; y: number } | null
): StageInstance[] {
  const targeted = instances.filter((inst) =>
    targetInstanceId ? inst.id === targetInstanceId : inst.enabled
  );
  if (targeted.length === 0) return instances;

  const count = targeted.length;
  const nextById = new Map<string, { x: number; y: number }>();

  targeted.forEach((inst, idx) => {
    const destRight = inst.x < 50;
    let baseX = destRight ? 85 : 15;
    let baseY = clamp(inst.y, 16, 90);

    // If the cursor is already sitting near the destination side, flip vertically too
    // so the pet always lands away from the mouse pointer.
    if (cursorNorm) {
      const destXNorm = baseX / 100;
      const destYNorm = baseY / 100;
      if (Math.abs(cursorNorm.x - destXNorm) < 0.22 && Math.abs(cursorNorm.y - destYNorm) < 0.24) {
        baseY = inst.y < 50 ? 84 : 24;
      }
    }

    // Apply a gentle stagger when hopping multiple pets together so they don't overlap.
    let x = baseX;
    let y = baseY;
    if (count > 1) {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const xStep = destRight ? -10 : 10;
      const yStep = baseY >= 50 ? -16 : 16;
      x = baseX + col * xStep;
      y = baseY + row * yStep;
    }

    nextById.set(inst.id, {
      x: round1(clamp(x, 8, 92)),
      y: round1(clamp(y, 16, 90)),
    });
  });

  return instances.map((inst) => {
    const pos = nextById.get(inst.id);
    return pos ? { ...inst, x: pos.x, y: pos.y } : inst;
  });
}

export function computeCornerInstances(
  instances: StageInstance[],
  corner: ScreenCorner,
  targetInstanceId?: string
): StageInstance[] {
  const targeted = instances.filter((inst) =>
    targetInstanceId ? inst.id === targetInstanceId : inst.enabled
  );
  if (targeted.length === 0) return instances;

  const anchor = CORNER_COORDS[corner];
  const isRight = anchor.x > 50;
  const isBottom = anchor.y > 50;
  const nextById = new Map<string, { x: number; y: number }>();

  targeted.forEach((inst, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const xStep = isRight ? -11 : 11;
    const yStep = isBottom ? -17 : 17;
    nextById.set(inst.id, {
      x: round1(clamp(anchor.x + col * xStep, 8, 92)),
      y: round1(clamp(anchor.y + row * yStep, 16, 90)),
    });
  });

  return instances.map((inst) => {
    const pos = nextById.get(inst.id);
    return pos ? { ...inst, x: pos.x, y: pos.y } : inst;
  });
}

export function isCursorNearPet(
  cursorPx: { x: number; y: number },
  petBox: { left: number; top: number; width: number; height: number },
  marginPx = 16
): boolean {
  return (
    cursorPx.x >= petBox.left - marginPx &&
    cursorPx.x <= petBox.left + petBox.width + marginPx &&
    cursorPx.y >= petBox.top - marginPx &&
    cursorPx.y <= petBox.top + petBox.height + marginPx
  );
}

export function computeDodgeOffsetPx(
  petCenterX: number,
  screenWidth: number,
  petWidth: number
): number {
  const safeW = Math.max(1, screenWidth);
  const safePetW = Math.max(40, petWidth);
  const desiredShift = Math.round(safePetW * 0.95 + 24);
  const edgePad = 12;

  const slideLeft = petCenterX >= safeW / 2;
  if (slideLeft) {
    const maxLeft = Math.max(0, petCenterX - safePetW / 2 - edgePad);
    return -Math.min(desiredShift, Math.round(maxLeft));
  }

  const maxRight = Math.max(0, safeW - (petCenterX + safePetW / 2) - edgePad);
  return Math.min(desiredShift, Math.round(maxRight));
}
