// The guide of level 1: one instruction at a time, always with a way out.

import React from 'react';
import { STEPS, type Lang, type Progress } from '../../levels/levels';
import { TEXTS } from '../../levels/texts';

interface GuideBarProps {
  progress: Progress;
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

export const GuideBar: React.FC<GuideBarProps> = ({ progress, scene, onBack, onAgain, onSkip, onUnlock, onLang }) => {
  const t = TEXTS[progress.lang];
  const step = STEPS[progress.step];
  return (
    <div className="rounded-lg border border-border/60 px-3 py-2" style={{ background: 'hsl(220 15% 10% / 0.92)' }}>
      <p className="text-sm font-medium text-foreground" aria-live="polite">
        {step && <span className="mr-2 text-muted-foreground">{progress.step + 1}/{STEPS.length}</span>}
        {!step && t.finished}
        {step && (t.narrow[step] ? (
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
      <div className="mt-1 flex flex-wrap items-center gap-x-4 text-xs text-muted-foreground">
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
        <span className="ml-auto flex gap-1">
          {(['pt', 'en'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              aria-pressed={progress.lang === lang}
              className={`min-h-9 min-w-9 rounded-md uppercase touch-manipulation ${progress.lang === lang ? 'bg-background text-foreground' : ''}`}
              {...press(() => onLang(lang))}
            >
              {lang}
            </button>
          ))}
        </span>
      </div>
    </div>
  );
};
