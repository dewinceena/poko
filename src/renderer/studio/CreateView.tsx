import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Check,
  Film,
  FolderOpen,
  ImagePlus,
  KeyRound,
  Loader2,
  Scissors,
  Upload,
  X,
} from 'lucide-react';
import {
  FAL_3D_MODELS,
  FAL_BG_IMAGE_MODEL,
  FAL_ISOLATION_MODELS,
  FAL_VIDEO_MODELS,
  MOTION_PROMPT_PRESETS,
} from '../../shared/falParsers';
import { SAMPLE_PET_PHOTO_SVG, createDefaultStageInstance } from '../../shared/starters';
import type {
  AppSettings,
  CompanionAsset,
  FalJobState,
  Model3dStats,
  ModelQualityPreset,
} from '../../shared/types';
import { pokopuffApi, isElectronRuntime } from '../api';
import { CompanionRenderer } from '../components/CompanionRenderer';
import { NumericSlider } from '../components/NumericSlider';
import { removeSimpleBackgroundToPngDataUrl } from '../components/PuppetCanvas';
import type { FalJobStartPayload } from './StudioApp';

type CreateMode = 'puppet' | 'video' | '3d' | 'import';

interface CreateViewProps {
  settings: AppSettings;
  hasFalKey: boolean;
  seed: { mode: CreateMode; imageUrl?: string; name?: string } | null;
  jobState: FalJobState | null;
  onStartFalJob: (payload: FalJobStartPayload) => Promise<void>;
  onCancelFalJob: () => Promise<void>;
  onClearJobState: () => void;
  onConsumeSeed: () => void;
  onOpenSettings: () => void;
  onCompanionCreated: (companion: CompanionAsset, autoStage?: boolean) => Promise<void>;
}

const MODES: Array<{
  id: CreateMode;
  label: string;
  badge: string;
  desc: string;
  icon: typeof Scissors;
}> = [
  {
    id: 'puppet',
    label: 'Live Puppet',
    badge: 'Instant · Local or HD',
    desc: 'Cutout photo brought to life with spring physics',
    icon: Scissors,
  },
  {
    id: 'video',
    label: 'AI Motion Loop',
    badge: 'fal.ai Video',
    desc: 'Animate your pet into a real looping video clip',
    icon: Film,
  },
  {
    id: '3d',
    label: '3D Sculpt & Toy',
    badge: 'fal.ai 3D GLB',
    desc: 'Turn photo(s) into a rotatable, living 3D model',
    icon: Box,
  },
  {
    id: 'import',
    label: 'Import File',
    badge: 'GLB / Video / PNG',
    desc: 'Bring your own .glb, .webm, .mp4, .gif, or .png',
    icon: FolderOpen,
  },
];

