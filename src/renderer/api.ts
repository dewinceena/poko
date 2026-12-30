import type {
  AppSettings,
  CompanionAsset,
  FalJobProgress,
  PokopuffAPI,
  PokopuffState,
  ScreenCorner,
  StageInstance,
  UploadedLocalFile,
} from '../shared/types';
import { computeCornerInstances, computeHopInstances } from '../shared/placement';
import { createDefaultStageInstance, createInitialState, extractCompanionStageDefaults } from '../shared/starters';

declare global {
  interface Window {
    pokopuff?: PokopuffAPI;
  }
}

const STORAGE_KEY = 'pokopuff_browser_state_v1';

function createBrowserFallbackApi(): PokopuffAPI {
  const listeners = new Set<(state: PokopuffState) => void>();
  const summonListeners = new Set<(p: { instanceId: string; untilMs: number }) => void>();

  const load = (): PokopuffState => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as PokopuffState;
    } catch {
      // ignore
    }
    return createInitialState();
  };

  let state = load();

  const persist = (next: PokopuffState): PokopuffState => {
    state = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota
    }
    listeners.forEach((fn) => fn(next));
    return next;
  };

  return {
    getState: async () => structuredClone(state),
    saveState: async (partial) =>
      persist({
        companions: partial.companions ?? state.companions,
        instances: partial.instances ?? state.instances,
        settings: partial.settings ? { ...state.settings, ...partial.settings } : state.settings,
      }),
    updateSettings: async (partial: Partial<AppSettings>) =>
      persist({ ...state, settings: { ...state.settings, ...partial } }),
    addCompanion: async (companion: CompanionAsset, autoStage = true) => {
      const companions = [companion, ...state.companions.filter((c) => c.id !== companion.id)];
      const instances = [...state.instances];
      if (autoStage && !instances.some((i) => i.companionId === companion.id)) {
        instances.push(
          createDefaultStageInstance(companion.id, extractCompanionStageDefaults(companion))
        );
      }
      return persist({ ...state, companions, instances });
    },
    updateCompanion: async (companion: CompanionAsset) =>
      persist({
        ...state,
        companions: state.companions.map((c) => (c.id === companion.id ? companion : c)),
      }),
    deleteCompanion: async (companionId: string) =>
      persist({
        ...state,
        companions: state.companions.filter((c) => c.id !== companionId),
        instances: state.instances.filter((i) => i.companionId !== companionId),
      }),
    upsertInstance: async (instance: StageInstance) => {
      const exists = state.instances.some((i) => i.id === instance.id);
      const instances = exists
        ? state.instances.map((i) => (i.id === instance.id ? instance : i))
        : [...state.instances, instance];
      return persist({ ...state, instances });
    },
    deleteInstance: async (instanceId: string) =>
      persist({ ...state, instances: state.instances.filter((i) => i.id !== instanceId) }),
    summonInstance: async (instanceId: string, durationSeconds = 8) => {
      const untilMs = Date.now() + durationSeconds * 1000;
      summonListeners.forEach((fn) => fn({ instanceId, untilMs }));
    },
    setOverlayEnabled: async (enabled: boolean) =>
      persist({
        ...state,
        settings: {
          ...state.settings,
          overlayEnabled: enabled,
          ...(enabled ? {} : { overlayInteractive: false }),
        },
      }),
    setOverlayInteractive: async (interactive: boolean) =>
      persist({
        ...state,
        settings: {
          ...state.settings,
          overlayInteractive: interactive,
          ...(interactive ? { overlayEnabled: true } : {}),
        },
      }),
    hopPetsOutOfWay: async (instanceId?: string) =>
      persist({
        ...state,
        instances: computeHopInstances(state.instances, instanceId),
      }),
    movePetsToCorner: async (corner: ScreenCorner, instanceId?: string) =>
      persist({
        ...state,
        instances: computeCornerInstances(state.instances, corner, instanceId),
      }),
    hideToBackground: async () => {
      persist({
        ...state,
        settings: {
          ...state.settings,
          overlayEnabled: true,
          overlayInteractive: false,
        },
      });
    },
    openStudio: async () => {},
    quitApp: async () => {},
    getPlatformInfo: async () => ({
      platform: 'linux',
      sessionType: 'wayland',
      desktop: 'Hyprland (Preview Mode)',
      isHyprland: true,
      isWayland: true,
      isWindows: false,
      monitors: [
        {
          id: 'primary',
          label: 'Display 1 (Primary)',
          x: 0,
          y: 0,
          width: 1920,
          height: 1080,
          scaleFactor: 1,
          isPrimary: true,
        },
      ],
      hyprlandRulesSnippet: [
        '# ~/.config/hypr/hyprland.conf (Hyprland 0.53+, applied automatically at runtime)',
        'windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, no_focus true, no_initial_focus true, no_follow_mouse true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay)$',
        'windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay \\(Drag\\))$',
      ].join('\n'),
      hyprlandKeybindsSnippet: [
        '# Optional quick-move shortcuts for Hyprland (~/.config/hypr/hyprland.conf)',
        'bind = SUPER SHIFT, M, exec, pokopuff --move',
        'bind = SUPER SHIFT, H, exec, pokopuff --hop',
      ].join('\n'),
      hasEnvFalKey: false,
    }),
    saveDataUrl: async (dataUrl, baseName) => ({
      name: baseName,
      filePath: '',
      assetUrl: dataUrl,
      mimeType: 'image/png',
      size: dataUrl.length,
    }),
    importFilesDialog: async () => [],
    importFileBuffers: async (files) => {
      const out: UploadedLocalFile[] = [];
      for (const f of files) {
        const blob = new Blob([f.bytes as BlobPart], { type: f.mimeType || 'application/octet-stream' });
        out.push({
          name: f.name,
          filePath: '',
          assetUrl: URL.createObjectURL(blob),
          mimeType: f.mimeType || 'application/octet-stream',
          size: f.bytes.byteLength,
        });
      }
      return out;
    },
    cleanupUnusedAssets: async () => {},
    runFalCutout: async () => {
      throw new Error('Launch Pokopuff desktop app (Electron) to run fal.ai pipelines.');
    },
    runFalVideo: async () => {
      throw new Error('Launch Pokopuff desktop app (Electron) to run fal.ai pipelines.');
    },
    runFal3d: async () => {
      throw new Error('Launch Pokopuff desktop app (Electron) to run fal.ai pipelines.');
    },
    cancelFalJob: async () => {},
    testFalKey: async () => ({
      ok: false,
      message: 'API verification runs inside the Pokopuff desktop app.',
    }),
    onStateUpdated: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    onPlatformInfoUpdated: () => () => {},
    onFalProgress: (_cb: (p: FalJobProgress) => void) => () => {},
    onSummon: (cb) => {
      summonListeners.add(cb);
      return () => summonListeners.delete(cb);
    },
    onCursorPoint: () => () => {},
    onNudgeFrame: () => () => {},
    setOverlayHitRects: () => {},
    setOverlayPaintRects: () => {},
    setOverlayAtlasLayout: () => {},
    onOverlayScreenSize: () => () => {},
    onAtlasPointer: () => () => {},
    setOverlayActive: () => {},
  };
}

export const pokopuffApi: PokopuffAPI = window.pokopuff ?? createBrowserFallbackApi();
export const isElectronRuntime = Boolean(window.pokopuff);
