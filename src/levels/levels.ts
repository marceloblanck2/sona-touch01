// The guided version, taught one step at a time, in phases. "all" is the complete app.

import type { Lang } from '../i18n';
export type { Lang };

// 'welcome' is the first visit, before the player chooses
export type Level = 'welcome' | 1 | 'all';
export type Phase = 1 | 2 | 3 | 4;

/** Phase 1: play, timbres, scenes, fullscreen. */
export const STEPS = [
  'finger', 'twoFingers', 'air', 'sides', 'more', 'four', 'off', 'pulse', 'drum', 'scene', 'fullscreen', 'hold', 'stop', 'controls',
] as const;
/** Phase 2: the parameters, one at a time. */
export const PARAM_STEPS = ['size', 'trail', 'echo', 'color', 'volume'] as const;
/** Phase 3: tonal mode and scales, one control at a time. */
export const TONAL_STEPS = ['tonal', 'key', 'mood', 'split', 'scales'] as const;
/** Phase 4: Compose, from the tempo to deleting a line. */
export const COMPOSE_STEPS = ['tempo', 'sound', 'rec', 'listen', 'quantize', 'edit', 'listen2', 'line', 'levels', 'remove'] as const;
export type ComposeStep = (typeof COMPOSE_STEPS)[number];
export const PHASE_STEPS = { 1: STEPS, 2: PARAM_STEPS, 3: TONAL_STEPS, 4: COMPOSE_STEPS } as const;
export type Step = (typeof STEPS)[number] | (typeof PARAM_STEPS)[number] | (typeof TONAL_STEPS)[number] | ComposeStep;

export interface Progress {
  level: Level;
  phase: Phase;
  /** Index of the current step; the length of the phase = phase finished. */
  step: number;
  /** Highest phase finished: what it taught stays on screen. */
  unlocked: number;
  /** Phase finished and the player chose to play: the guide is closed. */
  playing?: boolean;
}

const KEY = 'sona-guide-v9';

export const stepsOf = (p: Progress): readonly Step[] => PHASE_STEPS[p.phase];

const at = (p: Progress, step: number): Progress => ({
  ...p,
  step,
  unlocked: step >= stepsOf(p).length ? Math.max(p.unlocked, p.phase) : p.unlocked,
});

/** Moves on only when what the player did is the current step. */
export const complete = (p: Progress, done: Step): Progress =>
  p.level === 1 && stepsOf(p)[p.step] === done ? at(p, p.step + 1) : p;

export const skip = (p: Progress): Progress => at(p, Math.min(stepsOf(p).length, p.step + 1));

export const back = (p: Progress): Progress => ({ ...p, step: Math.max(0, p.step - 1) });

export const startPhase = (p: Progress, phase: Phase): Progress => ({ ...p, level: 1, phase, step: 0, playing: false });

export function loadProgress(): Progress {
  const fresh: Progress = { level: 'welcome', phase: 1, step: 0, unlocked: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved) return fresh;
    const phase: Phase = saved.phase === 2 || saved.phase === 3 || saved.phase === 4 ? saved.phase : 1;
    const length = PHASE_STEPS[phase].length;
    const step = Number.isInteger(saved.step) ? Math.max(0, Math.min(length, saved.step)) : 0;
    const unlocked = Number.isInteger(saved.unlocked) ? saved.unlocked : phase === 1 && step === length ? 1 : 0;
    return {
      // who had already pressed "Have fun" gets the full app too
      level: saved.playing === true ? 'all' : saved.level === 'all' || saved.level === 1 ? saved.level : 'welcome',
      phase,
      step,
      unlocked,
      playing: saved.playing === true,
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