export function CreateView({
  settings,
  hasFalKey,
  seed,
  jobState,
  onStartFalJob,
  onCancelFalJob,
  onClearJobState,
  onConsumeSeed,
  onOpenSettings,
  onCompanionCreated,
}: CreateViewProps) {
  const [mode, setMode] = useState<CreateMode>('puppet');
  const [name, setName] = useState('Buddy');
  const [images, setImages] = useState<Array<{ url: string; label: string }>>([]);
  const [dragOver, setDragOver] = useState(false);

  // Puppet options
  const [cutoutMethod, setCutoutMethod] = useState<'local' | 'fal'>('local');
  const [cutoutFalModel, setCutoutFalModel] = useState(
    settings.defaultIsolationModel || FAL_BG_IMAGE_MODEL
  );
  const [localTolerance, setLocalTolerance] = useState(34);

  // Video options
  const [videoModel, setVideoModel] = useState(settings.defaultVideoModel);
  const [motionPrompt, setMotionPrompt] = useState(MOTION_PROMPT_PRESETS[0].prompt);
  const [videoDuration, setVideoDuration] = useState(5);
  const [removeVideoBg, setRemoveVideoBg] = useState(settings.autoRemoveVideoBg);

  // 3D options
  const [model3d, setModel3d] = useState(() =>
    FAL_3D_MODELS.some((m) => m.id === settings.default3dModel)
      ? settings.default3dModel
      : FAL_3D_MODELS[0].id
  );
  const [autoRig, setAutoRig] = useState(settings.autoRig3d);
  const [isolate3dBg, setIsolate3dBg] = useState(settings.autoIsolate3dBg ?? true);
  const [isolationModel3d, setIsolationModel3d] = useState(
    settings.defaultIsolationModel || FAL_BG_IMAGE_MODEL
  );
  const [resolution3d, setResolution3d] = useState(1024);

  // Local / instant preview state
  const [localRunning, setLocalRunning] = useState(false);
  const [localNotes, setLocalNotes] = useState<string[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<CompanionAsset | null>(null);

  // Preview 3D orientation & optimization state (saved into model3dMeta on Save)
  const [previewYaw, setPreviewYaw] = useState(0);
  const [previewPitch, setPreviewPitch] = useState(0);
  const [previewRoll, setPreviewRoll] = useState(0);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewOffsetY, setPreviewOffsetY] = useState(0);
  const [previewQuality, setPreviewQuality] = useState<ModelQualityPreset>('auto');
  const [previewStats, setPreviewStats] = useState<Model3dStats | null>(null);

  const resetPreview3d = () => {
    setPreviewYaw(0);
    setPreviewPitch(0);
    setPreviewRoll(0);
    setPreviewZoom(1);
    setPreviewOffsetY(0);
    setPreviewQuality('auto');
    setPreviewStats(null);
  };

  const tempCutoutUrlsRef = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const flushTempCutouts = (keepUrl?: string) => {
    const toDelete: string[] = [];
    for (const url of tempCutoutUrlsRef.current) {
      if (url !== keepUrl) {
        toDelete.push(url);
        tempCutoutUrlsRef.current.delete(url);
      }
    }
    if (toDelete.length > 0) {
      void pokopuffApi.cleanupUnusedAssets(toDelete);
    }
  };

  useEffect(() => {
    return () => {
      flushTempCutouts();
    };
  }, []);

  useEffect(() => {
    if (!seed) return;
    setMode(seed.mode);
    if (seed.name) setName(seed.name);
    if (seed.imageUrl) {
      setImages([{ url: seed.imageUrl, label: seed.name || 'Reference' }]);
    }
    flushTempCutouts();
    setLocalPreview(null);
    setLocalError(null);
    setLocalNotes([]);
    onConsumeSeed();
  }, [seed, onConsumeSeed]);

  const addFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;
    const payload: Array<{ name: string; bytes: Uint8Array; mimeType: string }> = [];
    for (const f of files) {
      const ab = await f.arrayBuffer();
      payload.push({ name: f.name, bytes: new Uint8Array(ab), mimeType: f.type });
    }
    const saved = await pokopuffApi.importFileBuffers(payload);
    setImages((prev) => [...prev, ...saved.map((s) => ({ url: s.assetUrl, label: s.name }))]);
    flushTempCutouts();
    setLocalPreview(null);
    setLocalError(null);
  };

  const handleBrowseImages = async () => {
    if (isElectronRuntime) {
      const files = await pokopuffApi.importFilesDialog('image');
      if (files.length) {
        setImages((prev) => [...prev, ...files.map((s) => ({ url: s.assetUrl, label: s.name }))]);
        flushTempCutouts();
        setLocalPreview(null);
      }
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleImportAssetFile = async (files?: FileList | null) => {
    setLocalError(null);
    let imported: Array<{ name: string; assetUrl: string; mimeType: string }> = [];
    if (files && files.length > 0) {
      const payload = await Promise.all(
        Array.from(files).map(async (f) => ({
          name: f.name,
          bytes: new Uint8Array(await f.arrayBuffer()),
          mimeType: f.type,
        }))
      );
      imported = await pokopuffApi.importFileBuffers(payload);
    } else if (isElectronRuntime) {
      imported = await pokopuffApi.importFilesDialog('asset');
    } else {
      importInputRef.current?.click();
      return;
    }

    const first = imported[0];
    if (!first) return;
    const lower = first.name.toLowerCase();
    const is3d = lower.endsWith('.glb') || lower.endsWith('.gltf') || first.mimeType.includes('gltf');
    const isVid =
      lower.endsWith('.mp4') ||
      lower.endsWith('.webm') ||
      lower.endsWith('.mov') ||
      first.mimeType.startsWith('video/');

    const comp: CompanionAsset = {
      id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || first.name.replace(/\.[^/.]+$/, ''),
      kind: is3d ? 'model3d' : isVid ? 'video' : 'puppet',
      createdAt: Date.now(),
      assetUrl: first.assetUrl,
      thumbnailUrl: is3d || isVid ? undefined : first.assetUrl,
      sourceImageUrl: is3d || isVid ? undefined : first.assetUrl,
      videoMatte: { mode: lower.endsWith('.webm') ? 'alpha' : 'sticker' },
      model3dMeta: is3d ? { rigStatus: 'none', sourceModel: 'Local Import' } : undefined,
      tags: ['Imported'],
    };
    flushTempCutouts();
    onClearJobState();
    setLocalPreview(comp);
    setLocalNotes([`Imported ${first.name} ready for stage.`]);
  };

  const handleUseSample = () => {
    setImages([{ url: SAMPLE_PET_PHOTO_SVG, label: 'Sample Pup' }]);
    setName('Waffles');
    flushTempCutouts();
    setLocalPreview(null);
    setLocalError(null);
  };

  const handleGenerate = async () => {
    setLocalError(null);
    setLocalNotes([]);

    if (!images.length) {
      setLocalError('Drop or select at least one photo first.');
      return;
    }

    const needsFal = mode === 'video' || mode === '3d' || (mode === 'puppet' && cutoutMethod === 'fal');
    if (needsFal && !hasFalKey) {
      setLocalError('Add your fal.ai API key in Settings to run AI models (or switch to Instant Local Puppet).');
      return;
    }

    if (mode === 'puppet' && cutoutMethod === 'local') {
      setLocalRunning(true);
      try {
        const pngDataUrl = await removeSimpleBackgroundToPngDataUrl(images[0].url, localTolerance);
        const saved = await pokopuffApi.saveDataUrl(pngDataUrl, `${name || 'puppet'}-cutout`, '.png');
        if (saved.assetUrl.startsWith('pokopuff-asset://')) {
          tempCutoutUrlsRef.current.add(saved.assetUrl);
          flushTempCutouts(saved.assetUrl);
        }
        const comp: CompanionAsset = {
          id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: name.trim() || 'New Puppet',
          kind: 'puppet',
          createdAt: Date.now(),
          sourceImageUrl: images[0].url,
          assetUrl: saved.assetUrl,
          thumbnailUrl: saved.assetUrl,
          videoMatte: { mode: 'alpha' },
          tags: ['2D', 'Local Cutout'],
        };
        onClearJobState();
        setLocalPreview(comp);
        setLocalNotes(['Created instant transparent cutout locally (no API key needed!).']);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : String(err));
      } finally {
        setLocalRunning(false);
      }
      return;
    }

    flushTempCutouts();
    setLocalPreview(null);

    if (mode === 'puppet' && cutoutMethod === 'fal') {
      await onStartFalJob({
        mode: 'puppet',
        name: name.trim() || 'New Puppet',
        req: {
          imageAssetUrl: images[0].url,
          name: name.trim() || 'New Puppet',
          modelId: cutoutFalModel,
        },
      });
    } else if (mode === 'video') {
      await onStartFalJob({
        mode: 'video',
        name: name.trim() || 'Animated Pet',
        req: {
          imageAssetUrl: images[0].url,
          name: name.trim() || 'Animated Pet',
          prompt: motionPrompt,
          modelId: videoModel,
          duration: videoDuration,
          removeBg: removeVideoBg,
        },
      });
    } else if (mode === '3d') {
      await onStartFalJob({
        mode: '3d',
        name: name.trim() || '3D Pet',
        req: {
          imageAssetUrls: images.map((i) => i.url),
          name: name.trim() || '3D Pet',
          modelId: model3d,
          autoRig,
          isolateSubject: isolate3dBg,
          isolationModel: isolate3dBg ? isolationModel3d : 'none',
          resolution: resolution3d,
          textureSize: 2048,
        },
      });
    }
  };

  const handleSaveCompanion = async (companion: CompanionAsset, autoStage: boolean) => {
    tempCutoutUrlsRef.current.delete(companion.assetUrl);
    flushTempCutouts();
    const toSave: CompanionAsset =
      companion.kind === 'model3d'
        ? {
            ...companion,
            model3dMeta: {
              ...companion.model3dMeta,
              defaultOrientation: {
                yawDeg: previewYaw,
                pitchDeg: previewPitch,
                rollDeg: previewRoll,
                zoom: previewZoom,
                offsetY: previewOffsetY,
              },
              defaultQuality: previewQuality,
            },
          }
        : companion;
    setLocalPreview(null);
    resetPreview3d();
    await onCompanionCreated(toSave, autoStage);
  };

  const selected3dModelMeta = FAL_3D_MODELS.find((m) => m.id === model3d) ?? FAL_3D_MODELS[0];
  const falRunning = Boolean(jobState?.running);
  const running = localRunning || falRunning;
  const progress = jobState?.progress ?? null;
  const previewAsset = localPreview ?? jobState?.previewAsset ?? null;
  const notes = localPreview ? localNotes : (jobState?.notes ?? []);
  const errorMsg = localError ?? jobState?.errorMsg ?? null;

  useEffect(() => {
    resetPreview3d();
  }, [previewAsset?.id]);

  const dummyInstance = createDefaultStageInstance(previewAsset?.id || 'preview', {
    behavior: 'perch',
    proceduralMood: 'happy',
    rotationYDeg: previewYaw,
    rotationXDeg: previewPitch,
    rotationZDeg: previewRoll,
    modelZoom: previewZoom,
    modelOffsetY: previewOffsetY,
    modelQuality: previewQuality,
  });

  return (
    <div className="h-full w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(340px,0.92fr)] overflow-y-auto lg:overflow-hidden pokopuff-scroll">
      {/* Left Workbench */}
      <div className="lg:h-full lg:overflow-y-auto pokopuff-scroll p-6 space-y-5 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)]">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-tight">Create a Companion</h1>
          <p className="text-[13px] text-[var(--ink-muted)] mt-0.5">
            Drop a photo of your pet, an animal, or anything fun — turn it into a living 2D puppet, AI video loop, or interactive 3D toy.
          </p>
        </div>

        {/* 4 Mode Selector Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setMode(m.id);
                  setLocalError(null);
                  setLocalNotes([]);
                }}
                className={`p-3.5 rounded-2xl border text-left cursor-pointer transition ${
                  active
                    ? 'bg-[var(--bg-surface)] border-[var(--accent-persimmon)] shadow-[0_3px_0_var(--accent-persimmon)]'
                    : 'bg-[var(--bg-surface)]/70 border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      active
                        ? 'bg-[var(--accent-persimmon)] text-white'
                        : 'bg-[var(--bg-sunken)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-mono-num uppercase px-1.5 py-0.5 rounded bg-[var(--bg-sunken)] text-[var(--ink-muted)] font-semibold">
                    {m.badge}
                  </span>
                </div>
                <div className="font-display text-[14.5px] font-bold">{m.label}</div>
                <div className="text-[11.5px] text-[var(--ink-muted)] leading-snug mt-0.5">
                  {m.desc}
                </div>
              </button>
            );
          })}
        </div>

        {/* Companion Name */}
        <div className="space-y-1.5">
          <label className="text-[12px] font-bold text-[var(--ink-secondary)]">Companion Name</label>
          <input
            type="text"
            className="pokopuff-input max-w-xs"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mochi, Luna, Gizmo..."
          />
        </div>

        {/* Image Dropzone (for Puppet / Video / 3D) */}
        {mode !== 'import' ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[12px] font-bold text-[var(--ink-secondary)]">
                Reference Photo
                {mode === '3d'
                  ? selected3dModelMeta.supportsMultiImage
                    ? `(s) — ${selected3dModelMeta.label} supports 1–4 angle photos`
                    : ` — single clear photo for ${selected3dModelMeta.label}`
                  : ''}
              </label>
              <button
                type="button"
                onClick={handleUseSample}
                className="text-[12px] font-semibold text-[var(--accent-persimmon)] hover:underline cursor-pointer"
              >
                Try sample pup photo
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => e.target.files && void addFiles(e.target.files)}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void addFiles(e.dataTransfer.files);
              }}
              onClick={() => void handleBrowseImages()}
              className={`rounded-2xl border-2 border-dashed p-5 transition cursor-pointer flex flex-col items-center justify-center gap-2 text-center ${
                dragOver
                  ? 'border-[var(--accent-persimmon)] bg-[var(--accent-persimmon)]/5'
                  : 'border-[var(--border-strong)] bg-[var(--bg-sunken)]/70 hover:bg-[var(--bg-sunken)]'
              }`}
            >
              <ImagePlus className="w-6 h-6 text-[var(--ink-muted)]" />
              <div className="text-[13px] font-semibold">
                Drop pet photo(s) here, or click to browse
              </div>
              <div className="text-[11.5px] text-[var(--ink-muted)]">
                Clear full-body shots on a simple background give the cleanest animations &amp; 3D models.
              </div>
            </div>

            {images.length > 0 && (
              <div className="flex flex-wrap gap-2.5">
                {images.map((img, idx) => (
                  <div
                    key={`${img.label}-${idx}`}
                    className="relative w-20 h-20 rounded-xl overflow-hidden border border-[var(--border-strong)] bg-[var(--bg-surface)] group"
                  >
                    <img src={img.url} alt={img.label} className="w-full h-full object-cover" />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setImages((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-[#1F1C18]/80 text-white opacity-0 group-hover:opacity-100 cursor-pointer"
                      aria-label="Remove image"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <input
              ref={importInputRef}
              type="file"
              accept=".glb,.gltf,.webm,.mp4,.mov,.gif,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => void handleImportAssetFile(e.target.files)}
            />
            <button
              onClick={() => void handleImportAssetFile()}
              className="w-full rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-sunken)]/70 hover:bg-[var(--bg-sunken)] p-8 flex flex-col items-center justify-center gap-2.5 cursor-pointer"
            >
              <Upload className="w-7 h-7 text-[var(--accent-persimmon)]" />
              <div className="text-[14px] font-bold">Choose a local .GLB, .WebM, .MP4, .GIF, or .PNG</div>
              <div className="text-[12px] text-[var(--ink-muted)]">
                Copied safely into Pokopuff’s local library so it never breaks if you move the original file.
              </div>
            </button>
          </div>
        )}

        {/* Mode-specific Controls */}
        {mode === 'puppet' && (
          <div className="pokopuff-card p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setCutoutMethod('local')}
                className={`py-2 px-3 rounded-xl border text-[12.5px] font-semibold cursor-pointer ${
                  cutoutMethod === 'local'
                    ? 'bg-[var(--bg-elevated)] border-[var(--accent-persimmon)] shadow-[0_2px_0_var(--accent-persimmon)]'
                    : 'bg-[var(--bg-sunken)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                }`}
              >
                Instant Local Cutout
              </button>
              <button
                onClick={() => setCutoutMethod('fal')}
                className={`py-2 px-3 rounded-xl border text-[12.5px] font-semibold cursor-pointer ${
                  cutoutMethod === 'fal'
                    ? 'bg-[var(--bg-elevated)] border-[var(--accent-persimmon)] shadow-[0_2px_0_var(--accent-persimmon)]'
                    : 'bg-[var(--bg-sunken)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                }`}
              >
                HD Fur Cutout (BiRefNet)
              </button>
            </div>
            {cutoutMethod === 'local' ? (
              <NumericSlider
                label="Edge Tolerance"
                value={localTolerance}
                min={10}
                max={120}
                step={1}
                decimals={0}
                resetValue={34}
                onChange={(val) => setLocalTolerance(Math.round(val))}
              />
            ) : (
              <div className="space-y-1.5">
                <label className="text-[12px] font-bold text-[var(--ink-secondary)]">
                  Edge Recognition Model
                </label>
                <select
                  className="pokopuff-input"
                  value={cutoutFalModel}
                  onChange={(e) => setCutoutFalModel(e.target.value)}
                >
                  {FAL_ISOLATION_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.badge}) — {m.description}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {mode === 'video' && (
          <div className="pokopuff-card p-4 space-y-3.5">
            <div className="space-y-1.5">
              <label className="text-[12px] font-bold text-[var(--ink-secondary)]">Video Model</label>
              <select
                className="pokopuff-input"
                value={videoModel}
                onChange={(e) => setVideoModel(e.target.value)}
              >
                {FAL_VIDEO_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} — {m.description}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-bold text-[var(--ink-secondary)]">Motion Style</label>
              <div className="flex flex-wrap gap-1.5">
                {MOTION_PROMPT_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    onClick={() => setMotionPrompt(p.prompt)}
                    className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border cursor-pointer ${
                      motionPrompt === p.prompt
                        ? 'bg-[var(--accent-persimmon)] text-white border-[var(--accent-persimmon-deep)]'
                        : 'bg-[var(--bg-sunken)] text-[var(--ink-secondary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                className="pokopuff-input resize-none mt-1.5 text-[12.5px]"
                value={motionPrompt}
                onChange={(e) => setMotionPrompt(e.target.value)}
                placeholder="Describe how your pet should move..."
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-2 text-[12px]">
                <span className="font-semibold text-[var(--ink-secondary)]">Duration</span>
                <select
                  className="pokopuff-input w-20 py-1 font-mono-num"
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(Number(e.target.value))}
                >
                  <option value={5}>5s</option>
                  <option value={10}>10s</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-[12px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeVideoBg}
                  onChange={(e) => setRemoveVideoBg(e.target.checked)}
                  className="accent-[var(--accent-persimmon)] w-4 h-4"
                />
                Remove video background (BiRefNet)
              </label>
            </div>
          </div>
        )}

        {mode === '3d' && (
          <div className="pokopuff-card p-4 space-y-3.5">
            <div className="space-y-1.5">
              <label className="text-[12px] font-bold text-[var(--ink-secondary)]">3D Model</label>
              <select
                className="pokopuff-input"
                value={model3d}
                onChange={(e) => setModel3d(e.target.value)}
              >
                {FAL_3D_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.badge}) — {m.description}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)] space-y-2.5">
              <label className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[var(--ink-primary)] cursor-pointer">
                <span>Pre-3D Edge &amp; Background Cleanup</span>
                <input
                  type="checkbox"
                  checked={isolate3dBg}
                  onChange={(e) => setIsolate3dBg(e.target.checked)}
                  className="accent-[var(--accent-persimmon)] w-4 h-4"
                />
              </label>
              <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                Runs a dedicated subject-recognition cutout pass before 3D sculpting so busy backgrounds never melt into fur, ears, or paws.
              </p>
              {isolate3dBg && (
                <select
                  className="pokopuff-input text-[12px] py-1.5"
                  value={isolationModel3d}
                  onChange={(e) => setIsolationModel3d(e.target.value)}
                  aria-label="Pre-3D edge recognition model"
                >
                  {FAL_ISOLATION_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.badge}) — {m.description}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[12px]">
                <span className="font-semibold text-[var(--ink-secondary)]">Mesh Detail</span>
                <select
                  className="pokopuff-input w-44 py-1 text-[12px]"
                  value={resolution3d}
                  onChange={(e) => setResolution3d(Number(e.target.value))}
                >
                  <option value={512}>Fast (Low Poly)</option>
                  <option value={1024}>Balanced (Recommended)</option>
                  <option value={1536}>Ultra (High Detail)</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-[12px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRig}
                  onChange={(e) => setAutoRig(e.target.checked)}
                  className="accent-[var(--accent-persimmon)] w-4 h-4"
                />
                Try Meshy auto-rig
              </label>
            </div>

            <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed">
              Even unrigged pets come alive automatically with Pokopuff’s 3D Life Engine (breathing, hops, waddle patrol, blinks &amp; cursor gaze). Auto-rigging is best for biped/humanoid figures.
            </p>
          </div>
        )}

        {/* Missing API key prompt */}
        {!hasFalKey && (mode === 'video' || mode === '3d' || (mode === 'puppet' && cutoutMethod === 'fal')) && (
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--accent-marigold-soft)] border border-[var(--accent-marigold)]/40 text-[12.5px]">
            <div className="flex items-center gap-2 text-[var(--ink-primary)] font-medium">
              <KeyRound className="w-4 h-4 text-[var(--accent-marigold)] shrink-0" />
              Connect your fal.ai API key to generate AI videos &amp; 3D models.
            </div>
            <button
              onClick={onOpenSettings}
              className="shrink-0 px-3 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[12px] font-semibold cursor-pointer"
            >
              Add Key
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-[#FCEAE6] border border-[#E85D3F]/40 text-[#9B2D16] text-[12.5px] font-medium">
            {errorMsg}
          </div>
        )}

        {mode !== 'import' && (
          <button
            className="pokopuff-btn-primary w-full py-3 text-[14px]"
            onClick={() => void handleGenerate()}
            disabled={running}
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {progress?.status || 'Creating companion...'}
              </>
            ) : mode === 'puppet' ? (
              cutoutMethod === 'local'
                ? 'Make Live Puppet Now'
                : `Cut Out with ${cutoutFalModel.includes('bria') ? 'Bria RMBG 2.0' : 'BiRefNet v2 Heavy'}`
            ) : mode === 'video' ? (
              'Generate Live AI Animation'
            ) : (
              'Sculpt 3D Companion (.GLB)'
            )}
          </button>
        )}
      </div>

      {/* Right Live Preview Stage */}
      <div className="lg:h-full flex flex-col p-6 gap-4 bg-[var(--bg-canvas)] lg:overflow-y-auto pokopuff-scroll">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-[17px] font-bold">Live Preview</h2>
            <p className="text-[12px] text-[var(--ink-muted)]">
              {previewAsset?.kind === 'model3d'
                ? 'Drag to spin your 3D model'
                : 'Preview with transparent backdrop'}
            </p>
          </div>
          {previewAsset && (
            <span className="text-[11px] font-mono-num uppercase px-2 py-0.5 rounded-full bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] font-semibold">
              Ready
            </span>
          )}
        </div>

        <div className="flex-1 min-h-[280px] rounded-[22px] pokopuff-checker-grid border border-[var(--border-strong)] flex items-center justify-center relative overflow-hidden p-4">
          {previewAsset ? (
            <CompanionRenderer
              companion={previewAsset}
              instance={dummyInstance}
              sizePx={260}
              orbitInteractive={previewAsset.kind === 'model3d' || previewAsset.kind === 'procedural3d'}
              onModelStats={setPreviewStats}
            />
          ) : images[0] ? (
            <img
              src={images[0].url}
              alt="Reference preview"
              className="max-h-[260px] max-w-[260px] object-contain rounded-2xl shadow-lg border-4 border-[#FFFDF9]"
            />
          ) : (
            <div className="text-center max-w-xs space-y-1.5">
              <p className="font-display text-[16px] font-semibold text-[var(--ink-secondary)]">
                Your creation appears here
              </p>
              <p className="text-[12px] text-[var(--ink-muted)]">
                Pick a photo on the left or try the sample pup to test Instant Live Puppet right now.
              </p>
            </div>
          )}
        </div>

        {/* Live fal.ai Queue Progress */}
        {progress && falRunning && (
          <div className="pokopuff-card p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[12.5px]">
              <span className="font-semibold truncate">{progress.status}</span>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-num text-[var(--ink-muted)]">{progress.percent}%</span>
                <button
                  type="button"
                  onClick={() => void onCancelFalJob()}
                  className="px-2 py-0.5 rounded-md border border-[var(--border-strong)] text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--accent-persimmon)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
            <div className="w-full h-2 rounded-full bg-[var(--bg-sunken)] overflow-hidden">
              <div
                className="h-full bg-[var(--accent-persimmon)] transition-all duration-300"
                style={{ width: `${Math.max(4, progress.percent)}%` }}
              />
            </div>
            {progress.logs.length > 0 && (
              <div className="font-mono-num text-[10.5px] text-[var(--ink-muted)] bg-[var(--bg-sunken)] rounded-lg p-2 max-h-20 overflow-y-auto">
                {progress.logs.map((l, i) => (
                  <div key={i}>{l}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Orient & Optimize Before Saving (3D GLB) */}
        {previewAsset?.kind === 'model3d' && (
          <div className="pokopuff-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Orient &amp; Optimize
              </span>
              {previewStats && (
                <span className="text-[10.5px] font-mono-num text-[var(--ink-secondary)]">
                  {previewStats.activeTriangles < previewStats.originalTriangles
                    ? `${Math.round(previewStats.originalTriangles / 1000)}k → ${Math.round(previewStats.activeTriangles / 1000)}k tris`
                    : `${Math.round(previewStats.activeTriangles / 1000)}k tris`}
                  {previewStats.optimizedTexturePx > 0
                    ? ` · ${previewStats.optimizedTexturePx}px tex`
                    : ''}
                </span>
              )}
            </div>

            <div className="grid grid-cols-5 gap-1">
              <button
                type="button"
                onClick={() => setPreviewYaw((v) => ((v - 90 + 540) % 360) - 180)}
                className="py-1 rounded-lg text-[11px] font-semibold border border-[var(--border-subtle)] bg-[var(--bg-sunken)] hover:bg-[var(--border-subtle)] cursor-pointer"
              >
                -90° Y
              </button>
              <button
                type="button"
                onClick={() => setPreviewYaw((v) => ((v + 90 + 540) % 360) - 180)}
                className="py-1 rounded-lg text-[11px] font-semibold border border-[var(--border-subtle)] bg-[var(--bg-sunken)] hover:bg-[var(--border-subtle)] cursor-pointer"
              >
                +90° Y
              </button>
              <button
                type="button"
                onClick={() => setPreviewPitch((v) => (v === -90 ? 0 : -90))}
                className={`py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  previewPitch === -90
                    ? 'bg-[var(--bg-elevated)] border-[var(--accent-persimmon)] text-[var(--ink-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] hover:bg-[var(--border-subtle)]'
                }`}
              >
                Stand Up
              </button>
              <button
                type="button"
                onClick={() => setPreviewRoll((v) => (v === 180 ? 0 : 180))}
                className={`py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  previewRoll === 180
                    ? 'bg-[var(--bg-elevated)] border-[var(--accent-persimmon)] text-[var(--ink-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] hover:bg-[var(--border-subtle)]'
                }`}
              >
                Flip Z
              </button>
              <button
                type="button"
                onClick={resetPreview3d}
                className="py-1 rounded-lg text-[11px] font-semibold border border-[var(--border-subtle)] bg-[var(--bg-sunken)] text-[var(--ink-muted)] hover:text-[var(--accent-persimmon)] cursor-pointer"
              >
                Reset
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {(['auto', 'eco', 'balanced', 'original'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setPreviewQuality(q)}
                  className={`py-1 rounded-lg text-[11px] font-semibold capitalize border cursor-pointer ${
                    previewQuality === q
                      ? 'bg-[var(--accent-persimmon)] text-white border-[var(--accent-persimmon-deep)]'
                      : 'bg-[var(--bg-sunken)] text-[var(--ink-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Result Notes & Save CTA */}
        {previewAsset && (
          <div className="pokopuff-card p-4 space-y-3">
            {notes.length > 0 && (
              <ul className="space-y-1">
                {notes.map((n, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[12px] text-[var(--ink-secondary)]">
                    <Check className="w-3.5 h-3.5 text-[var(--accent-sage)] shrink-0 mt-0.5" />
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                className="pokopuff-btn-secondary text-[13px]"
                onClick={() => void handleSaveCompanion(previewAsset, false)}
              >
                Save to Cast
              </button>
              <button
                className="pokopuff-btn-primary text-[13px]"
                onClick={() => void handleSaveCompanion(previewAsset, true)}
              >
                Save &amp; Put on Stage
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
