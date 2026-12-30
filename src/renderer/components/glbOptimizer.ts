import * as THREE from 'three';
import type { Model3dStats, ModelQualityPreset } from '../../shared/types';

export interface OptimizationBudget {
  triggerTriangles: number;
  targetTriangles: number;
  maxTexturePx: number;
  stripDetailMaps: boolean;
  simplifyPhysical: boolean;
}

export function getOptimizationBudget(
  preset: ModelQualityPreset,
  lowPowerMode: boolean
): OptimizationBudget {
  switch (preset) {
    case 'eco':
      return {
        triggerTriangles: 16_000,
        targetTriangles: 14_000,
        maxTexturePx: 512,
        stripDetailMaps: true,
        simplifyPhysical: true,
      };
    case 'balanced':
      return {
        triggerTriangles: 75_000,
        targetTriangles: 55_000,
        maxTexturePx: 1024,
        stripDetailMaps: false,
        simplifyPhysical: true,
      };
    case 'original':
      return {
        triggerTriangles: Infinity,
        targetTriangles: Infinity,
        maxTexturePx: 2048,
        stripDetailMaps: false,
        simplifyPhysical: false,
      };
    case 'auto':
    default:
      return {
        triggerTriangles: 45_000,
        targetTriangles: 35_000,
        maxTexturePx: lowPowerMode ? 512 : 1024,
        stripDetailMaps: false,
        simplifyPhysical: true,
      };
  }
}

const ALL_TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'lightMap',
] as const;

const DETAIL_MAP_KEYS = [
  'normalMap',
  'bumpMap',
  'displacementMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'lightMap',
] as const;

function readTextureMaxDim(tex: THREE.Texture | null | undefined): number {
  if (!tex || !tex.image) return 0;
  const img = tex.image as {
    width?: number;
    height?: number;
    naturalWidth?: number;
    naturalHeight?: number;
  };
  const w = Math.max(img.width || 0, img.naturalWidth || 0);
  const h = Math.max(img.height || 0, img.naturalHeight || 0);
  return Math.max(w, h);
}

export function countGeometryTriangles(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index) return Math.floor(index.count / 3);
  const pos = geometry.getAttribute('position');
  if (!pos) return 0;
  return Math.floor(pos.count / 3);
}

export function inspectObject3d(root: THREE.Object3D): {
  triangles: number;
  meshCount: number;
  maxTexturePx: number;
  skinned: boolean;
} {
  let triangles = 0;
  let meshCount = 0;
  let maxTexturePx = 0;
  let skinned = false;
  const seenTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshCount++;
      if (obj instanceof THREE.SkinnedMesh || Boolean(obj.geometry.getAttribute('skinIndex'))) {
        skinned = true;
      }
      triangles += countGeometryTriangles(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        const rec = m as unknown as Record<string, unknown>;
        for (const key of ALL_TEXTURE_KEYS) {
          const val = rec[key];
          if (val instanceof THREE.Texture && !seenTextures.has(val)) {
            seenTextures.add(val);
            const dim = readTextureMaxDim(val);
            if (dim > maxTexturePx) maxTexturePx = dim;
          }
        }
      }
    }
  });

  return { triangles, meshCount, maxTexturePx, skinned };
}

/**
 * Fast O(V + T) spatial-grid vertex clustering decimator.
 * Reduces huge multi-hundred-thousand or million-triangle AI-generated meshes
 * in a few milliseconds without the O(N^2) hang of edge-collapse modifiers.
 */
