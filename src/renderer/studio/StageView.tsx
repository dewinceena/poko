import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Clock,
  Eye,
  EyeOff,
  FlipHorizontal2,
  MapPin,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Sliders,
} from 'lucide-react';
import type {
  BehaviorMode,
  CompanionAsset,
  LightingPreset,
  Model3dStats,
  ModelQualityPreset,
  PlatformInfo,
  PokopuffState,
  PresenceMode,
  ProceduralMood,
  StageInstance,
  TransitionStyle,
} from '../../shared/types';
import { evaluateInstancePresence, formatCountdown } from '../../shared/scheduler';
import { createDefaultStageInstance, extractCompanionStageDefaults } from '../../shared/starters';
import { CompanionRenderer } from '../components/CompanionRenderer';
import { NumericSlider } from '../components/NumericSlider';

const QUALITY_OPTIONS: Array<{ id: ModelQualityPreset; label: string; desc: string }> = [
  { id: 'auto', label: 'Auto', desc: 'Smartly decimates >45k tris & caps textures for smooth desktop FPS.' },
  { id: 'eco', label: 'Eco', desc: 'Ultra-light: ≤14k tris, 512px albedo only, 15 FPS default.' },
  { id: 'balanced', label: 'Balanced', desc: 'High fidelity: ≤55k tris, 1024px PBR textures.' },
  { id: 'original', label: 'Original', desc: 'Unmodified mesh (adaptive FPS guard still prevents freezing).' },
];

