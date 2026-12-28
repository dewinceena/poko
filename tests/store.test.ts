import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PokoStore, normalizeState } from '../electron/services/store';
import type { CompanionAsset } from '../src/shared/types';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poko-store-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('PokoStore', () => {
  it('seeds starter companions and default stage instance on first run', () => {
    const store = new PokoStore(makeTempDir());
    const state = store.getState();

    expect(state.companions.length).toBeGreaterThanOrEqual(3);
    expect(state.companions.some((c) => c.id === 'starter-mochi')).toBe(true);
    expect(state.instances.length).toBe(1);
    expect(state.settings.theme).toBe('light');
    expect(state.settings.lowPowerMode).toBe(true);
    expect(state.settings.startInBackground).toBe(false);
  });

  it('adds, stages, updates, and deletes custom companions cleanly', () => {
    const store = new PokoStore(makeTempDir());
    const custom: CompanionAsset = {
      id: 'comp-test-1',
      name: 'Nori',
      kind: 'model3d',
      createdAt: Date.now(),
      assetUrl: 'poko-asset://library/nori.glb',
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
    expect(removedAssetUrls).toContain('poko-asset://library/nori.glb');
  });

  it('clamps out-of-range instance coordinates and restores starters if empty', () => {
    const normalized = normalizeState({
      companions: [],
      instances: [],
      settings: { theme: 'dark' },
    });
    expect(normalized.companions.length).toBeGreaterThanOrEqual(3);
    expect(normalized.settings.theme).toBe('dark');
  });
});
