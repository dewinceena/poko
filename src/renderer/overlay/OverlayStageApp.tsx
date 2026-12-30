import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpLeft,
  ArrowUpRight,
  Check,
  EyeOff,
  Move,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  OverlayAtlasTile,
  PokopuffState,
  ProceduralMood,
  ScreenCorner,
  StageInstance,
} from '../../shared/types';
import { computeDodgeOffsetPx, isCursorNearPet } from '../../shared/placement';
import { createMotionState, stepMotion, type MotionState } from '../../shared/motion';
import { evaluateInstancePresence } from '../../shared/scheduler';
import { pokopuffApi } from '../api';
import { CompanionRenderer } from '../components/CompanionRenderer';

const CORNER_BUTTONS: Array<{ corner: ScreenCorner; label: string; Icon: typeof ArrowUpLeft }> = [
  { corner: 'top-left', label: 'Top-Left', Icon: ArrowUpLeft },
  { corner: 'top-right', label: 'Top-Right', Icon: ArrowUpRight },
  { corner: 'bottom-left', label: 'Bottom-Left', Icon: ArrowDownLeft },
  { corner: 'bottom-right', label: 'Bottom-Right', Icon: ArrowDownRight },
];

const QUICK_MOODS: Array<{ id: ProceduralMood; label: string }> = [
  { id: 'idle', label: 'Calm' },
  { id: 'happy', label: 'Happy' },
  { id: 'curious', label: 'Curious' },
  { id: 'excited', label: 'Zoomies' },
  { id: 'dance', label: 'Groove' },
  { id: 'sleepy', label: 'Sleepy' },
];

const DRAG_THRESHOLD_PX = 5;
const ATLAS_GUTTER = 8;
const ATLAS_MAX_ROW_W = 1200;
const ATLAS_PET_PAD = 24;
const ATLAS_MENU_W = 216;
const ATLAS_MENU_H = 256;

interface AtlasPetSlot {
  inst: StageInstance;
  ax: number;
  ay: number;
  w: number;
  h: number;
  pad: number;
  sizePx: number;
}

interface AtlasMenuSlot {
  ax: number;
  ay: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
}

function getOverlayInitParams(): {
  monitorId: string;
  isAtlas: boolean;
  width: number;
  height: number;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    return {
      monitorId: params.get('monitor') || 'primary',
      isAtlas: params.get('atlas') === '1',
      width: Math.max(100, Number(params.get('sw')) || window.innerWidth || 1920),
      height: Math.max(100, Number(params.get('sh')) || window.innerHeight || 1080),
    };
  } catch {
    return { monitorId: 'primary', isAtlas: false, width: 1920, height: 1080 };
  }
}

