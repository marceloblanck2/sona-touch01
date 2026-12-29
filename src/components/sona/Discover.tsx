// The way into the guide: the question on the first visit, and the menu of phases at the top.

import React, { useState } from 'react';
import type { Lang, Phase } from '../../levels/levels';
import { TEXTS } from '../../levels/texts';
import { translate } from '../../i18n';

const langButton = 'min-h-11 min-w-11 rounded-md border border-border/60 text-xs uppercase text-foreground touch-manipulation';

export const Welcome: React.FC<{
  lang: Lang;
  onLang: (lang: Lang) => void;
  onDiscover: () => void;
  onKnow: () => void;
}> = ({ lang, onLang, onDiscover, onKnow }) => {
  const t = TEXTS[lang];
  return (
    <div className="fixed inset-0 z-[60] flex overflow-y-auto p-6" style={{ background: 'hsl(220 20% 6%)' }} role="dialog" aria-modal="true" aria-label="SØNA Touch">
      <div className="m-auto w-full max-w-sm space-y-4 text-center">
        <img src="/welcome-art.jpg" alt="" className="mx-auto h-[40vh] w-auto max-w-full rounded-2xl object-contain" />
        <h2 className="text-3xl font-semibold tracking-[0.2em] text-foreground">SØNA Touch</h2>
        <p className="text-muted-foreground">{translate(lang, 'A SØM prototype: sound, light and gesture.')}</p>
        <button type="button" className="min-h-14 w-full rounded-lg bg-foreground text-lg font-semibold text-background touch-manipulation" onClick={onDiscover}>
          {t.discoverStart}
        </button>
        <button type="button" className="min-h-14 w-full rounded-lg border border-border text-lg text-foreground touch-manipulation" onClick={onKnow}>
          {t.iKnow}
        </button>
        <div className="flex justify-center gap-2 pt-2" role="group" aria-label="Idioma / Language">
          {(['pt', 'en'] as const).map((l) => (
            <button key={l} type="button" lang={l} aria-pressed={lang === l} className={`${langButton} ${lang === l ? 'bg-foreground !text-background' : ''}`} onClick={() => onLang(l)}>
              {l}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const DiscoverMenu: React.FC<{ lang: Lang; onStart: (phase: Phase) => void; onSeeAll?: () => void }> = ({ lang, onStart, onSeeAll }) => {
  const t = TEXTS[lang];
  const [open, setOpen] = useState(false);
  const item = 'block min-h-11 w-full rounded-md px-3 text-left text-sm touch-manipulation';
  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    // not positioned: the menu aligns to the right edge of the header buttons, so it stays on screen
    <div>
      <button type="button" aria-expanded={open} className="min-h-11 px-3 rounded-md border border-border/60 text-sm text-foreground touch-manipulation" onClick={() => setOpen((o) => !o)}>
        {t.discover}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1 w-64 rounded-lg border border-border p-1" style={{ background: 'hsl(220 15% 10%)' }}>
          {t.phases.map((name, i) => {
            const ready = i < 4;
            return (
              <button key={name} type="button" disabled={!ready} className={`${item} ${ready ? 'text-foreground' : 'text-muted-foreground/60'}`} onClick={choose(() => onStart((i + 1) as Phase))}>
                {i + 1}. {name}{ready ? '' : ` (${t.soon})`}
              </button>
            );
          })}
          {onSeeAll && (
            <button type="button" className={`${item} text-foreground underline`} onClick={choose(onSeeAll)}>
              {t.unlock}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
