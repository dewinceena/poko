import { useState } from 'react';
import type { CompanionAsset, Model3dStats, StageInstance } from '../../shared/types';
import type { PresenceEvaluation } from '../../shared/scheduler';
import { ThreeCompanionCanvas } from './ThreeCompanionCanvas';
import { VideoMatteCanvas } from './VideoMatteCanvas';
import { PuppetCanvas } from './PuppetCanvas';

interface CompanionRendererProps {
  companion: CompanionAsset;
  instance: StageInstance;
  presence?: PresenceEvaluation;
  sizePx?: number;
  orbitInteractive?: boolean;
  pointerRef?: React.MutableRefObject<{ x: number; y: number }>;
  lowPowerMode?: boolean;
  maxFps?: number;
  onClickPet?: () => void;
  onClipsLoaded?: (clips: string[]) => void;
  onModelStats?: (stats: Model3dStats) => void;
  suppressClickRef?: React.MutableRefObject<boolean>;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function computeTransitionStyle(
  instance: StageInstance,
  presence?: PresenceEvaluation
): React.CSSProperties {
  if (!presence || presence.phase === 'active') {
    return {
      opacity: instance.opacity,
      transform: `scale(${instance.flipX ? -1 : 1}, 1)`,
    };
  }

  if (presence.phase === 'hidden') {
    return { opacity: 0, pointerEvents: 'none' };
  }

  const raw = presence.phase === 'entering' ? presence.phaseProgress : 1 - presence.phaseProgress;
  const eased = Math.max(0, Math.min(1.2, easeOutBack(raw)));
  const inv = 1 - Math.min(1, raw);
  const flip = instance.flipX ? -1 : 1;

  switch (instance.transition) {
    case 'slide_edge': {
      const fromRight = instance.x >= 50;
      return {
        opacity: instance.opacity * Math.min(1, raw * 1.4),
        transform: `translate3d(${(fromRight ? 1 : -1) * inv * 120}%, 0, 0) scale(${flip}, 1)`,
      };
    }
    case 'peek_corner': {
      return {
        opacity: instance.opacity * Math.min(1, raw * 1.3),
        transform: `translate3d(0, ${inv * 90}%, 0) rotate(${inv * (instance.x >= 50 ? 18 : -18)}deg) scale(${flip}, 1)`,
      };
    }
    case 'drop_bounce': {
      return {
        opacity: instance.opacity * Math.min(1, raw * 1.5),
        transform: `translate3d(0, ${-inv * 150}%, 0) scale(${flip * (0.85 + eased * 0.15)}, ${0.85 + eased * 0.15})`,
      };
    }
    case 'fade': {
      return {
        opacity: instance.opacity * raw,
        transform: `scale(${flip}, 1)`,
      };
    }
    case 'pop':
    default: {
      return {
        opacity: instance.opacity * Math.min(1, raw * 1.5),
        transform: `scale(${flip * eased}, ${eased})`,
      };
    }
  }
}

export function CompanionRenderer({
  companion,
  instance,
  presence,
  sizePx = 180,
  orbitInteractive = false,
  pointerRef,
  lowPowerMode = true,
  maxFps,
  onClickPet,
  onClipsLoaded,
  onModelStats,
  suppressClickRef,
}: CompanionRendererProps) {
  const [petPulse, setPetPulse] = useState(0);

  const handleClick = () => {
    if (suppressClickRef?.current) {
      suppressClickRef.current = false;
      return;
    }
    setPetPulse((n) => n + 1);
    onClickPet?.();
  };

  const transitionStyle = computeTransitionStyle(instance, presence);
  const showBubble = Boolean(presence?.showBubble && instance.bubbleText?.trim());

  return (
    <div
      className="relative flex flex-col items-center justify-end"
      style={{
        width: sizePx,
        height: sizePx,
        ...transitionStyle,
      }}
      onClick={handleClick}
    >
      {showBubble && (
        <div className="pokopuff-speech-bubble absolute -top-14 left-1/2 -translate-x-1/2 whitespace-nowrap px-3.5 py-2 text-[12.5px] font-semibold z-20 pointer-events-none">
          {instance.bubbleText}
        </div>
      )}

      {companion.kind === 'model3d' || companion.kind === 'procedural3d' ? (
        <ThreeCompanionCanvas
          assetUrl={companion.assetUrl}
          proceduralId={companion.model3dMeta?.proceduralId}
          behavior={instance.behavior}
          mood={instance.proceduralMood}
          energy={instance.energy}
          selectedClip={instance.selectedClip || companion.model3dMeta?.defaultClip}
          orbitInteractive={orbitInteractive}
          petPulse={petPulse}
          pointerRef={pointerRef}
          lowPowerMode={lowPowerMode}
          maxFps={maxFps}
          bounceAmplitude={instance.bounceAmplitude ?? 1}
          swayAmplitude={instance.swayAmplitude ?? 1}
          breathAmplitude={instance.breathAmplitude ?? 1}
          rotationYDeg={instance.rotationYDeg ?? 0}
          rotationXDeg={instance.rotationXDeg ?? 0}
          rotationZDeg={instance.rotationZDeg ?? 0}
          modelZoom={instance.modelZoom ?? 1}
          modelOffsetY={instance.modelOffsetY ?? 0}
          modelQuality={instance.modelQuality ?? 'auto'}
          targetFps={instance.targetFps ?? 0}
          autoSpinSpeed={instance.autoSpinSpeed ?? 0}
          clipSpeed={instance.clipSpeed ?? 1}
          idleMotionOn3d={instance.idleMotionOn3d ?? true}
          lightingPreset={instance.lightingPreset ?? 'warm'}
          showShadow={instance.showShadow ?? true}
          onClipsLoaded={onClipsLoaded}
          onModelStats={onModelStats}
        />
      ) : companion.kind === 'video' ? (
        <VideoMatteCanvas
          assetUrl={companion.assetUrl}
          matte={companion.videoMatte}
          lowPowerMode={lowPowerMode}
          playbackRate={instance.playbackRate ?? 1}
        />
      ) : (
        <PuppetCanvas
          assetUrl={companion.assetUrl}
          behavior={instance.behavior}
          mood={instance.proceduralMood}
          energy={instance.energy}
          petPulse={petPulse}
          bounceAmplitude={instance.bounceAmplitude ?? 1}
          swayAmplitude={instance.swayAmplitude ?? 1}
          rotationYDeg={instance.rotationYDeg ?? 0}
          idleMotionOn3d={instance.idleMotionOn3d ?? true}
        />
      )}
    </div>
  );
}
