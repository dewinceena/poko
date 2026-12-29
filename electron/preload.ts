import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  CompanionAsset,
  Fal3dRequest,
  FalCutoutRequest,
  FalJobProgress,
  FalVideoRequest,
  OverlayAtlasLayout,
  PokoAPI,
  PokoState,
  ScreenCorner,
  StageInstance,
} from '../src/shared/types';

const api: PokoAPI = {
  getState: () => ipcRenderer.invoke('poko:get-state'),
  saveState: (partial: Partial<PokoState>) => ipcRenderer.invoke('poko:save-state', partial),
  updateSettings: (partial: Partial<AppSettings>) => ipcRenderer.invoke('poko:update-settings', partial),
  addCompanion: (companion: CompanionAsset, autoStage = true) =>
    ipcRenderer.invoke('poko:add-companion', companion, autoStage),
  updateCompanion: (companion: CompanionAsset) => ipcRenderer.invoke('poko:update-companion', companion),
  deleteCompanion: (companionId: string) => ipcRenderer.invoke('poko:delete-companion', companionId),
  upsertInstance: (instance: StageInstance) => ipcRenderer.invoke('poko:upsert-instance', instance),
  deleteInstance: (instanceId: string) => ipcRenderer.invoke('poko:delete-instance', instanceId),
  summonInstance: (instanceId: string, durationSeconds?: number) =>
    ipcRenderer.invoke('poko:summon-instance', instanceId, durationSeconds),
  setOverlayEnabled: (enabled: boolean) => ipcRenderer.invoke('poko:set-overlay-enabled', enabled),
  setOverlayInteractive: (interactive: boolean) =>
    ipcRenderer.invoke('poko:set-overlay-interactive', interactive),
  hopPetsOutOfWay: (instanceId?: string) => ipcRenderer.invoke('poko:hop-pets', instanceId),
  movePetsToCorner: (corner: ScreenCorner, instanceId?: string) =>
    ipcRenderer.invoke('poko:move-pets-to-corner', corner, instanceId),
  hideToBackground: () => ipcRenderer.invoke('poko:hide-to-background'),
  openStudio: () => ipcRenderer.invoke('poko:open-studio'),
  quitApp: () => ipcRenderer.invoke('poko:quit-app'),
  getPlatformInfo: () => ipcRenderer.invoke('poko:get-platform-info'),
  saveDataUrl: (dataUrl: string, baseName: string, ext: string) =>
    ipcRenderer.invoke('poko:save-data-url', dataUrl, baseName, ext),
  importFilesDialog: (kind: 'image' | 'asset') => ipcRenderer.invoke('poko:import-files-dialog', kind),
  importFileBuffers: (files) => ipcRenderer.invoke('poko:import-file-buffers', files),
  cleanupUnusedAssets: (assetUrls: string[]) =>
    ipcRenderer.invoke('poko:cleanup-unused-assets', assetUrls),
  runFalCutout: (req: FalCutoutRequest, jobId: string) => ipcRenderer.invoke('poko:run-fal-cutout', req, jobId),
  runFalVideo: (req: FalVideoRequest, jobId: string) => ipcRenderer.invoke('poko:run-fal-video', req, jobId),
  runFal3d: (req: Fal3dRequest, jobId: string) => ipcRenderer.invoke('poko:run-fal-3d', req, jobId),
  cancelFalJob: (jobId: string) => ipcRenderer.invoke('poko:cancel-fal-job', jobId),
  testFalKey: (apiKey?: string) => ipcRenderer.invoke('poko:test-fal-key', apiKey),
  onStateUpdated: (cb: (state: PokoState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: PokoState) => cb(state);
    ipcRenderer.on('poko:state-updated', listener);
    return () => ipcRenderer.removeListener('poko:state-updated', listener);
  },
  onPlatformInfoUpdated: (cb: (info: import('../src/shared/types').PlatformInfo) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, info: import('../src/shared/types').PlatformInfo) =>
      cb(info);
    ipcRenderer.on('poko:platform-info-updated', listener);
    return () => ipcRenderer.removeListener('poko:platform-info-updated', listener);
  },
  onFalProgress: (cb: (progress: FalJobProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: FalJobProgress) => cb(progress);
    ipcRenderer.on('poko:fal-progress', listener);
    return () => ipcRenderer.removeListener('poko:fal-progress', listener);
  },
  onSummon: (cb: (payload: { instanceId: string; untilMs: number }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { instanceId: string; untilMs: number }) =>
      cb(payload);
    ipcRenderer.on('poko:summon', listener);
    return () => ipcRenderer.removeListener('poko:summon', listener);
  },
  onCursorPoint: (cb: (pt: { x: number; y: number; inside?: boolean }) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      pt: { x: number; y: number; inside?: boolean }
    ) => cb(pt);
    ipcRenderer.on('poko:cursor-point', listener);
    return () => ipcRenderer.removeListener('poko:cursor-point', listener);
  },
  onNudgeFrame: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('poko:nudge-frame', listener);
    return () => ipcRenderer.removeListener('poko:nudge-frame', listener);
  },
  setOverlayHitRects: (rects: string) => ipcRenderer.send('poko:overlay-hit-rects', rects),
  setOverlayPaintRects: (rects: string) => ipcRenderer.send('poko:overlay-paint-rects', rects),
  setOverlayAtlasLayout: (layout: OverlayAtlasLayout) => ipcRenderer.send('poko:overlay-atlas-layout', layout),
  onOverlayScreenSize: (cb: (size: { width: number; height: number }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, size: { width: number; height: number }) =>
      cb(size);
    ipcRenderer.on('poko:overlay-screen-size', listener);
    return () => ipcRenderer.removeListener('poko:overlay-screen-size', listener);
  },
  onAtlasPointer: (cb: (msg: { ev: string; x: number; y: number; button?: string }) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      msg: { ev: string; x: number; y: number; button?: string }
    ) => cb(msg);
    ipcRenderer.on('poko:atlas-pointer', listener);
    return () => ipcRenderer.removeListener('poko:atlas-pointer', listener);
  },
  setOverlayActive: (active: boolean) => ipcRenderer.send('poko:overlay-active', active),
};

contextBridge.exposeInMainWorld('poko', api);
