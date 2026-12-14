// Regression test for the Grid/Flow mode.
// Background: loading a preset (applySettings) updated the mode shown on screen
// but never told the audio engine, so the engine kept running Grid.
// This test fails on main at 649fd7c.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createElement } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useAudioEngine } from './useAudioEngine';
import { audioEngine } from '../audio/AudioEngine';

type Hook = ReturnType<typeof useAudioEngine>;

function mountHook(): { get: () => Hook; unmount: () => void } {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  let current: Hook | null = null;
  const Probe = () => {
    current = useAudioEngine();
    return null;
  };
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() => {
    root.render(createElement(Probe));
  });
  return {
    get: () => current as unknown as Hook,
    unmount: () => act(() => root.unmount()),
  };
}

const engineMode = () => (audioEngine as unknown as { gridMode: string }).gridMode;

describe('Grid/Flow mode', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('loading settings with Flow puts the engine in Flow', () => {
    const hook = mountHook();
    act(() => {
      hook.get().applySettings({
        mappingX: 'pan',
        mappingY: 'frequency',
        mode: 'flow',
        color: { h: 210, s: 60, l: 55 },
      });
    });
    expect(hook.get().gridMode).toBe('flow');
    expect(engineMode()).toBe('flow');

    act(() => {
      hook.get().applySettings({
        mappingX: 'pan',
        mappingY: 'frequency',
        mode: 'grid',
        color: { h: 210, s: 60, l: 55 },
      });
    });
    expect(hook.get().gridMode).toBe('grid');
    expect(engineMode()).toBe('grid');
    hook.unmount();
  });

  it('choosing a mode on screen keeps screen and engine in step', () => {
    const hook = mountHook();
    act(() => hook.get().updateGridMode('flow'));
    expect(hook.get().gridMode).toBe('flow');
    expect(engineMode()).toBe('flow');
    hook.unmount();
  });
});
