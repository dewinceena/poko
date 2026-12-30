import { describe, expect, it } from 'vitest';
import {
  build3dModelInput,
  buildIsolationInput,
  extractGlbUrl,
  extractImageUrl,
  extractVideoUrl,
  normalizeFalApiKey,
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

    expect(
      extractGlbUrl({ model_file: { url: 'https://v3b.fal.media/meshy.glb' } })
    ).toBe('https://v3b.fal.media/meshy.glb');

    expect(
      extractGlbUrl({ pbr_model: { url: 'https://v3b.fal.media/tripo-pbr.glb' } })
    ).toBe('https://v3b.fal.media/tripo-pbr.glb');

    expect(
      extractGlbUrl({ model_urls: { glb: 'https://v3b.fal.media/urls.glb' } })
    ).toBe('https://v3b.fal.media/urls.glb');

    expect(extractGlbUrl({ status: 'ok', message: 'no url' })).toBeNull();
  });

  it('normalizes fal API keys by trimming and removing accidental Key prefix', () => {
    expect(normalizeFalApiKey('  fal_abc_123  ')).toBe('fal_abc_123');
    expect(normalizeFalApiKey('Key fal_abc_123')).toBe('fal_abc_123');
    expect(normalizeFalApiKey('key   Key fal_abc_123 ')).toBe('fal_abc_123');
    expect(normalizeFalApiKey('')).toBe('');
  });

  it('builds optimal isolation payloads for BiRefNet v2 Heavy and Bria RMBG 2.0', () => {
    expect(buildIsolationInput('fal-ai/birefnet/v2', 'https://img/a.png')).toEqual({
      image_url: 'https://img/a.png',
      model: 'General Use (Heavy)',
      operating_resolution: '2048x2048',
      refine_foreground: true,
    });
    expect(buildIsolationInput('fal-ai/bria/background/remove', 'https://img/a.png')).toEqual({
      image_url: 'https://img/a.png',
    });
  });

  it('builds provider-specific payloads across all 7 3D generation models', () => {
    const urls = ['https://img/front.png', 'https://img/back.png', 'https://img/left.png'];

    expect(build3dModelInput('tripo3d/h3.5/image-to-3d', urls, { resolution: 1536 })).toEqual({
      image_url: 'https://img/front.png',
      geometry_quality: 'detailed',
      texture_quality: 'extreme',
      face_limit: 100000,
    });

    expect(build3dModelInput('tripo3d/h3.1/image-to-3d', urls, { resolution: 1024 })).toEqual({
      image_url: 'https://img/front.png',
      geometry_quality: 'detailed',
      texture_quality: 'detailed',
      texture_alignment: 'original_image',
      face_limit: 40000,
    });

    expect(build3dModelInput('meshy/v7.5/image-to-3d', urls, { resolution: 1024 })).toEqual({
      image_url: 'https://img/front.png',
      should_texture: true,
      enable_pbr: true,
      topology: 'triangle',
      target_polycount: 20000,
    });

    expect(build3dModelInput('fal-ai/meshy/v6/image-to-3d', urls, { resolution: 512 })).toEqual({
      image_url: 'https://img/front.png',
      should_texture: true,
      enable_pbr: true,
      topology: 'triangle',
      target_polycount: 10000,
    });

    expect(
      build3dModelInput('fal-ai/hunyuan-3d/v3.1/pro/image-to-3d', urls, { resolution: 1024 })
    ).toEqual({
      input_image_url: 'https://img/front.png',
      image_url: 'https://img/front.png',
      back_image_url: 'https://img/back.png',
      left_image_url: 'https://img/left.png',
    });

    expect(build3dModelInput('fal-ai/hyper3d/rodin/v2', urls, { resolution: 1536 })).toEqual({
      input_image_urls: urls,
      geometry_file_format: 'glb',
      material: 'PBR',
      quality_mesh_option: '200K Triangle',
    });

    expect(
      build3dModelInput('fal-ai/trellis-2', urls, { resolution: 1024, textureSize: 2048 })
    ).toEqual({
      image_url: 'https://img/front.png',
      resolution: 1024,
      texture_size: 2048,
    });
  });
});
