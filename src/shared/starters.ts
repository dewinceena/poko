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

export const RAMEN_BUDDY_SVG = encodeSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <ellipse cx="120" cy="212" rx="64" ry="12" fill="rgba(31,28,24,0.14)"/>
  <!-- Rising steam wisps -->
  <path d="M84 72 C76 58 92 48 84 34" fill="none" stroke="#EAE2D3" stroke-width="6" stroke-linecap="round" opacity="0.9"/>
  <path d="M118 66 C110 50 128 40 118 24" fill="none" stroke="#EAE2D3" stroke-width="6.5" stroke-linecap="round" opacity="0.95"/>
  <path d="M154 74 C146 60 162 50 154 36" fill="none" stroke="#EAE2D3" stroke-width="6" stroke-linecap="round" opacity="0.85"/>
  <!-- Chopsticks tucked on right -->
  <path d="M148 98 L212 36" stroke="#C88A52" stroke-width="7.5" stroke-linecap="round"/>
  <path d="M148 98 L212 36" stroke="#5A3921" stroke-width="2" stroke-linecap="round" opacity="0.45"/>
  <path d="M158 106 L224 54" stroke="#A66A38" stroke-width="7.5" stroke-linecap="round"/>
  <!-- Nori seaweed sheet -->
  <rect x="64" y="64" width="38" height="44" rx="5" transform="rotate(-12 83 86)" fill="#294235" stroke="#182920" stroke-width="3"/>
  <path d="M72 74 L92 71 M73 84 L93 81" stroke="#3D614F" stroke-width="2.5" stroke-linecap="round" opacity="0.7"/>
  <!-- Broth ellipse inside rim -->
  <ellipse cx="120" cy="112" rx="76" ry="26" fill="#D98B38" stroke="#5A3921" stroke-width="3.5"/>
  <ellipse cx="120" cy="114" rx="66" ry="20" fill="#F2BA5A"/>
  <!-- Noodle swirls -->
  <path d="M68 112 Q84 98 100 112 T132 112 T164 112" fill="none" stroke="#FCE7B2" stroke-width="7" stroke-linecap="round"/>
  <path d="M76 118 Q92 108 108 118 T140 118" fill="none" stroke="#F8D98E" stroke-width="6" stroke-linecap="round"/>
  <!-- Soft boiled egg -->
  <ellipse cx="152" cy="100" rx="20" ry="14" transform="rotate(14 152 100)" fill="#FFFDF9" stroke="#D8CEBC" stroke-width="2.5"/>
  <circle cx="152" cy="100" r="8" fill="#F4A028"/>
  <circle cx="149" cy="97" r="2.2" fill="#FFFDF9" opacity="0.8"/>
  <!-- Pink swirl narutomaki -->
  <circle cx="106" cy="102" r="15" fill="#FFFDF9" stroke="#E0A5A5" stroke-width="2.5"/>
  <path d="M106 102 m-2 0 a2 2 0 1 0 4 0 a5 5 0 1 0 -10 0 a8 8 0 1 0 16 0" fill="none" stroke="#F27999" stroke-width="3" stroke-linecap="round"/>
  <!-- Green scallions -->
  <circle cx="128" cy="108" r="4" fill="#4BA366"/>
  <circle cx="136" cy="113" r="3.5" fill="#63BD7E"/>
  <circle cx="84" cy="115" r="3.5" fill="#4BA366"/>
  <!-- Bowl base -->
  <path d="M78 192 L162 192 L156 208 Q120 216 84 208 Z" fill="#2A426E" stroke="#182640" stroke-width="3.5" stroke-linejoin="round"/>
  <!-- Bowl body -->
  <path d="M40 110 C40 168 68 198 120 198 C172 198 200 168 200 110 Z" fill="#365A99" stroke="#182640" stroke-width="4" stroke-linejoin="round"/>
  <!-- Rim band -->
  <path d="M40 110 Q120 134 200 110 L199 124 Q120 148 41 124 Z" fill="#E85D3F" stroke="#182640" stroke-width="3"/>
  <!-- Wave pattern accent -->
  <path d="M64 176 Q78 164 92 176 T120 176 T148 176 T176 176" fill="none" stroke="#9FC2F5" stroke-width="3" stroke-linecap="round" opacity="0.5"/>
  <!-- Kawaii face on bowl -->
  <circle cx="96" cy="154" r="7" fill="#182640"/>
  <circle cx="144" cy="154" r="7" fill="#182640"/>
  <circle cx="98.5" cy="151.5" r="2.4" fill="#FFFDF9"/>
  <circle cx="146.5" cy="151.5" r="2.4" fill="#FFFDF9"/>
  <ellipse cx="78" cy="164" rx="9" ry="5" fill="#F29494" opacity="0.8"/>
  <ellipse cx="162" cy="164" rx="9" ry="5" fill="#F29494" opacity="0.8"/>
  <path d="M111 160 Q120 170 129 160" fill="none" stroke="#182640" stroke-width="3.2" stroke-linecap="round"/>
