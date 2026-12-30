import { useState } from 'react';
import {
  Box,
  Copy,
  Film,
  Plus,
  Trash2,
} from 'lucide-react';
import type { CompanionAsset, PokopuffState } from '../../shared/types';

interface CastViewProps {
  state: PokopuffState;
  onAddToStage: (companionId: string) => Promise<void>;
  onRemoveFromStage: (instanceId: string) => Promise<void>;
  onDeleteCompanion: (companionId: string) => Promise<void>;
  onDuplicateCompanion: (companion: CompanionAsset) => Promise<void>;
  onTransformCompanion: (companion: CompanionAsset, mode: 'video' | '3d' | 'puppet') => void;
  onGoCreate: () => void;
}

type FilterKind = 'all' | '3d' | 'video' | 'puppet';

function StarterBadgeArt({ id }: { id?: string }) {
  if (id === 'pipo-frog') {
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
  }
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

export function CastView({
  state,
  onAddToStage,
  onRemoveFromStage,
  onDeleteCompanion,
  onDuplicateCompanion,
  onTransformCompanion,
  onGoCreate,
}: CastViewProps) {
  const [filter, setFilter] = useState<FilterKind>('all');

  const filtered = state.companions.filter((c) => {
    if (filter === 'all') return true;
    if (filter === '3d') return c.kind === 'model3d' || c.kind === 'procedural3d';
    return c.kind === filter;
  });

  return (
    <div className="h-full w-full overflow-y-auto pokopuff-scroll p-6">
      <div className="max-w-[1160px] mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[22px] font-bold tracking-tight">Your Cast</h1>
            <p className="text-[13px] text-[var(--ink-muted)]">
              All your starter toys, cutout puppets, AI video loops, and 3D sculpted pets.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
              {(['all', '3d', 'video', 'puppet'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setFilter(k)}
                  className={`px-3 py-1 rounded-lg text-[12px] font-semibold capitalize cursor-pointer ${
                    filter === k
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-subtle)]'
                      : 'text-[var(--ink-muted)] border border-transparent'
                  }`}
                >
                  {k === '3d' ? '3D' : k}
                </button>
              ))}
            </div>
            <button className="pokopuff-btn-primary text-[12.5px]" onClick={onGoCreate}>
              <Plus className="w-3.5 h-3.5" />
              New Companion
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((comp) => {
            const stageInst = state.instances.find((i) => i.companionId === comp.id);
            const isStaged = Boolean(stageInst && stageInst.enabled);
            const canRemix = Boolean(comp.sourceImageUrl || comp.kind === 'puppet');

            return (
              <div key={comp.id} className="pokopuff-card overflow-hidden flex flex-col">
                <div className="h-44 pokopuff-mat-grid relative flex items-center justify-center border-b border-[var(--border-subtle)]">
                  {comp.kind === 'procedural3d' ? (
                    <StarterBadgeArt id={comp.model3dMeta?.proceduralId} />
                  ) : comp.thumbnailUrl ? (
                    <img
                      src={comp.thumbnailUrl}
                      alt={comp.name}
                      className="max-h-36 max-w-[82%] object-contain drop-shadow-md rounded-lg"
                    />
                  ) : comp.kind === 'video' ? (
                    <video
                      src={comp.assetUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="max-h-36 max-w-[82%] object-contain rounded-lg"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-[var(--ink-muted)]">
                      <Box className="w-10 h-10 text-[var(--accent-marigold)]" />
                      <span className="text-[11px] font-mono-num">3D GLB Asset</span>
                    </div>
                  )}

                  <span
                    className={`absolute top-3 left-3 px-2 py-0.5 rounded-full text-[10.5px] font-mono-num uppercase font-semibold ${
                      comp.kind === 'model3d' || comp.kind === 'procedural3d'
                        ? 'bg-[var(--accent-marigold-soft)] text-[var(--accent-marigold)]'
                        : comp.kind === 'video'
                          ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                          : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    {comp.kind === 'procedural3d' || comp.kind === 'model3d' ? '3D' : comp.kind}
                  </span>

                  {isStaged && (
                    <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]">
                      On Stage
                    </span>
                  )}
                </div>

                <div className="p-4 flex flex-col gap-3 flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-[16px] font-bold">{comp.name}</h3>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => void onDuplicateCompanion(comp)}
                        className="p-1.5 rounded-lg hover:bg-[var(--bg-sunken)] text-[var(--ink-muted)] cursor-pointer"
                        title="Duplicate"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {!comp.builtIn && (
                        <button
                          onClick={() => void onDeleteCompanion(comp.id)}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-sunken)] text-[var(--ink-muted)] hover:text-[var(--accent-persimmon)] cursor-pointer"
                          title="Delete companion"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {canRemix && (
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => onTransformCompanion(comp, 'video')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11.5px] font-semibold bg-[var(--bg-sunken)] hover:bg-[var(--border-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                      >
                        <Film className="w-3 h-3" />
                        AI Loop
                      </button>
                      <button
                        onClick={() => onTransformCompanion(comp, '3d')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11.5px] font-semibold bg-[var(--bg-sunken)] hover:bg-[var(--border-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                      >
                        <Box className="w-3 h-3" />
                        Make 3D
                      </button>
                    </div>
                  )}

                  <div className="mt-auto pt-1">
                    {isStaged && stageInst ? (
                      <button
                        onClick={() => void onRemoveFromStage(stageInst.id)}
                        className="pokopuff-btn-secondary w-full text-[12.5px]"
                      >
                        Remove from Stage
                      </button>
                    ) : (
                      <button
                        onClick={() => void onAddToStage(comp.id)}
                        className="pokopuff-btn-primary w-full text-[12.5px]"
                      >
                        Put on Stage
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
