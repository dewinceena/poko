import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { app, nativeImage } from 'electron';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function roundedRectSignedDist(x: number, y: number, half: number, radius: number): number {
  const qx = Math.abs(x) - (half - radius);
  const qy = Math.abs(y) - (half - radius);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - radius;
}

function blendPixel(
  buf: Buffer,
  offset: number,
  r: number,
  g: number,
  b: number,
  a: number
): void {
  if (a <= 0) return;
  const srcA = Math.min(1, a);
  const dstA = buf[offset + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;

  const dr = buf[offset];
  const dg = buf[offset + 1];
  const db = buf[offset + 2];

  buf[offset] = Math.round((r * srcA + dr * dstA * (1 - srcA)) / outA);
  buf[offset + 1] = Math.round((g * srcA + dg * dstA * (1 - srcA)) / outA);
  buf[offset + 2] = Math.round((b * srcA + db * dstA * (1 - srcA)) / outA);
  buf[offset + 3] = Math.round(outA * 255);
}

/**
 * Resolves the bundled fluffy `build/icon.png` in both dev and packaged Electron builds.
 */
export function resolvePackagedIconPath(): string | null {
  const candidates: string[] = [];
  if (typeof app?.getAppPath === 'function') {
    try {
      candidates.push(path.join(app.getAppPath(), 'build', 'icon.png'));
    } catch {
      // ignore outside Electron runtime
    }
  }
  candidates.push(
    path.join(__dirname, '..', '..', 'build', 'icon.png'),
    path.join(__dirname, '..', '..', '..', 'build', 'icon.png')
  );

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // continue searching
    }
  }
  return null;
}

/**
 * Generates a crisp fluffy RGBA PNG buffer as a procedural fallback for the Pokopuff tray icon
 * without external dependencies or SVG data URIs (which Electron's Linux Tray does not render).
 */
export function createPokopuffTrayPngBuffer(size = 32): Buffer {
  const rgba = Buffer.alloc(size * size * 4, 0);
  const scale = size / 32;
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const idx = (py * size + px) * 4;
      const sx = (px - cx) / scale;
      const sy = (py - cy) / scale;

      // Two cute fluffy ear tufts peeking above the rounded face
      const leftEarOuter = Math.hypot(sx + 8.5, sy + 10.5) - 5.2;
      const rightEarOuter = Math.hypot(sx - 8.5, sy + 10.5) - 5.2;
      const earBorderAlpha = Math.max(
        0,
        Math.min(1, Math.max(0.7 - leftEarOuter, 0.7 - rightEarOuter))
      );
      if (earBorderAlpha > 0) {
        blendPixel(rgba, idx, 0x4d, 0x2f, 0x22, earBorderAlpha);
      }

      const leftEarTip = Math.hypot(sx + 8.5, sy + 10.5) - 3.6;
      const rightEarTip = Math.hypot(sx - 8.5, sy + 10.5) - 3.6;
      const earFillAlpha = Math.max(
        0,
        Math.min(1, Math.max(0.7 - leftEarTip, 0.7 - rightEarTip))
      );
      if (earFillAlpha > 0) {
        blendPixel(rgba, idx, 0xe8, 0x5d, 0x3f, earFillAlpha);
      }

      // Outer dark rounded-square border (#4D2F22)
      const outerDist = roundedRectSignedDist(sx, sy - 1.5, 13, 7.8);
      const outerAlpha = Math.max(0, Math.min(1, 0.7 - outerDist));
      if (outerAlpha > 0) {
        blendPixel(rgba, idx, 0x4d, 0x2f, 0x22, outerAlpha);
      }

      // Inner fluffy cream body (#FFF8EE)
      const innerDist = roundedRectSignedDist(sx, sy - 1.5, 11.2, 6.4);
      const innerAlpha = Math.max(0, Math.min(1, 0.7 - innerDist));
      if (innerAlpha > 0) {
        blendPixel(rgba, idx, 0xff, 0xf8, 0xee, innerAlpha);
      }

      // Rosy peach blush cheeks (#F4937E)
      const leftBlush = Math.hypot(sx + 7.2, sy - 3.2) - 2.3;
      const rightBlush = Math.hypot(sx - 7.2, sy - 3.2) - 2.3;
      const blushAlpha = Math.max(
        0,
        Math.min(1, Math.max(0.7 - leftBlush, 0.7 - rightBlush))
      );
      if (blushAlpha > 0) {
        blendPixel(rgba, idx, 0xf4, 0x93, 0x7e, blushAlpha * 0.72);
      }

      // Two warm espresso eyes (#231B16)
      const leftEyeDist = Math.hypot(sx + 4.8, sy + 0.5) - 2.2;
      const rightEyeDist = Math.hypot(sx - 4.8, sy + 0.5) - 2.2;
      const eyeAlpha = Math.max(
        0,
        Math.min(1, Math.max(0.7 - leftEyeDist, 0.7 - rightEyeDist))
      );
      if (eyeAlpha > 0) {
        blendPixel(rgba, idx, 0x23, 0x1b, 0x16, eyeAlpha);
      }

      // Tiny eye catchlights
      const leftGlint = Math.hypot(sx + 5.4, sy + 1.2) - 0.85;
      const rightGlint = Math.hypot(sx - 4.2, sy + 1.2) - 0.85;
      const glintAlpha = Math.max(
        0,
        Math.min(1, Math.max(0.7 - leftGlint, 0.7 - rightGlint))
      );
      if (glintAlpha > 0) {
        blendPixel(rgba, idx, 0xff, 0xff, 0xff, glintAlpha);
      }

      // Sweet smile curve
      let minSmileDist = Infinity;
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        const bx = u * u * -4 + 2 * u * t * 0 + t * t * 4;
        const by = u * u * 4.2 + 2 * u * t * 7.6 + t * t * 4.2;
        const d = Math.hypot(sx - bx, sy - by);
        if (d < minSmileDist) minSmileDist = d;
      }
      const smileAlpha = Math.max(0, Math.min(1, 1.2 - minSmileDist));
      if (smileAlpha > 0) {
        blendPixel(rgba, idx, 0x4d, 0x2f, 0x22, smileAlpha);
      }
    }
  }

  // PNG scanlines with filter byte 0
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function createPokopuffTrayImage(): Electron.NativeImage {
  const iconSize = process.platform === 'win32' ? 32 : 22;
  const iconPath = resolvePackagedIconPath();
  if (iconPath) {
    const loaded = nativeImage.createFromPath(iconPath);
    if (!loaded.isEmpty()) {
      return loaded.resize({ width: iconSize, height: iconSize, quality: 'best' });
    }
  }
  return nativeImage
    .createFromBuffer(createPokopuffTrayPngBuffer(32))
    .resize({ width: iconSize, height: iconSize });
}

export function createPokopuffWindowIcon(): Electron.NativeImage {
  const iconPath = resolvePackagedIconPath();
  if (iconPath) {
    const loaded = nativeImage.createFromPath(iconPath);
    if (!loaded.isEmpty()) {
      return loaded;
    }
  }
  return nativeImage.createFromBuffer(createPokopuffTrayPngBuffer(64));
}
