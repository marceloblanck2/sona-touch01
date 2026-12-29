import { describe, expect, it } from 'vitest';
import { back, COMPOSE_STEPS, complete, PARAM_STEPS, skip, startPhase, STEPS, type Progress } from './levels';
import { TEXTS } from './texts';
import { SCENES } from '../presets/scenes';

const start: Progress = { level: 1, phase: 1, step: 0, unlocked: 0 };

describe('guide progression', () => {
  it('advances only on the current step', () => {
    expect(complete(start, 'pulse')).toBe(start);
    expect(complete(start, 'finger').step).toBe(1);
  });
  it('does nothing once everything is unlocked', () => {
    const all: Progress = { ...start, level: 'all' };
    expect(complete(all, 'finger')).toBe(all);
  });
  it('skip stops at the end', () => {
    let p = start;
    for (let i = 0; i < 20; i++) p = skip(p);
    expect(p.step).toBe(STEPS.length);
  });
  it('goes back one step, never before the first', () => {
    expect(back({ ...start, step: 3 }).step).toBe(2);
    expect(back(start).step).toBe(0);
  });
  it('teaches Compose as phase 4, starting with the tempo', () => {
    let p = startPhase(start, 4);
    expect(COMPOSE_STEPS[0]).toBe('tempo');
    for (const step of COMPOSE_STEPS) p = complete(p, step);
    expect(p.unlocked).toBe(4);
    for (const step of COMPOSE_STEPS) {
      expect(TEXTS.pt.steps[step]).toBeTruthy();
      expect(TEXTS.en.steps[step]).toBeTruthy();
    }
  });
  it('explains every scene in both languages', () => {
    for (const scene of SCENES) {
      expect(TEXTS.pt.about[scene.id]).toBeTruthy();
      expect(TEXTS.en.about[scene.id]).toBeTruthy();
    }
  });
  it('unlocks a phase when it is finished, and keeps it', () => {
    let p = startPhase(start, 2);
    for (const step of PARAM_STEPS) p = complete(p, step);
    expect(p.unlocked).toBe(2);
    expect(startPhase(p, 1).unlocked).toBe(2);
  });

});
