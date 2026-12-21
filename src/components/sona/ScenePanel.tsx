// Scenes: one tap to a starting point with a sound character. Pick one, then change anything.

import React from 'react';
import { SCENES, Scene } from '../../presets/scenes';
import { HSLColor } from '../../utils/colorUtils';

interface ScenePanelProps {
  onLoad: (scene: Scene) => void;
  color: HSLColor;
}

export const ScenePanel: React.FC<ScenePanelProps> = ({ onLoad, color }) => (
  <div className="space-y-2">
    <label className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Scenes</label>
    <div className="grid grid-cols-2 gap-2">
      {SCENES.map((scene) => (
        <button
          key={scene.id}
          type="button"
          onClick={() => onLoad(scene)}
          className="min-h-[52px] rounded-lg px-3 py-2 text-left transition-colors hover:brightness-125 active:brightness-150"
          style={{
            background: 'hsl(220 15% 11%)',
            border: `1px solid hsl(${color.h} ${color.s}% ${color.l}% / 0.12)`,
          }}
        >
          <span className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: `hsl(${scene.color.h} ${scene.color.s}% ${scene.color.l}%)` }}
            />
            <span className="text-sm font-medium text-foreground truncate">{scene.name}</span>
          </span>
          <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground/75">
            {scene.blurb}
          </span>
        </button>
      ))}
    </div>
    <p className="text-[10px] text-muted-foreground/70">
      Starting points. Pick one, then change anything.
    </p>
  </div>
);
