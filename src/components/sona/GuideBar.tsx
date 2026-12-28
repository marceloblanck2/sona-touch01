// The guide of level 1: one instruction at a time, always with a way out.

import React from 'react';
import { STEPS, type Lang, type Progress } from '../../levels/levels';
import { TEXTS } from '../../levels/texts';

interface GuideBarProps {
  progress: Progress;
  mouse: boolean;
  onSkip: () => void;
  onBack: () => void;
  onAgain: () => void;
  /** The scene the player just picked. */
  scene?: { id: string; name: string };
  onUnlock: () => void;
  onLang: (lang: Lang) => void;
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

export const GuideBar: React.FC<GuideBarProps> = ({ progress, mouse, scene, onBack, onAgain, onSkip, onUnlock, onLang }) => {
  const t = TEXTS[progress.lang];
  const step = STEPS[progress.step];
  return (
    <div className="rounded-lg border border-border/60 px-3 py-2" style={{ background: 'hsl(220 15% 10% / 0.92)' }}>
      <p className="text-sm font-medium text-foreground" aria-live="polite">
        {step && <span className="mr-2 text-muted-foreground">{progress.step + 1}/{STEPS.length}</span>}
        {!step && t.finished}
        {step && mouse && t.mouse[step]}
        {step && !(mouse && t.mouse[step]) && (t.narrow[step] ? (
          <>
            <span className="lg:hidden">{t.narrow[step]}</span>
            <span className="hidden lg:inline">{t.steps[step]}</span>
          </>
        ) : t.steps[step])}
      </p>
      {scene && (
        <p className="mt-1 text-sm text-foreground/80">
          <span className="font-semibold">{scene.name}:</span> {t.about[scene.id]}
        </p>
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
        {/* one button, with the other language, so the row fits a phone */}
        <button
          type="button"
          aria-label={progress.lang === 'pt' ? 'Switch to English' : 'Mudar para português'}
          className="ml-auto min-h-9 min-w-9 rounded-md border border-border/60 uppercase text-foreground touch-manipulation"
          {...press(() => onLang(progress.lang === 'pt' ? 'en' : 'pt'))}
        >
          {progress.lang === 'pt' ? 'en' : 'pt'}
        </button>
      </div>
    </div>
  );
};
