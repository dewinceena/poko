import * as THREE from 'three';
import type { ProceduralPetId } from '../../shared/types';

export interface ProceduralPetRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail?: THREE.Group;
  leftEar?: THREE.Object3D;
  rightEar?: THREE.Object3D;
  eyes: THREE.Object3D[];
  paws: THREE.Object3D[];
  dispose: () => void;
}

function makeMat(color: string | number, roughness = 0.62, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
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

  // Torso (slightly rounded chubby shiba loaf)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), furMat);
  torso.scale.set(1.0, 0.92, 1.06);
  torso.position.set(0, 0.48, 0);
  body.add(torso);

  // Cream belly patch
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), creamMat);
  belly.scale.set(0.95, 0.88, 0.62);
  belly.position.set(0, 0.44, 0.28);
  body.add(belly);

  // Red collar + gold bell
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.055, 8, 18), collarMat);
  collar.rotation.x = Math.PI / 2 - 0.14;
  collar.position.set(0, 0.79, 0.05);
  body.add(collar);

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bellMat);
  bell.position.set(0, 0.72, 0.37);
  body.add(bell);

  // Stubby paws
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

  // Curled fluffy tail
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

  // Head group
  head.position.set(0, 1.08, 0.08);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), furMat);
  cranium.scale.set(1.12, 0.94, 0.98);
  head.add(cranium);

  // Cream cheeks & snout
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

  // Eyes with glossy catchlight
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

    // Shiba eyebrow beans
    const brow = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), creamMat);
    brow.scale.set(1.2, 0.75, 0.5);
    brow.position.set(side * 0.16, 0.21, 0.36);
    head.add(brow);

    // Blush
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), blushMat);
    blush.scale.set(1.25, 0.65, 0.3);
    blush.position.set(side * 0.31, -0.05, 0.32);
    head.add(blush);
  }

  // Perky ears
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
    eyes,
    paws,
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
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

  // Chubby frog body
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), skinMat);
  torso.scale.set(1.18, 0.82, 1.02);
  torso.position.set(0, 0.48, 0);
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), bellyMat);
  belly.scale.set(1.06, 0.72, 0.66);
  belly.position.set(0, 0.36, 0.28);
  body.add(belly);

  // Feet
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

  // Head/eye domes mounted on upper torso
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

  // Cute leaf sprout on top
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.22, 8), leafMat);
  stem.position.set(0, 0.24, 0.0);
  stem.rotation.z = -0.12;
  head.add(stem);

  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), leafMat);
  leaf.scale.set(1.35, 0.25, 0.72);
  leaf.position.set(0.12, 0.36, 0.02);
  leaf.rotation.z = 0.28;
  head.add(leaf);

  // Smile bar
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
    eyes,
    paws,
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}

export function createProceduralPet(id: ProceduralPetId): ProceduralPetRig {
  switch (id) {
    case 'pipo-frog':
      return buildPipoFrog();
    case 'mochi-shiba':
    default:
      return buildMochiShiba();
  }
}
