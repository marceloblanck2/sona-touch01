// SØNA Touch 01 - Audio Engine React Hook
// ResolvedState exposed per-touch for visual consumers.

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  audioEngine,
  AudioMappings,
  ResolvedState,
  TonalAxis,
  Timbre,
  ExpressionMode,
  NoteMarker,
} from '../audio/AudioEngine';
import { TonalField } from '../audio/scales/MUSICAL_PRESETS';
import { HSLColor, colorToAudioParams, applySynthColor } from '../utils/colorUtils';
import { MappingOption, LOCK } from '../utils/constants';

export interface TouchPoint {
  id: number;
  x: number;
  y: number;
  active: boolean;
}
 
const NO_LOCKS: (string | null)[] = Array(LOCK.SLOTS).fill(null);

export function useAudioEngine() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeVoices, setActiveVoices] = useState(0);
  const [mappings, setMappings] = useState<AudioMappings>({ x: 'frequency', y: 'filter' });
  const [tonalAxis, setTonalAxisState] = useState<TonalAxis>('y');
  const [expressionMode, setExpressionModeState] = useState<ExpressionMode>('pan');
  const [color, setColor] = useState<HSLColor>({ h: 38, s: 75, l: 55 });
  const [masterVolume, setMasterVolume] = useState(0.5);
  const [tonalField, setTonalFieldState] = useState<TonalField | null>(null);
  const [hueRange, setHueRange] = useState<[number, number]>([0, 270]);
  const [noteMarkers, setNoteMarkers] = useState<NoteMarker[]>([]);

  // ResolvedState map — single source of truth per touch.
  // Polled from AudioEngine in the unified RAF loop.
  const [resolvedStates, setResolvedStates] = useState<Map<number, ResolvedState>>(new Map());

  useEffect(() => {
    console.log('[DEBUG] imported audioEngine:', audioEngine);

    (window as any).audioEngine = audioEngine;
    (globalThis as any).audioEngine = audioEngine;

    console.log('[DEBUG] window.audioEngine:', (window as any).audioEngine);

    // The app starts on 'Leve'; the engine keeps 'Atual' as its own default (hidden for now).
    audioEngine.setTimbre('light');
  }, []);

  const unifiedRafRef = useRef<number | null>(null);
  const activeTouches = useRef<Set<number>>(new Set());
  const audioUnlockNeeded = useRef(true);
  const pendingTouch = useRef<{ id: number; x: number; y: number } | null>(null);
  const pendingVoiceCreations = useRef<Set<number>>(new Set());

  const ensureAudioUnlocked = useCallback(() => {
    if (!audioUnlockNeeded.current) return;
    try {
      audioEngine.ensureResumed();
      audioUnlockNeeded.current = false;
    } catch (e) {
      console.warn('[useAudioEngine] audio unlock failed:', e);
    }
  }, []);

  const initialize = useCallback(() => {
    try {
      if (!isInitialized) {
        audioEngine.initialize();
        audioUnlockNeeded.current = false;

        setIsInitialized(true);
        setIsPlaying(true);

        const params = colorToAudioParams(color);
        audioEngine.setSynestheticParams(params);
        audioEngine.setPaletteCenter(color.h);
        applySynthColor(color);

        if (pendingTouch.current) {
          const { id, x, y } = pendingTouch.current;
          pendingTouch.current = null;
          activeTouches.current.add(id);
          pendingVoiceCreations.current.add(id);

          audioEngine.createVoice(id, x, y)
            .then(() => {
              pendingVoiceCreations.current.delete(id);
              setActiveVoices(audioEngine.getActiveVoiceCount());
            })
            .catch((e) => {
              console.warn('[initialize] replay touch failed:', e);
              activeTouches.current.delete(id);
              pendingVoiceCreations.current.delete(id);
            });
        }
      } else {
        ensureAudioUnlocked();
      }
    } catch (e) {
      console.warn('[initialize] error:', e);
    }
  }, [isInitialized, color, ensureAudioUnlocked]);

  const updateMapping = useCallback((axis: 'x' | 'y', value: MappingOption) => {
    const newMappings = { ...mappings, [axis]: value };
    setMappings(newMappings);
    audioEngine.setMappings(newMappings);
  }, [mappings]);

  const updateTonalAxis = useCallback((axis: TonalAxis) => {
    setTonalAxisState(axis);
    audioEngine.setTonalAxis(axis);
    setResolvedStates(audioEngine.getAllResolvedStates());
  }, []);

  const updateExpressionMode = useCallback((mode: ExpressionMode) => {
    setExpressionModeState(mode);
    audioEngine.setExpressionMode(mode);
  }, []);

  const [lockedNotes, setLockedNotes] = useState<(string | null)[]>(NO_LOCKS);
  const lockedRef = useRef(lockedNotes);
  lockedRef.current = lockedNotes;
  const clearLocks = useCallback(() => setLockedNotes(NO_LOCKS), []);

  // Without a slot (space bar): the next free one, or release all when they are full
  const toggleNoteLock = useCallback((slot?: number) => {
    const free = slot ?? lockedRef.current.indexOf(null);
    if (free < 0) {
      audioEngine.releaseNoteLock();
      setLockedNotes(NO_LOCKS);
      return;
    }
    // Hit alone has no note to hold (holding would add a plain tone): only releasing is allowed
    const zones = audioEngine.getZones();
    if (zones.length === 1 && zones[0] === 'perc' && !lockedRef.current[free]) return;
    const note = audioEngine.toggleNoteLock(free);
    const next = lockedRef.current.map((n, i) => (i === free ? note : n));
    lockedRef.current = next;
    setLockedNotes(next);
  }, []);

  // One timbre = the whole pad; two to four = that many zones, left to right
  const [timbres, setTimbresState] = useState<Timbre[]>(['light']);

  // Two to four scales = scale zones (same tonic); empty = one scale for the whole pad
  const [scaleZones, setScaleZonesState] = useState<TonalField[]>([]);

  const updateTimbres = useCallback((next: Timbre[]) => {
    activeTouches.current.clear();
    pendingVoiceCreations.current.clear();
    audioEngine.setZones(next);
    setTimbresState(audioEngine.getZones());
    setScaleZonesState(audioEngine.getScaleZones());
    requestAnimationFrame(() => setNoteMarkers(audioEngine.getNoteMarkers()));
    clearLocks();
    setActiveVoices(0);
    setResolvedStates(new Map());
  }, []);

  const updateTimbre = useCallback((next: Timbre) => updateTimbres([next]), [updateTimbres]);

  const updateColor = useCallback((newColor: HSLColor) => {
    setColor(newColor);
    const params = colorToAudioParams(newColor);
    audioEngine.setSynestheticParams(params);
    audioEngine.setPaletteCenter(newColor.h);
    applySynthColor(newColor);
  }, []);

  const updateVolume = useCallback((volume: number) => {
    setMasterVolume(volume);
    audioEngine.setMasterVolume(volume);
  }, []);

  const updateScaleZones = useCallback((fields: TonalField[]) => {
    activeTouches.current.clear();
    pendingVoiceCreations.current.clear();
    audioEngine.setScaleZones(fields);
    const active = audioEngine.getScaleZones();
    setScaleZonesState(active);
    setTimbresState(audioEngine.getZones());
    if (active.length > 1) {
      setTonalFieldState(active[0]);
      setHueRange([active[0].hueStart, active[0].hueEnd]);
    }
    clearLocks();
    setActiveVoices(0);
    setResolvedStates(new Map());
    requestAnimationFrame(() => setNoteMarkers(audioEngine.getNoteMarkers()));
  }, []);

  const updateTonalField = useCallback((field: TonalField | null) => {
    setTonalFieldState(field);
    audioEngine.setTonalField(field);
    setScaleZonesState([]);
    const range = field ? [field.hueStart, field.hueEnd] : [0, 270];
    setHueRange(range as [number, number]);
    setResolvedStates(new Map());

    requestAnimationFrame(() => {
      setNoteMarkers(audioEngine.getNoteMarkers());
    });
  }, []);

  const stopAllSound = useCallback(() => {
    activeTouches.current.clear();
    pendingVoiceCreations.current.clear();
    audioEngine.stopAllSound();
    clearLocks();
    setActiveVoices(0);
    setResolvedStates(new Map());
  }, []);

  const handleTouchStart = useCallback((touchId: number, x: number, y: number) => {
    (window as any).__lastPointerDown = performance.now();

    try {
      if (!isInitialized) {
        pendingTouch.current = { id: touchId, x, y };
        initialize();
        return;
      }

      if (activeTouches.current.has(touchId)) {
        return;
      }

      if (audioUnlockNeeded.current) {
        ensureAudioUnlocked();
      }

      activeTouches.current.add(touchId);
      pendingVoiceCreations.current.add(touchId);

      audioEngine.createVoice(touchId, x, y)
        .then(() => {
          pendingVoiceCreations.current.delete(touchId);
          setActiveVoices(audioEngine.getActiveVoiceCount());
        })
        .catch((e) => {
          console.warn('[handleTouchStart] createVoice error:', e);
          activeTouches.current.delete(touchId);
          pendingVoiceCreations.current.delete(touchId);
        });
    } catch (e) {
      console.warn('[handleTouchStart] error:', e);
    }
  }, [isInitialized, initialize, ensureAudioUnlocked]);

  const handleTouchMove = useCallback((touchId: number, x: number, y: number) => {
    if (!isInitialized) return;
    if (!activeTouches.current.has(touchId)) return;
    if (pendingVoiceCreations.current.has(touchId)) return;

    audioEngine.updateVoice(touchId, x, y);
  }, [isInitialized]);

  const handleTouchEnd = useCallback((touchId: number) => {
    if (!isInitialized) return null;

    if (pendingTouch.current?.id === touchId) {
      pendingTouch.current = null;
    }

    if (!activeTouches.current.has(touchId)) return null;

    activeTouches.current.delete(touchId);
    pendingVoiceCreations.current.delete(touchId);

    const echo = audioEngine.releaseVoice(touchId);
    setActiveVoices(audioEngine.getActiveVoiceCount());
    return echo;
  }, [isInitialized]);

  // Unified RAF — voice count + waveform + resolvedStates polled here
  useEffect(() => {
    if (!isInitialized || !isPlaying) return;

    let lastVoiceCount = activeVoices;

    const tick = () => {
      const count = audioEngine.getActiveVoiceCount();
      if (count !== lastVoiceCount) {
        lastVoiceCount = count;
        setActiveVoices(count);
      }

      // The engine is the source of truth for resolvedStates; components read it
      // through getResolvedState. The refresh is necessary because restingDuration
      // evolves even when the finger is held still and no touchmove events fire.
      // No setState here: re-rendering the page every frame is too heavy for weak devices.
      audioEngine.refreshResolvedStates();

      unifiedRafRef.current = requestAnimationFrame(tick);
    };

    unifiedRafRef.current = requestAnimationFrame(tick);

    return () => {
      if (unifiedRafRef.current !== null) {
        cancelAnimationFrame(unifiedRafRef.current);
        unifiedRafRef.current = null;
      }
    };
  }, [isInitialized, isPlaying]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isInitialized) {
        if (audioEngine.isSuspended()) {
          audioUnlockNeeded.current = true;
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isInitialized]);

  useEffect(() => {
    return () => {
      audioEngine.dispose();
    };
  }, []);

  const applySettings = useCallback((settings: {
    mappingX: MappingOption;
    mappingY: MappingOption;
    color: HSLColor;
  }) => {
    audioEngine.resetAudioState();
    clearLocks();
    setActiveVoices(0);
    setResolvedStates(new Map());

    const newMappings = { x: settings.mappingX, y: settings.mappingY };
    setMappings(newMappings);
    audioEngine.setMappings(newMappings);

    setColor(settings.color);
    const params = colorToAudioParams(settings.color);
    audioEngine.setSynestheticParams(params);
    audioEngine.setPaletteCenter(settings.color.h);
    applySynthColor(settings.color);
  }, []);

  const getVoiceColor = useCallback((touchId: number) => {
    return audioEngine.getVoiceColor(touchId);
  }, []);

  const getAverageColor = useCallback(() => {
    return audioEngine.getAverageColor();
  }, []);

  /**
   * Read resolvedState for a specific touch (sync, from AudioEngine).
   * Use this in render-time visual code that needs latest state.
   */
  const getResolvedState = useCallback((touchId: number): ResolvedState | null => {
    return audioEngine.getResolvedState(touchId);
  }, []);

  const getWaveformData = useCallback(
    (target?: Float32Array) => audioEngine.getWaveformData(target),
    []
  );

  return {
    isInitialized,
    isPlaying,
    activeVoices,
    mappings,
    tonalAxis,
    expressionMode,
    color,
    masterVolume,
    getWaveformData,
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
    updateTimbre,
    updateTimbres,
    getVoiceColor,
    getAverageColor,
    tonalField,
    updateTonalField,
    scaleZones,
    updateScaleZones,
    getTouchBand: (id: number) => audioEngine.getTouchBand(id),
    hueRange,
    noteMarkers,
    // ResolvedState exposure
    resolvedStates,
    getResolvedState,
  };
}
