import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { UploadedLocalFile } from '../../src/shared/types';

export const POKOPUFF_ASSET_SCHEME = 'pokopuff-asset';

export const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

const EXT_BY_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'model/gltf-binary': '.glb',
  'model/gltf+json': '.gltf',
};

export function sanitizeBaseName(name: string): string {
  const cleaned = name
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return cleaned || 'asset';
}

export class LibraryService {
  readonly dir: string;

  constructor(userDataDir: string) {
    this.dir = path.join(userDataDir, 'library');
    fs.mkdirSync(this.dir, { recursive: true });
  }

  private uniqueFilename(baseName: string, ext: string): string {
    const safeExt = ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`;
    const shortId = crypto.randomBytes(4).toString('hex');
    return `${sanitizeBaseName(baseName)}-${Date.now()}-${shortId}${safeExt}`;
  }

  toAssetUrl(fileName: string): string {
    return `${POKOPUFF_ASSET_SCHEME}://library/${encodeURIComponent(fileName)}`;
  }

  resolveAssetPath(assetUrl: string): string | null {
    if (!assetUrl || !assetUrl.startsWith(`${POKOPUFF_ASSET_SCHEME}://`)) {
      return null;
    }
    try {
      const url = new URL(assetUrl);
      const fileName = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
        return null;
      }
      return path.join(this.dir, fileName);
    } catch {
      return null;
    }
  }

  getMimeType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    return MIME_BY_EXT[ext] || 'application/octet-stream';
  }

  saveBuffer(buffer: Buffer, baseName: string, ext: string, mimeOverride?: string): UploadedLocalFile {
    const fileName = this.uniqueFilename(baseName, ext);
    const filePath = path.join(this.dir, fileName);
    fs.writeFileSync(filePath, buffer);
    return {
      name: path.basename(baseName),
      filePath,
      assetUrl: this.toAssetUrl(fileName),
      mimeType: mimeOverride || this.getMimeType(filePath),
      size: buffer.byteLength,
    };
  }

  saveDataUrl(dataUrl: string, baseName: string, fallbackExt = '.png'): UploadedLocalFile {
    const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl);
    if (!match) {
      throw new Error('Invalid data URL');
    }
    const mime = match[1] || 'image/png';
    const isBase64 = Boolean(match[2]);
    const data = match[3] || '';
    const buffer = isBase64 ? Buffer.from(data, 'base64') : Buffer.from(decodeURIComponent(data), 'utf-8');
    const ext = EXT_BY_MIME[mime] || fallbackExt;
    return this.saveBuffer(buffer, baseName, ext, mime);
  }

  copyFromDisk(srcPath: string): UploadedLocalFile {
    const ext = path.extname(srcPath).toLowerCase() || '.bin';
    const baseName = path.basename(srcPath, ext);
    const buffer = fs.readFileSync(srcPath);
    return this.saveBuffer(buffer, baseName, ext);
  }

  async downloadRemoteFile(remoteUrl: string, baseName: string, fallbackExt: string): Promise<UploadedLocalFile> {
    const res = await fetch(remoteUrl);
    if (!res.ok) {
      throw new Error(`Failed to download generated asset (${res.status} ${res.statusText})`);
    }
    const contentType = res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() || '';
    const urlPathExt = (() => {
      try {
        return path.extname(new URL(remoteUrl).pathname).toLowerCase();
      } catch {
        return '';
      }
    })();
    const ext = EXT_BY_MIME[contentType] || urlPathExt || fallbackExt;
    const arrayBuffer = await res.arrayBuffer();
    return this.saveBuffer(Buffer.from(arrayBuffer), baseName, ext, contentType || undefined);
  }

  removeIfUnused(assetUrls: string[], stillUsedUrls: Set<string>): void {
    for (const url of assetUrls) {
      if (stillUsedUrls.has(url)) continue;
      const filePath = this.resolveAssetPath(url);
      if (filePath && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // ignore cleanup failures
        }
      }
    }
  }
}
