import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  BehaviorMode,
  LightingPreset,
  Model3dStats,
  ModelQualityPreset,
  ProceduralMood,
  ProceduralPetId,
} from '../../shared/types';
import { createProceduralPet, resolveProceduralPetId, type ProceduralPetRig } from './proceduralPets';
import { optimizeGlbScene } from './glbOptimizer';
import {
  disposeObjectTree,
  getSharedShadowTexture,
  renderSceneToCanvas,
  subscribeThreeFrame,
} from './sharedThreeRenderer';

const LIGHTING_PRESETS: Record<
  LightingPreset,
  {
    hemiSky: string;
    hemiGround: string;
    hemiInt: number;
    keyCol: string;
    keyInt: number;
    rimCol: string;
    rimInt: number;
  }
> = {
  warm: {
    hemiSky: '#FFF8EE',
    hemiGround: '#B8A896',
    hemiInt: 1.45,
    keyCol: '#FFF4E4',
    keyInt: 2.0,
    rimCol: '#FFD1BE',
    rimInt: 0.95,
  },
  studio: {
    hemiSky: '#FFFFFF',
    hemiGround: '#C8CFD8',
    hemiInt: 1.6,
    keyCol: '#FFFFFF',
    keyInt: 2.25,
    rimCol: '#DCE8FF',
    rimInt: 1.15,
  },
  sunset: {
    hemiSky: '#FFD4B0',
    hemiGround: '#7C5368',
    hemiInt: 1.35,
    keyCol: '#FF9E64',
    keyInt: 2.2,
    rimCol: '#C77DFF',
    rimInt: 1.35,
  },
  neon: {
    hemiSky: '#98F5E1',
    hemiGround: '#3E2F5B',
    hemiInt: 1.3,
    keyCol: '#72EFDD',
    keyInt: 1.9,
    rimCol: '#FF70A6',
    rimInt: 1.8,
  },
  soft: {
    hemiSky: '#FDF6F0',
    hemiGround: '#D6CCBE',
    hemiInt: 1.7,
    keyCol: '#FFFBF5',
    keyInt: 1.3,
    rimCol: '#FFE5EC',
    rimInt: 0.7,
  },
};

interface ThreeCompanionCanvasProps {
  assetUrl: string;
  proceduralId?: ProceduralPetId;
  behavior?: BehaviorMode;
  mood?: ProceduralMood;
  energy?: number;
  selectedClip?: string;
  orbitInteractive?: boolean;
  petPulse?: number;
  pointerRef?: React.MutableRefObject<{ x: number; y: number }>;
  lowPowerMode?: boolean;
  maxFps?: number;
  className?: string;
  bounceAmplitude?: number;
  swayAmplitude?: number;
  breathAmplitude?: number;
  rotationYDeg?: number;
  rotationXDeg?: number;
  rotationZDeg?: number;
  modelZoom?: number;
  modelOffsetY?: number;
  modelQuality?: ModelQualityPreset;
  targetFps?: number;
  autoSpinSpeed?: number;
  clipSpeed?: number;
  idleMotionOn3d?: boolean;
  lightingPreset?: LightingPreset;
  showShadow?: boolean;
  onClipsLoaded?: (clipNames: string[]) => void;
  onModelStats?: (stats: Model3dStats) => void;
}

