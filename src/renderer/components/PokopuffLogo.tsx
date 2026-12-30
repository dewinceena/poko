interface PokopuffLogoProps {
  size?: number;
}

export function PokopuffLogo({ size = 32 }: PokopuffLogoProps) {
  return (
    <span
      className="pokopuff-logo-bounce inline-flex items-center justify-center shrink-0 rounded-[10px] overflow-hidden border border-[var(--border-strong)] bg-gradient-to-b from-[#FFFDF9] to-[#FCE7DA] shadow-[0_2px_0_rgba(31,28,24,0.08)]"
      style={{ width: size, height: size }}
      aria-label="Pokopuff"
    >
      <img
        src="./pokopuff-logo.png"
        alt="Pokopuff mascot"
        width={size}
        height={size}
        draggable={false}
        className="w-full h-full object-contain scale-[1.08] select-none"
      />
    </span>
  );
}
