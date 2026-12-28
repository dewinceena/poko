import { describe, expect, it } from 'vitest';
import {
  extractGlbUrl,
  extractImageUrl,
  extractVideoUrl,
} from '../src/shared/falParsers';

describe('falParsers', () => {
  it('extracts image URLs from BiRefNet responses', () => {
    expect(extractImageUrl({ image: { url: 'https://v3b.fal.media/out.png' } })).toBe(
      'https://v3b.fal.media/out.png'
    );
    expect(extractImageUrl({ images: [{ url: 'https://v3b.fal.media/a.png' }] })).toBe(
      'https://v3b.fal.media/a.png'
    );
    expect(extractImageUrl({ nope: true })).toBeNull();
  });

  it('extracts video URLs from I2V and BiRefNet video responses', () => {
    expect(extractVideoUrl({ video: { url: 'https://v3b.fal.media/clip.mp4' } })).toBe(
      'https://v3b.fal.media/clip.mp4'
    );
    expect(extractVideoUrl({ output_video: 'https://v3b.fal.media/clip2.webm' })).toBe(
      'https://v3b.fal.media/clip2.webm'
    );
    expect(extractVideoUrl({})).toBeNull();
  });

  it('extracts GLB URLs across Trellis 2, Hunyuan3D, and Meshy rigging schemas', () => {
    expect(
      extractGlbUrl({ model_glb: { url: 'https://v3b.fal.media/trellis2.glb' } })
    ).toBe('https://v3b.fal.media/trellis2.glb');

    expect(
      extractGlbUrl({ model_mesh: { url: 'https://v3b.fal.media/hunyuan.glb' } })
    ).toBe('https://v3b.fal.media/hunyuan.glb');

    expect(
      extractGlbUrl({ rigged_character_glb_url: 'https://v3b.fal.media/rigged.glb' })
    ).toBe('https://v3b.fal.media/rigged.glb');

    expect(
      extractGlbUrl({ nested: { assets: [{ file: 'https://v3b.fal.media/deep.glb?token=1' }] } })
    ).toBe('https://v3b.fal.media/deep.glb?token=1');

    expect(extractGlbUrl({ status: 'ok', message: 'no url' })).toBeNull();
  });
});
