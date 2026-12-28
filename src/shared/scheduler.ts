import type { StageInstance } from './types';

export type PresencePhase = 'hidden' | 'entering' | 'active' | 'exiting';

export interface PresenceEvaluation {
  visible: boolean;
  phase: PresencePhase;
  phaseProgress: number; // 0..1
  showBubble: boolean;
  nextTriggerInSec?: number;
  summoned?: boolean;
}

const ENTER_MS = 650;
const EXIT_MS = 550;

export function parseClockMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 0;
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  return h * 60 + m;
}

export function isWithinScheduleWindow(nowMs: number, startHHMM: string, endHHMM: string): boolean {
  const d = new Date(nowMs);
  const current = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  const start = parseClockMinutes(startHHMM);
  const end = parseClockMinutes(endHHMM);

  if (start === end) return true; // full 24h
  if (start < end) {
    return current >= start && current < end;
  }
  // Overnight window, e.g. 22:00 -> 06:00
  return current >= start || current < end;
}

function secondsUntilNextWindowStart(nowMs: number, startHHMM: string): number {
  const d = new Date(nowMs);
  const currentSec = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  const startSec = parseClockMinutes(startHHMM) * 60;
  let diff = startSec - currentSec;
  if (diff <= 0) diff += 86400;
  return Math.round(diff);
}

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

/**
 * Deterministic presence state machine shared by the Studio Blueprint preview
 * and the Live Desktop Overlay.
 */
export function evaluateInstancePresence(
  instance: StageInstance,
  nowMs: number,
  summonUntilMs?: number
): PresenceEvaluation {
  // Manual summon overrides schedule/enabled-hidden phases (still respects enabled).
  if (!instance.enabled) {
    return { visible: false, phase: 'hidden', phaseProgress: 0, showBubble: false };
  }

  if (summonUntilMs && summonUntilMs > nowMs) {
    const remainingMs = summonUntilMs - nowMs;
    const totalAssumeMs = 8000;
    const elapsedMs = Math.max(0, totalAssumeMs - remainingMs);
    if (remainingMs <= EXIT_MS) {
      return {
        visible: true,
        phase: 'exiting',
        phaseProgress: clamp01(1 - remainingMs / EXIT_MS),
        showBubble: Boolean(instance.bubbleText?.trim()),
        summoned: true,
      };
    }
    if (elapsedMs < ENTER_MS) {
      return {
        visible: true,
        phase: 'entering',
        phaseProgress: clamp01(elapsedMs / ENTER_MS),
        showBubble: Boolean(instance.bubbleText?.trim()),
        summoned: true,
      };
    }
    return {
      visible: true,
      phase: 'active',
      phaseProgress: 1,
      showBubble: Boolean(instance.bubbleText?.trim()),
      summoned: true,
    };
  }

  switch (instance.presence) {
    case 'always': {
      return {
        visible: true,
        phase: 'active',
        phaseProgress: 1,
        showBubble: false,
      };
    }

    case 'schedule': {
      const active = isWithinScheduleWindow(nowMs, instance.scheduleStart, instance.scheduleEnd);
      if (active) {
        return { visible: true, phase: 'active', phaseProgress: 1, showBubble: false };
      }
      return {
        visible: false,
        phase: 'hidden',
        phaseProgress: 0,
        showBubble: false,
        nextTriggerInSec: secondsUntilNextWindowStart(nowMs, instance.scheduleStart),
      };
    }

    case 'peekaboo': {
      const periodMs = Math.max(5000, instance.peekEveryMinutes * 60_000);
      const showMs = Math.min(periodMs, Math.max(2000, instance.peekDurationSeconds * 1000));
      // Offset deterministically per instance id so multiple pets don't all pop together.
      const offsetMs = hashOffsetMs(instance.id, periodMs);
      const cyclePos = ((nowMs + offsetMs) % periodMs + periodMs) % periodMs;

      if (cyclePos >= showMs) {
        return {
          visible: false,
          phase: 'hidden',
          phaseProgress: 0,
          showBubble: false,
          nextTriggerInSec: Math.ceil((periodMs - cyclePos) / 1000),
        };
      }

      const enterDur = Math.min(ENTER_MS, showMs * 0.25);
      const exitDur = Math.min(EXIT_MS, showMs * 0.25);

      if (cyclePos < enterDur) {
        return {
          visible: true,
          phase: 'entering',
          phaseProgress: clamp01(cyclePos / enterDur),
          showBubble: false,
        };
      }
      if (cyclePos > showMs - exitDur) {
        return {
          visible: true,
          phase: 'exiting',
          phaseProgress: clamp01((cyclePos - (showMs - exitDur)) / exitDur),
          showBubble: false,
        };
      }
      return {
        visible: true,
        phase: 'active',
        phaseProgress: 1,
        showBubble: false,
      };
    }

    case 'break_reminder': {
      const periodMs = Math.max(10_000, instance.breakEveryMinutes * 60_000);
      const showMs = Math.min(periodMs, Math.max(5000, instance.peekDurationSeconds * 1000));
      const cyclePos = ((nowMs % periodMs) + periodMs) % periodMs;

      if (cyclePos >= showMs) {
        return {
          visible: false,
          phase: 'hidden',
          phaseProgress: 0,
          showBubble: false,
          nextTriggerInSec: Math.ceil((periodMs - cyclePos) / 1000),
        };
      }

      const enterDur = Math.min(ENTER_MS, showMs * 0.2);
      const exitDur = Math.min(EXIT_MS, showMs * 0.2);
      const hasBubble = Boolean(instance.bubbleText?.trim());

      if (cyclePos < enterDur) {
        return {
          visible: true,
          phase: 'entering',
          phaseProgress: clamp01(cyclePos / enterDur),
          showBubble: hasBubble,
        };
      }
      if (cyclePos > showMs - exitDur) {
        return {
          visible: true,
          phase: 'exiting',
          phaseProgress: clamp01((cyclePos - (showMs - exitDur)) / exitDur),
          showBubble: hasBubble,
        };
      }
      return {
        visible: true,
        phase: 'active',
        phaseProgress: 1,
        showBubble: hasBubble,
      };
    }
  }
}

function hashOffsetMs(id: string, periodMs: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % Math.max(1, Math.floor(periodMs));
}

export function formatCountdown(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return '';
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m ${Math.round(seconds % 60)}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}
