import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings, CompanionAsset, LightingPreset, ModelQualityPreset, PokopuffState, StageInstance } from '../../src/shared/types';
import { DEFAULT_SETTINGS, createDefaultStageInstance, createInitialState, createStarterCompanions, extractCompanionStageDefaults } from '../../src/shared/starters';

const VALID_LIGHTING_PRESETS = new Set<LightingPreset>(['warm', 'studio', 'sunset', 'neon', 'soft']);
const VALID_MODEL_QUALITIES = new Set<ModelQualityPreset>(['auto', 'eco', 'balanced', 'original']);

function clampNum(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeState(raw: unknown): PokopuffState {
  const fallback = createInitialState();
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }

  const obj = raw as Partial<PokopuffState>;
  const rawSettings: Partial<AppSettings> =
    obj.settings && typeof obj.settings === 'object' ? obj.settings : {};
  const rawVersion = Number(rawSettings.settingsVersion ?? 1);
  const migratedFromV1 = !Number.isFinite(rawVersion) || rawVersion < 2;
  const dodgeMode = migratedFromV1
    ? 'off'
    : rawSettings.dodgeCursorMode === 'dodge' ||
        rawSettings.dodgeCursorMode === 'ghost' ||
        rawSettings.dodgeCursorMode === 'off'
      ? rawSettings.dodgeCursorMode
      : DEFAULT_SETTINGS.dodgeCursorMode;
  const globalShortcuts =
    typeof rawSettings.globalShortcuts === 'boolean'
      ? rawSettings.globalShortcuts
      : DEFAULT_SETTINGS.globalShortcuts;

  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    dodgeCursorMode: dodgeMode,
    globalShortcuts,
    settingsVersion: 2,
  };

  let companions: CompanionAsset[] = Array.isArray(obj.companions)
    ? obj.companions.filter((c): c is CompanionAsset => Boolean(c && c.id && c.name && c.assetUrl))
    : [];

  // Always ensure all built-in starter companions are available without losing custom pets.
  const builtInStarters = createStarterCompanions();
  if (companions.length === 0) {
    companions = builtInStarters;
  } else {
    const existingIds = new Set(companions.map((c) => c.id));
    for (const starter of builtInStarters) {
      if (!existingIds.has(starter.id)) {
        companions.push(starter);
      }
    }
  }

  const companionIds = new Set(companions.map((c) => c.id));
  const instances: StageInstance[] = Array.isArray(obj.instances)
    ? obj.instances
        .filter((inst): inst is StageInstance => Boolean(inst && inst.id && companionIds.has(inst.companionId)))
        .map((inst) => ({
          ...createDefaultStageInstance(inst.companionId),
          ...inst,
          x: clampNum(inst.x, 84, 0, 100),
          y: clampNum(inst.y, 80, 0, 100),
          scale: clampNum(inst.scale, 1, 0.35, 2.5),
          opacity: clampNum(inst.opacity, 1, 0.2, 1),
          zIndex: Math.round(clampNum(inst.zIndex, 10, 1, 100)),
          energy: clampNum(inst.energy, 1, 0.2, 2.5),
          bounceAmplitude: clampNum(inst.bounceAmplitude, 1, 0, 2),
          swayAmplitude: clampNum(inst.swayAmplitude, 1, 0, 2),
          breathAmplitude: clampNum(inst.breathAmplitude, 1, 0, 2),
          rotationYDeg: clampNum(inst.rotationYDeg, 0, -180, 180),
          rotationXDeg: clampNum(inst.rotationXDeg, 0, -180, 180),
          rotationZDeg: clampNum(inst.rotationZDeg, 0, -180, 180),
          modelZoom: clampNum(inst.modelZoom, 1, 0.5, 1.8),
          modelOffsetY: clampNum(inst.modelOffsetY, 0, -0.6, 0.6),
          modelQuality:
            inst.modelQuality && VALID_MODEL_QUALITIES.has(inst.modelQuality)
              ? inst.modelQuality
              : 'auto',
          targetFps: Math.round(clampNum(inst.targetFps, 0, 0, 60)),
          autoSpinSpeed: clampNum(inst.autoSpinSpeed, 0, -3, 3),
          clipSpeed: clampNum(inst.clipSpeed, 1, 0.2, 2.5),
          idleMotionOn3d: typeof inst.idleMotionOn3d === 'boolean' ? inst.idleMotionOn3d : true,
          lightingPreset:
            inst.lightingPreset && VALID_LIGHTING_PRESETS.has(inst.lightingPreset)
              ? inst.lightingPreset
              : 'warm',
          showShadow: typeof inst.showShadow === 'boolean' ? inst.showShadow : true,
          motionRangePx: Math.round(clampNum(inst.motionRangePx, 135, 40, 360)),
          playbackRate: clampNum(inst.playbackRate, 1, 0.25, 2.5),
        }))
    : [];

  return { companions, instances, settings };
}

export interface SecretCodec {
  encrypt(plain: string): string | null;
  decrypt(cipher: string): string | null;
}

const ENC_PREFIX = 'enc:';

export class PokopuffStore {
  private state: PokopuffState;
  private filePath: string;
  private secretCodec?: SecretCodec;

