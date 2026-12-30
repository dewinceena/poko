import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  CompanionAsset,
  Fal3dRequest,
  FalCutoutRequest,
  FalJobProgress,
  FalVideoRequest,
  OverlayAtlasLayout,
  PuffletAPI,
  PuffletState,
  ScreenCorner,
  StageInstance,
} from '../src/shared/types';

const api: PuffletAPI = {
  getState: () => ipcRenderer.invoke('pufflet:get-state'),
  saveState: (partial: Partial<PuffletState>) => ipcRenderer.invoke('pufflet:save-state', partial),
  updateSettings: (partial: Partial<AppSettings>) => ipcRenderer.invoke('pufflet:update-settings', partial),
  addCompanion: (companion: CompanionAsset, autoStage = true) =>
    ipcRenderer.invoke('pufflet:add-companion', companion, autoStage),
  updateCompanion: (companion: CompanionAsset) => ipcRenderer.invoke('pufflet:update-companion', companion),
  deleteCompanion: (companionId: string) => ipcRenderer.invoke('pufflet:delete-companion', companionId),
  upsertInstance: (instance: StageInstance) => ipcRenderer.invoke('pufflet:upsert-instance', instance),
  deleteInstance: (instanceId: string) => ipcRenderer.invoke('pufflet:delete-instance', instanceId),
  summonInstance: (instanceId: string, durationSeconds?: number) =>
    ipcRenderer.invoke('pufflet:summon-instance', instanceId, durationSeconds),
  setOverlayEnabled: (enabled: boolean) => ipcRenderer.invoke('pufflet:set-overlay-enabled', enabled),
  setOverlayInteractive: (interactive: boolean) =>
    ipcRenderer.invoke('pufflet:set-overlay-interactive', interactive),
  hopPetsOutOfWay: (instanceId?: string) => ipcRenderer.invoke('pufflet:hop-pets', instanceId),
  movePetsToCorner: (corner: ScreenCorner, instanceId?: string) =>
    ipcRenderer.invoke('pufflet:move-pets-to-corner', corner, instanceId),
  hideToBackground: () => ipcRenderer.invoke('pufflet:hide-to-background'),
  openStudio: () => ipcRenderer.invoke('pufflet:open-studio'),
  quitApp: () => ipcRenderer.invoke('pufflet:quit-app'),
  getPlatformInfo: () => ipcRenderer.invoke('pufflet:get-platform-info'),
  saveDataUrl: (dataUrl: string, baseName: string, ext: string) =>
    ipcRenderer.invoke('pufflet:save-data-url', dataUrl, baseName, ext),
  importFilesDialog: (kind: 'image' | 'asset') => ipcRenderer.invoke('pufflet:import-files-dialog', kind),
  importFileBuffers: (files) => ipcRenderer.invoke('pufflet:import-file-buffers', files),
  cleanupUnusedAssets: (assetUrls: string[]) =>
    ipcRenderer.invoke('pufflet:cleanup-unused-assets', assetUrls),
  runFalCutout: (req: FalCutoutRequest, jobId: string) => ipcRenderer.invoke('pufflet:run-fal-cutout', req, jobId),
  runFalVideo: (req: FalVideoRequest, jobId: string) => ipcRenderer.invoke('pufflet:run-fal-video', req, jobId),
  runFal3d: (req: Fal3dRequest, jobId: string) => ipcRenderer.invoke('pufflet:run-fal-3d', req, jobId),
  cancelFalJob: (jobId: string) => ipcRenderer.invoke('pufflet:cancel-fal-job', jobId),
  testFalKey: (apiKey?: string) => ipcRenderer.invoke('pufflet:test-fal-key', apiKey),
  onStateUpdated: (cb: (state: PuffletState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: PuffletState) => cb(state);
    ipcRenderer.on('pufflet:state-updated', listener);
    return () => ipcRenderer.removeListener('pufflet:state-updated', listener);
  },
  onPlatformInfoUpdated: (cb: (info: import('../src/shared/types').PlatformInfo) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, info: import('../src/shared/types').PlatformInfo) =>
      cb(info);
    ipcRenderer.on('pufflet:platform-info-updated', listener);
    return () => ipcRenderer.removeListener('pufflet:platform-info-updated', listener);
  },
  onFalProgress: (cb: (progress: FalJobProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: FalJobProgress) => cb(progress);
    ipcRenderer.on('pufflet:fal-progress', listener);
    return () => ipcRenderer.removeListener('pufflet:fal-progress', listener);
  },
  onSummon: (cb: (payload: { instanceId: string; untilMs: number }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { instanceId: string; untilMs: number }) =>
      cb(payload);
    ipcRenderer.on('pufflet:summon', listener);
    return () => ipcRenderer.removeListener('pufflet:summon', listener);
  },
  onCursorPoint: (cb: (pt: { x: number; y: number; inside?: boolean }) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      pt: { x: number; y: number; inside?: boolean }
    ) => cb(pt);
    ipcRenderer.on('pufflet:cursor-point', listener);
    return () => ipcRenderer.removeListener('pufflet:cursor-point', listener);
  },
  onNudgeFrame: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('pufflet:nudge-frame', listener);
    return () => ipcRenderer.removeListener('pufflet:nudge-frame', listener);
  },
  setOverlayHitRects: (rects: string) => ipcRenderer.send('pufflet:overlay-hit-rects', rects),
  setOverlayPaintRects: (rects: string) => ipcRenderer.send('pufflet:overlay-paint-rects', rects),
  setOverlayAtlasLayout: (layout: OverlayAtlasLayout) => ipcRenderer.send('pufflet:overlay-atlas-layout', layout),
  onOverlayScreenSize: (cb: (size: { width: number; height: number }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, size: { width: number; height: number }) =>
      cb(size);
    ipcRenderer.on('pufflet:overlay-screen-size', listener);
    return () => ipcRenderer.removeListener('pufflet:overlay-screen-size', listener);
  },
  onAtlasPointer: (cb: (msg: { ev: string; x: number; y: number; button?: string }) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      msg: { ev: string; x: number; y: number; button?: string }
    ) => cb(msg);
    ipcRenderer.on('pufflet:atlas-pointer', listener);
    return () => ipcRenderer.removeListener('pufflet:atlas-pointer', listener);
  },
  setOverlayActive: (active: boolean) => ipcRenderer.send('pufflet:overlay-active', active),
};

contextBridge.exposeInMainWorld('pufflet', api);
