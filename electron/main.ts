import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  dialog,
  ipcMain,
  protocol,
  screen,
} from 'electron';
import type {
  AppSettings,
  CompanionAsset,
  Fal3dRequest,
  FalCutoutRequest,
  FalJobProgress,
  FalVideoRequest,
  PokoState,
  StageInstance,
  UploadedLocalFile,
} from '../src/shared/types';
import { LibraryService, POKO_ASSET_SCHEME } from './services/library';
import { PokoStore } from './services/store';
import { FalService } from './services/fal';
import {
  OverlayController,
  getPlatformInfo,
  resolveLinuxAutostartExec,
} from './platform/overlay';
import { createPokoTrayImage, createPokoWindowIcon } from './platform/trayIcon';

app.setName('Poko');

// Register custom scheme BEFORE app ready so video streaming & Range requests work cleanly.
protocol.registerSchemesAsPrivileged([
  {
    scheme: POKO_ASSET_SCHEME,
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

const isDev = Boolean(process.env.POKO_DEV_URL);
const devBaseUrl = process.env.POKO_DEV_URL || 'http://localhost:5173';
const preloadPath = path.join(__dirname, 'preload.js');
const rendererDist = path.join(__dirname, '../../dist');
const startHiddenArg =
  process.argv.includes('--background') || process.argv.includes('--tray');

let store: PokoStore;
let library: LibraryService;
let falService: FalService;
let overlay: OverlayController;
let studioWin: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let lastTrayKey = '';
let cursorTimer: NodeJS.Timeout | null = null;

function syncCursorPolling(state: PokoState): void {
  const needsCursor =
    state.settings.overlayEnabled &&
    !state.settings.overlayInteractive &&
    state.instances.some((inst) => inst.enabled && inst.behavior === 'cursor_buddy');

  if (!needsCursor) {
    if (cursorTimer) {
      clearInterval(cursorTimer);
      cursorTimer = null;
    }
    return;
  }

  if (cursorTimer) return;

  cursorTimer = setInterval(() => {
    const win = overlay?.getWindow();
    if (!win || win.isDestroyed()) return;
    const pt = screen.getCursorScreenPoint();
    const { x, y, width, height } = screen.getPrimaryDisplay().bounds;
    const nx = Math.max(0, Math.min(1, (pt.x - x) / Math.max(1, width)));
    const ny = Math.max(0, Math.min(1, (pt.y - y) / Math.max(1, height)));
    win.webContents.send('poko:cursor-point', { x: nx, y: ny });
  }, 100);
}

function syncLinuxAutostart(enabled: boolean): void {
  if (process.platform !== 'linux') return;
  try {
    const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
    const autostartDir = path.join(configHome, 'autostart');
    const desktopFile = path.join(autostartDir, 'poko.desktop');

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
      'Name=Poko',
      'Comment=Lightweight desktop companion overlay',
      `Exec=${execLine}`,
      'Icon=poko',
      'Terminal=false',
      'X-GNOME-Autostart-enabled=true',
      '',
    ].join('\n');
    fs.writeFileSync(desktopFile, content, 'utf-8');
  } catch {
    // ignore environments where autostart dir is read-only
  }
}

function broadcastState(state: PokoState): void {
  const windows = [studioWin, overlay?.getWindow()].filter(
    (w): w is BrowserWindow => Boolean(w && !w.isDestroyed())
  );
  for (const w of windows) {
    w.webContents.send('poko:state-updated', state);
  }
  updateTrayMenu(state);
  syncCursorPolling(state);
}

function broadcastFalProgress(progress: FalJobProgress): void {
  if (studioWin && !studioWin.isDestroyed()) {
    studioWin.webContents.send('poko:fal-progress', progress);
  }
}

function broadcastSummon(instanceId: string, durationSeconds = 8): void {
  const untilMs = Date.now() + Math.max(2, durationSeconds) * 1000;
  const windows = [studioWin, overlay?.getWindow()].filter(
    (w): w is BrowserWindow => Boolean(w && !w.isDestroyed())
  );
  for (const w of windows) {
    w.webContents.send('poko:summon', { instanceId, untilMs });
  }
}

function registerAssetProtocol(): void {
  protocol.handle(POKO_ASSET_SCHEME, (request) => {
    const filePath = library.resolveAssetPath(request.url);
    if (!filePath || !fs.existsSync(filePath)) {
      return new Response('Asset not found', { status: 404 });
    }

    const stat = fs.statSync(filePath);
    const total = stat.size;
    const mimeType = library.getMimeType(filePath);
    const rangeHeader = request.headers.get('range');

    if (rangeHeader) {
      const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = Math.min(total - 1, Math.max(0, Number(match[1])));
        const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
        const chunkSize = end - start + 1;
        const fd = fs.openSync(filePath, 'r');
        const buffer = Buffer.alloc(chunkSize);
        fs.readSync(fd, buffer, 0, chunkSize, start);
        fs.closeSync(fd);

        return new Response(new Uint8Array(buffer), {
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

    const data = fs.readFileSync(filePath);
    return new Response(new Uint8Array(data), {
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

function updateTrayMenu(state: PokoState, force = false): void {
  if (!tray) return;
  const key = `${state.settings.overlayEnabled}:${state.settings.overlayInteractive}:${state.settings.lowPowerMode}`;
  if (!force && key === lastTrayKey) return;
  lastTrayKey = key;

  const menu = Menu.buildFromTemplate([
    {
      label: 'Open Poko Studio',
      click: () => {
        showStudioWindow();
      },
    },
    { type: 'separator' },
    {
      label: 'Live Desktop Overlay',
      type: 'checkbox',
      checked: state.settings.overlayEnabled,
      click: (item) => {
        const next = store.updateSettings({
          overlayEnabled: item.checked,
          ...(item.checked ? {} : { overlayInteractive: false }),
        });
        overlay.setEnabled(item.checked);
        if (!item.checked) overlay.setInteractive(false);
        broadcastState(next);
      },
    },
    {
      label: 'Drag on Screen Mode',
      type: 'checkbox',
      checked: state.settings.overlayInteractive,
      click: (item) => {
        const next = store.updateSettings({
          overlayInteractive: item.checked,
          ...(item.checked ? { overlayEnabled: true } : {}),
        });
        if (item.checked) overlay.setEnabled(true);
        overlay.setInteractive(item.checked);
        broadcastState(next);
      },
    },
    {
      label: 'Eco Mode (24 FPS / Low Power)',
      type: 'checkbox',
      checked: state.settings.lowPowerMode,
      click: (item) => {
        const next = store.updateSettings({ lowPowerMode: item.checked });
        broadcastState(next);
      },
    },
    { type: 'separator' },
    {
      label: 'Quit Poko',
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
    title: 'Poko Studio',
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 660,
    icon: createPokoWindowIcon(),
    backgroundColor: '#F6F3EC',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.resolve(preloadPath),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: true,
    },
  });

  // Let close actually destroy Studio to free 100% of its renderer RAM and WebGL contexts
  // while the lightweight overlay + tray stay alive in the background.
  win.on('closed', () => {
    studioWin = null;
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
  ipcMain.handle('poko:get-state', () => store.getState());

  ipcMain.handle('poko:save-state', (_e, partial: Partial<PokoState>) => {
    const next = store.saveState(partial);
    overlay.setEnabled(next.settings.overlayEnabled);
    overlay.setInteractive(next.settings.overlayInteractive);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('poko:update-settings', (_e, partial: Partial<AppSettings>) => {
    const next = store.updateSettings(partial);
    if (partial.overlayEnabled !== undefined) {
      overlay.setEnabled(next.settings.overlayEnabled);
    }
    if (partial.overlayInteractive !== undefined) {
      overlay.setInteractive(next.settings.overlayInteractive);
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
    return next;
  });

  ipcMain.handle('poko:add-companion', (_e, companion: CompanionAsset, autoStage = true) => {
    const next = store.addCompanion(companion, autoStage);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('poko:update-companion', (_e, companion: CompanionAsset) => {
    const next = store.updateCompanion(companion);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('poko:delete-companion', (_e, companionId: string) => {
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

  ipcMain.handle('poko:upsert-instance', (_e, instance: StageInstance) => {
    const next = store.upsertInstance(instance);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('poko:delete-instance', (_e, instanceId: string) => {
    const next = store.deleteInstance(instanceId);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('poko:summon-instance', (_e, instanceId: string, durationSeconds = 8) => {
    if (!store.getState().settings.overlayEnabled) {
      const next = store.updateSettings({ overlayEnabled: true });
      overlay.setEnabled(true);
      broadcastState(next);
    }
    broadcastSummon(instanceId, durationSeconds);
  });

  ipcMain.handle('poko:set-overlay-enabled', (_e, enabled: boolean) => {
    const next = store.updateSettings({
      overlayEnabled: enabled,
      ...(enabled ? {} : { overlayInteractive: false }),
    });
    overlay.setEnabled(enabled);
    if (!enabled) overlay.setInteractive(false);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('poko:set-overlay-interactive', (_e, interactive: boolean) => {
    const next = store.updateSettings({
      overlayInteractive: interactive,
      ...(interactive ? { overlayEnabled: true } : {}),
    });
    if (interactive) overlay.setEnabled(true);
    overlay.setInteractive(interactive);
    broadcastState(next);
    return next;
  });

  ipcMain.handle('poko:hide-to-background', () => {
    if (studioWin && !studioWin.isDestroyed()) {
      studioWin.close();
    }
  });

  ipcMain.handle('poko:quit-app', () => {
    isQuitting = true;
    overlay?.destroy();
    app.quit();
  });

  ipcMain.handle('poko:get-platform-info', () => getPlatformInfo());

  ipcMain.handle('poko:save-data-url', (_e, dataUrl: string, baseName: string, ext: string) => {
    return library.saveDataUrl(dataUrl, baseName, ext || '.png');
  });

  ipcMain.handle('poko:import-files-dialog', async (_e, kind: 'image' | 'asset') => {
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
    'poko:import-file-buffers',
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

  ipcMain.handle('poko:test-fal-key', (_e, apiKey?: string) => falService.testKey(apiKey));

  ipcMain.handle('poko:run-fal-cutout', (_e, req: FalCutoutRequest, jobId: string) =>
    falService.runCutoutPipeline(req, jobId, broadcastFalProgress)
  );

  ipcMain.handle('poko:run-fal-video', (_e, req: FalVideoRequest, jobId: string) =>
    falService.runVideoAnimationPipeline(req, jobId, broadcastFalProgress)
  );

  ipcMain.handle('poko:run-fal-3d', (_e, req: Fal3dRequest, jobId: string) =>
    falService.run3dGenerationPipeline(req, jobId, broadcastFalProgress)
  );
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const invokedHidden = argv.includes('--background') || argv.includes('--tray');
    if (!invokedHidden) {
      showStudioWindow();
    }
  });

  app.whenReady().then(() => {
    const userData = app.getPath('userData');
    store = new PokoStore(userData);
    library = new LibraryService(userData);
    falService = new FalService(library, () => store.getEffectiveFalKey());

    registerAssetProtocol();

    overlay = new OverlayController(
      preloadPath,
      () => (isDev ? `${devBaseUrl}/overlay.html` : path.join(rendererDist, 'overlay.html')),
      isDev
    );

    registerIpc();

    const state = store.getState();

    try {
      tray = new Tray(createPokoTrayImage());
      tray.setToolTip('Poko — Desktop Companion');
      tray.on('click', () => showStudioWindow());
      tray.on('double-click', () => showStudioWindow());
      updateTrayMenu(state, true);
    } catch {
      tray = null;
    }

    const openStudio = (!startHiddenArg && !state.settings.startInBackground) || !tray;
    if (openStudio) {
      createStudioWindow();
    }

    if (state.settings.overlayEnabled) {
      overlay.setEnabled(true);
      overlay.setInteractive(state.settings.overlayInteractive);
    }
    syncCursorPolling(state);

    screen.on('display-metrics-changed', () => {
      overlay.syncBoundsToPrimary();
    });

    app.on('before-quit', () => {
      isQuitting = true;
      if (cursorTimer) {
        clearInterval(cursorTimer);
        cursorTimer = null;
      }
    });

    app.on('activate', () => {
      showStudioWindow();
    });
  });

  app.on('window-all-closed', () => {
    // Keep Poko alive quietly in the tray when Studio is closed.
    if (isQuitting) {
      app.quit();
      return;
    }
    if (!tray && !overlay?.getWindow()) {
      app.quit();
    }
  });
}