  constructor(userDataDir: string, secretCodec?: SecretCodec) {
    this.filePath = path.join(userDataDir, 'pokopuff-state.json');
    this.secretCodec = secretCodec;
    this.state = this.load();
  }

  private decodeSecret(stored: string): { value: string; needsRewrite: boolean } {
    if (!stored) return { value: '', needsRewrite: false };
    if (stored.startsWith(ENC_PREFIX)) {
      if (!this.secretCodec) return { value: '', needsRewrite: false };
      try {
        const decrypted = this.secretCodec.decrypt(stored.slice(ENC_PREFIX.length));
        return { value: decrypted ?? '', needsRewrite: false };
      } catch {
        return { value: '', needsRewrite: false };
      }
    }
    // Plaintext key on disk: encrypt on next write when codec is available.
    return { value: stored, needsRewrite: Boolean(this.secretCodec) };
  }

  private encodeSecret(plain: string): string {
    if (!plain || !this.secretCodec) return plain;
    try {
      const encrypted = this.secretCodec.encrypt(plain);
      if (encrypted) return `${ENC_PREFIX}${encrypted}`;
    } catch {
      // Fall back to plaintext only if OS keyring encryption fails.
    }
    return plain;
  }

  private load(): PokopuffState {
    try {
      if (!fs.existsSync(this.filePath)) {
        const initial = createInitialState();
        this.writeAtomic(initial);
        return initial;
      }
      const text = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(text);
      const normalized = normalizeState(parsed);
      const decoded = this.decodeSecret(normalized.settings.falApiKey);
      normalized.settings.falApiKey = decoded.value;
      if (decoded.needsRewrite && decoded.value) {
        this.writeAtomic(normalized);
      }
      return normalized;
    } catch {
      const initial = createInitialState();
      this.writeAtomic(initial);
      return initial;
    }
  }

  private writeAtomic(state: PokopuffState): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const persisted: PokopuffState = {
      ...state,
      settings: {
        ...state.settings,
        falApiKey: this.encodeSecret(state.settings.falApiKey),
      },
    };
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(persisted, null, 2), 'utf-8');
    fs.renameSync(tmp, this.filePath);
  }

  getState(): PokopuffState {
    return structuredClone(this.state);
  }

  getEffectiveFalKey(): string {
    return (this.state.settings.falApiKey || process.env.FAL_KEY || '').trim();
  }

  saveState(partial: Partial<PokopuffState>): PokopuffState {
    const merged: PokopuffState = normalizeState({
      companions: partial.companions ?? this.state.companions,
      instances: partial.instances ?? this.state.instances,
      settings: partial.settings ? { ...this.state.settings, ...partial.settings } : this.state.settings,
    });
    this.state = merged;
    this.writeAtomic(merged);
    return this.getState();
  }

  updateSettings(partial: Partial<AppSettings>): PokopuffState {
    return this.saveState({
      settings: { ...this.state.settings, ...partial },
    });
  }

  addCompanion(companion: CompanionAsset, autoStage = true): PokopuffState {
    const companions = [companion, ...this.state.companions.filter((c) => c.id !== companion.id)];
    let instances = [...this.state.instances];
    if (autoStage && !instances.some((i) => i.companionId === companion.id)) {
      const offset = (instances.length % 4) * 14;
      instances.push(
        createDefaultStageInstance(companion.id, {
          x: Math.max(15, Math.min(88, 84 - offset)),
          y: 80,
          behavior: companion.kind === 'video' ? 'perch' : 'perch',
          ...extractCompanionStageDefaults(companion),
        })
      );
    }
    return this.saveState({ companions, instances });
  }

  updateCompanion(companion: CompanionAsset): PokopuffState {
    const companions = this.state.companions.map((c) => (c.id === companion.id ? companion : c));
    return this.saveState({ companions });
  }

  deleteCompanion(companionId: string): { state: PokopuffState; removedAssetUrls: string[] } {
    const target = this.state.companions.find((c) => c.id === companionId);
    const removedAssetUrls: string[] = [];
    if (target) {
      if (target.assetUrl) removedAssetUrls.push(target.assetUrl);
      if (target.sourceImageUrl && target.sourceImageUrl !== target.assetUrl) {
        removedAssetUrls.push(target.sourceImageUrl);
      }
      if (target.thumbnailUrl && target.thumbnailUrl !== target.assetUrl) {
        removedAssetUrls.push(target.thumbnailUrl);
      }
    }
    const companions = this.state.companions.filter((c) => c.id !== companionId);
    const instances = this.state.instances.filter((i) => i.companionId !== companionId);
    const state = this.saveState({ companions, instances });
    return { state, removedAssetUrls };
  }

  upsertInstance(instance: StageInstance): PokopuffState {
    const exists = this.state.instances.some((i) => i.id === instance.id);
    const instances = exists
      ? this.state.instances.map((i) => (i.id === instance.id ? instance : i))
      : [...this.state.instances, instance];
    return this.saveState({ instances });
  }

  deleteInstance(instanceId: string): PokopuffState {
    const instances = this.state.instances.filter((i) => i.id !== instanceId);
    return this.saveState({ instances });
  }
}
