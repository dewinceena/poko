import { useEffect, useRef } from 'react';
import type { VideoMatteConfig } from '../../shared/types';

interface VideoMatteCanvasProps {
  assetUrl: string;
  matte: VideoMatteConfig;
  lowPowerMode?: boolean;
  playbackRate?: number;
  className?: string;
}

function hexToRgb01(hex?: string): [number, number, number] | null {
  if (!hex) return null;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return null;
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return null;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2((a_pos.x + 1.0) * 0.5, 1.0 - (a_pos.y + 1.0) * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform vec3 u_key;
uniform float u_sim;
uniform float u_smooth;
varying vec2 v_uv;

void main() {
  vec4 c = texture2D(u_tex, v_uv);
  float dist = distance(c.rgb, u_key) / 1.7320508;
  float alpha = smoothstep(u_sim, u_sim + max(0.01, u_smooth), dist);
  vec3 rgb = c.rgb;
  bool isGreen = (u_key.g > u_key.r + 0.1 && u_key.g > u_key.b + 0.1);
  if (isGreen && alpha < 0.99 && rgb.g > max(rgb.r, rgb.b)) {
    rgb.g = (rgb.r + rgb.b) * 0.5;
  }
  gl_FragColor = vec4(rgb * alpha, alpha);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function sampleVideoCornerKey(video: HTMLVideoElement): [number, number, number] | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(video, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    const idxs = [0, 15 * 4, (15 * 16) * 4, (15 * 16 + 15) * 4];
    let r = 0;
    let g = 0;
    let b = 0;
    for (const i of idxs) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    return [r / (4 * 255), g / (4 * 255), b / (4 * 255)];
  } catch {
    return null;
  }
}

export function VideoMatteCanvas({
  assetUrl,
  matte,
  lowPowerMode = true,
  playbackRate = 1,
  className = '',
}: VideoMatteCanvasProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const directVideoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const rate = Math.max(0.25, Math.min(2.5, Number.isFinite(playbackRate) ? playbackRate : 1));
    if (videoRef.current) videoRef.current.playbackRate = rate;
    if (directVideoRef.current) directVideoRef.current.playbackRate = rate;
  }, [playbackRate, matte.mode, assetUrl]);

  useEffect(() => {
    if (matte.mode !== 'chroma') return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    let raf = 0;
    let rvfcId = 0;
    let cancelled = false;
    let lastDrawMs = 0;
    let keyRgb: [number, number, number] | null = hexToRgb01(matte.keyColor);
    const similarity = matte.similarity ?? 0.24;
    const smoothness = matte.smoothness ?? 0.08;
    const minFrameMs = 1000 / (lowPowerMode ? 24 : 30);

    // Try GPU WebGL chroma-key shader first; fall back cleanly to 2D canvas if unavailable.
    let gl: WebGLRenderingContext | null = null;
    let glProgram: WebGLProgram | null = null;
    let glTex: WebGLTexture | null = null;
    let glBuf: WebGLBuffer | null = null;
    let uKey: WebGLUniformLocation | null = null;
    let uSim: WebGLUniformLocation | null = null;
    let uSmooth: WebGLUniformLocation | null = null;

    try {
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
      if (gl) {
        const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
        if (vs && fs) {
          glProgram = gl.createProgram();
          if (glProgram) {
            gl.attachShader(glProgram, vs);
            gl.attachShader(glProgram, fs);
            gl.linkProgram(glProgram);
            if (!gl.getProgramParameter(glProgram, gl.LINK_STATUS)) {
              gl.deleteProgram(glProgram);
              glProgram = null;
            }
          }
          gl.deleteShader(vs);
          gl.deleteShader(fs);
        }

        if (glProgram) {
          gl.useProgram(glProgram);
          glBuf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, glBuf);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW
          );
          const posLoc = gl.getAttribLocation(glProgram, 'a_pos');
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

          glTex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, glTex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

          uKey = gl.getUniformLocation(glProgram, 'u_key');
          uSim = gl.getUniformLocation(glProgram, 'u_sim');
          uSmooth = gl.getUniformLocation(glProgram, 'u_smooth');
        } else {
          gl = null;
        }
      }
    } catch {
      gl = null;
    }

    const ctx2d = gl ? null : canvas.getContext('2d', { willReadFrequently: true });
    if (!gl && !ctx2d) return;

    const isOverlay = document.body.classList.contains('overlay-body');
    const processFrame = (nowMs: number) => {
      if ((!isOverlay && document.hidden) || video.paused || video.ended) return;
      if (lastDrawMs !== 0 && nowMs - lastDrawMs < minFrameMs) return;
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
      lastDrawMs = nowMs;

      if (!keyRgb) {
        keyRgb = sampleVideoCornerKey(video) ?? [0, 1, 0];
      }

      if (gl && glProgram && glTex) {
        const maxDim = lowPowerMode ? 384 : 640;
        const aspect = video.videoWidth / video.videoHeight;
        const targetW = aspect >= 1 ? maxDim : Math.round(maxDim * aspect);
        const targetH = aspect >= 1 ? Math.round(maxDim / aspect) : maxDim;
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
          gl.viewport(0, 0, targetW, targetH);
        }
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindTexture(gl.TEXTURE_2D, glTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        gl.uniform3f(uKey, keyRgb[0], keyRgb[1], keyRgb[2]);
        gl.uniform1f(uSim, similarity);
        gl.uniform1f(uSmooth, smoothness);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        return;
      }

      if (!ctx2d) return;
      const maxDim = 320;
      const aspect = video.videoWidth / video.videoHeight;
      const targetW = aspect >= 1 ? maxDim : Math.round(maxDim * aspect);
      const targetH = aspect >= 1 ? Math.round(maxDim / aspect) : maxDim;

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx2d.drawImage(video, 0, 0, targetW, targetH);
      const frame = ctx2d.getImageData(0, 0, targetW, targetH);
      const data = frame.data;
      const kr = keyRgb[0] * 255;
      const kg = keyRgb[1] * 255;
      const kb = keyRgb[2] * 255;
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
          if (suppressGreen && g > Math.max(r, b)) {
            data[i + 1] = Math.round((r + b) * 0.5);
          }
        }
      }
      ctx2d.putImageData(frame, 0, 0);
    };

    type VideoWithRVFC = HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: (now: number) => void) => number;
      cancelVideoFrameCallback?: (handle: number) => void;
    };
    const rvfcVideo = video as VideoWithRVFC;

    const cleanupGl = () => {
      if (gl) {
        if (glTex) gl.deleteTexture(glTex);
        if (glBuf) gl.deleteBuffer(glBuf);
        if (glProgram) gl.deleteProgram(glProgram);
      }
    };

    if (typeof rvfcVideo.requestVideoFrameCallback === 'function') {
      const onFrame = (now: number) => {
        if (cancelled) return;
        processFrame(now);
        rvfcId = rvfcVideo.requestVideoFrameCallback!(onFrame);
      };
      rvfcId = rvfcVideo.requestVideoFrameCallback(onFrame);
      return () => {
        cancelled = true;
        if (typeof rvfcVideo.cancelVideoFrameCallback === 'function') {
          rvfcVideo.cancelVideoFrameCallback(rvfcId);
        }
        cleanupGl();
      };
    }

    const draw = (now: number) => {
      if (cancelled) return;
      raf = requestAnimationFrame(draw);
      processFrame(now);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      cleanupGl();
    };
  }, [assetUrl, matte.mode, matte.keyColor, matte.similarity, matte.smoothness, lowPowerMode]);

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
            ref={directVideoRef}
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
      ref={directVideoRef}
      src={assetUrl}
      autoPlay
      loop
      muted
      playsInline
      className={`w-full h-full object-contain drop-shadow-[0_10px_18px_rgba(31,28,24,0.22)] ${className}`}
    />
  );
}
