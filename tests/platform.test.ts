import { describe, expect, it } from 'vitest';
import {
  buildHyprlandBatchCommands,
  buildHyprlandKeybindsSnippet,
  buildHyprlandRulesSnippet,
  clipAtlasTileToScreen,
  computeOffscreenDpr,
  extractConnectorName,
  mergeOverlappingRects,
  parseHyprlandCursorPos,
  parseHyprlandVersion,
  resolveLinuxAutostartExec,
  usesModernHyprlandRules,
} from '../electron/platform/overlay';
import { createPokopuffTrayPngBuffer } from '../electron/platform/trayIcon';

describe('Hyprland version & rule helpers', () => {
  it('parses JSON and plain-text Hyprland versions', () => {
    const fromJson = parseHyprlandVersion(JSON.stringify({ tag: 'v0.57.2', branch: 'v0.57.2' }));
    expect(fromJson).toEqual({ major: 0, minor: 57, patch: 2 });

    const fromText = parseHyprlandVersion('Hyprland 0.52.1 built from branch main');
    expect(fromText).toEqual({ major: 0, minor: 52, patch: 1 });

    expect(parseHyprlandVersion('unknown output')).toBeNull();
  });

  it('selects modern windowrule syntax for Hyprland 0.53+ and legacy for < 0.53', () => {
    expect(usesModernHyprlandRules({ major: 0, minor: 57, patch: 2 })).toBe(true);
    expect(usesModernHyprlandRules({ major: 0, minor: 53, patch: 0 })).toBe(true);
    expect(usesModernHyprlandRules({ major: 1, minor: 0, patch: 0 })).toBe(true);
    expect(usesModernHyprlandRules({ major: 0, minor: 52, patch: 0 })).toBe(false);
    expect(usesModernHyprlandRules(null)).toBe(true);
  });

  it('emits modern windowrule snippet and batch commands without windowrulev2', () => {
    const snippet = buildHyprlandRulesSnippet(true);
    expect(snippet).toContain('windowrule =');
    expect(snippet).toContain('match:title');
    expect(snippet).toContain('no_focus true');
    expect(snippet).toContain('no_initial_focus true');
    expect(snippet).toContain('no_follow_mouse true');
    expect(snippet).toContain('no_dim true');
    expect(snippet).not.toContain('windowrulev2');

    const batch = buildHyprlandBatchCommands(true);
    expect(batch).toContain('Pokopuff Overlay');
    expect(batch).toContain('Pokopuff Overlay \\(Drag\\)');
    expect(batch).toContain('no_initial_focus true');
    expect(batch).toContain('no_follow_mouse true');
    expect(batch).not.toContain('windowrulev2');

    const legacy = buildHyprlandRulesSnippet(false);
    expect(legacy).toContain('windowrulev2');
    expect(legacy).toContain('nofocus');
    expect(legacy).toContain('noinitialfocus');
    expect(legacy).toContain('nofollowmouse');
    expect(legacy).toContain('Pokopuff Overlay \\(Drag\\)');
  });

  it('parses Hyprland cursorpos in JSON and plain text formats', () => {
    expect(parseHyprlandCursorPos('{"x": 960, "y": 540}')).toEqual({ x: 960, y: 540 });
    expect(parseHyprlandCursorPos('at: 120, 340')).toEqual({ x: 120, y: 340 });
    expect(parseHyprlandCursorPos('42, 88')).toEqual({ x: 42, y: 88 });
    expect(parseHyprlandCursorPos('invalid')).toBeNull();
    expect(parseHyprlandCursorPos('')).toBeNull();
  });

  it('emits optional Hyprland keybinds snippet for move and hop actions', () => {
    const binds = buildHyprlandKeybindsSnippet();
    expect(binds).toContain('pokopuff --move');
    expect(binds).toContain('pokopuff --hop');
  });
});

