import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  countGeometryTriangles,
  decimateBufferGeometry,
  inspectObject3d,
  optimizeGlbScene,
} from '../src/renderer/components/glbOptimizer';

describe('glbOptimizer', () => {
  it('counts triangles accurately on indexed and non-indexed geometries', () => {
    const indexed = new THREE.BoxGeometry(1, 1, 1);
    expect(countGeometryTriangles(indexed)).toBe(12);

    const nonIndexed = indexed.toNonIndexed();
    expect(countGeometryTriangles(nonIndexed)).toBe(12);

    indexed.dispose();
    nonIndexed.dispose();
  });

  it('decimates high-poly geometry rapidly using spatial vertex clustering while preserving attributes', () => {
    const high = new THREE.SphereGeometry(1, 120, 90);
    const origTris = countGeometryTriangles(high);
    expect(origTris).toBeGreaterThan(20_000);

    const simplified = decimateBufferGeometry(high, 3000);
    const newTris = countGeometryTriangles(simplified);

    expect(newTris).toBeGreaterThan(100);
    expect(newTris).toBeLessThan(origTris * 0.4);
    expect(simplified.getAttribute('position')).toBeDefined();
    expect(simplified.getAttribute('normal')).toBeDefined();
    expect(simplified.getAttribute('uv')).toBeDefined();
    expect(simplified.getIndex()).toBeDefined();

    high.dispose();
    simplified.dispose();
  });

  it('optimizes static scenes by preset and converts MeshPhysicalMaterial', () => {
    const buildTestScene = () => {
      const group = new THREE.Group();
      const geo = new THREE.SphereGeometry(1, 200, 130);
      const albedo = new THREE.Texture();
      const normal = new THREE.Texture();
      const rough = new THREE.Texture();
      const mat = new THREE.MeshPhysicalMaterial({
        color: '#ffaa55',
        map: albedo,
        normalMap: normal,
        roughnessMap: rough,
      });
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);
      return { group, mesh };
    };

    // eco mode: decimates aggressively, converts physical -> standard, strips detail maps
    const eco = buildTestScene();
    const ecoStats = optimizeGlbScene(eco.group, 'eco', true);
    expect(ecoStats.wasOptimized).toBe(true);
    expect(ecoStats.activeTriangles).toBeLessThan(ecoStats.originalTriangles * 0.7);
    expect(eco.mesh.material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(eco.mesh.material).not.toBeInstanceOf(THREE.MeshPhysicalMaterial);
    const ecoMat = eco.mesh.material as THREE.MeshStandardMaterial;
    expect(ecoMat.map).not.toBeNull();
    expect(ecoMat.normalMap).toBeNull();
    expect(ecoMat.roughnessMap).toBeNull();

    // original mode: leaves triangle count and material type untouched
    const orig = buildTestScene();
    const origStats = optimizeGlbScene(orig.group, 'original', false);
    expect(origStats.activeTriangles).toBe(origStats.originalTriangles);
    expect(orig.mesh.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);

    // auto mode: decimates heavy static meshes and simplifies physical materials while keeping normalMap
    const auto = buildTestScene();
    const autoStats = optimizeGlbScene(auto.group, 'auto', true);
    expect(autoStats.wasOptimized).toBe(true);
    expect(autoStats.activeTriangles).toBeLessThan(autoStats.originalTriangles);
    expect(auto.mesh.material).not.toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect((auto.mesh.material as THREE.MeshStandardMaterial).normalMap).not.toBeNull();
  });

  it('never decimates SkinnedMesh geometry so skeletal weights stay intact', () => {
    const group = new THREE.Group();
    const geo = new THREE.SphereGeometry(1, 120, 90);
    const vertCount = geo.getAttribute('position').count;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(vertCount * 4), 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(vertCount * 4), 4));
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const skinned = new THREE.SkinnedMesh(geo, mat);
    group.add(skinned);

    const before = inspectObject3d(group);
    expect(before.skinned).toBe(true);

    const stats = optimizeGlbScene(group, 'eco', true);
    expect(stats.skinned).toBe(true);
    expect(stats.activeTriangles).toBe(stats.originalTriangles);

    geo.dispose();
    mat.dispose();
  });
});