export function OverlayStageApp() {
  const initParams = useMemo(() => getOverlayInitParams(), []);
  const monitorId = initParams.monitorId;
  const isAtlas = initParams.isAtlas;
  const [screenSize, setScreenSize] = useState({
    width: initParams.width,
    height: initParams.height,
  });
  const [state, setState] = useState<PokopuffState | null>(null);
  const [connectedMonitorIds, setConnectedMonitorIds] = useState<Set<string> | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [summonMap, setSummonMap] = useState<Record<string, number>>({});
  const [contextMenu, setContextMenu] = useState<{
    instanceId: string;
    x: number;
    y: number;
  } | null>(null);
  const [dragState, setDragState] = useState<{
    instanceId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    active: boolean;
  } | null>(null);

  const pointerRef = useRef({ x: 0.5, y: 0.5, inside: false });
  const stateRef = useRef<PokopuffState | null>(null);
  const summonMapRef = useRef<Record<string, number>>({});
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dodgeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const flipRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const menuRef = useRef<HTMLDivElement | null>(null);
  const motionOffsetRefs = useRef<Map<string, { dx: number; dy: number }>>(new Map());
  const dodgeOffsetRefs = useRef<Map<string, number>>(new Map());
  const motionStateRefs = useRef<Map<string, MotionState>>(new Map());
  const lastNearMsRef = useRef<Map<string, number>>(new Map());
  const suppressClickRef = useRef(false);
  const dragActiveRef = useRef(false);
  const dragDraftPosRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const atlasDragRef = useRef<{
    instanceId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    active: boolean;
  } | null>(null);
  const lastScreenPointerRef = useRef({ x: 0, y: 0 });
  const screenSizeRef = useRef(screenSize);
  screenSizeRef.current = screenSize;
  const atlasPackRef = useRef<{
    atlasW: number;
    atlasH: number;
    pets: AtlasPetSlot[];
    menu: AtlasMenuSlot | null;
  }>({ atlasW: 64, atlasH: 64, pets: [], menu: null });
  const lastAtlasKeyRef = useRef<string | null>(null);
  const lastAtlasTilesRef = useRef<OverlayAtlasTile[]>([]);
  const nudgeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nudgeToggleRef = useRef(0);
  const lastHitRectsRef = useRef<string | null>(null);
  const lastHitRectPublishMsRef = useRef(0);
  const lastPaintRectsRef = useRef<string | null>(null);
  const lastPaintRectPublishMsRef = useRef(0);
  const inTransitionRef = useRef(false);
  const lastActiveSentRef = useRef<boolean | null>(null);
  stateRef.current = state;
  summonMapRef.current = summonMap;

  // Filter instances belonging to this monitor. Orphaned monitorIds fall back to primary.
  const monitorInstances = useMemo(() => {
    if (!state) return [];
    return state.instances.filter((inst) => {
      const target = inst.monitorId || 'primary';
      if (target === monitorId) return true;
      if (monitorId === 'primary' && connectedMonitorIds && !connectedMonitorIds.has(target)) {
        return true;
      }
      return false;
    });
  }, [state, monitorId, connectedMonitorIds]);

  const monitorInstancesRef = useRef<StageInstance[]>([]);
  monitorInstancesRef.current = monitorInstances;

  const publishAtlasLayout = (quantizeHit = false) => {
    if (!isAtlas) return;
    const cur = stateRef.current;
    const pack = atlasPackRef.current;
    const sz = screenSizeRef.current;
    const tiles: OverlayAtlasTile[] = [];
    const hitParts: string[] = [];
    const q = (v: number) => (quantizeHit ? Math.round(v / 4) * 4 : v);
    const wantsHits = Boolean(
      cur &&
        cur.settings.overlayEnabled &&
        !cur.settings.overlayInteractive &&
        cur.settings.dodgeCursorMode === 'off'
    );

    if (cur && cur.settings.overlayEnabled && !cur.settings.overlayInteractive) {
      for (const slot of pack.pets) {
        const inst =
          monitorInstancesRef.current.find((i) => i.id === slot.inst.id) ?? slot.inst;
        const motion = motionOffsetRefs.current.get(inst.id) ?? { dx: 0, dy: 0 };
        const dodgePx = dodgeOffsetRefs.current.get(inst.id) ?? 0;
        const anchorX = (inst.x / 100) * sz.width + motion.dx + dodgePx;
        const anchorY = (inst.y / 100) * sz.height + motion.dy;
        const petLeft = anchorX - slot.sizePx * 0.5;
        const petTop = anchorY - slot.sizePx * 0.88;
        const dx = Math.round(petLeft - (slot.w - slot.sizePx) / 2);
        const dy = Math.round(petTop - (slot.h - slot.pad - slot.sizePx));
        tiles.push({
          id: inst.id,
          ax: slot.ax,
          ay: slot.ay,
          w: slot.w,
          h: slot.h,
          dx,
          dy,
        });
        if (wantsHits) {
          const hx = Math.max(0, q(Math.floor(petLeft - 4)));
          const hy = Math.max(0, q(Math.floor(petTop - 4)));
          const hw = Math.max(4, q(Math.ceil(slot.sizePx + 8)));
          const hh = Math.max(4, q(Math.ceil(slot.sizePx + 8)));
          hitParts.push(`${hx},${hy},${hw},${hh}`);
        }
      }
      if (pack.menu) {
        tiles.push({
          id: '__menu__',
          ax: pack.menu.ax,
          ay: pack.menu.ay,
          w: pack.menu.w,
          h: pack.menu.h,
          dx: pack.menu.dx,
          dy: pack.menu.dy,
        });
        if (wantsHits) {
          hitParts.push(
            `${Math.max(0, Math.floor(pack.menu.dx + 4))},${Math.max(0, Math.floor(pack.menu.dy + 4))},${pack.menu.w - 8},${pack.menu.h - 8}`
          );
        }
      }
    }

    lastAtlasTilesRef.current = tiles;
    const key = `${pack.atlasW}x${pack.atlasH}|${tiles
      .map((t) => `${t.id}:${t.ax},${t.ay},${t.w},${t.h},${t.dx},${t.dy}`)
      .join(';')}`;
    if (key !== lastAtlasKeyRef.current) {
      lastAtlasKeyRef.current = key;
      pokopuffApi.setOverlayAtlasLayout({
        atlasW: pack.atlasW,
        atlasH: pack.atlasH,
        tiles,
      });
    }

    const hitStr = hitParts.join(';');
    if (hitStr !== lastHitRectsRef.current) {
      lastHitRectsRef.current = hitStr;
      pokopuffApi.setOverlayHitRects(hitStr);
    }
  };

  const publishHitRects = (quantize = false) => {
    if (isAtlas) {
      publishAtlasLayout(quantize);
      return;
    }
    const cur = stateRef.current;
    let rects = '';
    const q = (v: number) => (quantize ? Math.round(v / 4) * 4 : v);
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
        const x = Math.max(0, q(Math.floor(r.left - pad)));
        const y = Math.max(0, q(Math.floor(r.top - pad)));
        const w = Math.max(4, q(Math.ceil(r.width + pad * 2)));
        const h = Math.max(4, q(Math.ceil(r.height + pad * 2)));
        parts.push(`${x},${y},${w},${h}`);
      }
      if (menuRef.current) {
        const r = menuRef.current.getBoundingClientRect();
        if (r.width > 2 && r.height > 2) {
          parts.push(
            `${Math.max(0, Math.floor(r.left - 4))},${Math.max(0, Math.floor(r.top - 4))},${Math.ceil(r.width + 8)},${Math.ceil(r.height + 8)}`
          );
        }
      }
      rects = parts.join(';');
    }
    if (rects === lastHitRectsRef.current) return;
    lastHitRectsRef.current = rects;
    pokopuffApi.setOverlayHitRects(rects);
  };

  const publishPaintRects = (quantize = false) => {
    if (isAtlas) return;
    const cur = stateRef.current;
    let rects = '';
    if (cur && cur.settings.overlayEnabled && !cur.settings.overlayInteractive) {
      if (inTransitionRef.current || lastNearMsRef.current.size > 0 || dragActiveRef.current) {
        rects = '*';
      } else {
        const now = Date.now();
        const pad = quantize ? 32 : 24;
        const qFloor = (v: number) => (quantize ? Math.floor(v / 16) * 16 : Math.floor(v));
        const qCeil = (v: number) => (quantize ? Math.ceil(v / 16) * 16 : Math.ceil(v));
        const viewW = Math.max(1, window.innerWidth);
        const viewH = Math.max(1, window.innerHeight);
        const parts: string[] = [];

        for (const [instId, el] of itemRefs.current.entries()) {
          const r = el.getBoundingClientRect();
          if (r.width < 2 || r.height < 2) continue;
          const inst = monitorInstancesRef.current.find((i) => i.id === instId);
          const ev = inst
            ? evaluateInstancePresence(inst, now, summonMapRef.current[inst.id])
            : null;
          const hasBubble = Boolean(ev?.showBubble && inst?.bubbleText?.trim());
          const padLeft = hasBubble ? Math.max(pad, 120) : pad;
          const padRight = hasBubble ? Math.max(pad, 120) : pad;
          const padTop = hasBubble ? Math.max(pad, 76) : pad;
          const padBottom = pad;

          const x0 = Math.max(0, qFloor(r.left - padLeft));
          const y0 = Math.max(0, qFloor(r.top - padTop));
          const x1 = Math.min(viewW, qCeil(r.right + padRight));
          const y1 = Math.min(viewH, qCeil(r.bottom + padBottom));
          if (x1 > x0 && y1 > y0) {
            parts.push(`${x0},${y0},${x1 - x0},${y1 - y0}`);
          }
        }
        if (menuRef.current) {
          const r = menuRef.current.getBoundingClientRect();
          if (r.width > 2 && r.height > 2) {
            const x0 = Math.max(0, Math.floor(r.left - 16));
            const y0 = Math.max(0, Math.floor(r.top - 16));
            const x1 = Math.min(viewW, Math.ceil(r.right + 16));
            const y1 = Math.min(viewH, Math.ceil(r.bottom + 16));
            if (x1 > x0 && y1 > y0) {
              parts.push(`${x0},${y0},${x1 - x0},${y1 - y0}`);
            }
          }
        }
        rects = parts.join(';');
      }
    }
    if (rects === lastPaintRectsRef.current) return;
    lastPaintRectsRef.current = rects;
    pokopuffApi.setOverlayPaintRects(rects);
  };

  useLayoutEffect(() => {
    if (isAtlas) {
      publishAtlasLayout();
    } else {
      publishHitRects();
      publishPaintRects();
    }
  });

  const resetAllDodgeStyles = () => {
    const hadNear = lastNearMsRef.current.size > 0;
    const hadOffset = dodgeOffsetRefs.current.size > 0;
    for (const el of dodgeRefs.current.values()) {
      el.style.transform = '';
      el.style.opacity = '1';
    }
    dodgeOffsetRefs.current.clear();
    lastNearMsRef.current.clear();
    if (isAtlas && (hadNear || hadOffset)) {
      publishAtlasLayout();
    } else if (hadNear) {
      publishPaintRects();
    }
  };

  const applyDodgeForCursor = (pt: { x: number; y: number; inside?: boolean }) => {
    const prevNearSize = lastNearMsRef.current.size;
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
    const w = Math.max(1, isAtlas ? screenSizeRef.current.width : window.innerWidth);
    const h = Math.max(1, isAtlas ? screenSizeRef.current.height : window.innerHeight);
    const cursorPx = { x: pt.x * w, y: pt.y * h };
    const inside = pt.inside !== false;
    const mode = cur.settings.dodgeCursorMode;
    let atlasDirty = false;

    for (const inst of monitorInstancesRef.current) {
      const dodgeEl = dodgeRefs.current.get(inst.id);
      if (!dodgeEl) continue;

      const ev = evaluateInstancePresence(inst, now, summonMapRef.current[inst.id]);
      if (!ev.visible) {
        dodgeEl.style.transform = '';
        dodgeEl.style.opacity = '1';
        if (dodgeOffsetRefs.current.delete(inst.id)) atlasDirty = true;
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
          if (isAtlas) {
            if (dodgeOffsetRefs.current.get(inst.id) !== offsetPx) {
              dodgeOffsetRefs.current.set(inst.id, offsetPx);
              atlasDirty = true;
            }
            dodgeEl.style.transform = '';
          } else {
            dodgeEl.style.transform = `translate3d(${offsetPx}px, 0px, 0)`;
          }
          dodgeEl.style.opacity = '0.28';
        } else {
          if (dodgeOffsetRefs.current.delete(inst.id)) atlasDirty = true;
          dodgeEl.style.transform = '';
          dodgeEl.style.opacity = '0.18';
        }
      } else {
        const lastNear = lastNearMsRef.current.get(inst.id) ?? 0;
        if (lastNear === 0 || now - lastNear > 350) {
          if (dodgeOffsetRefs.current.delete(inst.id)) atlasDirty = true;
          dodgeEl.style.transform = '';
          dodgeEl.style.opacity = '1';
          lastNearMsRef.current.delete(inst.id);
        }
      }
    }

    if (isAtlas) {
      if (atlasDirty || (prevNearSize === 0) !== (lastNearMsRef.current.size === 0)) {
        publishAtlasLayout();
      }
    } else if ((prevNearSize === 0) !== (lastNearMsRef.current.size === 0)) {
      publishPaintRects();
    }
  };

  useEffect(() => {
    void pokopuffApi.getState().then(setState);
    void pokopuffApi.getPlatformInfo().then((info) => {
      setConnectedMonitorIds(new Set(info.monitors.map((m) => m.id)));
    });
    const unsubState = pokopuffApi.onStateUpdated((next) => setState(next));
    const unsubInfo = pokopuffApi.onPlatformInfoUpdated((info) => {
      setConnectedMonitorIds(new Set(info.monitors.map((m) => m.id)));
    });
    const unsubSummon = pokopuffApi.onSummon(({ instanceId, untilMs }) => {
      setNowMs(Date.now());
      setSummonMap((prev) => ({ ...prev, [instanceId]: untilMs }));
    });
    const unsubCursor = pokopuffApi.onCursorPoint((pt) => {
      pointerRef.current.x = pt.x;
      pointerRef.current.y = pt.y;
      pointerRef.current.inside = pt.inside !== false;
      applyDodgeForCursor(pt);
    });
    const unsubScreen = isAtlas
      ? pokopuffApi.onOverlayScreenSize((sz) => {
          if (sz && sz.width > 0 && sz.height > 0) {
            setScreenSize({ width: sz.width, height: sz.height });
          }
        })
      : () => {};
    const unsubAtlasPtr = isAtlas
      ? pokopuffApi.onAtlasPointer((msg) => {
          lastScreenPointerRef.current = { x: msg.x, y: msg.y };
          const cur = stateRef.current;
          if (!cur || !cur.settings.overlayEnabled || cur.settings.overlayInteractive) return;

          if (msg.ev === 'down' && msg.button === 'left') {
            suppressClickRef.current = false;
            const tiles = lastAtlasTilesRef.current;
            for (let i = tiles.length - 1; i >= 0; i--) {
              const t = tiles[i];
              if (
                msg.x >= t.dx &&
                msg.x < t.dx + t.w &&
                msg.y >= t.dy &&
                msg.y < t.dy + t.h
              ) {
                if (t.id === '__menu__') return;
                const inst = cur.instances.find((item) => item.id === t.id);
                if (inst) {
                  atlasDragRef.current = {
                    instanceId: inst.id,
                    startX: msg.x,
                    startY: msg.y,
                    origX: inst.x,
                    origY: inst.y,
                    active: false,
                  };
                  dragDraftPosRef.current = { id: inst.id, x: inst.x, y: inst.y };
                }
                return;
              }
            }
          } else if (msg.ev === 'move') {
            const drag = atlasDragRef.current;
            if (!drag) return;
            const dist = Math.hypot(msg.x - drag.startX, msg.y - drag.startY);
            if (!drag.active) {
              if (dist < DRAG_THRESHOLD_PX) return;
              drag.active = true;
              dragActiveRef.current = true;
              suppressClickRef.current = true;
              setContextMenu(null);
            }
            const sz = screenSizeRef.current;
            const dxPct = ((msg.x - drag.startX) / Math.max(1, sz.width)) * 100;
            const dyPct = ((msg.y - drag.startY) / Math.max(1, sz.height)) * 100;
            const nextX = Math.max(2, Math.min(98, drag.origX + dxPct));
            const nextY = Math.max(4, Math.min(98, drag.origY + dyPct));
            dragDraftPosRef.current = { id: drag.instanceId, x: nextX, y: nextY };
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
          } else if ((msg.ev === 'up' && msg.button === 'left') || msg.ev === 'leave') {
            const drag = atlasDragRef.current;
            if (!drag) return;
            const didDrag = drag.active;
            const finalPos = dragDraftPosRef.current;
            atlasDragRef.current = null;
            dragActiveRef.current = false;
            dragDraftPosRef.current = null;
            if (!didDrag || !finalPos) return;
            const rx = Math.round(finalPos.x * 10) / 10;
            const ry = Math.round(finalPos.y * 10) / 10;
            const origRx = Math.round(drag.origX * 10) / 10;
            const origRy = Math.round(drag.origY * 10) / 10;
            if (rx === origRx && ry === origRy) return;
            const latest = stateRef.current?.instances.find((i) => i.id === drag.instanceId);
            if (latest) {
              void pokopuffApi.upsertInstance({ ...latest, x: rx, y: ry });
            }
          }
        })
      : () => {};
    const unsubNudge = pokopuffApi.onNudgeFrame(() => {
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
      unsubInfo();
      unsubSummon();
      unsubCursor();
      unsubScreen();
      unsubAtlasPtr();
      unsubNudge();
    };
  }, []);

  // Reset dodge transforms and close context menu whenever mode changes.
  useEffect(() => {
    if (
      !state ||
      !state.settings.overlayEnabled ||
      state.settings.overlayInteractive ||
      state.settings.dodgeCursorMode === 'off'
    ) {
      resetAllDodgeStyles();
      if (state?.settings.overlayInteractive || state?.settings.dodgeCursorMode !== 'off') {
        setContextMenu(null);
      }
    } else if (pointerRef.current.inside) {
      applyDodgeForCursor(pointerRef.current);
    }
  }, [state?.settings.overlayEnabled, state?.settings.overlayInteractive, state?.settings.dodgeCursorMode]);

  // Fast Esc / Enter exit from Drag Mode or Context Menu.
  useEffect(() => {
    if (!state?.settings.overlayEnabled) return;
    if (!state.settings.overlayInteractive && !contextMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (contextMenu) {
          setContextMenu(null);
        } else if (state.settings.overlayInteractive) {
          void pokopuffApi.setOverlayInteractive(false);
        }
      } else if (e.key === 'Enter' && state.settings.overlayInteractive && !contextMenu) {
        e.preventDefault();
        void pokopuffApi.setOverlayInteractive(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state?.settings.overlayEnabled, state?.settings.overlayInteractive, contextMenu]);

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

  // Window-level drag tracking with 5px threshold so clicks pet without rewriting state,
  // and drags suppress click-to-pet spin.
  useEffect(() => {
    if (!dragState) return;
    const drag = dragState;
    dragActiveRef.current = drag.active;
    dragDraftPosRef.current = { id: drag.instanceId, x: drag.origX, y: drag.origY };

    const onMove = (e: PointerEvent | MouseEvent) => {
      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (!dragActiveRef.current) {
        if (dist < DRAG_THRESHOLD_PX) return;
        dragActiveRef.current = true;
        suppressClickRef.current = true;
        setContextMenu(null);
        setDragState((prev) => (prev ? { ...prev, active: true } : prev));
      }

      const dxPct = ((e.clientX - drag.startX) / Math.max(1, window.innerWidth)) * 100;
      const dyPct = ((e.clientY - drag.startY) / Math.max(1, window.innerHeight)) * 100;
      const nextX = Math.max(2, Math.min(98, drag.origX + dxPct));
      const nextY = Math.max(4, Math.min(98, drag.origY + dyPct));
      dragDraftPosRef.current = { id: drag.instanceId, x: nextX, y: nextY };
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
      const didDrag = dragActiveRef.current;
      const finalPos = dragDraftPosRef.current;
      dragActiveRef.current = false;
      dragDraftPosRef.current = null;
      setDragState(null);

      if (!didDrag || !finalPos) return;
      const rx = Math.round(finalPos.x * 10) / 10;
      const ry = Math.round(finalPos.y * 10) / 10;
      const origRx = Math.round(drag.origX * 10) / 10;
      const origRy = Math.round(drag.origY * 10) / 10;
      if (rx === origRx && ry === origRy) return;

      const latest = stateRef.current?.instances.find((i) => i.id === drag.instanceId);
      if (latest) {
        void pokopuffApi.upsertInstance({ ...latest, x: rx, y: ry });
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
  }, [dragState?.instanceId, dragState?.startX, dragState?.startY, dragState?.origX, dragState?.origY]);

  const overlayEnabled = Boolean(state?.settings.overlayEnabled);
  const overlayInteractive = Boolean(state?.settings.overlayInteractive);
  const lowPowerMode = Boolean(state?.settings.lowPowerMode);
  const hasMovingPet = monitorInstances.some(
    (i) => i.enabled && (i.behavior === 'patrol' || i.behavior === 'roam')
  );

  // Narrowed deps so toggling settings or dragging one pet never resets patrol/roam motion!
  useEffect(() => {
    if (!overlayEnabled || overlayInteractive || !hasMovingPet) {
      if (!isAtlas) {
        for (const el of itemRefs.current.values()) {
          el.style.transform = 'translate(-50%, -88%) translate3d(0px, 0px, 0)';
        }
      }
      for (const el of flipRefs.current.values()) {
        el.style.transform = '';
      }
      motionOffsetRefs.current.clear();
      if (isAtlas) publishAtlasLayout();
      return;
    }

    const minFrameMs = 1000 / (lowPowerMode ? 20 : 30);
    let raf = 0;
    let lastDraw = 0;

    const tick = (perf: number) => {
      raf = requestAnimationFrame(tick);
      if (lastDraw !== 0 && perf - lastDraw < minFrameMs) return;
      const dtSec = lastDraw === 0 ? 0.016 : (perf - lastDraw) / 1000;
      lastDraw = perf;

      const cur = stateRef.current;
      if (!cur || cur.settings.overlayInteractive) return;
      const viewW = Math.max(1, isAtlas ? screenSizeRef.current.width : window.innerWidth);
      const viewH = Math.max(1, isAtlas ? screenSizeRef.current.height : window.innerHeight);

      for (const inst of monitorInstancesRef.current) {
        if (!inst.enabled) continue;
        const outer = itemRefs.current.get(inst.id);
        const inner = flipRefs.current.get(inst.id);

        if (inst.behavior === 'patrol' || inst.behavior === 'roam') {
          let mState = motionStateRefs.current.get(inst.id);
          if (!mState || mState.mode !== inst.behavior) {
            mState = createMotionState(inst.id, inst.behavior);
            motionStateRefs.current.set(inst.id, mState);
          }
          const out = stepMotion(mState, dtSec, {
            energy: inst.energy,
            homeX: (inst.x / 100) * viewW,
            homeY: (inst.y / 100) * viewH,
            viewW,
            viewH,
            petSize: Math.round(188 * inst.scale),
            rangePx: inst.motionRangePx,
          });
          motionOffsetRefs.current.set(inst.id, { dx: out.dx, dy: out.dy });
          if (!isAtlas && outer) {
            outer.style.transform = `translate(-50%, -88%) translate3d(${out.dx.toFixed(1)}px, ${out.dy.toFixed(1)}px, 0)`;
          }
          if (inner) {
            inner.style.transform = out.facingLeft ? 'scaleX(-1)' : '';
          }
        } else {
          motionStateRefs.current.delete(inst.id);
          motionOffsetRefs.current.set(inst.id, { dx: 0, dy: 0 });
          if (!isAtlas && outer) {
            outer.style.transform = 'translate(-50%, -88%) translate3d(0px, 0px, 0)';
          }
          if (inner) inner.style.transform = '';
        }
      }
      if (isAtlas) {
        const shouldQuantizeHit = perf - lastHitRectPublishMsRef.current >= 120;
        if (shouldQuantizeHit) {
          lastHitRectPublishMsRef.current = perf;
        }
        publishAtlasLayout(shouldQuantizeHit);
      } else {
        if (perf - lastHitRectPublishMsRef.current >= 120) {
          lastHitRectPublishMsRef.current = perf;
          publishHitRects(true);
        }
        if (perf - lastPaintRectPublishMsRef.current >= 120) {
          lastPaintRectPublishMsRef.current = perf;
          publishPaintRects(true);
        }
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [overlayEnabled, overlayInteractive, lowPowerMode, hasMovingPet]);

  const hasScheduled = monitorInstances.some((i) => i.enabled && i.presence !== 'always');
  const hasActiveSummon = Object.values(summonMap).some((until) => until > nowMs);
  const inTransition = monitorInstances.some((inst) => {
    if (!inst.enabled) return false;
    const ev = evaluateInstancePresence(inst, nowMs, summonMap[inst.id]);
    return ev.phase === 'entering' || ev.phase === 'exiting';
  });
  inTransitionRef.current = inTransition;

  useEffect(() => {
    publishPaintRects();
  }, [inTransition]);

  // Smart presence clock keyed on boolean `inTransition` (never recreated on every `nowMs` tick).
  useEffect(() => {
    if (!overlayEnabled || overlayInteractive) return;
    if (!hasScheduled && !hasActiveSummon) return;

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
  }, [overlayEnabled, overlayInteractive, hasScheduled, hasActiveSummon, inTransition]);

  const hasVisiblePet = useMemo(() => {
    if (!state || !overlayEnabled) return false;
    if (overlayInteractive || contextMenu) return true;
    return monitorInstances.some((inst) => {
      if (!state.companions.some((c) => c.id === inst.companionId)) return false;
      return evaluateInstancePresence(inst, nowMs, summonMap[inst.id]).visible;
    });
  }, [state, overlayEnabled, overlayInteractive, contextMenu, monitorInstances, nowMs, summonMap]);

  // Pause offscreen painting completely while all pets on this display are hidden.
  useEffect(() => {
    if (!overlayEnabled) return;
    if (lastActiveSentRef.current === hasVisiblePet) return;
    lastActiveSentRef.current = hasVisiblePet;
    pokopuffApi.setOverlayActive(hasVisiblePet);
  }, [overlayEnabled, hasVisiblePet]);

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
    if (isAtlas) return;
    suppressClickRef.current = false;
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
      active: false,
    });
  };

  const handleContextMenu = (inst: StageInstance, e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const menuW = 200;
    const menuH = 210;
    const rawX = isAtlas ? lastScreenPointerRef.current.x : e.clientX;
    const rawY = isAtlas ? lastScreenPointerRef.current.y : e.clientY;
    const maxW = isAtlas ? screenSize.width : window.innerWidth;
    const maxH = isAtlas ? screenSize.height : window.innerHeight;
    const x = Math.max(8, Math.min(maxW - menuW - 8, rawX));
    const y = Math.max(8, Math.min(maxH - menuH - 8, rawY));
    setContextMenu({ instanceId: inst.id, x, y });
  };

  const menuInstance = contextMenu
    ? state.instances.find((i) => i.id === contextMenu.instanceId) ?? null
    : null;
  const menuCompanion = menuInstance
    ? state.companions.find((c) => c.id === menuInstance.companionId) ?? null
    : null;

  // Build packed compact atlas slots when running inside the Wayland offscreen window.
  const atlasPetSlots: AtlasPetSlot[] = [];
  const atlasSlotById = new Map<string, AtlasPetSlot>();
  let atlasMenuSlot: AtlasMenuSlot | null = null;
  if (isAtlas) {
    let cursorX = 0;
    let cursorY = 0;
    let rowH = 0;
    let maxRowW = 0;
    for (const inst of monitorInstances) {
      if (!state.companions.some((c) => c.id === inst.companionId)) continue;
      const ev = interactive
        ? { visible: true, phase: 'active' as const, phaseProgress: 1, showBubble: false }
        : evaluateInstancePresence(inst, nowMs, summonMap[inst.id]);
      if (!ev.visible) continue;

      const sizePx = Math.round(188 * inst.scale);
      const hasBubble = Boolean(ev.showBubble && inst.bubbleText?.trim());
      const tileW =
        Math.ceil(
          (hasBubble ? Math.max(sizePx + ATLAS_PET_PAD * 2, 300) : sizePx + ATLAS_PET_PAD * 2) / 8
        ) * 8;
      const tileH =
        Math.ceil(
          (hasBubble ? sizePx + ATLAS_PET_PAD * 2 + 56 : sizePx + ATLAS_PET_PAD * 2) / 8
        ) * 8;
      if (cursorX > 0 && cursorX + tileW > ATLAS_MAX_ROW_W) {
        cursorX = 0;
        cursorY += rowH + ATLAS_GUTTER;
        rowH = 0;
      }
      const slot: AtlasPetSlot = {
        inst,
        ax: cursorX,
        ay: cursorY,
        w: tileW,
        h: tileH,
        pad: ATLAS_PET_PAD,
        sizePx,
      };
      atlasPetSlots.push(slot);
      atlasSlotById.set(inst.id, slot);
      cursorX += tileW + ATLAS_GUTTER;
      rowH = Math.max(rowH, tileH);
      maxRowW = Math.max(maxRowW, cursorX - ATLAS_GUTTER);
    }

    if (contextMenu && menuInstance && menuCompanion) {
      if (cursorX > 0 && cursorX + ATLAS_MENU_W > ATLAS_MAX_ROW_W) {
        cursorX = 0;
        cursorY += rowH + ATLAS_GUTTER;
        rowH = 0;
      }
      atlasMenuSlot = {
        ax: cursorX,
        ay: cursorY,
        w: ATLAS_MENU_W,
        h: ATLAS_MENU_H,
        dx: contextMenu.x - 8,
        dy: contextMenu.y - 8,
      };
      cursorX += ATLAS_MENU_W + ATLAS_GUTTER;
      rowH = Math.max(rowH, ATLAS_MENU_H);
      maxRowW = Math.max(maxRowW, cursorX - ATLAS_GUTTER);
    }

    atlasPackRef.current = {
      atlasW: Math.max(64, maxRowW),
      atlasH: Math.max(64, cursorY + rowH),
      pets: atlasPetSlots,
      menu: atlasMenuSlot,
    };
  }

  return (
    <div
      className="relative w-screen h-screen overflow-hidden select-none"
      style={{
        background: interactive ? 'rgba(31, 28, 24, 0.08)' : 'transparent',
        pointerEvents: interactive ? 'auto' : 'none',
      }}
      onPointerDown={(e) => {
        if (contextMenu && e.target === e.currentTarget) {
          setContextMenu(null);
        }
        if (interactive && e.target === e.currentTarget) {
          void pokopuffApi.setOverlayInteractive(false);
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
                onClick={() => void pokopuffApi.movePetsToCorner(corner)}
                className="p-1.5 rounded-full bg-[#EFEAE0] text-[#1F1C18] hover:bg-[#E4DDD0] cursor-pointer transition"
                title={`Move pets to ${label}`}
                aria-label={`Move pets to ${label}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>

          <button
            onClick={() => void pokopuffApi.hopPetsOutOfWay()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFEAE0] text-[#1F1C18] text-[11.5px] font-semibold cursor-pointer hover:bg-[#E4DDD0] whitespace-nowrap"
            title="Move all pets to the opposite side of the screen"
          >
            <ArrowLeftRight className="w-3 h-3" />
            Other Side
          </button>

          <button
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E85D3F] text-white text-[12px] font-semibold cursor-pointer hover:brightness-105 whitespace-nowrap"
            onClick={() => void pokopuffApi.setOverlayInteractive(false)}
          >
            <Check className="w-3.5 h-3.5" />
            Done (Esc)
          </button>
        </div>
      )}

      {monitorInstances.map((inst) => {
        const companion = state.companions.find((c) => c.id === inst.companionId);
        if (!companion) return null;

        const evalPresence = interactive
          ? { visible: true, phase: 'active' as const, phaseProgress: 1, showBubble: false }
          : evaluateInstancePresence(inst, nowMs, summonMap[inst.id]);

        if (!evalPresence.visible) return null;

        const sizePx = Math.round(188 * inst.scale);
        const atlasSlot = isAtlas ? atlasSlotById.get(inst.id) : undefined;
        if (isAtlas && !atlasSlot) return null;

        return (
          <div
            key={inst.id}
            ref={(el) => {
              if (el) itemRefs.current.set(inst.id, el);
              else itemRefs.current.delete(inst.id);
            }}
            style={
              isAtlas && atlasSlot
                ? {
                    position: 'fixed',
                    left: atlasSlot.ax,
                    top: atlasSlot.ay,
                    width: atlasSlot.w,
                    height: atlasSlot.h,
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                    paddingBottom: atlasSlot.pad,
                    cursor: 'grab',
                    pointerEvents: 'auto',
                  }
                : {
                    position: 'fixed',
                    left: `${inst.x}%`,
                    top: `${inst.y}%`,
                    zIndex: inst.zIndex,
                    transform: 'translate(-50%, -88%) translate3d(0px, 0px, 0)',
                    cursor: dragState?.instanceId === inst.id && dragState.active ? 'grabbing' : 'grab',
                    pointerEvents: 'auto',
                  }
            }
            className={
              interactive
                ? 'rounded-2xl ring-2 ring-dashed ring-[#E85D3F]/80 bg-[#FFFDF9]/10 p-1'
                : ''
            }
            onPointerDown={(e) => handleDragStart(inst, e)}
            onContextMenu={(e) => handleContextMenu(inst, e)}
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
                  suppressClickRef={suppressClickRef}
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
                  onClick={() => void pokopuffApi.hopPetsOutOfWay(inst.id)}
                  className="p-0.5 rounded-full hover:bg-white/20 cursor-pointer"
                  title={`Move ${companion.name} to the other side`}
                  aria-label={`Move ${companion.name} to the other side`}
                >
                  <ArrowLeftRight className="w-3 h-3" />
                </button>
                <button
                  onClick={() => void pokopuffApi.upsertInstance({ ...inst, enabled: false })}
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

      {contextMenu && menuInstance && menuCompanion && (
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            left: isAtlas && atlasMenuSlot ? atlasMenuSlot.ax + 8 : contextMenu.x,
            top: isAtlas && atlasMenuSlot ? atlasMenuSlot.ay + 8 : contextMenu.y,
            zIndex: 9999,
            pointerEvents: 'auto',
          }}
          className="w-[196px] rounded-2xl bg-[#FFFDF9] text-[#1F1C18] border-2 border-[#1F1C18] shadow-[0_6px_0_rgba(31,28,24,0.18)] p-2 space-y-1.5 text-[12px]"
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="flex items-center justify-between px-2 py-0.5">
            <span className="font-display font-bold text-[13px] truncate">{menuCompanion.name}</span>
            <button
              onClick={() => setContextMenu(null)}
              className="p-0.5 rounded-md hover:bg-[#EFEAE0] cursor-pointer"
              aria-label="Close menu"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 px-1">
            {QUICK_MOODS.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  void pokopuffApi.upsertInstance({ ...menuInstance, proceduralMood: m.id });
                  setContextMenu(null);
                }}
                className={`px-1.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer transition ${
                  menuInstance.proceduralMood === m.id
                    ? 'bg-[#E85D3F] text-white'
                    : 'bg-[#EFEAE0] hover:bg-[#E4DDD0] text-[#1F1C18]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="h-px bg-[#E4DDD0] mx-1" />

          <button
            onClick={() => {
              void pokopuffApi.hopPetsOutOfWay(menuInstance.id);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#EFEAE0] font-medium cursor-pointer text-left"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#E85D3F]" />
            Move to Other Side
          </button>

          <button
            onClick={() => {
              setContextMenu(null);
              void pokopuffApi.setOverlayInteractive(true);
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#EFEAE0] font-medium cursor-pointer text-left"
          >
            <Move className="w-3.5 h-3.5 text-[#3B6EA5]" />
            Drag Mode
          </button>

          <button
            onClick={() => {
              void pokopuffApi.upsertInstance({ ...menuInstance, enabled: false });
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#EFEAE0] font-medium cursor-pointer text-left"
          >
            <EyeOff className="w-3.5 h-3.5 text-[#6D6559]" />
            Hide Pet
          </button>

          <button
            onClick={() => {
              setContextMenu(null);
              void pokopuffApi.openStudio();
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#EFEAE0] font-semibold cursor-pointer text-left text-[#E85D3F]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Open Pokopuff Studio
          </button>
        </div>
      )}
    </div>
  );
}