</svg>
`);

export const SHROOM_SPRITE_SVG = encodeSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <ellipse cx="120" cy="212" rx="48" ry="11" fill="rgba(31,28,24,0.14)"/>
  <!-- Tiny stubby feet -->
  <ellipse cx="98" cy="204" rx="16" ry="10" fill="#E8D8BE" stroke="#5A3921" stroke-width="3.5"/>
  <ellipse cx="142" cy="204" rx="16" ry="10" fill="#E8D8BE" stroke="#5A3921" stroke-width="3.5"/>
  <!-- Plump cream body -->
  <path d="M78 134 C72 172 78 202 120 202 C162 202 168 172 162 134 Z" fill="#FBF2E3" stroke="#5A3921" stroke-width="4" stroke-linejoin="round"/>
  <!-- Stubby arms -->
  <ellipse cx="74" cy="168" rx="12" ry="16" transform="rotate(24 74 168)" fill="#FBF2E3" stroke="#5A3921" stroke-width="3.5"/>
  <ellipse cx="166" cy="168" rx="12" ry="16" transform="rotate(-24 166 168)" fill="#FBF2E3" stroke="#5A3921" stroke-width="3.5"/>
  <!-- Leafy scarf -->
  <path d="M74 140 Q120 156 166 140 L158 156 Q120 170 82 156 Z" fill="#54A36C" stroke="#2D5C3B" stroke-width="3" stroke-linejoin="round"/>
  <path d="M138 154 L152 184 L132 182 Z" fill="#46915D" stroke="#2D5C3B" stroke-width="3" stroke-linejoin="round"/>
  <!-- Cap underside gills -->
  <ellipse cx="120" cy="128" rx="76" ry="22" fill="#E8D5B7" stroke="#5A3921" stroke-width="3.5"/>
  <!-- Red-persimmon mushroom cap -->
  <path d="M36 128 C34 62 72 30 120 30 C168 30 206 62 204 128 Q120 144 36 128 Z" fill="#E85D3F" stroke="#6E2819" stroke-width="4" stroke-linejoin="round"/>
  <!-- Cream polka dots -->
  <ellipse cx="76" cy="90" rx="15" ry="11" transform="rotate(-22 76 90)" fill="#FFFDF9"/>
  <circle cx="124" cy="60" r="14" fill="#FFFDF9"/>
  <ellipse cx="168" cy="92" rx="14" ry="10" transform="rotate(20 168 92)" fill="#FFFDF9"/>
  <circle cx="102" cy="106" r="8" fill="#FFFDF9"/>
  <circle cx="148" cy="112" r="6.5" fill="#FFFDF9"/>
  <!-- Little sprout on cap -->
  <path d="M120 32 L120 16" stroke="#3D8B68" stroke-width="4" stroke-linecap="round"/>
  <ellipse cx="131" cy="16" rx="10" ry="5.5" transform="rotate(-18 131 16)" fill="#54A36C" stroke="#2D5C3B" stroke-width="2"/>
  <!-- Kawaii face -->
  <circle cx="102" cy="176" r="6.5" fill="#2A201A"/>
  <circle cx="138" cy="176" r="6.5" fill="#2A201A"/>
  <circle cx="104" cy="173.8" r="2.2" fill="#FFFDF9"/>
  <circle cx="140" cy="173.8" r="2.2" fill="#FFFDF9"/>
  <ellipse cx="88" cy="184" rx="7.5" ry="4" fill="#F09D87" opacity="0.78"/>
  <ellipse cx="152" cy="184" rx="7.5" ry="4" fill="#F09D87" opacity="0.78"/>
  <path d="M114 182 Q120 188 126 182" fill="none" stroke="#5A3921" stroke-width="2.8" stroke-linecap="round"/>
</svg>
`);

