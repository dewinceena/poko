import fs from 'node:fs';
import { fal } from '@fal-ai/client';
import {
  FAL_BG_IMAGE_MODEL,
  FAL_BG_VIDEO_MODEL,
  FAL_RIG_MODEL,
  extractGlbUrl,
  extractImageUrl,
  extractVideoUrl,
} from '../../src/shared/falParsers';
import type {
  CompanionAsset,
  Fal3dRequest,
  FalCutoutRequest,
  FalJobProgress,
  FalJobResult,
  FalVideoRequest,
} from '../../src/shared/types';
import type { LibraryService } from './library';

type ProgressFn = (progress: FalJobProgress) => void;

function readDataUrlBytes(dataUrl: string): { buffer: Buffer; mimeType: string } {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) {
    throw new Error('Could not parse image data URL');
  }
  const mimeType = match[1] || 'image/png';
  const isBase64 = Boolean(match[2]);
  const raw = match[3] || '';
  const buffer = isBase64 ? Buffer.from(raw, 'base64') : Buffer.from(decodeURIComponent(raw), 'utf-8');
  return { buffer, mimeType };
}

function getQueueLogs(update: unknown): string[] {
  if (!update || typeof update !== 'object') return [];
  const logs = (update as { logs?: Array<{ message?: string }> }).logs;
  if (!Array.isArray(logs)) return [];
  return logs
    .map((item) => (item && typeof item.message === 'string' ? item.message.trim() : ''))
    .filter(Boolean);
}

export class FalJobCancelledError extends Error {
  constructor() {
    super('Generation cancelled.');
    this.name = 'FalJobCancelledError';
  }
}

export class FalService {
  private activeJobs = new Map<string, AbortController>();

  constructor(
    private library: LibraryService,
    private getApiKey: () => string
  ) {}

  cancelJob(jobId: string): void {
    const controller = this.activeJobs.get(jobId);
    if (controller && !controller.signal.aborted) {
      controller.abort();
    }
  }

  private throwIfAborted(signal: AbortSignal): void {
    if (signal.aborted) {
      throw new FalJobCancelledError();
    }
  }

  private ensureClient(): string {
    const key = this.getApiKey();
    if (!key) {
      throw new Error(
        'No fal.ai API key found. Add your key in Settings (or set the FAL_KEY environment variable).'
      );
    }
    fal.config({ credentials: key });
    return key;
  }

  private async uploadAssetToFal(assetUrl: string): Promise<string> {
    if (/^https?:\/\//i.test(assetUrl)) {
      return assetUrl;
    }

    let buffer: Buffer;
    let mimeType = 'image/png';

    if (assetUrl.startsWith('data:')) {
      const parsed = readDataUrlBytes(assetUrl);
      buffer = parsed.buffer;
      mimeType = parsed.mimeType;
    } else {
      const localPath = this.library.resolveAssetPath(assetUrl);
      if (!localPath || !fs.existsSync(localPath)) {
        throw new Error(`Local asset not found for upload: ${assetUrl}`);
      }
      buffer = fs.readFileSync(localPath);
      mimeType = this.library.getMimeType(localPath);
    }

    const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
    const uploadedUrl = await fal.storage.upload(blob);
    return uploadedUrl;
  }

