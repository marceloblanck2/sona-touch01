import React, { useCallback, useState, useEffect, useRef } from 'react';
import { useTr } from '../../i18n';
import { useAudioEngine } from '../../hooks/useAudioEngine';
import { Header } from './Header';
import { XYPad } from './XYPad';
import { ControlPanel, TimbreSection, TIMBRE_LABELS } from './ControlPanel';
import { PresetPanel } from './PresetPanel';

// The Visual presets only change color, size and trail now. Hidden until they become scenes.
const SHOW_VISUAL_PRESETS = false;
import { Preset } from '../../presets/PresetManager';
import { LockButton } from './LockButton';
import { StopButton } from './StopButton';
import { LoopButton, LoopPanel, TempoControl } from './LoopPanel';
import { LoopEditor } from './LoopEditor';
import { Looper, BPM } from '../../loop/looper';
import { ScenePanel } from './ScenePanel';
import { sceneMatches, type Scene } from '../../presets/scenes';
import { VoiceIndicator } from './VoiceIndicator';
import { TonalFieldSelector } from './TonalFieldSelector';
import { TonalField, buildTonalField, SCALE_CHOICES, buildScaleZoneFields, buildScaleZoneFieldsFromKeys } from '../../audio/scales/MUSICAL_PRESETS';
import { Maximize2, SlidersHorizontal } from 'lucide-react';
import { DebugOverlay } from '../DebugOverlay';
import { audioEngine, AudioEngine } from '../../audio/AudioEngine';
import { ECHO } from '../../utils/constants';

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const glowToVolume = (size: number) => {
  const normalized = (size - 0.3) / (3 - 0.3);
  return Math.max(0.15, Math.min(1, 0.2 + normalized * 0.8));
};

// Short names so four zone labels fit side by side on a phone.
const SHORT_SCALE_LABELS: Record<string, string> = {
  major: 'Major',
  natural_minor: 'Minor',
  harmonic_minor: 'Harm. minor',
  major_pentatonic: 'Penta',
  minor_pentatonic: 'Penta',
  whole_tone: 'Whole',
  chromatic_steps: 'Chromatic',
};