export const CORGI_LOAF_SVG = encodeSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <ellipse cx="120" cy="212" rx="68" ry="12" fill="rgba(31,28,24,0.13)"/>
  <!-- Wagging nub tail -->
  <ellipse cx="192" cy="146" rx="14" ry="11" transform="rotate(-28 192 146)" fill="#F5DFBE" stroke="#5A3921" stroke-width="3.5"/>
  <!-- Big perky corgi fox ears -->
  <path d="M58 102 L44 36 L100 74 Z" fill="#D98B3E" stroke="#5A3921" stroke-width="4" stroke-linejoin="round"/>
  <path d="M64 90 L56 54 L90 76 Z" fill="#F5B89E"/>
  <path d="M160 98 L176 34 L120 72 Z" fill="#D98B3E" stroke="#5A3921" stroke-width="4" stroke-linejoin="round"/>
  <path d="M152 88 L164 52 L130 74 Z" fill="#F5B89E"/>
  <!-- Golden baked loaf body -->
  <rect x="44" y="106" width="148" height="94" rx="46" fill="#E39D52" stroke="#5A3921" stroke-width="4"/>
  <!-- Light toast side crust shading -->
  <path d="M54 150 C54 186 78 196 120 196 C162 196 186 186 186 150" fill="#F5E5C8" opacity="0.32"/>
  <!-- Tiny tucked paws -->
  <ellipse cx="82" cy="200" rx="17" ry="10" fill="#FFFDF9" stroke="#5A3921" stroke-width="3.5"/>
  <ellipse cx="152" cy="200" rx="17" ry="10" fill="#FFFDF9" stroke="#5A3921" stroke-width="3.5"/>
  <!-- Cream chest ruff & snout -->
  <ellipse cx="106" cy="146" rx="44" ry="38" fill="#FFFDF9"/>
  <ellipse cx="106" cy="136" rx="28" ry="19" fill="#FFFDF9"/>
  <!-- Melting square pat of butter on head -->
  <path d="M104 98 C100 106 108 112 114 106 C122 114 134 110 130 98 Z" fill="#F9E076" opacity="0.9"/>
  <rect x="96" y="76" width="44" height="26" rx="6" transform="rotate(-4 118 89)" fill="#FFE66D" stroke="#A67C1E" stroke-width="3"/>
  <rect x="102" y="81" width="16" height="6" rx="3" transform="rotate(-4 110 84)" fill="#FFF8CC" opacity="0.8"/>
  <!-- Happy eyes -->
  <circle cx="84" cy="126" r="7.5" fill="#2A201A"/>
  <circle cx="128" cy="126" r="7.5" fill="#2A201A"/>
  <circle cx="86.5" cy="123.5" r="2.5" fill="#FFFDF9"/>
  <circle cx="130.5" cy="123.5" r="2.5" fill="#FFFDF9"/>
  <!-- Blush -->
  <ellipse cx="68" cy="138" rx="9" ry="5" fill="#F29E88" opacity="0.72"/>
  <ellipse cx="144" cy="138" rx="9" ry="5" fill="#F29E88" opacity="0.72"/>
  <!-- Nose & happy tongue -->
  <ellipse cx="106" cy="136" rx="8" ry="6" fill="#2A201A"/>
  <path d="M106 142 L106 148 M106 148 Q98 156 90 149 M106 148 Q114 156 122 149" fill="none" stroke="#5A3921" stroke-width="3" stroke-linecap="round"/>
  <path d="M100 151 Q106 164 112 151 Z" fill="#EE7E85"/>
