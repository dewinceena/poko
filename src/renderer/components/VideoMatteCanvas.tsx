import { useEffect, useRef } from 'react';
import type { VideoMatteConfig } from '../../shared/types';

interface VideoMatteCanvasProps {
  assetUrl: string;
  matte: VideoMatteConfig;
  className?: string;
}

function hexToRgb(hex?: string): [number, number, number] | null {
  if (!hex) return null;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return null;
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function VideoMatteCanvas({ assetUrl, matte, className = '' }: VideoMatteCanvasProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (matte.mode !== 'chroma') return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    let raf = 0;
    let rvfcId = 0;
    let cancelled = false;
    let lastDrawMs = 0;
    let keyRgb: [number, number, number] | null = hexToRgb(matte.keyColor);
    const similarity = matte.similarity ?? 0.24;
    const smoothness = matte.smoothness ?? 0.08;
    const minFrameMs = 1000 / 24;

    const processFrame = () => {
      if (document.hidden || video.paused || video.ended) return;
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

      const maxDim = 320;
      const aspect = video.videoWidth / video.videoHeight;
      const targetW = aspect >= 1 ? maxDim : Math.round(maxDim * aspect);
      const targetH = aspect >= 1 ? Math.round(maxDim / aspect) : maxDim;

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.drawImage(video, 0, 0, targetW, targetH);
      const frame = ctx.getImageData(0, 0, targetW, targetH);
      const data = frame.data;

      // Auto-sample corner pixels on first valid frame if no explicit key color provided
      if (!keyRgb) {
        const samples = [
          0,
          (targetW - 1) * 4,
          ((targetH - 1) * targetW) * 4,
          ((targetH - 1) * targetW + (targetW - 1)) * 4,
        ];
        let sr = 0;
        let sg = 0;
        let sb = 0;
        for (const idx of samples) {
          sr += data[idx];
          sg += data[idx + 1];
          sb += data[idx + 2];
        }
        keyRgb = [sr / 4, sg / 4, sb / 4];
      }

      const [kr, kg, kb] = keyRgb;
      const maxDist = Math.sqrt(255 * 255 * 3);
      const simDist = similarity * maxDist;
      const smoothDist = Math.max(4, smoothness * maxDist);
      const outerDist = simDist + smoothDist;
      const simDistSq = simDist * simDist;
      const outerDistSq = outerDist * outerDist;
      const suppressGreen = kg > kr + 25 && kg > kb + 25;

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const dr = r - kr;
        const dg = g - kg;
        const db = b - kb;
        const d2 = dr * dr + dg * dg + db * db;

        if (d2 < simDistSq) {
          data[i + 3] = 0;
        } else if (d2 < outerDistSq) {
          const alpha = (Math.sqrt(d2) - simDist) / smoothDist;
          data[i + 3] = Math.round(alpha * 255);
          // Subtle spill suppression on green/bright edges
          if (suppressGreen && g > Math.max(r, b)) {
            data[i + 1] = Math.round((r + b) * 0.5);
          }
        }
      }

      ctx.putImageData(frame, 0, 0);
    };

    type VideoWithRVFC = HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
      cancelVideoFrameCallback?: (handle: number) => void;
    };
    const rvfcVideo = video as VideoWithRVFC;

    if (typeof rvfcVideo.requestVideoFrameCallback === 'function') {
      const onFrame = () => {
        if (cancelled) return;
        processFrame();
        rvfcId = rvfcVideo.requestVideoFrameCallback!(onFrame);
      };
      rvfcId = rvfcVideo.requestVideoFrameCallback(onFrame);
      return () => {
        cancelled = true;
        if (typeof rvfcVideo.cancelVideoFrameCallback === 'function') {
          rvfcVideo.cancelVideoFrameCallback(rvfcId);
        }
      };
    }

    const draw = (now: number) => {
      if (cancelled) return;
      raf = requestAnimationFrame(draw);
      if (lastDrawMs !== 0 && now - lastDrawMs < minFrameMs) return;
      lastDrawMs = now;
      processFrame();
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [assetUrl, matte.mode, matte.keyColor, matte.similarity, matte.smoothness]);

  if (matte.mode === 'chroma') {
    return (
      <div className={`relative w-full h-full flex items-center justify-center ${className}`}>
        <video
          ref={videoRef}
          src={assetUrl}
          autoPlay
          loop
          muted
          playsInline
          crossOrigin="anonymous"
          className="hidden"
        />
        <canvas
          ref={canvasRef}
          className="w-full h-full object-contain drop-shadow-[0_10px_18px_rgba(31,28,24,0.22)]"
        />
      </div>
    );
  }

  if (matte.mode === 'sticker') {
    return (
      <div className={`w-full h-full flex items-center justify-center p-2 ${className}`}>
        <div
          className="w-full h-full rounded-[22px] overflow-hidden border-[4px] border-[#FFFDF9]"
          style={{ boxShadow: '0 10px 24px rgba(31,28,24,0.24), 0 2px 0 rgba(31,28,24,0.12)' }}
        >
          <video
            src={assetUrl}
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    );
  }

  return (
    <video
      src={assetUrl}
      autoPlay
      loop
      muted
      playsInline
      className={`w-full h-full object-contain drop-shadow-[0_10px_18px_rgba(31,28,24,0.22)] ${className}`}
    />
  );
}
