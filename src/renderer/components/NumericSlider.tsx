import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface NumericSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  decimals?: number;
  displayMultiplier?: number;
  resetValue?: number;
  onChange: (nextValue: number) => void;
  onCommit?: (nextValue: number) => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function NumericSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  decimals,
  displayMultiplier = 1,
  resetValue,
  onChange,
  onCommit,
}: NumericSliderProps) {
  const inferredDecimals =
    decimals ??
    (() => {
      const scaledStep = step * displayMultiplier;
      if (scaledStep >= 1) return 0;
      const str = scaledStep.toString();
      const dot = str.indexOf('.');
      return dot === -1 ? 0 : Math.min(2, str.length - dot - 1);
    })();

  const formatDisplay = (rawVal: number): string => {
    const scaled = rawVal * displayMultiplier;
    return inferredDecimals > 0 ? scaled.toFixed(inferredDecimals) : String(Math.round(scaled));
  };

  const displayMin = Number((min * displayMultiplier).toFixed(inferredDecimals));
  const displayMax = Number((max * displayMultiplier).toFixed(inferredDecimals));
  const displayStep = Number((step * displayMultiplier).toFixed(Math.max(inferredDecimals, 2)));

  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatDisplay(value));

  useEffect(() => {
    if (!focused) {
      setDraft(formatDisplay(value));
    }
  }, [value, focused, displayMultiplier, inferredDecimals]);

  const parseAndClamp = (text: string): number | null => {
    const trimmed = text.trim();
    if (!trimmed || trimmed === '-' || trimmed === '.') return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return null;
    const raw = num / displayMultiplier;
    return clamp(raw, min, max);
  };

  const handleCommit = () => {
    setFocused(false);
    const parsed = parseAndClamp(draft);
    if (parsed !== null) {
      if (onCommit) onCommit(parsed);
      else onChange(parsed);
      setDraft(formatDisplay(parsed));
    } else {
      setDraft(formatDisplay(value));
    }
  };

  const showReset =
    resetValue !== undefined && Math.abs(value - resetValue) > Math.max(step * 0.25, 0.001);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="font-medium text-[var(--ink-secondary)] truncate">{label}</span>
        <div className="flex items-center gap-1 shrink-0">
          {showReset && (
            <button
              type="button"
              onClick={() => {
                if (onCommit) onCommit(resetValue!);
                else onChange(resetValue!);
              }}
              className="p-0.5 rounded text-[var(--ink-muted)] hover:text-[var(--accent-persimmon)] cursor-pointer"
              title={`Reset ${label} to ${formatDisplay(resetValue!)}${unit}`}
              aria-label={`Reset ${label}`}
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          <input
            type="number"
            min={displayMin}
            max={displayMax}
            step={displayStep}
            value={focused ? draft : formatDisplay(value)}
            onFocus={(e) => {
              setFocused(true);
              setDraft(formatDisplay(value));
              e.currentTarget.select();
            }}
            onChange={(e) => {
              const next = e.target.value;
              setDraft(next);
              const num = Number(next);
              if (next.trim() !== '' && Number.isFinite(num)) {
                const raw = num / displayMultiplier;
                if (raw >= min && raw <= max) {
                  onChange(raw);
                }
              }
            }}
            onBlur={handleCommit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setFocused(false);
                setDraft(formatDisplay(value));
                e.currentTarget.blur();
              }
            }}
            aria-label={`${label} numeric input`}
            className="pokopuff-num-input"
          />
          {unit && (
            <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)] min-w-[14px]">
              {unit}
            </span>
          )}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamp(value, min, max)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="pokopuff-slider"
      />
    </div>
  );
}