export function ThreeCompanionCanvas({
  assetUrl,
  proceduralId,
  behavior = 'perch',
  mood = 'idle',
  energy = 1,
  selectedClip,
  orbitInteractive = false,
  petPulse = 0,
  pointerRef,
  lowPowerMode = true,
  maxFps,
  className = '',
  bounceAmplitude = 1,
  swayAmplitude = 1,
  breathAmplitude = 1,
  rotationYDeg = 0,
  rotationXDeg = 0,
  rotationZDeg = 0,
  modelZoom = 1,
  modelOffsetY = 0,
  modelQuality = 'auto',
  targetFps = 0,
  autoSpinSpeed = 0,
  clipSpeed = 1,
  idleMotionOn3d = true,
  lightingPreset = 'warm',
  showShadow = true,
  onClipsLoaded,
  onModelStats,
}: ThreeCompanionCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const onModelStatsRef = useRef(onModelStats);
  onModelStatsRef.current = onModelStats;

  const isProcedural = Boolean(proceduralId || assetUrl.startsWith('builtin://'));
  const effectiveQuality: ModelQualityPreset = isProcedural ? 'original' : modelQuality;

  const stateRef = useRef({
    behavior,
    mood,
    energy,
    selectedClip,
    bounceAmplitude,
    swayAmplitude,
    breathAmplitude,
    rotationYDeg,
    rotationXDeg,
    rotationZDeg,
    modelZoom,
    modelOffsetY,
    modelQuality: effectiveQuality,
    targetFps,
    autoSpinSpeed,
    clipSpeed,
    idleMotionOn3d,
    lightingPreset,
    showShadow,
    dirty: true,
    petPulse,
    lastPulse: petPulse,
    pulseTimer: 0,
    orbitYaw: 0,
    orbitPitch: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    startYaw: 0,
    startPitch: 0,
  });

  const renderOnceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    stateRef.current.behavior = behavior;
    stateRef.current.mood = mood;
    stateRef.current.energy = energy;
    stateRef.current.selectedClip = selectedClip;
    stateRef.current.bounceAmplitude = bounceAmplitude;
    stateRef.current.swayAmplitude = swayAmplitude;
    stateRef.current.breathAmplitude = breathAmplitude;
    stateRef.current.rotationYDeg = rotationYDeg;
    stateRef.current.rotationXDeg = rotationXDeg;
    stateRef.current.rotationZDeg = rotationZDeg;
    stateRef.current.modelZoom = modelZoom;
    stateRef.current.modelOffsetY = modelOffsetY;
    stateRef.current.modelQuality = effectiveQuality;
    stateRef.current.targetFps = targetFps;
    stateRef.current.autoSpinSpeed = autoSpinSpeed;
    stateRef.current.clipSpeed = clipSpeed;
    stateRef.current.idleMotionOn3d = idleMotionOn3d;
    stateRef.current.lightingPreset = lightingPreset;
    stateRef.current.showShadow = showShadow;
    stateRef.current.dirty = true;
    if (petPulse !== stateRef.current.lastPulse) {
      stateRef.current.lastPulse = petPulse;
      stateRef.current.pulseTimer = 0.7;
    }
    renderOnceRef.current?.();
  }, [
    behavior,
    mood,
    energy,
    selectedClip,
    bounceAmplitude,
    swayAmplitude,
    breathAmplitude,
    rotationYDeg,
    rotationXDeg,
    rotationZDeg,
    modelZoom,
    modelOffsetY,
    effectiveQuality,
    targetFps,
    autoSpinSpeed,
    clipSpeed,
    idleMotionOn3d,
    lightingPreset,
    showShadow,
    petPulse,
  ]);

  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    setLoadError(null);
    let cssW = Math.max(80, el.clientWidth || 220);
    let cssH = Math.max(80, el.clientHeight || 220);
    const dpr = lowPowerMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, cssW / cssH, 0.1, 40);
    camera.position.set(0, 1.05, 3.85);
    camera.lookAt(0, 0.68, 0);

    const hemi = new THREE.HemisphereLight('#FFF8EE', '#B8A896', 1.45);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#FFF4E4', 2.0);
    key.position.set(3.2, 5.2, 4.0);
    scene.add(key);

    const rim = new THREE.DirectionalLight('#FFD1BE', 0.95);
    rim.position.set(-3.0, 2.4, -2.6);
    scene.add(rim);

    const shadowTex = getSharedShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.7, 1.7);
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.01;
    scene.add(shadowMesh);

    const modelPivot = new THREE.Group();
    scene.add(modelPivot);

    const orientGroup = new THREE.Group();
    modelPivot.add(orientGroup);

    let disposed = false;
    let rig: ProceduralPetRig | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let activeClipName: string | undefined;
    let actions = new Map<string, THREE.AnimationAction>();
    let loadedRoot: THREE.Object3D | null = null;
    let modelStats: Model3dStats | null = null;
    let lastOrientKey = '';
    let cachedGroundY = 0;

    const syncOrientation = () => {
      const s = stateRef.current;
      orientGroup.rotation.order = 'YXZ';
      orientGroup.rotation.set(
        THREE.MathUtils.degToRad(s.rotationXDeg),
        THREE.MathUtils.degToRad(s.rotationYDeg),
        THREE.MathUtils.degToRad(s.rotationZDeg)
      );
      orientGroup.scale.setScalar(s.modelZoom);

      if (loadedRoot) {
        const keyStr = `${s.rotationXDeg}:${s.rotationYDeg}:${s.rotationZDeg}:${s.modelZoom}`;
        if (keyStr !== lastOrientKey) {
          lastOrientKey = keyStr;
          orientGroup.position.y = 0;
          orientGroup.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(orientGroup);
          cachedGroundY = Number.isFinite(box.min.y) ? -box.min.y : 0;
        }
        orientGroup.position.y = cachedGroundY + s.modelOffsetY;
      } else {
        orientGroup.position.y = s.modelOffsetY;
      }
    };

    if (proceduralId || assetUrl.startsWith('builtin://')) {
      const petId = resolveProceduralPetId(proceduralId, assetUrl);
      rig = createProceduralPet(petId);
      orientGroup.add(rig.root);
      syncOrientation();
      onClipsLoaded?.([
        'Idle',
        'Happy',
        'Curious',
        'Sleepy',
        'Spin',
        'Excited',
        'Dance',
        'Float',
        'Shy',
        'Vibing',
      ]);
    } else if (assetUrl) {
      const loader = new GLTFLoader();
      loader.load(
        assetUrl,
        (gltf) => {
          if (disposed) {
            disposeObjectTree(gltf.scene);
            return;
          }
          const model = gltf.scene;

          // Optimize heavy AI-generated / high-res GLBs before first draw
          const optStats = optimizeGlbScene(model, effectiveQuality, lowPowerMode);
          modelStats = optStats;

          // Center model around its origin so Yaw/Pitch/Roll rotate cleanly in place
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const normScale = 1.48 / maxDim;
          model.scale.setScalar(normScale);
          model.position.set(
            -center.x * normScale,
            -center.y * normScale,
            -center.z * normScale
          );

          orientGroup.add(model);
          loadedRoot = model;
          lastOrientKey = '';
          syncOrientation();
          onModelStatsRef.current?.(optStats);

          if (gltf.animations && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            actions = new Map();
            const names = gltf.animations.map((clip, idx) => clip.name || `Clip ${idx + 1}`);
            gltf.animations.forEach((clip, idx) => {
              const name = names[idx];
              const act = mixer!.clipAction(clip);
              actions.set(name, act);
            });
            const initialName = stateRef.current.selectedClip && actions.has(stateRef.current.selectedClip)
              ? stateRef.current.selectedClip
              : names[0];
            actions.get(initialName)?.play();
            activeClipName = initialName;
            onClipsLoaded?.(names);
          } else {
            onClipsLoaded?.([]);
          }
          stateRef.current.dirty = true;
          renderOnceRef.current?.();
        },
        undefined,
        () => {
          if (!disposed) {
            setLoadError('Could not load 3D model');
          }
        }
      );
    }

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !containerRef.current) return;
      cssW = Math.max(80, containerRef.current.clientWidth || 220);
      cssH = Math.max(80, containerRef.current.clientHeight || 220);
      camera.aspect = cssW / cssH;
      camera.updateProjectionMatrix();
      stateRef.current.dirty = true;
      renderOnceRef.current?.();
    });
    resizeObserver.observe(el);

    const resolveDesiredFps = (): number => {
      const s = stateRef.current;
      if (s.targetFps > 0) return Math.max(5, Math.min(60, s.targetFps));
      if (maxFps) return maxFps;
      if (effectiveQuality === 'eco') return 15;
      return lowPowerMode ? 20 : 30;
    };

    const clock = new THREE.Clock();
    const isOverlay = document.body.classList.contains('overlay-body');
    let unsubscribeRaf: (() => void) | null = null;
    let isPaused = !isOverlay && (document.hidden || !document.hasFocus());
    let avgRenderMs = 0;
    let lastDrawWallMs = 0;
    let lastTelemetryMs = 0;

    let lastLightingPreset: LightingPreset | null = null;
    const drawFrame = (force = false) => {
      if (disposed) return;

      const s = stateRef.current;
      const isStatic =
        !s.idleMotionOn3d &&
        !s.autoSpinSpeed &&
        !mixer &&
        s.pulseTimer <= 0 &&
        !s.dragging;

      // Zero-GPU idle skip when model is static and nothing changed
      if (!force && isStatic && !s.dirty) {
        return;
      }

      const nowWall = performance.now();
      const desiredFps = resolveDesiredFps();
      let adaptiveFps = desiredFps;
      if (avgRenderMs > 26) adaptiveFps = Math.min(adaptiveFps, 8);
      else if (avgRenderMs > 15) adaptiveFps = Math.min(adaptiveFps, 12);
      else if (avgRenderMs > 9) adaptiveFps = Math.min(adaptiveFps, 16);

      if (!force && lastDrawWallMs > 0 && nowWall - lastDrawWallMs < 1000 / Math.max(5, adaptiveFps)) {
        return;
      }
      lastDrawWallMs = nowWall;
      s.dirty = false;

      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.elapsedTime;
      const spd = 0.7 + s.energy * 0.75;

      // Apply base orientation & auto-grounding (cached so Box3 only runs when changed)
      syncOrientation();

      // Apply lighting preset dynamically without recreating the WebGL scene
      if (s.lightingPreset !== lastLightingPreset) {
        const lp = LIGHTING_PRESETS[s.lightingPreset] ?? LIGHTING_PRESETS.warm;
        hemi.color.set(lp.hemiSky);
        hemi.groundColor.set(lp.hemiGround);
        hemi.intensity = lp.hemiInt;
        key.color.set(lp.keyCol);
        key.intensity = lp.keyInt;
        rim.color.set(lp.rimCol);
        rim.intensity = lp.rimInt;
        lastLightingPreset = s.lightingPreset;
      }
      shadowMesh.visible = s.showShadow;

      if (mixer && actions.size > 0 && s.selectedClip && s.selectedClip !== activeClipName) {
        const nextAction = actions.get(s.selectedClip);
        if (nextAction) {
          const prev = activeClipName ? actions.get(activeClipName) : undefined;
          prev?.fadeOut(0.25);
          nextAction.reset().fadeIn(0.25).play();
          activeClipName = s.selectedClip;
        }
      }
      if (mixer) mixer.update(dt * Math.max(0.15, s.clipSpeed * (0.55 + s.energy * 0.45)));

      let extraHop = 0;
      let extraSpin = 0;
      if (s.pulseTimer > 0) {
        s.pulseTimer = Math.max(0, s.pulseTimer - dt);
        const p = 1 - s.pulseTimer / 0.7;
        extraHop = Math.sin(p * Math.PI) * 0.34;
        extraSpin = p * Math.PI * 2;
      }

      const spinOffset = s.autoSpinSpeed ? t * s.autoSpinSpeed * 1.1 : 0;

      const effectiveMood = s.mood;
      const lifeOn = s.idleMotionOn3d;
      const bAmp = lifeOn ? s.bounceAmplitude : 0;
      const sAmp = lifeOn ? s.swayAmplitude : 0;
      const brAmp = lifeOn ? s.breathAmplitude : 0;

      const breath = Math.sin(t * 2.4 * spd) * 0.032 * brAmp;
      let hopY =
        Math.max(0, Math.sin(t * 4.2 * spd)) * (effectiveMood === 'happy' ? 0.14 : 0.04) * bAmp;
      let yaw = (orbitInteractive ? s.orbitYaw : 0) + spinOffset;
      let pitch = orbitInteractive ? s.orbitPitch : 0;
      let roll = 0;

      if (lifeOn) {
        if (s.behavior === 'patrol') {
          hopY = Math.abs(Math.sin(t * 5.8 * spd)) * 0.12 * bAmp;
          roll = Math.sin(t * 5.8 * spd) * 0.09 * sAmp;
          if (!orbitInteractive) yaw += Math.sin(t * 0.9 * spd) * 0.35 * sAmp;
        } else if (s.behavior === 'peeker') {
          roll = (Math.sin(t * 1.8 * spd) * 0.08 + 0.06) * sAmp;
          if (!orbitInteractive) yaw += 0.22 * sAmp;
        } else if (s.behavior === 'roam') {
          hopY = (Math.sin(t * 2.6 * spd) * 0.09 + 0.1) * bAmp;
          if (!orbitInteractive) yaw += Math.sin(t * 1.1 * spd) * 0.4 * sAmp;
        } else if (s.behavior === 'cursor_buddy' && pointerRef) {
          const px = (pointerRef.current.x - 0.5) * 2;
          const py = (pointerRef.current.y - 0.5) * 2;
          yaw += px * 0.52;
          pitch += py * 0.2;
        }

        if (effectiveMood === 'spin') {
          yaw += t * 1.6 * spd;
        } else if (effectiveMood === 'sleepy') {
          hopY *= 0.2;
          pitch += 0.12 * Math.max(0.2, sAmp);
        } else if (effectiveMood === 'curious') {
          roll += Math.sin(t * 1.6 * spd) * 0.14 * sAmp;
        } else if (effectiveMood === 'excited') {
          hopY = Math.abs(Math.sin(t * 7.8 * spd)) * 0.22 * bAmp;
          roll += Math.sin(t * 7.8 * spd) * 0.13 * sAmp;
        } else if (effectiveMood === 'dance') {
          hopY = Math.abs(Math.sin(t * 5.4 * spd)) * 0.14 * bAmp;
          roll += Math.sin(t * 2.7 * spd) * 0.18 * sAmp;
          if (!orbitInteractive) yaw += Math.sin(t * 2.7 * spd) * 0.28 * sAmp;
        } else if (effectiveMood === 'float') {
          hopY = (Math.sin(t * 1.9 * spd) * 0.11 + 0.18) * bAmp;
          roll += Math.sin(t * 1.1 * spd) * 0.06 * sAmp;
        } else if (effectiveMood === 'shy') {
          hopY *= 0.25;
          pitch += 0.08 * sAmp;
          if (!orbitInteractive) yaw += Math.sin(t * 0.9 * spd) * 0.22 * sAmp;
        } else if (effectiveMood === 'vibing') {
          hopY = Math.abs(Math.sin(t * 6.0 * spd)) * 0.06 * bAmp;
          pitch += Math.sin(t * 6.0 * spd) * 0.11 * Math.max(0.3, sAmp);
          roll += Math.sin(t * 3.0 * spd) * 0.06 * sAmp;
        }
      }

      modelPivot.position.y = hopY + extraHop;
      modelPivot.rotation.y = yaw + extraSpin;
      modelPivot.rotation.x = pitch;
      modelPivot.rotation.z = roll;
      modelPivot.scale.set(1 - breath * 0.45, 1 + breath, 1 - breath * 0.45);

      const sFactor = Math.max(0.65, 1 - (hopY + extraHop) * 0.65);
      shadowMesh.scale.set(sFactor, sFactor, 1);

      if (rig) {
        const earBase = rig.earBaseZ ?? 0.32;
        if (rig.tail) {
          rig.tail.rotation.z =
            Math.sin(t * (effectiveMood === 'happy' || effectiveMood === 'excited' ? 10 : 4.2) * spd) *
            0.34 *
            Math.max(0.2, sAmp);
        }
        if (rig.leftEar && rig.rightEar) {
          const wiggle = Math.sin(t * 6 * spd) * 0.07 * Math.max(0.2, sAmp);
          rig.leftEar.rotation.z = -earBase + wiggle;
          rig.rightEar.rotation.z = earBase - wiggle;
        }
        if (rig.leftWing && rig.rightWing) {
          const flapSpeed =
            effectiveMood === 'happy' ||
            effectiveMood === 'excited' ||
            effectiveMood === 'dance' ||
            effectiveMood === 'float' ||
            s.behavior === 'patrol'
              ? 8.5
              : 3.2;
          const flap = Math.sin(t * flapSpeed * spd) * 0.24 * Math.max(0.2, sAmp);
          rig.leftWing.rotation.z = -flap;
          rig.rightWing.rotation.z = flap;
        }
        if (rig.floatingAcc) {
          rig.floatingAcc.position.y += Math.sin(t * 2.8 * spd) * 0.002 * bAmp;
          rig.floatingAcc.rotation.y = Math.sin(t * 1.4 * spd) * 0.22 * Math.max(0.2, sAmp);
        }
        if (rig.tentacles) {
          rig.tentacles.forEach((tent, idx) => {
            tent.rotation.x = Math.sin(t * 3.4 * spd + idx * 0.85) * 0.14 * Math.max(0.2, sAmp);
          });
        }
        if (
          rig.paws.length > 0 &&
          (s.behavior === 'patrol' || effectiveMood === 'excited' || effectiveMood === 'dance')
        ) {
          rig.paws.forEach((paw, idx) => {
            paw.rotation.x =
              Math.sin(t * 7.2 * spd + (idx % 2 === 0 ? 0 : Math.PI)) * 0.22 * Math.max(0.2, bAmp);
          });
        } else if (rig.paws.length > 0) {
          rig.paws.forEach((paw) => {
            paw.rotation.x = THREE.MathUtils.lerp(paw.rotation.x, 0, 0.2);
          });
        }
        rig.head.rotation.y = THREE.MathUtils.lerp(
          rig.head.rotation.y,
          pointerRef && s.behavior === 'cursor_buddy'
            ? (pointerRef.current.x - 0.5) * 0.48
            : Math.sin(t * 1.3 * spd) * 0.16 * sAmp,
          0.1
        );
        rig.head.rotation.z =
          effectiveMood === 'curious'
            ? 0.16 * Math.max(0.2, sAmp)
            : effectiveMood === 'shy'
              ? -0.1 * Math.max(0.2, sAmp)
              : Math.sin(t * 1.1) * 0.04 * sAmp;

        const blinkPhase = (t * 0.95) % 3.4;
        const isBlink = blinkPhase > 3.24 || effectiveMood === 'sleepy';
        for (const eye of rig.eyes) {
          eye.scale.y = THREE.MathUtils.lerp(eye.scale.y, isBlink ? 0.12 : 1, 0.35);
        }
      }

      // Cap internal render resolution to avoid huge offscreen readbacks / GPU stalls
      const maxDimPx = effectiveQuality === 'eco' ? 220 : lowPowerMode ? 280 : 420;
      let renderW = cssW * dpr;
      let renderH = cssH * dpr;
      const maxSide = Math.max(renderW, renderH);
      if (maxSide > maxDimPx) {
        const sc = maxDimPx / maxSide;
        renderW *= sc;
        renderH *= sc;
      }

      const t0 = performance.now();
      renderSceneToCanvas(scene, camera, canvas, renderW, renderH, lowPowerMode);
      const elapsed = performance.now() - t0;
      avgRenderMs = avgRenderMs === 0 ? elapsed : avgRenderMs * 0.8 + elapsed * 0.2;

      if (modelStats && onModelStatsRef.current && nowWall - lastTelemetryMs > 1500) {
        lastTelemetryMs = nowWall;
        onModelStatsRef.current({
          ...modelStats,
          avgRenderMs: Math.round(avgRenderMs * 10) / 10,
          effectiveFps: Math.round(adaptiveFps),
        });
      }
    };

    renderOnceRef.current = () => drawFrame(true);
    drawFrame(true);

    const startLoop = () => {
      if (disposed || isPaused || unsubscribeRaf) return;
      clock.getDelta();
      const subFps = Math.max(10, Math.min(60, stateRef.current.targetFps || maxFps || (lowPowerMode ? 20 : 30)));
      unsubscribeRaf = subscribeThreeFrame(subFps, () => {
        if (!disposed && !isPaused) {
          drawFrame(false);
        }
      });
    };

    const stopLoop = () => {
      if (unsubscribeRaf) {
        unsubscribeRaf();
        unsubscribeRaf = null;
      }
    };

    const syncPauseState = () => {
      if (disposed || isOverlay) return;
      const shouldPause = document.hidden || !document.hasFocus();
      if (shouldPause && !isPaused) {
        isPaused = true;
        stopLoop();
      } else if (!shouldPause && isPaused) {
        isPaused = false;
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', syncPauseState);
    if (!isOverlay) {
      window.addEventListener('focus', syncPauseState);
      window.addEventListener('blur', syncPauseState);
    }

    if (!isPaused) {
      startLoop();
    }

    return () => {
      disposed = true;
      renderOnceRef.current = null;
      stopLoop();
      document.removeEventListener('visibilitychange', syncPauseState);
      if (!isOverlay) {
        window.removeEventListener('focus', syncPauseState);
        window.removeEventListener('blur', syncPauseState);
      }
      resizeObserver.disconnect();
      if (mixer) {
        mixer.stopAllAction();
        mixer = null;
      }
      if (rig) rig.dispose();
      if (loadedRoot) {
        disposeObjectTree(loadedRoot);
      }
      shadowGeo.dispose();
      shadowMat.dispose();
    };
  }, [assetUrl, proceduralId, effectiveQuality, lowPowerMode, maxFps]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!orbitInteractive) return;
    stateRef.current.dragging = true;
    stateRef.current.dirty = true;
    stateRef.current.dragStartX = e.clientX;
    stateRef.current.dragStartY = e.clientY;
    stateRef.current.startYaw = stateRef.current.orbitYaw;
    stateRef.current.startPitch = stateRef.current.orbitPitch;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!orbitInteractive || !stateRef.current.dragging) return;
    const dx = e.clientX - stateRef.current.dragStartX;
    const dy = e.clientY - stateRef.current.dragStartY;
    stateRef.current.orbitYaw = stateRef.current.startYaw + dx * 0.012;
    stateRef.current.orbitPitch = Math.max(-0.55, Math.min(0.65, stateRef.current.startPitch + dy * 0.008));
    stateRef.current.dirty = true;
    renderOnceRef.current?.();
  };

  const handlePointerUp = () => {
    stateRef.current.dragging = false;
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none ${orbitInteractive ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center text-xs font-medium px-3 text-center rounded-xl bg-[var(--bg-sunken)] text-[var(--ink-secondary)]">
          {loadError}
        </div>
      )}
    </div>
  );
}
