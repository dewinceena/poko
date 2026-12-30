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

    expect(state.companions.length).toBeGreaterThanOrEqual(3);
    expect(state.companions.some((c) => c.id === 'starter-mochi')).toBe(true);
    expect(state.instances.length).toBe(1);
    expect(state.settings.theme).toBe('light');
    expect(state.settings.lowPowerMode).toBe(true);
    expect(state.settings.startInBackground).toBe(false);
    expect(state.settings.overlayEnabled).toBe(false);
    expect(state.settings.overlayInteractive).toBe(false);
    expect(state.settings.dodgeCursorMode).toBe('off');
    expect(state.settings.globalShortcuts).toBe(true);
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
});
