import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { BrowserWindow, screen, type Display } from 'electron';
import type {
  MonitorInfo,
  OverlayAtlasLayout,
  PlatformInfo,
  PokopuffState,
} from '../../src/shared/types';

export interface ParsedHyprlandVersion {
  major: number;
  minor: number;
  patch: number;
}

const OVERLAY_TITLE = 'Pokopuff Overlay';
const OVERLAY_DRAG_TITLE = 'Pokopuff Overlay (Drag)';
const MAX_OFFSCREEN_PIXELS = 3840 * 2160;
const MAX_LAYER_RETRIES = 3;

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

export function mergeOverlappingRects(rects: Rect[], gap = 8): Rect[] {
  const list = rects.map((r) => ({ ...r }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const overlaps =
          a.x <= b.x + b.width + gap &&
          b.x <= a.x + a.width + gap &&
          a.y <= b.y + b.height + gap &&
          b.y <= a.y + a.height + gap;
        if (overlaps) {
          list[i] = unionRect(a, b);
          list.splice(j, 1);
          merged = true;
          break;
        }
      }
      if (merged) break;
    }
  }
  return list;
}

function parseRectsString(raw: string): Rect[] {
  if (!raw || typeof raw !== 'string') return [];
  const out: Rect[] = [];
  const parts = raw.split(';');
  for (const part of parts) {
    if (!part) continue;
    const nums = part.split(',');
    if (nums.length !== 4) continue;
    const x = Number(nums[0]);
    const y = Number(nums[1]);
    const width = Number(nums[2]);
    const height = Number(nums[3]);
    if (
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0
    ) {
      out.push({ x, y, width, height });
    }
    if (out.length >= 64) break;
  }
  return out;
}

export function computeOffscreenDpr(
  bounds: { width: number; height: number },
  scaleFactor: number,
  lowPowerMode: boolean
): number {
  if (lowPowerMode) return 1;
  const raw = Math.min(2, Math.max(1, Number(scaleFactor) || 1));
  const pixels = Math.max(1, bounds.width) * Math.max(1, bounds.height);
  const maxByArea = Math.sqrt(MAX_OFFSCREEN_PIXELS / pixels);
  const capped = Math.max(1, Math.min(raw, maxByArea));
  return Math.round(capped * 100) / 100;
}

export function extractConnectorName(label?: string): string | null {
  if (!label) return null;
  const m = /\b((?:eDP|DP|HDMI-A|HDMI|DVI-I|DVI-D|VGA|LVDS|Virtual)-\d+)\b/i.exec(label);
  return m ? m[1] : null;
}

let cachedHyprlandVersion: { checked: boolean; raw?: string; parsed: ParsedHyprlandVersion | null } = {
  checked: false,
  parsed: null,
};
let hyprlandRulesApplied = false;

export function parseHyprlandVersion(raw: string): ParsedHyprlandVersion | null {
  if (!raw || typeof raw !== 'string') return null;

  const trimmed = raw.trim();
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
      'windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, no_focus true, no_initial_focus true, no_follow_mouse true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay)$',
      'windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay \\(Drag\\))$',
    ].join('\n');
  }

  return [
    '# ~/.config/hypr/hyprland.conf (Hyprland < 0.53)',
    'windowrulev2 = float, title:^(Pokopuff Overlay)$',
    'windowrulev2 = pin, title:^(Pokopuff Overlay)$',
    'windowrulev2 = noborder, title:^(Pokopuff Overlay)$',
    'windowrulev2 = noshadow, title:^(Pokopuff Overlay)$',
    'windowrulev2 = noblur, title:^(Pokopuff Overlay)$',
    'windowrulev2 = noanim, title:^(Pokopuff Overlay)$',
    'windowrulev2 = nodim, title:^(Pokopuff Overlay)$',
    'windowrulev2 = nofocus, title:^(Pokopuff Overlay)$',
    'windowrulev2 = noinitialfocus, title:^(Pokopuff Overlay)$',
    'windowrulev2 = nofollowmouse, title:^(Pokopuff Overlay)$',
    'windowrulev2 = move 0 0, title:^(Pokopuff Overlay)$',
    'windowrulev2 = size 100% 100%, title:^(Pokopuff Overlay)$',
    'windowrulev2 = float, title:^(Pokopuff Overlay \\(Drag\\))$',
    'windowrulev2 = pin, title:^(Pokopuff Overlay \\(Drag\\))$',
    'windowrulev2 = noborder, title:^(Pokopuff Overlay \\(Drag\\))$',
    'windowrulev2 = noshadow, title:^(Pokopuff Overlay \\(Drag\\))$',
    'windowrulev2 = noblur, title:^(Pokopuff Overlay \\(Drag\\))$',
    'windowrulev2 = noanim, title:^(Pokopuff Overlay \\(Drag\\))$',
    'windowrulev2 = nodim, title:^(Pokopuff Overlay \\(Drag\\))$',
    'windowrulev2 = move 0 0, title:^(Pokopuff Overlay \\(Drag\\))$',
    'windowrulev2 = size 100% 100%, title:^(Pokopuff Overlay \\(Drag\\))$',
  ].join('\n');
}

export function buildHyprlandKeybindsSnippet(): string {
  return [
    '# Optional quick-move shortcuts for Hyprland (~/.config/hypr/hyprland.conf)',
    'bind = SUPER SHIFT, M, exec, pokopuff --move',
    'bind = SUPER SHIFT, H, exec, pokopuff --hop',
  ].join('\n');
}

