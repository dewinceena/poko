import * as THREE from 'three';

const TEXTURE_KEYS = [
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
  'envMap',
] as const;

let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedCanvasW = 0;
let sharedCanvasH = 0;
let contextLost = false;
let sharedShadowTexture: THREE.CanvasTexture | null = null;
const canvas2dCache = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();

interface FrameSubscriber {
  minFrameMs: number;
  lastPhase: number;
  cb: (nowMs: number) => void;
}

const frameSubscribers = new Set<FrameSubscriber>();
let sharedRafId = 0;

function runSharedRaf(nowMs: number): void {
  if (frameSubscribers.size === 0) {
    sharedRafId = 0;
    return;
  }
  sharedRafId = requestAnimationFrame(runSharedRaf);
  for (const sub of frameSubscribers) {
    const phase = Math.floor(nowMs / sub.minFrameMs);
    if (sub.lastPhase !== phase) {
      sub.lastPhase = phase;
      sub.cb(nowMs);
    }
  }
}

/**
 * Shared single-rAF scheduler per window so all 3D companions at the same FPS
 * render inside the exact same frame (one composite / GPU readback per tick).
 */
export function subscribeThreeFrame(
  targetFps: number,
  onTick: (nowMs: number) => void
): () => void {
  const fps = Math.max(10, targetFps);
  const sub: FrameSubscriber = {
    minFrameMs: 1000 / fps,
    lastPhase: -1,
    cb: onTick,
  };
  frameSubscribers.add(sub);
  if (!sharedRafId) {
    sharedRafId = requestAnimationFrame(runSharedRaf);
  }
  return () => {
    frameSubscribers.delete(sub);
    if (frameSubscribers.size === 0 && sharedRafId) {
      cancelAnimationFrame(sharedRafId);
      sharedRafId = 0;
    }
  };
}

function ensureSharedRenderer(lowPowerMode = true): THREE.WebGLRenderer | null {
  if (contextLost) return null;
  if (sharedRenderer) return sharedRenderer;

  try {
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !lowPowerMode,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);
    renderer.setScissorTest(true);

    const canvas = renderer.domElement;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      contextLost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      contextLost = false;
    });

    sharedCanvasW = 256;
    sharedCanvasH = 256;
    renderer.setSize(sharedCanvasW, sharedCanvasH, false);
    sharedRenderer = renderer;
    return renderer;
  } catch {
    return null;
  }
}

export function getSharedShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTexture) return sharedShadowTexture;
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
  sharedShadowTexture = new THREE.CanvasTexture(shadowCanvas);
  return sharedShadowTexture;
}

/**
 * Renders a 3D scene using the single shared WebGLRenderer (one WebGL context per window)
 * and synchronously blits the rendered pixels onto the target 2D canvas.
 */
export function renderSceneToCanvas(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  targetCanvas: HTMLCanvasElement,
  pixelW: number,
  pixelH: number,
  lowPowerMode = true
): boolean {
  const renderer = ensureSharedRenderer(lowPowerMode);
  if (!renderer) return false;

  const w = Math.max(1, Math.round(pixelW));
  const h = Math.max(1, Math.round(pixelH));

  if (w > sharedCanvasW || h > sharedCanvasH) {
    sharedCanvasW = Math.max(sharedCanvasW, w);
    sharedCanvasH = Math.max(sharedCanvasH, h);
    renderer.setSize(sharedCanvasW, sharedCanvasH, false);
  }

  if (targetCanvas.width !== w || targetCanvas.height !== h) {
    targetCanvas.width = w;
    targetCanvas.height = h;
  }

  // Render into the top-left corner in screen coords (bottom-left origin in WebGL).
  const glY = sharedCanvasH - h;
  renderer.setViewport(0, glY, w, h);
  renderer.setScissor(0, glY, w, h);
  renderer.clear();
  renderer.render(scene, camera);

  let ctx = canvas2dCache.get(targetCanvas) ?? null;
  if (!ctx) {
    ctx = targetCanvas.getContext('2d');
    if (ctx) {
      canvas2dCache.set(targetCanvas, ctx);
    }
  }
  if (!ctx) return false;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(renderer.domElement, 0, 0, w, h, 0, 0, w, h);
  return true;
}

export function disposeMaterialAndTextures(mat: THREE.Material): void {
  const rec = mat as unknown as Record<string, unknown>;
  for (const key of TEXTURE_KEYS) {
    const val = rec[key];
    if (val instanceof THREE.Texture) {
      val.dispose();
    }
  }
  mat.dispose();
}

export function disposeObjectTree(root: THREE.Object3D): void {
  const seenMaterials = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !seenMaterials.has(m)) {
          seenMaterials.add(m);
          disposeMaterialAndTextures(m);
        }
      }
    }
  });
}
