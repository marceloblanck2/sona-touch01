import React, { useCallback, useState, useEffect, useRef } from 'react';
import { stepTrail } from '../../utils/trailSteps';
import { setLang, useLang, useTr } from '../../i18n';
import { useAudioEngine } from '../../hooks/useAudioEngine';
import { Header } from './Header';
import { XYPad } from './XYPad';
import { ControlPanel, TimbreSection, TIMBRE_LABELS } from './ControlPanel';
import { PresetPanel } from './PresetPanel';

// The Visual presets only change color, size and trail now. Hidden until they become scenes.
const SHOW_VISUAL_PRESETS = false;
import { Preset } from '../../presets/PresetManager';
import { LockButton } from './LockButton';
import { ColorPicker } from './ColorPicker';
import { useMediaQuery } from '../../hooks/useMediaQuery';

// only controls that fit in one or two lines are copied under the pad
const QUICK_PARAMS = ['volume', 'size', 'trail', 'echo', 'color', 'scales'] as const;
type QuickParam = (typeof QUICK_PARAMS)[number];
import { StopButton } from './StopButton';
import { LoopButton, LoopPanel, TempoControl } from './LoopPanel';
import { LoopEditor } from './LoopEditor';
import { Looper, BPM } from '../../loop/looper';
import { ScenePanel } from './ScenePanel';
import { SCENES, sceneMatches, type Scene } from '../../presets/scenes';
import { VoiceIndicator } from './VoiceIndicator';
import { TonalFieldSelector } from './TonalFieldSelector';
import { TonalField, buildTonalField, SCALE_CHOICES, buildScaleZoneFields, buildScaleZoneFieldsFromKeys } from '../../audio/scales/MUSICAL_PRESETS';
import { Maximize2, SlidersHorizontal } from 'lucide-react';
import { DebugOverlay } from '../DebugOverlay';
import { audioEngine, AudioEngine } from '../../audio/AudioEngine';
import { ECHO } from '../../utils/constants';
import { back, complete, loadProgress, COMPOSE_STEPS, PARAM_STEPS, TONAL_STEPS, saveProgress, skip, startPhase, stepsOf, type Phase, type Step } from '../../levels/levels';
import { TEXTS } from '../../levels/texts';
import { GuideBar } from './GuideBar';
import { PadCue } from './GuideCues';
import { DiscoverMenu, Welcome } from './Discover';
import { TimbrePicker } from './TimbrePicker';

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

