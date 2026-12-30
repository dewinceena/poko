import * as THREE from 'three';
import type { ProceduralPetId } from '../../shared/types';

export interface ProceduralPetRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail?: THREE.Group;
  leftEar?: THREE.Object3D;
  rightEar?: THREE.Object3D;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  floatingAcc?: THREE.Object3D;
  tentacles?: THREE.Object3D[];
  earBaseZ?: number;
  eyes: THREE.Object3D[];
  paws: THREE.Object3D[];
  dispose: () => void;
}

const VALID_PROCEDURAL_IDS = new Set<ProceduralPetId>([
  'mochi-shiba',
  'pipo-frog',
  'yuzu-capy',
  'kumo-cloud',
  'boba-axolotl',
  'pixel-bot',
  'matcha-slime',
  'nyx-owl',
  'ember-dragon',
  'tako-octo',
  'pebble-penguin',
  'sprout-ghost',
]);

export function resolveProceduralPetId(
  proceduralId?: ProceduralPetId,
  assetUrl?: string
): ProceduralPetId {
  if (proceduralId && VALID_PROCEDURAL_IDS.has(proceduralId)) {
    return proceduralId;
  }
  if (assetUrl && assetUrl.startsWith('builtin://')) {
    const slug = assetUrl.slice('builtin://'.length).trim() as ProceduralPetId;
    if (VALID_PROCEDURAL_IDS.has(slug)) {
      return slug;
    }
  }
  return 'mochi-shiba';
}

function makeMat(
  color: string | number,
  roughness = 0.62,
  metalness = 0.04
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
}

function makeEmissiveMat(
  color: string | number,
  emissive: string | number,
  emissiveIntensity = 0.9,
  roughness = 0.35
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness,
    metalness: 0.05,
  });
}

function makeDisposer(root: THREE.Group): () => void {
  return () => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => materials.add(m));
        } else {
          materials.add(obj.material);
        }
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };
}

