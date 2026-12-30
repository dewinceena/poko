import type { AppSettings, CompanionAsset, PokopuffState, StageInstance } from './types';

function encodeSvgDataUrl(svg: string): string {
  const encoded = encodeURIComponent(svg)
    .replace(/'/g, '%27')
    .replace(/"/g, '%22');
  return `data:image/svg+xml;charset=utf-8,${encoded}`;
}

export const BISCUIT_CAT_SVG = encodeSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <ellipse cx="120" cy="212" rx="56" ry="12" fill="rgba(31,28,24,0.12)"/>
  <!-- Curled tail -->
  <path d="M160 174 C198 168 214 142 204 116 C198 100 182 104 185 118 C188 134 176 150 156 154" fill="none" stroke="#DF8E49" stroke-width="18" stroke-linecap="round"/>
  <path d="M189 112 C196 116 200 124 198 132" fill="none" stroke="#F8E7D2" stroke-width="7" stroke-linecap="round"/>
  <!-- Ears -->
  <path d="M68 92 L58 38 L104 68 Z" fill="#DF8E49" stroke="#5A3921" stroke-width="4" stroke-linejoin="round"/>
  <path d="M74 82 L68 52 L94 70 Z" fill="#F2B6A0"/>
  <path d="M172 92 L182 38 L136 68 Z" fill="#DF8E49" stroke="#5A3921" stroke-width="4" stroke-linejoin="round"/>
  <path d="M166 82 L172 52 L146 70 Z" fill="#F2B6A0"/>
  <!-- Body -->
  <ellipse cx="120" cy="162" rx="56" ry="48" fill="#E89A55" stroke="#5A3921" stroke-width="4"/>
  <ellipse cx="120" cy="168" rx="34" ry="34" fill="#FBF1E4"/>
  <!-- Paws -->
  <ellipse cx="94" cy="202" rx="18" ry="11" fill="#FBF1E4" stroke="#5A3921" stroke-width="3.5"/>
  <ellipse cx="146" cy="202" rx="18" ry="11" fill="#FBF1E4" stroke="#5A3921" stroke-width="3.5"/>
  <!-- Head -->
  <ellipse cx="120" cy="100" rx="58" ry="46" fill="#E89A55" stroke="#5A3921" stroke-width="4"/>
  <!-- Forehead stripes -->
  <path d="M108 58 L108 72 M120 55 L120 74 M132 58 L132 72" stroke="#B6682B" stroke-width="5" stroke-linecap="round"/>
  <!-- Cheek ruff -->
  <ellipse cx="120" cy="116" rx="36" ry="22" fill="#FBF1E4"/>
  <!-- Collar -->
  <path d="M80 135 Q120 148 160 135" fill="none" stroke="#E85D3F" stroke-width="10" stroke-linecap="round"/>
  <circle cx="120" cy="144" r="9" fill="#E2A028" stroke="#5A3921" stroke-width="2.5"/>
  <!-- Eyes -->
  <circle cx="98" cy="96" r="7.5" fill="#2A201A"/>
  <circle cx="142" cy="96" r="7.5" fill="#2A201A"/>
  <circle cx="100.5" cy="93.5" r="2.6" fill="#FFFDF9"/>
  <circle cx="144.5" cy="93.5" r="2.6" fill="#FFFDF9"/>
  <!-- Blush -->
  <ellipse cx="82" cy="109" rx="8" ry="4.5" fill="#F09D87" opacity="0.7"/>
  <ellipse cx="158" cy="109" rx="8" ry="4.5" fill="#F09D87" opacity="0.7"/>
  <!-- Nose & smile -->
  <path d="M114 107 Q120 112 126 107 Q120 103 114 107 Z" fill="#C96A5B"/>
  <path d="M120 110 L120 114 M120 114 Q114 120 108 115 M120 114 Q126 120 132 115" fill="none" stroke="#5A3921" stroke-width="2.8" stroke-linecap="round"/>
  <!-- Whiskers -->
  <path d="M52 104 L76 107 M50 115 L75 113 M188 104 L164 107 M190 115 L165 113" stroke="#5A3921" stroke-width="2.2" stroke-linecap="round" opacity="0.7"/>
</svg>
`);

export const SAMPLE_PET_PHOTO_SVG = encodeSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#DCE6DF"/>
  <ellipse cx="256" cy="434" rx="116" ry="20" fill="#C5D2C9"/>
  <!-- Floppy ears -->
  <ellipse cx="142" cy="212" rx="46" ry="96" transform="rotate(-18 142 212)" fill="#9E6B47"/>
  <ellipse cx="370" cy="212" rx="46" ry="96" transform="rotate(18 370 212)" fill="#9E6B47"/>
  <!-- Body -->
  <ellipse cx="256" cy="368" rx="108" ry="80" fill="#C79263"/>
  <ellipse cx="256" cy="382" rx="68" ry="56" fill="#FBF6EC"/>
  <!-- Paws -->
  <ellipse cx="204" cy="426" rx="34" ry="20" fill="#FBF6EC"/>
  <ellipse cx="308" cy="426" rx="34" ry="20" fill="#FBF6EC"/>
  <!-- Head -->
  <ellipse cx="256" cy="204" rx="116" ry="102" fill="#D4A273"/>
  <ellipse cx="256" cy="242" rx="66" ry="48" fill="#FBF6EC"/>
  <!-- Bandana -->
  <path d="M168 292 Q256 320 344 292 L256 364 Z" fill="#3D8B68"/>
  <!-- Eyes -->
  <circle cx="212" cy="186" r="15" fill="#231D18"/>
  <circle cx="300" cy="186" r="15" fill="#231D18"/>
  <circle cx="217" cy="180" r="5" fill="#FFFFFF"/>
  <circle cx="305" cy="180" r="5" fill="#FFFFFF"/>
  <!-- Nose & tongue -->
  <ellipse cx="256" cy="222" rx="19" ry="13" fill="#2C231E"/>
  <path d="M256 235 L256 248 M256 248 Q236 266 220 250 M256 248 Q276 266 292 250" fill="none" stroke="#2C231E" stroke-width="6" stroke-linecap="round"/>
  <path d="M244 256 Q256 286 268 256 Z" fill="#E87A72"/>
</svg>
`);

export const DEFAULT_SETTINGS: AppSettings = {
  falApiKey: '',
  theme: 'light',
  overlayEnabled: false,
  overlayInteractive: false,
  defaultVideoModel: 'fal-ai/bytedance/seedance/v1/pro/fast/image-to-video',
  default3dModel: 'fal-ai/trellis-2',
  autoRemoveVideoBg: true,
  autoRig3d: false,
  launchOnLogin: false,
  lowPowerMode: true,
  startInBackground: false,
  dodgeCursorMode: 'off',
  globalShortcuts: true,
  settingsVersion: 2,
};

export function createStarterCompanions(): CompanionAsset[] {
  const now = Date.now();
  return [
    {
      id: 'starter-mochi',
      name: 'Mochi',
      kind: 'procedural3d',
      createdAt: now - 3000,
      assetUrl: 'builtin://mochi-shiba',
      videoMatte: { mode: 'alpha' },
      model3dMeta: {
        proceduralId: 'mochi-shiba',
        rigStatus: 'rigged',
        clipNames: ['Idle', 'Happy', 'Curious', 'Sleepy', 'Spin'],
        defaultClip: 'Idle',
        sourceModel: 'Pokopuff 3D Toy Engine',
      },
      tags: ['3D', 'Shiba', 'Starter'],
      builtIn: true,
    },
    {
      id: 'starter-pipo',
      name: 'Pipo',
      kind: 'procedural3d',
      createdAt: now - 2000,
      assetUrl: 'builtin://pipo-frog',
      videoMatte: { mode: 'alpha' },
      model3dMeta: {
        proceduralId: 'pipo-frog',
        rigStatus: 'rigged',
        clipNames: ['Idle', 'Happy', 'Curious', 'Sleepy', 'Spin'],
        defaultClip: 'Idle',
        sourceModel: 'Pokopuff 3D Toy Engine',
      },
      tags: ['3D', 'Frog', 'Starter'],
      builtIn: true,
    },
    {
      id: 'starter-biscuit',
      name: 'Biscuit',
      kind: 'puppet',
      createdAt: now - 1000,
      assetUrl: BISCUIT_CAT_SVG,
      sourceImageUrl: BISCUIT_CAT_SVG,
      thumbnailUrl: BISCUIT_CAT_SVG,
      videoMatte: { mode: 'alpha' },
      tags: ['2D', 'Cat', 'Starter'],
      builtIn: true,
    },
  ];
}

export function createDefaultStageInstance(companionId: string, override?: Partial<StageInstance>): StageInstance {
  return {
    id: `inst-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    companionId,
    enabled: true,
    monitorId: 'primary',
    x: 84,
    y: 80,
    scale: 1,
    flipX: false,
    opacity: 1,
    zIndex: 10,
    behavior: 'perch',
    energy: 1,
    transition: 'pop',
    presence: 'always',
    peekEveryMinutes: 0.5,
    peekDurationSeconds: 10,
    scheduleStart: '09:00',
    scheduleEnd: '18:00',
    breakEveryMinutes: 45,
    bubbleText: 'Time for a quick stretch & sip of water!',
    proceduralMood: 'idle',
    ...override,
  };
}

export function createInitialState(): PokopuffState {
  const companions = createStarterCompanions();
  const mochiInstance = createDefaultStageInstance('starter-mochi', {
    id: 'inst-starter-mochi',
    x: 85,
    y: 81,
    scale: 1.05,
    behavior: 'perch',
    presence: 'always',
    proceduralMood: 'happy',
  });
  return {
    companions,
    instances: [mochiInstance],
    settings: { ...DEFAULT_SETTINGS },
  };
}
