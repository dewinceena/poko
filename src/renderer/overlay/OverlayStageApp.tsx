import { useEffect, useRef, useState } from 'react';
import { Check, Move } from 'lucide-react';
import type { PokoState, StageInstance } from '../../shared/types';
import { evaluateInstancePresence } from '../../shared/scheduler';
import { pokoApi } from '../api';
import { CompanionRenderer } from '../components/CompanionRenderer';

export function OverlayStageApp() {
  const [state, setState] = useState<PokoState | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [summonMap, setSummonMap] = useState<Record<string, number>>({});
  const [dragState, setDragState] = useState<{
    instanceId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const pointerRef = useRef({ x: 0.5, y: 0.5 });
  const stateRef = useRef<PokoState | null>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const flipRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  stateRef.current = state;

  useEffect(() => {
    void pokoApi.getState().then(setState);
    const unsubState = pokoApi.onStateUpdated((next) => setState(next));
    const unsubSummon = pokoApi.onSummon(({ instanceId, untilMs }) => {
      setNowMs(Date.now());
      setSummonMap((prev) => ({ ...prev, [instanceId]: untilMs }));
    });
    const unsubCursor = pokoApi.onCursorPoint((pt) => {
      pointerRef.current.x = pt.x;
      pointerRef.current.y = pt.y;
    });
    const unsubNudge = pokoApi.onNudgeFrame(() => {
      // Force Wayland to commit updated empty/active input region on the very next frame.
      document.body.style.transform = 'translateZ(0)';
      requestAnimationFrame(() => {
        document.body.style.transform = '';
      });
    });
    return () => {
      unsubState();
      unsubSummon();
      unsubCursor();
      unsubNudge();
    };
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerRef.current.x = Math.max(0, Math.min(1, e.clientX / Math.max(1, window.innerWidth)));
      pointerRef.current.y = Math.max(0, Math.min(1, e.clientY / Math.max(1, window.innerHeight)));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  // Zero-React-re-render patrol/roam motion loop (runs ONLY when needed).
  useEffect(() => {
    if (!state || !state.settings.overlayEnabled || state.settings.overlayInteractive) {
      for (const el of itemRefs.current.values()) {
        el.style.transform = 'translate(-50%, -88%) translate3d(0px, 0px, 0)';
      }
      for (const el of flipRefs.current.values()) {
        el.style.transform = '';
      }
      return;
    }

    const movingInstances = state.instances.filter(
      (i) => i.enabled && (i.behavior === 'patrol' || i.behavior === 'roam')
    );
    if (movingInstances.length === 0) {
      for (const el of itemRefs.current.values()) {
        el.style.transform = 'translate(-50%, -88%) translate3d(0px, 0px, 0)';
      }
      for (const el of flipRefs.current.values()) {
        el.style.transform = '';
      }
      return;
    }

    const minFrameMs = 1000 / (state.settings.lowPowerMode ? 24 : 30);
    let raf = 0;
    let lastDraw = 0;
    const start = performance.now();

    const tick = (perf: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      if (lastDraw !== 0 && perf - lastDraw < minFrameMs) return;
      lastDraw = perf;

      const cur = stateRef.current;
      if (!cur || cur.settings.overlayInteractive) return;
      const t = (perf - start) / 1000;

      for (const inst of cur.instances) {
        if (!inst.enabled) continue;
        const outer = itemRefs.current.get(inst.id);
        const inner = flipRefs.current.get(inst.id);
        if (!outer) continue;

        const spd = 0.25 + inst.energy * 0.22;
        if (inst.behavior === 'patrol') {
          const dx = Math.sin(t * spd) * 120;
          const facingLeft = Math.cos(t * spd) < 0;
          outer.style.transform = `translate(-50%, -88%) translate3d(${dx.toFixed(1)}px, 0px, 0)`;
          if (inner) {
            inner.style.transform = facingLeft ? 'scaleX(-1)' : '';
          }
        } else if (inst.behavior === 'roam') {
          const wx = Math.sin(t * spd * 0.85) * 95;
          const wy = Math.cos(t * spd * 0.6) * 50;
          const facingLeft = Math.cos(t * spd * 0.85) < 0;
          outer.style.transform = `translate(-50%, -88%) translate3d(${wx.toFixed(1)}px, ${wy.toFixed(1)}px, 0)`;
          if (inner) {
            inner.style.transform = facingLeft ? 'scaleX(-1)' : '';
          }
        } else {
          outer.style.transform = 'translate(-50%, -88%) translate3d(0px, 0px, 0)';
          if (inner) inner.style.transform = '';
        }
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state]);

  // Smart presence clock: 0 wakeups when all enabled companions are "always" & unsummoned;
  // 30 FPS only during brief entering/exiting transitions; 1 Hz otherwise.
  useEffect(() => {
    if (!state || !state.settings.overlayEnabled || state.settings.overlayInteractive) return;

    const now = Date.now();
    const hasScheduled = state.instances.some((i) => i.enabled && i.presence !== 'always');
    const hasActiveSummon = Object.values(summonMap).some((until) => until > now);
    if (!hasScheduled && !hasActiveSummon) return;

    const inTransition = state.instances.some((inst) => {
      if (!inst.enabled) return false;
      const ev = evaluateInstancePresence(inst, now, summonMap[inst.id]);
      return ev.phase === 'entering' || ev.phase === 'exiting';
    });

    const intervalMs = inTransition ? 33 : 1000;
    const id = setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      setSummonMap((prev) => {
        const entries = Object.entries(prev);
        if (entries.length === 0) return prev;
        const alive = entries.filter(([, until]) => until > nextNow);
        return alive.length === entries.length ? prev : Object.fromEntries(alive);
      });
    }, intervalMs);

    return () => clearInterval(id);
  }, [state, summonMap, nowMs]);

  if (!state || !state.settings.overlayEnabled) {
    return <div className="w-screen h-screen bg-transparent" />;
  }

  const interactive = state.settings.overlayInteractive;

  const handleDragStart = (inst: StageInstance, e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      instanceId: inst.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: inst.x,
      origY: inst.y,
    });
  };

  const handleDragMove = (inst: StageInstance, e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState || dragState.instanceId !== inst.id) return;
    const dxPct = ((e.clientX - dragState.startX) / Math.max(1, window.innerWidth)) * 100;
    const dyPct = ((e.clientY - dragState.startY) / Math.max(1, window.innerHeight)) * 100;
    const nextX = Math.max(2, Math.min(98, dragState.origX + dxPct));
    const nextY = Math.max(4, Math.min(98, dragState.origY + dyPct));
    setState((prev) =>
      prev
        ? {
            ...prev,
            instances: prev.instances.map((i) =>
              i.id === inst.id ? { ...i, x: nextX, y: nextY } : i
            ),
          }
        : prev
    );
  };

  const handleDragEnd = (inst: StageInstance) => {
    if (!dragState || dragState.instanceId !== inst.id) return;
    setDragState(null);
    const latest = state.instances.find((i) => i.id === inst.id);
    if (latest) {
      void pokoApi.upsertInstance({
        ...latest,
        x: Math.round(latest.x * 10) / 10,
        y: Math.round(latest.y * 10) / 10,
      });
    }
  };

  return (
    <div
      className="relative w-screen h-screen overflow-hidden select-none"
      style={{
        background: interactive ? 'rgba(31, 28, 24, 0.08)' : 'transparent',
      }}
    >
      {interactive && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2 rounded-full bg-[#FFFDF9] text-[#1F1C18] border-2 border-[#1F1C18] shadow-[0_4px_0_rgba(31,28,24,0.2)]">
          <Move className="w-4 h-4 text-[#E85D3F]" />
          <span className="text-[13px] font-semibold">
            Drag companions anywhere on screen
          </span>
          <button
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E85D3F] text-white text-[12px] font-semibold cursor-pointer hover:brightness-105"
            onClick={() => void pokoApi.setOverlayInteractive(false)}
          >
            <Check className="w-3.5 h-3.5" />
            Lock &amp; Play
          </button>
        </div>
      )}

      {state.instances.map((inst) => {
        const companion = state.companions.find((c) => c.id === inst.companionId);
        if (!companion) return null;

        const evalPresence = interactive
          ? { visible: true, phase: 'active' as const, phaseProgress: 1, showBubble: false }
          : evaluateInstancePresence(inst, nowMs, summonMap[inst.id]);

        if (!evalPresence.visible) return null;

        const sizePx = Math.round(188 * inst.scale);

        return (
          <div
            key={inst.id}
            ref={(el) => {
              if (el) itemRefs.current.set(inst.id, el);
              else itemRefs.current.delete(inst.id);
            }}
            style={{
              position: 'fixed',
              left: `${inst.x}%`,
              top: `${inst.y}%`,
              zIndex: inst.zIndex,
              transform: 'translate(-50%, -88%) translate3d(0px, 0px, 0)',
              cursor: interactive ? 'grab' : 'default',
              pointerEvents: interactive ? 'auto' : 'none',
            }}
            className={
              interactive
                ? 'rounded-2xl ring-2 ring-dashed ring-[#E85D3F]/80 bg-[#FFFDF9]/10 p-1'
                : ''
            }
            onPointerDown={(e) => handleDragStart(inst, e)}
            onPointerMove={(e) => handleDragMove(inst, e)}
            onPointerUp={() => handleDragEnd(inst)}
            onPointerCancel={() => handleDragEnd(inst)}
          >
            <div
              ref={(el) => {
                if (el) flipRefs.current.set(inst.id, el);
                else flipRefs.current.delete(inst.id);
              }}
            >
              <CompanionRenderer
                companion={companion}
                instance={inst}
                presence={evalPresence}
                sizePx={sizePx}
                pointerRef={pointerRef}
                lowPowerMode={state.settings.lowPowerMode}
              />
            </div>
            {interactive && (
              <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[#1F1C18] text-[#FFFDF9] text-[10px] font-mono-num whitespace-nowrap">
                {companion.name} · {Math.round(inst.x)}%, {Math.round(inst.y)}%
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
