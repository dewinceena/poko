export interface FalModelOption {
  id: string;
  label: string;
  badge: string;
  description: string;
  supportsMultiImage?: boolean;
  defaultDuration?: number;
}

export const FAL_BG_IMAGE_MODEL = 'fal-ai/birefnet/v2';
export const FAL_BG_VIDEO_MODEL = 'fal-ai/birefnet/v2/video';
export const FAL_RIG_MODEL = 'fal-ai/meshy/rigging';

export const FAL_VIDEO_MODELS: FalModelOption[] = [
  {
    id: 'fal-ai/bytedance/seedance/v1/pro/fast/image-to-video',
    label: 'Seedance Pro Fast',
    badge: 'Recommended',
    description: 'Smooth character motion and strong subject consistency.',
    defaultDuration: 5,
  },
  {
    id: 'fal-ai/wan/v2.2-a14b/image-to-video',
    label: 'Wan 2.2 Image-to-Video',
    badge: 'Fast & Crisp',
    description: 'Lightweight open-weights motion loop, great for cute idles.',
    defaultDuration: 5,
  },
  {
    id: 'fal-ai/kling-video/v2.1/standard/image-to-video',
    label: 'Kling 2.1 Standard',
    badge: 'Expressive',
    description: 'Natural fur/physics movement for hops, wags, and stretches.',
    defaultDuration: 5,
  },
];

export const FAL_3D_MODELS: FalModelOption[] = [
  {
    id: 'fal-ai/trellis-2',
    label: 'Trellis 2',
    badge: 'PBR GLB',
    description: 'Clean single-photo 3D mesh with baked PBR textures.',
    supportsMultiImage: false,
  },
  {
    id: 'fal-ai/hunyuan-3d/v3.1/pro/image-to-3d',
    label: 'Hunyuan 3D v3.1 Pro',
    badge: 'High Detail',
    description: 'Detailed sculptural geometry with optional multi-view angles.',
    supportsMultiImage: true,
  },
];

export const MOTION_PROMPT_PRESETS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Tail Wag & Blink',
    prompt:
      'Cute subtle idle animation, gentle breathing, slow happy tail wag, blinking eyes, curious tiny ear twitch, static locked camera, clean uniform studio background',
  },
  {
    label: 'Happy Hop',
    prompt:
      'Playful little bounce hop in place, cheerful expression, soft landing with squash and stretch, static locked camera, centered full body, clean solid background',
  },
  {
    label: 'Stretch & Yawn',
    prompt:
      'Cozy sleepy stretch forward then adorable small yawn and settle back down, smooth gentle motion, static locked camera, clean uniform background',
  },
  {
    label: 'Curious Head Tilt',
    prompt:
      'Looks curiously straight at the camera, tilts head playfully left then right, blinks, ears perk up, static locked camera, clean solid background',
  },
  {
    label: 'Spin & Dance',
    prompt:
      'Joyful little wiggle dance and cute spin in place, bouncy paws, happy energy, static locked camera, full body visible, clean solid background',
  },
];

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function readUrl(value: unknown): string | null {
  if (typeof value === 'string' && /^https?:\/\//i.test(value)) {
    return value;
  }
  const obj = asRecord(value);
  if (obj && typeof obj.url === 'string' && /^https?:\/\//i.test(obj.url)) {
    return obj.url;
  }
  return null;
}

/**
 * Extracts a processed image URL from fal.ai image/cutout responses.
 */
export function extractImageUrl(payload: unknown): string | null {
  const data = asRecord(payload);
  if (!data) return null;

  const candidates: unknown[] = [
    data.image,
    data.output_image,
    data.image_url,
    Array.isArray(data.images) ? data.images[0] : undefined,
    asRecord(data.data)?.image,
    asRecord(data.result)?.image,
  ];

  for (const candidate of candidates) {
    const url = readUrl(candidate);
    if (url) return url;
  }
  return null;
}

/**
 * Extracts a video URL from fal.ai I2V or BiRefNet video responses.
 */
export function extractVideoUrl(payload: unknown): string | null {
  const data = asRecord(payload);
  if (!data) return null;

  const candidates: unknown[] = [
    data.video,
    data.output_video,
    data.video_url,
    data.foreground_video,
    Array.isArray(data.videos) ? data.videos[0] : undefined,
    asRecord(data.data)?.video,
    asRecord(data.result)?.video,
  ];

  for (const candidate of candidates) {
    const url = readUrl(candidate);
    if (url) return url;
  }
  return null;
}

/**
 * Extracts a GLB/GLTF 3D model URL across Trellis 2, Hunyuan 3D, Tripo, and Meshy Rigging outputs.
 */
export function extractGlbUrl(payload: unknown): string | null {
  const data = asRecord(payload);
  if (!data) return null;

  const result = asRecord(data.result);
  const nested = asRecord(data.data);

  const candidates: unknown[] = [
    data.model_glb,
    data.model_mesh,
    data.glb_file,
    data.model_file,
    data.rigged_character_glb_url,
    data.walking_glb_url,
    data.running_glb_url,
    data.basic_animations && asRecord(data.basic_animations)?.walking_glb_url,
    data.basic_animations && asRecord(data.basic_animations)?.running_glb_url,
    data.model,
    result?.model_glb,
    result?.glb,
    result?.model_mesh,
    nested?.model_glb,
    nested?.model_mesh,
  ];

  for (const candidate of candidates) {
    const url = readUrl(candidate);
    if (url) return url;
  }

  // Deep fallback: search for first URL ending with .glb or .gltf
  const seen = new Set<unknown>();
  const stack: unknown[] = [data];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || seen.has(current)) continue;
    seen.add(current);
    if (typeof current === 'string' && /^https?:\/\/.+\.(glb|gltf)(\?.*)?$/i.test(current)) {
      return current;
    }
    const obj = asRecord(current);
    if (obj) {
      for (const value of Object.values(obj)) {
        stack.push(value);
      }
    } else if (Array.isArray(current)) {
      for (const item of current) {
        stack.push(item);
      }
    }
  }

  return null;
}