export function decimateBufferGeometry(
  geometry: THREE.BufferGeometry,
  targetTriangles: number
): THREE.BufferGeometry {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr) return geometry;

  const origTris = countGeometryTriangles(geometry);
  if (origTris < 100 || origTris <= targetTriangles * 1.15) {
    return geometry;
  }

  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const uvAttr = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  const indexAttr = geometry.getIndex();

  if (!geometry.boundingBox) {
    geometry.computeBoundingBox();
  }
  const bbox = geometry.boundingBox;
  if (!bbox) return geometry;

  const sizeX = bbox.max.x - bbox.min.x;
  const sizeY = bbox.max.y - bbox.min.y;
  const sizeZ = bbox.max.z - bbox.min.z;
  const maxExtent = Math.max(sizeX, sizeY, sizeZ);
  if (maxExtent <= 1e-8) return geometry;

  const gridDim = Math.max(18, Math.min(160, Math.round(Math.sqrt(targetTriangles / 6.5))));
  const invCell = gridDim / maxExtent;
  const maxCell = gridDim - 1;
  const minX = bbox.min.x;
  const minY = bbox.min.y;
  const minZ = bbox.min.z;

  const vertCount = posAttr.count;
  const vertexCluster = new Int32Array(vertCount);
  const cellMap = new Map<number, number>();

  // Growable typed arrays for cluster accumulators (faster & lower GC than JS objects)
  let capacity = Math.min(vertCount, Math.max(256, Math.round(targetTriangles * 0.75)));
  let posSum = new Float64Array(capacity * 3);
  let counts = new Uint32Array(capacity);
  let normSum = normAttr ? new Float64Array(capacity * 3) : null;
  let uvSum = uvAttr ? new Float64Array(capacity * 2) : null;
  let uvFirst = uvAttr ? new Float32Array(capacity * 2) : null;
  let uvCount = uvAttr ? new Uint32Array(capacity) : null;
  let colSum = colorAttr ? new Float64Array(capacity * 3) : null;
  let clusterCount = 0;

  const ensureCapacity = (needed: number) => {
    if (needed <= capacity) return;
    const nextCap = Math.max(needed, capacity * 2);
    const nextPos = new Float64Array(nextCap * 3);
    nextPos.set(posSum);
    posSum = nextPos;
    const nextCounts = new Uint32Array(nextCap);
    nextCounts.set(counts);
    counts = nextCounts;
    if (normSum) {
      const next = new Float64Array(nextCap * 3);
      next.set(normSum);
      normSum = next;
    }
    if (uvSum && uvFirst && uvCount) {
      const nSum = new Float64Array(nextCap * 2);
      nSum.set(uvSum);
      uvSum = nSum;
      const nFirst = new Float32Array(nextCap * 2);
      nFirst.set(uvFirst);
      uvFirst = nFirst;
      const nCnt = new Uint32Array(nextCap);
      nCnt.set(uvCount);
      uvCount = nCnt;
    }
    if (colSum) {
      const next = new Float64Array(nextCap * 3);
      next.set(colSum);
      colSum = next;
    }
    capacity = nextCap;
  };

  for (let i = 0; i < vertCount; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);

    let cx = Math.floor((x - minX) * invCell);
    let cy = Math.floor((y - minY) * invCell);
    let cz = Math.floor((z - minZ) * invCell);
    if (cx < 0) cx = 0;
    else if (cx > maxCell) cx = maxCell;
    if (cy < 0) cy = 0;
    else if (cy > maxCell) cy = maxCell;
    if (cz < 0) cz = 0;
    else if (cz > maxCell) cz = maxCell;

    // 9 bits per axis (max gridDim=160 <= 511) fits safely in a positive 27-bit SMI integer
    const key = cx + (cy << 9) + (cz << 18);
    let cid = cellMap.get(key);
    if (cid === undefined) {
      cid = clusterCount++;
      ensureCapacity(clusterCount);
      cellMap.set(key, cid);
      if (uvAttr && uvFirst) {
        const u2 = cid * 2;
        uvFirst[u2] = uvAttr.getX(i);
        uvFirst[u2 + 1] = uvAttr.getY(i);
      }
    }

    vertexCluster[i] = cid;
    counts[cid]++;
    const c3 = cid * 3;
    posSum[c3] += x;
    posSum[c3 + 1] += y;
    posSum[c3 + 2] += z;

    if (normAttr && normSum) {
      normSum[c3] += normAttr.getX(i);
      normSum[c3 + 1] += normAttr.getY(i);
      normSum[c3 + 2] += normAttr.getZ(i);
    }

    if (uvAttr && uvSum && uvFirst && uvCount) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      const u2 = cid * 2;
      // Preserve UV seams by skipping samples across sharp island jumps
      if (Math.abs(u - uvFirst[u2]) <= 0.25 && Math.abs(v - uvFirst[u2 + 1]) <= 0.25) {
        uvSum[u2] += u;
        uvSum[u2 + 1] += v;
        uvCount[cid]++;
      }
    }

    if (colorAttr && colSum) {
      colSum[c3] += colorAttr.getX(i);
      colSum[c3 + 1] += colorAttr.getY(i);
      colSum[c3 + 2] += colorAttr.getZ(i);
    }
  }

  // Rebuild triangle index buffer discarding degenerate triangles
  const outIndices: number[] = [];
  const triCount = origTris;
  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    const ca = vertexCluster[i0];
    const cb = vertexCluster[i1];
    const cc = vertexCluster[i2];
    if (ca === cb || cb === cc || ca === cc) continue;
    outIndices.push(ca, cb, cc);
  }

  if (outIndices.length < 36) {
    return geometry;
  }

  const outPos = new Float32Array(clusterCount * 3);
  for (let c = 0; c < clusterCount; c++) {
    const inv = 1 / counts[c];
    const c3 = c * 3;
    outPos[c3] = posSum[c3] * inv;
    outPos[c3 + 1] = posSum[c3 + 1] * inv;
    outPos[c3 + 2] = posSum[c3 + 2] * inv;
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.BufferAttribute(outPos, 3));

  if (normSum) {
    const outNorm = new Float32Array(clusterCount * 3);
    for (let c = 0; c < clusterCount; c++) {
      const c3 = c * 3;
      const nx = normSum[c3];
      const ny = normSum[c3 + 1];
      const nz = normSum[c3 + 2];
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-6) {
        const inv = 1 / len;
        outNorm[c3] = nx * inv;
        outNorm[c3 + 1] = ny * inv;
        outNorm[c3 + 2] = nz * inv;
      } else {
        outNorm[c3 + 1] = 1;
      }
    }
    result.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  }

  if (uvSum && uvFirst && uvCount) {
    const outUv = new Float32Array(clusterCount * 2);
    for (let c = 0; c < clusterCount; c++) {
      const c2 = c * 2;
      if (uvCount[c] > 0) {
        const inv = 1 / uvCount[c];
        outUv[c2] = uvSum[c2] * inv;
        outUv[c2 + 1] = uvSum[c2 + 1] * inv;
      } else {
        outUv[c2] = uvFirst[c2];
        outUv[c2 + 1] = uvFirst[c2 + 1];
      }
    }
    result.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
  }

  if (colSum) {
    const outCol = new Float32Array(clusterCount * 3);
    for (let c = 0; c < clusterCount; c++) {
      const inv = 1 / counts[c];
      const c3 = c * 3;
      outCol[c3] = colSum[c3] * inv;
      outCol[c3 + 1] = colSum[c3 + 1] * inv;
      outCol[c3 + 2] = colSum[c3 + 2] * inv;
    }
    result.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
  }

  const indexArray =
    clusterCount > 65535 ? new Uint32Array(outIndices) : new Uint16Array(outIndices);
  result.setIndex(new THREE.BufferAttribute(indexArray, 1));

  if (!normSum) {
    result.computeVertexNormals();
  }
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

