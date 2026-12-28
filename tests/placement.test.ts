import { describe, expect, it } from 'vitest';
import {
  CORNER_COORDS,
  computeCornerInstances,
  computeDodgeOffsetPx,
  computeHopInstances,
  isCursorNearPet,
} from '../src/shared/placement';
import { createDefaultStageInstance } from '../src/shared/starters';

describe('placement helpers', () => {
  it('hops a single pet to the opposite horizontal side', () => {
    const rightPet = createDefaultStageInstance('starter-mochi', { id: 'p1', x: 85, y: 80 });
    const afterHop = computeHopInstances([rightPet], 'p1');
    expect(afterHop[0].x).toBe(15);
    expect(afterHop[0].y).toBe(80);

    const afterSecondHop = computeHopInstances(afterHop, 'p1');
    expect(afterSecondHop[0].x).toBe(85);
    expect(afterSecondHop[0].y).toBe(80);
  });

  it('flips vertical half if the cursor sits near the hop destination', () => {
    const rightBottom = createDefaultStageInstance('starter-mochi', { id: 'p1', x: 85, y: 84 });
    const afterHop = computeHopInstances([rightBottom], 'p1', { x: 0.14, y: 0.84 });
    expect(afterHop[0].x).toBe(15);
    expect(afterHop[0].y).toBe(24);
  });

  it('staggers multiple enabled pets without overlapping and leaves disabled pets untouched', () => {
    const p1 = createDefaultStageInstance('starter-mochi', { id: 'p1', x: 82, y: 82, enabled: true });
    const p2 = createDefaultStageInstance('starter-pipo', { id: 'p2', x: 76, y: 82, enabled: true });
    const p3 = createDefaultStageInstance('starter-biscuit', { id: 'p3', x: 88, y: 78, enabled: false });

    const next = computeHopInstances([p1, p2, p3]);
    expect(next[0].x).not.toBe(next[1].x);
    expect(next[0].x).toBeLessThan(50);
    expect(next[1].x).toBeLessThan(50);
    expect(next[2].x).toBe(88);
    expect(next[2].y).toBe(78);
  });

  it('moves single or multiple enabled pets to the chosen corner', () => {
    const p1 = createDefaultStageInstance('starter-mochi', { id: 'p1', x: 85, y: 84, enabled: true });
    const p2 = createDefaultStageInstance('starter-pipo', { id: 'p2', x: 70, y: 84, enabled: true });

    const single = computeCornerInstances([p1, p2], 'top-left', 'p1');
    expect(single[0].x).toBe(CORNER_COORDS['top-left'].x);
    expect(single[0].y).toBe(CORNER_COORDS['top-left'].y);
    expect(single[1].x).toBe(70);

    const multi = computeCornerInstances([p1, p2], 'top-right');
    expect(multi[0].x).toBe(CORNER_COORDS['top-right'].x);
    expect(multi[0].y).toBe(CORNER_COORDS['top-right'].y);
    expect(multi[1].x).toBeLessThan(multi[0].x);
  });

  it('detects when the cursor is near a pet bounding box with margin', () => {
    const box = { left: 100, top: 200, width: 180, height: 180 };
    expect(isCursorNearPet({ x: 150, y: 250 }, box, 16)).toBe(true);
    expect(isCursorNearPet({ x: 90, y: 210 }, box, 16)).toBe(true);
    expect(isCursorNearPet({ x: 80, y: 210 }, box, 16)).toBe(false);
    expect(isCursorNearPet({ x: 500, y: 500 }, box, 16)).toBe(false);
  });

  it('computes dodge offset away from screen side while keeping pet on screen', () => {
    const shiftLeft = computeDodgeOffsetPx(1700, 1920, 180);
    expect(shiftLeft).toBeLessThan(0);

    const shiftRight = computeDodgeOffsetPx(220, 1920, 180);
    expect(shiftRight).toBeGreaterThan(0);

    // Very close to left edge — should never push off-screen
    const nearLeft = computeDodgeOffsetPx(100, 1920, 180);
    expect(nearLeft).toBeGreaterThan(0);
    expect(100 + nearLeft + 90).toBeLessThanOrEqual(1920);
  });
});
