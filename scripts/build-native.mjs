import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function hasCommand(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

if (process.platform !== 'linux') {
  process.exit(0);
}

const layerXml = path.join(rootDir, 'native/wayland/wlr-layer-shell-unstable-v1.xml');
const xdgXml = '/usr/share/wayland-protocols/stable/xdg-shell/xdg-shell.xml';
const viewporterXml = '/usr/share/wayland-protocols/stable/viewporter/viewporter.xml';
const helperSrc = path.join(rootDir, 'native/wayland/pokopuff-layer-overlay.c');
const genDir = path.join(rootDir, 'native/wayland/gen');
const outDir = path.join(rootDir, 'dist-electron/native');
const outBin = path.join(outDir, 'pokopuff-layer-overlay');

if (!hasCommand('gcc') || !hasCommand('wayland-scanner')) {
  console.warn('[pokopuff] Skipping native Wayland layer-shell helper (gcc or wayland-scanner not found).');
  process.exit(0);
}

if (!fs.existsSync(layerXml) || !fs.existsSync(xdgXml) || !fs.existsSync(viewporterXml)) {
  console.warn('[pokopuff] Skipping native Wayland layer-shell helper (wayland-protocols XML files not found).');
  process.exit(0);
}

fs.mkdirSync(genDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

try {
  const specs = [
    { xml: xdgXml, base: 'xdg-shell' },
    { xml: viewporterXml, base: 'viewporter' },
    { xml: layerXml, base: 'wlr-layer-shell-unstable-v1' },
  ];

  // Optional: cursor-shape-v1 (needs tablet-v2 for the zwp_tablet_tool_v2 reference) so the
  // grab/grabbing cursor follows the user's cursor theme when hovering pets.
  const cursorShapeXml = '/usr/share/wayland-protocols/staging/cursor-shape/cursor-shape-v1.xml';
  const tabletXml = [
    '/usr/share/wayland-protocols/stable/tablet/tablet-v2.xml',
    '/usr/share/wayland-protocols/unstable/tablet/tablet-unstable-v2.xml',
  ].find((p) => fs.existsSync(p));
  const extraDefines = [];
  if (fs.existsSync(cursorShapeXml) && tabletXml) {
    specs.push({ xml: tabletXml, base: 'tablet-v2' });
    specs.push({ xml: cursorShapeXml, base: 'cursor-shape-v1' });
    extraDefines.push('-DPOKOPUFF_HAVE_CURSOR_SHAPE');
  }

  const genSources = [];
  for (const { xml, base } of specs) {
    const header = path.join(genDir, `${base}-client-protocol.h`);
    const source = path.join(genDir, `${base}-client-protocol.c`);
    execFileSync('wayland-scanner', ['client-header', xml, header], { stdio: 'inherit' });
    execFileSync('wayland-scanner', ['private-code', xml, source], { stdio: 'inherit' });
    genSources.push(source);
  }

  execFileSync(
    'gcc',
    [
      '-O2',
      '-Wall',
      '-Wextra',
      ...extraDefines,
      '-I',
      genDir,
      helperSrc,
      ...genSources,
      '-lwayland-client',
      '-o',
      outBin,
    ],
    { stdio: 'inherit' }
  );

  fs.chmodSync(outBin, 0o755);
  console.log(`[pokopuff] Built native Wayland layer-shell helper: ${outBin}`);
} catch (err) {
  console.warn('[pokopuff] Could not compile native Wayland layer-shell helper; falling back to BrowserWindow overlay.', err?.message || err);
  process.exit(0);
}