export function buildHyprlandBatchCommands(modern = true): string {
  if (modern) {
    const lockedRule =
      'keyword windowrule float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, no_focus true, no_initial_focus true, no_follow_mouse true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay)$';
    const dragRule =
      'keyword windowrule float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay \\(Drag\\))$';
    return `${lockedRule}; ${dragRule}`;
  }

  return [
    'keyword windowrulev2 float, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 pin, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 noborder, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 noshadow, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 noblur, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 noanim, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 nodim, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 nofocus, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 noinitialfocus, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 nofollowmouse, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 move 0 0, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 size 100% 100%, title:^(Pokopuff Overlay)$',
    'keyword windowrulev2 float, title:^(Pokopuff Overlay \\(Drag\\))$',
    'keyword windowrulev2 pin, title:^(Pokopuff Overlay \\(Drag\\))$',
    'keyword windowrulev2 noborder, title:^(Pokopuff Overlay \\(Drag\\))$',
    'keyword windowrulev2 noshadow, title:^(Pokopuff Overlay \\(Drag\\))$',
    'keyword windowrulev2 noblur, title:^(Pokopuff Overlay \\(Drag\\))$',
    'keyword windowrulev2 noanim, title:^(Pokopuff Overlay \\(Drag\\))$',
    'keyword windowrulev2 nodim, title:^(Pokopuff Overlay \\(Drag\\))$',
    'keyword windowrulev2 move 0 0, title:^(Pokopuff Overlay \\(Drag\\))$',
    'keyword windowrulev2 size 100% 100%, title:^(Pokopuff Overlay \\(Drag\\))$',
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

export function resolveTargetDisplay(monitorId: string): Display {
  const primary = screen.getPrimaryDisplay();
  if (!monitorId || monitorId === 'primary') return primary;
  const found = screen.getAllDisplays().find((d) => String(d.id) === monitorId);
  return found ?? primary;
}

export function resolveLayerOverlayBinaryPath(): string | null {
  if (process.platform !== 'linux') return null;
  const unpackedDir = __dirname.replace('app.asar', 'app.asar.unpacked');
  const candidates = [
    path.join(unpackedDir, '../../native/pokopuff-layer-overlay'),
    path.join(__dirname, '../../native/pokopuff-layer-overlay'),
    path.join(unpackedDir, '../native/pokopuff-layer-overlay'),
    path.join(__dirname, '../native/pokopuff-layer-overlay'),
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

function attachNavigationGuards(win: BrowserWindow, isDev: boolean): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (isDev && url.startsWith('http://localhost:5173')) return;
    if (url.startsWith('file://')) return;
    event.preventDefault();
  });
}

let shmGenCounter = 0;

export function cleanupStaleLayerShmFiles(): number {
  let removed = 0;
  const baseDir = process.env.XDG_RUNTIME_DIR || '/tmp';
  let entries: string[];
  try {
    entries = fs.readdirSync(baseDir);
  } catch {
    return 0;
  }

  for (const name of entries) {
    const match = /^pokopuff-layer-(\d+)-\d+\.shm$/.exec(name);
    if (!match) continue;
    const pid = Number(match[1]);
    if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) continue;

    let alive = true;
    try {
      process.kill(pid, 0);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ESRCH') {
        alive = false;
      }
    }

    if (!alive) {
      try {
        fs.unlinkSync(path.join(baseDir, name));
        removed += 1;
      } catch {
        // ignore races or permission errors
      }
    }
  }
  return removed;
}

export function clipAtlasTileToScreen(
  tile: { ax: number; ay: number; w: number; h: number; dx: number; dy: number },
  atlasSize: { width: number; height: number },
  screenSize: { width: number; height: number }
): { src: Rect; dst: Rect } | null {
  let sx0 = Math.floor(tile.ax);
  let sy0 = Math.floor(tile.ay);
  let dx0 = Math.floor(tile.dx);
  let dy0 = Math.floor(tile.dy);
  let w = Math.floor(tile.w);
  let h = Math.floor(tile.h);
  if (w <= 0 || h <= 0) return null;

  if (sx0 < 0) {
    const cut = -sx0;
    sx0 += cut;
    dx0 += cut;
    w -= cut;
  }
  if (sy0 < 0) {
    const cut = -sy0;
    sy0 += cut;
    dy0 += cut;
    h -= cut;
  }
  if (dx0 < 0) {
    const cut = -dx0;
    sx0 += cut;
    dx0 += cut;
    w -= cut;
  }
  if (dy0 < 0) {
    const cut = -dy0;
    sy0 += cut;
    dy0 += cut;
    h -= cut;
  }

  w = Math.min(w, atlasSize.width - sx0, screenSize.width - dx0);
  h = Math.min(h, atlasSize.height - sy0, screenSize.height - dy0);
  if (w <= 0 || h <= 0) return null;

  return {
    src: { x: sx0, y: sy0, width: w, height: h },
    dst: { x: dx0, y: dy0, width: w, height: h },
  };
}

function rectsListEqual(a: Rect[], b: Rect[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].x !== b[i].x ||
      a[i].y !== b[i].y ||
      a[i].width !== b[i].width ||
      a[i].height !== b[i].height
    ) {
      return false;
    }
  }
  return true;
}

class DisplayOverlayHost {
  win: BrowserWindow | null = null;
  offscreenWin: BrowserWindow | null = null;
  dragWin: BrowserWindow | null = null;

