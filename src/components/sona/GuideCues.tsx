// Level 1: where to touch, drawn over the pad.

import React from 'react';
import type { Step } from '../../levels/levels';

const dot = 'absolute h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-foreground/70 animate-pulse';

export const PadCue: React.FC<{ step: Step }> = ({ step }) => (
  <div className="pointer-events-none absolute inset-4 z-10" aria-hidden>
    {(step === 'finger' || step === 'up') && <span className={dot} style={{ left: '50%', top: '50%' }} />}
    {step === 'twoFingers' && (
      <>
        {/* one higher, one lower, so the two notes differ */}
        <span className={dot} style={{ left: '30%', top: '30%' }} />
        <span className={dot} style={{ left: '70%', top: '70%' }} />
      </>
    )}
  </div>
);