function buildMochiShiba(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const tail = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];

  const furMat = makeMat('#E29D54', 0.72);
  const creamMat = makeMat('#FBF2E3', 0.78);
  const darkMat = makeMat('#241D18', 0.25, 0.08);
  const blushMat = makeMat('#EE927C', 0.65);
  const collarMat = makeMat('#E85D3F', 0.48);
  const bellMat = makeMat('#E8AF2D', 0.22, 0.75);
  const earInnerMat = makeMat('#F2BBA6', 0.75);
  const whiteGloss = new THREE.MeshBasicMaterial({ color: '#FFFDF9' });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), furMat);
  torso.scale.set(1.0, 0.92, 1.06);
  torso.position.set(0, 0.48, 0);
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), creamMat);
  belly.scale.set(0.95, 0.88, 0.62);
  belly.position.set(0, 0.44, 0.28);
  body.add(belly);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.055, 8, 18), collarMat);
  collar.rotation.x = Math.PI / 2 - 0.14;
  collar.position.set(0, 0.79, 0.05);
  body.add(collar);

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bellMat);
  bell.position.set(0, 0.72, 0.37);
  body.add(bell);

  const pawPositions: Array<[number, number, number]> = [
    [-0.22, 0.12, 0.26],
    [0.22, 0.12, 0.26],
    [-0.25, 0.12, -0.22],
    [0.25, 0.12, -0.22],
  ];
  for (const [x, y, z] of pawPositions) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), creamMat);
    paw.scale.set(1, 0.78, 1.25);
    paw.position.set(x, y, z);
    body.add(paw);
    paws.push(paw);
  }

  tail.position.set(0, 0.56, -0.44);
  const tailBase = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.085, 8, 14, Math.PI * 1.4), furMat);
  tailBase.rotation.y = Math.PI / 2;
  tailBase.rotation.z = -0.5;
  tailBase.position.set(0, 0.16, -0.06);
  tail.add(tailBase);
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), creamMat);
  tailTip.position.set(0, 0.32, 0.04);
  tail.add(tailTip);
  body.add(tail);

  head.position.set(0, 1.08, 0.08);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), furMat);
  cranium.scale.set(1.12, 0.94, 0.98);
  head.add(cranium);

  const cheeks = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), creamMat);
  cheeks.scale.set(1.26, 0.62, 0.76);
  cheeks.position.set(0, -0.1, 0.19);
  head.add(cheeks);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), creamMat);
  snout.scale.set(1.08, 0.84, 1.05);
  snout.position.set(0, -0.06, 0.39);
  head.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), darkMat);
  nose.scale.set(1.2, 0.85, 0.9);
  nose.position.set(0, -0.01, 0.54);
  head.add(nose);

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.19, 0.07, 0.38);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), darkMat);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), whiteGloss);
    glint.position.set(side * 0.018, 0.022, 0.048);
    eyeGroup.add(glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);

    const brow = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), creamMat);
    brow.scale.set(1.2, 0.75, 0.5);
    brow.position.set(side * 0.16, 0.21, 0.36);
    head.add(brow);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), blushMat);
    blush.scale.set(1.25, 0.65, 0.3);
    blush.position.set(side * 0.31, -0.05, 0.32);
    head.add(blush);
  }

  const makeEar = (side: number) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.28, 0.34, 0.0);
    earGroup.rotation.z = side * -0.32;
    earGroup.rotation.x = 0.14;
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 12), furMat);
    outer.position.set(0, 0.12, 0);
    earGroup.add(outer);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.22, 10), earInnerMat);
    inner.position.set(0, 0.1, 0.045);
    earGroup.add(inner);
    return earGroup;
  };
  const leftEar = makeEar(-1);
  const rightEar = makeEar(1);
  head.add(leftEar, rightEar);

  body.add(head);
  root.add(body);

  return {
    root,
    body,
    head,
    tail,
    leftEar,
    rightEar,
    earBaseZ: 0.32,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildPipoFrog(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];

  const skinMat = makeMat('#54A36C', 0.36, 0.06);
  const bellyMat = makeMat('#DCEFD5', 0.62);
  const leafMat = makeMat('#387D4E', 0.55);
  const blushMat = makeMat('#F08B86', 0.55);
  const darkMat = makeMat('#1D221E', 0.18, 0.1);
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#FFFDF9' });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), skinMat);
  torso.scale.set(1.18, 0.82, 1.02);
  torso.position.set(0, 0.48, 0);
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), bellyMat);
  belly.scale.set(1.06, 0.72, 0.66);
  belly.position.set(0, 0.36, 0.28);
  body.add(belly);

  const footCoords: Array<[number, number, number, number]> = [
    [-0.36, 0.1, 0.3, -0.35],
    [0.36, 0.1, 0.3, 0.35],
    [-0.46, 0.14, -0.18, -0.55],
    [0.46, 0.14, -0.18, 0.55],
  ];
  for (const [x, y, z, rotY] of footCoords) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skinMat);
    foot.scale.set(1.1, 0.45, 1.35);
    foot.position.set(x, y, z);
    foot.rotation.y = rotY;
    body.add(foot);
    paws.push(foot);
  }

  head.position.set(0, 0.82, 0.08);
  for (const side of [-1, 1]) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skinMat);
    dome.position.set(side * 0.28, 0.12, 0.12);
    head.add(dome);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), whiteMat);
    sclera.position.set(side * 0.28, 0.16, 0.24);
    head.add(sclera);

    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.28, 0.16, 0.32);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), darkMat);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), whiteMat);
    glint.position.set(side * 0.025, 0.03, 0.068);
    eyeGroup.add(glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), blushMat);
    blush.scale.set(1.3, 0.62, 0.28);
    blush.position.set(side * 0.41, -0.18, 0.36);
    head.add(blush);
  }

  const floatingAcc = new THREE.Group();
  floatingAcc.position.set(0, 0.22, 0.0);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.22, 8), leafMat);
  stem.position.set(0, 0.02, 0);
  stem.rotation.z = -0.12;
  floatingAcc.add(stem);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), leafMat);
  leaf.scale.set(1.35, 0.25, 0.72);
  leaf.position.set(0.12, 0.14, 0.02);
  leaf.rotation.z = 0.28;
  floatingAcc.add(leaf);
  head.add(floatingAcc);

  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 6, 12, Math.PI), darkMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.15, 0.46);
  head.add(smile);

  body.add(head);
  root.add(body);

  return {
    root,
    body,
    head,
    floatingAcc,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildYuzuCapy(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];

  const furMat = makeMat('#9B6E4A', 0.82);
  const snoutMat = makeMat('#6E492F', 0.78);
  const darkMat = makeMat('#241B15', 0.25);
  const yuzuMat = makeMat('#F5A623', 0.32, 0.05);
  const leafMat = makeMat('#4A9B57', 0.52);
  const blushMat = makeMat('#E5907E', 0.65);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), furMat);
  torso.scale.set(1.02, 0.84, 1.32);
  torso.position.set(0, 0.44, -0.06);
  body.add(torso);

  const pawCoords: Array<[number, number, number]> = [
    [-0.26, 0.11, 0.36],
    [0.26, 0.11, 0.36],
    [-0.28, 0.11, -0.34],
    [0.28, 0.11, -0.34],
  ];
  for (const [x, y, z] of pawCoords) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), snoutMat);
    paw.scale.set(1, 0.78, 1.25);
    paw.position.set(x, y, z);
    body.add(paw);
    paws.push(paw);
  }

  head.position.set(0, 0.86, 0.32);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), furMat);
  cranium.scale.set(1.0, 0.88, 1.22);
  head.add(cranium);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.36), snoutMat);
  snout.position.set(0, -0.06, 0.36);
  head.add(snout);

  const snoutCap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), snoutMat);
  snoutCap.scale.set(1.05, 0.85, 0.72);
  snoutCap.position.set(0, -0.06, 0.5);
  head.add(snoutCap);

  // Nostrils
  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), darkMat);
    nostril.position.set(side * 0.08, 0.01, 0.62);
    head.add(nostril);

    // Serene half-lidded eyes
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.24, 0.11, 0.22);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.032, 0.045), darkMat);
    eyeGroup.add(bar);
    head.add(eyeGroup);
    eyes.push(eyeGroup);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), blushMat);
    blush.scale.set(1.25, 0.55, 0.3);
    blush.position.set(side * 0.29, -0.02, 0.22);
    head.add(blush);
  }

  const makeEar = (side: number) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.26, 0.24, -0.1);
    ear.rotation.z = side * -0.55;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), snoutMat);
    mesh.scale.set(0.65, 1.0, 0.55);
    ear.add(mesh);
    return ear;
  };
  const leftEar = makeEar(-1);
  const rightEar = makeEar(1);
  head.add(leftEar, rightEar);

  // Glossy orange yuzu perched on top of head
  const floatingAcc = new THREE.Group();
  floatingAcc.position.set(0, 0.39, 0.02);
  const yuzu = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), yuzuMat);
  yuzu.scale.set(1.06, 0.9, 1.06);
  floatingAcc.add(yuzu);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.08, 6), snoutMat);
  stem.position.set(0, 0.15, 0);
  floatingAcc.add(stem);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), leafMat);
  leaf.scale.set(1.4, 0.28, 0.72);
  leaf.position.set(0.08, 0.16, 0);
  leaf.rotation.z = 0.25;
  floatingAcc.add(leaf);
  head.add(floatingAcc);

  body.add(head);
  root.add(body);

  return {
    root,
    body,
    head,
    leftEar,
    rightEar,
    earBaseZ: 0.55,
    floatingAcc,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildKumoCloud(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];
  const tentacles: THREE.Object3D[] = [];

  const cloudMat = makeMat('#F9FBFF', 0.85);
  const tintMat = makeMat('#E6EEFB', 0.82);
  const blushMat = makeMat('#F8A5B8', 0.6);
  const darkMat = makeMat('#2B314A', 0.2);
  const haloMat = makeEmissiveMat('#FFE17D', '#FFCA3A', 0.55, 0.25);
  const whiteGloss = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  // Clustered fluffy cloud puffs
  const puffs: Array<[number, number, number, number]> = [
    [0, 0.68, 0, 0.44],
    [-0.36, 0.62, 0.04, 0.3],
    [0.36, 0.62, 0.04, 0.3],
    [-0.22, 0.88, -0.06, 0.28],
    [0.24, 0.88, -0.05, 0.29],
    [0, 0.98, -0.08, 0.26],
    [0, 0.62, -0.22, 0.3],
  ];
  puffs.forEach(([x, y, z, r], i) => {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(r, 14, 12),
      i === 1 || i === 2 ? tintMat : cloudMat
    );
    puff.position.set(x, y, z);
    body.add(puff);
  });

  head.position.set(0, 0.72, 0.34);
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.17, 0.03, 0.08);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), darkMat);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), whiteGloss);
    glint.position.set(side * 0.018, 0.02, 0.048);
    eyeGroup.add(glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), blushMat);
    blush.scale.set(1.3, 0.65, 0.3);
    blush.position.set(side * 0.29, -0.07, 0.04);
    head.add(blush);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 6, 10, Math.PI), darkMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.05, 0.11);
  head.add(smile);
  body.add(head);

  // Floating golden halo
  const floatingAcc = new THREE.Group();
  floatingAcc.position.set(0, 1.38, -0.04);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.036, 10, 24), haloMat);
  halo.rotation.x = Math.PI / 2;
  floatingAcc.add(halo);
  body.add(floatingAcc);

  // Pastel rainbow droplet beads dangling below
  const dropColors = ['#FF8FA3', '#FFD166', '#72EFDD', '#8ECAE6', '#C77DFF'];
  dropColors.forEach((col, i) => {
    const dropGroup = new THREE.Group();
    const x = (i - 2) * 0.17;
    dropGroup.position.set(x, 0.28 + Math.abs(i - 2) * 0.03, 0.0);
    const bead = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 10, 8),
      makeEmissiveMat(col, col, 0.22, 0.28)
    );
    bead.scale.set(0.9, 1.25, 0.9);
    dropGroup.add(bead);
    body.add(dropGroup);
    tentacles.push(dropGroup);
  });

  root.add(body);

  return {
    root,
    body,
    head,
    floatingAcc,
    tentacles,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildBobaAxolotl(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const tail = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];
  const tentacles: THREE.Object3D[] = [];

  const pinkMat = makeMat('#F7B2C4', 0.42);
  const bellyMat = makeMat('#FCE4EC', 0.55);
  const gillMat = makeMat('#E65C82', 0.48);
  const finMat = new THREE.MeshStandardMaterial({
    color: '#F48FB1',
    roughness: 0.3,
    transparent: true,
    opacity: 0.85,
  });
  const darkMat = makeMat('#241A22', 0.2);
  const whiteGloss = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), pinkMat);
  torso.scale.set(0.96, 0.84, 1.18);
  torso.position.set(0, 0.42, -0.05);
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bellyMat);
  belly.scale.set(0.92, 0.72, 0.6);
  belly.position.set(0, 0.36, 0.24);
  body.add(belly);

  const pawCoords: Array<[number, number, number]> = [
    [-0.28, 0.12, 0.24],
    [0.28, 0.12, 0.24],
    [-0.3, 0.12, -0.22],
    [0.3, 0.12, -0.22],
  ];
  for (const [x, y, z] of pawCoords) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), pinkMat);
    paw.scale.set(1.0, 0.7, 1.35);
    paw.position.set(x, y, z);
    body.add(paw);
    paws.push(paw);
  }

  // Finned tail
  tail.position.set(0, 0.38, -0.45);
  const tailCore = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 10), pinkMat);
  tailCore.rotation.x = -Math.PI / 2 - 0.12;
  tailCore.position.set(0, 0.04, -0.22);
  tail.add(tailCore);
  const tailFin = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), finMat);
  tailFin.scale.set(0.18, 0.88, 1.55);
  tailFin.position.set(0, 0.09, -0.28);
  tail.add(tailFin);
  body.add(tail);

  head.position.set(0, 0.96, 0.12);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), pinkMat);
  cranium.scale.set(1.18, 0.86, 0.98);
  head.add(cranium);

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.21, 0.04, 0.36);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), darkMat);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), whiteGloss);
    glint.position.set(side * 0.016, 0.02, 0.048);
    eyeGroup.add(glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);

    // 3 fanned coral frilly gill stalks per side
    for (let g = 0; g < 3; g++) {
      const stalk = new THREE.Group();
      const angle = (g - 1) * 0.42 + (side === 1 ? 0 : 0);
      stalk.position.set(side * 0.43, 0.06 + (g - 1) * 0.13, -0.02);
      stalk.rotation.z = side * (-1.15 + angle * 0.65);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.042, 0.32, 8), gillMat);
      stem.position.set(0, 0.14, 0);
      stalk.add(stem);
      const frill = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), gillMat);
      frill.scale.set(1.0, 1.35, 0.6);
      frill.position.set(0, 0.28, 0);
      stalk.add(frill);
      head.add(stalk);
      tentacles.push(stalk);
    }
  }

  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 6, 10, Math.PI), darkMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.08, 0.4);
  head.add(smile);

  body.add(head);
  root.add(body);

  return {
    root,
    body,
    head,
    tail,
    tentacles,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildPixelBot(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];

  const creamMat = makeMat('#F2EBDC', 0.45, 0.12);
  const cobaltMat = makeMat('#3B6BB5', 0.4, 0.2);
  const metalMat = makeMat('#7B8291', 0.32, 0.72);
  const screenMat = makeMat('#181F26', 0.15, 0.25);
  const glowCyan = makeEmissiveMat('#6BFFEA', '#38E8D0', 1.2, 0.2);
  const glowPeach = makeEmissiveMat('#FF9E80', '#FF7043', 0.9, 0.25);

  // Chunky cobalt torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.48), cobaltMat);
  torso.position.set(0, 0.48, 0);
  body.add(torso);

  const chestBezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.06), metalMat);
  chestBezel.position.set(0, 0.5, 0.24);
  body.add(chestBezel);

  const chestCore = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), glowCyan);
  chestCore.position.set(0, 0.5, 0.27);
  body.add(chestCore);

  // Feet
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.3), metalMat);
    foot.position.set(side * 0.18, 0.1, 0.04);
    body.add(foot);
    paws.push(foot);
  }

  // Articulated arms
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.38, 0.62, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 8), metalMat);
    upper.position.set(0, -0.14, 0);
    arm.add(upper);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), creamMat);
    hand.position.set(0, -0.31, 0);
    arm.add(hand);
    return arm;
  };
  const leftWing = makeArm(-1);
  const rightWing = makeArm(1);
  body.add(leftWing, rightWing);

  // Retro CRT monitor head
  head.position.set(0, 1.08, 0.02);
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.66, 0.62), creamMat);
  head.add(shell);

  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.06), screenMat);
  screen.position.set(0, 0, 0.3);
  head.add(screen);

  // Side ears/dials
  for (const side of [-1, 1]) {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), cobaltMat);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(side * 0.45, 0, 0);
    head.add(dial);

    // Glowing cyan pixel eyes
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.16, 0.05, 0.34);
    const pixelEye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.02), glowCyan);
    eyeGroup.add(pixelEye);
    head.add(eyeGroup);
    eyes.push(eyeGroup);
  }

  const smile = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.02), glowCyan);
  smile.position.set(0, -0.1, 0.34);
  head.add(smile);

  // Springy antenna with glowing orb
  const floatingAcc = new THREE.Group();
  floatingAcc.position.set(0, 0.34, 0);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.28, 8), metalMat);
  wire.position.set(0, 0.14, 0);
  floatingAcc.add(wire);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), glowPeach);
  orb.position.set(0, 0.31, 0);
  floatingAcc.add(orb);
  head.add(floatingAcc);

  body.add(head);
  root.add(body);

  return {
    root,
    body,
    head,
    leftWing,
    rightWing,
    floatingAcc,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildMatchaSlime(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];

  const jellyMat = new THREE.MeshStandardMaterial({
    color: '#7CB368',
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.88,
  });
  const bobaMat = makeMat('#2B1D14', 0.22, 0.1);
  const creamMat = makeMat('#FFF9EE', 0.72);
  const cherryMat = makeMat('#E63946', 0.18, 0.12);
  const stemMat = makeMat('#4A7C3F', 0.5);
  const blushMat = makeMat('#F2A6A0', 0.6);
  const darkMat = makeMat('#1F291E', 0.18);
  const whiteGloss = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  // Boba tapioca pearls visible inside the translucent slime dome
  const pearlCoords: Array<[number, number, number]> = [
    [-0.24, 0.16, 0.1],
    [0.2, 0.15, 0.16],
    [-0.08, 0.14, -0.22],
    [0.22, 0.18, -0.14],
    [0.02, 0.28, 0.04],
    [-0.2, 0.34, -0.06],
    [0.14, 0.38, 0.12],
  ];
  for (const [x, y, z] of pearlCoords) {
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bobaMat);
    pearl.position.set(x, y, z);
    body.add(pearl);
  }

  // Glossy matcha jelly dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 14), jellyMat);
  dome.scale.set(1.1, 0.88, 1.05);
  dome.position.set(0, 0.44, 0);
  body.add(dome);

  head.position.set(0, 0.48, 0.52);
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.2, 0.06, 0.06);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), darkMat);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), whiteGloss);
    glint.position.set(side * 0.02, 0.024, 0.05);
    eyeGroup.add(glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), blushMat);
    blush.scale.set(1.25, 0.6, 0.3);
    blush.position.set(side * 0.33, -0.04, 0.02);
    head.add(blush);
  }

  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 10, Math.PI), darkMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.02, 0.09);
  head.add(smile);
  body.add(head);

  // Cream whipped swirl + glossy red cherry on top
  const floatingAcc = new THREE.Group();
  floatingAcc.position.set(0, 0.96, 0);
  const swirl1 = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.085, 10, 16), creamMat);
  swirl1.rotation.x = Math.PI / 2;
  floatingAcc.add(swirl1);
  const swirl2 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), creamMat);
  swirl2.position.set(0, 0.09, 0);
  floatingAcc.add(swirl2);
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), cherryMat);
  cherry.position.set(0.02, 0.25, 0.02);
  floatingAcc.add(cherry);
  const cherryStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.16, 6), stemMat);
  cherryStem.position.set(0.07, 0.37, 0.02);
  cherryStem.rotation.z = -0.45;
  floatingAcc.add(cherryStem);
  body.add(floatingAcc);

  root.add(body);

  return {
    root,
    body,
    head,
    floatingAcc,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildNyxOwl(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];

  const indigoMat = makeMat('#2E3159', 0.72);
  const darkIndigo = makeMat('#1F2242', 0.75);
  const creamMat = makeMat('#EFE9DC', 0.78);
  const beakMat = makeMat('#D97A42', 0.45);
  const goldMat = makeEmissiveMat('#FFD166', '#FFA600', 0.65, 0.22);
  const darkMat = makeMat('#171826', 0.15);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), indigoMat);
  torso.scale.set(1.02, 1.12, 0.96);
  torso.position.set(0, 0.6, 0);
  body.add(torso);

  // Cream belly with subtle speckles
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), creamMat);
  belly.scale.set(0.96, 0.98, 0.56);
  belly.position.set(0, 0.52, 0.3);
  body.add(belly);

  const speckCoords: Array<[number, number, number]> = [
    [-0.12, 0.6, 0.48],
    [0.12, 0.6, 0.48],
    [0, 0.46, 0.5],
    [-0.16, 0.4, 0.45],
    [0.16, 0.4, 0.45],
  ];
  for (const [x, y, z] of speckCoords) {
    const speck = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), indigoMat);
    speck.scale.set(1.2, 0.7, 0.4);
    speck.position.set(x, y, z);
    body.add(speck);
  }

  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), beakMat);
    foot.scale.set(1.1, 0.55, 1.3);
    foot.position.set(side * 0.2, 0.08, 0.16);
    body.add(foot);
    paws.push(foot);
  }

  // Flapping layered wings
  const makeWing = (side: number) => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.46, 0.74, -0.02);
    const blade = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), darkIndigo);
    blade.scale.set(0.38, 1.45, 0.92);
    blade.position.set(side * 0.06, -0.18, 0);
    blade.rotation.z = side * 0.22;
    wing.add(blade);
    return wing;
  };
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  body.add(leftWing, rightWing);

  head.position.set(0, 1.02, 0.08);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), indigoMat);
  cranium.scale.set(1.12, 0.9, 0.96);
  head.add(cranium);

  // Golden crescent moon forehead mark
  const moon = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.024, 6, 12, Math.PI * 1.25), goldMat);
  moon.position.set(0, 0.22, 0.36);
  moon.rotation.z = 2.1;
  head.add(moon);

  // Ear tufts
  const makeTuft = (side: number) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.3, 0.28, 0.0);
    ear.rotation.z = side * -0.45;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), darkIndigo);
    cone.position.set(0, 0.1, 0);
    ear.add(cone);
    return ear;
  };
  const leftEar = makeTuft(-1);
  const rightEar = makeTuft(1);
  head.add(leftEar, rightEar);

  // Oversized glowing amber-gold eyes
  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), goldMat);
    ring.scale.set(1, 1, 0.55);
    ring.position.set(side * 0.19, 0.02, 0.35);
    head.add(ring);

    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.19, 0.02, 0.42);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), darkMat);
    eyeGroup.add(pupil);
    head.add(eyeGroup);
    eyes.push(eyeGroup);
  }

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 6), beakMat);
  beak.rotation.x = Math.PI / 2 + 0.35;
  beak.position.set(0, -0.08, 0.42);
  head.add(beak);

  body.add(head);
  root.add(body);

  return {
    root,
    body,
    head,
    leftEar,
    rightEar,
    earBaseZ: 0.45,
    leftWing,
    rightWing,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildEmberDragon(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const tail = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];

  const scaleMat = makeMat('#D94E41', 0.48, 0.08);
  const darkRedMat = makeMat('#A6332A', 0.52);
  const bellyMat = makeMat('#FCE8C5', 0.68);
  const hornMat = makeMat('#F5E6CA', 0.4);
  const flameMat = makeEmissiveMat('#FFE066', '#FF6B00', 1.35, 0.2);
  const darkMat = makeMat('#241818', 0.2);
  const whiteGloss = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), scaleMat);
  torso.scale.set(0.96, 1.0, 1.04);
  torso.position.set(0, 0.48, 0);
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bellyMat);
  belly.scale.set(0.92, 0.88, 0.62);
  belly.position.set(0, 0.44, 0.26);
  body.add(belly);

  // Dorsal spine spikes
  for (let i = 0; i < 3; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.16, 6), hornMat);
    spike.position.set(0, 0.72 - i * 0.18, -0.34 - i * 0.06);
    spike.rotation.x = -0.95;
    body.add(spike);
  }

  for (const side of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), scaleMat);
    paw.scale.set(1, 0.75, 1.3);
    paw.position.set(side * 0.24, 0.12, 0.22);
    body.add(paw);
    paws.push(paw);
  }

  // Bat wings
  const makeWing = (side: number) => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.34, 0.68, -0.14);
    const membrane = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.52, 4), darkRedMat);
    membrane.scale.set(0.32, 1.0, 1.15);
    membrane.position.set(side * 0.18, 0.12, -0.06);
    membrane.rotation.z = side * -1.05;
    wing.add(membrane);
    return wing;
  };
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  body.add(leftWing, rightWing);

  // Tail with glowing flame orb
  tail.position.set(0, 0.34, -0.38);
  const tailSeg = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 8), scaleMat);
  tailSeg.rotation.x = -Math.PI / 2 - 0.35;
  tailSeg.position.set(0, 0.08, -0.2);
  tail.add(tailSeg);

  const floatingAcc = new THREE.Group();
  floatingAcc.position.set(0, 0.2, -0.46);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), flameMat);
  flame.scale.set(0.9, 1.35, 0.9);
  floatingAcc.add(flame);
  tail.add(floatingAcc);
  body.add(tail);

  head.position.set(0, 1.02, 0.1);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), scaleMat);
  cranium.scale.set(1.06, 0.94, 1.02);
  head.add(cranium);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), scaleMat);
  snout.scale.set(1.1, 0.72, 1.15);
  snout.position.set(0, -0.08, 0.34);
  head.add(snout);

  // Curved ivory horns
  const makeHorn = (side: number) => {
    const horn = new THREE.Group();
    horn.position.set(side * 0.22, 0.34, -0.04);
    horn.rotation.z = side * -0.42;
    horn.rotation.x = -0.32;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 8), hornMat);
    cone.position.set(0, 0.12, 0);
    horn.add(cone);
    return horn;
  };
  const leftEar = makeHorn(-1);
  const rightEar = makeHorn(1);
  head.add(leftEar, rightEar);

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.2, 0.08, 0.36);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), darkMat);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), whiteGloss);
    glint.position.set(side * 0.02, 0.024, 0.055);
    eyeGroup.add(glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);
  }

  body.add(head);
  root.add(body);

  return {
    root,
    body,
    head,
    tail,
    leftEar,
    rightEar,
    earBaseZ: 0.42,
    leftWing,
    rightWing,
    floatingAcc,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildTakoOcto(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];
  const tentacles: THREE.Object3D[] = [];

  const coralMat = makeMat('#F2785C', 0.42);
  const darkMat = makeMat('#241A18', 0.18);
  const whiteMat = makeMat('#FFFDF9', 0.65);
  const navyMat = makeMat('#23395D', 0.58);
  const whiteGloss = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  // Domed octopus mantle
  head.position.set(0, 0.72, 0);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 14), coralMat);
  dome.scale.set(1.02, 0.96, 1.02);
  head.add(dome);

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.2, -0.06, 0.44);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), darkMat);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), whiteGloss);
    glint.position.set(side * 0.024, 0.026, 0.064);
    eyeGroup.add(glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);
  }

  // Cute O-mouth
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 6, 10), darkMat);
  mouth.position.set(0, -0.18, 0.47);
  head.add(mouth);

  // Jaunty tilted sailor cap
  const floatingAcc = new THREE.Group();
  floatingAcc.position.set(0.14, 0.44, 0.04);
  floatingAcc.rotation.z = -0.26;
  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.09, 16), navyMat);
  floatingAcc.add(capBand);
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.14, 16), whiteMat);
  capTop.position.set(0, 0.11, 0);
  floatingAcc.add(capTop);
  head.add(floatingAcc);
  body.add(head);

  // 8 curled tentacles waving around the base
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const tent = new THREE.Group();
    tent.position.set(Math.cos(angle) * 0.36, 0.28, Math.sin(angle) * 0.36);
    tent.rotation.y = -angle;
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), coralMat);
    arm.scale.set(1.65, 0.65, 0.85);
    arm.position.set(0.16, -0.06, 0);
    arm.rotation.z = -0.25;
    tent.add(arm);
    body.add(tent);
    tentacles.push(tent);
  }

  root.add(body);

  return {
    root,
    body,
    head,
    floatingAcc,
    tentacles,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildPebblePenguin(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];

  const navyMat = makeMat('#2D3A4F', 0.56);
  const snowMat = makeMat('#F8FAFC', 0.72);
  const marigoldMat = makeMat('#F2A629', 0.42);
  const scarfMat = makeMat('#E85D3F', 0.68);
  const blushMat = makeMat('#F29B9B', 0.62);
  const darkMat = makeMat('#1A1D24', 0.18);
  const whiteGloss = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), navyMat);
  torso.scale.set(0.98, 1.18, 0.94);
  torso.position.set(0, 0.58, 0);
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.37, 14, 10), snowMat);
  belly.scale.set(0.94, 1.04, 0.56);
  belly.position.set(0, 0.54, 0.25);
  body.add(belly);

  // Cozy persimmon knit scarf
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.075, 10, 18), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.92, 0.04);
  body.add(scarf);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.06), scarfMat);
  scarfTail.position.set(0.22, 0.72, 0.36);
  scarfTail.rotation.z = -0.18;
  body.add(scarfTail);

  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), marigoldMat);
    foot.scale.set(1.0, 0.45, 1.5);
    foot.position.set(side * 0.2, 0.08, 0.16);
    body.add(foot);
    paws.push(foot);
  }

  // Flapping flippers
  const makeFlipper = (side: number) => {
    const flipper = new THREE.Group();
    flipper.position.set(side * 0.44, 0.76, 0);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), navyMat);
    fin.scale.set(0.34, 1.45, 0.75);
    fin.position.set(side * 0.05, -0.2, 0);
    fin.rotation.z = side * 0.32;
    flipper.add(fin);
    return flipper;
  };
  const leftWing = makeFlipper(-1);
  const rightWing = makeFlipper(1);
  body.add(leftWing, rightWing);

  head.position.set(0, 1.12, 0.06);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), navyMat);
  cranium.scale.set(1.04, 0.94, 0.98);
  head.add(cranium);

  const faceMask = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), snowMat);
  faceMask.scale.set(1.0, 0.88, 0.52);
  faceMask.position.set(0, -0.02, 0.24);
  head.add(faceMask);

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.15, 0.06, 0.34);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), darkMat);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), whiteGloss);
    glint.position.set(side * 0.016, 0.02, 0.045);
    eyeGroup.add(glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), blushMat);
    blush.scale.set(1.25, 0.6, 0.3);
    blush.position.set(side * 0.24, -0.05, 0.31);
    head.add(blush);
  }

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.16, 8), marigoldMat);
  beak.rotation.x = Math.PI / 2 + 0.12;
  beak.position.set(0, -0.04, 0.4);
  head.add(beak);

  body.add(head);
  root.add(body);

  return {
    root,
    body,
    head,
    leftWing,
    rightWing,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

function buildSproutGhost(): ProceduralPetRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  const eyes: THREE.Object3D[] = [];
  const paws: THREE.Object3D[] = [];

  const ghostMat = new THREE.MeshStandardMaterial({
    color: '#EDE7FB',
    roughness: 0.45,
    metalness: 0.04,
    transparent: true,
    opacity: 0.94,
  });
  const hatMat = makeMat('#4A3B6B', 0.62);
  const goldMat = makeMat('#EAB13E', 0.28, 0.65);
  const blushMat = makeMat('#F5A3B7', 0.62);
  const darkMat = makeMat('#241C35', 0.18);
  const whiteGloss = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

  // Ghost sheet body
  const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.72, 16), ghostMat);
  mantle.position.set(0, 0.64, 0);
  body.add(mantle);

  // Scalloped hem puffs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const scallop = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), ghostMat);
    scallop.position.set(Math.cos(a) * 0.34, 0.28, Math.sin(a) * 0.34);
    body.add(scallop);
  }

  // Outstretched stubby arms
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.42, 0.72, 0.06);
    const nub = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), ghostMat);
    nub.scale.set(1.45, 0.75, 0.85);
    nub.position.set(side * 0.14, 0, 0);
    arm.add(nub);
    return arm;
  };
  const leftWing = makeArm(-1);
  const rightWing = makeArm(1);
  body.add(leftWing, rightWing);

  head.position.set(0, 1.0, 0);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.43, 16, 12), ghostMat);
  head.add(dome);

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.16, 0.04, 0.39);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), darkMat);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), whiteGloss);
    glint.position.set(side * 0.02, 0.024, 0.05);
    eyeGroup.add(glint);
    head.add(eyeGroup);
    eyes.push(eyeGroup);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), blushMat);
    blush.scale.set(1.25, 0.6, 0.3);
    blush.position.set(side * 0.27, -0.06, 0.34);
    head.add(blush);
  }

  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 6, 10, Math.PI), darkMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.05, 0.42);
  head.add(smile);

  // Floating mini witch hat with gold band
  const floatingAcc = new THREE.Group();
  floatingAcc.position.set(0, 0.48, -0.02);
  floatingAcc.rotation.z = -0.14;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.045, 18), hatMat);
  floatingAcc.add(brim);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.225, 0.08, 16), goldMat);
  band.position.set(0, 0.06, 0);
  floatingAcc.add(band);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.48, 16), hatMat);
  cone.position.set(-0.02, 0.28, -0.02);
  cone.rotation.z = 0.14;
  floatingAcc.add(cone);
  head.add(floatingAcc);

  body.add(head);
  root.add(body);

  return {
    root,
    body,
    head,
    leftWing,
    rightWing,
    floatingAcc,
    eyes,
    paws,
    dispose: makeDisposer(root),
  };
}

export function createProceduralPet(id: ProceduralPetId): ProceduralPetRig {
  switch (id) {
    case 'pipo-frog':
      return buildPipoFrog();
    case 'yuzu-capy':
      return buildYuzuCapy();
    case 'kumo-cloud':
      return buildKumoCloud();
    case 'boba-axolotl':
      return buildBobaAxolotl();
    case 'pixel-bot':
      return buildPixelBot();
    case 'matcha-slime':
      return buildMatchaSlime();
    case 'nyx-owl':
      return buildNyxOwl();
    case 'ember-dragon':
      return buildEmberDragon();
    case 'tako-octo':
      return buildTakoOcto();
    case 'pebble-penguin':
      return buildPebblePenguin();
    case 'sprout-ghost':
      return buildSproutGhost();
    case 'mochi-shiba':
    default:
      return buildMochiShiba();
  }
}