  private interactive = false;
  private loaded = false;
  private pendingShow = false;
  private lowPowerMode = true;
  private enabled = false;
  private active = true;
  private destroyingLayer = false;
  private layerShellUnsupported = false;
  private layerProc: ChildProcess | null = null;
  private layerStdoutBuf = '';
  private layerConfiguredSize: { width: number; height: number } | null = null;
  private currentDpr = 1;
  private dirtyIsDip: boolean | null = null;
  private shmFd: number | null = null;
  private shmPath: string | null = null;
  private shmSize = { w: 0, h: 0, frameBytes: 0 };
  private slotBusy: [boolean, boolean] = [false, false];
  private nextSlot = 0;
  private reapplyTimers = new Set<NodeJS.Timeout>();
  private retryTimer: NodeJS.Timeout | null = null;
  private healthyTimer: NodeJS.Timeout | null = null;
  private crashRetries = 0;
  private pendingImage: Electron.NativeImage | null = null;
  private pendingDirty: Rect | null = null;
  private slotDamage: [Rect | null, Rect | null] = [null, null];
  private paintRectsDip: Rect[] | null = null;
  private prevSlotPaintRects: [Rect[], Rect[]] = [[], []];
  private atlasLayout: OverlayAtlasLayout | null = null;
  private prevSlotAtlasRects: [Rect[], Rect[]] = [[], []];
  private frameInFlight = false;
  private frameWatchdog: NodeJS.Timeout | null = null;
  private hitRects = '';
  private sentHitRects: string | null = null;
  private pointerButtonDown = false;
  private readonly isLinuxWayland =
    process.platform === 'linux' && Boolean(process.env.WAYLAND_DISPLAY);

  constructor(
    readonly monitorId: string,
    private preloadPath: string,
    private loadTarget: () => string,
    private isDev: boolean
  ) {}

  private getDisplay(): Display {
    return resolveTargetDisplay(this.monitorId);
  }

  private loadOverlayUrl(
    win: BrowserWindow,
    atlasOpts?: { width: number; height: number }
  ): void {
    const target = this.loadTarget();
    const query: Record<string, string> = { monitor: this.monitorId };
    if (atlasOpts) {
      query.atlas = '1';
      query.sw = String(Math.max(1, Math.round(atlasOpts.width)));
      query.sh = String(Math.max(1, Math.round(atlasOpts.height)));
    }
    if (this.isDev) {
      const sep = target.includes('?') ? '&' : '?';
      const qs = new URLSearchParams(query).toString();
      void win.loadURL(`${target}${sep}${qs}`);
    } else {
      void win.loadFile(target, { query });
    }
  }

  isLayerShellActive(): boolean {
    return Boolean(this.layerProc && !this.layerProc.killed && !this.layerShellUnsupported);
  }

  ownsWebContents(wc: Electron.WebContents): boolean {
    return (
      (this.offscreenWin !== null && !this.offscreenWin.isDestroyed() && this.offscreenWin.webContents === wc) ||
      (this.dragWin !== null && !this.dragWin.isDestroyed() && this.dragWin.webContents === wc) ||
      (this.win !== null && !this.win.isDestroyed() && this.win.webContents === wc)
    );
  }

