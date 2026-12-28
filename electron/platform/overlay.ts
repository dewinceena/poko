import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { BrowserWindow, screen } from 'electron';
import type { MonitorInfo, PlatformInfo } from '../../src/shared/types';

export interface ParsedHyprlandVersion {
  major: number;
  minor: number;
  patch: number;
}

const OVERLAY_TITLE = 'Poko Overlay';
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
      'windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_focus true, move 0 0, size 100% 100%, match:title ^(Poko Overlay)$',
      'windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, move 0 0, size 100% 100%, match:title ^(Poko Overlay \\(Drag\\))$',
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
    'windowrulev2 = nofocus, title:^(Poko Overlay)$',
    'windowrulev2 = move 0 0, title:^(Poko Overlay)$',
    'windowrulev2 = size 100% 100%, title:^(Poko Overlay)$',
  ].join('\n');
}

export function buildHyprlandBatchCommands(modern = true): string {
  if (modern) {
    const lockedRule =
      'keyword windowrule float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_focus true, move 0 0, size 100% 100%, match:title ^(Poko Overlay)$';
    const dragRule =
      'keyword windowrule float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, move 0 0, size 100% 100%, match:title ^(Poko Overlay \\(Drag\\))$';
    return `${lockedRule}; ${dragRule}`;
  }

  return [
    'keyword windowrulev2 float, title:^(Poko Overlay)$',
    'keyword windowrulev2 pin, title:^(Poko Overlay)$',
    'keyword windowrulev2 noborder, title:^(Poko Overlay)$',
    'keyword windowrulev2 noshadow, title:^(Poko Overlay)$',
    'keyword windowrulev2 noblur, title:^(Poko Overlay)$',
    'keyword windowrulev2 noanim, title:^(Poko Overlay)$',
    'keyword windowrulev2 nofocus, title:^(Poko Overlay)$',
    'keyword windowrulev2 move 0 0, title:^(Poko Overlay)$',
    'keyword windowrulev2 size 100% 100%, title:^(Poko Overlay)$',
  ].join('; ');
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

export function getPlatformInfo(): PlatformInfo {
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
    hyprlandVersion: versionInfo.raw,
    hyprlandRulesApplied: isHyprland ? hyprlandRulesApplied : undefined,
    hasEnvFalKey: Boolean(process.env.FAL_KEY && process.env.FAL_KEY.trim().length > 0),
  };
}

export class OverlayController {
  private win: BrowserWindow | null = null;
  private interactive = false;
  private loaded = false;
  private pendingShow = false;
  private readonly isLinuxWayland =
    process.platform === 'linux' && Boolean(process.env.WAYLAND_DISPLAY);

  constructor(
    private preloadPath: string,
    private loadTarget: () => string,
    private isDev: boolean
  ) {}

  getWindow(): BrowserWindow | null {
    if (this.win && !this.win.isDestroyed()) return this.win;
    return null;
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

    win.on('closed', () => {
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

  private revealWindow(win: BrowserWindow): void {
    this.syncBoundsToPrimary();
    if (this.isLinuxWayland) {
      win.show();
    } else {
      win.showInactive();
    }
  }

  setEnabled(enabled: boolean): void {
    if (enabled) {
      const win = this.ensureCreated();
      if (this.loaded) {
        this.pendingShow = false;
        this.revealWindow(win);
        this.applyInteractive(this.interactive);
      } else {
        this.pendingShow = true;
      }
    } else {
      // Destroy completely when disabled to free renderer RAM & WebGL contexts.
      this.pendingShow = false;
      this.destroy();
    }
  }

  setInteractive(interactive: boolean): void {
    this.interactive = interactive;
    this.applyInteractive(interactive);
  }

  private applyInteractive(interactive: boolean): void {
    const win = this.getWindow();
    if (!win) return;

    try {
      win.setTitle(interactive ? OVERLAY_DRAG_TITLE : OVERLAY_TITLE);
    } catch {
      // ignore
    }

    try {
      if (process.platform === 'linux') {
        // `{ forward: true }` is unsupported on Linux/Wayland and breaks click-through.
        win.setIgnoreMouseEvents(!interactive);
      } else {
        win.setIgnoreMouseEvents(!interactive, { forward: true });
      }
    } catch {
      try {
        win.setIgnoreMouseEvents(!interactive);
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
      // Wayland commits updated input regions on the next frame; nudge a repaint.
      win.webContents.send('poko:nudge-frame');
    }
  }

  syncBoundsToPrimary(): void {
    const win = this.getWindow();
    if (!win) return;
    const { x, y, width, height } = screen.getPrimaryDisplay().bounds;
    win.setBounds({ x, y, width, height });
  }

  destroy(): void {
    const win = this.getWindow();
    if (win) {
      win.destroy();
      this.win = null;
      this.loaded = false;
      this.pendingShow = false;
    }
  }
}
