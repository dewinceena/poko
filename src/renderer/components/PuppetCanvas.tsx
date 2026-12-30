import { useEffect, useState } from 'react';
import type { BehaviorMode, ProceduralMood } from '../../shared/types';

interface PuppetCanvasProps {
  assetUrl: string;
  behavior?: BehaviorMode;
  mood?: ProceduralMood;
  energy?: number;
  petPulse?: number;
  bounceAmplitude?: number;
  swayAmplitude?: number;
  rotationYDeg?: number;
  idleMotionOn3d?: boolean;
  className?: string;
}

/**
 * Fast local edge flood-fill background remover so users without a fal.ai key
 * can still turn solid/light-background pet photos into instant transparent puppets.
 */
export async function removeSimpleBackgroundToPngDataUrl(
  imageSrc: string,
  tolerance = 46
): Promise<string> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not read image for local cutout.'));
    img.src = imageSrc;
  });

  const maxSide = 640;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample average border background color from the 4 corners
  const corners = [0, w - 1, (h - 1) * w, (h - 1) * w + (w - 1)];
  let br = 0;
  let bg = 0;
  let bb = 0;
  for (const idx of corners) {
    const o = idx * 4;
    br += data[o];
    bg += data[o + 1];
    bb += data[o + 2];
  }
  br /= 4;
  bg /= 4;
  bb /= 4;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfMatch = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    const o = p * 4;
    const dist = Math.hypot(data[o] - br, data[o + 1] - bg, data[o + 2] - bb);
    if (dist <= tolerance) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfMatch(x, 0);
    pushIfMatch(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfMatch(0, y);
    pushIfMatch(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const o = p * 4;
    data[o + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    pushIfMatch(x + 1, y);
    pushIfMatch(x - 1, y);
    pushIfMatch(x, y + 1);
    pushIfMatch(x, y - 1);
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export function PuppetCanvas({
  assetUrl,
  behavior = 'perch',
  mood = 'idle',
  energy = 1,
  petPulse = 0,
  idleMotionOn3d = true,
  className = '',
}: PuppetCanvasProps) {
  const [hopping, setHopping] = useState(false);

  useEffect(() => {
    if (!petPulse) return;
    setHopping(true);
    const id = setTimeout(() => setHopping(false), 500);
    return () => clearTimeout(id);
  }, [petPulse]);

  const spd = Math.max(0.35, 0.7 + energy * 0.75);
  let animClass = idleMotionOn3d ? 'pokopuff-puppet-breathe' : '';
  let baseDur = 2.6;

  if (hopping) {
    animClass = 'pokopuff-puppet-hop';
    baseDur = 0.48;
  } else if (!idleMotionOn3d) {
    animClass = '';
  } else if (mood === 'spin') {
    animClass = 'pokopuff-puppet-spin';
    baseDur = 3.2;
  } else if (mood === 'excited') {
    animClass = 'pokopuff-puppet-excited';
    baseDur = 1.05;
  } else if (mood === 'dance') {
    animClass = 'pokopuff-puppet-dance';
    baseDur = 1.35;
  } else if (mood === 'float') {
    animClass = 'pokopuff-puppet-float';
    baseDur = 3.1;
  } else if (mood === 'shy') {
    animClass = 'pokopuff-puppet-shy';
    baseDur = 3.4;
  } else if (mood === 'vibing') {
    animClass = 'pokopuff-puppet-vibing';
    baseDur = 1.1;
  } else if (behavior === 'patrol') {
    animClass = 'pokopuff-puppet-patrol';
    baseDur = 1.1;
  } else if (mood === 'happy') {
    animClass = 'pokopuff-puppet-happy';
    baseDur = 1.4;
  } else if (mood === 'curious') {
    animClass = 'pokopuff-puppet-curious';
    baseDur = 2.9;
  } else if (mood === 'sleepy') {
    animClass = 'pokopuff-puppet-sleepy';
    baseDur = 4.2;
  }

  const duration = hopping ? `${baseDur}s` : `${(baseDur / spd).toFixed(2)}s`;

  return (
    <div className={`w-full h-full flex items-end justify-center select-none ${className}`}>
      <img
        src={assetUrl}
        alt="Companion puppet"
        draggable={false}
        className={`w-full h-full object-contain pointer-events-none pokopuff-puppet-img ${animClass}`}
        style={{ '--pokopuff-dur': duration } as React.CSSProperties}
      />
    </div>
  );
}
