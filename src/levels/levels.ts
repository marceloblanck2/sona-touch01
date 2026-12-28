// Level 1 of the guided version: scenes, timbres and fullscreen, taught one step at a time.
// "all" is the complete app.

// 'welcome' is the first visit, before the player chooses
export type Level = 'welcome' | 1 | 'all';
export type Lang = 'pt' | 'en';

export const STEPS = [
  'finger', 'up', 'twoFingers', 'air', 'sides', 'more', 'four', 'off', 'pulse', 'drum', 'fullscreen', 'hold', 'stop', 'controls',
] as const;
export type Step = (typeof STEPS)[number];

export interface Progress {
  level: Level;
  /** Index of the current step; STEPS.length = level finished. */
  step: number;
  lang: Lang;
  /** Phase finished and the player chose to play: the guide is closed. */
  playing?: boolean;
}

const KEY = 'sona-guide-v7';

/** Moves on only when what the player did is the current step. */
export const complete = (p: Progress, done: Step): Progress =>
  p.level === 1 && STEPS[p.step] === done ? { ...p, step: p.step + 1 } : p;

export const skip = (p: Progress): Progress => ({ ...p, step: Math.min(STEPS.length, p.step + 1) });

export const back = (p: Progress): Progress => ({ ...p, step: Math.max(0, p.step - 1) });

export const defaultLang = (language?: string): Lang =>
  language?.toLowerCase().startsWith('pt') ? 'pt' : 'en';

export function loadProgress(): Progress {
  const fresh: Progress = {
    level: 'welcome',
    step: 0,
    lang: defaultLang(typeof navigator === 'undefined' ? undefined : navigator.language),
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved) return fresh;
    return {
      level: saved.level === 'all' || saved.level === 1 ? saved.level : 'welcome',
      playing: saved.playing === true,
      step: Number.isInteger(saved.step) ? Math.max(0, Math.min(STEPS.length, saved.step)) : 0,
      lang: saved.lang === 'pt' || saved.lang === 'en' ? saved.lang : fresh.lang,
    };
  } catch {
    return fresh;
  }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // private browsing: the guide just starts again next time
  }
}
