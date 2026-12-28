// Level 1: where to touch, drawn over the pad, and the one button a step needs.

import React from 'react';
import type { Step } from '../../levels/levels';

const dot = 'absolute h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-foreground/70 animate-pulse';

export const PadCue: React.FC<{ step: Step }> = ({ step }) => (
  <div className="pointer-events-none absolute inset-4 z-10" aria-hidden>
    {step === 'finger' && <span className={dot} style={{ left: '50%', top: '50%' }} />}
    {step === 'up' && (
      <span className="absolute inset-0 flex items-center justify-center text-8xl text-foreground/70 animate-bounce">↑</span>
    )}
    {step === 'twoFingers' && (
      <>
        <span className={dot} style={{ left: '30%', top: '50%' }} />
        <span className={dot} style={{ left: '70%', top: '50%' }} />
      </>
    )}
    {step === 'both' && (
      <>
        <span className={dot} style={{ left: '25%', top: '50%' }} />
        <span className={dot} style={{ left: '75%', top: '50%' }} />
      </>
    )}
    {(step === 'left' || step === 'right') && (
      <span
        className={`absolute inset-y-0 w-1/2 rounded-lg border-4 border-foreground/70 bg-foreground/10 animate-pulse ${step === 'left' ? 'left-0' : 'right-0'}`}
      />
    )}
  </div>
);

export const CueButton: React.FC<{ label: string; color: string; onPress: () => void }> = ({ label, color, onPress }) => (
  <button
    type="button"
    onClick={onPress}
    className="mt-2 min-h-14 w-full rounded-lg text-lg font-semibold text-foreground ring-4 animate-pulse touch-manipulation"
    style={{ background: `${color.replace(')', ' / 0.35)')}`, ['--tw-ring-color' as string]: color }}
  >
    {label}
  </button>
);
