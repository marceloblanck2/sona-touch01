// Scenes: one tap to a starting point with a sound character. Pick one, then change anything.
// The panel can be hidden, and the loaded scene shows its recipe: the settings it applied,
// written with the names the control panel uses.

import { useTr } from '../../i18n';
import React from 'react';
import { ChevronDown } from 'lucide-react';
import { SCENES, Scene, sceneRecipe } from '../../presets/scenes';
import { HSLColor } from '../../utils/colorUtils';

interface ScenePanelProps {
  onLoad: (scene: Scene) => void;
  color: HSLColor;
  open: boolean;
  onToggle: () => void;
  /** The scene that was loaded and has not been changed since. */
  activeScene: Scene | null;
  /** The last scene loaded, even if it was changed afterwards. Used for the collapsed title. */
  lastScene: Scene | null;
  /** Guide: a bigger title, one line on what scenes are, and no recipe. */
  guided?: boolean;
  /** Guide step: only this scene can be tapped, and it blinks where it lives. */
  only?: string;
  /** Guide step: every scene but this one can be tapped. */
  except?: string;
}

export const ScenePanel: React.FC<ScenePanelProps> = ({
  onLoad,
  color,
  open,
  onToggle,
  activeScene,
  lastScene,
  guided,
  only,
  except,
}) => {
  const tr = useTr();
  return (
  <div className="space-y-2">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
    >
      <span className={guided ? 'text-sm font-semibold uppercase tracking-[0.14em] text-foreground' : 'text-[10px] uppercase tracking-[0.18em] text-muted-foreground'}>
        {tr('Scenes')}
        {!open && lastScene && (
          <span className="ml-2 normal-case tracking-normal text-muted-foreground/70">
            {lastScene.name}
            {activeScene ? '' : tr(' (changed)')}
          </span>
        )}
      </span>
      <span className="flex items-center gap-1 text-[10px] text-muted-foreground/80">
        {tr(open ? 'Hide' : 'Show')}
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </span>
    </button>

    {open && (
      <>
        {guided && <p className="text-xs text-muted-foreground">{tr('Ready-made sounds, each with its own colour and effect.')}</p>}
        <div className="grid grid-cols-2 gap-2">
          {SCENES.map((scene) => {
            const active = activeScene?.id === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => onLoad(scene)}
                disabled={(!!only && only !== scene.id) || except === scene.id}
                aria-pressed={active}
                className={`min-h-[52px] rounded-lg px-3 py-2 text-left transition-colors hover:brightness-125 active:brightness-150 ${except === scene.id ? 'opacity-30' : !only ? '' : only === scene.id ? 'ring-4 ring-foreground animate-pulse' : 'opacity-30'}`}
                style={{
                  background: active ? 'hsl(220 15% 15%)' : 'hsl(220 15% 11%)',
                  border: `1px solid hsl(${scene.color.h} ${scene.color.s}% ${scene.color.l}% / ${active ? 0.55 : 0.12})`,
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
                  {tr(scene.blurb)}
                </span>
              </button>
            );
          })}
        </div>

        {guided ? null : activeScene ? (
          <div
            className="rounded-lg px-3 py-2.5"
            style={{
              background: 'hsl(220 15% 9%)',
              border: `1px solid hsl(${activeScene.color.h} ${activeScene.color.s}% ${activeScene.color.l}% / 0.25)`,
            }}
          >
            <div className="mb-1 text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
              {tr('How {name} is set', { name: activeScene.name })}
            </div>
            <ul className="space-y-0.5 text-[11px] leading-snug text-foreground/85">
              {sceneRecipe(activeScene, tr).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-[10px] text-muted-foreground/70">
            {tr('Starting points. Pick one to see how it is set, then change anything.')}
          </p>
        )}
      </>
    )}
  </div>
  );
};