  getPrimaryWindow(): BrowserWindow | null {
    if (this.dragWin && !this.dragWin.isDestroyed()) return this.dragWin;
    if (this.offscreenWin && !this.offscreenWin.isDestroyed()) return this.offscreenWin;
    if (this.win && !this.win.isDestroyed()) return this.win;
    return null;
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

  getWindowEntries(): Array<{ win: BrowserWindow; monitorId: string; display: Display }> {
    const display = this.getDisplay();
    return this.getWindows().map((win) => ({ win, monitorId: this.monitorId, display }));
  }

  setLowPowerMode(lowPower: boolean): void {
    const prev = this.lowPowerMode;
    this.lowPowerMode = lowPower;
    if (this.offscreenWin && !this.offscreenWin.isDestroyed()) {
      try {
        this.offscreenWin.webContents.setFrameRate(lowPower ? 20 : 30);
      } catch {
        // ignore
      }
      if (prev !== lowPower && this.layerConfiguredSize) {
        const display = this.getDisplay();
        const desiredDpr = computeOffscreenDpr(this.layerConfiguredSize, display.scaleFactor, lowPower);
        if (Math.abs(desiredDpr - this.currentDpr) > 0.05) {
          this.recreateOffscreenWindow(this.layerConfiguredSize.width, this.layerConfiguredSize.height);
        }
      }
    }
  }

  setHitRects(sender: Electron.WebContents, rects: string): void {
    if (!this.offscreenWin || this.offscreenWin.isDestroyed()) return;
    if (sender !== this.offscreenWin.webContents) return;
    this.hitRects = typeof rects === 'string' ? rects.slice(0, 6000) : '';
    this.pushHitRects();
  }

  setPaintRects(sender: Electron.WebContents, rects: string): void {
    if (!this.offscreenWin || this.offscreenWin.isDestroyed()) return;
    if (sender !== this.offscreenWin.webContents) return;
    if (typeof rects !== 'string' || rects === '*') {
      if (this.paintRectsDip !== null) {
        this.paintRectsDip = null;
        if (this.shmSize.w > 0 && this.shmSize.h > 0) {
          const full: Rect = { x: 0, y: 0, width: this.shmSize.w, height: this.shmSize.h };
          this.slotDamage = [full, full];
        }
      }
      return;
    }
    this.paintRectsDip = parseRectsString(rects.slice(0, 6000));
  }

  setAtlasLayout(sender: Electron.WebContents, layout: OverlayAtlasLayout): void {
    const ow = this.offscreenWin;
    if (!ow || ow.isDestroyed() || sender !== ow.webContents) return;
    if (!layout || typeof layout !== 'object' || !Array.isArray(layout.tiles)) return;

    const cleanTiles = layout.tiles
      .filter(
        (t) =>
          t &&
          Number.isFinite(t.ax) &&
          Number.isFinite(t.ay) &&
          Number.isFinite(t.w) &&
          Number.isFinite(t.h) &&
          Number.isFinite(t.dx) &&
          Number.isFinite(t.dy) &&
          t.w > 0 &&
          t.h > 0
      )
      .slice(0, 64);

    const atlasW = Number.isFinite(layout.atlasW) ? layout.atlasW : 256;
    const atlasH = Number.isFinite(layout.atlasH) ? layout.atlasH : 256;
    this.atlasLayout = { atlasW, atlasH, tiles: cleanTiles };

    const needW = Math.max(64, Math.min(2048, Math.ceil(atlasW / 32) * 32));
    const needH = Math.max(64, Math.min(2048, Math.ceil(atlasH / 32) * 32));
    const [curW, curH] = ow.getContentSize();
    if (curW !== needW || curH !== needH) {
      this.dirtyIsDip = null;
      ow.setContentSize(needW, needH);
    }

    if (!this.interactive && this.active && this.enabled && !this.frameInFlight) {
      if (this.pendingImage) {
        this.flushLayerFrame();
      } else {
        try {
          ow.webContents.invalidate();
        } catch {
          // ignore
        }
      }
    }
  }

  setActive(sender: Electron.WebContents, active: boolean): void {
    if (!this.offscreenWin || this.offscreenWin.isDestroyed()) return;
    if (sender !== this.offscreenWin.webContents) return;
    if (this.active === active) return;
    this.active = active;

    if (!this.isLayerShellActive() || this.interactive || !this.enabled) return;

    if (!active) {
      try {
        this.offscreenWin.webContents.stopPainting();
      } catch {
        // ignore
      }
      this.pushHitRects();
      this.clearLayerFrame();
    } else {
      this.pushHitRects();
      try {
        this.offscreenWin.webContents.startPainting();
        this.offscreenWin.webContents.invalidate();
      } catch {
        // ignore
      }
    }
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

  private pushHitRects(): void {
    const desired =
      this.interactive || !this.active || !this.layerConfiguredSize ? '' : this.hitRects;
    if (desired === this.sentHitRects) return;
    this.sentHitRects = desired;
    this.sendLayerCmd({ op: 'input', rects: desired });
  }

  private pickFreeSlot(): number {
    if (!this.slotBusy[this.nextSlot]) return this.nextSlot;
    const alt = this.nextSlot ^ 1;
    if (!this.slotBusy[alt]) return alt;
    return this.nextSlot;
  }

  private clearLayerFrame(): void {
    const size = this.layerConfiguredSize;
    if (!size || !this.isLayerShellActive()) return;
    const bufW = Math.max(1, Math.round(size.width * this.currentDpr));
    const bufH = Math.max(1, Math.round(size.height * this.currentDpr));
    if (!this.ensureShm(bufW, bufH) || this.shmFd === null) return;
    this.pendingImage = null;
    this.pendingDirty = null;
    const full: Rect = { x: 0, y: 0, width: this.shmSize.w, height: this.shmSize.h };
    this.slotDamage = [full, full];
    this.prevSlotPaintRects = [[], []];
    this.prevSlotAtlasRects = [[], []];
    const slot = this.pickFreeSlot();
    this.nextSlot = slot ^ 1;
    this.slotBusy[slot] = true;
    this.frameInFlight = true;
    if (this.frameWatchdog) clearTimeout(this.frameWatchdog);
    this.frameWatchdog = setTimeout(() => this.onLayerFrameDone(), 500);
    this.sendLayerCmd({ op: 'zero', slot });
  }

  private sendFrameCmd(slot: number, r: Rect, staged: boolean): void {
    this.frameInFlight = true;
    this.slotBusy[slot] = true;
    if (this.frameWatchdog) clearTimeout(this.frameWatchdog);
    this.frameWatchdog = setTimeout(() => this.onLayerFrameDone(), 500);
    this.sendLayerCmd({
      op: 'frame',
      slot,
      dx: r.x,
      dy: r.y,
      dw: r.width,
      dh: r.height,
      ...(staged ? { staged: 1 } : {}),
    });
  }

  private onLayerFrameDone(): void {
    if (this.frameWatchdog) {
      clearTimeout(this.frameWatchdog);
      this.frameWatchdog = null;
    }
    this.frameInFlight = false;
    this.flushLayerFrame();
  }

  private flushLayerFrame(): void {
    if (this.frameInFlight || !this.pendingImage || !this.pendingDirty) return;
    if (this.interactive || !this.isLayerShellActive()) return;
    const image = this.pendingImage;
    const dirty = this.pendingDirty;
    this.pendingImage = null;
    this.pendingDirty = null;

    const size = image.getSize();
    if (this.isLinuxWayland && this.layerConfiguredSize) {
      if (!this.atlasLayout) {
        // Wait for initial atlas layout before allocating SHM or committing pixels.
        return;
      }
      const dpr = this.currentDpr;
      const layerBufW = Math.max(1, Math.round(this.layerConfiguredSize.width * dpr));
      const layerBufH = Math.max(1, Math.round(this.layerConfiguredSize.height * dpr));
      const freshShm =
        this.shmFd === null || this.shmSize.w !== layerBufW || this.shmSize.h !== layerBufH;
      if (!this.ensureShm(layerBufW, layerBufH) || this.shmFd === null) return;
      if (freshShm) {
        this.prevSlotAtlasRects = [[], []];
      }

      const slot = this.pickFreeSlot();
      const screenSize = { width: layerBufW, height: layerBufH };
      const clipped: Array<{ src: Rect; dst: Rect }> = [];
      for (const t of this.atlasLayout.tiles) {
        const pair = clipAtlasTileToScreen(
          {
            ax: t.ax * dpr,
            ay: t.ay * dpr,
            w: t.w * dpr,
            h: t.h * dpr,
            dx: t.dx * dpr,
            dy: t.dy * dpr,
          },
          size,
          screenSize
        );
        if (pair) clipped.push(pair);
      }

      const dstRects = clipped.map((c) => c.dst);
      const prevRects = this.prevSlotAtlasRects[slot];
      const needClear = !freshShm && prevRects.length > 0 && !rectsListEqual(prevRects, dstRects);
      const clearStr = needClear
        ? prevRects.map((pr) => `${pr.x},${pr.y},${pr.width},${pr.height}`).join(';')
        : '';

      if (clipped.length === 0 && !clearStr) {
        return;
      }

      const rectParts: string[] = [];
      try {
        const stagingOffset = this.shmSize.frameBytes * 2;
        let offset = 0;
        for (const { src, dst } of clipped) {
          const rectBytes = src.width * 4 * src.height;
          if (offset + rectBytes > this.shmSize.frameBytes) break;
          const bmp = image.crop(src).toBitmap();
          if (bmp.length < rectBytes) {
            throw new Error('short atlas bitmap');
          }
          fs.writeSync(this.shmFd, bmp, 0, rectBytes, stagingOffset + offset);
          offset += rectBytes;
          rectParts.push(`${dst.x},${dst.y},${dst.width},${dst.height}`);
        }
      } catch {
        return;
      }

      this.prevSlotAtlasRects[slot] = dstRects;
      this.nextSlot = slot ^ 1;
      this.frameInFlight = true;
      this.slotBusy[slot] = true;
      if (this.frameWatchdog) clearTimeout(this.frameWatchdog);
      this.frameWatchdog = setTimeout(() => this.onLayerFrameDone(), 500);
      this.sendLayerCmd({
        op: 'frame_rects',
        slot,
        ...(clearStr ? { clear: clearStr } : {}),
        ...(rectParts.length > 0 ? { rects: rectParts.join(';') } : {}),
      });
      return;
    }

    const freshShm =
      this.shmFd === null || this.shmSize.w !== size.width || this.shmSize.h !== size.height;
    if (!this.ensureShm(size.width, size.height) || this.shmFd === null) return;
    const full: Rect = { x: 0, y: 0, width: size.width, height: size.height };
    if (freshShm) {
      this.slotDamage = [full, full];
    } else {
      this.slotDamage[0] = this.slotDamage[0] ? unionRect(this.slotDamage[0], dirty) : dirty;
      this.slotDamage[1] = this.slotDamage[1] ? unionRect(this.slotDamage[1], dirty) : dirty;
    }

    const slot = this.pickFreeSlot();
    const ow = this.offscreenWin;
    let currentScaledRects: Rect[] | null = null;
    if (this.paintRectsDip && this.paintRectsDip.length > 0 && ow && !ow.isDestroyed()) {
      const [contentW, contentH] = ow.getContentSize();
      const sx = size.width / Math.max(1, contentW);
      const sy = size.height / Math.max(1, contentH);
      const scaled: Rect[] = [];
      for (const pr of this.paintRectsDip) {
        const clamped = clampRect(
          { x: pr.x * sx, y: pr.y * sy, width: pr.width * sx, height: pr.height * sy },
          size.width,
          size.height
        );
        if (clamped) scaled.push(clamped);
      }
      currentScaledRects = scaled;
    }

    const r = clampRect(this.slotDamage[slot] ?? full, size.width, size.height);
    if (!r) return;

    if (!freshShm && currentScaledRects && currentScaledRects.length > 0) {
      const combined = [...currentScaledRects, ...this.prevSlotPaintRects[slot]];
      const merged = mergeOverlappingRects(combined, 8)
        .map((mr) => clampRect(mr, size.width, size.height))
        .filter((mr): mr is Rect => mr !== null);
      const mergedArea = merged.reduce((sum, mr) => sum + mr.width * mr.height, 0);
      const singleArea = r.width * r.height;
      const totalBytes = mergedArea * 4;
      if (
        merged.length > 0 &&
        merged.length <= 16 &&
        totalBytes <= this.shmSize.frameBytes &&
        (mergedArea < singleArea * 0.75 || singleArea > 300_000)
      ) {
        try {
          const stagingOffset = this.shmSize.frameBytes * 2;
          let offset = 0;
          const parts: string[] = [];
          for (const mr of merged) {
            const bmp = image.crop(mr).toBitmap();
            const rectBytes = mr.width * 4 * mr.height;
            if (bmp.length < rectBytes) {
              throw new Error('short bitmap');
            }
            fs.writeSync(this.shmFd, bmp, 0, rectBytes, stagingOffset + offset);
            offset += rectBytes;
            parts.push(`${mr.x},${mr.y},${mr.width},${mr.height}`);
          }
          this.prevSlotPaintRects[slot] = currentScaledRects;
          this.slotDamage[slot] = null;
          this.nextSlot = slot ^ 1;
          this.frameInFlight = true;
          this.slotBusy[slot] = true;
          if (this.frameWatchdog) clearTimeout(this.frameWatchdog);
          this.frameWatchdog = setTimeout(() => this.onLayerFrameDone(), 500);
          this.sendLayerCmd({ op: 'frame_rects', slot, rects: parts.join(';') });
          return;
        } catch {
          // fall through to single-rect upload
        }
      }
    }

    try {
      const bmp = image.crop(r).toBitmap();
      const rowBytes = r.width * 4;
      if (bmp.length < rowBytes * r.height) return;
      // Single writeSync into staging slot (slot 2); the native C helper memcpys rows into mmap.
      const stagingOffset = this.shmSize.frameBytes * 2;
      fs.writeSync(this.shmFd, bmp, 0, rowBytes * r.height, stagingOffset);
    } catch {
      return;
    }

    this.prevSlotPaintRects[slot] = currentScaledRects ?? [];
    this.slotDamage[slot] = null;
    this.nextSlot = slot ^ 1;
    this.sendFrameCmd(slot, r, true);
  }

  private resetFramePacing(): void {
    if (this.frameWatchdog) {
      clearTimeout(this.frameWatchdog);
      this.frameWatchdog = null;
    }
    this.frameInFlight = false;
    this.pendingImage = null;
    this.pendingDirty = null;
    this.slotDamage = [null, null];
    this.prevSlotPaintRects = [[], []];
    this.prevSlotAtlasRects = [[], []];
    this.slotBusy = [false, false];
  }

  private handleLayerPointer(msg: { ev?: string; x?: number; y?: number; button?: string }): void {
    const ow = this.offscreenWin;
    if (!ow || ow.isDestroyed() || this.interactive) return;
    const x = Math.round(Number(msg.x) || 0);
    const y = Math.round(Number(msg.y) || 0);
    const button = msg.button === 'right' ? 'right' : msg.button === 'middle' ? 'middle' : 'left';
    const wc = ow.webContents;

    let targetX = x;
    let targetY = y;
    let shouldSendInput = true;
    if (this.atlasLayout !== null) {
      try {
        wc.send('pokopuff:atlas-pointer', { ev: msg.ev || '', x, y, button });
      } catch {
        // ignore
      }
      let matched = false;
      for (let i = this.atlasLayout.tiles.length - 1; i >= 0; i--) {
        const t = this.atlasLayout.tiles[i];
        if (x >= t.dx && x < t.dx + t.w && y >= t.dy && y < t.dy + t.h) {
          targetX = Math.round(t.ax + (x - t.dx));
          targetY = Math.round(t.ay + (y - t.dy));
          matched = true;
          break;
        }
      }
      shouldSendInput = matched;
    }

    if (msg.ev === 'down' && button === 'left') this.pointerButtonDown = true;
    if ((msg.ev === 'up' && button === 'left') || msg.ev === 'leave') this.pointerButtonDown = false;
    if (!shouldSendInput) return;

    try {
      switch (msg.ev) {
        case 'enter':
          wc.sendInputEvent({ type: 'mouseEnter', x: targetX, y: targetY });
          wc.sendInputEvent({ type: 'mouseMove', x: targetX, y: targetY });
          break;
        case 'move':
          wc.sendInputEvent({
            type: 'mouseMove',
            x: targetX,
            y: targetY,
            modifiers: this.pointerButtonDown ? ['leftbuttondown'] : [],
          });
          break;
        case 'down':
          wc.sendInputEvent({ type: 'mouseDown', x: targetX, y: targetY, button, clickCount: 1 });
          break;
        case 'up':
          wc.sendInputEvent({ type: 'mouseUp', x: targetX, y: targetY, button, clickCount: 1 });
          break;
        case 'leave':
          wc.sendInputEvent({ type: 'mouseLeave', x: targetX, y: targetY });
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
    this.slotBusy = [false, false];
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
    const filePath = path.join(baseDir, `pokopuff-layer-${process.pid}-${++shmGenCounter}.shm`);
    try {
      const fd = fs.openSync(filePath, 'w+', 0o600);
      // 3 slots: 2 Wayland pool buffers + 1 staging slot for single-syscall uploads.
      fs.ftruncateSync(fd, frameBytes * 3);
      this.shmFd = fd;
      this.shmPath = filePath;
      this.shmSize = { w: width, h: height, frameBytes };
      this.slotBusy = [false, false];
      this.nextSlot = 0;
      this.sendLayerCmd({ op: 'init', path: filePath, width, height, stride });
      return true;
    } catch {
      this.closeShm();
      return false;
    }
  }

  private recreateOffscreenWindow(width: number, height: number): void {
    if (this.offscreenWin) {
      const ow = this.offscreenWin;
      this.offscreenWin = null;
      if (!ow.isDestroyed()) ow.destroy();
    }
    this.resetFramePacing();
    this.dirtyIsDip = null;
    this.closeShm();
    const ow = this.ensureOffscreenWindow(width, height);
    if (!this.interactive && this.active && this.enabled) {
      ow.webContents.startPainting();
      ow.webContents.invalidate();
    }
  }

  private ensureOffscreenWindow(width: number, height: number): BrowserWindow {
    if (this.offscreenWin && !this.offscreenWin.isDestroyed()) {
      try {
        this.offscreenWin.webContents.send('pokopuff:overlay-screen-size', { width, height });
      } catch {
        // ignore
      }
      return this.offscreenWin;
    }

    const display = this.getDisplay();
    const dpr = computeOffscreenDpr({ width, height }, display.scaleFactor, this.lowPowerMode);
    this.currentDpr = dpr;
    this.dirtyIsDip = null;
    this.atlasLayout = null;
    this.prevSlotAtlasRects = [[], []];

    const win = new BrowserWindow({
      width: 256,
      height: 256,
      transparent: true,
      frame: false,
      show: false,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.resolve(this.preloadPath),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        offscreen: { useSharedTexture: false, deviceScaleFactor: dpr },
        backgroundThrottling: false,
      },
    });

    attachNavigationGuards(win, this.isDev);
    win.webContents.setFrameRate(this.lowPowerMode ? 20 : 30);

    win.webContents.on('paint', (_event, dirty, image) => {
      if (this.interactive || !this.active || !this.isLayerShellActive()) return;
      const size = image.getSize();
      if (size.width <= 0 || size.height <= 0) return;

      let scaledDirty: Rect = dirty;
      const [contentW, contentH] = win.getContentSize();
      if (contentW > 0 && contentH > 0) {
        const sx = size.width / contentW;
        const sy = size.height / contentH;
        if (sx > 1.01 || sy > 1.01) {
          if (this.dirtyIsDip === null) {
            if (dirty.width >= size.width - 2 || dirty.height >= size.height - 2) {
              this.dirtyIsDip = false;
            } else if (dirty.width >= contentW - 2 || dirty.height >= contentH - 2) {
              this.dirtyIsDip = true;
            }
          }
          const treatAsDip = this.dirtyIsDip !== false;
          if (treatAsDip) {
            scaledDirty = {
              x: dirty.x * sx,
              y: dirty.y * sy,
              width: dirty.width * sx,
              height: dirty.height * sy,
            };
          }
        }
      }

      const rect = clampRect(scaledDirty, size.width, size.height);
      if (!rect) return;
      this.pendingDirty = this.pendingDirty ? unionRect(this.pendingDirty, rect) : rect;
      this.pendingImage = image;
      this.flushLayerFrame();
    });

    win.webContents.once('did-finish-load', () => {
      if (!win.isDestroyed() && !this.interactive && this.active && this.enabled) {
        win.webContents.startPainting();
        win.webContents.invalidate();
      }
    });

    win.on('closed', () => {
      if (this.offscreenWin === win) {
        this.offscreenWin = null;
      }
    });

    this.loadOverlayUrl(win, { width, height });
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

    const { x, y, width, height } = this.getDisplay().bounds;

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
        sandbox: true,
      },
    });

    attachNavigationGuards(win, this.isDev);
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

    this.loadOverlayUrl(win);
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

  private clearRecoveryTimers(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.healthyTimer) {
      clearTimeout(this.healthyTimer);
      this.healthyTimer = null;
    }
  }

