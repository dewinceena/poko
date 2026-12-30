import { useState } from 'react';
import {
  Box,
  Copy,
  Film,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { CompanionAsset, PokopuffState } from '../../shared/types';
import { StarterBadgeArt } from '../components/StarterBadgeArt';

interface CastViewProps {
  state: PokopuffState;
  onAddToStage: (companionId: string) => Promise<void>;
  onRemoveFromStage: (instanceId: string) => Promise<void>;
  onDeleteCompanion: (companionId: string) => Promise<void>;
  onDuplicateCompanion: (companion: CompanionAsset) => Promise<void>;
  onTransformCompanion: (companion: CompanionAsset, mode: 'video' | '3d' | 'puppet') => void;
  onGoCreate: () => void;
}

type FilterKind = 'all' | 'starters' | '3d' | 'video' | 'puppet';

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
  const [query, setQuery] = useState('');

  const trimmedQuery = query.trim().toLowerCase();
  const filtered = state.companions.filter((c) => {
    if (filter === 'starters' && !c.builtIn) return false;
    if (filter === '3d' && c.kind !== 'model3d' && c.kind !== 'procedural3d') return false;
    if ((filter === 'video' || filter === 'puppet') && c.kind !== filter) return false;
    if (trimmedQuery) {
      const hay = `${c.name} ${(c.tags ?? []).join(' ')} ${c.kind}`.toLowerCase();
      return hay.includes(trimmedQuery);
    }
    return true;
  });

  return (
    <div className="h-full w-full overflow-y-auto pokopuff-scroll p-6">
      <div className="max-w-[1160px] mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[22px] font-bold tracking-tight flex items-center gap-2.5">
              Your Cast
              <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-full bg-[var(--bg-sunken)] border border-[var(--border-subtle)] text-[var(--ink-muted)] font-semibold">
                {filtered.length} / {state.companions.length}
              </span>
            </h1>
            <p className="text-[13px] text-[var(--ink-muted)]">
              All your starter toys, cutout puppets, AI video loops, and 3D sculpted pets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pets or tags..."
                aria-label="Search companions"
                className="pokopuff-input pl-8 py-1.5 w-44 text-[12px]"
              />
            </div>
            <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
              {(['all', 'starters', '3d', 'video', 'puppet'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setFilter(k)}
                  className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold capitalize cursor-pointer ${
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

                  {comp.tags && comp.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 -mt-1">
                      {comp.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-[var(--bg-sunken)] text-[var(--ink-muted)] border border-[var(--border-subtle)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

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