</svg>
`);

export const DEFAULT_SETTINGS: AppSettings = {
  falApiKey: '',
  theme: 'light',
  overlayEnabled: false,
  overlayInteractive: false,
  defaultVideoModel: 'fal-ai/bytedance/seedance/v1/pro/fast/image-to-video',
  default3dModel: 'tripo3d/h3.5/image-to-3d',
  autoRemoveVideoBg: true,
  autoRig3d: false,
  autoIsolate3dBg: true,
  defaultIsolationModel: 'fal-ai/birefnet/v2',
  launchOnLogin: false,
  lowPowerMode: true,
  startInBackground: false,
  dodgeCursorMode: 'off',
  globalShortcuts: true,
  settingsVersion: 2,
};

const PROCEDURAL_CLIP_NAMES = [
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
];

export function createStarterCompanions(): CompanionAsset[] {
  const now = Date.now();
  const make3d = (
    id: string,
    name: string,
    proceduralId: NonNullable<CompanionAsset['model3dMeta']>['proceduralId'],
    tags: string[],
    offsetMs: number
  ): CompanionAsset => ({
    id,
    name,
    kind: 'procedural3d',
    createdAt: now - offsetMs,
    assetUrl: `builtin://${proceduralId}`,
    videoMatte: { mode: 'alpha' },
    model3dMeta: {
      proceduralId,
      rigStatus: 'rigged',
      clipNames: [...PROCEDURAL_CLIP_NAMES],
      defaultClip: 'Idle',
      sourceModel: 'Pokopuff 3D Toy Engine',
    },
    tags,
    builtIn: true,
  });

  const makePuppet = (
    id: string,
    name: string,
    svg: string,
    tags: string[],
    offsetMs: number
  ): CompanionAsset => ({
    id,
    name,
    kind: 'puppet',
    createdAt: now - offsetMs,
    assetUrl: svg,
    sourceImageUrl: svg,
    thumbnailUrl: svg,
    videoMatte: { mode: 'alpha' },
    tags,
    builtIn: true,
  });

  return [
    make3d('starter-mochi', 'Mochi', 'mochi-shiba', ['3D', 'Shiba', 'Starter'], 16000),
    make3d('starter-pipo', 'Pipo', 'pipo-frog', ['3D', 'Frog', 'Starter'], 15000),
    make3d('starter-yuzu', 'Yuzu', 'yuzu-capy', ['3D', 'Capybara', 'Chill', 'Starter'], 14000),
    make3d('starter-kumo', 'Kumo', 'kumo-cloud', ['3D', 'Cloud', 'Dreamy', 'Starter'], 13000),
    make3d('starter-boba', 'Boba', 'boba-axolotl', ['3D', 'Axolotl', 'Pastel', 'Starter'], 12000),
    make3d('starter-beep0', 'BEEP-0', 'pixel-bot', ['3D', 'Robot', 'Retro', 'Starter'], 11000),
    make3d('starter-matcha', 'Matcha', 'matcha-slime', ['3D', 'Slime', 'Boba', 'Starter'], 10000),
    make3d('starter-nyx', 'Nyx', 'nyx-owl', ['3D', 'Owl', 'Night', 'Starter'], 9000),
    make3d('starter-ember', 'Ember', 'ember-dragon', ['3D', 'Dragon', 'Mythic', 'Starter'], 8000),
    make3d('starter-tako', 'Tako', 'tako-octo', ['3D', 'Octopus', 'Ocean', 'Starter'], 7000),
    make3d('starter-pebble', 'Pebble', 'pebble-penguin', ['3D', 'Penguin', 'Cozy', 'Starter'], 6000),
    make3d('starter-booberry', 'Boo-Berry', 'sprout-ghost', ['3D', 'Ghost', 'Spooky Cute', 'Starter'], 5000),
    makePuppet('starter-biscuit', 'Biscuit', BISCUIT_CAT_SVG, ['2D', 'Cat', 'Starter'], 4000),
    makePuppet('starter-ramen', 'Narutomaki', RAMEN_BUDDY_SVG, ['2D', 'Food', 'Cozy', 'Starter'], 3000),
    makePuppet('starter-shroom', 'Kinoko', SHROOM_SPRITE_SVG, ['2D', 'Mushroom', 'Forest', 'Starter'], 2000),
    makePuppet('starter-corgi', 'Toast', CORGI_LOAF_SVG, ['2D', 'Corgi', 'Loaf', 'Starter'], 1000),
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
    bounceAmplitude: 1,
    swayAmplitude: 1,
    breathAmplitude: 1,
    rotationYDeg: 0,
    rotationXDeg: 0,
    rotationZDeg: 0,
    modelZoom: 1,
    modelOffsetY: 0,
    modelQuality: 'auto',
    targetFps: 0,
    autoSpinSpeed: 0,
    clipSpeed: 1,
    idleMotionOn3d: true,
    lightingPreset: 'warm',
    showShadow: true,
    motionRangePx: 135,
    playbackRate: 1,
    ...override,
  };
}

export function extractCompanionStageDefaults(companion?: CompanionAsset): Partial<StageInstance> {
  const meta = companion?.model3dMeta;
  if (!meta) return {};
  const orient = meta.defaultOrientation;
  const out: Partial<StageInstance> = {};
  if (orient) {
    if (typeof orient.yawDeg === 'number' && Number.isFinite(orient.yawDeg)) {
      out.rotationYDeg = orient.yawDeg;
    }
    if (typeof orient.pitchDeg === 'number' && Number.isFinite(orient.pitchDeg)) {
      out.rotationXDeg = orient.pitchDeg;
    }
    if (typeof orient.rollDeg === 'number' && Number.isFinite(orient.rollDeg)) {
      out.rotationZDeg = orient.rollDeg;
    }
    if (typeof orient.zoom === 'number' && Number.isFinite(orient.zoom)) {
      out.modelZoom = orient.zoom;
    }
    if (typeof orient.offsetY === 'number' && Number.isFinite(orient.offsetY)) {
      out.modelOffsetY = orient.offsetY;
    }
  }
  if (meta.defaultQuality) {
    out.modelQuality = meta.defaultQuality;
  }
  return out;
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
