import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BehaviorMode, ProceduralMood, ProceduralPetId } from '../../shared/types';
import { createProceduralPet, type ProceduralPetRig } from './proceduralPets';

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
  onClipsLoaded?: (clipNames: string[]) => void;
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
  onClipsLoaded,
}: ThreeCompanionCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const stateRef = useRef({
    behavior,
    mood,
    energy,
    selectedClip,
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

  useEffect(() => {
    stateRef.current.behavior = behavior;
    stateRef.current.mood = mood;
    stateRef.current.energy = energy;
    stateRef.current.selectedClip = selectedClip;
    if (petPulse !== stateRef.current.lastPulse) {
      stateRef.current.lastPulse = petPulse;
      stateRef.current.pulseTimer = 0.7;
    }
  }, [behavior, mood, energy, selectedClip, petPulse]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    setLoadError(null);
    const width = Math.max(80, el.clientWidth || 220);
    const height = Math.max(80, el.clientHeight || 220);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !lowPowerMode,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(lowPowerMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);

    el.innerHTML = '';
    el.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 1.05, 3.85);
    camera.lookAt(0, 0.68, 0);

    // Warm tactile studio 3-point lighting
    const hemi = new THREE.HemisphereLight('#FFF8EE', '#B8A896', 1.45);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#FFF4E4', 2.0);
    key.position.set(3.2, 5.2, 4.0);
    scene.add(key);

    const rim = new THREE.DirectionalLight('#FFD1BE', 0.95);
    rim.position.set(-3.0, 2.4, -2.6);
    scene.add(rim);

    // Soft grounded shadow disc
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 58);
      grad.addColorStop(0, 'rgba(31, 28, 24, 0.28)');
      grad.addColorStop(0.55, 'rgba(31, 28, 24, 0.12)');
      grad.addColorStop(1, 'rgba(31, 28, 24, 0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.01;
    scene.add(shadowMesh);

    const modelPivot = new THREE.Group();
    scene.add(modelPivot);

    let disposed = false;
    let rig: ProceduralPetRig | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let activeClipName: string | undefined;
    let actions = new Map<string, THREE.AnimationAction>();
    let loadedRoot: THREE.Object3D | null = null;

    if (proceduralId || assetUrl.startsWith('builtin://')) {
      const petId: ProceduralPetId =
        proceduralId || (assetUrl.includes('pipo') ? 'pipo-frog' : 'mochi-shiba');
      rig = createProceduralPet(petId);
      modelPivot.add(rig.root);
      onClipsLoaded?.(['Idle', 'Happy', 'Curious', 'Sleepy', 'Spin']);
    } else if (assetUrl) {
      const loader = new GLTFLoader();
      loader.load(
        assetUrl,
        (gltf) => {
          if (disposed) return;
          const model = gltf.scene;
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
            -box.min.y * normScale,
            -center.z * normScale
          );

          modelPivot.add(model);
          loadedRoot = model;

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
      const w = Math.max(80, containerRef.current.clientWidth || 220);
      const h = Math.max(80, containerRef.current.clientHeight || 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(el);

    const targetFps = maxFps ?? (lowPowerMode ? 24 : 30);
    const minFrameMs = 1000 / Math.max(10, targetFps);
    const clock = new THREE.Clock();
    let rafId = 0;
    let lastRenderMs = 0;
    let isPaused = document.hidden;

    const animate = (nowMs = 0) => {
      if (disposed || isPaused) return;
      rafId = requestAnimationFrame(animate);

      if (lastRenderMs !== 0 && nowMs - lastRenderMs < minFrameMs) {
        return;
      }
      lastRenderMs = nowMs;

      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.elapsedTime;
      const s = stateRef.current;
      const spd = 0.7 + s.energy * 0.75;

      // Switch skeletal clip if user selected a new one
      if (mixer && actions.size > 0 && s.selectedClip && s.selectedClip !== activeClipName) {
        const nextAction = actions.get(s.selectedClip);
        if (nextAction) {
          const prev = activeClipName ? actions.get(activeClipName) : undefined;
          prev?.fadeOut(0.25);
          nextAction.reset().fadeIn(0.25).play();
          activeClipName = s.selectedClip;
        }
      }
      if (mixer) mixer.update(dt * Math.max(0.5, s.energy));

      // Click-to-pet joyful hop boost
      let extraHop = 0;
      let extraSpin = 0;
      if (s.pulseTimer > 0) {
        s.pulseTimer = Math.max(0, s.pulseTimer - dt);
        const p = 1 - s.pulseTimer / 0.7;
        extraHop = Math.sin(p * Math.PI) * 0.34;
        extraSpin = p * Math.PI * 2;
      }

      // Base breathing & mood animation (Procedural 3D Life Engine)
      const effectiveMood = s.mood;
      const breath = Math.sin(t * 2.4 * spd) * 0.032;
      let hopY = Math.max(0, Math.sin(t * 4.2 * spd)) * (effectiveMood === 'happy' ? 0.14 : 0.04);
      let yaw = orbitInteractive ? s.orbitYaw : 0;
      let pitch = orbitInteractive ? s.orbitPitch : 0;
      let roll = 0;

      if (s.behavior === 'patrol') {
        hopY = Math.abs(Math.sin(t * 5.8 * spd)) * 0.12;
        roll = Math.sin(t * 5.8 * spd) * 0.09;
        if (!orbitInteractive) yaw += Math.sin(t * 0.9 * spd) * 0.35;
      } else if (s.behavior === 'peeker') {
        roll = Math.sin(t * 1.8 * spd) * 0.08 + 0.06;
        if (!orbitInteractive) yaw += 0.22;
      } else if (s.behavior === 'roam') {
        hopY = Math.sin(t * 2.6 * spd) * 0.09 + 0.1;
        if (!orbitInteractive) yaw += Math.sin(t * 1.1 * spd) * 0.4;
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
        pitch += 0.12;
      } else if (effectiveMood === 'curious') {
        roll += Math.sin(t * 1.6 * spd) * 0.14;
      }

      modelPivot.position.y = hopY + extraHop;
      modelPivot.rotation.y = yaw + extraSpin;
      modelPivot.rotation.x = pitch;
      modelPivot.rotation.z = roll;
      modelPivot.scale.set(1 - breath * 0.45, 1 + breath, 1 - breath * 0.45);

      // Shadow subtly shrinks as pet hops
      const sFactor = Math.max(0.65, 1 - (hopY + extraHop) * 0.65);
      shadowMesh.scale.set(sFactor, sFactor, 1);

      // Extra articulated rig charm for procedural starter pets
      if (rig) {
        if (rig.tail) {
          rig.tail.rotation.z = Math.sin(t * (effectiveMood === 'happy' ? 10 : 4.2) * spd) * 0.34;
        }
        if (rig.leftEar && rig.rightEar) {
          const wiggle = Math.sin(t * 6 * spd) * 0.07;
          rig.leftEar.rotation.z = -0.32 + wiggle;
          rig.rightEar.rotation.z = 0.32 - wiggle;
        }
        // Subtle head tilt / gaze
        rig.head.rotation.y = THREE.MathUtils.lerp(
          rig.head.rotation.y,
          pointerRef && s.behavior === 'cursor_buddy'
            ? (pointerRef.current.x - 0.5) * 0.48
            : Math.sin(t * 1.3 * spd) * 0.16,
          0.1
        );
        rig.head.rotation.z = effectiveMood === 'curious' ? 0.16 : Math.sin(t * 1.1) * 0.04;

        // Blink every ~3.4 seconds
        const blinkPhase = (t * 0.95) % 3.4;
        const isBlink = blinkPhase > 3.24 || effectiveMood === 'sleepy';
        for (const eye of rig.eyes) {
          eye.scale.y = THREE.MathUtils.lerp(eye.scale.y, isBlink ? 0.12 : 1, 0.35);
        }
      }

      renderer.render(scene, camera);
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (document.hidden) {
        isPaused = true;
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (isPaused) {
        isPaused = false;
        clock.getDelta();
        lastRenderMs = 0;
        rafId = requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!isPaused) {
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      resizeObserver.disconnect();
      if (rig) rig.dispose();
      if (loadedRoot) {
        loadedRoot.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      }
      shadowTex.dispose();
      shadowMesh.geometry.dispose();
      (shadowMesh.material as THREE.Material).dispose();
      renderer.dispose();
      el.innerHTML = '';
    };
  }, [assetUrl, proceduralId, lowPowerMode, maxFps]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!orbitInteractive) return;
    stateRef.current.dragging = true;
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
  };

  const handlePointerUp = () => {
    stateRef.current.dragging = false;
  };

  return (
    <div
      className={`relative w-full h-full select-none ${orbitInteractive ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div ref={containerRef} className="w-full h-full" />
      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center text-xs font-medium px-3 text-center rounded-xl bg-[var(--bg-sunken)] text-[var(--ink-secondary)]">
          {loadError}
        </div>
      )}
    </div>
  );
}