  async testKey(overrideKey?: string): Promise<{ ok: boolean; message: string }> {
    const key = (overrideKey ?? this.getApiKey()).trim();
    if (!key) {
      return { ok: false, message: 'Enter a fal.ai API key first.' };
    }
    try {
      const res = await fetch('https://queue.fal.run/fal-ai/birefnet/v2/requests/healthcheck', {
        method: 'GET',
        headers: { Authorization: `Key ${key}` },
      });
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: 'Key rejected by fal.ai (401/403). Double-check the token.' };
      }
      if (res.status === 429) {
        return { ok: false, message: 'Rate limited by fal.ai (429). Try again shortly.' };
      }
      if (res.status >= 500) {
        return { ok: false, message: `fal.ai returned server error (${res.status}).` };
      }
      if (res.ok || res.status === 404 || res.status === 422) {
        return { ok: true, message: 'Key accepted by fal.ai.' };
      }
      return { ok: false, message: `Unexpected fal.ai response (${res.status}).` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, message: `Network check failed: ${msg}` };
    }
  }

  async runCutoutPipeline(req: FalCutoutRequest, jobId: string, onProgress: ProgressFn): Promise<FalJobResult> {
    this.ensureClient();
    const controller = new AbortController();
    this.activeJobs.set(jobId, controller);
    const { signal } = controller;
    const logs: string[] = [];
    const emit = (
      stage: FalJobProgress['stage'],
      status: string,
      percent: number,
      extraLog?: string,
      error?: string
    ) => {
      if (extraLog) logs.push(extraLog);
      onProgress({ jobId, stage, status, percent, logs: logs.slice(-8), error });
    };

    try {
      this.throwIfAborted(signal);
      emit('uploading', 'Uploading photo to fal.ai...', 12);
      const imageUrl = await this.uploadAssetToFal(req.imageAssetUrl);

      this.throwIfAborted(signal);
      const modelId = req.modelId || FAL_BG_IMAGE_MODEL;
      emit('generating', 'Cutting out subject with BiRefNet...', 35, `Running ${modelId}`);

      const result = await fal.subscribe(modelId, {
        input: {
          image_url: imageUrl,
          model: 'General Use (Light)',
          refine_foreground: true,
        },
        logs: true,
        onQueueUpdate: (update) => {
          if (signal.aborted) return;
          const msgs = getQueueLogs(update);
          if (update.status === 'IN_QUEUE') {
            emit('generating', 'Waiting in fal.ai queue...', 42);
          } else if (update.status === 'IN_PROGRESS') {
            emit('generating', 'Refining fur & edges...', 65, msgs[msgs.length - 1]);
          }
        },
      });

      this.throwIfAborted(signal);
      const outUrl = extractImageUrl(result.data);
      if (!outUrl) {
        throw new Error('BiRefNet completed but no output image URL was returned.');
      }

      emit('downloading', 'Saving transparent cutout locally...', 85);
      const saved = await this.library.downloadRemoteFile(outUrl, `${req.name}-cutout`, '.png');
      this.throwIfAborted(signal);

      const companion: CompanionAsset = {
        id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: req.name.trim() || 'New Companion',
        kind: 'puppet',
        createdAt: Date.now(),
        sourceImageUrl: req.imageAssetUrl,
        assetUrl: saved.assetUrl,
        thumbnailUrl: saved.assetUrl,
        videoMatte: { mode: 'alpha' },
        tags: ['2D', 'Cutout', 'fal.ai'],
      };

      emit('done', 'Cutout companion ready!', 100);
      return { companion, notes: ['Created HD transparent cutout via fal-ai/birefnet/v2.'] };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emit('error', err instanceof FalJobCancelledError ? 'Cancelled' : 'Cutout failed', 100, msg, msg);
      throw err;
    } finally {
      this.activeJobs.delete(jobId);
    }
  }

  async runVideoAnimationPipeline(
    req: FalVideoRequest,
    jobId: string,
    onProgress: ProgressFn
  ): Promise<FalJobResult> {
    this.ensureClient();
    const controller = new AbortController();
    this.activeJobs.set(jobId, controller);
    const { signal } = controller;
    const logs: string[] = [];
    const notes: string[] = [];
    const emit = (
      stage: FalJobProgress['stage'],
      status: string,
      percent: number,
      extraLog?: string,
      error?: string
    ) => {
      if (extraLog) logs.push(extraLog);
      onProgress({ jobId, stage, status, percent, logs: logs.slice(-8), error });
    };

    try {
      this.throwIfAborted(signal);
      emit('uploading', 'Uploading reference photo...', 8);
      const imageUrl = await this.uploadAssetToFal(req.imageAssetUrl);

      this.throwIfAborted(signal);
      emit('generating', 'Animating with AI video model...', 20, `Submitting to ${req.modelId}`);

      const durationStr = String(req.duration || 5);
      const videoResult = await fal.subscribe(req.modelId, {
        input: {
          image_url: imageUrl,
          prompt: req.prompt,
          duration: durationStr,
        },
        logs: true,
        onQueueUpdate: (update) => {
          if (signal.aborted) return;
          const msgs = getQueueLogs(update);
          if (update.status === 'IN_QUEUE') {
            emit('generating', 'Queued on fal.ai GPU...', 26);
          } else if (update.status === 'IN_PROGRESS') {
            emit('generating', 'Synthesizing live motion frames...', 48, msgs[msgs.length - 1]);
          }
        },
      });

      this.throwIfAborted(signal);
      let finalVideoUrl = extractVideoUrl(videoResult.data);
      if (!finalVideoUrl) {
        throw new Error(`Model ${req.modelId} did not return a video URL.`);
      }
      notes.push(`Generated ${durationStr}s motion loop via ${req.modelId}.`);

      let matteMode: 'alpha' | 'chroma' | 'sticker' = 'sticker';

      if (req.removeBg) {
        this.throwIfAborted(signal);
        emit('matting', 'Removing background for desktop overlay...', 68, `Running ${FAL_BG_VIDEO_MODEL}`);
        try {
          const matteResult = await fal.subscribe(FAL_BG_VIDEO_MODEL, {
            input: {
              video_url: finalVideoUrl,
              model: 'General Use (Light)',
              video_quality: 'high',
              operating_resolution: '1024x1024',
              video_write_mode: 'balanced',
              refine_foreground: true,
            },
            logs: true,
            onQueueUpdate: (update) => {
              if (signal.aborted) return;
              const msgs = getQueueLogs(update);
              if (update.status === 'IN_PROGRESS') {
                emit('matting', 'Masking edges frame-by-frame...', 82, msgs[msgs.length - 1]);
              }
            },
          });

          this.throwIfAborted(signal);
          const mattedUrl = extractVideoUrl(matteResult.data);
          if (mattedUrl) {
            finalVideoUrl = mattedUrl;
            matteMode = mattedUrl.toLowerCase().includes('.webm') ? 'alpha' : 'chroma';
            notes.push('Background removed via fal-ai/birefnet/v2/video.');
          } else {
            notes.push('Background remover returned no URL; saved as a clean sticker loop.');
          }
        } catch (matteErr) {
          if (matteErr instanceof FalJobCancelledError) throw matteErr;
          const detail = matteErr instanceof Error ? matteErr.message : String(matteErr);
          notes.push(`Background removal skipped (${detail}). Using sticker frame mode (adjustable in Inspector).`);
        }
      }

      this.throwIfAborted(signal);
      emit('downloading', 'Downloading animation loop locally...', 92);
      const saved = await this.library.downloadRemoteFile(finalVideoUrl, `${req.name}-anim`, '.mp4');
      this.throwIfAborted(signal);

      const companion: CompanionAsset = {
        id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: req.name.trim() || 'Animated Companion',
        kind: 'video',
        createdAt: Date.now(),
        sourceImageUrl: req.imageAssetUrl,
        assetUrl: saved.assetUrl,
        thumbnailUrl: req.imageAssetUrl,
        videoMatte: {
          mode: matteMode,
          similarity: 0.24,
          smoothness: 0.08,
        },
        tags: ['Video', 'AI Loop', req.removeBg ? 'Matte' : 'Sticker'],
      };

      emit('done', 'Live animation saved!', 100);
      return { companion, notes };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emit('error', err instanceof FalJobCancelledError ? 'Cancelled' : 'Animation failed', 100, msg, msg);
      throw err;
    } finally {
      this.activeJobs.delete(jobId);
    }
  }

  async run3dGenerationPipeline(
    req: Fal3dRequest,
    jobId: string,
    onProgress: ProgressFn
  ): Promise<FalJobResult> {
    this.ensureClient();
    const controller = new AbortController();
    this.activeJobs.set(jobId, controller);
    const { signal } = controller;
    const logs: string[] = [];
    const notes: string[] = [];
    const emit = (
      stage: FalJobProgress['stage'],
      status: string,
      percent: number,
      extraLog?: string,
      error?: string
    ) => {
      if (extraLog) logs.push(extraLog);
      onProgress({ jobId, stage, status, percent, logs: logs.slice(-8), error });
    };

    try {
      this.throwIfAborted(signal);
      if (!req.imageAssetUrls.length) {
        throw new Error('Provide at least one reference image to sculpt a 3D companion.');
      }

      emit('uploading', 'Uploading photo(s) for 3D reconstruction...', 10);
      const uploadedUrls: string[] = [];
      for (const localUrl of req.imageAssetUrls.slice(0, 4)) {
        this.throwIfAborted(signal);
        uploadedUrls.push(await this.uploadAssetToFal(localUrl));
      }

      this.throwIfAborted(signal);
      emit('generating', 'Sculpting 3D mesh & PBR textures...', 28, `Running ${req.modelId}`);

      const isHunyuan = req.modelId.includes('hunyuan');
      const inputPayload: Record<string, unknown> = isHunyuan
        ? {
            input_image_url: uploadedUrls[0],
            image_url: uploadedUrls[0],
            ...(uploadedUrls[1] ? { back_image_url: uploadedUrls[1] } : {}),
            ...(uploadedUrls[2] ? { left_image_url: uploadedUrls[2] } : {}),
            ...(uploadedUrls[3] ? { right_image_url: uploadedUrls[3] } : {}),
          }
        : {
            image_url: uploadedUrls[0],
            resolution: req.resolution || 1024,
            texture_size: req.textureSize || 2048,
          };

      const genResult = await fal.subscribe(req.modelId, {
        input: inputPayload,
        logs: true,
        onQueueUpdate: (update) => {
          if (signal.aborted) return;
          const msgs = getQueueLogs(update);
          if (update.status === 'IN_QUEUE') {
            emit('generating', 'Queued for 3D sculpting...', 34);
          } else if (update.status === 'IN_PROGRESS') {
            emit('generating', 'Building geometry & baking textures...', 58, msgs[msgs.length - 1]);
          }
        },
      });

      this.throwIfAborted(signal);
      let glbUrl = extractGlbUrl(genResult.data);
      if (!glbUrl) {
        throw new Error(`3D model ${req.modelId} did not return a GLB URL.`);
      }
      notes.push(`Sculpted 3D GLB using ${req.modelId}.`);

      let rigStatus: 'none' | 'rigged' = 'none';

      if (req.autoRig) {
        this.throwIfAborted(signal);
        emit('rigging', 'Attempting auto-rigging via Meshy...', 74, `Running ${FAL_RIG_MODEL}`);
        try {
          const rigResult = await fal.subscribe(FAL_RIG_MODEL, {
            input: { model_url: glbUrl },
            logs: true,
            onQueueUpdate: (update) => {
              if (signal.aborted) return;
              const msgs = getQueueLogs(update);
              if (update.status === 'IN_PROGRESS') {
                emit('rigging', 'Binding skeleton & walk weights...', 82, msgs[msgs.length - 1]);
              }
            },
          });
          this.throwIfAborted(signal);
          const riggedUrl = extractGlbUrl(rigResult.data);
          if (riggedUrl) {
            glbUrl = riggedUrl;
            rigStatus = 'rigged';
            notes.push('Auto-rigged GLB generated via fal-ai/meshy/rigging.');
          } else {
            notes.push('Auto-rig returned no GLB; keeping sculpted model (animated live by Pokopuff 3D Life Engine).');
          }
        } catch (rigErr) {
          if (rigErr instanceof FalJobCancelledError) throw rigErr;
          const detail = rigErr instanceof Error ? rigErr.message : String(rigErr);
          notes.push(
            `Auto-rig skipped (best for biped/humanoid shapes: ${detail}). Pokopuff 3D Life Engine will still animate this mesh!`
          );
        }
      }

      this.throwIfAborted(signal);
      emit('downloading', 'Saving 3D GLB companion locally...', 90);
      const saved = await this.library.downloadRemoteFile(glbUrl, `${req.name}-3d`, '.glb');
      this.throwIfAborted(signal);

      const companion: CompanionAsset = {
        id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: req.name.trim() || '3D Companion',
        kind: 'model3d',
        createdAt: Date.now(),
        sourceImageUrl: req.imageAssetUrls[0],
        assetUrl: saved.assetUrl,
        thumbnailUrl: req.imageAssetUrls[0],
        videoMatte: { mode: 'alpha' },
        model3dMeta: {
          rigStatus,
          sourceModel: req.modelId,
        },
        tags: ['3D', rigStatus === 'rigged' ? 'Rigged' : 'GLB', 'fal.ai'],
      };

      emit('done', '3D companion sculpted & saved!', 100);
      return { companion, notes };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emit('error', err instanceof FalJobCancelledError ? 'Cancelled' : '3D generation failed', 100, msg, msg);
      throw err;
    } finally {
      this.activeJobs.delete(jobId);
    }
  }
}
