import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const siteSrcDir = path.join(rootDir, 'site');
const outDir = path.join(rootDir, 'dist-site');

function copyFileEnsured(src, dest) {
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required source file: ${path.relative(rootDir, src)}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// 1. Copy static site files
for (const entry of fs.readdirSync(siteSrcDir)) {
  const src = path.join(siteSrcDir, entry);
  const dest = path.join(outDir, entry);
  if (fs.statSync(src).isFile()) {
    copyFileEnsured(src, dest);
  }
}

// 2. Copy shared public icons/logos
copyFileEnsured(path.join(rootDir, 'public/favicon.png'), path.join(outDir, 'favicon.png'));
copyFileEnsured(path.join(rootDir, 'public/pokopuff-logo.png'), path.join(outDir, 'pokopuff-logo.png'));

// 3. Copy brand PNGs and demo GIFs preserving relative paths
const brandDir = path.join(rootDir, 'assets/brand');
for (const file of fs.readdirSync(brandDir)) {
  if (file.startsWith('pokopuff-') && file.endsWith('.png')) {
    copyFileEnsured(path.join(brandDir, file), path.join(outDir, 'assets/brand', file));
  }
}

const mediaDir = path.join(rootDir, 'assets/media');
for (const file of fs.readdirSync(mediaDir)) {
  if (file.startsWith('pokopuff-') && file.endsWith('.gif')) {
    copyFileEnsured(path.join(mediaDir, file), path.join(outDir, 'assets/media', file));
  }
}

// 4. Validate every local href/src referenced in dist-site/index.html exists
const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
const refRegex = /(?:src|href)="(\.\/[^"#?]+)"/g;
const missing = [];
const checked = new Set();

for (const match of html.matchAll(refRegex)) {
  const rel = match[1].replace(/^\.\//, '');
  if (checked.has(rel)) continue;
  checked.add(rel);
  const full = path.join(outDir, rel);
  if (!fs.existsSync(full)) {
    missing.push(rel);
  }
}

if (missing.length > 0) {
  throw new Error(`Staged site is missing referenced assets: ${missing.join(', ')}`);
}

console.log(`[pokopuff] Staged static site in dist-site/ (${checked.size} referenced local assets verified).`);
