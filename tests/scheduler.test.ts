import { describe, expect, it } from 'vitest';
import {
  evaluateInstancePresence,
  formatCountdown,
  isWithinScheduleWindow,
} from '../src/shared/scheduler';
import { createDefaultStageInstance } from '../src/shared/starters';

describe('scheduler', () => {
  it('always mode returns visible active when enabled and hidden when disabled', () => {
    const inst = createDefaultStageInstance('starter-mochi', { presence: 'always', enabled: true });
    expect(evaluateInstancePresence(inst, Date.now())).toEqual({
      visible: true,
      phase: 'active',
      phaseProgress: 1,
      showBubble: false,
    });

    const disabled = { ...inst, enabled: false };
    expect(evaluateInstancePresence(disabled, Date.now()).visible).toBe(false);
  });

  it('handles normal and overnight schedule windows accurately', () => {
    const at = (h: number, m: number) => new Date(2026, 5, 10, h, m, 0).getTime();

    expect(isWithinScheduleWindow(at(10, 30), '09:00', '18:00')).toBe(true);
    expect(isWithinScheduleWindow(at(20, 0), '09:00', '18:00')).toBe(false);

    // Overnight window 22:00 -> 06:00
    expect(isWithinScheduleWindow(at(23, 15), '22:00', '06:00')).toBe(true);
    expect(isWithinScheduleWindow(at(3, 0), '22:00', '06:00')).toBe(true);
    expect(isWithinScheduleWindow(at(12, 0), '22:00', '06:00')).toBe(false);
  });

  it('manual summon overrides hidden schedule window and shows bubble text', () => {
    const at1am = new Date(2026, 5, 10, 1, 0, 0).getTime();
    const inst = createDefaultStageInstance('starter-mochi', {
      presence: 'schedule',
      scheduleStart: '09:00',
      scheduleEnd: '18:00',
      bubbleText: 'Hello!',
    });

    expect(evaluateInstancePresence(inst, at1am).visible).toBe(false);

    const summoned = evaluateInstancePresence(inst, at1am, at1am + 6000);
    expect(summoned.visible).toBe(true);
    expect(summoned.summoned).toBe(true);
    expect(summoned.showBubble).toBe(true);
  });

  it('cycles peekaboo visibility deterministically', () => {
    const inst = createDefaultStageInstance('starter-pipo', {
      id: 'peek-test',
      presence: 'peekaboo',
      peekEveryMinutes: 1, // 60s
      peekDurationSeconds: 10,
    });

    const base = 1_700_000_000_000;
    const states = new Set<boolean>();
    for (let s = 0; s < 60; s += 5) {
      states.add(evaluateInstancePresence(inst, base + s * 1000).visible);
    }
    expect(states.has(true)).toBe(true);
    expect(states.has(false)).toBe(true);
  });

  it('formats countdowns cleanly', () => {
    expect(formatCountdown(42)).toBe('42s');
    expect(formatCountdown(125)).toBe('2m 5s');
    expect(formatCountdown(3660)).toBe('1h 1m');
  });
});
