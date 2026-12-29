import { describe, expect, it } from 'vitest';
import { createMotionState, stepMotion } from '../src/shared/motion';

describe('motion state machine', () => {
  it('patrol cycles between pause and walk while keeping horizontal bounds inside viewport', () => {
    const state = createMotionState('pet-patrol-1', 'patrol', 42);
    const phases = new Set<string>();
    let minDx = Infinity;
    let maxDx = -Infinity;

    for (let i = 0; i < 600; i++) {
      const out = stepMotion(state, 0.05, {
        energy: 1.2,
        homeX: 960,
        homeY: 900,
        viewW: 1920,
        viewH: 1080,
        petSize: 180,
      });
      phases.add(out.phase);
      expect(out.dy).toBe(0);
      minDx = Math.min(minDx, out.dx);
      maxDx = Math.max(maxDx, out.dx);
      expect(960 + out.dx).toBeGreaterThanOrEqual(24);
      expect(960 + out.dx).toBeLessThanOrEqual(1920 - 24);
    }

    expect(phases.has('pause')).toBe(true);
    expect(phases.has('walk')).toBe(true);
    expect(maxDx - minDx).toBeGreaterThan(80);
  });

  it('roam wanders in 2D around home and clamps cleanly near screen edges', () => {
    const state = createMotionState('pet-roam-1', 'roam', 123);
    const phases = new Set<string>();
    let movedX = false;
    let movedY = false;

    for (let i = 0; i < 600; i++) {
      const out = stepMotion(state, 0.05, {
        energy: 1.0,
        homeX: 120,
        homeY: 160,
        viewW: 800,
        viewH: 600,
        petSize: 160,
      });
      phases.add(out.phase);
      if (Math.abs(out.dx) > 5) movedX = true;
      if (Math.abs(out.dy) > 5) movedY = true;
      expect(120 + out.dx).toBeGreaterThanOrEqual(0);
      expect(120 + out.dx).toBeLessThanOrEqual(800);
      expect(160 + out.dy).toBeGreaterThanOrEqual(0);
      expect(160 + out.dy).toBeLessThanOrEqual(600);
    }

    expect(phases.has('pause')).toBe(true);
    expect(phases.has('walk')).toBe(true);
    expect(movedX).toBe(true);
    expect(movedY).toBe(true);
  });
});
