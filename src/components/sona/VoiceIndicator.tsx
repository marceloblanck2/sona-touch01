// SØNA Pad v2 - Voice Count Indicator (small counter, e.g. 2/10)

import React from 'react';
import { MAX_VOICES } from '../../utils/constants';
import { HSLColor } from '../../utils/colorUtils';

interface VoiceIndicatorProps {
  activeVoices: number;
  color: HSLColor;
}

export const VoiceIndicator: React.FC<VoiceIndicatorProps> = ({ activeVoices, color }) => (
  <span
    className="text-[11px] font-mono tabular-nums"
    title="Active voices"
    style={{
      color:
        activeVoices > 0 ? `hsl(${color.h} ${color.s}% ${color.l}%)` : 'hsl(220 10% 45%)',
    }}
  >
    {activeVoices}/{MAX_VOICES}
  </span>
);
