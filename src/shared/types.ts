export type CompanionKind = 'puppet' | 'video' | 'model3d' | 'procedural3d';

export type VideoMatteMode = 'alpha' | 'chroma' | 'sticker';

export interface VideoMatteConfig {
  mode: VideoMatteMode;
  keyColor?: string;
  similarity?: number; // 0.05..0.6
  smoothness?: number; // 0.01..0.35
}

export type ProceduralPetId =
  | 'mochi-shiba'
  | 'pipo-frog'
  | 'yuzu-capy'
  | 'kumo-cloud'
  | 'boba-axolotl'
  | 'pixel-bot'
  | 'matcha-slime'
  | 'nyx-owl'
  | 'ember-dragon'
  | 'tako-octo'
  | 'pebble-penguin'
  | 'sprout-ghost';

export type ModelQualityPreset = 'auto' | 'eco' | 'balanced' | 'original';

export interface Model3dOrientation {
  yawDeg?: number;
  pitchDeg?: number;
  rollDeg?: number;
  zoom?: number;
  offsetY?: number;
}

export interface Model3dStats {
  originalTriangles: number;
  activeTriangles: number;
  meshCount: number;
  maxTexturePx: number;
  optimizedTexturePx: number;
  wasOptimized: boolean;
  skinned: boolean;
  avgRenderMs?: number;
  effectiveFps?: number;
}

export interface Model3dMeta {
  clipNames?: string[];
  defaultClip?: string;
  rigStatus?: 'none' | 'rigged';
  sourceModel?: string;
  proceduralId?: ProceduralPetId;
  defaultOrientation?: Model3dOrientation;
  defaultQuality?: ModelQualityPreset;
}

export interface CompanionAsset {
  id: string;
  name: string;
  kind: CompanionKind;
  createdAt: number;
  sourceImageUrl?: string;
  assetUrl: string;
  thumbnailUrl?: string;
  videoMatte: VideoMatteConfig;
  model3dMeta?: Model3dMeta;
  tags?: string[];
  builtIn?: boolean;
}

export type BehaviorMode = 'perch' | 'patrol' | 'peeker' | 'roam' | 'cursor_buddy';

export type TransitionStyle = 'pop' | 'slide_edge' | 'peek_corner' | 'drop_bounce' | 'fade';

export type PresenceMode = 'always' | 'peekaboo' | 'schedule' | 'break_reminder';

export type ProceduralMood =
  | 'idle'
  | 'happy'
  | 'curious'
  | 'sleepy'
  | 'spin'
  | 'excited'
  | 'dance'
  | 'float'
  | 'shy'
  | 'vibing';

export type LightingPreset = 'warm' | 'studio' | 'sunset' | 'neon' | 'soft';

export type DodgeCursorMode = 'dodge' | 'ghost' | 'off';

export type ScreenCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface StageInstance {
  id: string;
  companionId: string;
  enabled: boolean;
  monitorId: string;
  x: number; // 0..100 (% of monitor width)
  y: number; // 0..100 (% of monitor height)
  scale: number; // 0.4..2.5
  flipX: boolean;
  opacity: number; // 0.2..1
  zIndex: number;
  behavior: BehaviorMode;
  energy: number; // 0.2..1.8
  transition: TransitionStyle;
  presence: PresenceMode;
  peekEveryMinutes: number; // supports float like 0.25 (15s) for quick testing
  peekDurationSeconds: number;
  scheduleStart: string; // "HH:MM"
  scheduleEnd: string; // "HH:MM"
  breakEveryMinutes: number;
  bubbleText?: string;
  selectedClip?: string;
  proceduralMood: ProceduralMood;
  bounceAmplitude?: number;
  swayAmplitude?: number;
  breathAmplitude?: number;
  rotationYDeg?: number;
  rotationXDeg?: number;
  rotationZDeg?: number;
  modelZoom?: number;
  modelOffsetY?: number;
  modelQuality?: ModelQualityPreset;
  targetFps?: number;
  autoSpinSpeed?: number;
  clipSpeed?: number;
  idleMotionOn3d?: boolean;
  lightingPreset?: LightingPreset;
  showShadow?: boolean;
  motionRangePx?: number;
  playbackRate?: number;
}

export interface AppSettings {
  falApiKey: string;
  theme: 'light' | 'dark';
  overlayEnabled: boolean;
  overlayInteractive: boolean;
  defaultVideoModel: string;
  default3dModel: string;
  autoRemoveVideoBg: boolean;
  autoRig3d: boolean;
  autoIsolate3dBg: boolean;
  defaultIsolationModel: string;
  launchOnLogin: boolean;
  lowPowerMode: boolean;
  startInBackground: boolean;
  dodgeCursorMode: DodgeCursorMode;
  globalShortcuts: boolean;
  settingsVersion?: number;
}

export interface MonitorInfo {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scaleFactor: number;
  isPrimary: boolean;
}

export interface PlatformInfo {
  platform: string;
  sessionType: string;
  desktop: string;
  isHyprland: boolean;
  isWayland: boolean;
  isWindows: boolean;
  monitors: MonitorInfo[];
  hyprlandRulesSnippet: string;
  hyprlandKeybindsSnippet?: string;
  hyprlandVersion?: string;
  hyprlandRulesApplied?: boolean;
  hasEnvFalKey: boolean;
  shortcutsRegistered?: { toggleMove: boolean; hopPets: boolean };
  layerShellActive?: boolean;
}

