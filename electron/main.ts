import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  dialog,
  globalShortcut,
  ipcMain,
  protocol,
  safeStorage,
  screen,
} from 'electron';
import type {
  AppSettings,
  CompanionAsset,
  DodgeCursorMode,
  Fal3dRequest,
  FalCutoutRequest,
  FalJobProgress,
  FalVideoRequest,
  OverlayAtlasLayout,
  PokopuffState,
  ScreenCorner,
  StageInstance,
  UploadedLocalFile,
} from '../src/shared/types';
import { computeCornerInstances, computeHopInstances } from '../src/shared/placement';
import { LibraryService, POKOPUFF_ASSET_SCHEME } from './services/library';
import { PokopuffStore, type SecretCodec } from './services/store';
import { FalService } from './services/fal';
import {
  OverlayController,
  cleanupStaleLayerShmFiles,
  getGlobalCursorPoint,
  getPlatformInfo,
  resolveLinuxAutostartExec,
} from './platform/overlay';
import { createPokopuffTrayImage, createPokopuffWindowIcon } from './platform/trayIcon';

app.setName('Pokopuff');

// Register custom scheme BEFORE app ready so video streaming & Range requests work cleanly.
protocol.registerSchemesAsPrivileged([
  {
    scheme: POKOPUFF_ASSET_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-transparent-visuals');
  if (
    !app.commandLine.hasSwitch('ozone-platform') &&
    !app.commandLine.hasSwitch('ozone-platform-hint')
  ) {
    app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
  }
}

const isDev = Boolean(process.env.POKOPUFF_DEV_URL);
const devBaseUrl = process.env.POKOPUFF_DEV_URL || 'http://localhost:5173';
const preloadPath = path.join(__dirname, 'preload.js');
const rendererDist = path.join(__dirname, '../../dist');
const startHiddenArg =
  process.argv.includes('--background') || process.argv.includes('--tray');

let store: PokopuffStore;
let library: LibraryService;
let falService: FalService;
let overlay: OverlayController;
let studioWin: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let lastTrayKey = '';
let cursorTimer: NodeJS.Timeout | null = null;
let cursorPollInFlight = false;
const lastCursorByWin = new Map<number, { x: number; y: number; inside: boolean }>();
let lastCursorNorm: { x: number; y: number } | null = null;
let shortcutsRegistered = { toggleMove: false, hopPets: false };

const SHORTCUT_TOGGLE_MOVE = 'CommandOrControl+Alt+M';
const SHORTCUT_HOP_PETS = 'CommandOrControl+Alt+H';

function createSafeStorageCodec(): SecretCodec {
  return {
    encrypt: (plain: string) => {
      try {
        if (!plain) return null;
        if (!safeStorage.isEncryptionAvailable()) return null;
        return safeStorage.encryptString(plain).toString('base64');
      } catch {
        return null;
      }
    },
    decrypt: (cipher: string) => {
      try {
        if (!cipher) return null;
        if (!safeStorage.isEncryptionAvailable()) return null;
        return safeStorage.decryptString(Buffer.from(cipher, 'base64'));
      } catch {
        return null;
      }
    },
  };
}

function broadcastPlatformInfo(): void {
  const info = getPlatformInfo({
    shortcutsRegistered,
    layerShellActive: overlay?.isLayerShellActive(),
  });
  if (studioWin && !studioWin.isDestroyed()) {
    studioWin.webContents.send('pokopuff:platform-info-updated', info);
  }
}

function syncCursorPolling(state: PokopuffState): void {
  const needsCursor =
    state.settings.overlayEnabled &&
    !state.settings.overlayInteractive &&
    (state.settings.dodgeCursorMode !== 'off' ||
      state.instances.some((inst) => inst.enabled && inst.behavior === 'cursor_buddy'));

  if (!needsCursor) {
    if (cursorTimer) {
      clearInterval(cursorTimer);
      cursorTimer = null;
    }
    cursorPollInFlight = false;
    lastCursorByWin.clear();
    return;
  }

  if (cursorTimer) return;

  cursorTimer = setInterval(() => {
    if (cursorPollInFlight) return;
    const entries = overlay?.getWindowEntries() ?? [];
    if (entries.length === 0) return;
    cursorPollInFlight = true;

    void getGlobalCursorPoint()
      .then((pt) => {
        if (!pt) return;
        const primaryBounds = screen.getPrimaryDisplay().bounds;
        const primaryInside =
          pt.x >= primaryBounds.x &&
          pt.x <= primaryBounds.x + primaryBounds.width &&
          pt.y >= primaryBounds.y &&
          pt.y <= primaryBounds.y + primaryBounds.height;
        lastCursorNorm = primaryInside
          ? {
              x: Math.round(Math.max(0, Math.min(1, (pt.x - primaryBounds.x) / Math.max(1, primaryBounds.width))) * 1000) / 1000,
              y: Math.round(Math.max(0, Math.min(1, (pt.y - primaryBounds.y) / Math.max(1, primaryBounds.height))) * 1000) / 1000,
            }
          : null;

        const aliveIds = new Set<number>();
        for (const { win, display } of entries) {
          if (win.isDestroyed()) continue;
          const wid = win.id;
          aliveIds.add(wid);
          const { x, y, width, height } = display.bounds;
          const inside = pt.x >= x && pt.x <= x + width && pt.y >= y && pt.y <= y + height;
          const nx = Math.max(0, Math.min(1, (pt.x - x) / Math.max(1, width)));
          const ny = Math.max(0, Math.min(1, (pt.y - y) / Math.max(1, height)));
          const rx = Math.round(nx * 1000) / 1000;
          const ry = Math.round(ny * 1000) / 1000;

          const prev = lastCursorByWin.get(wid);
          if (prev && prev.x === rx && prev.y === ry && prev.inside === inside) {
            continue;
          }
          const payload = { x: rx, y: ry, inside };
          lastCursorByWin.set(wid, payload);
          win.webContents.send('pokopuff:cursor-point', payload);
        }
        for (const id of Array.from(lastCursorByWin.keys())) {
          if (!aliveIds.has(id)) lastCursorByWin.delete(id);
        }
      })
      .finally(() => {
        cursorPollInFlight = false;
      });
  }, 90);
}

function toggleOverlayInteractive(): PokopuffState {
  const cur = store.getState();
  const nextInteractive = !cur.settings.overlayInteractive;
  const next = store.updateSettings({
    overlayInteractive: nextInteractive,
    ...(nextInteractive ? { overlayEnabled: true } : {}),
  });
  if (nextInteractive) overlay.setEnabled(true, next);
  overlay.setInteractive(nextInteractive);
  broadcastState(next);
  broadcastPlatformInfo();
  return next;
}

function toggleOverlayEnabled(): PokopuffState {
  const cur = store.getState();
  const nextEnabled = !cur.settings.overlayEnabled;
  const next = store.updateSettings({
    overlayEnabled: nextEnabled,
    ...(nextEnabled ? {} : { overlayInteractive: false }),
  });
  overlay.setEnabled(nextEnabled, next);
  if (!nextEnabled) overlay.setInteractive(false);
  broadcastState(next);
  broadcastPlatformInfo();
  return next;
}

function hopPetsOutOfWay(instanceId?: string): PokopuffState {
  const cur = store.getState();
  const nextInstances = computeHopInstances(cur.instances, instanceId, lastCursorNorm);
  const next = store.saveState({ instances: nextInstances });
  broadcastState(next);
  return next;
}

function movePetsToCorner(corner: ScreenCorner, instanceId?: string): PokopuffState {
  const cur = store.getState();
  const nextInstances = computeCornerInstances(cur.instances, corner, instanceId);
  const next = store.saveState({ instances: nextInstances });
  broadcastState(next);
  return next;
}

function syncGlobalShortcuts(enabled: boolean): void {
  try {
    globalShortcut.unregisterAll();
  } catch {
    // ignore
  }
  shortcutsRegistered = { toggleMove: false, hopPets: false };
  if (!enabled) return;

  try {
    shortcutsRegistered.toggleMove = globalShortcut.register(SHORTCUT_TOGGLE_MOVE, () => {
      toggleOverlayInteractive();
    });
  } catch {
    shortcutsRegistered.toggleMove = false;
  }

  try {
    shortcutsRegistered.hopPets = globalShortcut.register(SHORTCUT_HOP_PETS, () => {
      if (store.getState().instances.some((i) => i.enabled)) {
        hopPetsOutOfWay();
      }
    });
  } catch {
    shortcutsRegistered.hopPets = false;
  }
}

function syncLinuxAutostart(enabled: boolean): void {
  if (process.platform !== 'linux') return;
  try {
    const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
    const autostartDir = path.join(configHome, 'autostart');
    const desktopFile = path.join(autostartDir, 'pokopuff.desktop');

    if (!enabled) {
      if (fs.existsSync(desktopFile)) {
        fs.unlinkSync(desktopFile);
      }
      return;
    }

    fs.mkdirSync(autostartDir, { recursive: true });
    const execLine = resolveLinuxAutostartExec(
      process.execPath,
      app.getAppPath(),
      app.isPackaged,
      process.env.APPIMAGE
    );
    const content = [
      '[Desktop Entry]',
      'Type=Application',
      'Name=Pokopuff',
      'Comment=Lightweight desktop companion overlay',
      `Exec=${execLine}`,
      'Icon=pokopuff',
      'Terminal=false',
      'X-GNOME-Autostart-enabled=true',
      '',
    ].join('\n');
    fs.writeFileSync(desktopFile, content, 'utf-8');
  } catch {
    // ignore environments where autostart dir is read-only
  }
}

function broadcastState(state: PokopuffState): void {
  const candidates = [studioWin, ...(overlay?.getWindows() ?? [])];
  const seen = new Set<BrowserWindow>();
  for (const w of candidates) {
    if (w && !w.isDestroyed() && !seen.has(w)) {
      seen.add(w);
      w.webContents.send('pokopuff:state-updated', state);
    }
  }
  overlay?.syncDisplays(state);
  updateTrayMenu(state);
  syncCursorPolling(state);
}

function broadcastFalProgress(progress: FalJobProgress): void {
  if (studioWin && !studioWin.isDestroyed()) {
    studioWin.webContents.send('pokopuff:fal-progress', progress);
  }
}

function broadcastSummon(instanceId: string, durationSeconds = 8): void {
  const untilMs = Date.now() + Math.max(2, durationSeconds) * 1000;
  const candidates = [studioWin, ...(overlay?.getWindows() ?? [])];
  const seen = new Set<BrowserWindow>();
  for (const w of candidates) {
    if (w && !w.isDestroyed() && !seen.has(w)) {
      seen.add(w);
      w.webContents.send('pokopuff:summon', { instanceId, untilMs });
    }
  }
}

function registerAssetProtocol(): void {
  protocol.handle(POKOPUFF_ASSET_SCHEME, async (request) => {
    const filePath = library.resolveAssetPath(request.url);
    if (!filePath) {
      return new Response('Asset not found', { status: 404 });
    }

    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(filePath);
    } catch {
      return new Response('Asset not found', { status: 404 });
    }

    const total = stat.size;
    const mimeType = library.getMimeType(filePath);
    const rangeHeader = request.headers.get('range');

    if (rangeHeader) {
      const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
        if (total === 0 || Number.isNaN(start) || start >= total || end < start) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${total}` },
          });
        }
        const chunkSize = end - start + 1;
        const stream = fs.createReadStream(filePath, { start, end });
        const webStream = Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
        return new Response(webStream, {
          status: 206,
          headers: {
            'Content-Type': mimeType,
            'Content-Length': String(chunkSize),
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=31536000',
          },
        });
      }
    }

    const stream = fs.createReadStream(filePath);
    const webStream = Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
    return new Response(webStream, {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=31536000',
      },
    });
  });
}

function updateTrayMenu(state: PokopuffState, force = false): void {
  if (!tray) return;
  const key = `${state.settings.overlayEnabled}:${state.settings.overlayInteractive}:${state.settings.lowPowerMode}:${state.settings.dodgeCursorMode}:${state.settings.globalShortcuts}:${shortcutsRegistered.toggleMove}:${shortcutsRegistered.hopPets}`;
  if (!force && key === lastTrayKey) return;
  lastTrayKey = key;

  const setDodgeMode = (mode: DodgeCursorMode) => {
    const next = store.updateSettings({ dodgeCursorMode: mode });
    broadcastState(next);
  };

  const menu = Menu.buildFromTemplate([
    {
      label: 'Open Pokopuff Studio',
      click: () => {
        showStudioWindow();
      },
    },
    { type: 'separator' },
    {
      label: 'Live Desktop Overlay (Click-Through)',
      type: 'checkbox',
      checked: state.settings.overlayEnabled,
      click: (item) => {
        const next = store.updateSettings({
          overlayEnabled: item.checked,
          ...(item.checked ? {} : { overlayInteractive: false }),
        });
        overlay.setEnabled(item.checked, next);
        if (!item.checked) overlay.setInteractive(false);
        broadcastState(next);
        broadcastPlatformInfo();
      },
    },
    {
      label: shortcutsRegistered.toggleMove
        ? 'Move / Drag Pets on Screen (Ctrl+Alt+M)'
        : 'Move / Drag Pets on Screen',
      type: 'checkbox',
      checked: state.settings.overlayInteractive,
      click: (item) => {
        const next = store.updateSettings({
          overlayInteractive: item.checked,
          ...(item.checked ? { overlayEnabled: true } : {}),
        });
        if (item.checked) overlay.setEnabled(true, next);
        overlay.setInteractive(item.checked);
        broadcastState(next);
        broadcastPlatformInfo();
      },
    },
    {
      label: shortcutsRegistered.hopPets
        ? 'Move Pets Out of Way (Other Side) (Ctrl+Alt+H)'
        : 'Move Pets Out of Way (Other Side)',
      click: () => {
        hopPetsOutOfWay();
      },
    },
    {
      label: 'Dodge Mouse Cursor',
      submenu: [
        {
          label: 'Step Aside & Ghost',
          type: 'radio',
          checked: state.settings.dodgeCursorMode === 'dodge',
          click: () => setDodgeMode('dodge'),
        },
        {
          label: 'Fade Translucent',
          type: 'radio',
          checked: state.settings.dodgeCursorMode === 'ghost',
          click: () => setDodgeMode('ghost'),
        },
        {
          label: 'Off (Stay Put)',
          type: 'radio',
          checked: state.settings.dodgeCursorMode === 'off',
          click: () => setDodgeMode('off'),
        },
      ],
    },
    {
      label: 'Eco Mode (24 FPS / Low Power)',
      type: 'checkbox',
      checked: state.settings.lowPowerMode,
      click: (item) => {
        const next = store.updateSettings({ lowPowerMode: item.checked });
        overlay.setLowPowerMode(item.checked);
        broadcastState(next);
      },
    },
    { type: 'separator' },
    {
      label: 'Quit Pokopuff',
      click: () => {
        isQuitting = true;
        overlay?.destroy();
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createStudioWindow(): BrowserWindow {
  const win = new BrowserWindow({
    title: 'Pokopuff Studio',
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 660,
    icon: createPokopuffWindowIcon(),
    backgroundColor: '#F6F3EC',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.resolve(preloadPath),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: true,
    },
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (isDev && url.startsWith(devBaseUrl)) return;
    if (url.startsWith('file://')) return;
    event.preventDefault();
  });

  win.on('closed', () => {
    studioWin = null;
    if (!isQuitting && !overlay?.getWindow()) {
      isQuitting = true;
      app.quit();
    }
  });

  if (isDev) {
    void win.loadURL(`${devBaseUrl}/index.html`);
  } else {
    void win.loadFile(path.join(rendererDist, 'index.html'));
  }

  studioWin = win;
  return win;
}

function showStudioWindow(): void {
  if (!studioWin || studioWin.isDestroyed()) {
    createStudioWindow();
  } else {
    if (studioWin.isMinimized()) studioWin.restore();
    studioWin.show();
    studioWin.focus();
  }
}

function registerIpc(): void {
  ipcMain.handle('pokopuff:get-state', () => store.getState());

  ipcMain.on('pokopuff:overlay-hit-rects', (e, rects: string) => {
    overlay?.setHitRects(e.sender, rects);
  });

  ipcMain.on('pokopuff:overlay-paint-rects', (e, rects: string) => {
    overlay?.setPaintRects(e.sender, rects);
  });

  ipcMain.on('pokopuff:overlay-atlas-layout', (e, layout: OverlayAtlasLayout) => {
    overlay?.setAtlasLayout(e.sender, layout);
  });

  ipcMain.on('pokopuff:overlay-active', (e, active: boolean) => {
    overlay?.setWindowActive(e.sender, Boolean(active));
  });

  ipcMain.handle('pokopuff:save-state', (_e, partial: Partial<PokopuffState>) => {
    const next = store.saveState(partial);
    overlay.setEnabled(next.settings.overlayEnabled, next);
    overlay.setInteractive(next.settings.overlayInteractive);
    broadcastState(next);
    broadcastPlatformInfo();
    return next;
  });

  ipcMain.handle('pokopuff:update-settings', (_e, partial: Partial<AppSettings>) => {
    const next = store.updateSettings(partial);
    if (partial.overlayEnabled !== undefined) {
      overlay.setEnabled(next.settings.overlayEnabled, next);
    }
    if (partial.overlayInteractive !== undefined) {
      overlay.setInteractive(next.settings.overlayInteractive);
    }
    if (partial.lowPowerMode !== undefined) {
      overlay.setLowPowerMode(next.settings.lowPowerMode);
    }
    if (partial.globalShortcuts !== undefined) {
      syncGlobalShortcuts(next.settings.globalShortcuts);
    }
    if (partial.launchOnLogin !== undefined) {
      if (process.platform === 'linux') {
        syncLinuxAutostart(next.settings.launchOnLogin);
      } else {
        try {
          app.setLoginItemSettings({
            openAtLogin: next.settings.launchOnLogin,
            args: ['--background'],
          });
        } catch {
          // ignore unsupported platforms
        }
      }
    }
    broadcastState(next);
    if (partial.overlayEnabled !== undefined || partial.globalShortcuts !== undefined) {
      broadcastPlatformInfo();
    }
    return next;
  });

  ipcMain.handle('pokopuff:add-companion', (_e, companion: CompanionAsset, autoStage = true) => {
    const next = store.addCompanion(companion, autoStage);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('pokopuff:update-companion', (_e, companion: CompanionAsset) => {
    const next = store.updateCompanion(companion);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('pokopuff:delete-companion', (_e, companionId: string) => {
    const { state, removedAssetUrls } = store.deleteCompanion(companionId);
    const stillUsed = new Set<string>();
    for (const c of state.companions) {
      if (c.assetUrl) stillUsed.add(c.assetUrl);
      if (c.sourceImageUrl) stillUsed.add(c.sourceImageUrl);
      if (c.thumbnailUrl) stillUsed.add(c.thumbnailUrl);
    }
    library.removeIfUnused(removedAssetUrls, stillUsed);
    broadcastState(state);
    return state;
  });

  ipcMain.handle('pokopuff:upsert-instance', (_e, instance: StageInstance) => {
    const next = store.upsertInstance(instance);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('pokopuff:delete-instance', (_e, instanceId: string) => {
    const next = store.deleteInstance(instanceId);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('pokopuff:summon-instance', (_e, instanceId: string, durationSeconds = 8) => {
    const cur = store.getState();
    if (!cur.settings.overlayEnabled) {
      const next = store.updateSettings({ overlayEnabled: true });
      overlay.setEnabled(true, next);
      broadcastState(next);
      broadcastPlatformInfo();
    }
    broadcastSummon(instanceId, durationSeconds);
  });

  ipcMain.handle('pokopuff:set-overlay-enabled', (_e, enabled: boolean) => {
    const next = store.updateSettings({
      overlayEnabled: enabled,
      ...(enabled ? {} : { overlayInteractive: false }),
    });
    overlay.setEnabled(enabled, next);
    if (!enabled) overlay.setInteractive(false);
    broadcastState(next);
    broadcastPlatformInfo();
    return next;
  });

  ipcMain.handle('pokopuff:set-overlay-interactive', (_e, interactive: boolean) => {
    const next = store.updateSettings({
      overlayInteractive: interactive,
      ...(interactive ? { overlayEnabled: true } : {}),
    });
    if (interactive) overlay.setEnabled(true, next);
    overlay.setInteractive(interactive);
    broadcastState(next);
    broadcastPlatformInfo();
    return next;
  });

  ipcMain.handle('pokopuff:hop-pets', (_e, instanceId?: string) => hopPetsOutOfWay(instanceId));

  ipcMain.handle('pokopuff:move-pets-to-corner', (_e, corner: ScreenCorner, instanceId?: string) =>
    movePetsToCorner(corner, instanceId)
  );

  ipcMain.handle('pokopuff:hide-to-background', () => {
    const next = store.updateSettings({
      overlayEnabled: true,
      overlayInteractive: false,
    });
    overlay.setEnabled(true, next);
    overlay.setInteractive(false);
    broadcastState(next);

    if (studioWin && !studioWin.isDestroyed()) {
      studioWin.close();
    }
  });

  ipcMain.handle('pokopuff:open-studio', () => {
    showStudioWindow();
  });

  ipcMain.handle('pokopuff:quit-app', () => {
    isQuitting = true;
    overlay?.destroy();
    app.quit();
  });

  ipcMain.handle('pokopuff:get-platform-info', () =>
    getPlatformInfo({
      shortcutsRegistered,
      layerShellActive: overlay?.isLayerShellActive(),
    })
  );

  ipcMain.handle('pokopuff:save-data-url', (_e, dataUrl: string, baseName: string, ext: string) => {
    return library.saveDataUrl(dataUrl, baseName, ext || '.png');
  });

  ipcMain.handle('pokopuff:import-files-dialog', async (_e, kind: 'image' | 'asset') => {
    const filters =
      kind === 'image'
        ? [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]
        : [
            {
              name: 'Companion Assets',
              extensions: ['glb', 'gltf', 'webm', 'mp4', 'mov', 'gif', 'png', 'jpg', 'jpeg', 'webp'],
            },
          ];

    const res = await dialog.showOpenDialog(studioWin ?? undefined!, {
      properties: ['openFile', 'multiSelections'],
      filters,
    });

    if (res.canceled || !res.filePaths.length) return [];
    return res.filePaths.map((fp) => library.copyFromDisk(fp));
  });

  ipcMain.handle(
    'pokopuff:import-file-buffers',
    (_e, files: Array<{ name: string; bytes: Uint8Array; mimeType: string }>) => {
      const results: UploadedLocalFile[] = [];
      for (const f of files) {
        const ext = path.extname(f.name) || '.png';
        const baseName = path.basename(f.name, ext);
        results.push(library.saveBuffer(Buffer.from(f.bytes), baseName, ext, f.mimeType || undefined));
      }
      return results;
    }
  );

  ipcMain.handle('pokopuff:cleanup-unused-assets', (_e, assetUrls: string[]) => {
    if (!Array.isArray(assetUrls) || assetUrls.length === 0) return;
    const stillUsed = new Set<string>();
    for (const c of store.getState().companions) {
      if (c.assetUrl) stillUsed.add(c.assetUrl);
      if (c.sourceImageUrl) stillUsed.add(c.sourceImageUrl);
      if (c.thumbnailUrl) stillUsed.add(c.thumbnailUrl);
    }
    library.removeIfUnused(assetUrls, stillUsed);
  });

  ipcMain.handle('pokopuff:test-fal-key', (_e, apiKey?: string) => falService.testKey(apiKey));

  ipcMain.handle('pokopuff:run-fal-cutout', (_e, req: FalCutoutRequest, jobId: string) =>
    falService.runCutoutPipeline(req, jobId, broadcastFalProgress)
  );

  ipcMain.handle('pokopuff:run-fal-video', (_e, req: FalVideoRequest, jobId: string) =>
    falService.runVideoAnimationPipeline(req, jobId, broadcastFalProgress)
  );

  ipcMain.handle('pokopuff:run-fal-3d', (_e, req: Fal3dRequest, jobId: string) =>
    falService.run3dGenerationPipeline(req, jobId, broadcastFalProgress)
  );

  ipcMain.handle('pokopuff:cancel-fal-job', (_e, jobId: string) => {
    falService.cancelJob(jobId);
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (argv.includes('--move') || argv.includes('--drag') || argv.includes('--toggle-move')) {
      if (store && overlay) toggleOverlayInteractive();
      return;
    }
    if (argv.includes('--hop') || argv.includes('--dodge') || argv.includes('--nudge')) {
      if (store && overlay) hopPetsOutOfWay();
      return;
    }
    if (argv.includes('--toggle') || argv.includes('--toggle-overlay')) {
      if (store && overlay) toggleOverlayEnabled();
      return;
    }
    const invokedHidden = argv.includes('--background') || argv.includes('--tray');
    if (!invokedHidden) {
      showStudioWindow();
    }
  });

  app.whenReady().then(() => {
    const userData = app.getPath('userData');
    store = new PokopuffStore(userData, createSafeStorageCodec());
    library = new LibraryService(userData);
    falService = new FalService(library, () => store.getEffectiveFalKey());

    registerAssetProtocol();

    overlay = new OverlayController(
      preloadPath,
      () => (isDev ? `${devBaseUrl}/overlay.html` : path.join(rendererDist, 'overlay.html')),
      isDev
    );
    cleanupStaleLayerShmFiles();

    registerIpc();

    const state = store.getState();

    try {
      tray = new Tray(createPokopuffTrayImage());
      tray.setToolTip('Pokopuff — Desktop Companion');
      tray.on('click', () => showStudioWindow());
      tray.on('double-click', () => showStudioWindow());
      updateTrayMenu(state, true);
    } catch {
      tray = null;
    }

    const openStudio = (!startHiddenArg && !state.settings.startInBackground) || !tray;
    let initialState = state;
    overlay.setLowPowerMode(initialState.settings.lowPowerMode);
    if (openStudio) {
      // Preserve user's live overlay preference when opening Studio; only reset drag mode.
      if (state.settings.overlayInteractive) {
        initialState = store.updateSettings({ overlayInteractive: false });
      }
      if (initialState.settings.overlayEnabled) {
        overlay.setEnabled(true, initialState);
        overlay.setInteractive(false);
      }
      createStudioWindow();
    } else {
      if (!state.settings.overlayEnabled || state.settings.overlayInteractive) {
        initialState = store.updateSettings({
          overlayEnabled: true,
          overlayInteractive: false,
        });
      }
      overlay.setEnabled(true, initialState);
      overlay.setInteractive(false);
    }
    syncGlobalShortcuts(initialState.settings.globalShortcuts);
    updateTrayMenu(initialState, true);
    syncCursorPolling(initialState);

    const onDisplayChange = () => {
      overlay.syncDisplays(store.getState());
      broadcastPlatformInfo();
    };
    screen.on('display-metrics-changed', onDisplayChange);
    screen.on('display-added', onDisplayChange);
    screen.on('display-removed', onDisplayChange);

    app.on('before-quit', () => {
      isQuitting = true;
      if (cursorTimer) {
        clearInterval(cursorTimer);
        cursorTimer = null;
      }
      overlay?.destroy();
    });

    app.on('will-quit', () => {
      try {
        globalShortcut.unregisterAll();
      } catch {
        // ignore
      }
    });

    app.on('activate', () => {
      showStudioWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (isQuitting) {
      app.quit();
      return;
    }
    if (!tray && !overlay?.getWindow()) {
      app.quit();
    }
  });
}
