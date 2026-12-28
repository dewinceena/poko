import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { BrowserWindow, screen } from 'electron';
import type { MonitorInfo, PlatformInfo } from '../../src/shared/types';

export interface ParsedHyprlandVersion {
  major: number;
  minor: number;
  patch: number;
}

const OVERLAY_TITLE = 'Poko Overlay';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clampRect(r: Rect, w: number, h: number): Rect | null {
  const x0 = Math.max(0, Math.floor(r.x));
  const y0 = Math.max(0, Math.floor(r.y));
  const x1 = Math.min(w, Math.ceil(r.x + r.width));
  const y1 = Math.min(h, Math.ceil(r.y + r.height));
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

function unionRect(a: Rect, b: Rect): Rect {
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.width, b.x + b.width);
  const y1 = Math.max(a.y + a.height, b.y + b.height);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
const OVERLAY_DRAG_TITLE = 'Poko Overlay (Drag)';

let cachedHyprlandVersion: { checked: boolean; raw?: string; parsed: ParsedHyprlandVersion | null } = {
  checked: false,
  parsed: null,
};
let hyprlandRulesApplied = false;

export function parseHyprlandVersion(raw: string): ParsedHyprlandVersion | null {
  if (!raw || typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  // Try JSON output from `hyprctl version -j`
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as { tag?: string; branch?: string; version?: string };
      const candidate = obj.tag || obj.version || obj.branch || '';
      const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(candidate);
      if (m) {
        return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3] || 0) };
      }
    } catch {
      // fall through to text regex
    }
  }

  // Plain text output from `hyprctl version` (e.g. "Hyprland 0.57.2 built from...")
  const m = /Hyprland\s+v?(\d+)\.(\d+)(?:\.(\d+))?/i.exec(trimmed) || /(\d+)\.(\d+)\.(\d+)/.exec(trimmed);
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3] || 0) };
}

export function usesModernHyprlandRules(version: ParsedHyprlandVersion | null): boolean {
  if (!version) return true;
  return version.major > 0 || version.minor >= 53;
}

export function buildHyprlandRulesSnippet(modern = true): string {
  if (modern) {
    return [
      '# ~/.config/hypr/hyprland.conf (Hyprland 0.53+, applied automatically at runtime)',
      'windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, no_focus true, no_initial_focus true, no_follow_mouse true, move 0 0, size 100% 100%, match:title ^(Poko Overlay)$',
      'windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, move 0 0, size 100% 100%, match:title ^(Poko Overlay \\(Drag\\))$',
    ].join('\n');
  }

  return [
    '# ~/.config/hypr/hyprland.conf (Hyprland < 0.53)',
    'windowrulev2 = float, title:^(Poko Overlay)$',
    'windowrulev2 = pin, title:^(Poko Overlay)$',
    'windowrulev2 = noborder, title:^(Poko Overlay)$',
    'windowrulev2 = noshadow, title:^(Poko Overlay)$',
    'windowrulev2 = noblur, title:^(Poko Overlay)$',
    'windowrulev2 = noanim, title:^(Poko Overlay)$',
    'windowrulev2 = nodim, title:^(Poko Overlay)$',
    'windowrulev2 = nofocus, title:^(Poko Overlay)$',
    'windowrulev2 = noinitialfocus, title:^(Poko Overlay)$',
    'windowrulev2 = nofollowmouse, title:^(Poko Overlay)$',
    'windowrulev2 = move 0 0, title:^(Poko Overlay)$',
    'windowrulev2 = size 100% 100%, title:^(Poko Overlay)$',
    'windowrulev2 = float, title:^(Poko Overlay \\(Drag\\))$',
    'windowrulev2 = pin, title:^(Poko Overlay \\(Drag\\))$',
    'windowrulev2 = noborder, title:^(Poko Overlay \\(Drag\\))$',
    'windowrulev2 = noshadow, title:^(Poko Overlay \\(Drag\\))$',
    'windowrulev2 = noblur, title:^(Poko Overlay \\(Drag\\))$',
    'windowrulev2 = noanim, title:^(Poko Overlay \\(Drag\\))$',
    'windowrulev2 = nodim, title:^(Poko Overlay \\(Drag\\))$',
    'windowrulev2 = move 0 0, title:^(Poko Overlay \\(Drag\\))$',
    'windowrulev2 = size 100% 100%, title:^(Poko Overlay \\(Drag\\))$',
  ].join('\n');
}

export function buildHyprlandKeybindsSnippet(): string {
  return [
    '# Optional quick-move shortcuts for Hyprland (~/.config/hypr/hyprland.conf)',
    'bind = SUPER SHIFT, M, exec, poko --move',
    'bind = SUPER SHIFT, H, exec, poko --hop',
  ].join('\n');
}