describe('createPokopuffTrayPngBuffer', () => {
  it('generates a valid 32x32 RGBA PNG buffer', () => {
    const buf = createPokopuffTrayPngBuffer(32);
    expect(buf.length).toBeGreaterThan(64);
    // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
    expect(buf.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
    // IHDR chunk length & type
    expect(buf.readUInt32BE(8)).toBe(13);
    expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
    // Width = 32, Height = 32, Bit depth = 8, Color type = 6 (RGBA)
    expect(buf.readUInt32BE(16)).toBe(32);
    expect(buf.readUInt32BE(20)).toBe(32);
    expect(buf[24]).toBe(8);
    expect(buf[25]).toBe(6);
  });
});

describe('resolveLinuxAutostartExec', () => {
  it('prefers APPIMAGE path so autostart survives reboots instead of pointing at /tmp/.mount_*', () => {
    const exec = resolveLinuxAutostartExec(
      '/tmp/.mount_PokopuffXYZ/pokopuff',
      '/tmp/.mount_PokopuffXYZ/resources/app.asar',
      true,
      '/home/alice/.local/share/pokopuff/Pokopuff.AppImage'
    );
    expect(exec).toBe(
      '"/home/alice/.local/share/pokopuff/Pokopuff.AppImage" --background --ozone-platform-hint=auto'
    );
  });

  it('uses execPath directly for packaged non-AppImage installs', () => {
    const exec = resolveLinuxAutostartExec('/opt/Pokopuff/pokopuff', '/opt/Pokopuff/resources/app.asar', true);
    expect(exec).toBe('"/opt/Pokopuff/pokopuff" --background --ozone-platform-hint=auto');
  });

  it('includes appPath for unpacked development runs', () => {
    const exec = resolveLinuxAutostartExec(
      '/usr/bin/electron',
      '/workspace/pokopuff',
      false
    );
    expect(exec).toBe('"/usr/bin/electron" "/workspace/pokopuff" --background --ozone-platform-hint=auto');
  });
});

describe('HiDPI and monitor connector helpers', () => {
  it('forces 1x DPR in eco mode and caps DPR to 2x / 4K area budget in normal mode', () => {
    expect(computeOffscreenDpr({ width: 1920, height: 1080 }, 2, true)).toBe(1);
    expect(computeOffscreenDpr({ width: 1920, height: 1080 }, 2, false)).toBe(2);
    expect(computeOffscreenDpr({ width: 1920, height: 1080 }, 1.5, false)).toBe(1.5);
    expect(computeOffscreenDpr({ width: 3840, height: 2160 }, 2, false)).toBe(1);
  });

  it('extracts Wayland output connector names from monitor labels', () => {
    expect(extractConnectorName('DELL U2723QE (DP-1)')).toBe('DP-1');
    expect(extractConnectorName('eDP-1')).toBe('eDP-1');
    expect(extractConnectorName('HDMI-A-2')).toBe('HDMI-A-2');
    expect(extractConnectorName('Display 1 (Primary)')).toBeNull();
  });

  it('merges overlapping or nearby paint rects while keeping distant pets separate', () => {
    const merged = mergeOverlappingRects(
      [
        { x: 100, y: 100, width: 200, height: 200 },
        { x: 250, y: 150, width: 150, height: 150 },
        { x: 1400, y: 700, width: 200, height: 200 },
      ],
      8
    );
    expect(merged).toEqual([
      { x: 100, y: 100, width: 300, height: 200 },
      { x: 1400, y: 700, width: 200, height: 200 },
    ]);
  });

  it('clips compact atlas tiles cleanly to screen and atlas boundaries', () => {
    expect(
      clipAtlasTileToScreen(
        { ax: 0, ay: 0, w: 200, h: 200, dx: -20, dy: 50 },
        { width: 512, height: 256 },
        { width: 1920, height: 1080 }
      )
    ).toEqual({
      src: { x: 20, y: 0, width: 180, height: 200 },
      dst: { x: 0, y: 50, width: 180, height: 200 },
    });

    expect(
      clipAtlasTileToScreen(
        { ax: 200, ay: 0, w: 200, h: 200, dx: 1800, dy: 950 },
        { width: 512, height: 256 },
        { width: 1920, height: 1080 }
      )
    ).toEqual({
      src: { x: 200, y: 0, width: 120, height: 130 },
      dst: { x: 1800, y: 950, width: 120, height: 130 },
    });

    expect(
      clipAtlasTileToScreen(
        { ax: 0, ay: 0, w: 200, h: 200, dx: 2000, dy: 0 },
        { width: 512, height: 256 },
        { width: 1920, height: 1080 }
      )
    ).toBeNull();
  });
});
