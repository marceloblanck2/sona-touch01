import { describe, expect, it } from 'vitest';
import { back, complete, defaultLang, skip, STEPS, type Progress } from './levels';
import { TEXTS } from './texts';
import { SCENES } from '../presets/scenes';

const start: Progress = { level: 1, step: 0, lang: 'pt' };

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
  it('explains every scene in both languages', () => {
    for (const scene of SCENES) {
      expect(TEXTS.pt.about[scene.id]).toBeTruthy();
      expect(TEXTS.en.about[scene.id]).toBeTruthy();
    }
  });
  it('picks the language of the device', () => {
    expect(defaultLang('pt-BR')).toBe('pt');
    expect(defaultLang('de-DE')).toBe('en');
    expect(defaultLang(undefined)).toBe('en');
  });
  it('has a blurb for every scene in both languages', () => {
    for (const scene of SCENES) {
      expect(TEXTS.pt.blurbs[scene.id]).toBeTruthy();
      expect(TEXTS.en.blurbs[scene.id]).toBeTruthy();
    }
  });
});
