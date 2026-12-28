import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpLeft,
  ArrowUpRight,
  Check,
  EyeOff,
  Move,
} from 'lucide-react';
import type { PokoState, ScreenCorner, StageInstance } from '../../shared/types';
import { computeDodgeOffsetPx, isCursorNearPet } from '../../shared/placement';
import { evaluateInstancePresence } from '../../shared/scheduler';
import { pokoApi } from '../api';
import { CompanionRenderer } from '../components/CompanionRenderer';

const CORNER_BUTTONS: Array<{ corner: ScreenCorner; label: string; Icon: typeof ArrowUpLeft }> = [
  { corner: 'top-left', label: 'Top-Left', Icon: ArrowUpLeft },
  { corner: 'top-right', label: 'Top-Right', Icon: ArrowUpRight },
  { corner: 'bottom-left', label: 'Bottom-Left', Icon: ArrowDownLeft },
  { corner: 'bottom-right', label: 'Bottom-Right', Icon: ArrowDownRight },
];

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

  const pointerRef = useRef({ x: 0.5, y: 0.5, inside: false });
  const stateRef = useRef<PokoState | null>(null);
  const summonMapRef = useRef<Record<string, number>>({});
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dodgeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const flipRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const motionOffsetRefs = useRef<Map<string, { dx: number; dy: number }>>(new Map());
  const lastNearMsRef = useRef<Map<string, number>>(new Map());
  const nudgeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nudgeToggleRef = useRef(0);
  const lastHitRectsRef = useRef<string | null>(null);
  stateRef.current = state;
  summonMapRef.current = summonMap;

  // Tell the main process where pets are so only those pixels catch the mouse
  // (layer-shell overlay); the rest of the screen stays click-through.
  const publishHitRects = () => {
    const cur = stateRef.current;
    let rects = '';
    if (
      cur &&
      cur.settings.overlayEnabled &&
      !cur.settings.overlayInteractive &&
      cur.settings.dodgeCursorMode === 'off'
    ) {
      const parts: string[] = [];
      for (const el of itemRefs.current.values()) {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const pad = 4;
        const x = Math.max(0, Math.floor(r.left - pad));
        const y = Math.max(0, Math.floor(r.top - pad));
        const w = Math.ceil(r.width + pad * 2);
        const h = Math.ceil(r.height + pad * 2);
        parts.push(`${x},${y},${w},${h}`);
      }
      rects = parts.join(';');
    }
    if (rects === lastHitRectsRef.current) return;
    lastHitRectsRef.current = rects;
    pokoApi.setOverlayHitRects(rects);
  };

  useLayoutEffect(() => {
    publishHitRects();
  });

  const resetAllDodgeStyles = () => {
    for (const el of dodgeRefs.current.values()) {
      el.style.transform = '';
      el.style.opacity = '1';
    }
    lastNearMsRef.current.clear();
  };

  const applyDodgeForCursor = (pt: { x: number; y: number; inside?: boolean }) => {
    const cur = stateRef.current;
    if (
      !cur ||
      !cur.settings.overlayEnabled ||
      cur.settings.overlayInteractive ||
      cur.settings.dodgeCursorMode === 'off'
    ) {
      resetAllDodgeStyles();
      return;
    }

    const now = Date.now();
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const cursorPx = { x: pt.x * w, y: pt.y * h };
    const inside = pt.inside !== false;
    const mode = cur.settings.dodgeCursorMode;

    for (const inst of cur.instances) {
      const dodgeEl = dodgeRefs.current.get(inst.id);
      if (!dodgeEl) continue;

      const ev = evaluateInstancePresence(inst, now, summonMapRef.current[inst.id]);
      if (!ev.visible) {
        dodgeEl.style.transform = '';
        dodgeEl.style.opacity = '1';
        lastNearMsRef.current.delete(inst.id);
        continue;
      }

      const sizePx = Math.round(188 * inst.scale);
      const motion = motionOffsetRefs.current.get(inst.id) ?? { dx: 0, dy: 0 };
      const anchorX = (inst.x / 100) * w + motion.dx;
      const anchorY = (inst.y / 100) * h + motion.dy;
      const petBox = {
        left: anchorX - sizePx * 0.5,
        top: anchorY - sizePx * 0.88,
        width: sizePx,
        height: sizePx,
      };

      const near = inside && isCursorNearPet(cursorPx, petBox, 16);
      if (near) {
        lastNearMsRef.current.set(inst.id, now);
        if (mode === 'dodge') {
          const offsetPx = computeDodgeOffsetPx(anchorX, w, sizePx);
          dodgeEl.style.transform = `translate3d(${offsetPx}px, 0px, 0)`;
          dodgeEl.style.opacity = '0.28';
        } else {
          dodgeEl.style.transform = '';
          dodgeEl.style.opacity = '0.18';
        }
      } else {
        const lastNear = lastNearMsRef.current.get(inst.id) ?? 0;
        if (lastNear === 0 || now - lastNear > 350) {
          dodgeEl.style.transform = '';
          dodgeEl.style.opacity = '1';
          lastNearMsRef.current.delete(inst.id);
        }
      }
    }
  };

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
      pointerRef.current.inside = pt.inside !== false;
      applyDodgeForCursor(pt);
    });
    const unsubNudge = pokoApi.onNudgeFrame(() => {
      // Force a genuine 1x1 buffer commit so Wayland flushes the updated empty/active
      // wl_surface input region immediately even when pets are static.
      const canvas = nudgeCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          nudgeToggleRef.current = nudgeToggleRef.current ? 0 : 1;
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = nudgeToggleRef.current ? 'rgba(0,0,0,0.004)' : 'rgba(0,0,0,0.008)';
          ctx.fillRect(0, 0, 1, 1);
          requestAnimationFrame(() => {
            ctx.clearRect(0, 0, 1, 1);
          });
        }
      }
      document.body.style.transform = 'translateZ(0)';
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.body.style.transform = '';
        });
      });
    });
    return () => {
      unsubState();
      unsubSummon();
      unsubCursor();
      unsubNudge();
    };
  }, []);

  // Reset dodge transforms whenever interactive drag mode turns on or dodge is turned off.
  useEffect(() => {
    if (
      !state ||
      !state.settings.overlayEnabled ||
      state.settings.overlayInteractive ||
      state.settings.dodgeCursorMode === 'off'
    ) {
      resetAllDodgeStyles();
    } else if (pointerRef.current.inside) {
      applyDodgeForCursor(pointerRef.current);
    }
  }, [state?.settings.overlayEnabled, state?.settings.overlayInteractive, state?.settings.dodgeCursorMode]);

  // Fast Esc / Enter exit from Drag Mode.
  useEffect(() => {
    if (!state?.settings.overlayEnabled || !state.settings.overlayInteractive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        void pokoApi.setOverlayInteractive(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state?.settings.overlayEnabled, state?.settings.overlayInteractive]);

  useEffect(() => {
    if (!state?.settings.overlayInteractive) return;
    const onMove = (e: PointerEvent) => {
      pointerRef.current.x = Math.max(0, Math.min(1, e.clientX / Math.max(1, window.innerWidth)));
      pointerRef.current.y = Math.max(0, Math.min(1, e.clientY / Math.max(1, window.innerHeight)));
      pointerRef.current.inside = true;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [state?.settings.overlayInteractive]);

  // Window-level drag tracking: robust even when the pointer outruns the pet element
  // (forwarded layer-shell input can't always use pointer capture).
  useEffect(() => {
    if (!dragState) return;
    const drag = dragState;
    const onMove = (e: PointerEvent | MouseEvent) => {
      const dxPct = ((e.clientX - drag.startX) / Math.max(1, window.innerWidth)) * 100;
      const dyPct = ((e.clientY - drag.startY) / Math.max(1, window.innerHeight)) * 100;
      const nextX = Math.max(2, Math.min(98, drag.origX + dxPct));
      const nextY = Math.max(4, Math.min(98, drag.origY + dyPct));
      setState((prev) =>
        prev
          ? {
              ...prev,
              instances: prev.instances.map((i) =>
                i.id === drag.instanceId ? { ...i, x: nextX, y: nextY } : i
              ),
            }
          : prev
      );
    };
    let finished = false;
    const onEnd = () => {
      if (finished) return;
      finished = true;
      setDragState(null);
      const latest = stateRef.current?.instances.find((i) => i.id === drag.instanceId);
      if (latest) {
        void pokoApi.upsertInstance({
          ...latest,
          x: Math.round(latest.x * 10) / 10,
          y: Math.round(latest.y * 10) / 10,
        });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [dragState]);

  // Zero-React-re-render patrol/roam motion loop (runs ONLY when needed).
  useEffect(() => {
    if (!state || !state.settings.overlayEnabled || state.settings.overlayInteractive) {
      for (const el of itemRefs.current.values()) {
        el.style.transform = 'translate(-50%, -88%) translate3d(0px, 0px, 0)';
      }
      for (const el of flipRefs.current.values()) {
        el.style.transform = '';
      }
      motionOffsetRefs.current.clear();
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
      motionOffsetRefs.current.clear();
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
          motionOffsetRefs.current.set(inst.id, { dx, dy: 0 });
          outer.style.transform = `translate(-50%, -88%) translate3d(${dx.toFixed(1)}px, 0px, 0)`;
          if (inner) {
            inner.style.transform = facingLeft ? 'scaleX(-1)' : '';
          }
        } else if (inst.behavior === 'roam') {
          const wx = Math.sin(t * spd * 0.85) * 95;
          const wy = Math.cos(t * spd * 0.6) * 50;
          const facingLeft = Math.cos(t * spd * 0.85) < 0;
          motionOffsetRefs.current.set(inst.id, { dx: wx, dy: wy });
          outer.style.transform = `translate(-50%, -88%) translate3d(${wx.toFixed(1)}px, ${wy.toFixed(1)}px, 0)`;
          if (inner) {
            inner.style.transform = facingLeft ? 'scaleX(-1)' : '';
          }
        } else {
          motionOffsetRefs.current.set(inst.id, { dx: 0, dy: 0 });
          outer.style.transform = 'translate(-50%, -88%) translate3d(0px, 0px, 0)';
          if (inner) inner.style.transform = '';
        }
      }
      publishHitRects();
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
    return (
      <div className="w-screen h-screen bg-transparent pointer-events-none">
        <canvas
          ref={nudgeCanvasRef}
          width={1}
          height={1}
          className="fixed top-0 left-0 w-px h-px pointer-events-none"
        />
      </div>
    );
  }

  const interactive = state.settings.overlayInteractive;

  const handleDragStart = (inst: StageInstance, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // synthetic (forwarded) pointers may not support capture; drag still works
    }
    setDragState({
      instanceId: inst.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: inst.x,
      origY: inst.y,
    });
  };

  return (
    <div
      className="relative w-screen h-screen overflow-hidden select-none"
      style={{
        background: interactive ? 'rgba(31, 28, 24, 0.08)' : 'transparent',
        pointerEvents: interactive ? 'auto' : 'none',
      }}
      onPointerDown={(e) => {
        // Clicking empty backdrop exits Drag Mode right back to pure click-through Sticker Mode.
        if (interactive && e.target === e.currentTarget) {
          void pokoApi.setOverlayInteractive(false);
        }
      }}
    >
      <canvas
        ref={nudgeCanvasRef}
        width={1}
        height={1}
        className="fixed top-0 left-0 w-px h-px pointer-events-none"
      />

      {interactive && (
        <div
          className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-full bg-[#FFFDF9] text-[#1F1C18] border-2 border-[#1F1C18] shadow-[0_4px_0_rgba(31,28,24,0.2)]"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 pr-1">
            <Move className="w-4 h-4 text-[#E85D3F]" />
            <span className="text-[12.5px] font-semibold whitespace-nowrap">
              Drag pets anywhere
            </span>
          </div>

          <div className="h-4 w-px bg-[#E4DDD0]" />

          <div className="flex items-center gap-1">
            {CORNER_BUTTONS.map(({ corner, label, Icon }) => (
              <button
                key={corner}
                onClick={() => void pokoApi.movePetsToCorner(corner)}
                className="p-1.5 rounded-full bg-[#EFEAE0] text-[#1F1C18] hover:bg-[#E4DDD0] cursor-pointer transition"
                title={`Move pets to ${label}`}
                aria-label={`Move pets to ${label}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>

          <button
            onClick={() => void pokoApi.hopPetsOutOfWay()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFEAE0] text-[#1F1C18] text-[11.5px] font-semibold cursor-pointer hover:bg-[#E4DDD0] whitespace-nowrap"
            title="Move all pets to the opposite side of the screen"
          >
            <ArrowLeftRight className="w-3 h-3" />
            Other Side
          </button>

          <button
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E85D3F] text-white text-[12px] font-semibold cursor-pointer hover:brightness-105 whitespace-nowrap"
            onClick={() => void pokoApi.setOverlayInteractive(false)}
          >
            <Check className="w-3.5 h-3.5" />
            Done (Esc)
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
              cursor: dragState?.instanceId === inst.id ? 'grabbing' : 'grab',
              pointerEvents: 'auto',
            }}
            className={
              interactive
                ? 'rounded-2xl ring-2 ring-dashed ring-[#E85D3F]/80 bg-[#FFFDF9]/10 p-1'
                : ''
            }
            onPointerDown={(e) => handleDragStart(inst, e)}
          >
            <div
              ref={(el) => {
                if (el) dodgeRefs.current.set(inst.id, el);
                else dodgeRefs.current.delete(inst.id);
              }}
              style={{
                transition:
                  'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
              }}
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
            </div>
            {interactive && (
              <div
                className="absolute -bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1 rounded-full bg-[#1F1C18] text-[#FFFDF9] text-[10px] font-mono-num whitespace-nowrap shadow-md"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <span className="px-0.5">
                  {companion.name} · {Math.round(inst.x)}%, {Math.round(inst.y)}%
                </span>
                <button
                  onClick={() => void pokoApi.hopPetsOutOfWay(inst.id)}
                  className="p-0.5 rounded-full hover:bg-white/20 cursor-pointer"
                  title={`Move ${companion.name} to the other side`}
                  aria-label={`Move ${companion.name} to the other side`}
                >
                  <ArrowLeftRight className="w-3 h-3" />
                </button>
                <button
                  onClick={() => void pokoApi.upsertInstance({ ...inst, enabled: false })}
                  className="p-0.5 rounded-full hover:bg-white/20 cursor-pointer"
                  title={`Hide ${companion.name}`}
                  aria-label={`Hide ${companion.name}`}
                >
                  <EyeOff className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
