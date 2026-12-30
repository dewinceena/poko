import type { ProceduralPetId } from '../../shared/types';

export function StarterBadgeArt({ id }: { id?: ProceduralPetId | string }) {
  switch (id) {
    case 'pipo-frog':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="126" rx="46" ry="9" fill="rgba(31,28,24,0.14)" />
          <ellipse cx="90" cy="88" rx="48" ry="36" fill="#54A36C" stroke="#2D5C3B" strokeWidth="3" />
          <ellipse cx="90" cy="96" rx="32" ry="22" fill="#DCEFD5" />
          <circle cx="66" cy="56" r="18" fill="#54A36C" stroke="#2D5C3B" strokeWidth="3" />
          <circle cx="114" cy="56" r="18" fill="#54A36C" stroke="#2D5C3B" strokeWidth="3" />
          <circle cx="66" cy="56" r="10" fill="#FFFDF9" />
          <circle cx="114" cy="56" r="10" fill="#FFFDF9" />
          <circle cx="66" cy="56" r="6" fill="#1D221E" />
          <circle cx="114" cy="56" r="6" fill="#1D221E" />
          <path d="M74 88 Q90 98 106 88" fill="none" stroke="#1D221E" strokeWidth="3" strokeLinecap="round" />
          <path d="M90 54 L90 36" stroke="#387D4E" strokeWidth="3.5" strokeLinecap="round" />
          <ellipse cx="101" cy="34" rx="12" ry="6" transform="rotate(-18 101 34)" fill="#387D4E" />
        </svg>
      );

    case 'yuzu-capy':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="126" rx="50" ry="9" fill="rgba(31,28,24,0.14)" />
          <rect x="44" y="64" width="92" height="58" rx="28" fill="#9B6E4A" stroke="#4F3520" strokeWidth="3" />
          <ellipse cx="64" cy="122" rx="12" ry="7" fill="#6E492F" stroke="#4F3520" strokeWidth="2.5" />
          <ellipse cx="116" cy="122" rx="12" ry="7" fill="#6E492F" stroke="#4F3520" strokeWidth="2.5" />
          <ellipse cx="64" cy="64" rx="8" ry="11" transform="rotate(-25 64 64)" fill="#6E492F" stroke="#4F3520" strokeWidth="2.5" />
          <ellipse cx="116" cy="64" rx="8" ry="11" transform="rotate(25 116 64)" fill="#6E492F" stroke="#4F3520" strokeWidth="2.5" />
          <rect x="68" y="78" width="44" height="30" rx="14" fill="#6E492F" stroke="#4F3520" strokeWidth="2.5" />
          <circle cx="82" cy="88" r="3" fill="#241B15" />
          <circle cx="98" cy="88" r="3" fill="#241B15" />
          <path d="M58 76 L69 76 M111 76 L122 76" stroke="#241B15" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="56" cy="88" rx="7" ry="4" fill="#E5907E" opacity="0.72" />
          <ellipse cx="124" cy="88" rx="7" ry="4" fill="#E5907E" opacity="0.72" />
          <circle cx="90" cy="48" r="14" fill="#F5A623" stroke="#9E620A" strokeWidth="2.5" />
          <ellipse cx="99" cy="34" rx="9" ry="4.5" transform="rotate(-20 99 34)" fill="#4A9B57" />
        </svg>
      );

    case 'kumo-cloud':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="128" rx="44" ry="8" fill="rgba(31,28,24,0.1)" />
          <ellipse cx="90" cy="28" rx="22" ry="6" fill="none" stroke="#FFCA3A" strokeWidth="4.5" />
          <circle cx="62" cy="78" r="24" fill="#E6EEFB" stroke="#A6B7D4" strokeWidth="2.5" />
          <circle cx="118" cy="78" r="24" fill="#E6EEFB" stroke="#A6B7D4" strokeWidth="2.5" />
          <circle cx="76" cy="58" r="22" fill="#F9FBFF" stroke="#A6B7D4" strokeWidth="2.5" />
          <circle cx="106" cy="58" r="22" fill="#F9FBFF" stroke="#A6B7D4" strokeWidth="2.5" />
          <ellipse cx="90" cy="78" rx="42" ry="28" fill="#F9FBFF" />
          <circle cx="75" cy="78" r="5" fill="#2B314A" />
          <circle cx="105" cy="78" r="5" fill="#2B314A" />
          <circle cx="76.5" cy="76.2" r="1.8" fill="#FFFFFF" />
          <circle cx="106.5" cy="76.2" r="1.8" fill="#FFFFFF" />
          <ellipse cx="62" cy="86" rx="7" ry="4" fill="#F8A5B8" opacity="0.8" />
          <ellipse cx="118" cy="86" rx="7" ry="4" fill="#F8A5B8" opacity="0.8" />
          <path d="M84 85 Q90 91 96 85" fill="none" stroke="#2B314A" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="58" cy="116" r="5" fill="#FF8FA3" />
          <circle cx="74" cy="120" r="5" fill="#FFD166" />
          <circle cx="90" cy="122" r="5" fill="#72EFDD" />
          <circle cx="106" cy="120" r="5" fill="#8ECAE6" />
          <circle cx="122" cy="116" r="5" fill="#C77DFF" />
        </svg>
      );

    case 'boba-axolotl':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="128" rx="44" ry="8" fill="rgba(31,28,24,0.12)" />
          <path d="M46 58 L20 42 M42 70 L14 68 M46 82 L22 92" stroke="#E65C82" strokeWidth="9" strokeLinecap="round" />
          <path d="M134 58 L160 42 M138 70 L166 68 M134 82 L158 92" stroke="#E65C82" strokeWidth="9" strokeLinecap="round" />
          <ellipse cx="90" cy="106" rx="34" ry="22" fill="#F7B2C4" stroke="#9C4761" strokeWidth="2.5" />
          <ellipse cx="90" cy="108" rx="22" ry="15" fill="#FCE4EC" />
          <ellipse cx="90" cy="68" rx="44" ry="34" fill="#F7B2C4" stroke="#9C4761" strokeWidth="3" />
          <circle cx="71" cy="66" r="5.5" fill="#241A22" />
          <circle cx="109" cy="66" r="5.5" fill="#241A22" />
          <circle cx="72.5" cy="64" r="2" fill="#FFFFFF" />
          <circle cx="110.5" cy="64" r="2" fill="#FFFFFF" />
          <ellipse cx="58" cy="76" rx="7" ry="4" fill="#F080A0" opacity="0.7" />
          <ellipse cx="122" cy="76" rx="7" ry="4" fill="#F080A0" opacity="0.7" />
          <path d="M78 78 Q90 88 102 78" fill="none" stroke="#241A22" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'pixel-bot':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="128" rx="40" ry="8" fill="rgba(31,28,24,0.14)" />
          <line x1="90" y1="36" x2="90" y2="18" stroke="#7B8291" strokeWidth="4" />
          <circle cx="90" cy="16" r="7" fill="#FF9E80" stroke="#A6482D" strokeWidth="2" />
          <rect x="64" y="92" width="52" height="32" rx="8" fill="#3B6BB5" stroke="#1E3A6B" strokeWidth="3" />
          <circle cx="90" cy="108" r="7" fill="#6BFFEA" stroke="#181F26" strokeWidth="2" />
          <rect x="46" y="34" width="88" height="58" rx="14" fill="#F2EBDC" stroke="#5E5648" strokeWidth="3" />
          <rect x="56" y="44" width="68" height="38" rx="8" fill="#181F26" />
          <rect x="68" y="54" width="12" height="12" rx="2" fill="#6BFFEA" />
          <rect x="100" y="54" width="12" height="12" rx="2" fill="#6BFFEA" />
          <rect x="78" y="71" width="24" height="4" rx="2" fill="#6BFFEA" />
        </svg>
      );

    case 'matcha-slime':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="126" rx="52" ry="9" fill="rgba(31,28,24,0.13)" />
          <path d="M40 118 C36 62 60 44 90 44 C120 44 144 62 140 118 Z" fill="#7CB368" fillOpacity="0.9" stroke="#3D6B2E" strokeWidth="3" />
          <circle cx="66" cy="106" r="7" fill="#2B1D14" opacity="0.72" />
          <circle cx="88" cy="112" r="7.5" fill="#2B1D14" opacity="0.65" />
          <circle cx="114" cy="105" r="7" fill="#2B1D14" opacity="0.72" />
          <ellipse cx="90" cy="42" rx="20" ry="9" fill="#FFF9EE" stroke="#C9BFA9" strokeWidth="2" />
          <circle cx="90" cy="28" r="9" fill="#E63946" stroke="#8C1D26" strokeWidth="2" />
          <path d="M92 20 Q98 10 106 14" fill="none" stroke="#4A7C3F" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="72" cy="82" r="5.5" fill="#1F291E" />
          <circle cx="108" cy="82" r="5.5" fill="#1F291E" />
          <circle cx="73.5" cy="80" r="2" fill="#FFFFFF" />
          <circle cx="109.5" cy="80" r="2" fill="#FFFFFF" />
          <ellipse cx="58" cy="90" rx="7" ry="4" fill="#F2A6A0" opacity="0.8" />
          <ellipse cx="122" cy="90" rx="7" ry="4" fill="#F2A6A0" opacity="0.8" />
          <path d="M84 90 Q90 95 96 90" fill="none" stroke="#1F291E" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'nyx-owl':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="128" rx="40" ry="8" fill="rgba(31,28,24,0.16)" />
          <path d="M62 46 L52 24 L78 38 Z" fill="#1F2242" stroke="#14162E" strokeWidth="2.5" />
          <path d="M118 46 L128 24 L102 38 Z" fill="#1F2242" stroke="#14162E" strokeWidth="2.5" />
          <ellipse cx="90" cy="82" rx="44" ry="46" fill="#2E3159" stroke="#14162E" strokeWidth="3" />
          <ellipse cx="90" cy="96" rx="28" ry="26" fill="#EFE9DC" />
          <circle cx="80" cy="94" r="3" fill="#2E3159" opacity="0.55" />
          <circle cx="100" cy="94" r="3" fill="#2E3159" opacity="0.55" />
          <circle cx="90" cy="104" r="3" fill="#2E3159" opacity="0.55" />
          <path d="M84 44 A7 7 0 1 0 96 44 A5 5 0 1 1 84 44 Z" fill="#FFD166" />
          <circle cx="72" cy="64" r="14" fill="#FFD166" stroke="#14162E" strokeWidth="2" />
          <circle cx="108" cy="64" r="14" fill="#FFD166" stroke="#14162E" strokeWidth="2" />
          <circle cx="72" cy="64" r="7.5" fill="#171826" />
          <circle cx="108" cy="64" r="7.5" fill="#171826" />
          <polygon points="84,72 96,72 90,82" fill="#D97A42" />
        </svg>
      );

    case 'ember-dragon':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="128" rx="44" ry="8" fill="rgba(31,28,24,0.14)" />
          <path d="M52 72 L24 46 L42 96 Z" fill="#A6332A" stroke="#631C17" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M128 72 L156 46 L138 96 Z" fill="#A6332A" stroke="#631C17" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M68 46 L56 20 L80 38 Z" fill="#F5E6CA" stroke="#785E3E" strokeWidth="2.5" />
          <path d="M112 46 L124 20 L100 38 Z" fill="#F5E6CA" stroke="#785E3E" strokeWidth="2.5" />
          <ellipse cx="90" cy="94" rx="34" ry="30" fill="#D94E41" stroke="#631C17" strokeWidth="3" />
          <ellipse cx="90" cy="98" rx="20" ry="20" fill="#FCE8C5" />
          <ellipse cx="90" cy="62" rx="34" ry="27" fill="#D94E41" stroke="#631C17" strokeWidth="3" />
          <circle cx="76" cy="58" r="5.5" fill="#241818" />
          <circle cx="104" cy="58" r="5.5" fill="#241818" />
          <circle cx="77.5" cy="56" r="2" fill="#FFFFFF" />
          <circle cx="105.5" cy="56" r="2" fill="#FFFFFF" />
          <circle cx="144" cy="108" r="8" fill="#FFE066" stroke="#FF6B00" strokeWidth="2.5" />
        </svg>
      );

    case 'tako-octo':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="128" rx="48" ry="8" fill="rgba(31,28,24,0.14)" />
          <path d="M44 106 Q36 122 54 122 T78 118 T102 118 T126 122 Q144 122 136 106" fill="#F2785C" stroke="#8C3724" strokeWidth="3" strokeLinecap="round" />
          <circle cx="90" cy="78" r="42" fill="#F2785C" stroke="#8C3724" strokeWidth="3" />
          <g transform="rotate(-12 104 38)">
            <rect x="82" y="34" width="44" height="10" rx="3" fill="#23395D" />
            <rect x="78" y="22" width="52" height="14" rx="6" fill="#FFFDF9" stroke="#23395D" strokeWidth="2.5" />
          </g>
          <circle cx="74" cy="78" r="6.5" fill="#241A18" />
          <circle cx="106" cy="78" r="6.5" fill="#241A18" />
          <circle cx="76" cy="75.5" r="2.2" fill="#FFFFFF" />
          <circle cx="108" cy="75.5" r="2.2" fill="#FFFFFF" />
          <circle cx="90" cy="92" r="5" fill="none" stroke="#241A18" strokeWidth="2.5" />
        </svg>
      );

    case 'pebble-penguin':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="128" rx="42" ry="8" fill="rgba(31,28,24,0.15)" />
          <ellipse cx="74" cy="122" rx="12" ry="6" fill="#F2A629" stroke="#8C590A" strokeWidth="2" />
          <ellipse cx="106" cy="122" rx="12" ry="6" fill="#F2A629" stroke="#8C590A" strokeWidth="2" />
          <ellipse cx="90" cy="80" rx="40" ry="44" fill="#2D3A4F" stroke="#182130" strokeWidth="3" />
          <ellipse cx="90" cy="88" rx="28" ry="30" fill="#F8FAFC" />
          <path d="M56 76 Q90 88 124 76" fill="none" stroke="#E85D3F" strokeWidth="10" strokeLinecap="round" />
          <rect x="102" y="78" width="10" height="22" rx="4" fill="#E85D3F" />
          <circle cx="76" cy="56" r="5" fill="#1A1D24" />
          <circle cx="104" cy="56" r="5" fill="#1A1D24" />
          <circle cx="77.5" cy="54" r="1.8" fill="#FFFFFF" />
          <circle cx="105.5" cy="54" r="1.8" fill="#FFFFFF" />
          <polygon points="82,62 98,62 90,72" fill="#F2A629" stroke="#8C590A" strokeWidth="2" />
        </svg>
      );

    case 'sprout-ghost':
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="130" rx="38" ry="7" fill="rgba(31,28,24,0.12)" />
          <path d="M54 114 C54 64 66 44 90 44 C114 44 126 64 126 114 Q116 124 106 114 Q98 124 90 114 Q82 124 74 114 Q64 124 54 114 Z" fill="#EDE7FB" stroke="#7E6FA3" strokeWidth="3" />
          <g transform="rotate(-10 90 36)">
            <ellipse cx="90" cy="40" rx="34" ry="8" fill="#4A3B6B" stroke="#2D2245" strokeWidth="2.5" />
            <path d="M72 38 L88 10 L108 38 Z" fill="#4A3B6B" stroke="#2D2245" strokeWidth="2.5" />
            <rect x="74" y="32" width="32" height="6" rx="2" fill="#EAB13E" />
          </g>
          <circle cx="76" cy="76" r="5.5" fill="#241C35" />
          <circle cx="104" cy="76" r="5.5" fill="#241C35" />
          <circle cx="77.5" cy="74" r="2" fill="#FFFFFF" />
          <circle cx="105.5" cy="74" r="2" fill="#FFFFFF" />
          <ellipse cx="64" cy="84" rx="6.5" ry="3.8" fill="#F5A3B7" opacity="0.82" />
          <ellipse cx="116" cy="84" rx="6.5" ry="3.8" fill="#F5A3B7" opacity="0.82" />
          <path d="M84 85 Q90 91 96 85" fill="none" stroke="#241C35" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'mochi-shiba':
    default:
      return (
        <svg viewBox="0 0 180 150" className="w-32 h-28 drop-shadow-md">
          <ellipse cx="90" cy="128" rx="42" ry="9" fill="rgba(31,28,24,0.14)" />
          <path d="M62 56 L52 24 L82 44 Z" fill="#E29D54" stroke="#5A3921" strokeWidth="3" strokeLinejoin="round" />
          <path d="M118 56 L128 24 L98 44 Z" fill="#E29D54" stroke="#5A3921" strokeWidth="3" strokeLinejoin="round" />
          <ellipse cx="90" cy="96" rx="34" ry="30" fill="#E29D54" stroke="#5A3921" strokeWidth="3" />
          <ellipse cx="90" cy="100" rx="22" ry="20" fill="#FBF2E3" />
          <path d="M62 79 Q90 88 118 79" fill="none" stroke="#E85D3F" strokeWidth="7" strokeLinecap="round" />
          <circle cx="90" cy="84" r="6" fill="#E8AF2D" stroke="#5A3921" strokeWidth="2" />
          <ellipse cx="90" cy="58" rx="36" ry="29" fill="#E29D54" stroke="#5A3921" strokeWidth="3" />
          <ellipse cx="90" cy="67" rx="24" ry="15" fill="#FBF2E3" />
          <circle cx="76" cy="56" r="4.8" fill="#241D18" />
          <circle cx="104" cy="56" r="4.8" fill="#241D18" />
          <ellipse cx="90" cy="64" rx="5.5" ry="4" fill="#241D18" />
        </svg>
      );
  }
}