// guide steps that are about the timbre buttons
const TIMBRE_STEPS: Step[] = ['air', 'sides', 'more', 'four', 'off'];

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
    lockedNotes,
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
  const held = lockedNotes.filter(Boolean).length;
  const hitOnly = timbres.length === 1 && timbres[0] === 'perc';

  // Level 1 of the guide, or everything ('all')
  const [progress, setProgress] = useState(loadProgress);
  const guided = progress.level !== 'all';
  const lang = useLang();
  const t = TEXTS[lang];
  useEffect(() => saveProgress(progress), [progress]);
  const done = useCallback((step: Step) => setProgress((p) => complete(p, step)), []);
  // The step under way; undefined outside level 1 or once it is finished
  const step: Step | undefined = guided ? stepsOf(progress)[progress.step] : undefined;
  // steps where a control is changed and then heard
  const paramStep = [...PARAM_STEPS, ...TONAL_STEPS].find((s) => s === step);
  const tonalStep = TONAL_STEPS.find((s) => s === step);
  const finished = guided && !step;
  // no touch screen: a mouse has one pointer
  const mouse = typeof navigator !== 'undefined' && navigator.maxTouchPoints === 0;
  const touches = useRef(new Map<number, { x: number; y: number }>()); // touch id -> where it started
  // the drawing on the pad only says where to start: it goes away at the first touch of the step
  const [touched, setTouched] = useState(false);
  const [moment, setMoment] = useState<'start' | 'tap' | 'drag'>('start');
  const moved = useRef(new Set<number>());
  // What was played in this step. Nothing moves on by itself after playing: the guide shows
  // "Next", and the player tries for as long as they like.
  const played = useRef({ two: false, tapped: false, up: false, hits: 0, left: false, right: false, quarters: new Set<number>(), changed: false });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    played.current = { two: false, tapped: false, up: false, hits: 0, left: false, right: false, quarters: new Set(), changed: false };
    setReady(false);
    setTouched(false);
    setMoment('start');
    touches.current.clear();
    moved.current.clear();
  }, [progress.step, progress.phase]);
  const reached = useCallback((s: Step) => {
    if (s === step) setReady(true);
  }, [step]);

  // Full app: a copy of the last control adjusted sits under the pad, to fine-tune without
  // scrolling. It only changes at the next touch on the pad, so nothing moves under the finger.
  const [quick, setQuick] = useState<QuickParam | null>(null);
  const adjusted = useRef<QuickParam | 'none' | null>(null);
  const noteParam = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const id = target.closest('[data-param]')?.getAttribute('data-param');
    const control = target.closest('button, input, select, [role="slider"], [role="option"]');
    if (!id || !control || control.hasAttribute('aria-expanded')) return;
    if (QUICK_PARAMS.includes(id as QuickParam)) adjusted.current = id as QuickParam;
    else if (id === 'scenes') adjusted.current = 'none'; // a scene sets everything anew: the copy goes
  }, []);

  // Wide screens in landscape, full app: the square pad takes the whole height, everything else
  // sits to its right and scrolls on its own.
  const wide = useMediaQuery('(orientation: landscape) and (min-width: 900px) and (min-height: 480px)');
  const split = wide && (!guided || !!progress.playing);

  // the guide teaches Hold: it needs a sound that can be held
  useEffect(() => {
    if (step === 'hold' && hitOnly) updateTimbres(['light']);
  }, [step, hitOnly, updateTimbres]);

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
    if (adjusted.current) setQuick(adjusted.current === 'none' ? null : adjusted.current);
    adjusted.current = null;
    handleTouchStart(id, x, y);
    looper.record('down', id, x, y);
    touches.current.set(id, { x, y });
    setTouched(true);
    const now = played.current;
    // with a mouse, the second sound is a held note plus a new click
    if (touches.current.size > 1 || (mouse && held > 0)) now.two = true;
    now.hits += 1;
    if (x < 0.5) now.left = true;
    else now.right = true;
    now.quarters.add(Math.min(3, Math.floor(x * 4))); // four timbres = four columns
  }, [handleTouchStart, looper, mouse, held]);
  const padTouchMove = useCallback((id: number, x: number, y: number) => {
    handleTouchMove(id, x, y);
    looper.record('move', id, x, y);
    const from = touches.current.get(id);
    if (from && Math.hypot(x - from.x, y - from.y) > 0.2) {
      played.current.up = true; // any direction
      moved.current.add(id);
    }
  }, [handleTouchMove, looper]);
  const padTouchEnd = useCallback((id: number) => {
    looper.record('up', id);
    touches.current.delete(id);
    if (!moved.current.delete(id)) played.current.tapped = true;
    const echoes = handleTouchEnd(id); // only a short, still tap leaves an echo
    // every release counts: a touch whose release never arrives (phones do that) must not block the guide
    const now = played.current;
    // the first step: one touch turns the sound on (phones only allow it when the finger lifts),
    // then it wants both gestures, a tap (it echoes) and a drag (it does not)
    if (step === 'finger') {
      if (moment === 'start') {
        setMoment('tap');
        now.tapped = now.up = false;
      } else if (now.tapped) {
        setMoment('drag');
        if (now.up) reached('finger');
      }
    }
    if (now.two) reached('twoFingers');
    if (now.hits >= 4) reached('drum');
    if (now.left && now.right) reached('sides');
    if (now.quarters.size === 4) reached('four');
    // a parameter step: change the control, then play and hear the difference
    if (now.changed && paramStep && (paramStep !== 'echo' || echoes)) reached(paramStep);
    if (now.changed) reached('scene');
    return echoes;
  }, [handleTouchEnd, looper, reached, paramStep, step, moment]);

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
    audioEngine.setReverbTrail(trailDuration);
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
  const lastTonalField = useRef<TonalField>(buildTonalField(2, 'major')); // Ré maior
  useEffect(() => {
    if (tonalField && tonalField.id !== 'tonal-free') lastTonalField.current = tonalField;
  }, [tonalField]);
  const handleModeChange = useCallback(
    (mode: 'tonal' | 'free') => updateTonalField(mode === 'tonal' ? lastTonalField.current : null),
    [updateTonalField]
  );

  // A scene sets everything that gives a sound its character. The volume stays as the player set it.
  const handleLoadScene = useCallback(
    (picked: Scene) => {
      const scene: Scene = guided ? { ...picked, tonalAxis: 'y' } : picked;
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
    [applySettings, updateTimbres, updateTonalField, updateScaleZones, updateTonalAxis, guided]
  );

  const handleAdjustGlow = useCallback((delta: number) => {
    setGlowSize((prev) => {
      const next = clamp(prev + delta * 0.15, 0.3, 3);
      updateVolume(glowToVolume(next));
      return next;
    });
  }, [updateVolume]);

  const handleAdjustTrail = useCallback((delta: number) => {
    setTrailDuration((prev) => stepTrail(prev, delta > 0 ? 1 : -1));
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

  // Level 1 starts on Glide, shown as selected, so the player knows there are scenes
  useEffect(() => {
    if (guided) handleLoadScene(SCENES[0]);
  }, [guided, handleLoadScene]);

  useEffect(() => {
    const pulse = SCENES.find((s) => s.id === 'pulse')!;
    if (step === 'finger') {
      // Glide has no echo; here it gets one, so a tap and a drag sound different from the start
      handleLoadScene(SCENES[0]);
      setEchoTime(0.5);
    } else if (step === 'twoFingers' || step === 'fullscreen') handleLoadScene(SCENES[0]);
    else if (step === 'drum') handleLoadScene(pulse);
    else if (step === 'size') handleLoadScene(SCENES[0]);
    else if (step === 'air') handleLoadScene(SCENES[0]);
    else if (step === 'echo') {
      // a sound that can echo, and a time long enough that the first + is clearly heard
      handleLoadScene(SCENES[0]);
      setEchoTime(0.5);
    }
    else if (step === 'sides' || step === 'more') updateTimbres(['pure', 'heavy']);
    else if (step === 'four' || step === 'off') updateTimbres(['pure', 'light', 'heavy', 'perc']);
  }, [step, handleLoadScene, updateTimbres]);
  useEffect(() => {
    if (held === 3) done('hold');
  }, [held, done, progress.step]);

  useEffect(() => {
    if (timbres.includes('light') && timbres.includes('perc')) done('more');
  }, [timbres, done, progress.step]);

  // a guide change of a parameter: remember it, so the next touch completes the step
  const tried = <T,>(set: (value: T) => void) => (value: T) => {
    played.current.changed = true;
    set(value);
  };

  // Each tonal step starts from a known sound, so that what it asks for makes a difference
  useEffect(() => {
    if (!tonalStep) return;
    if (tonalStep === 'tonal') {
      handleLoadScene(SCENES[0]);
      // what the Tonal button opens in the guide: major, so Minor is heard when it is taught
      lastTonalField.current = buildTonalField(2, 'major');
      return;
    }
    const last = lastTonalField.current;
    const rootPc = last.rootMidi % 12;
    // mood asks for Minor, so it has to start on Major; the others keep the scale, on one zone
    updateTonalField(tonalStep === 'mood' ? buildTonalField(rootPc, 'major') : last);
    // only when the step starts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tonalStep]);

  // The scene the player tapped, explained in the guide. On a phone, go back up to the pad.
  const [picked, setPicked] = useState<Scene | null>(null);
  const padRef = useRef<HTMLDivElement>(null);
  // at the end of the guide, say "done" first; scene texts come with the next tap
  useEffect(() => setPicked(null), [progress.step]);
  const pickScene = useCallback((scene: Scene) => {
    handleLoadScene(scene);
    if (!guided) return;
    setPicked(scene);
    if (window.innerWidth < 1024) padRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [handleLoadScene, guided]);

  // the guide goes to where a control lives, and comes back to the pad to play
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.innerWidth >= 1024) return;
    if (step === 'pulse' || step === 'scene') panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // the timbres sit right under the pad: both stay on screen, to press and to play
    if (paramStep || TIMBRE_STEPS.includes(step!)) panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    if (step === 'drum') padRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [step]);

  // Compose in the guide: the looper is not React state, so the step is watched
  const composeStep = COMPOSE_STEPS.find((s) => s === step);
  const [hasTake, setHasTake] = useState(false);
  const edited = useRef(false); // the editor was opened and closed in this step
  useEffect(() => {
    if (guided && progress.phase === 4) setComposing(true);
  }, [guided, progress.phase]);
  useEffect(() => {
    if (!composeStep) return;
    edited.current = false;
    setEditing(false);
    // tempo and recording start from an empty loop: a recorded one holds the tempo fixed
    if (composeStep === 'tempo' || composeStep === 'rec') looper.clear();
    const volumes = () => [0, 1, 2, 3].map((i) => looper.getVolume(i)).join();
    const before = { bpm: looper.bpm, volumes: volumes() };
    let listening = 0;
    const timer = setInterval(() => {
      const playing = looper.state === 'playing';
      setHasTake(looper.lineCount > 0);
      listening = playing ? listening + 200 : 0;
      const finished: Partial<Record<Step, boolean>> = {
        tempo: looper.bpm !== before.bpm,
        rec: playing,
        listen: listening >= 5000,
        quantize: looper.grid !== 0,
        edit: edited.current,
        listen2: listening >= 5000,
        line: looper.lineCount >= 2 && looper.dub === 'off',
        levels: volumes() !== before.volumes,
        remove: looper.lineCount === 1,
      };
      if (finished[composeStep]) setReady(true);
    }, 200);
    setHasTake(looper.lineCount > 0);
    return () => clearInterval(timer);
  }, [composeStep, looper]);

  // the buttons of the step stay on screen with the pad
  const loopRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!composeStep || window.innerWidth >= 1024) return;
    const target = composeStep === 'sound' || composeStep === 'line' ? panelRef : loopRef;
    target.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [composeStep]);

  const startGuide = (phase: Phase) => {
    setIsFullscreen(false);
    stopEverything();
    setComposing(phase === 4);
    setEditing(false);
    if (phase === 4) {
      looper.clear();
      looper.setBpm(BPM.DEFAULT);
      while (looper.grid !== 0) looper.cycleGrid();
    }
    // level 1 is always vertical, whatever was set in the full app
    applySettings({ mappingX: 'pan', mappingY: 'frequency', color });
    updateTonalAxis('y');
    handleLoadScene(SCENES[0]);
    setPicked(null);
    setProgress((p) => startPhase(p, phase));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const guideBar = guided && (
    <GuideBar
      progress={progress}
      moment={moment}
      held={held}
      lang={lang}
      onContinue={() => startGuide((progress.phase + 1) as Phase)}
      mouse={mouse}
      ready={ready}
      note={composeStep && !hasTake && !['tempo', 'sound', 'rec'].includes(composeStep) ? t.needRec : undefined}
      onNext={() => setProgress(skip)}
      shown={(step === 'hold' || step === 'stop' || step === 'controls') && !isFullscreen ? 'fullscreen' : step}
      scene={finished && !isFullscreen ? picked ?? undefined : undefined}
      onAgain={() => {
        setIsFullscreen(false);
        stopEverything();
        setPicked(null);
        if (progress.phase === 4) return startGuide(4);
        handleLoadScene(SCENES[0]);
        setProgress((p) => ({ ...p, step: 0, playing: false }));
        if (progress.phase === 1) handleLoadScene(SCENES[0]);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      onBack={() => {
        setIsFullscreen(false);
        setProgress(back);
      }}
      onSkip={() => setProgress(skip)}
      onPlay={() => setProgress((p) => ({ ...p, level: 'all' }))} // having fun is the full app
      onUnlock={() => setProgress((p) => ({ ...p, level: 'all' }))}
    />
  );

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
            hint={!guided ? undefined : step ? '' : mouse ? t.mousePadHint : t.padHint}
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
                done('controls');
                setIsFullscreen(false);
              }}
              className={`flex items-center gap-2 px-4 py-2 [@media(pointer:coarse)]:min-h-11 rounded-lg border text-sm font-medium touch-manipulation ${step === 'controls' ? 'ring-4 ring-foreground animate-pulse' : step ? 'invisible' : ''}`}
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
              {/* the guide shows one at a time, each in its usual place */}
              <span className={step === 'hold' ? 'rounded-lg ring-4 ring-foreground animate-pulse' : step ? 'invisible' : ''}>
              {composing
              ? <LoopButton looper={looper} onPress={pressLoop} />
              : <LockButton lockedNotes={lockedNotes} onToggle={toggleNoteLock} color={color} disabled={hitOnly} />}
              </span>
              <span className={step === 'stop' ? 'rounded-lg ring-4 ring-foreground animate-pulse' : step ? 'invisible' : ''}>
            <StopButton
              onStop={() => {
                stopEverything();
                done('stop');
              }}
              color={color}
              activeVoices={activeVoices + held}
            />
              </span>
          </div>

          {guided && step && (
            <div className="absolute inset-x-3 bottom-3 z-30 mx-auto max-w-md">{guideBar}</div>
          )}
        </div>
      </div>
    );
  }

  const panelProps = {
    timbres: timbres,
    onTimbresChange: updateTimbres,
    mappingX: mappings.x,
    mappingY: mappings.y,
    tonalAxis: tonalAxis,
    expressionMode: expressionMode,
    color: color,
    volume: masterVolume,
    trailDuration: trailDuration,
    glowSize: glowSize,
    onMappingXChange: (v) => updateMapping('x', v),
    onMappingYChange: (v) => updateMapping('y', v),
    onTonalAxisChange: updateTonalAxis,
    onExpressionModeChange: updateExpressionMode,
    onColorChange: tried(updateColor),
    onVolumeChange: tried(updateVolume),
    onTrailDurationChange: tried(setTrailDuration),
    onGlowSizeChange: tried(setGlowSize),
    echoTime: echoTime,
    tempo: tempo,
    tempoControl: <TempoControl looper={looper} />,
    onEchoTimeChange: tried(setEchoTime),
    isTonal: isTonal,
    onModeChange: tried(handleModeChange),
    scaleZoned: scaleZoned,
    fieldSelector: (
      <TonalFieldSelector
        currentField={tonalField}
        onSelect={tried(updateTonalField)}
        scaleZones={scaleZones}
        onScaleZones={tried(updateScaleZones)}
        accentColor={color}
        focus={tonalStep}
      />
    ),
  };

  const header = (
    <Header
      color={color}
      showHelp={!guided}
      menu={
        <DiscoverMenu
          lang={lang}
          onStart={startGuide}
          onSeeAll={guided ? () => setProgress((p) => ({ ...p, level: 'all' })) : undefined}
        />
      }
    />
  );

  const tabs = (
    !guided && <div className="flex gap-1 p-1 rounded-lg w-fit" role="tablist" style={{ background: 'hsl(220 15% 12%)' }}>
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
  );

  const loopPanel = (
    composing && !editing && (
      <div ref={loopRef}>
        <LoopPanel looper={looper} onPress={pressLoop} onEdit={() => { looper.stop(); setEditing(true); }} color={color} guide={composeStep} />
      </div>
    )
  );

  const holdBar = (
    <div className={`flex items-center justify-between gap-4 px-1 ${step ? 'hidden' : ''}`}>
      <LockButton lockedNotes={lockedNotes} onToggle={toggleNoteLock} color={color} disabled={hitOnly} />
      <StopButton
        onStop={stopEverything}
        color={color}
        activeVoices={activeVoices + held}
      />
      <VoiceIndicator activeVoices={activeVoices} color={color} />
    </div>
  );

  return (
    <div
      className={`min-h-screen w-full px-4 py-4 md:px-8 md:py-6 ${''}`}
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

        {!split && header}

        {progress.level === 'welcome' && (
          <Welcome
            lang={lang}
            onLang={setLang}
            onDiscover={() => setProgress((p) => startPhase(p, 1))}
            onKnow={() => setProgress((p) => ({ ...p, level: 'all' }))}
          />
        )}

        {/* phone and tablet: under the title, and stays at the top while the page scrolls */}
        {!split && guided && (
          <div className="sticky top-1 z-40 lg:static">
            {guideBar}
          </div>
        )}

        <div className={split ? 'split' : 'grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6'}>
          <div className={split ? 'split-pad space-y-4' : 'lg:col-span-8 space-y-4'}>
            {!split && tabs}
            {composing && editing ? (
              <div className="sona-panel p-3">
                <LoopEditor looper={looper} color={color} onPress={pressLoop} onDone={() => { edited.current = true; setEditing(false); }} />
              </div>
            ) : (
              <div
                ref={padRef}
                className={`sona-panel p-4 relative ${guided ? `scroll-mt-44 lg:scroll-mt-2 ${progress.playing ? '' : 'guide-pad'}` : ''}`}
                style={{
                  borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.15)`,
                }}
              >
                {step && !touched && <PadCue step={step} />}
                {(!step || ['fullscreen', 'hold', 'stop', 'controls'].includes(step)) && <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    done('fullscreen');
                    setIsFullscreen(true);
                  }}
                  aria-label="Enter fullscreen"
                  className={`${step ? 'ring-4 ring-foreground animate-pulse' : ''} absolute top-2 right-2 z-20 flex min-h-9 min-w-9 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-background/40 hover:bg-background/60 transition-colors backdrop-blur-sm touch-manipulation`}
                  style={{ color: `hsl(${color.h} ${color.s}% ${color.l}%)` }}
                  title={tr('Fullscreen')}
                >
                  <Maximize2 className="w-4 h-4" />
                  <span className="text-xs font-medium hidden sm:inline">{tr('Fullscreen')}</span>
                </button>}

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
                  hint={!guided ? undefined : step ? '' : mouse ? t.mousePadHint : t.padHint}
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

            {!split && loopPanel}

            {!split && holdBar}

            {!split && !guided && quick && (quick !== 'scales' || isTonal) && (quick !== 'color' || !isTonal) && (
              <div className="sona-panel p-4 flex flex-wrap items-start gap-x-8 gap-y-2" data-testid="quick">
                <div className="min-w-0 max-w-full">
                  {quick === 'color' ? <ColorPicker color={color} onChange={updateColor} dots />
                    : quick === 'scales' ? <TonalFieldSelector currentField={tonalField} onSelect={updateTonalField} scaleZones={scaleZones} onScaleZones={updateScaleZones} accentColor={color} compact />
                    : <ControlPanel {...panelProps} only={quick} bare />}
                </div>
                <button
                  type="button"
                  onClick={() => setQuick(null)}
                  className="ml-auto h-9 [@media(pointer:coarse)]:h-11 shrink-0 rounded-md border border-border px-4 text-xs font-medium text-foreground touch-manipulation"
                >
                  OK
                </button>
              </div>
            )}
          </div>

          <div ref={panelRef} className={`${split ? 'split-controls space-y-4' : 'lg:col-span-4 space-y-6'} ${step && step !== 'pulse' && step !== 'scene' && step !== 'sound' && step !== 'line' && !paramStep && !TIMBRE_STEPS.includes(step) ? 'hidden' : ''}`}>
            {split && (
              <>
                {header}
                {guided && guideBar}
                {tabs}
                {loopPanel}
                {/* Hold and Stop stay in reach while the controls scroll */}
                <div className="sticky top-0 z-30 py-2" style={{ background: 'hsl(220 20% 6%)' }}>{holdBar}</div>
              </>
            )}
            <div
              className="sona-panel p-5"
              onClickCapture={guided ? undefined : noteParam}
              style={{
                borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.1)`,
              }}
            >
              {/* timbres first: the basic sounds, then the scenes made with them */}
              {guided && step !== 'pulse' && step !== 'scene' && !paramStep && (
                // Compose asks to pick a sound: keeping the one already lit counts too
                <div onClickCapture={step === 'sound' ? (e) => { if ((e.target as HTMLElement).closest('button')) setReady(true); } : undefined}>
                  <TimbrePicker
                    timbres={timbres}
                    onChange={
                      step === 'air' ? () => { updateTimbres(['pure', 'heavy']); done('air'); }
                      : step === 'off' ? (next) => { if (next.length < timbres.length) setReady(true); updateTimbres(next); }
                      : updateTimbres
                    }
                    only={step === 'air' ? ['heavy'] : step === 'more' ? (['light', 'perc'] as const).filter((o) => !timbres.includes(o)) : undefined}
                    locked={step === 'sides' || step === 'four'}
                    color={color}
                    scaleZoned={scaleZoned}
                    title={t.timbres}
                    hint={scaleZoned ? t.timbreScaleZoned : timbres.length > 1 ? t.timbreZones : t.timbreHint}
                  />
                </div>
              )}
              {!guided && (
                <div data-param="timbre">
                  <TimbreSection timbres={timbres} onTimbresChange={updateTimbres} color={color} scaleZoned={scaleZoned} />
                </div>
              )}
              {!step && <div className="my-5 h-px bg-border/30" />}
              {!paramStep && !composeStep && !TIMBRE_STEPS.includes(step!) && (
              <div data-param="scenes">
              <ScenePanel
                onLoad={
                  step === 'pulse' ? (scene) => { handleLoadScene(scene); done('pulse'); }
                  : step === 'scene' ? (scene) => { played.current.changed = true; pickScene(scene); }
                  : pickScene
                }
                except={step === 'scene' ? 'pulse' : undefined}
                only={step === 'pulse' ? 'pulse' : undefined}
                color={color}
                open={scenesOpen || step === 'pulse' || step === 'scene'}
                onToggle={() => setScenesOpen((o) => !o)}
                activeScene={activeScene}
                lastScene={lastScene}
                guided={guided}
              />
              </div>
              )}
              {/* the full app, or in the guide the parameter being taught and then all four */}
              {(!guided || paramStep || (!step && progress.unlocked >= 2)) && (
              <>
              {(!guided || !step) && <div className="my-5 h-px bg-border/30" />}
              <ControlPanel
                {...panelProps}
                only={guided ? paramStep ?? 'params' : undefined}
                withTonal={progress.unlocked >= 3}
              />
              </>
              )}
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

        <footer className={`mt-8 pt-4 border-t border-border/50 ${split ? 'hidden' : ''}`}>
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