export function buildHyprlandBatchCommands(modern = true): string {
  if (modern) {
    const lockedRule =
      'keyword windowrule float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, no_focus true, no_initial_focus true, no_follow_mouse true, move 0 0, size 100% 100%, match:title ^(Poko Overlay)$';
    const dragRule =
      'keyword windowrule float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, move 0 0, size 100% 100%, match:title ^(Poko Overlay \\(Drag\\))$';
    return `${lockedRule}; ${dragRule}`;
  }

  return [
    'keyword windowrulev2 float, title:^(Poko Overlay)$',
    'keyword windowrulev2 pin, title:^(Poko Overlay)$',
    'keyword windowrulev2 noborder, title:^(Poko Overlay)$',
    'keyword windowrulev2 noshadow, title:^(Poko Overlay)$',
    'keyword windowrulev2 noblur, title:^(Poko Overlay)$',
    'keyword windowrulev2 noanim, title:^(Poko Overlay)$',
    'keyword windowrulev2 nodim, title:^(Poko Overlay)$',
    'keyword windowrulev2 nofocus, title:^(Poko Overlay)$',
    'keyword windowrulev2 noinitialfocus, title:^(Poko Overlay)$',
    'keyword windowrulev2 nofollowmouse, title:^(Poko Overlay)$',
    'keyword windowrulev2 move 0 0, title:^(Poko Overlay)$',
    'keyword windowrulev2 size 100% 100%, title:^(Poko Overlay)$',
    'keyword windowrulev2 float, title:^(Poko Overlay \\(Drag\\))$',
    'keyword windowrulev2 pin, title:^(Poko Overlay \\(Drag\\))$',
    'keyword windowrulev2 noborder, title:^(Poko Overlay \\(Drag\\))$',
    'keyword windowrulev2 noshadow, title:^(Poko Overlay \\(Drag\\))$',
    'keyword windowrulev2 noblur, title:^(Poko Overlay \\(Drag\\))$',
    'keyword windowrulev2 noanim, title:^(Poko Overlay \\(Drag\\))$',
    'keyword windowrulev2 nodim, title:^(Poko Overlay \\(Drag\\))$',
    'keyword windowrulev2 move 0 0, title:^(Poko Overlay \\(Drag\\))$',
    'keyword windowrulev2 size 100% 100%, title:^(Poko Overlay \\(Drag\\))$',
  ].join('; ');
}

