// The guide of level 1: one instruction at a time, always with a way out.

import React from 'react';
import { STEPS, type Progress, type Step } from '../../levels/levels';
import { TEXTS } from '../../levels/texts';

interface GuideBarProps {
  progress: Progress;
  mouse: boolean;
  /** Where the step really is: in the last steps, outside fullscreen, ask for the arrows again. */
  shown?: Step;
  /** The task of the step is done: the player moves on when ready. */
  ready: boolean;
  onNext: () => void;
  onSkip: () => void;
  onBack: () => void;
  onAgain: () => void;
  /** The scene the player just picked. */
  scene?: { id: string; name: string };
  onUnlock: () => void;
}

// pointerdown so it also answers while another finger is on the pad
const press = (action: () => void) => ({
  onPointerDown: (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    action();
  },
  onClick: (e: React.MouseEvent) => {
    if (e.detail === 0) action();
  },
});

export const GuideBar: React.FC<GuideBarProps> = ({ progress, mouse, shown, ready, onNext, scene, onBack, onAgain, onSkip, onUnlock }) => {
  const t = TEXTS[progress.lang];
  const step = shown ?? STEPS[progress.step];
  return (
    <div className="rounded-lg border border-border/60 px-3 py-2" style={{ background: 'hsl(220 15% 10%)' }}>
      <p className="text-lg font-semibold text-foreground" aria-live="polite">
        {ready && step && <span className="mr-2">{step === 'finger' && !mouse ? t.soundOn : t.praise}</span>}
        {(!ready || !step) && (
          <>
            {!step && !scene && t.finished}
            {!step && scene && (
              <span className="text-sm">{scene.name}: {t.about[scene.id]}</span>
            )}
            {step && ((mouse && t.mouse[step]) || t.steps[step])}
          </>
        )}
      </p>
      {ready && step && (
        <button
          type="button"
          onClick={onNext}
          className="mt-1 min-h-12 w-full rounded-lg bg-foreground text-lg font-semibold text-background ring-2 ring-foreground touch-manipulation"
        >
          {t.next}
        </button>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
        {progress.step > 0 && (
          <button type="button" className="min-h-9 underline touch-manipulation" {...press(onBack)}>
            {t.back}
          </button>
        )}
        {progress.step > 0 && (
          <button type="button" className="min-h-9 underline touch-manipulation" {...press(onAgain)}>
            {t.again}
          </button>
        )}
        {step && (
          <button type="button" className="min-h-9 underline touch-manipulation" {...press(onSkip)}>
            {t.skip}
          </button>
        )}
        <button type="button" className="min-h-9 underline touch-manipulation" {...press(onUnlock)}>
          {t.unlock}
        </button>
      </div>
    </div>
  );
};