export const SonaPad: React.FC = () => {
  const tr = useTr();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [trailDuration, setTrailDuration] = useState(3);
  const [glowSize, setGlowSize] = useState(0.75);
  const [isLandscape, setIsLandscape] = useState(false);
  const [echoTime, setEchoTime] = useState<number>(ECHO.DIVISION_DEFAULT); // in beats
  const [tempo, setTempo] = useState<number>(BPM.DEFAULT);
  const [scenesOpen, setScenesOpen] = useState(true);
  const [lastScene, setLastScene] = useState<Scene | null>(null);

  useEffect(() => {
    const check = () => setIsLandscape(window.innerWidth > window.innerHeight);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const {
    isInitialized,
    activeVoices,
    mappings,
    tonalAxis,
    expressionMode,
    color,
    masterVolume,
    initialize,
    updateMapping,
    updateTonalAxis,
    updateExpressionMode,
    updateColor,
    updateVolume,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    applySettings,
    stopAllSound,
    lockedNote,
    toggleNoteLock,
    timbres,
    updateTimbres,
    getVoiceColor,
    tonalField,
    updateTonalField,
    scaleZones,
    updateScaleZones,
    getTouchBand,
    hueRange,
    noteMarkers,
    getResolvedState,
  } = useAudioEngine();

  // Compose mode: a loop of recorded gestures
  const [composing, setComposing] = useState(false);
  const [looper] = useState(() => new Looper(audioEngine));
  looper.onTempo = setTempo;
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => looper.tick(), 15);
    return () => {
      clearInterval(timer);
      looper.stop();
    };
  }, [looper]);

  const watchLoop = useCallback((watch: Parameters<Looper['watch']>[0]) => looper.watch(watch), [looper]);

  const pressLoop = useCallback(() => {
    initialize(); // the first tap may be this button: audio has to start here (iOS)
    audioEngine.ensureResumed();
    looper.press();
  }, [initialize, looper]);

  const padTouchStart = useCallback((id: number, x: number, y: number) => {
    handleTouchStart(id, x, y);
    looper.record('down', id, x, y);
  }, [handleTouchStart, looper]);
  const padTouchMove = useCallback((id: number, x: number, y: number) => {
    handleTouchMove(id, x, y);
    looper.record('move', id, x, y);
  }, [handleTouchMove, looper]);
  const padTouchEnd = useCallback((id: number) => {
    looper.record('up', id);
    return handleTouchEnd(id);
  }, [handleTouchEnd, looper]);

  const stopEverything = useCallback(() => {
    looper.stop();
    stopAllSound();
  }, [looper, stopAllSound]);

  useEffect(() => {
    applySettings({
      mappingX: 'pan',
      mappingY: 'frequency',
      color: { h: 210, s: 60, l: 55 },
    });

    setGlowSize(0.75);
    setTrailDuration(3);
    updateVolume(0.5); // starts at half; the Size control drives the volume afterwards
  }, [applySettings, updateVolume]);

  useEffect(() => {
    audioEngine.setEchoTime((echoTime * 60) / tempo); // the echo follows the tempo
  }, [echoTime, tempo]);

  // The reverb is as long as the trail: short trail, short room; long trail, long room
  // Trail Off turns the reverb off too (no tail at all); any other value sets the room size
  useEffect(() => {
    audioEngine.setReverbEnabled(trailDuration > 0);
    if (trailDuration > 0) audioEngine.setReverbSize(AudioEngine.reverbSizeForTrail(trailDuration));
  }, [trailDuration]);

  // Space bar: the loop button in Compose, otherwise locks and releases the note
  useEffect(() => {
    const isSpaceOutsideFields = (e: KeyboardEvent) =>
      e.code === 'Space' &&
      !(e.target instanceof HTMLElement && e.target.closest('input, textarea, select'));

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isSpaceOutsideFields(e)) return;
      e.preventDefault(); // no page scroll, no click on a focused button
      if (e.repeat) return;
      if (composing) pressLoop();
      else toggleNoteLock();
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (isSpaceOutsideFields(e)) e.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [toggleNoteLock, composing, pressLoop]);

  const handleLoadPreset = useCallback((preset: Preset) => {
    // Presets are looks (color, size, trail). They no longer touch the mapping,
    // which belongs to the mode.
    applySettings({
      mappingX: mappings.x,
      mappingY: mappings.y,
      color: preset.color,
    });

    if (preset.behavior) {
      setGlowSize(preset.behavior.glowSize);
      setTrailDuration(preset.behavior.trailDuration);
      updateVolume(glowToVolume(preset.behavior.glowSize));
    }
  }, [applySettings, updateVolume, mappings.x, mappings.y]);

  // Tonal = a scale field is active; Livre = no field (free glissando, free mapping).
  const isTonal = !!tonalField && tonalField.id !== 'tonal-free';

  // The loaded scene counts as active only while the pad still has exactly its settings.
  const scaleZonedNow = scaleZones.length > 1;
  const activeScene =
    lastScene &&
    sceneMatches(lastScene, {
      tonal: isTonal || scaleZonedNow,
      rootPc: scaleZonedNow ? scaleZones[0].rootMidi % 12 : tonalField ? tonalField.rootMidi % 12 : null,
      scaleKey: !scaleZonedNow && isTonal && tonalField ? tonalField.scaleKey : null,
      zoneScales: scaleZonedNow ? scaleZones.map((f) => f.scaleKey) : [],
      timbres,
      tonalAxis,
      glowSize,
      trailDuration,
      echoTime,
      color,
    })
      ? lastScene
      : null;
  const lastTonalField = useRef<TonalField>(buildTonalField(2, 'harmonic_minor')); // Ré menor harmônica
  useEffect(() => {
    if (tonalField && tonalField.id !== 'tonal-free') lastTonalField.current = tonalField;
  }, [tonalField]);
  const handleModeChange = useCallback(
    (mode: 'tonal' | 'free') => updateTonalField(mode === 'tonal' ? lastTonalField.current : null),
    [updateTonalField]
  );

  // A scene sets everything that gives a sound its character. The volume stays as the player set it.
  const handleLoadScene = useCallback(
    (scene: Scene) => {
      setLastScene(scene);
      applySettings({ mappingX: 'pan', mappingY: 'frequency', color: scene.color });
      updateTimbres(scene.timbres);
      if (scene.mode === 'free') {
        updateTonalField(null);
      } else if (scene.zoneScales) {
        updateScaleZones(buildScaleZoneFieldsFromKeys(scene.rootPc ?? 2, scene.zoneScales));
      } else if (scene.zones) {
        updateScaleZones(buildScaleZoneFields(scene.rootPc ?? 2, scene.zones));
      } else {
        updateTonalField(buildTonalField(scene.rootPc ?? 2, scene.scaleKey ?? 'major'));
      }
      updateTonalAxis(scene.tonalAxis ?? 'y');
      setGlowSize(scene.glowSize);
      setTrailDuration(scene.trailDuration);
      setEchoTime(scene.echoTime);
    },
    [applySettings, updateTimbres, updateTonalField, updateScaleZones, updateTonalAxis]
  );

  const handleAdjustGlow = useCallback((delta: number) => {
    setGlowSize((prev) => {
      const next = clamp(prev + delta * 0.15, 0.3, 3);
      updateVolume(glowToVolume(next));
      return next;
    });
  }, [updateVolume]);

  const handleAdjustTrail = useCallback((delta: number) => {
    setTrailDuration((prev) => clamp(prev + delta * 0.35, 0.5, 8));
  }, []);

  const handleAdjustVolume = useCallback((delta: number) => {
    const next = clamp(masterVolume + delta * 0.08, 0, 1);
    updateVolume(next);
  }, [masterVolume, updateVolume]);

  const scaleZoned = scaleZones.length > 1;
  const zoned = timbres.length > 1 || scaleZoned;
  const zoneLabels = scaleZoned
    ? scaleZones.map((f) => tr(SHORT_SCALE_LABELS[f.scaleKey] ?? SCALE_CHOICES.find((c) => c.key === f.scaleKey)?.label ?? f.scaleKey))
    : zoned
    ? timbres.map((t) => TIMBRE_LABELS[t as keyof typeof TIMBRE_LABELS] ?? t)
    : undefined;

  const frequencyAxis = zoned
    ? 'y'
    : tonalField
    ? tonalAxis
    : mappings.x === 'frequency'
      ? 'x'
      : mappings.y === 'frequency'
        ? 'y'
        : 'x';

  if (isFullscreen) {
    const fullscreenBg = `
      radial-gradient(ellipse at 50% 50%, hsl(${color.h} ${color.s}% ${color.l}% / 0.08) 0%, transparent 60%),
      hsl(220 20% 6%)
    `;

    return (
      <div
        className="fixed inset-0 z-50 overflow-hidden"
        style={{
          background: fullscreenBg,
          height: '100svh',
          maxHeight: '100svh',
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'calc(env(safe-area-inset-bottom) + 58px)',
          paddingLeft: 'env(safe-area-inset-left)',
          paddingRight: 'env(safe-area-inset-right)',
        }}
      >
        <DebugOverlay />

        <div className="relative h-full w-full p-1">
          <XYPad
            color={color}
            trailDuration={trailDuration}
            glowSize={glowSize}
            getVoiceColor={getVoiceColor}
            getResolvedState={getResolvedState}
            getTouchBand={getTouchBand}
            hueRange={hueRange}
            noteMarkers={noteMarkers}
            frequencyAxis={frequencyAxis}
            zones={zoneLabels}
            onTouchStart={padTouchStart}
            onTouchMove={padTouchMove}
            onTouchEnd={padTouchEnd}
            onInteractionStart={initialize}
            watchLoop={watchLoop}
            isFullscreen={true}
            onAdjustGlow={handleAdjustGlow}
            onAdjustTrail={handleAdjustTrail}
            onAdjustVolume={handleAdjustVolume}
          />

          <div
            className={`absolute z-30 flex items-center gap-2 ${
              isLandscape ? 'top-3 left-3' : 'top-3 right-3'
            }`}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsFullscreen(false);
              }}
              className="flex items-center gap-2 px-4 py-2 [@media(pointer:coarse)]:min-h-11 rounded-lg border text-sm font-medium touch-manipulation"
              style={{
                color: `hsl(${color.h} ${color.s}% ${color.l}%)`,
                borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.25)`,
                background: 'hsl(220 15% 12% / 0.9)',
              }}
              title={tr('Controls')}
              aria-label="Back to controls"
            >
              <SlidersHorizontal size={14} />
              <span>{tr('Controls')}</span>
            </button>
            {composing
              ? <LoopButton looper={looper} onPress={pressLoop} />
              : <LockButton lockedNote={lockedNote} onToggle={toggleNoteLock} color={color} />}
            <StopButton
              onStop={stopEverything}
              color={color}
              activeVoices={lockedNote ? activeVoices + 1 : activeVoices}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen w-full px-4 py-4 md:px-8 md:py-6"
      style={{
        background: `
          radial-gradient(ellipse at 30% 20%, hsl(${color.h} ${color.s}% ${color.l}% / 0.05) 0%, transparent 50%),
          radial-gradient(ellipse at 70% 80%, hsl(${(color.h + 180) % 360} 30% 30% / 0.05) 0%, transparent 50%),
          hsl(220 20% 6%)
        `,
      }}
    >
      <div className="max-w-7xl mx-auto">
        <DebugOverlay />

        <Header color={color} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex gap-1 p-1 rounded-lg w-fit" role="tablist" style={{ background: 'hsl(220 15% 12%)' }}>
              {([['Play', false], ['Compose', true]] as const).map(([name, value]) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={composing === value}
                  onClick={() => {
                    if (!value) looper.stop(); // leaving Compose: the loop is kept, but silent
                    setComposing(value);
                    setEditing(false);
                  }}
                  className={`px-5 min-h-10 rounded-md text-sm font-medium ${composing === value ? 'bg-background text-foreground' : 'text-muted-foreground'}`}
                >
                  {tr(name)}
                </button>
              ))}
            </div>
            {composing && editing ? (
              <div className="sona-panel p-3">
                <LoopEditor looper={looper} color={color} onPress={pressLoop} onDone={() => setEditing(false)} />
              </div>
            ) : (
              <div
                className="sona-panel p-4 relative"
                style={{
                  borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.15)`,
                }}
              >
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsFullscreen(true);
                  }}
                  aria-label="Enter fullscreen"
                  className="absolute top-2 right-2 z-20 flex min-h-9 min-w-9 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-background/40 hover:bg-background/60 transition-colors backdrop-blur-sm touch-manipulation"
                  style={{ color: `hsl(${color.h} ${color.s}% ${color.l}%)` }}
                  title={tr('Fullscreen')}
                >
                  <Maximize2 className="w-4 h-4" />
                  <span className="text-xs font-medium hidden sm:inline">{tr('Fullscreen')}</span>
                </button>

                <XYPad
                  color={color}
                  trailDuration={trailDuration}
                  glowSize={glowSize}
                  getVoiceColor={getVoiceColor}
                  getResolvedState={getResolvedState}
                  getTouchBand={getTouchBand}
                  hueRange={hueRange}
                  noteMarkers={noteMarkers}
                  frequencyAxis={frequencyAxis}
                  zones={zoneLabels}
                  onTouchStart={padTouchStart}
                  onTouchMove={padTouchMove}
                  onTouchEnd={padTouchEnd}
                  onInteractionStart={initialize}
                  watchLoop={watchLoop}
                  onAdjustGlow={handleAdjustGlow}
                  onAdjustTrail={handleAdjustTrail}
                  onAdjustVolume={handleAdjustVolume}
                />
              </div>
            )}

            {composing && !editing && <LoopPanel looper={looper} onPress={pressLoop} onEdit={() => { looper.stop(); setEditing(true); }} color={color} />}

            {/* Hold, Stop and the voice counter sit right under the pad */}
            <div className="flex items-center justify-between gap-4 px-1">
              <LockButton lockedNote={lockedNote} onToggle={toggleNoteLock} color={color} />
              <StopButton
                onStop={stopEverything}
                color={color}
                activeVoices={lockedNote ? activeVoices + 1 : activeVoices}
              />
              <VoiceIndicator activeVoices={activeVoices} color={color} />
            </div>
          </div>

          <div className="lg:col-span-4 space-y-6">
            <div
              className="sona-panel p-5"
              style={{
                borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.1)`,
              }}
            >
              {/* timbres first: the basic sounds, then the scenes made with them */}
              <TimbreSection timbres={timbres} onTimbresChange={updateTimbres} color={color} scaleZoned={scaleZoned} />
              <div className="my-5 h-px bg-border/30" />
              <ScenePanel
                onLoad={handleLoadScene}
                color={color}
                open={scenesOpen}
                onToggle={() => setScenesOpen((o) => !o)}
                activeScene={activeScene}
                lastScene={lastScene}
              />
              <div className="my-5 h-px bg-border/30" />
              <ControlPanel
                timbres={timbres}
                onTimbresChange={updateTimbres}
                mappingX={mappings.x}
                mappingY={mappings.y}
                tonalAxis={tonalAxis}
                expressionMode={expressionMode}
                color={color}
                volume={masterVolume}
                trailDuration={trailDuration}
                glowSize={glowSize}
                onMappingXChange={(v) => updateMapping('x', v)}
                onMappingYChange={(v) => updateMapping('y', v)}
                onTonalAxisChange={updateTonalAxis}
                onExpressionModeChange={updateExpressionMode}
                onColorChange={updateColor}
                onVolumeChange={updateVolume}
                onTrailDurationChange={setTrailDuration}
                onGlowSizeChange={setGlowSize}
                echoTime={echoTime}
                tempo={tempo}
                tempoControl={<TempoControl looper={looper} />}
                onEchoTimeChange={setEchoTime}
                isTonal={isTonal}
                onModeChange={handleModeChange}
                scaleZoned={scaleZoned}
                fieldSelector={
                  <TonalFieldSelector
                    currentField={tonalField}
                    onSelect={updateTonalField}
                    scaleZones={scaleZones}
                    onScaleZones={updateScaleZones}
                    accentColor={color}
                  />
                }
              />
            </div>

            {SHOW_VISUAL_PRESETS && (
            <div
              className="sona-panel p-5"
              style={{
                borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.1)`,
              }}
            >
              <PresetPanel
                currentSettings={{
                  mappingX: mappings.x,
                  mappingY: mappings.y,
                  color,
                }}
                onLoadPreset={handleLoadPreset}
                accentColor={color}
              />
            </div>
            )}
          </div>
        </div>

        <footer className="mt-8 pt-4 border-t border-border/50">
          <div className="flex flex-wrap items-center justify-end gap-4 text-xs text-muted-foreground">
            <p className="opacity-60">
              {tr('Multitouch • Synesthesia • Gesture • Sound • Color')}
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
};