export function parseHyprlandCursorPos(raw: string): { x: number; y: number } | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as { x?: unknown; y?: unknown };
      const x = Number(obj.x);
      const y = Number(obj.y);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        return { x, y };
      }
    } catch {
      return null;
    }
  }

  const m = /(?:at:\s*)?(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i.exec(trimmed);
  if (!m) return null;
  const x = Number(m[1]);
  const y = Number(m[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

export function queryHyprlandCursorPos(timeoutMs = 150): Promise<{ x: number; y: number } | null> {
  const sig = process.env.HYPRLAND_INSTANCE_SIGNATURE;
  if (!sig) return Promise.resolve(null);

  const runtimeDir = process.env.XDG_RUNTIME_DIR;
  const socketPath = runtimeDir
    ? path.join(runtimeDir, 'hypr', sig, '.socket.sock')
    : path.join('/tmp', 'hypr', sig, '.socket.sock');

  return new Promise((resolve) => {
    let settled = false;
    let buffer = '';
    const socket = net.createConnection(socketPath);

    const finish = (value: { x: number; y: number } | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(value);
    };

    const timer = setTimeout(() => finish(null), timeoutMs);
    timer.unref?.();

    socket.on('connect', () => {
      socket.write('j/cursorpos');
    });
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
    });
    socket.on('end', () => {
      finish(parseHyprlandCursorPos(buffer));
    });
    socket.on('error', () => {
      finish(null);
    });
  });
}

export async function getGlobalCursorPoint(): Promise<{ x: number; y: number } | null> {
  if (process.platform === 'linux' && process.env.HYPRLAND_INSTANCE_SIGNATURE) {
    return queryHyprlandCursorPos();
  }
  if (process.platform === 'linux' && Boolean(process.env.WAYLAND_DISPLAY)) {
    // Non-Hyprland Wayland compositors don't expose global cursor coords to clients;
    // Electron's getCursorScreenPoint() returns {0,0} there, which would falsely dodge top-left pets.
    return null;
  }
  try {
    return screen.getCursorScreenPoint();
  } catch {
    return null;
  }
}

function detectHyprlandSession(): boolean {
  const desktop = (process.env.XDG_CURRENT_DESKTOP || process.env.DESKTOP_SESSION || '').toLowerCase();
  return Boolean(process.env.HYPRLAND_INSTANCE_SIGNATURE || desktop.includes('hyprland'));
}

function detectWaylandSession(): boolean {
  const sessionType = (process.env.XDG_SESSION_TYPE || '').toLowerCase();
  return sessionType === 'wayland' || Boolean(process.env.WAYLAND_DISPLAY);
}

function getHyprlandVersionInfo(): { raw?: string; parsed: ParsedHyprlandVersion | null } {
  if (cachedHyprlandVersion.checked) {
    return { raw: cachedHyprlandVersion.raw, parsed: cachedHyprlandVersion.parsed };
  }
  if (!detectHyprlandSession()) {
    cachedHyprlandVersion = { checked: true, parsed: null };
    return { parsed: null };
  }

  try {
    const out = execFileSync('hyprctl', ['version', '-j'], {
      encoding: 'utf8',
      timeout: 1000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const parsed = parseHyprlandVersion(out);
    const raw = parsed ? `${parsed.major}.${parsed.minor}.${parsed.patch}` : undefined;
    cachedHyprlandVersion = { checked: true, raw, parsed };
    return { raw, parsed };
  } catch {
    try {
      const out = execFileSync('hyprctl', ['version'], {
        encoding: 'utf8',
        timeout: 1000,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const parsed = parseHyprlandVersion(out);
      const raw = parsed ? `${parsed.major}.${parsed.minor}.${parsed.patch}` : undefined;
      cachedHyprlandVersion = { checked: true, raw, parsed };
      return { raw, parsed };
    } catch {
      cachedHyprlandVersion = { checked: true, parsed: null };
      return { parsed: null };
    }
  }
}

export function applyHyprlandRuntimeRules(): boolean {
  if (hyprlandRulesApplied) return true;
  if (!process.env.HYPRLAND_INSTANCE_SIGNATURE) return false;

  const { parsed } = getHyprlandVersionInfo();
  const modern = usesModernHyprlandRules(parsed);
  const batch = buildHyprlandBatchCommands(modern);

  try {
    execFileSync('hyprctl', ['--batch', batch], {
      timeout: 1500,
      stdio: 'ignore',
    });
    hyprlandRulesApplied = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds the Linux XDG autostart Exec= line.
 * Prefers $APPIMAGE when running from an AppImage so autostart persists across reboots
 * instead of pointing at a temporary /tmp/.mount_* directory.
 */
export function resolveLinuxAutostartExec(
  execPath: string,
  appPath: string,
  isPackaged: boolean,
  appImagePath?: string
): string {
  if (appImagePath && appImagePath.trim().length > 0) {
    return `"${appImagePath.trim()}" --background --ozone-platform-hint=auto`;
  }
  const extraAppPath = isPackaged ? '' : ` "${appPath}"`;
  return `"${execPath}"${extraAppPath} --background --ozone-platform-hint=auto`;
}

export function getMonitors(): MonitorInfo[] {
  const displays = screen.getAllDisplays();
  const primaryId = screen.getPrimaryDisplay().id;
  return displays.map((d, idx) => ({
    id: d.id === primaryId ? 'primary' : String(d.id),
    label: d.label || `Display ${idx + 1}${d.id === primaryId ? ' (Primary)' : ''}`,
    x: d.bounds.x,
    y: d.bounds.y,
    width: d.bounds.width,
    height: d.bounds.height,
    scaleFactor: d.scaleFactor || 1,
    isPrimary: d.id === primaryId,
  }));
}

export function resolveLayerOverlayBinaryPath(): string | null {
  if (process.platform !== 'linux') return null;
  // Compiled file lives at dist-electron/electron/platform/overlay.js while the helper is
  // built into dist-electron/native/, i.e. two levels up from this directory.
  const unpackedDir = __dirname.replace('app.asar', 'app.asar.unpacked');
  const candidates = [
    path.join(unpackedDir, '../../native/poko-layer-overlay'),
    path.join(__dirname, '../../native/poko-layer-overlay'),
    path.join(unpackedDir, '../native/poko-layer-overlay'),
    path.join(__dirname, '../native/poko-layer-overlay'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      }
    } catch {
      // try next
    }
  }
  return null;
}

export function getPlatformInfo(opts?: {
  shortcutsRegistered?: { toggleMove: boolean; hopPets: boolean };
  layerShellActive?: boolean;
}): PlatformInfo {
  const sessionType = (process.env.XDG_SESSION_TYPE || '').toLowerCase();
  const desktop = process.env.XDG_CURRENT_DESKTOP || process.env.DESKTOP_SESSION || '';
  const isHyprland = detectHyprlandSession();
  const isWayland = detectWaylandSession();
  const isWindows = process.platform === 'win32';
  const versionInfo = isHyprland ? getHyprlandVersionInfo() : { parsed: null };
  const modern = usesModernHyprlandRules(versionInfo.parsed);

  return {
    platform: process.platform,
    sessionType: sessionType || (isWindows ? 'windows' : isWayland ? 'wayland' : 'x11'),
    desktop: desktop || (isWindows ? 'Windows Desktop' : 'Linux Desktop'),
    isHyprland,
    isWayland,
    isWindows,
    monitors: getMonitors(),
    hyprlandRulesSnippet: buildHyprlandRulesSnippet(modern),
    hyprlandKeybindsSnippet: isHyprland ? buildHyprlandKeybindsSnippet() : undefined,
    hyprlandVersion: versionInfo.raw,
    hyprlandRulesApplied: isHyprland ? hyprlandRulesApplied : undefined,
    hasEnvFalKey: Boolean(process.env.FAL_KEY && process.env.FAL_KEY.trim().length > 0),
    shortcutsRegistered: opts?.shortcutsRegistered,
    layerShellActive: opts?.layerShellActive,
  };
}

export class OverlayController {
  private win: BrowserWindow | null = null;
  private offscreenWin: BrowserWindow | null = null;
  private dragWin: BrowserWindow | null = null;
  private interactive = false;
  private loaded = false;
  private pendingShow = false;
  private lowPowerMode = true;
  private enabled = false;
  private destroyingLayer = false;
  private layerShellUnsupported = false;
  private layerProc: ChildProcess | null = null;
  private layerStdoutBuf = '';
  private layerConfiguredSize: { width: number; height: number } | null = null;
  private shmFd: number | null = null;
  private shmPath: string | null = null;
  private shmSize = { w: 0, h: 0, frameBytes: 0 };
  private shmGen = 0;
  private nextSlot = 0;
  private reapplyTimers = new Set<NodeJS.Timeout>();
  // Frame pacing / partial uploads for the layer-shell path.
  private pendingImage: Electron.NativeImage | null = null;
  private pendingDirty: Rect | null = null;
  private lastSentDirty: Rect | null = null;
  private frameInFlight = false;
  private frameWatchdog: NodeJS.Timeout | null = null;
  private hitRects = '';
  private sentHitRects: string | null = null;
  private pointerButtonDown = false;
  private readonly isLinuxWayland =
    process.platform === 'linux' && Boolean(process.env.WAYLAND_DISPLAY);

  constructor(
    private preloadPath: string,
    private loadTarget: () => string,
    private isDev: boolean
  ) {}

  isLayerShellActive(): boolean {
    return Boolean(this.layerProc && !this.layerProc.killed && !this.layerShellUnsupported);
  }

  setLowPowerMode(lowPower: boolean): void {
    this.lowPowerMode = lowPower;
    if (this.offscreenWin && !this.offscreenWin.isDestroyed()) {
      try {
        this.offscreenWin.webContents.setFrameRate(lowPower ? 24 : 30);
      } catch {
        // ignore
      }
    }
  }

  getWindows(): BrowserWindow[] {
    const out: BrowserWindow[] = [];
    for (const candidate of [this.offscreenWin, this.dragWin, this.win]) {
      if (candidate && !candidate.isDestroyed() && !out.includes(candidate)) {
        out.push(candidate);
      }
    }
    return out;
  }

  getWindow(): BrowserWindow | null {
    if (this.dragWin && !this.dragWin.isDestroyed()) return this.dragWin;
    if (this.offscreenWin && !this.offscreenWin.isDestroyed()) return this.offscreenWin;
    if (this.win && !this.win.isDestroyed()) return this.win;
    return null;
  }

  private canUseLayerShell(): boolean {
    return (
      this.isLinuxWayland &&
      !this.layerShellUnsupported &&
      Boolean(resolveLayerOverlayBinaryPath())
    );
  }

  private sendLayerCmd(cmd: Record<string, unknown>): void {
    const proc = this.layerProc;
    if (!proc || proc.killed || !proc.stdin || proc.stdin.destroyed) return;
    try {
      proc.stdin.write(`${JSON.stringify(cmd)}\n`);
    } catch {
      // ignore EPIPE during teardown
    }
  }

  /**
   * Pet hit boxes reported by the offscreen overlay renderer ("x,y,w,h;...").
   * Only those regions of the layer surface receive pointer input; everything else
   * stays click-through to the desktop.
   */
  setHitRects(sender: Electron.WebContents, rects: string): void {
    if (!this.offscreenWin || this.offscreenWin.isDestroyed()) return;
    if (sender !== this.offscreenWin.webContents) return;
    this.hitRects = typeof rects === 'string' ? rects.slice(0, 6000) : '';
    this.pushHitRects();
  }

  private pushHitRects(): void {
    const desired = this.interactive || !this.layerConfiguredSize ? '' : this.hitRects;
    if (desired === this.sentHitRects) return;
    this.sentHitRects = desired;
    this.sendLayerCmd({ op: 'input', rects: desired });
  }

  /** Clear the layer surface by committing a fully transparent frame (keeps it mapped). */
  private clearLayerFrame(): void {
    const size = this.layerConfiguredSize;
    if (!size || !this.isLayerShellActive()) return;
    if (!this.ensureShm(size.width, size.height) || this.shmFd === null) return;
    const bytes = this.shmSize.frameBytes;
    const zero = Buffer.alloc(bytes);
    try {
      fs.writeSync(this.shmFd, zero, 0, bytes, 0);
      fs.writeSync(this.shmFd, zero, 0, bytes, bytes);
    } catch {
      return;
    }
    this.pendingImage = null;
    this.pendingDirty = null;
    // Both slots are blank now; next real frames must be uploaded in full.
    this.lastSentDirty = { x: 0, y: 0, width: this.shmSize.w, height: this.shmSize.h };
    const slot = this.nextSlot;
    this.nextSlot = slot ^ 1;
    this.sendFrameCmd(slot, this.lastSentDirty);
  }

  private sendFrameCmd(slot: number, r: Rect): void {
    this.frameInFlight = true;
    if (this.frameWatchdog) clearTimeout(this.frameWatchdog);
    // If the compositor never sends frame-done (output off, etc.) don't stall forever.
    this.frameWatchdog = setTimeout(() => this.onLayerFrameDone(), 500);
    this.sendLayerCmd({ op: 'frame', slot, dx: r.x, dy: r.y, dw: r.width, dh: r.height });
  }

  private onLayerFrameDone(): void {
    if (this.frameWatchdog) {
      clearTimeout(this.frameWatchdog);
      this.frameWatchdog = null;
    }
    this.frameInFlight = false;
    this.flushLayerFrame();
  }

  /**
   * Uploads only the changed region of the latest offscreen frame into the next shm slot.
   * Because we double-buffer, the target slot is two frames old, so we copy the union of
   * this frame's damage and the previous frame's damage.
   */
  private flushLayerFrame(): void {
    if (this.frameInFlight || !this.pendingImage || !this.pendingDirty) return;
    if (this.interactive || !this.isLayerShellActive()) return;
    const image = this.pendingImage;
    const dirty = this.pendingDirty;
    this.pendingImage = null;
    this.pendingDirty = null;

    const size = image.getSize();
    const freshShm =
      this.shmFd === null || this.shmSize.w !== size.width || this.shmSize.h !== size.height;
    if (!this.ensureShm(size.width, size.height) || this.shmFd === null) return;
    const full = { x: 0, y: 0, width: size.width, height: size.height };
    if (freshShm) this.lastSentDirty = full;

    const region = this.lastSentDirty ? unionRect(dirty, this.lastSentDirty) : full;
    const r = clampRect(region, size.width, size.height);
    if (!r) return;

    const stride = size.width * 4;
    const slotBase = this.nextSlot * this.shmSize.frameBytes;
    try {
      const bmp = image.crop(r).toBitmap();
      const rowBytes = r.width * 4;
      if (bmp.length < rowBytes * r.height) return;
      if (r.x === 0 && r.width === size.width) {
        fs.writeSync(this.shmFd, bmp, 0, rowBytes * r.height, slotBase + r.y * stride);
      } else {
        for (let row = 0; row < r.height; row++) {
          fs.writeSync(
            this.shmFd,
            bmp,
            row * rowBytes,
            rowBytes,
            slotBase + (r.y + row) * stride + r.x * 4
          );
        }
      }
    } catch {
      return;
    }

    const slot = this.nextSlot;
    this.nextSlot = slot ^ 1;
    this.lastSentDirty = dirty;
    this.sendFrameCmd(slot, r);
  }

  private resetFramePacing(): void {
    if (this.frameWatchdog) {
      clearTimeout(this.frameWatchdog);
      this.frameWatchdog = null;
    }
    this.frameInFlight = false;
    this.pendingImage = null;
    this.pendingDirty = null;
    this.lastSentDirty = null;
  }

  private handleLayerPointer(msg: { ev?: string; x?: number; y?: number; button?: string }): void {
    const ow = this.offscreenWin;
    if (!ow || ow.isDestroyed() || this.interactive) return;
    const x = Math.round(Number(msg.x) || 0);
    const y = Math.round(Number(msg.y) || 0);
    const button = msg.button === 'right' ? 'right' : msg.button === 'middle' ? 'middle' : 'left';
    const wc = ow.webContents;
    try {
      switch (msg.ev) {
        case 'enter':
          wc.sendInputEvent({ type: 'mouseEnter', x, y });
          wc.sendInputEvent({ type: 'mouseMove', x, y });
          break;
        case 'move':
          wc.sendInputEvent({
            type: 'mouseMove',
            x,
            y,
            modifiers: this.pointerButtonDown ? ['leftbuttondown'] : [],
          });
          break;
        case 'down':
          if (button === 'left') this.pointerButtonDown = true;
          wc.sendInputEvent({ type: 'mouseDown', x, y, button, clickCount: 1 });
          break;
        case 'up':
          if (button === 'left') this.pointerButtonDown = false;
          wc.sendInputEvent({ type: 'mouseUp', x, y, button, clickCount: 1 });
          break;
        case 'leave':
          wc.sendInputEvent({ type: 'mouseLeave', x, y });
          break;
        default:
          break;
      }
    } catch {
      // ignore
    }
  }

  private closeShm(): void {
    if (this.shmFd !== null) {
      try {
        fs.closeSync(this.shmFd);
      } catch {
        // ignore
      }
      this.shmFd = null;
    }
    if (this.shmPath) {
      try {
        if (fs.existsSync(this.shmPath)) fs.unlinkSync(this.shmPath);
      } catch {
        // ignore
      }
      this.shmPath = null;
    }
    this.shmSize = { w: 0, h: 0, frameBytes: 0 };
    this.nextSlot = 0;
  }

  private ensureShm(width: number, height: number): boolean {
    const stride = width * 4;
    const frameBytes = stride * height;
    if (
      this.shmFd !== null &&
      this.shmSize.w === width &&
      this.shmSize.h === height &&
      this.shmSize.frameBytes === frameBytes
    ) {
      return true;
    }

    this.closeShm();
    const baseDir = process.env.XDG_RUNTIME_DIR || '/tmp';
    const filePath = path.join(baseDir, `poko-layer-${process.pid}-${++this.shmGen}.shm`);
    try {
      const fd = fs.openSync(filePath, 'w+', 0o600);
      fs.ftruncateSync(fd, frameBytes * 2);
      this.shmFd = fd;
      this.shmPath = filePath;
      this.shmSize = { w: width, h: height, frameBytes };
      this.nextSlot = 0;
      this.sendLayerCmd({ op: 'init', path: filePath, width, height, stride });
      return true;
    } catch {
      this.closeShm();
      return false;
    }
  }

  private ensureOffscreenWindow(width: number, height: number): BrowserWindow {
    if (this.offscreenWin && !this.offscreenWin.isDestroyed()) {
      const [curW, curH] = this.offscreenWin.getContentSize();
      if (curW !== width || curH !== height) {
        this.offscreenWin.setContentSize(width, height);
      }
      return this.offscreenWin;
    }

    const win = new BrowserWindow({
      width,
      height,
      transparent: true,
      frame: false,
      show: false,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.resolve(this.preloadPath),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        offscreen: { useSharedTexture: false, deviceScaleFactor: 1 },
        backgroundThrottling: false,
      },
    });

    win.webContents.setFrameRate(this.lowPowerMode ? 24 : 30);

    win.webContents.on('paint', (_event, dirty, image) => {
      if (this.interactive || !this.isLayerShellActive()) return;
      const size = image.getSize();
      if (size.width <= 0 || size.height <= 0) return;
      const rect = clampRect(dirty, size.width, size.height);
      if (!rect) return;
      this.pendingDirty = this.pendingDirty ? unionRect(this.pendingDirty, rect) : rect;
      this.pendingImage = image;
      this.flushLayerFrame();
    });

    win.webContents.once('did-finish-load', () => {
      if (!win.isDestroyed() && !this.interactive && this.enabled) {
        win.webContents.startPainting();
        win.webContents.invalidate();
      }
    });

    win.on('closed', () => {
      if (this.offscreenWin === win) {
        this.offscreenWin = null;
      }
    });

    const target = this.loadTarget();
    if (this.isDev) {
      void win.loadURL(target);
    } else {
      void win.loadFile(target);
    }

    this.offscreenWin = win;
    return win;
  }

  private openDragWindow(): BrowserWindow {
    if (this.dragWin && !this.dragWin.isDestroyed()) {
      this.dragWin.show();
      this.dragWin.focus();
      return this.dragWin;
    }

    if (detectHyprlandSession()) {
      applyHyprlandRuntimeRules();
    }

    const primary = screen.getPrimaryDisplay();
    const { x, y, width, height } = primary.bounds;

    const win = new BrowserWindow({
      title: OVERLAY_DRAG_TITLE,
      x,
      y,
      width,
      height,
      transparent: true,
      frame: false,
      hasShadow: false,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: true,
      backgroundColor: '#00000000',
      show: false,
      webPreferences: {
        preload: path.resolve(this.preloadPath),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    win.setMenuBarVisibility(false);
    try {
      win.setAlwaysOnTop(true, 'screen-saver');
    } catch {
      win.setAlwaysOnTop(true);
    }
    try {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    } catch {
      // ignore
    }

    win.webContents.once('did-finish-load', () => {
      if (!win.isDestroyed() && this.interactive) {
        win.show();
        win.focus();
      }
    });

    win.on('closed', () => {
      if (this.dragWin === win) {
        this.dragWin = null;
      }
    });

    const target = this.loadTarget();
    if (this.isDev) {
      void win.loadURL(target);
    } else {
      void win.loadFile(target);
    }

    this.dragWin = win;
    return win;
  }

  private closeDragWindow(): void {
    if (this.dragWin) {
      const dw = this.dragWin;
      this.dragWin = null;
      if (!dw.isDestroyed()) {
        dw.destroy();
      }
    }
  }

  private destroyLayerShell(): void {
    this.destroyingLayer = true;
    this.closeDragWindow();
    if (this.offscreenWin) {
      const ow = this.offscreenWin;
      this.offscreenWin = null;
      if (!ow.isDestroyed()) {
        ow.destroy();
      }
    }
    if (this.layerProc) {
      const proc = this.layerProc;
      this.layerProc = null;
      try {
        proc.stdin?.write('{"op":"quit"}\n');
      } catch {
        // ignore
      }
      try {
        proc.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    this.layerStdoutBuf = '';
    this.layerConfiguredSize = null;
    this.sentHitRects = null;
    this.pointerButtonDown = false;
    this.resetFramePacing();
    this.closeShm();
    this.destroyingLayer = false;
  }

  private startLayerShell(): boolean {
    if (this.layerProc && !this.layerProc.killed) {
      if (this.interactive) {
        this.openDragWindow();
      } else if (this.offscreenWin && !this.offscreenWin.isDestroyed()) {
        this.offscreenWin.webContents.startPainting();
        this.offscreenWin.webContents.invalidate();
      }
      return true;
    }

    const binPath = resolveLayerOverlayBinaryPath();
    if (!binPath) return false;

    const proc = spawn(binPath, [], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.layerProc = proc;
    this.layerStdoutBuf = '';
    this.layerConfiguredSize = null;
    this.sentHitRects = null;
    this.resetFramePacing();

    proc.stdout?.on('data', (chunk: Buffer) => {
      this.layerStdoutBuf += chunk.toString('utf8');
      let nl = this.layerStdoutBuf.indexOf('\n');
      while (nl !== -1) {
        const line = this.layerStdoutBuf.slice(0, nl).trim();
        this.layerStdoutBuf = this.layerStdoutBuf.slice(nl + 1);
        if (line) {
          this.handleLayerMessage(line);
        }
        nl = this.layerStdoutBuf.indexOf('\n');
      }
    });

    proc.on('exit', (code) => {
      if (this.layerProc !== proc) return;
      const wasConfigured = Boolean(this.layerConfiguredSize);
      this.layerProc = null;
      this.layerConfiguredSize = null;
      this.closeShm();

      if (this.destroyingLayer || !this.enabled) return;

      if (code === 2 || !wasConfigured) {
        this.layerShellUnsupported = true;
        this.destroyLayerShell();
        this.enableFallbackWindow();
      }
    });

    proc.on('error', () => {
      if (this.layerProc !== proc) return;
      this.layerShellUnsupported = true;
      this.destroyLayerShell();
      if (this.enabled) {
        this.enableFallbackWindow();
      }
    });

    if (this.interactive) {
      this.openDragWindow();
    }

    return true;
  }

  private handleLayerMessage(line: string): void {
    try {
      const msg = JSON.parse(line) as {
        type?: string;
        width?: number;
        height?: number;
        ev?: string;
        x?: number;
        y?: number;
        button?: string;
      };
      if (msg.type === 'done') {
        this.onLayerFrameDone();
        return;
      }
      if (msg.type === 'pointer') {
        this.handleLayerPointer(msg);
        return;
      }
      if (msg.type === 'unsupported') {
        this.layerShellUnsupported = true;
        this.destroyLayerShell();
        if (this.enabled) {
          this.enableFallbackWindow();
        }
        return;
      }
      if (msg.type === 'configured' && this.enabled) {
        const primary = screen.getPrimaryDisplay().bounds;
        const width = Math.max(1, Math.round(msg.width && msg.width > 0 ? msg.width : primary.width));
        const height = Math.max(
          1,
          Math.round(msg.height && msg.height > 0 ? msg.height : primary.height)
        );
        this.layerConfiguredSize = { width, height };
        const ow = this.ensureOffscreenWindow(width, height);
        this.sentHitRects = null;
        this.pushHitRects();
        if (this.interactive) {
          ow.webContents.stopPainting();
          this.clearLayerFrame();
        } else {
          ow.webContents.startPainting();
          ow.webContents.invalidate();
        }
      }
    } catch {
      // ignore malformed line
    }
  }

  private enableFallbackWindow(): void {
    const win = this.ensureCreated();
    if (this.loaded) {
      this.pendingShow = false;
      this.revealWindow(win);
    } else {
      this.pendingShow = true;
    }
  }

  ensureCreated(): BrowserWindow {
    const existing = this.getWindow();
    if (existing) return existing;

    if (detectHyprlandSession()) {
      applyHyprlandRuntimeRules();
    }

    const primary = screen.getPrimaryDisplay();
    const { x, y, width, height } = primary.bounds;

    const win = new BrowserWindow({
      title: this.interactive ? OVERLAY_DRAG_TITLE : OVERLAY_TITLE,
      x,
      y,
      width,
      height,
      transparent: true,
      frame: false,
      hasShadow: false,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      acceptFirstMouse: false,
      ...(process.platform === 'win32' ? { thickFrame: false } : {}),
      // On Wayland, focusable: false + showInactive() can prevent the surface from mapping;
      // Hyprland's runtime `no_focus true` windowrule keeps the overlay from stealing focus.
      focusable: this.isLinuxWayland ? true : false,
      backgroundColor: '#00000000',
      show: false,
      webPreferences: {
        preload: path.resolve(this.preloadPath),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    win.setMenuBarVisibility(false);

    try {
      win.setAlwaysOnTop(true, 'screen-saver');
    } catch {
      win.setAlwaysOnTop(true);
    }

    try {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    } catch {
      // Not supported on all window managers / Windows builds
    }

    this.loaded = false;

    win.webContents.once('did-finish-load', () => {
      this.loaded = true;
      if (this.pendingShow && !win.isDestroyed()) {
        this.pendingShow = false;
        this.revealWindow(win);
        this.applyInteractive(this.interactive);
      }
    });

    win.on('show', () => {
      if (!this.interactive && !win.isDestroyed()) {
        this.applyInteractive(false);
      }
    });

    win.on('focus', () => {
      if (!this.interactive && !win.isDestroyed()) {
        try {
          win.blur();
        } catch {
          // ignore
        }
        this.applyInteractive(false);
      }
    });

    win.on('move', () => {
      if (!this.interactive && !win.isDestroyed()) {
        this.applyInteractive(false);
      }
    });

    win.on('resize', () => {
      if (!this.interactive && !win.isDestroyed()) {
        this.applyInteractive(false);
      }
    });

    win.on('closed', () => {
      this.clearReapplyTimers();
      this.win = null;
      this.loaded = false;
      this.pendingShow = false;
    });

    const target = this.loadTarget();
    if (this.isDev) {
      void win.loadURL(target);
    } else {
      void win.loadFile(target);
    }

    this.win = win;
    this.applyInteractive(this.interactive);
    return win;
  }

  private clearReapplyTimers(): void {
    for (const t of this.reapplyTimers) {
      clearTimeout(t);
    }
    this.reapplyTimers.clear();
  }

  private scheduleClickThroughReassert(win: BrowserWindow): void {
    this.clearReapplyTimers();
    if (!this.isLinuxWayland) return;

    for (const delay of [60, 220, 600]) {
      const t = setTimeout(() => {
        this.reapplyTimers.delete(t);
        if (!win.isDestroyed() && !this.interactive) {
          this.setIgnoreMouseRaw(win, true);
          try {
            win.webContents.send('poko:nudge-frame');
          } catch {
            // ignore
          }
        }
      }, delay);
      this.reapplyTimers.add(t);
    }
  }

  private setIgnoreMouseRaw(win: BrowserWindow, ignore: boolean): void {
    try {
      // Never pass `{ forward: true }`: pure OS-level pass-through avoids Windows mouse hooks
      // and Wayland input-region bugs where transparent overlays still trap mouse events.
      win.setIgnoreMouseEvents(ignore);
    } catch {
      // ignore
    }
  }

  private revealWindow(win: BrowserWindow): void {
    this.syncBoundsToPrimary();
    if (this.isLinuxWayland) {
      this.setIgnoreMouseRaw(win, !this.interactive);
      win.show();
      this.applyInteractive(this.interactive);
    } else {
      this.setIgnoreMouseRaw(win, !this.interactive);
      win.showInactive();
      this.applyInteractive(this.interactive);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      if (this.canUseLayerShell()) {
        if (this.win && !this.win.isDestroyed()) {
          this.win.destroy();
          this.win = null;
        }
        if (this.startLayerShell()) {
          return;
        }
      }
      this.enableFallbackWindow();
    } else {
      // Destroy completely when disabled to free renderer RAM & WebGL contexts.
      this.pendingShow = false;
      this.destroy();
    }
  }

  setInteractive(interactive: boolean): void {
    this.interactive = interactive;
    if (this.isLayerShellActive()) {
      if (interactive) {
        if (this.offscreenWin && !this.offscreenWin.isDestroyed()) {
          this.offscreenWin.webContents.stopPainting();
        }
        this.pointerButtonDown = false;
        this.pushHitRects();
        this.clearLayerFrame();
        this.openDragWindow();
      } else {
        this.closeDragWindow();
        this.pushHitRects();
        if (this.offscreenWin && !this.offscreenWin.isDestroyed()) {
          this.offscreenWin.webContents.startPainting();
          this.offscreenWin.webContents.invalidate();
        }
      }
      return;
    }
    this.applyInteractive(interactive);
  }

  private applyInteractive(interactive: boolean): void {
    const win = this.getWindow();
    if (!win) return;

    this.clearReapplyTimers();

    try {
      win.setTitle(interactive ? OVERLAY_DRAG_TITLE : OVERLAY_TITLE);
    } catch {
      // ignore
    }

    this.setIgnoreMouseRaw(win, !interactive);

    if (!interactive) {
      try {
        win.blur();
      } catch {
        // ignore
      }
    }

    if (!this.isLinuxWayland) {
      try {
        win.setFocusable(interactive);
      } catch {
        // ignore
      }
    }

    if (interactive && win.isVisible()) {
      win.focus();
    }

    if (!win.isDestroyed()) {
      // Wayland commits updated input regions on the next frame; nudge a real repaint.
      win.webContents.send('poko:nudge-frame');
    }

    if (!interactive) {
      this.scheduleClickThroughReassert(win);
    }
  }

  syncBoundsToPrimary(): void {
    const { x, y, width, height } = screen.getPrimaryDisplay().bounds;
    if (this.dragWin && !this.dragWin.isDestroyed()) {
      this.dragWin.setBounds({ x, y, width, height });
    }
    if (this.win && !this.win.isDestroyed()) {
      this.win.setBounds({ x, y, width, height });
    }
  }

  destroy(): void {
    this.enabled = false;
    this.clearReapplyTimers();
    this.destroyLayerShell();
    if (this.win) {
      const w = this.win;
      this.win = null;
      if (!w.isDestroyed()) {
        w.destroy();
      }
      this.loaded = false;
      this.pendingShow = false;
    }
  }
}