export function downscaleTexture(tex: THREE.Texture, maxDim: number): boolean {
  tex.anisotropy = 1;
  if (typeof document === 'undefined' || !tex.image) return false;

  const img = tex.image as {
    width?: number;
    height?: number;
    naturalWidth?: number;
    naturalHeight?: number;
    close?: () => void;
  };
  const srcW = img.naturalWidth || img.width || 0;
  const srcH = img.naturalHeight || img.height || 0;
  const maxSide = Math.max(srcW, srcH);
  if (maxSide <= maxDim || srcW <= 0 || srcH <= 0) return false;

  const scale = maxDim / maxSide;
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  try {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tex.image as CanvasImageSource, 0, 0, dstW, dstH);
    if (typeof img.close === 'function') {
      try {
        img.close();
      } catch {
        // ignore close failure
      }
    }
    tex.image = canvas;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 1;
    tex.needsUpdate = true;
    return true;
  } catch {
    return false;
  }
}

export function optimizeGlbScene(
  root: THREE.Object3D,
  preset: ModelQualityPreset,
  lowPowerMode: boolean
): Model3dStats {
  const budget = getOptimizationBudget(preset, lowPowerMode);
  const initial = inspectObject3d(root);
  let wasOptimized = false;

  const staticMeshes: THREE.Mesh[] = [];
  let staticTotalTris = 0;

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.frustumCulled = true;
      const isSkinned =
        obj instanceof THREE.SkinnedMesh || Boolean(obj.geometry.getAttribute('skinIndex'));
      if (!isSkinned) {
        staticMeshes.push(obj);
        staticTotalTris += countGeometryTriangles(obj.geometry);
      }
    }
  });

  // Step 1: Decimate heavy static meshes proportionally
  if (staticTotalTris > budget.triggerTriangles && staticMeshes.length > 0) {
    for (const mesh of staticMeshes) {
      const origTris = countGeometryTriangles(mesh.geometry);
      if (origTris < 100) continue;
      const share = origTris / staticTotalTris;
      const targetTris = Math.max(250, Math.round(budget.targetTriangles * share));
      if (origTris > targetTris * 1.15) {
        const simplified = decimateBufferGeometry(mesh.geometry, targetTris);
        if (simplified !== mesh.geometry) {
          mesh.geometry.dispose();
          mesh.geometry = simplified;
          wasOptimized = true;
        }
      }
    }
  }

  // Step 2: Material simplification & texture downscaling
  const materialMap = new Map<THREE.Material, THREE.Material>();
  const seenTextures = new Set<THREE.Texture>();

  const processMaterial = (orig: THREE.Material): THREE.Material => {
    const cached = materialMap.get(orig);
    if (cached) return cached;

    let mat = orig;
    if (budget.simplifyPhysical && orig instanceof THREE.MeshPhysicalMaterial) {
      const std = new THREE.MeshStandardMaterial({
        name: orig.name,
        color: orig.color.clone(),
        map: orig.map,
        roughness: orig.roughness,
        metalness: orig.metalness,
        roughnessMap: orig.roughnessMap,
        metalnessMap: orig.metalnessMap,
        normalMap: orig.normalMap,
        bumpMap: orig.bumpMap,
        aoMap: orig.aoMap,
        aoMapIntensity: orig.aoMapIntensity,
        emissive: orig.emissive.clone(),
        emissiveMap: orig.emissiveMap,
        emissiveIntensity: orig.emissiveIntensity,
        alphaMap: orig.alphaMap,
        transparent: orig.transparent,
        opacity: orig.opacity,
        alphaTest: orig.alphaTest,
        side: orig.side,
        vertexColors: orig.vertexColors,
      });
      orig.dispose();
      mat = std;
      wasOptimized = true;
    }

    const rec = mat as unknown as Record<string, unknown>;

    if (budget.stripDetailMaps) {
      for (const key of DETAIL_MAP_KEYS) {
        const val = rec[key];
        if (val instanceof THREE.Texture) {
          if (!seenTextures.has(val)) {
            val.dispose();
            seenTextures.add(val);
          }
          rec[key] = null;
          mat.needsUpdate = true;
          wasOptimized = true;
        }
      }
    } else if (preset !== 'original') {
      const disp = rec.displacementMap;
      if (disp instanceof THREE.Texture) {
        if (!seenTextures.has(disp)) {
          disp.dispose();
          seenTextures.add(disp);
        }
        rec.displacementMap = null;
        mat.needsUpdate = true;
        wasOptimized = true;
      }
    }

    for (const key of ALL_TEXTURE_KEYS) {
      const val = rec[key];
      if (val instanceof THREE.Texture && !seenTextures.has(val)) {
        seenTextures.add(val);
        if (downscaleTexture(val, budget.maxTexturePx)) {
          wasOptimized = true;
        }
      }
    }

    materialMap.set(orig, mat);
    return mat;
  };

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => (m ? processMaterial(m) : m));
      } else if (obj.material) {
        obj.material = processMaterial(obj.material);
      }
    }
  });

  const after = inspectObject3d(root);
  return {
    originalTriangles: initial.triangles,
    activeTriangles: after.triangles,
    meshCount: after.meshCount,
    maxTexturePx: initial.maxTexturePx,
    optimizedTexturePx: after.maxTexturePx,
    wasOptimized,
    skinned: after.skinned,
  };
}
