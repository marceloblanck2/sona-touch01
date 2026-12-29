// The "?" button: a short sheet on how to play. Five or six lines, not a manual.

import { useTr } from '../../i18n';
import React from 'react';
import { HelpCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog';
import { HSLColor } from '../../utils/colorUtils';

const LINES: { title: string; text: string }[] = [
  { title: 'Touch and drag', text: 'Where you touch sets the note, and the light follows your finger. Use more fingers to play together.' },
  { title: 'Quick tap', text: 'A short tap repeats as an echo. Echo Time sets the gap as a note value of the tempo.' },
  { title: 'Free or Tonal', text: 'Free glides through every pitch. Tonal snaps to a scale: pick a Key and a Mood, Major or Minor.' },
  { title: 'Split the pad in 4 scales', text: 'In Tonal, four scales sit side by side. Where a touch starts picks its scale, then drag freely across the pad.' },
  { title: 'Timbres', text: 'Pick one timbre for the whole pad, or select two or more to split the pad into timbre zones.' },
  { title: 'Hold and Stop', text: 'Hold keeps up to three notes sounding, one per button (Space bar on a keyboard). Stop silences everything.' },
  { title: 'Scenes', text: 'One tap to a starting point with its own sound. Pick one, then change anything.' },
];

export const HelpDialog: React.FC<{ color: HSLColor }> = ({ color }) => {
  const tr = useTr();
  return (
  <Dialog>
    <DialogTrigger asChild>
      <button
        type="button"
        aria-label={tr('How it works')}
        className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-xs transition-colors hover:brightness-125"
        style={{
          color: `hsl(${color.h} ${color.s}% ${Math.min(color.l + 15, 85)}%)`,
          background: 'hsl(220 15% 12%)',
          border: `1px solid hsl(${color.h} ${color.s}% ${color.l}% / 0.3)`,
        }}
      >
        <HelpCircle size={16} />
        <span className="hidden sm:inline">{tr('How it works')}</span>
      </button>
    </DialogTrigger>
    <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{tr('How it works')}</DialogTitle>
        <DialogDescription>{tr('Touch, color, sound. A few things to try.')}</DialogDescription>
      </DialogHeader>
      <dl className="space-y-3">
        {LINES.map((line) => (
          <div key={line.title}>
            <dt className="text-sm font-medium text-foreground">{tr(line.title)}</dt>
            <dd className="text-sm leading-snug text-muted-foreground">{tr(line.text)}</dd>
          </div>
        ))}
      </dl>
    </DialogContent>
  </Dialog>
  );
};
