// The guide of level 1: one instruction at a time, always with a way out.

import React from 'react';
import { stepsOf, type Progress, type Step } from '../../levels/levels';
import { TEXTS } from '../../levels/texts';

interface GuideBarProps {
  lang: 'pt' | 'en';
  onContinue: () => void;
  progress: Progress;
  mouse: boolean;
  /** Where the step really is: in the last steps, outside fullscreen, ask for the arrows again. */
  shown?: Step;
  /** The task of the step is done: the player moves on when ready. */
  ready: boolean;
  /** First step, after the sound is on: ask for a tap, then for a drag. */
  moment?: 'start' | 'tap' | 'drag';
  /** Notes held so far. */
  held?: number;
  onNext: () => void;
  onSkip: () => void;
  onBack: () => void;
  onAgain: () => void;
  /** The scene the player just picked. */
  scene?: { id: string; name: string };
  onUnlock: () => void;
  onPlay: () => void;
  /** Said instead of the step's text. */
  note?: string;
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

export const GuideBar: React.FC<GuideBarProps> = ({ lang, onContinue, progress, mouse, shown, ready, moment, held, onNext, scene, onBack, onAgain, onSkip, onUnlock, onPlay, note }) => {
  const t = TEXTS[lang];
  const step = shown ?? stepsOf(progress)[progress.step];
  // playing: the bar only comes back to say what a scene is
  if (!step && progress.playing) {
    return scene ? (
      <div className="rounded-lg border border-border/60 px-3 py-2" style={{ background: 'hsl(220 15% 10%)' }}>
        <p className="text-sm font-semibold text-foreground" aria-live="polite">{scene.name}: {t.about[scene.id]}</p>
      </div>
    ) : null;
  }
  return (
    <div className="rounded-lg border border-border/60 px-3 py-2" style={{ background: 'hsl(220 15% 10%)' }}>
      <p className="text-lg font-semibold text-foreground" aria-live="polite">
        {ready && step && <span className="mr-2">{step === 'echo' ? t.echoDone : t.praise}</span>}
        {(!ready || !step) && (
          <>
            {!step && !scene && t.finished}
            {!step && scene && (
              <span className="text-sm">{scene.name}: {t.about[scene.id]}</span>
            )}
            {step && (note || (step === 'hold' && held === 1 ? (mouse ? t.hold2.replace('toque', 'clique').replace('touch', 'click') : t.hold2) : step === 'hold' && held === 2 ? t.hold3 : step === 'finger' && moment === 'tap' ? (mouse ? t.tapMouse : t.tap) : step === 'finger' && moment === 'drag' ? (mouse ? t.dragMouse : t.drag) : (mouse && t.mouse[step]) || t.steps[step]))}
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
      {!step && progress.phase === 1 && (
        <>
          <button type="button" onClick={onContinue} className="mt-1 min-h-12 w-full rounded-lg bg-foreground text-lg font-semibold text-background touch-manipulation">
            {t.continueParams}
          </button>
          <button type="button" onClick={onPlay} className="mt-2 min-h-11 w-full rounded-lg border border-border text-base text-foreground touch-manipulation">
            {t.playNow}
          </button>
        </>
      )}
      {!step && progress.phase === 2 && (
        <>
          <button type="button" onClick={onContinue} className="mt-1 min-h-12 w-full rounded-lg bg-foreground text-lg font-semibold text-background touch-manipulation">
            {t.continueTonal}
          </button>
          <button type="button" onClick={onPlay} className="mt-2 min-h-11 w-full rounded-lg border border-border text-base text-foreground touch-manipulation">
            {t.playNow}
          </button>
        </>
      )}
      {!step && progress.phase === 3 && (
        <>
          <button type="button" onClick={onContinue} className="mt-1 min-h-12 w-full rounded-lg bg-foreground text-lg font-semibold text-background touch-manipulation">
            {t.continueCompose}
          </button>
          <button type="button" onClick={onPlay} className="mt-2 min-h-11 w-full rounded-lg border border-border text-base text-foreground touch-manipulation">
            {t.playNow}
          </button>
        </>
      )}
      {!step && progress.phase === 4 && (
        <button type="button" onClick={onPlay} className="mt-1 min-h-12 w-full rounded-lg bg-foreground text-lg font-semibold text-background touch-manipulation">
          {t.playNow}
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
