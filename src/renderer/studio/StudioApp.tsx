import { useCallback, useEffect, useState } from 'react';
import {
  Compass,
  Grid2x2,
  Loader2,
  Minimize2,
  Move,
  Plus,
  Power,
  Settings,
} from 'lucide-react';
import type {
  AppSettings,
  CompanionAsset,
  Fal3dRequest,
  FalCutoutRequest,
  FalJobState,
  FalVideoRequest,
  PlatformInfo,
  PokopuffState,
  StageInstance,
} from '../../shared/types';
import { pokopuffApi } from '../api';
import { PokopuffLogo } from '../components/PokopuffLogo';
import { StageView } from './StageView';
import { CreateView } from './CreateView';
import { CastView } from './CastView';
import { SettingsDrawer } from './SettingsDrawer';

export type StudioTab = 'stage' | 'create' | 'cast';

export type FalJobStartPayload =
  | { mode: 'puppet'; name: string; req: FalCutoutRequest }
  | { mode: 'video'; name: string; req: FalVideoRequest }
  | { mode: '3d'; name: string; req: Fal3dRequest };

export function StudioApp() {
  const [state, setState] = useState<PokopuffState | null>(null);
  const [platformInfo, setPlatformInfo] = useState<PlatformInfo | null>(null);
  const [tab, setTab] = useState<StudioTab>('stage');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [jobState, setJobState] = useState<FalJobState | null>(null);
  const [createSeed, setCreateSeed] = useState<{
    mode: 'puppet' | 'video' | '3d' | 'import';
    imageUrl?: string;
    name?: string;
  } | null>(null);

  const refreshPlatformInfo = useCallback(() => {
    void pokopuffApi.getPlatformInfo().then(setPlatformInfo);
  }, []);

  useEffect(() => {
    void pokopuffApi.getState().then((s) => {
      setState(s);
      if (s.instances[0]) setSelectedInstanceId(s.instances[0].id);
    });
    refreshPlatformInfo();
    const unsubState = pokopuffApi.onStateUpdated((next) => setState(next));
    const unsubInfo = pokopuffApi.onPlatformInfoUpdated((info) => setPlatformInfo(info));
    const unsubProgress = pokopuffApi.onFalProgress((p) => {
      setJobState((prev) =>
        prev && prev.jobId === p.jobId ? { ...prev, progress: p } : prev
      );
    });
    return () => {
      unsubState();
      unsubInfo();
      unsubProgress();
    };
  }, [refreshPlatformInfo]);

  useEffect(() => {
    if (!state) return;
    document.documentElement.setAttribute('data-theme', state.settings.theme);
  }, [state?.settings.theme]);

  const handleStartFalJob = useCallback(async (payload: FalJobStartPayload) => {
    const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setJobState({
      jobId,
      mode: payload.mode,
      name: payload.name,
      running: true,
      progress: {
        jobId,
        stage: 'uploading',
        status: 'Starting job...',
        percent: 4,
        logs: [],
      },
      previewAsset: null,
      notes: [],
      errorMsg: null,
    });

    try {
      const res =
        payload.mode === 'puppet'
          ? await pokopuffApi.runFalCutout(payload.req, jobId)
          : payload.mode === 'video'
            ? await pokopuffApi.runFalVideo(payload.req, jobId)
            : await pokopuffApi.runFal3d(payload.req, jobId);

      setJobState((prev) =>
        prev && prev.jobId === jobId
          ? {
              ...prev,
              running: false,
              previewAsset: res.companion,
              notes: res.notes,
              errorMsg: null,
            }
          : prev
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setJobState((prev) =>
        prev && prev.jobId === jobId
          ? {
              ...prev,
              running: false,
              errorMsg: msg,
            }
          : prev
      );
    }
  }, []);

  const handleCancelFalJob = useCallback(async () => {
    if (!jobState || !jobState.running) return;
    await pokopuffApi.cancelFalJob(jobState.jobId);
    setJobState((prev) =>
      prev && prev.jobId === jobState.jobId
        ? {
            ...prev,
            running: false,
            errorMsg: 'Generation cancelled.',
          }
        : prev
    );
  }, [jobState]);

  const handleClearJobState = useCallback(() => {
    setJobState((prev) => (prev?.running ? prev : null));
  }, []);

  if (!state) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--ink-muted)] text-sm font-medium">
        Loading Pokopuff Studio...
      </div>
    );
  }

  const handleSaveSettings = async (partial: Partial<AppSettings>) => {
    const next = await pokopuffApi.updateSettings(partial);
    setState(next);
    refreshPlatformInfo();
  };

  const handleUpsertInstance = async (instance: StageInstance) => {
    const next = await pokopuffApi.upsertInstance(instance);
    setState(next);
  };

  const handleDeleteInstance = async (instanceId: string) => {
    const next = await pokopuffApi.deleteInstance(instanceId);
    setState(next);
    if (selectedInstanceId === instanceId) {
      setSelectedInstanceId(next.instances[0]?.id ?? null);
    }
  };

  const handleToggleOverlay = async () => {
    const next = await pokopuffApi.setOverlayEnabled(!state.settings.overlayEnabled);
    setState(next);
    refreshPlatformInfo();
  };

  const handleToggleDragOnScreen = async () => {
    const next = await pokopuffApi.setOverlayInteractive(!state.settings.overlayInteractive);
    setState(next);
    refreshPlatformInfo();
  };

  const handleCompanionCreated = async (companion: CompanionAsset, autoStage = true) => {
    const next = await pokopuffApi.addCompanion(companion, autoStage);
    setState(next);
    setJobState((prev) => (prev?.previewAsset?.id === companion.id ? null : prev));
    if (autoStage) {
      const added = next.instances.find((i) => i.companionId === companion.id);
      if (added) setSelectedInstanceId(added.id);
      setTab('stage');
    }
  };

  const handleJumpToCreate = (
    companion: CompanionAsset,
    mode: 'video' | '3d' | 'puppet'
  ) => {
    setCreateSeed({
      mode,
      imageUrl: companion.sourceImageUrl || (companion.kind === 'puppet' ? companion.assetUrl : undefined),
      name: `${companion.name} ${mode === '3d' ? '3D' : 'Loop'}`,
    });
    setTab('create');
  };

  const hasFalKey = Boolean(state.settings.falApiKey || platformInfo?.hasEnvFalKey);
  const overlayOn = state.settings.overlayEnabled;
  const dragOn = state.settings.overlayInteractive;

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)] overflow-hidden">
      {/* Tactile Top Studio Bar */}
      <header className="h-[62px] shrink-0 px-5 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-3">
          <PokopuffLogo size={30} />
          <div className="leading-tight">
            <div className="font-display text-[18px] font-bold tracking-tight flex items-center gap-2">
              Pokopuff
              <span className="text-[10px] font-mono-num uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-[var(--bg-sunken)] text-[var(--ink-muted)] border border-[var(--border-subtle)]">
                Studio
              </span>
            </div>
          </div>
        </div>

        {/* 3-Tab Segmented Navigation */}
        <nav className="flex items-center gap-1 p-1 rounded-[13px] bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
          {(
            [
              { id: 'stage', label: 'Stage', icon: Compass },
              { id: 'create', label: 'Create', icon: Plus },
              { id: 'cast', label: 'Cast', icon: Grid2x2 },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[10px] text-[13px] font-semibold cursor-pointer transition ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_0_var(--border-strong),0_2px_6px_rgba(31,28,24,0.06)] border border-[var(--border-subtle)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          {jobState?.running && tab !== 'create' && (
            <button
              onClick={() => setTab('create')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[11px] text-[11.5px] font-semibold bg-[var(--accent-marigold-soft)] text-[var(--accent-marigold)] border border-[var(--accent-marigold)]/40 cursor-pointer"
              title="Click to view active creation job"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              {jobState.progress?.percent ?? 0}%
            </button>
          )}

          {!jobState?.running && jobState?.previewAsset && tab !== 'create' && (
            <button
              onClick={() => setTab('create')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[11px] text-[11.5px] font-semibold bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] border border-[var(--accent-sage)]/40 cursor-pointer"
              title="Your generated companion is ready to save"
            >
              Ready: {jobState.previewAsset.name}
            </button>
          )}

          <button
            onClick={handleToggleDragOnScreen}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[11px] text-[12.5px] font-semibold border cursor-pointer transition ${
              dragOn
                ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] border-[var(--accent-cobalt)]'
                : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-strong)] hover:bg-[var(--bg-sunken)]'
            }`}
            title="Temporarily unlock overlay to drag or corner-snap pets (Esc or click outside to lock back to click-through sticker mode)"
          >
            <Move className="w-3.5 h-3.5" />
            {dragOn ? 'Dragging Live' : 'Drag on Screen'}
          </button>

          <button
            onClick={handleToggleOverlay}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[11px] text-[12.5px] font-semibold border cursor-pointer transition ${
              overlayOn
                ? 'bg-[var(--accent-sage)] text-[#FFFDF9] border-[#2C6C50] shadow-[0_2px_0_#2C6C50]'
                : 'bg-[var(--accent-persimmon)] text-[#FFFDF9] border-[var(--accent-persimmon-deep)] shadow-[0_2px_0_var(--accent-persimmon-deep)] hover:brightness-105'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {overlayOn ? 'Pets Live' : 'Start Pets'}
          </button>

          <button
            onClick={() => void pokopuffApi.hideToBackground()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[11px] text-[12.5px] font-semibold border cursor-pointer transition bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-sunken)]"
            title="Start pets on desktop and run Pokopuff in the background"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Background
          </button>

          <button
            onClick={() => {
              refreshPlatformInfo();
              setSettingsOpen(true);
            }}
            className="relative p-2 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-sunken)] text-[var(--ink-secondary)] cursor-pointer transition"
            title="Settings & fal.ai key"
            aria-label="Open settings"
          >
            <Settings className="w-4 h-4" />
            {!hasFalKey && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--accent-persimmon)] border-2 border-[var(--bg-surface)]" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {tab === 'stage' && (
          <StageView
            state={state}
            platformInfo={platformInfo}
            selectedInstanceId={selectedInstanceId}
            onSelectInstance={setSelectedInstanceId}
            onUpsertInstance={handleUpsertInstance}
            onDeleteInstance={handleDeleteInstance}
            onUpdateCompanion={async (c) => {
              const next = await pokopuffApi.updateCompanion(c);
              setState(next);
            }}
            onSummon={async (id) => {
              await pokopuffApi.summonInstance(id, 8);
            }}
            onGoCreate={() => setTab('create')}
          />
        )}

        {tab === 'create' && (
          <CreateView
            settings={state.settings}
            hasFalKey={hasFalKey}
            seed={createSeed}
            jobState={jobState}
            onStartFalJob={handleStartFalJob}
            onCancelFalJob={handleCancelFalJob}
            onClearJobState={handleClearJobState}
            onConsumeSeed={() => setCreateSeed(null)}
            onOpenSettings={() => {
              refreshPlatformInfo();
              setSettingsOpen(true);
            }}
            onCompanionCreated={handleCompanionCreated}
          />
        )}

        {tab === 'cast' && (
          <CastView
            state={state}
            onAddToStage={async (companionId) => {
              const target = state.companions.find((c) => c.id === companionId);
              if (!target) return;
              const existing = state.instances.find((i) => i.companionId === companionId);
              if (existing) {
                setSelectedInstanceId(existing.id);
                if (!existing.enabled) {
                  await handleUpsertInstance({ ...existing, enabled: true });
                }
              } else {
                const { createDefaultStageInstance } = await import('../../shared/starters');
                const offset = (state.instances.length % 4) * 14;
                const inst = createDefaultStageInstance(companionId, {
                  x: Math.max(14, Math.min(86, 82 - offset)),
                  y: 80,
                });
                await handleUpsertInstance(inst);
                setSelectedInstanceId(inst.id);
              }
              setTab('stage');
            }}
            onRemoveFromStage={async (instanceId) => {
              await handleDeleteInstance(instanceId);
            }}
            onDeleteCompanion={async (companionId) => {
              const next = await pokopuffApi.deleteCompanion(companionId);
              setState(next);
            }}
            onDuplicateCompanion={async (companion) => {
              const copy: CompanionAsset = {
                ...companion,
                id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                name: `${companion.name} Copy`,
                createdAt: Date.now(),
                builtIn: false,
              };
              const next = await pokopuffApi.addCompanion(copy, false);
              setState(next);
            }}
            onTransformCompanion={handleJumpToCreate}
            onGoCreate={() => setTab('create')}
          />
        )}
      </main>

      <SettingsDrawer
        open={settingsOpen}
        settings={state.settings}
        platformInfo={platformInfo}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
      />
    </div>
  );
}
