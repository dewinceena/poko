import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PokopuffStore, normalizeState } from '../electron/services/store';
import type { CompanionAsset } from '../src/shared/types';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokopuff-store-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('PokopuffStore', () => {
  it('seeds starter companions and default stage instance on first run', () => {
    const store = new PokopuffStore(makeTempDir());
    const state = store.getState();

    expect(state.companions.length).toBe(16);
    expect(state.companions.filter((c) => c.kind === 'procedural3d').length).toBe(12);
    expect(state.companions.filter((c) => c.kind === 'puppet').length).toBe(4);
    expect(state.companions.some((c) => c.id === 'starter-mochi')).toBe(true);
    expect(state.companions.some((c) => c.id === 'starter-yuzu')).toBe(true);
    expect(state.companions.some((c) => c.id === 'starter-ramen')).toBe(true);
    expect(state.instances.length).toBe(1);
    expect(state.settings.theme).toBe('light');
    expect(state.settings.lowPowerMode).toBe(true);
    expect(state.settings.startInBackground).toBe(false);
    expect(state.settings.overlayEnabled).toBe(false);
    expect(state.settings.overlayInteractive).toBe(false);
    expect(state.settings.dodgeCursorMode).toBe('off');
    expect(state.settings.globalShortcuts).toBe(true);
    expect(state.settings.autoIsolate3dBg).toBe(true);
    expect(state.settings.default3dModel).toBe('tripo3d/h3.5/image-to-3d');
    expect(state.settings.settingsVersion).toBe(2);
  });

  it('adds, stages, updates, and deletes custom companions cleanly', () => {
    const store = new PokopuffStore(makeTempDir());
    const custom: CompanionAsset = {
      id: 'comp-test-1',
      name: 'Nori',
      kind: 'model3d',
      createdAt: Date.now(),
      assetUrl: 'pokopuff-asset://library/nori.glb',
      videoMatte: { mode: 'alpha' },
    };

    const afterAdd = store.addCompanion(custom, true);
    expect(afterAdd.companions.some((c) => c.id === 'comp-test-1')).toBe(true);
    expect(afterAdd.instances.some((i) => i.companionId === 'comp-test-1')).toBe(true);

    const afterUpdate = store.updateCompanion({ ...custom, name: 'Nori 3D' });
    expect(afterUpdate.companions.find((c) => c.id === 'comp-test-1')?.name).toBe('Nori 3D');

    const { state: afterDelete, removedAssetUrls } = store.deleteCompanion('comp-test-1');
    expect(afterDelete.companions.some((c) => c.id === 'comp-test-1')).toBe(false);
    expect(afterDelete.instances.some((i) => i.companionId === 'comp-test-1')).toBe(false);
    expect(removedAssetUrls).toContain('pokopuff-asset://library/nori.glb');
  });

  it('clamps out-of-range instance coordinates and migrates legacy dodgeCursorMode to off', () => {
    const migrated = normalizeState({
      companions: [],
      instances: [],
      settings: { theme: 'dark', dodgeCursorMode: 'dodge' },
    });
    expect(migrated.companions.length).toBeGreaterThanOrEqual(3);
    expect(migrated.settings.theme).toBe('dark');
    expect(migrated.settings.dodgeCursorMode).toBe('off');
    expect(migrated.settings.settingsVersion).toBe(2);
    expect(migrated.settings.globalShortcuts).toBe(true);

    const preserved = normalizeState({
      companions: [],
      instances: [],
      settings: { settingsVersion: 2, dodgeCursorMode: 'ghost' },
    });
    expect(preserved.settings.dodgeCursorMode).toBe('ghost');
    expect(preserved.settings.settingsVersion).toBe(2);
  });

  it('encrypts falApiKey at rest when a SecretCodec is provided and decrypts on reload', () => {
    const dir = makeTempDir();
    const codec = {
      encrypt: (plain: string) => Buffer.from(plain, 'utf8').toString('base64'),
      decrypt: (cipher: string) => Buffer.from(cipher, 'base64').toString('utf8'),
    };
    const secret = 'fal_secret_token_xyz_123';

    const store1 = new PokopuffStore(dir, codec);
    store1.updateSettings({ falApiKey: secret });
    expect(store1.getState().settings.falApiKey).toBe(secret);

    const diskRaw = fs.readFileSync(path.join(dir, 'pokopuff-state.json'), 'utf8');
    expect(diskRaw).not.toContain(secret);
    expect(diskRaw).toContain('"enc:');

    const store2 = new PokopuffStore(dir, codec);
    expect(store2.getState().settings.falApiKey).toBe(secret);
    expect(store2.getEffectiveFalKey()).toBe(secret);
  });

  it('merges newly added starter pets into legacy states without removing custom companions', () => {
    const legacy = normalizeState({
      companions: [
        {
          id: 'starter-mochi',
          name: 'Mochi',
          kind: 'procedural3d',
          createdAt: 1,
          assetUrl: 'builtin://mochi-shiba',
          videoMatte: { mode: 'alpha' },
          builtIn: true,
        },
        {
          id: 'comp-user-1',
          name: 'Custom Pup',
          kind: 'model3d',
          createdAt: 2,
          assetUrl: 'pokopuff-asset://library/pup.glb',
          videoMatte: { mode: 'alpha' },
        },
      ],
      instances: [
        {
          id: 'inst-custom',
          companionId: 'comp-user-1',
          enabled: true,
          monitorId: 'primary',
          x: 50,
          y: 50,
          scale: 1,
          flipX: false,
          opacity: 1,
          zIndex: 10,
          behavior: 'patrol',
          energy: 1,
          transition: 'pop',
          presence: 'always',
          peekEveryMinutes: 1,
          peekDurationSeconds: 10,
          scheduleStart: '09:00',
          scheduleEnd: '18:00',
          breakEveryMinutes: 45,
          proceduralMood: 'dance',
          rotationYDeg: 999,
          bounceAmplitude: 5,
          autoSpinSpeed: -9,
          lightingPreset: 'neon',
          motionRangePx: 900,
        },
      ],
      settings: { settingsVersion: 2 },
    });

    expect(legacy.companions.length).toBe(17);
    expect(legacy.companions.some((c) => c.id === 'comp-user-1')).toBe(true);
    expect(legacy.companions.some((c) => c.id === 'starter-ember')).toBe(true);
    expect(legacy.companions.some((c) => c.id === 'starter-corgi')).toBe(true);

    const inst = legacy.instances[0];
    expect(inst.rotationYDeg).toBe(180);
    expect(inst.bounceAmplitude).toBe(2);
    expect(inst.autoSpinSpeed).toBe(-3);
    expect(inst.lightingPreset).toBe('neon');
    expect(inst.motionRangePx).toBe(360);
  });

  it('clamps new 3D orientation/quality fields and applies defaultOrientation on addCompanion', () => {
    const store = new PokopuffStore(makeTempDir());
    const oriented: CompanionAsset = {
      id: 'comp-oriented-1',
      name: 'Sculpted Cat',
      kind: 'model3d',
      createdAt: Date.now(),
      assetUrl: 'pokopuff-asset://library/cat.glb',
      videoMatte: { mode: 'alpha' },
      model3dMeta: {
        defaultOrientation: {
          yawDeg: 90,
          pitchDeg: -90,
          rollDeg: 180,
          zoom: 1.35,
          offsetY: -0.1,
        },
        defaultQuality: 'eco',
      },
    };

    const next = store.addCompanion(oriented, true);
    const staged = next.instances.find((i) => i.companionId === 'comp-oriented-1');
    expect(staged).toBeDefined();
    expect(staged?.rotationYDeg).toBe(90);
    expect(staged?.rotationXDeg).toBe(-90);
    expect(staged?.rotationZDeg).toBe(180);
    expect(staged?.modelZoom).toBe(1.35);
    expect(staged?.modelOffsetY).toBe(-0.1);
    expect(staged?.modelQuality).toBe('eco');

    const clamped = normalizeState({
      companions: [oriented],
      instances: [
        {
          ...staged!,
          rotationXDeg: -999,
          rotationZDeg: 999,
          modelZoom: 5,
          modelOffsetY: -3,
          targetFps: 240,
        },
      ],
      settings: { settingsVersion: 2 },
    });
    const ci = clamped.instances[0];
    expect(ci.rotationXDeg).toBe(-180);
    expect(ci.rotationZDeg).toBe(180);
    expect(ci.modelZoom).toBe(1.8);
    expect(ci.modelOffsetY).toBe(-0.6);
    expect(ci.targetFps).toBe(60);
  });
});