function formatTris(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1)}k`;
  return String(n);
}

interface StageViewProps {
  state: PokopuffState;
  platformInfo: PlatformInfo | null;
  selectedInstanceId: string | null;
  onSelectInstance: (id: string | null) => void;
  onUpsertInstance: (instance: StageInstance) => Promise<void>;
  onDeleteInstance: (instanceId: string) => Promise<void>;
  onUpdateCompanion: (companion: CompanionAsset) => Promise<void>;
  onSummon: (instanceId: string) => Promise<void>;
  onGoCreate: () => void;
}

type InspectorTab = 'where' | 'how' | 'when';

const SNAP_PRESETS: Array<{ label: string; x: number; y: number }> = [
  { label: 'Top-Left', x: 14, y: 26 },
  { label: 'Top-Right', x: 86, y: 26 },
  { label: 'Center', x: 50, y: 58 },
  { label: 'Left Edge', x: 10, y: 68 },
  { label: 'Right Edge', x: 90, y: 68 },
  { label: 'Bottom-Left', x: 15, y: 86 },
  { label: 'Bottom-Right', x: 85, y: 86 },
];

const BEHAVIORS: Array<{ id: BehaviorMode; label: string; desc: string }> = [
  { id: 'perch', label: 'Desk Perch', desc: 'Stays put & breathes' },
  { id: 'patrol', label: 'Screen Patrol', desc: 'Waddles back & forth' },
  { id: 'peeker', label: 'Edge Peeker', desc: 'Curiously leans in' },
  { id: 'roam', label: 'Free Roam', desc: 'Drifts gently around' },
  { id: 'cursor_buddy', label: 'Cursor Buddy', desc: 'Watches your mouse' },
];

const TRANSITIONS: Array<{ id: TransitionStyle; label: string }> = [
  { id: 'pop', label: 'Pop' },
  { id: 'slide_edge', label: 'Slide Edge' },
  { id: 'peek_corner', label: 'Peek Tilt' },
  { id: 'drop_bounce', label: 'Drop Bounce' },
  { id: 'fade', label: 'Fade' },
];

const MOODS: Array<{ id: ProceduralMood; label: string }> = [
  { id: 'idle', label: 'Calm' },
  { id: 'happy', label: 'Happy' },
  { id: 'curious', label: 'Curious' },
  { id: 'sleepy', label: 'Sleepy' },
  { id: 'spin', label: 'Spin' },
  { id: 'excited', label: 'Zoomies' },
  { id: 'dance', label: 'Groove' },
  { id: 'float', label: 'Float' },
  { id: 'shy', label: 'Shy' },
  { id: 'vibing', label: 'Head Bob' },
];

const LIGHTING_PRESET_OPTIONS: Array<{ id: LightingPreset; label: string }> = [
  { id: 'warm', label: 'Warm' },
  { id: 'studio', label: 'Studio' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'neon', label: 'Neon' },
  { id: 'soft', label: 'Soft' },
];

const PRESENCE_MODES: Array<{ id: PresenceMode; label: string; desc: string }> = [
  { id: 'always', label: 'Always Here', desc: 'Lives continuously on screen' },
  { id: 'peekaboo', label: 'Peek-a-Boo', desc: 'Pops in every X min, then hides' },
  { id: 'schedule', label: 'Active Hours', desc: 'Only appears during a window' },
  { id: 'break_reminder', label: 'Break Buddy', desc: 'Appears with a friendly note' },
];

export function StageView({
  state,
  platformInfo,
  selectedInstanceId,
  onSelectInstance,
  onUpsertInstance,
  onDeleteInstance,
  onUpdateCompanion,
  onSummon,
  onGoCreate,
}: StageViewProps) {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('where');
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [summonPreviewMap, setSummonPreviewMap] = useState<Record<string, number>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dragDraft, setDragDraft] = useState<{ id: string; x: number; y: number } | null>(null);
  const [sliderDraft, setSliderDraft] = useState<{ id: string; patch: Partial<StageInstance> } | null>(null);
  const [clipMap, setClipMap] = useState<Record<string, string[]>>({});
  const [modelStatsMap, setModelStatsMap] = useState<Record<string, Model3dStats>>({});
  const [activeMonitorId, setActiveMonitorId] = useState<string>('primary');
  const [matteDraft, setMatteDraft] = useState<{
    companionId: string;
    similarity?: number;
    smoothness?: number;
  } | null>(null);
  const blueprintRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5 });
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<StageInstance | null>(null);
  const matteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingMatteRef = useRef<{
    companion: CompanionAsset;
    patch: { similarity?: number; smoothness?: number };
  } | null>(null);

  useEffect(() => {
    const hasScheduled = state.instances.some((i) => i.enabled && i.presence !== 'always');
    const hasSummon = Object.values(summonPreviewMap).some((u) => u > Date.now());
    if (!hasScheduled && !hasSummon) return;

    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state.instances, summonPreviewMap]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingSaveRef.current) {
        void onUpsertInstance(pendingSaveRef.current);
        pendingSaveRef.current = null;
      }
      if (matteTimerRef.current) {
        clearTimeout(matteTimerRef.current);
        matteTimerRef.current = null;
      }
      if (pendingMatteRef.current) {
        const { companion, patch } = pendingMatteRef.current;
        pendingMatteRef.current = null;
        void onUpdateCompanion({
          ...companion,
          videoMatte: { ...companion.videoMatte, ...patch },
        });
      }
    };
  }, [onUpsertInstance, onUpdateCompanion]);

  const updateMatteDebounced = (
    companion: CompanionAsset,
    patch: { similarity?: number; smoothness?: number }
  ) => {
    setMatteDraft((prev) => ({
      companionId: companion.id,
      ...(prev && prev.companionId === companion.id ? prev : {}),
      ...patch,
    }));
    pendingMatteRef.current = {
      companion,
      patch:
        pendingMatteRef.current && pendingMatteRef.current.companion.id === companion.id
          ? { ...pendingMatteRef.current.patch, ...patch }
          : patch,
    };
    if (matteTimerRef.current) clearTimeout(matteTimerRef.current);
    matteTimerRef.current = setTimeout(() => {
      matteTimerRef.current = null;
      const pending = pendingMatteRef.current;
      pendingMatteRef.current = null;
      if (pending) {
        void onUpdateCompanion({
          ...pending.companion,
          videoMatte: { ...pending.companion.videoMatte, ...pending.patch },
        }).finally(() => {
          setMatteDraft((prev) => (prev && prev.companionId === pending.companion.id ? null : prev));
        });
      }
    }, 120);
  };

  const commitMatteNow = (
    companion: CompanionAsset,
    patch: { similarity?: number; smoothness?: number }
  ) => {
    if (matteTimerRef.current) {
      clearTimeout(matteTimerRef.current);
      matteTimerRef.current = null;
    }
    pendingMatteRef.current = null;
    setMatteDraft(null);
    void onUpdateCompanion({
      ...companion,
      videoMatte: { ...companion.videoMatte, ...patch },
    });
  };

  const rawSelectedInstance =
    state.instances.find((i) => i.id === selectedInstanceId) ?? state.instances[0] ?? null;
  const selectedInstance = rawSelectedInstance
    ? {
        ...rawSelectedInstance,
        ...(sliderDraft && sliderDraft.id === rawSelectedInstance.id ? sliderDraft.patch : {}),
        ...(dragDraft && dragDraft.id === rawSelectedInstance.id
          ? { x: dragDraft.x, y: dragDraft.y }
          : {}),
      }
    : null;
  const selectedCompanion = selectedInstance
    ? state.companions.find((c) => c.id === selectedInstance.companionId) ?? null
    : null;

  const updateSelected = (patch: Partial<StageInstance>) => {
    if (!selectedInstance) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingSaveRef.current = null;
    setSliderDraft(null);
    void onUpsertInstance({ ...selectedInstance, ...patch });
  };

  const updateSelectedDebounced = (patch: Partial<StageInstance>) => {
    if (!selectedInstance) return;
    const merged: StageInstance = { ...selectedInstance, ...patch };
    setSliderDraft((prev) => ({
      id: merged.id,
      patch: prev && prev.id === merged.id ? { ...prev.patch, ...patch } : patch,
    }));
    pendingSaveRef.current = merged;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      const toSave = pendingSaveRef.current;
      pendingSaveRef.current = null;
      if (toSave) {
        void onUpsertInstance(toSave).finally(() => {
          setSliderDraft((prev) => (prev && prev.id === toSave.id ? null : prev));
        });
      }
    }, 120);
  };

  const handleBlueprintPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = blueprintRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointerRef.current.x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    pointerRef.current.y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (!dragDraft) return;
    let x = ((e.clientX - rect.left) / rect.width) * 100;
    let y = ((e.clientY - rect.top) / rect.height) * 100;

    // Gentle magnetic snap to center axis
    if (Math.abs(x - 50) < 2) x = 50;
    x = Math.max(6, Math.min(94, Math.round(x * 10) / 10));
    y = Math.max(16, Math.min(94, Math.round(y * 10) / 10));
    setDragDraft({ id: dragDraft.id, x, y });
  };

  const handleBlueprintPointerUp = () => {
    if (!dragDraft) return;
    const draft = dragDraft;
    setDragDraft(null);
    const target = state.instances.find((i) => i.id === draft.id);
    if (target) {
      void onUpsertInstance({ ...target, x: draft.x, y: draft.y });
    }
  };

  const handleSummonTest = async () => {
    if (!selectedInstance) return;
    const untilMs = Date.now() + 8000;
    setSummonPreviewMap((prev) => ({ ...prev, [selectedInstance.id]: untilMs }));
    await onSummon(selectedInstance.id);
  };

  const monitors = platformInfo?.monitors ?? [];
  const validMonitorIds = new Set(monitors.map((m) => m.id));
  const resolvedActiveMonitorId =
    monitors.length > 0 && validMonitorIds.has(activeMonitorId) ? activeMonitorId : 'primary';
  const activeMonitor =
    monitors.find((m) => m.id === resolvedActiveMonitorId) ?? monitors[0];
  const aspectRatio = activeMonitor
    ? Math.max(1.25, Math.min(2.35, activeMonitor.width / Math.max(1, activeMonitor.height)))
    : 16 / 9;

  const instancesOnActiveMonitor = state.instances.filter((inst) => {
    const target = inst.monitorId || 'primary';
    if (target === resolvedActiveMonitorId) return true;
    if (resolvedActiveMonitorId === 'primary' && monitors.length > 0 && !validMonitorIds.has(target)) {
      return true;
    }
    return false;
  });

  return (
    <div className="h-full w-full flex overflow-hidden">
      {/* Left/Center: Desktop Blueprint Stage */}
      <div className="flex-1 min-w-0 flex flex-col p-5 gap-4 overflow-hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[20px] font-bold tracking-tight">Desktop Stage</h1>
            <p className="text-[12.5px] text-[var(--ink-muted)]">
              Drag companions directly on the screen blueprint, or fine-tune exact coordinates, animations, and lighting in the inspector.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {monitors.length > 1 && (
              <select
                className="pokopuff-input py-1.5 text-[12px] w-auto"
                value={resolvedActiveMonitorId}
                onChange={(e) => setActiveMonitorId(e.target.value)}
                aria-label="Select monitor blueprint"
              >
                {monitors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.width}×{m.height})
                  </option>
                ))}
              </select>
            )}
            <div className="relative">
            <button
              className="pokopuff-btn-secondary text-[12.5px] whitespace-nowrap shrink-0"
              onClick={() => setShowAddMenu((v) => !v)}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Companion
            </button>
            {showAddMenu && (
              <div className="absolute right-0 mt-2 w-64 pokopuff-card p-2 z-30 space-y-1 max-h-80 overflow-y-auto pokopuff-scroll">
                {state.companions.map((c) => (
                  <button
                    key={c.id}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-[12.5px] font-medium hover:bg-[var(--bg-sunken)] cursor-pointer"
                    onClick={async () => {
                      const offset = (state.instances.length % 4) * 14;
                      const inst = createDefaultStageInstance(c.id, {
                        monitorId: resolvedActiveMonitorId,
                        x: Math.max(14, Math.min(86, 80 - offset)),
                        y: 80,
                        ...extractCompanionStageDefaults(c),
                      });
                      await onUpsertInstance(inst);
                      onSelectInstance(inst.id);
                      setShowAddMenu(false);
                    }}
                  >
                    <span>{c.name}</span>
                    <span className="text-[10.5px] font-mono-num uppercase text-[var(--ink-muted)]">
                      {c.kind === 'procedural3d' || c.kind === 'model3d' ? '3D' : c.kind}
                    </span>
                  </button>
                ))}
                <div className="border-t border-[var(--border-subtle)] pt-1 mt-1">
                  <button
                    className="w-full flex items-center gap-1.5 px-3 py-2 rounded-lg text-[12.5px] font-semibold text-[var(--accent-persimmon)] hover:bg-[var(--bg-sunken)] cursor-pointer"
                    onClick={() => {
                      setShowAddMenu(false);
                      onGoCreate();
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create from photo...
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>
        </div>

        {/* Proportional Monitor Blueprint Canvas */}
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div
            ref={blueprintRef}
            onPointerMove={handleBlueprintPointerMove}
            onPointerUp={handleBlueprintPointerUp}
            onPointerCancel={handleBlueprintPointerUp}
            className="relative w-full max-w-[920px] max-h-full pokopuff-mat-grid rounded-[22px] border-2 border-[var(--border-strong)] overflow-hidden shadow-[0_6px_0_rgba(31,28,24,0.06)]"
            style={{ aspectRatio: String(aspectRatio) }}
          >
            {/* Subtle desktop chrome hint */}
            <div className="absolute top-0 inset-x-0 h-6 px-3 flex items-center justify-between bg-[var(--bg-surface)]/55 border-b border-[var(--border-subtle)] pointer-events-none">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--border-strong)]" />
                <span className="w-2 h-2 rounded-full bg-[var(--border-strong)]" />
                <span className="w-2 h-2 rounded-full bg-[var(--border-strong)]" />
              </div>
              <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                {activeMonitor ? `${activeMonitor.width} × ${activeMonitor.height}` : '1920 × 1080'} · {activeMonitor?.label || 'Primary Monitor'}
              </span>
            </div>

            {/* Guide lines */}
            <div className="absolute inset-y-6 left-1/2 border-l border-dashed border-[var(--border-strong)]/45 pointer-events-none" />
            <div className="absolute inset-x-0 bottom-[14%] border-t border-dashed border-[var(--border-strong)]/40 pointer-events-none" />

            {/* Live mini-dock hint */}
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 h-3.5 w-36 rounded-full bg-[var(--ink-primary)]/10 pointer-events-none" />

            {/* Empty stage state */}
            {state.instances.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-6">
                <p className="text-[14px] font-semibold text-[var(--ink-secondary)]">
                  Your stage is empty
                </p>
                <p className="text-[12.5px] text-[var(--ink-muted)] max-w-xs">
                  Add a starter pet from your Cast or drop a photo of your own pet to bring it to life.
                </p>
                <button className="pokopuff-btn-primary text-[12.5px]" onClick={onGoCreate}>
                  <Plus className="w-3.5 h-3.5" />
                  Create a Companion
                </button>
              </div>
            )}

            {/* Placed companions */}
            {instancesOnActiveMonitor.map((rawInst) => {
              const inst =
                dragDraft && dragDraft.id === rawInst.id
                  ? { ...rawInst, x: dragDraft.x, y: dragDraft.y }
                  : sliderDraft && sliderDraft.id === rawInst.id
                    ? { ...rawInst, ...sliderDraft.patch }
                    : rawInst;
              const comp = state.companions.find((c) => c.id === inst.companionId);
              if (!comp) return null;
              const isSelected = selectedInstance?.id === inst.id;
              const isDragging = dragDraft?.id === inst.id;
              const previewEval = evaluateInstancePresence(inst, nowMs, summonPreviewMap[inst.id]);
              const sizePx = Math.round(92 * inst.scale);

              return (
                <div
                  key={inst.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectInstance(inst.id);
                    setDragDraft({ id: inst.id, x: inst.x, y: inst.y });
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  style={{
                    position: 'absolute',
                    left: `${inst.x}%`,
                    top: `${inst.y}%`,
                    transform: 'translate(-50%, -84%)',
                    zIndex: isSelected ? 20 : inst.zIndex,
                    cursor: isDragging ? 'grabbing' : 'grab',
                    opacity: inst.enabled ? (previewEval.visible ? 1 : 0.35) : 0.25,
                  }}
                  className={`group rounded-2xl transition-shadow ${
                    isSelected
                      ? 'ring-2 ring-[var(--accent-persimmon)] bg-[var(--accent-persimmon)]/5'
                      : 'hover:ring-2 hover:ring-[var(--border-strong)]'
                  }`}
                >
                  <CompanionRenderer
                    companion={comp}
                    instance={inst}
                    presence={
                      previewEval.visible
                        ? previewEval
                        : { visible: true, phase: 'active', phaseProgress: 1, showBubble: false }
                    }
                    sizePx={sizePx}
                    pointerRef={pointerRef}
                    lowPowerMode={true}
                    maxFps={12}
                    onClipsLoaded={(clips) =>
                      setClipMap((prev) => ({ ...prev, [comp.id]: clips }))
                    }
                    onModelStats={(stats) =>
                      setModelStatsMap((prev) => {
                        const cur = prev[comp.id];
                        if (
                          cur &&
                          cur.originalTriangles === stats.originalTriangles &&
                          cur.activeTriangles === stats.activeTriangles &&
                          cur.optimizedTexturePx === stats.optimizedTexturePx &&
                          cur.avgRenderMs === stats.avgRenderMs &&
                          cur.effectiveFps === stats.effectiveFps
                        ) {
                          return prev;
                        }
                        return { ...prev, [comp.id]: stats };
                      })
                    }
                  />
                  <div
                    className={`absolute -bottom-5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded text-[10px] font-mono-num whitespace-nowrap pointer-events-none ${
                      isSelected
                        ? 'bg-[var(--accent-persimmon)] text-white'
                        : 'bg-[var(--ink-primary)]/80 text-[#FFFDF9] opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {comp.name} · {Math.round(inst.x)},{Math.round(inst.y)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom quick-select strip of staged companions */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 pokopuff-scroll">
          {state.instances.map((inst) => {
            const comp = state.companions.find((c) => c.id === inst.companionId);
            if (!comp) return null;
            const active = selectedInstance?.id === inst.id;
            const evalP = evaluateInstancePresence(inst, nowMs, summonPreviewMap[inst.id]);
            return (
              <button
                key={inst.id}
                onClick={() => onSelectInstance(inst.id)}
                className={`shrink-0 flex items-center gap-2.5 px-3 py-1.5 rounded-xl border text-[12.5px] font-semibold cursor-pointer transition ${
                  active
                    ? 'bg-[var(--bg-surface)] border-[var(--accent-persimmon)] shadow-[0_2px_0_var(--accent-persimmon)]'
                    : 'bg-[var(--bg-surface)]/70 border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    !inst.enabled
                      ? 'bg-[var(--border-strong)]'
                      : evalP.visible
                        ? 'bg-[var(--accent-sage)]'
                        : 'bg-[var(--accent-marigold)]'
                  }`}
                />
                <span>{comp.name}</span>
                {evalP.nextTriggerInSec !== undefined && inst.enabled && !evalP.visible && (
                  <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                    in {formatCountdown(evalP.nextTriggerInSec)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Panel: Companion Inspector */}
      <aside className="w-[344px] shrink-0 h-full border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col">
        {selectedInstance && selectedCompanion ? (
          <>
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-[18px] font-bold tracking-tight">
                      {selectedCompanion.name}
                    </h2>
                    <span className="text-[10px] font-mono-num uppercase px-1.5 py-0.5 rounded bg-[var(--accent-marigold-soft)] text-[var(--accent-marigold)] font-semibold">
                      {selectedCompanion.kind === 'procedural3d' || selectedCompanion.kind === 'model3d'
                        ? '3D'
                        : selectedCompanion.kind === 'video'
                          ? 'Video'
                          : 'Puppet'}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[var(--ink-muted)] capitalize">
                    {selectedInstance.behavior.replace('_', ' ')} · {selectedInstance.presence.replace('_', ' ')}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => updateSelected({ enabled: !selectedInstance.enabled })}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-sunken)] text-[var(--ink-secondary)] cursor-pointer"
                    title={selectedInstance.enabled ? 'Hide from stage' : 'Show on stage'}
                  >
                    {selectedInstance.enabled ? (
                      <Eye className="w-4 h-4 text-[var(--accent-sage)]" />
                    ) : (
                      <EyeOff className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={() => void onDeleteInstance(selectedInstance.id)}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-sunken)] text-[var(--ink-muted)] hover:text-[var(--accent-persimmon)] cursor-pointer"
                    title="Remove from stage"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button className="pokopuff-btn-primary w-full text-[12.5px] py-2" onClick={handleSummonTest}>
                <Play className="w-3.5 h-3.5" />
                Summon Now (Test Entrance)
              </button>

              {/* Where / How / When sub-tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
                {(
                  [
                    { id: 'where', label: 'Where', icon: MapPin },
                    { id: 'how', label: 'How', icon: Sliders },
                    { id: 'when', label: 'When', icon: Clock },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => setInspectorTab(id)}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition ${
                      inspectorTab === id
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto pokopuff-scroll px-5 py-4 space-y-5">
              {inspectorTab === 'where' && (
                <>
                  {monitors.length > 1 && (
                    <div className="space-y-1.5">
                      <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        Target Monitor
                      </label>
                      <select
                        className="pokopuff-input"
                        value={validMonitorIds.has(selectedInstance.monitorId) ? selectedInstance.monitorId : 'primary'}
                        onChange={(e) => {
                          const nextMon = e.target.value;
                          updateSelected({ monitorId: nextMon });
                          setActiveMonitorId(nextMon);
                        }}
                      >
                        {monitors.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label} ({m.width}×{m.height})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Snap Position
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SNAP_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          onClick={() => updateSelected({ x: p.x, y: p.y })}
                          className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-[var(--bg-sunken)] hover:bg-[var(--border-subtle)] border border-[var(--border-subtle)] text-left cursor-pointer transition"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() =>
                        updateSelected({
                          x: selectedInstance.x < 50 ? 85 : 15,
                          y: Math.max(16, Math.min(90, selectedInstance.y)),
                        })
                      }
                      className="pokopuff-btn-secondary w-full text-[12px]"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      Move to Other Side
                    </button>
                  </div>

                  <div className="space-y-3">
                    <NumericSlider
                      label="Horizontal (X)"
                      value={selectedInstance.x}
                      min={5}
                      max={95}
                      step={0.5}
                      decimals={1}
                      unit="%"
                      onChange={(x) => updateSelectedDebounced({ x })}
                      onCommit={(x) => updateSelected({ x })}
                    />

                    <NumericSlider
                      label="Vertical (Y)"
                      value={selectedInstance.y}
                      min={14}
                      max={95}
                      step={0.5}
                      decimals={1}
                      unit="%"
                      onChange={(y) => updateSelectedDebounced({ y })}
                      onCommit={(y) => updateSelected({ y })}
                    />

                    <NumericSlider
                      label="Size / Scale"
                      value={selectedInstance.scale}
                      min={0.35}
                      max={2.5}
                      step={0.05}
                      decimals={2}
                      unit="×"
                      resetValue={1}
                      onChange={(scale) => updateSelectedDebounced({ scale })}
                      onCommit={(scale) => updateSelected({ scale })}
                    />

                    <NumericSlider
                      label="Opacity"
                      value={selectedInstance.opacity}
                      min={0.2}
                      max={1}
                      step={0.01}
                      displayMultiplier={100}
                      decimals={0}
                      unit="%"
                      resetValue={1}
                      onChange={(opacity) => updateSelectedDebounced({ opacity })}
                      onCommit={(opacity) => updateSelected({ opacity })}
                    />

                    <NumericSlider
                      label="Layer (Z-Index)"
                      value={selectedInstance.zIndex}
                      min={1}
                      max={100}
                      step={1}
                      decimals={0}
                      resetValue={10}
                      onChange={(zIndex) => updateSelectedDebounced({ zIndex: Math.round(zIndex) })}
                      onCommit={(zIndex) => updateSelected({ zIndex: Math.round(zIndex) })}
                    />
                  </div>

                  <button
                    onClick={() => updateSelected({ flipX: !selectedInstance.flipX })}
                    className={`pokopuff-btn-secondary w-full text-[12.5px] ${
                      selectedInstance.flipX ? 'border-[var(--accent-persimmon)] text-[var(--accent-persimmon)]' : ''
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    {selectedInstance.flipX ? 'Mirrored (Facing Left)' : 'Flip Horizontally'}
                  </button>
                </>
              )}

              {inspectorTab === 'how' && (
                <>
                  <div className="space-y-2">
                    <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Behavior
                    </label>
                    <div className="space-y-1.5">
                      {BEHAVIORS.map((b) => {
                        const active = selectedInstance.behavior === b.id;
                        return (
                          <button
                            key={b.id}
                            onClick={() => updateSelected({ behavior: b.id })}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left cursor-pointer transition ${
                              active
                                ? 'bg-[var(--bg-elevated)] border-[var(--accent-persimmon)] shadow-[0_2px_0_var(--accent-persimmon)]'
                                : 'bg-[var(--bg-sunken)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <div>
                              <div className="text-[12.5px] font-semibold">{b.label}</div>
                              <div className="text-[11px] text-[var(--ink-muted)]">{b.desc}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {(selectedInstance.behavior === 'patrol' || selectedInstance.behavior === 'roam') && (
                      <div className="pt-2">
                        <NumericSlider
                          label={selectedInstance.behavior === 'patrol' ? 'Patrol Range' : 'Roam Range'}
                          value={selectedInstance.motionRangePx ?? 135}
                          min={40}
                          max={360}
                          step={5}
                          decimals={0}
                          unit="px"
                          resetValue={135}
                          onChange={(v) => updateSelectedDebounced({ motionRangePx: Math.round(v) })}
                          onCommit={(v) => updateSelected({ motionRangePx: Math.round(v) })}
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Mood / Life Motion
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {MOODS.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => updateSelected({ proceduralMood: m.id })}
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border cursor-pointer ${
                            selectedInstance.proceduralMood === m.id
                              ? 'bg-[var(--accent-persimmon)] text-white border-[var(--accent-persimmon-deep)]'
                              : 'bg-[var(--bg-sunken)] text-[var(--ink-secondary)] border-[var(--border-subtle)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Embedded GLB animation clip selector */}
                  {selectedCompanion.kind === 'model3d' &&
                    (clipMap[selectedCompanion.id]?.length ||
                      selectedCompanion.model3dMeta?.clipNames?.length ||
                      0) > 0 && (
                      <div className="space-y-1.5">
                        <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          3D Animation Clip
                        </label>
                        <select
                          className="pokopuff-input"
                          value={selectedInstance.selectedClip || ''}
                          onChange={(e) => updateSelected({ selectedClip: e.target.value })}
                        >
                          {(
                            clipMap[selectedCompanion.id] ||
                            selectedCompanion.model3dMeta?.clipNames ||
                            []
                          ).map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                  {/* Video matte selector */}
                  {selectedCompanion.kind === 'video' && (
                    <div className="space-y-3 p-3 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
                      <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        Video Overlay Mode
                      </label>
                      <div className="grid grid-cols-3 gap-1">
                        {(['alpha', 'chroma', 'sticker'] as const).map((mode) => (
                          <button
                            key={mode}
                            onClick={() =>
                              void onUpdateCompanion({
                                ...selectedCompanion,
                                videoMatte: { ...selectedCompanion.videoMatte, mode },
                              })
                            }
                            className={`py-1.5 rounded-lg text-[11.5px] font-semibold capitalize border cursor-pointer ${
                              selectedCompanion.videoMatte.mode === mode
                                ? 'bg-[var(--bg-surface)] border-[var(--accent-persimmon)] text-[var(--ink-primary)]'
                                : 'border-transparent text-[var(--ink-muted)]'
                            }`}
                          >
                            {mode === 'chroma' ? 'Key Bg' : mode}
                          </button>
                        ))}
                      </div>
                      {selectedCompanion.videoMatte.mode === 'chroma' && (
                        <div className="space-y-2.5 pt-1">
                          <NumericSlider
                            label="Key Tolerance"
                            value={
                              matteDraft?.companionId === selectedCompanion.id &&
                              matteDraft.similarity !== undefined
                                ? matteDraft.similarity
                                : (selectedCompanion.videoMatte.similarity ?? 0.24)
                            }
                            min={0.05}
                            max={0.55}
                            step={0.01}
                            displayMultiplier={100}
                            decimals={0}
                            unit="%"
                            resetValue={0.24}
                            onChange={(similarity) =>
                              updateMatteDebounced(selectedCompanion, { similarity })
                            }
                            onCommit={(similarity) =>
                              commitMatteNow(selectedCompanion, { similarity })
                            }
                          />
                          <NumericSlider
                            label="Key Smoothness"
                            value={
                              matteDraft?.companionId === selectedCompanion.id &&
                              matteDraft.smoothness !== undefined
                                ? matteDraft.smoothness
                                : (selectedCompanion.videoMatte.smoothness ?? 0.08)
                            }
                            min={0.01}
                            max={0.35}
                            step={0.01}
                            displayMultiplier={100}
                            decimals={0}
                            unit="%"
                            resetValue={0.08}
                            onChange={(smoothness) =>
                              updateMatteDebounced(selectedCompanion, { smoothness })
                            }
                            onCommit={(smoothness) =>
                              commitMatteNow(selectedCompanion, { smoothness })
                            }
                          />
                        </div>
                      )}
                      <NumericSlider
                        label="Video Speed"
                        value={selectedInstance.playbackRate ?? 1}
                        min={0.25}
                        max={2.5}
                        step={0.05}
                        decimals={2}
                        unit="×"
                        resetValue={1}
                        onChange={(playbackRate) => updateSelectedDebounced({ playbackRate })}
                        onCommit={(playbackRate) => updateSelected({ playbackRate })}
                      />
                    </div>
                  )}

                  {/* Animation Tuning */}
                  <div className="space-y-3 p-3.5 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
                    <div className="flex items-center justify-between">
                      <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        Animation Tuning
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelected({
                            energy: 1,
                            bounceAmplitude: 1,
                            swayAmplitude: 1,
                            breathAmplitude: 1,
                            clipSpeed: 1,
                            idleMotionOn3d: true,
                            rotationYDeg: 0,
                            rotationXDeg: 0,
                            rotationZDeg: 0,
                            modelZoom: 1,
                            modelOffsetY: 0,
                            targetFps: 0,
                            autoSpinSpeed: 0,
                            lightingPreset: 'warm',
                            showShadow: true,
                            playbackRate: 1,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--accent-persimmon)] cursor-pointer"
                        title="Reset animation & 3D settings"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    </div>

                    <NumericSlider
                      label="Energy / Speed"
                      value={selectedInstance.energy}
                      min={0.2}
                      max={2.5}
                      step={0.05}
                      decimals={2}
                      unit="×"
                      resetValue={1}
                      onChange={(energy) => updateSelectedDebounced({ energy })}
                      onCommit={(energy) => updateSelected({ energy })}
                    />
                    <NumericSlider
                      label="Bounce Height"
                      value={selectedInstance.bounceAmplitude ?? 1}
                      min={0}
                      max={2}
                      step={0.05}
                      decimals={2}
                      unit="×"
                      resetValue={1}
                      onChange={(bounceAmplitude) => updateSelectedDebounced({ bounceAmplitude })}
                      onCommit={(bounceAmplitude) => updateSelected({ bounceAmplitude })}
                    />
                    <NumericSlider
                      label="Sway / Tilt"
                      value={selectedInstance.swayAmplitude ?? 1}
                      min={0}
                      max={2}
                      step={0.05}
                      decimals={2}
                      unit="×"
                      resetValue={1}
                      onChange={(swayAmplitude) => updateSelectedDebounced({ swayAmplitude })}
                      onCommit={(swayAmplitude) => updateSelected({ swayAmplitude })}
                    />
                    <NumericSlider
                      label="Breathing"
                      value={selectedInstance.breathAmplitude ?? 1}
                      min={0}
                      max={2}
                      step={0.05}
                      decimals={2}
                      unit="×"
                      resetValue={1}
                      onChange={(breathAmplitude) => updateSelectedDebounced({ breathAmplitude })}
                      onCommit={(breathAmplitude) => updateSelected({ breathAmplitude })}
                    />

                    {selectedCompanion.kind === 'model3d' &&
                      (clipMap[selectedCompanion.id]?.length ||
                        selectedCompanion.model3dMeta?.clipNames?.length ||
                        0) > 0 && (
                        <NumericSlider
                          label="3D Clip Speed"
                          value={selectedInstance.clipSpeed ?? 1}
                          min={0.2}
                          max={2.5}
                          step={0.05}
                          decimals={2}
                          unit="×"
                          resetValue={1}
                          onChange={(clipSpeed) => updateSelectedDebounced({ clipSpeed })}
                          onCommit={(clipSpeed) => updateSelected({ clipSpeed })}
                        />
                      )}

                    {(selectedCompanion.kind === 'model3d' ||
                      selectedCompanion.kind === 'procedural3d') && (
                      <label className="flex items-center justify-between pt-0.5 text-[12px] font-medium text-[var(--ink-secondary)] cursor-pointer">
                        <span>Pokopuff 3D Life Motion</span>
                        <input
                          type="checkbox"
                          checked={selectedInstance.idleMotionOn3d ?? true}
                          onChange={(e) => updateSelected({ idleMotionOn3d: e.target.checked })}
                          className="accent-[var(--accent-persimmon)] w-4 h-4"
                        />
                      </label>
                    )}
                  </div>

                  {/* 3D Model Orientation & Lighting */}
                  {(selectedCompanion.kind === 'model3d' ||
                    selectedCompanion.kind === 'procedural3d') && (
                    <div className="space-y-3 p-3.5 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
                      <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        3D Orientation &amp; Lighting
                      </label>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                          Quick Orient
                        </span>
                        <div className="grid grid-cols-4 gap-1">
                          {(
                            [
                              { label: 'Front', yaw: 0 },
                              { label: 'Right', yaw: 90 },
                              { label: 'Back', yaw: 180 },
                              { label: 'Left', yaw: -90 },
                            ] as const
                          ).map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => updateSelected({ rotationYDeg: p.yaw })}
                              className={`py-1 rounded-lg text-[10.5px] font-semibold border cursor-pointer ${
                                Math.round(selectedInstance.rotationYDeg ?? 0) === p.yaw
                                  ? 'bg-[var(--bg-surface)] border-[var(--accent-persimmon)] text-[var(--ink-primary)]'
                                  : 'bg-[var(--bg-surface)]/55 border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          <button
                            type="button"
                            onClick={() => updateSelected({ rotationXDeg: -90 })}
                            className="py-1 rounded-lg text-[10.5px] font-semibold border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] cursor-pointer"
                            title="Stand up Z-up models (-90° X)"
                          >
                            Stand Up
                          </button>
                          <button
                            type="button"
                            onClick={() => updateSelected({ rotationXDeg: 90 })}
                            className="py-1 rounded-lg text-[10.5px] font-semibold border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] cursor-pointer"
                            title="Tilt forward (+90° X)"
                          >
                            Tilt +90°
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateSelected({
                                rotationZDeg: (selectedInstance.rotationZDeg ?? 0) === 180 ? 0 : 180,
                              })
                            }
                            className="py-1 rounded-lg text-[10.5px] font-semibold border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] cursor-pointer"
                            title="Flip upside down (180° Z)"
                          >
                            Flip Z
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateSelected({
                                rotationYDeg: 0,
                                rotationXDeg: 0,
                                rotationZDeg: 0,
                                modelZoom: 1,
                                modelOffsetY: 0,
                              })
                            }
                            className="py-1 rounded-lg text-[10.5px] font-semibold border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 text-[var(--ink-muted)] hover:text-[var(--accent-persimmon)] cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                      </div>

                      <NumericSlider
                        label="Facing (Yaw Y)"
                        value={selectedInstance.rotationYDeg ?? 0}
                        min={-180}
                        max={180}
                        step={1}
                        decimals={0}
                        unit="°"
                        resetValue={0}
                        onChange={(rotationYDeg) => updateSelectedDebounced({ rotationYDeg })}
                        onCommit={(rotationYDeg) => updateSelected({ rotationYDeg })}
                      />
                      <NumericSlider
                        label="Tilt (Pitch X)"
                        value={selectedInstance.rotationXDeg ?? 0}
                        min={-180}
                        max={180}
                        step={1}
                        decimals={0}
                        unit="°"
                        resetValue={0}
                        onChange={(rotationXDeg) => updateSelectedDebounced({ rotationXDeg })}
                        onCommit={(rotationXDeg) => updateSelected({ rotationXDeg })}
                      />
                      <NumericSlider
                        label="Roll (Z)"
                        value={selectedInstance.rotationZDeg ?? 0}
                        min={-180}
                        max={180}
                        step={1}
                        decimals={0}
                        unit="°"
                        resetValue={0}
                        onChange={(rotationZDeg) => updateSelectedDebounced({ rotationZDeg })}
                        onCommit={(rotationZDeg) => updateSelected({ rotationZDeg })}
                      />
                      <NumericSlider
                        label="Model Zoom"
                        value={selectedInstance.modelZoom ?? 1}
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        decimals={2}
                        unit="×"
                        resetValue={1}
                        onChange={(modelZoom) => updateSelectedDebounced({ modelZoom })}
                        onCommit={(modelZoom) => updateSelected({ modelZoom })}
                      />
                      <NumericSlider
                        label="Height Offset"
                        value={selectedInstance.modelOffsetY ?? 0}
                        min={-0.6}
                        max={0.6}
                        step={0.02}
                        decimals={2}
                        resetValue={0}
                        onChange={(modelOffsetY) => updateSelectedDebounced({ modelOffsetY })}
                        onCommit={(modelOffsetY) => updateSelected({ modelOffsetY })}
                      />
                      <NumericSlider
                        label="Turntable Spin"
                        value={selectedInstance.autoSpinSpeed ?? 0}
                        min={-3}
                        max={3}
                        step={0.1}
                        decimals={1}
                        unit="×"
                        resetValue={0}
                        onChange={(autoSpinSpeed) => updateSelectedDebounced({ autoSpinSpeed })}
                        onCommit={(autoSpinSpeed) => updateSelected({ autoSpinSpeed })}
                      />

                      <div className="space-y-1.5">
                        <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                          Lighting Mood
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {LIGHTING_PRESET_OPTIONS.map((lp) => (
                            <button
                              key={lp.id}
                              type="button"
                              onClick={() => updateSelected({ lightingPreset: lp.id })}
                              className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                (selectedInstance.lightingPreset ?? 'warm') === lp.id
                                  ? 'bg-[var(--bg-surface)] border-[var(--accent-persimmon)] text-[var(--ink-primary)]'
                                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                              }`}
                            >
                              {lp.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="flex items-center justify-between text-[12px] font-medium text-[var(--ink-secondary)] cursor-pointer">
                        <span>Ground Shadow</span>
                        <input
                          type="checkbox"
                          checked={selectedInstance.showShadow ?? true}
                          onChange={(e) => updateSelected({ showShadow: e.target.checked })}
                          className="accent-[var(--accent-persimmon)] w-4 h-4"
                        />
                      </label>
                    </div>
                  )}

                  {/* 3D Performance & Optimization (for GLB models) */}
                  {selectedCompanion.kind === 'model3d' && (() => {
                    const stats = modelStatsMap[selectedCompanion.id];
                    const activeQuality = selectedInstance.modelQuality ?? 'auto';
                    const activeQualityInfo =
                      QUALITY_OPTIONS.find((q) => q.id === activeQuality) ?? QUALITY_OPTIONS[0];
                    return (
                      <div className="space-y-3 p-3.5 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                            Performance &amp; Quality
                          </label>
                          {stats?.wasOptimized && (
                            <span className="text-[10px] font-mono-num uppercase px-1.5 py-0.5 rounded bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] font-semibold">
                              Optimized
                            </span>
                          )}
                        </div>

                        {stats && (
                          <div className="flex flex-wrap gap-1.5 text-[10.5px] font-mono-num">
                            <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]">
                              {stats.activeTriangles < stats.originalTriangles
                                ? `${formatTris(stats.originalTriangles)} → ${formatTris(stats.activeTriangles)} tris`
                                : `${formatTris(stats.activeTriangles)} tris`}
                            </span>
                            {stats.maxTexturePx > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]">
                                {stats.optimizedTexturePx < stats.maxTexturePx
                                  ? `${stats.maxTexturePx} → ${stats.optimizedTexturePx}px tex`
                                  : `${stats.optimizedTexturePx}px tex`}
                              </span>
                            )}
                            {stats.avgRenderMs !== undefined && (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-muted)]">
                                {stats.avgRenderMs}ms · {stats.effectiveFps} FPS
                              </span>
                            )}
                            {stats.skinned && (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] font-semibold">
                                Rigged
                              </span>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-4 gap-1">
                          {QUALITY_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updateSelected({ modelQuality: opt.id })}
                              className={`py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                activeQuality === opt.id
                                  ? 'bg-[var(--bg-surface)] border-[var(--accent-persimmon)] text-[var(--ink-primary)]'
                                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                          {activeQualityInfo.desc}
                        </p>

                        <NumericSlider
                          label="FPS Cap (0 = Auto)"
                          value={selectedInstance.targetFps ?? 0}
                          min={0}
                          max={60}
                          step={1}
                          decimals={0}
                          resetValue={0}
                          onChange={(v) => updateSelectedDebounced({ targetFps: Math.round(v) })}
                          onCommit={(v) => updateSelected({ targetFps: Math.round(v) })}
                        />
                      </div>
                    );
                  })()}

                  <div className="space-y-2">
                    <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Entrance &amp; Exit
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {TRANSITIONS.map((tr) => (
                        <button
                          key={tr.id}
                          onClick={() => updateSelected({ transition: tr.id })}
                          className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold border cursor-pointer ${
                            selectedInstance.transition === tr.id
                              ? 'bg-[var(--accent-cobalt)] text-white border-[var(--accent-cobalt)]'
                              : 'bg-[var(--bg-sunken)] text-[var(--ink-secondary)] border-[var(--border-subtle)]'
                          }`}
                        >
                          {tr.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {inspectorTab === 'when' && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                      Presence Rule
                    </label>
                    {PRESENCE_MODES.map((pm) => {
                      const active = selectedInstance.presence === pm.id;
                      return (
                        <button
                          key={pm.id}
                          onClick={() => updateSelected({ presence: pm.id })}
                          className={`w-full px-3 py-2.5 rounded-xl border text-left cursor-pointer transition ${
                            active
                              ? 'bg-[var(--bg-elevated)] border-[var(--accent-persimmon)] shadow-[0_2px_0_var(--accent-persimmon)]'
                              : 'bg-[var(--bg-sunken)] border-[var(--border-subtle)]'
                          }`}
                        >
                          <div className="text-[12.5px] font-semibold">{pm.label}</div>
                          <div className="text-[11px] text-[var(--ink-muted)]">{pm.desc}</div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedInstance.presence === 'peekaboo' && (
                    <div className="space-y-3 p-3.5 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
                      <NumericSlider
                        label="Pop in every"
                        value={selectedInstance.peekEveryMinutes}
                        min={0.25}
                        max={60}
                        step={0.25}
                        decimals={2}
                        unit="min"
                        resetValue={0.5}
                        onChange={(peekEveryMinutes) => updateSelectedDebounced({ peekEveryMinutes })}
                        onCommit={(peekEveryMinutes) => updateSelected({ peekEveryMinutes })}
                      />
                      <NumericSlider
                        label="Stay visible for"
                        value={selectedInstance.peekDurationSeconds}
                        min={3}
                        max={120}
                        step={1}
                        decimals={0}
                        unit="s"
                        resetValue={10}
                        onChange={(peekDurationSeconds) =>
                          updateSelectedDebounced({ peekDurationSeconds: Math.round(peekDurationSeconds) })
                        }
                        onCommit={(peekDurationSeconds) =>
                          updateSelected({ peekDurationSeconds: Math.round(peekDurationSeconds) })
                        }
                      />
                    </div>
                  )}

                  {selectedInstance.presence === 'schedule' && (
                    <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--ink-muted)]">
                          Start
                        </label>
                        <input
                          type="time"
                          className="pokopuff-input font-mono-num"
                          value={selectedInstance.scheduleStart}
                          onChange={(e) => updateSelected({ scheduleStart: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--ink-muted)]">
                          End
                        </label>
                        <input
                          type="time"
                          className="pokopuff-input font-mono-num"
                          value={selectedInstance.scheduleEnd}
                          onChange={(e) => updateSelected({ scheduleEnd: e.target.value })}
                        />
                      </div>
                    </div>
                  )}

                  {selectedInstance.presence === 'break_reminder' && (
                    <div className="space-y-3 p-3.5 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
                      <NumericSlider
                        label="Remind every"
                        value={selectedInstance.breakEveryMinutes}
                        min={5}
                        max={180}
                        step={5}
                        decimals={0}
                        unit="min"
                        resetValue={45}
                        onChange={(breakEveryMinutes) =>
                          updateSelectedDebounced({ breakEveryMinutes: Math.round(breakEveryMinutes) })
                        }
                        onCommit={(breakEveryMinutes) =>
                          updateSelected({ breakEveryMinutes: Math.round(breakEveryMinutes) })
                        }
                      />
                      <div className="space-y-1">
                        <label className="text-[11.5px] font-semibold text-[var(--ink-muted)]">
                          Speech Bubble Note
                        </label>
                        <input
                          type="text"
                          className="pokopuff-input"
                          placeholder="Time to stretch & drink water!"
                          value={selectedInstance.bubbleText || ''}
                          onChange={(e) => updateSelected({ bubbleText: e.target.value })}
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3">
            <p className="font-display text-[17px] font-bold">No companion selected</p>
            <p className="text-[12.5px] text-[var(--ink-muted)]">
              Add a companion to the stage to customize where, how, and when it appears.
            </p>
            <button className="pokopuff-btn-primary text-[12.5px]" onClick={onGoCreate}>
              Create Companion
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