export interface PokopuffState {
  companions: CompanionAsset[];
  instances: StageInstance[];
  settings: AppSettings;
}

export interface FalJobProgress {
  jobId: string;
  stage: 'uploading' | 'generating' | 'matting' | 'rigging' | 'downloading' | 'done' | 'error';
  status: string;
  percent: number;
  logs: string[];
  error?: string;
}

export interface UploadedLocalFile {
  name: string;
  filePath: string;
  assetUrl: string;
  mimeType: string;
  size: number;
}

export interface FalCutoutRequest {
  imageAssetUrl: string;
  name: string;
  modelId?: string;
}

export interface FalVideoRequest {
  imageAssetUrl: string;
  name: string;
  prompt: string;
  modelId: string;
  duration: number;
  removeBg: boolean;
}

export interface Fal3dRequest {
  imageAssetUrls: string[];
  name: string;
  modelId: string;
  autoRig: boolean;
  isolateSubject?: boolean;
  isolationModel?: string;
  resolution?: number;
  textureSize?: number;
}

export interface FalJobResult {
  companion: CompanionAsset;
  notes: string[];
}

export interface FalJobState {
  jobId: string;
  mode: 'puppet' | 'video' | '3d';
  name: string;
  running: boolean;
  progress: FalJobProgress | null;
  previewAsset: CompanionAsset | null;
  notes: string[];
  errorMsg: string | null;
}

export interface OverlayAtlasTile {
  id: string;
  ax: number;
  ay: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
}

export interface OverlayAtlasLayout {
  atlasW: number;
  atlasH: number;
  tiles: OverlayAtlasTile[];
}

export interface PokopuffAPI {
  getState: () => Promise<PokopuffState>;
  saveState: (partial: Partial<PokopuffState>) => Promise<PokopuffState>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<PokopuffState>;
  addCompanion: (companion: CompanionAsset, autoStage?: boolean) => Promise<PokopuffState>;
  updateCompanion: (companion: CompanionAsset) => Promise<PokopuffState>;
  deleteCompanion: (companionId: string) => Promise<PokopuffState>;
  upsertInstance: (instance: StageInstance) => Promise<PokopuffState>;
  deleteInstance: (instanceId: string) => Promise<PokopuffState>;
  summonInstance: (instanceId: string, durationSeconds?: number) => Promise<void>;
  setOverlayEnabled: (enabled: boolean) => Promise<PokopuffState>;
  setOverlayInteractive: (interactive: boolean) => Promise<PokopuffState>;
  hopPetsOutOfWay: (instanceId?: string) => Promise<PokopuffState>;
  movePetsToCorner: (corner: ScreenCorner, instanceId?: string) => Promise<PokopuffState>;
  hideToBackground: () => Promise<void>;
  openStudio: () => Promise<void>;
  quitApp: () => Promise<void>;
  getPlatformInfo: () => Promise<PlatformInfo>;
  saveDataUrl: (dataUrl: string, baseName: string, ext: string) => Promise<UploadedLocalFile>;
  importFilesDialog: (kind: 'image' | 'asset') => Promise<UploadedLocalFile[]>;
  importFileBuffers: (files: Array<{ name: string; bytes: Uint8Array; mimeType: string }>) => Promise<UploadedLocalFile[]>;
  cleanupUnusedAssets: (assetUrls: string[]) => Promise<void>;
  runFalCutout: (req: FalCutoutRequest, jobId: string) => Promise<FalJobResult>;
  runFalVideo: (req: FalVideoRequest, jobId: string) => Promise<FalJobResult>;
  runFal3d: (req: Fal3dRequest, jobId: string) => Promise<FalJobResult>;
  cancelFalJob: (jobId: string) => Promise<void>;
  testFalKey: (apiKey?: string) => Promise<{ ok: boolean; message: string }>;
  onStateUpdated: (cb: (state: PokopuffState) => void) => () => void;
  onPlatformInfoUpdated: (cb: (info: PlatformInfo) => void) => () => void;
  onFalProgress: (cb: (progress: FalJobProgress) => void) => () => void;
  onSummon: (cb: (payload: { instanceId: string; untilMs: number }) => void) => () => void;
  onCursorPoint: (cb: (pt: { x: number; y: number; inside?: boolean }) => void) => () => void;
  onNudgeFrame: (cb: () => void) => () => void;
  /** Overlay only: pet hit boxes ("x,y,w,h;...") that should catch the mouse. */
  setOverlayHitRects: (rects: string) => void;
  /** Overlay only: visible pet regions ("x,y,w,h;..." or "*") for tight multi-rect SHM uploads. */
  setOverlayPaintRects: (rects: string) => void;
  /** Overlay only (Wayland atlas mode): packed tile coordinates in the compact offscreen window and target screen coords. */
  setOverlayAtlasLayout: (layout: OverlayAtlasLayout) => void;
  /** Overlay only (Wayland atlas mode): notified when the target display logical size changes. */
  onOverlayScreenSize: (cb: (size: { width: number; height: number }) => void) => () => void;
  /** Overlay only (Wayland atlas mode): forwarded layer-surface pointer events in screen coordinates. */
  onAtlasPointer: (cb: (msg: { ev: string; x: number; y: number; button?: string }) => void) => () => void;
  /** Overlay only: tells main process whether any pet is currently visible on this display. */
  setOverlayActive: (active: boolean) => void;
}
