import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  CompanionAsset,
  Fal3dRequest,
  FalCutoutRequest,
  FalJobProgress,
  FalVideoRequest,
  OverlayAtlasLayout,
  PokopuffAPI,
  PokopuffState,
  ScreenCorner,
  StageInstance,
} from '../src/shared/types';

const api: PokopuffAPI = {
  getState: () => ipcRenderer.invoke('pokopuff:get-state'),
  saveState: (partial: Partial<PokopuffState>) => ipcRenderer.invoke('pokopuff:save-state', partial),
  updateSettings: (partial: Partial<AppSettings>) => ipcRenderer.invoke('pokopuff:update-settings', partial),
  addCompanion: (companion: CompanionAsset, autoStage = true) =>
    ipcRenderer.invoke('pokopuff:add-companion', companion, autoStage),
  updateCompanion: (companion: CompanionAsset) => ipcRenderer.invoke('pokopuff:update-companion', companion),
  deleteCompanion: (companionId: string) => ipcRenderer.invoke('pokopuff:delete-companion', companionId),
  upsertInstance: (instance: StageInstance) => ipcRenderer.invoke('pokopuff:upsert-instance', instance),
  deleteInstance: (instanceId: string) => ipcRenderer.invoke('pokopuff:delete-instance', instanceId),
  summonInstance: (instanceId: string, durationSeconds?: number) =>
    ipcRenderer.invoke('pokopuff:summon-instance', instanceId, durationSeconds),
  setOverlayEnabled: (enabled: boolean) => ipcRenderer.invoke('pokopuff:set-overlay-enabled', enabled),
  setOverlayInteractive: (interactive: boolean) =>
    ipcRenderer.invoke('pokopuff:set-overlay-interactive', interactive),
  hopPetsOutOfWay: (instanceId?: string) => ipcRenderer.invoke('pokopuff:hop-pets', instanceId),
  movePetsToCorner: (corner: ScreenCorner, instanceId?: string) =>
    ipcRenderer.invoke('pokopuff:move-pets-to-corner', corner, instanceId),
  hideToBackground: () => ipcRenderer.invoke('pokopuff:hide-to-background'),
  openStudio: () => ipcRenderer.invoke('pokopuff:open-studio'),
  quitApp: () => ipcRenderer.invoke('pokopuff:quit-app'),
  getPlatformInfo: () => ipcRenderer.invoke('pokopuff:get-platform-info'),
  saveDataUrl: (dataUrl: string, baseName: string, ext: string) =>
    ipcRenderer.invoke('pokopuff:save-data-url', dataUrl, baseName, ext),
  importFilesDialog: (kind: 'image' | 'asset') => ipcRenderer.invoke('pokopuff:import-files-dialog', kind),
  importFileBuffers: (files) => ipcRenderer.invoke('pokopuff:import-file-buffers', files),
  cleanupUnusedAssets: (assetUrls: string[]) =>
    ipcRenderer.invoke('pokopuff:cleanup-unused-assets', assetUrls),
  runFalCutout: (req: FalCutoutRequest, jobId: string) => ipcRenderer.invoke('pokopuff:run-fal-cutout', req, jobId),
  runFalVideo: (req: FalVideoRequest, jobId: string) => ipcRenderer.invoke('pokopuff:run-fal-video', req, jobId),
  runFal3d: (req: Fal3dRequest, jobId: string) => ipcRenderer.invoke('pokopuff:run-fal-3d', req, jobId),
  cancelFalJob: (jobId: string) => ipcRenderer.invoke('pokopuff:cancel-fal-job', jobId),
  testFalKey: (apiKey?: string) => ipcRenderer.invoke('pokopuff:test-fal-key', apiKey),
  onStateUpdated: (cb: (state: PokopuffState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: PokopuffState) => cb(state);
    ipcRenderer.on('pokopuff:state-updated', listener);
    return () => ipcRenderer.removeListener('pokopuff:state-updated', listener);
  },
  onPlatformInfoUpdated: (cb: (info: import('../src/shared/types').PlatformInfo) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, info: import('../src/shared/types').PlatformInfo) =>
      cb(info);
    ipcRenderer.on('pokopuff:platform-info-updated', listener);
    return () => ipcRenderer.removeListener('pokopuff:platform-info-updated', listener);
  },
  onFalProgress: (cb: (progress: FalJobProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: FalJobProgress) => cb(progress);
    ipcRenderer.on('pokopuff:fal-progress', listener);
    return () => ipcRenderer.removeListener('pokopuff:fal-progress', listener);
  },
  onSummon: (cb: (payload: { instanceId: string; untilMs: number }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { instanceId: string; untilMs: number }) =>
      cb(payload);
    ipcRenderer.on('pokopuff:summon', listener);
    return () => ipcRenderer.removeListener('pokopuff:summon', listener);
  },
  onCursorPoint: (cb: (pt: { x: number; y: number; inside?: boolean }) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      pt: { x: number; y: number; inside?: boolean }
    ) => cb(pt);
    ipcRenderer.on('pokopuff:cursor-point', listener);
    return () => ipcRenderer.removeListener('pokopuff:cursor-point', listener);
  },
  onNudgeFrame: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('pokopuff:nudge-frame', listener);
    return () => ipcRenderer.removeListener('pokopuff:nudge-frame', listener);
  },
  setOverlayHitRects: (rects: string) => ipcRenderer.send('pokopuff:overlay-hit-rects', rects),
  setOverlayPaintRects: (rects: string) => ipcRenderer.send('pokopuff:overlay-paint-rects', rects),
  setOverlayAtlasLayout: (layout: OverlayAtlasLayout) => ipcRenderer.send('pokopuff:overlay-atlas-layout', layout),
  onOverlayScreenSize: (cb: (size: { width: number; height: number }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, size: { width: number; height: number }) =>
      cb(size);
    ipcRenderer.on('pokopuff:overlay-screen-size', listener);
    return () => ipcRenderer.removeListener('pokopuff:overlay-screen-size', listener);
  },
  onAtlasPointer: (cb: (msg: { ev: string; x: number; y: number; button?: string }) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      msg: { ev: string; x: number; y: number; button?: string }
    ) => cb(msg);
    ipcRenderer.on('pokopuff:atlas-pointer', listener);
    return () => ipcRenderer.removeListener('pokopuff:atlas-pointer', listener);
  },
  setOverlayActive: (active: boolean) => ipcRenderer.send('pokopuff:overlay-active', active),
};

contextBridge.exposeInMainWorld('pokopuff', api);
