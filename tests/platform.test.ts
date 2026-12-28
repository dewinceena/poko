import { describe, expect, it } from 'vitest';
import {
  buildHyprlandBatchCommands,
  buildHyprlandKeybindsSnippet,
  buildHyprlandRulesSnippet,
  parseHyprlandCursorPos,
  parseHyprlandVersion,
  resolveLinuxAutostartExec,
  usesModernHyprlandRules,
} from '../electron/platform/overlay';
import { createPokoTrayPngBuffer } from '../electron/platform/trayIcon';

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
    expect(batch).toContain('Poko Overlay');
    expect(batch).toContain('Poko Overlay \\(Drag\\)');
    expect(batch).toContain('no_initial_focus true');
    expect(batch).toContain('no_follow_mouse true');
    expect(batch).not.toContain('windowrulev2');

    const legacy = buildHyprlandRulesSnippet(false);
    expect(legacy).toContain('windowrulev2');
    expect(legacy).toContain('nofocus');
    expect(legacy).toContain('noinitialfocus');
    expect(legacy).toContain('nofollowmouse');
    expect(legacy).toContain('Poko Overlay \\(Drag\\)');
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
    expect(binds).toContain('poko --move');
    expect(binds).toContain('poko --hop');
  });
});

describe('createPokoTrayPngBuffer', () => {
  it('generates a valid 32x32 RGBA PNG buffer', () => {
    const buf = createPokoTrayPngBuffer(32);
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
      '/tmp/.mount_PokoXYZ/poko',
      '/tmp/.mount_PokoXYZ/resources/app.asar',
      true,
      '/home/alice/.local/share/poko/Poko.AppImage'
    );
    expect(exec).toBe(
      '"/home/alice/.local/share/poko/Poko.AppImage" --background --ozone-platform-hint=auto'
    );
  });

  it('uses execPath directly for packaged non-AppImage installs', () => {
    const exec = resolveLinuxAutostartExec('/opt/Poko/poko', '/opt/Poko/resources/app.asar', true);
    expect(exec).toBe('"/opt/Poko/poko" --background --ozone-platform-hint=auto');
  });

  it('includes appPath for unpacked development runs', () => {
    const exec = resolveLinuxAutostartExec(
      '/usr/bin/electron',
      '/workspace/poko',
      false
    );
    expect(exec).toBe('"/usr/bin/electron" "/workspace/poko" --background --ozone-platform-hint=auto');
  });
});
