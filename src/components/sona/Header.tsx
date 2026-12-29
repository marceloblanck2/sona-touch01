import React from 'react';
import { setLang, useLang, useTr } from '../../i18n';
import { HSLColor } from '../../utils/colorUtils';
import { HelpDialog } from './HelpDialog';

interface HeaderProps {
  color: HSLColor;
  showHelp: boolean;
  /** The guide menu. */
  menu?: React.ReactNode;
}

const BUILD_TAG = 'build 121 (landscape: pad left, controls right)';
const isPublicSite =
  typeof window !== 'undefined' && window.location.hostname === 'sona-touch01.lovable.app';

export const Header: React.FC<HeaderProps> = ({ color, showHelp, menu }) => {
  const tr = useTr();
  const lang = useLang();
  return (
    <header className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:py-4 bg-transparent">
      <div className="flex flex-col bg-transparent">
        <div className="flex flex-wrap items-baseline gap-x-3">
        <h1
          className="text-2xl font-semibold tracking-[0.2em]"
          style={{
            backgroundImage: `linear-gradient(135deg, hsl(${color.h} ${color.s}% ${color.l}%), hsl(${(color.h + 30) % 360} ${color.s}% ${Math.min(color.l + 10, 95)}%))`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            textShadow: '0 1px 2px rgba(0,0,0,0.3)',
          }}
        >
          SØNA Touch
        </h1>

        <span
          className="text-[11px] text-muted-foreground tracking-wide"
          style={{ textShadow: '0 1px 1px rgba(0,0,0,0.2)' }}
        >
          {tr('A SØM prototype: sound, light and gesture.')}
        </span>
        </div>

        <span
          className="text-[10px] text-muted-foreground tracking-[0.28em] uppercase mt-1"
          style={{ textShadow: '0 1px 1px rgba(0,0,0,0.2)' }}
        >
          Marcelo Blanck
        </span>

        {/* Build tag for tests: shows which build is loaded. Hidden on the public site. */}
        {!isPublicSite && (
          <span className="text-[9px] text-muted-foreground/60 tracking-wide mt-0.5">
            {BUILD_TAG}
          </span>
        )}
      </div>

      {/* on a phone the buttons take their own row, so the texts get the full width */}
      <div className="order-first flex shrink-0 items-start justify-end gap-2 sm:order-none">
      {menu}
      {showHelp && <HelpDialog color={color} />}
        <button
          type="button"
          aria-label={lang === 'pt' ? 'Switch to English' : 'Mudar para português'}
          className="shrink-0 min-h-11 min-w-11 rounded-md border border-border/60 text-xs uppercase text-foreground touch-manipulation"
          onClick={() => setLang(lang === 'pt' ? 'en' : 'pt')}
        >
          {lang === 'pt' ? 'en' : 'pt'}
        </button>
      </div>
    </header>
  );
};