  private destroyLayerShell(): void {
    this.destroyingLayer = true;
    this.clearRecoveryTimers();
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
      } else if (this.offscreenWin && !this.offscreenWin.isDestroyed() && this.active) {
        this.offscreenWin.webContents.startPainting();
        this.offscreenWin.webContents.invalidate();
      }
      return true;
    }

    const binPath = resolveLayerOverlayBinaryPath();
    if (!binPath) return false;

    const display = this.getDisplay();
    const args: string[] = [
      '--output-x',
      String(Math.round(display.bounds.x)),
      '--output-y',
      String(Math.round(display.bounds.y)),
    ];
    const connector = extractConnectorName(display.label);
    if (connector) {
      args.push('--output-name', connector);
    }

    const proc = spawn(binPath, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.layerProc = proc;
    this.layerStdoutBuf = '';
    this.layerConfiguredSize = null;
    this.sentHitRects = null;
    this.resetFramePacing();

    proc.stderr?.on('data', (chunk: Buffer) => {
      if (this.isDev) {
        const text = chunk.toString('utf8').trim();
        if (text) console.warn('[pokopuff-layer-overlay]', text.slice(0, 500));
      }
    });
    proc.stderr?.resume();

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
      this.resetFramePacing();
      if (this.healthyTimer) {
        clearTimeout(this.healthyTimer);
        this.healthyTimer = null;
      }

      if (this.destroyingLayer || !this.enabled) return;

      if (code === 2 || !wasConfigured) {
        this.layerShellUnsupported = true;
        this.destroyLayerShell();
        this.enableFallbackWindow();
        return;
      }

      // Unexpected crash after running: restart with bounded exponential backoff.
      if (this.crashRetries < MAX_LAYER_RETRIES) {
        this.crashRetries += 1;
        const delayMs = 250 * Math.pow(2, this.crashRetries - 1);
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          if (!this.enabled || this.layerShellUnsupported || this.isLayerShellActive()) return;
          if (!this.startLayerShell()) {
            this.enableFallbackWindow();
          }
        }, delayMs);
      } else {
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
        slot?: number;
        ev?: string;
        x?: number;
        y?: number;
        button?: string;
      };
      if (msg.type === 'done') {
        this.onLayerFrameDone();
        return;
      }
      if (msg.type === 'release') {
        if (msg.slot === 0 || msg.slot === 1) {
          this.slotBusy[msg.slot] = false;
        }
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
        if (this.healthyTimer) clearTimeout(this.healthyTimer);
        this.healthyTimer = setTimeout(() => {
          this.crashRetries = 0;
          this.healthyTimer = null;
        }, 10_000);

        const bounds = this.getDisplay().bounds;
        const width = Math.max(1, Math.round(msg.width && msg.width > 0 ? msg.width : bounds.width));
        const height = Math.max(
          1,
          Math.round(msg.height && msg.height > 0 ? msg.height : bounds.height)
        );
        if (
          this.layerConfiguredSize &&
          this.layerConfiguredSize.width === width &&
          this.layerConfiguredSize.height === height &&
          this.offscreenWin &&
          !this.offscreenWin.isDestroyed()
        ) {
          return;
        }
        this.layerConfiguredSize = { width, height };
        const ow = this.ensureOffscreenWindow(width, height);
        this.sentHitRects = null;
        this.pushHitRects();
        if (this.interactive || !this.active) {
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
    const existing = this.getPrimaryWindow();
    if (existing) return existing;

    if (detectHyprlandSession()) {
      applyHyprlandRuntimeRules();
    }

    const { x, y, width, height } = this.getDisplay().bounds;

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
      focusable: this.isLinuxWayland ? true : false,
      backgroundColor: '#00000000',
      show: false,
      webPreferences: {
        preload: path.resolve(this.preloadPath),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    attachNavigationGuards(win, this.isDev);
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

    this.loadOverlayUrl(win);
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
            win.webContents.send('pokopuff:nudge-frame');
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
      win.setIgnoreMouseEvents(ignore);
    } catch {
      // ignore
    }
  }

  private revealWindow(win: BrowserWindow): void {
    this.syncBounds();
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
    if (enabled && this.enabled && (this.isLayerShellActive() || (this.win && !this.win.isDestroyed()))) {
      return;
    }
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
        if (this.offscreenWin && !this.offscreenWin.isDestroyed() && this.active) {
          this.offscreenWin.webContents.startPainting();
          this.offscreenWin.webContents.invalidate();
        }
      }
      return;
    }
    this.applyInteractive(interactive);
  }

  private applyInteractive(interactive: boolean): void {
    const win = this.getPrimaryWindow();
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
      win.webContents.send('pokopuff:nudge-frame');
    }

    if (!interactive) {
      this.scheduleClickThroughReassert(win);
    }
  }

  syncBounds(): void {
    const display = this.getDisplay();
    const { x, y, width, height } = display.bounds;
    if (this.dragWin && !this.dragWin.isDestroyed()) {
      this.dragWin.setBounds({ x, y, width, height });
    }
    if (this.win && !this.win.isDestroyed()) {
      this.win.setBounds({ x, y, width, height });
    }
    if (this.offscreenWin && !this.offscreenWin.isDestroyed()) {
      const targetW = this.layerConfiguredSize?.width ?? width;
      const targetH = this.layerConfiguredSize?.height ?? height;
      const desiredDpr = computeOffscreenDpr({ width: targetW, height: targetH }, display.scaleFactor, this.lowPowerMode);
      if (Math.abs(desiredDpr - this.currentDpr) > 0.05) {
        this.recreateOffscreenWindow(targetW, targetH);
      } else {
        try {
          this.offscreenWin.webContents.send('pokopuff:overlay-screen-size', {
            width: targetW,
            height: targetH,
          });
        } catch {
          // ignore
        }
      }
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

export class OverlayController {
  private hosts = new Map<string, DisplayOverlayHost>();
  private enabled = false;
  private interactive = false;
  private lowPowerMode = true;

  constructor(
    private preloadPath: string,
    private loadTarget: () => string,
    private isDev: boolean
  ) {}

  private getNeededMonitorIds(state?: PokopuffState): Set<string> {
    const ids = new Set<string>(['primary']);
    if (!state) return ids;
    const connected = new Set(screen.getAllDisplays().map((d) => String(d.id)));
    const primaryId = String(screen.getPrimaryDisplay().id);
    for (const inst of state.instances) {
      if (!inst.enabled) continue;
      if (inst.monitorId && inst.monitorId !== 'primary' && inst.monitorId !== primaryId && connected.has(inst.monitorId)) {
        ids.add(inst.monitorId);
      }
    }
    return ids;
  }

  private ensureHost(monitorId: string): DisplayOverlayHost {
    let host = this.hosts.get(monitorId);
    if (!host) {
      host = new DisplayOverlayHost(monitorId, this.preloadPath, this.loadTarget, this.isDev);
      host.setLowPowerMode(this.lowPowerMode);
      host.setInteractive(this.interactive);
      if (this.enabled) {
        host.setEnabled(true);
      }
      this.hosts.set(monitorId, host);
    }
    return host;
  }

  syncDisplays(state?: PokopuffState): void {
    if (!this.enabled) {
      for (const host of this.hosts.values()) {
        host.syncBounds();
      }
      return;
    }

    const needed = this.getNeededMonitorIds(state);
    for (const [id, host] of Array.from(this.hosts.entries())) {
      if (!needed.has(id)) {
        host.destroy();
        this.hosts.delete(id);
      } else {
        host.syncBounds();
      }
    }
    for (const id of needed) {
      if (!this.hosts.has(id)) {
        this.ensureHost(id);
      }
    }
  }

  syncBoundsToPrimary(): void {
    this.syncDisplays();
  }

  isLayerShellActive(): boolean {
    for (const host of this.hosts.values()) {
      if (host.isLayerShellActive()) return true;
    }
    return false;
  }

  setLowPowerMode(lowPower: boolean): void {
    this.lowPowerMode = lowPower;
    for (const host of this.hosts.values()) {
      host.setLowPowerMode(lowPower);
    }
  }

  getWindows(): BrowserWindow[] {
    const out: BrowserWindow[] = [];
    for (const host of this.hosts.values()) {
      for (const w of host.getWindows()) {
        if (!out.includes(w)) out.push(w);
      }
    }
    return out;
  }

  getWindowEntries(): Array<{ win: BrowserWindow; monitorId: string; display: Display }> {
    const out: Array<{ win: BrowserWindow; monitorId: string; display: Display }> = [];
    for (const host of this.hosts.values()) {
      out.push(...host.getWindowEntries());
    }
    return out;
  }

  getWindow(): BrowserWindow | null {
    const primary = this.hosts.get('primary')?.getPrimaryWindow();
    if (primary) return primary;
    for (const host of this.hosts.values()) {
      const w = host.getPrimaryWindow();
      if (w) return w;
    }
    return null;
  }

  setHitRects(sender: Electron.WebContents, rects: string): void {
    for (const host of this.hosts.values()) {
      if (host.ownsWebContents(sender)) {
        host.setHitRects(sender, rects);
        return;
      }
    }
  }

  setPaintRects(sender: Electron.WebContents, rects: string): void {
    for (const host of this.hosts.values()) {
      if (host.ownsWebContents(sender)) {
        host.setPaintRects(sender, rects);
        return;
      }
    }
  }

  setAtlasLayout(sender: Electron.WebContents, layout: OverlayAtlasLayout): void {
    for (const host of this.hosts.values()) {
      if (host.ownsWebContents(sender)) {
        host.setAtlasLayout(sender, layout);
        return;
      }
    }
  }

  setWindowActive(sender: Electron.WebContents, active: boolean): void {
    for (const host of this.hosts.values()) {
      if (host.ownsWebContents(sender)) {
        host.setActive(sender, active);
        return;
      }
    }
  }

  setEnabled(enabled: boolean, state?: PokopuffState): void {
    this.enabled = enabled;
    if (enabled) {
      this.syncDisplays(state);
      for (const host of this.hosts.values()) {
        host.setEnabled(true);
      }
    } else {
      this.destroy();
    }
  }

  setInteractive(interactive: boolean): void {
    this.interactive = interactive;
    for (const host of this.hosts.values()) {
      host.setInteractive(interactive);
    }
  }

  destroy(): void {
    this.enabled = false;
    for (const host of this.hosts.values()) {
      host.destroy();
    }
    this.hosts.clear();
  }
}
