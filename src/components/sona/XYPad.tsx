import React, { useRef, useCallback, useState, useEffect } from 'react';
import { useTr } from '../../i18n';
import { HSLColor } from '../../utils/colorUtils';
import { TrailCanvas } from './TrailCanvas';
import { audioEngine, NoteMarker } from '../../audio/AudioEngine';
import type { LoopTouch } from '../../loop/looper';

interface TouchPoint {
  id: number;
  x: number;
  y: number;
}

interface ResolvedVisualState {
  midi?: number;
  hue?: number;
  saturation?: number;
  lightness?: number;
  scale?: number;
  glow?: number;
}

interface XYPadProps {
  color: HSLColor;
  trailDuration: number;
  glowSize: number;
  hueRange?: [number, number];
  getVoiceColor?: (touchId: number) => { h: number; s: number; l: number } | null;
  getResolvedState?: (touchId: number) => ResolvedVisualState | null;
  /** The band of the note under a touch, in the tonal axis (0 = lowest note, 1 = highest). */
  getTouchBand?: (touchId: number) => { start: number; end: number } | null;
  onTouchStart: (id: number, x: number, y: number) => void;
  onTouchMove: (id: number, x: number, y: number) => void;
  /** Returns the echo pulses when the touch was a tap. */
  onTouchEnd: (id: number) => ReadonlyArray<{ delay: number; level: number; length: number }> | null;
  onInteractionStart: () => void;
  /** Touches played by the loop: they are drawn like the player's own. */
  watchLoop?: (watch: (touch: LoopTouch) => void) => () => void;
  /** Guide, stacked layout: a lower pad, so the control being taught shows under it. */
  short?: boolean;
  isFullscreen?: boolean;
  hint?: string;
  noteMarkers?: NoteMarker[];
  frequencyAxis?: 'x' | 'y';
  /** Names of the zones, left to right, when the pad is split by timbre. */
  zones?: string[];
  onAdjustGlow?: (delta: number) => void;
  onAdjustTrail?: (delta: number) => void;
  onAdjustVolume?: (delta: number) => void;
}

interface GestureColorState {
  hue: number;
  saturation: number;
  lightness: number;
}

// One ring per echo repeat, timed with the sound.
interface Ripple {
  key: string;
  x: number;
  y: number;
  delay: number;
  level: number;
  length: number;
  color: GestureColorState;
}

interface PendingMove {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  hasMoved: boolean;
  // every finger sample since the last frame (coalesced events), oldest first
  path: Array<{ x: number; y: number }>;
}

interface TouchVisualState {
  bornAt: number;
  lastMoveAt: number;
  lastSpeed: number;
  color: GestureColorState;
}

// Zone glow: the light of a zone, by how recent its touch is. The numbers are shares of the full
// light (50% for the newest touch, 40% for the one before, 30%, 20%, never below 10%).
// OPACITY_PER_LEVEL turns that share into the real opacity of the wash over the zone.
// Note area: the band of the note under a finger is lit while it sounds.
const NOTE_AREA = {
  OPACITY: 0.2,
  FADE_MS: 160,
  DOT_PX: 30,
} as const;

const ZONE_GLOW = {
  TOP: 0.5,
  STEP: 0.1,
  MIN: 0.1,
  OPACITY_PER_LEVEL: 0.34,
  FADE_MS: 180,
} as const;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const mapRange = (
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number => {
  if (inMax === inMin) return outMin;
  const normalized = clamp((value - inMin) / (inMax - inMin), 0, 1);
  return outMin + normalized * (outMax - outMin);
};

const remapHueToControlledSpectrum = (hue: number): number => {
  return ((hue % 360) + 360) % 360;
};

const AUDIO_MIN_INTERVAL_MS = 8;
const MAX_PATH_SAMPLES = 64;

// Distance between trail dots, as a fraction of the pad (about 2%): close enough to blend into a soft ribbon
const TRAIL_DOT_SPACING = 0.018;
const TRAIL_CURVE_SUBSTEPS = 4;
const GLOW_ATTACK_BOOST = 1.8;
const GLOW_ATTACK_DURATION_MS = 320;
const GLOW_MOVE_BOOST_MAX = 1.0;
const GLOW_MOVE_SPEED_SCALE = 4.2;
const GLOW_IDLE_SHRINK_AFTER_MS = 70;
const GLOW_IDLE_SHRINK_DURATION_MS = 260;

export const XYPad: React.FC<XYPadProps> = ({
  color,
  trailDuration,
  glowSize,
  hueRange = [0, 270],
  getVoiceColor,
  getResolvedState,
  getTouchBand,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onInteractionStart,
  watchLoop,
  short = false,
  isFullscreen = false,
  hint,
  noteMarkers = [],
  frequencyAxis = 'x',
  zones,
}) => {
  const tr = useTr();
  const containerRef = useRef<HTMLDivElement>(null);

  const [touchPoints, setTouchPoints] = useState<Map<number, TouchPoint>>(new Map());
  const [isActive, setIsActive] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const rippleCount = useRef(0);
  const [, setAnimationTick] = useState(0);
  const hasInteracted = useRef(false);
  const activePointers = useRef<Set<number>>(new Set());

  const pendingMoves = useRef<Map<number, PendingMove>>(new Map());
  // Per finger: last raw sample, last midpoint (curve start) and distance left until the next dot
  const trailState = useRef<Map<number, { px: number; py: number; mx: number; my: number; carry: number }>>(new Map());
  // Last time audio was updated directly per finger, and whether a newer position is waiting
  const audioClock = useRef<Map<number, { at: number; stale: boolean }>>(new Map());
  const rafId = useRef<number | null>(null);
  const animationRafId = useRef<number | null>(null);
  const touchVisualsRef = useRef<Map<number, TouchVisualState>>(new Map());

  // Zone glow: the zone where a touch was born lights up. The newest touch gets the most light,
  // the one before a bit less, and so on. Written straight to the elements, no re-render.
  const zoneTouches = useRef<{ id: number; zone: number }[]>([]); // oldest first
  const zoneGlowEls = useRef<(HTMLDivElement | null)[]>([]);
  const zoneCountRef = useRef(0);
  zoneCountRef.current = zones && zones.length > 1 ? zones.length : 0;

  const refreshZoneGlow = useCallback(() => {
    const levels: number[] = zoneGlowEls.current.map(() => 0);
    const list = zoneTouches.current;
    for (let k = 0; k < list.length; k++) {
      const rank = list.length - 1 - k; // 0 = the newest touch
      const level = Math.max(ZONE_GLOW.TOP - ZONE_GLOW.STEP * rank, ZONE_GLOW.MIN);
      const zone = list[k].zone;
      if (zone < levels.length && level > levels[zone]) levels[zone] = level;
    }
    zoneGlowEls.current.forEach((el, i) => {
      if (el) el.style.opacity = String(levels[i] * ZONE_GLOW.OPACITY_PER_LEVEL);
    });
  }, []);

  // Note area: while a finger is down, the whole band of its note is lit (in the colour of the note)
  // and the note's dot glows. Written straight to the elements every frame, no re-render.
  const bandLayerRef = useRef<HTMLDivElement | null>(null);
  const bandEls = useRef<Map<number, { box: HTMLDivElement; dot: HTMLDivElement }>>(new Map());
  const bandRaf = useRef<number | null>(null);
  const liveRef = useRef({ markers: noteMarkers, axis: frequencyAxis, band: getTouchBand, state: getResolvedState });
  liveRef.current = { markers: noteMarkers, axis: frequencyAxis, band: getTouchBand, state: getResolvedState };

  const stepNoteAreas = useCallback(() => {
    bandRaf.current = null;
    const layer = bandLayerRef.current;
    if (!layer) return;
    const { markers, axis, band, state } = liveRef.current;
    const n = zoneCountRef.current;
    const live = new Set<number>();

    activePointers.current.forEach((id) => {
      const b = band ? band(id) : null;
      const st = state ? state(id) : null;
      if (!b || !st) return;
      live.add(id);
      let els = bandEls.current.get(id);
      if (!els) {
        const box = document.createElement('div');
        const dot = document.createElement('div');
        box.style.cssText = `position:absolute;opacity:0;transition:opacity ${NOTE_AREA.FADE_MS}ms ease-out,top 70ms linear,height 70ms linear,left 70ms linear,width 70ms linear;`;
        dot.style.cssText = `position:absolute;width:${NOTE_AREA.DOT_PX}px;height:${NOTE_AREA.DOT_PX}px;margin:-${NOTE_AREA.DOT_PX / 2}px 0 0 -${NOTE_AREA.DOT_PX / 2}px;border-radius:50%;opacity:0;transition:opacity ${NOTE_AREA.FADE_MS}ms ease-out;`;
        layer.appendChild(box);
        layer.appendChild(dot);
        els = { box, dot };
        bandEls.current.set(id, els);
      }
      const zone = zoneTouches.current.find((t) => t.id === id)?.zone ?? 0;
      const z0 = n > 1 ? (zone / n) * 100 : 0;
      const zw = n > 1 ? 100 / n : 100;
      const hue = st.hue ?? 200;
      if (axis === 'x') {
        els.box.style.left = `${b.start * 100}%`;
        els.box.style.width = `${(b.end - b.start) * 100}%`;
        els.box.style.top = '0%';
        els.box.style.height = '100%';
      } else {
        // the top of the pad is the high note
        els.box.style.left = `${z0}%`;
        els.box.style.width = `${zw}%`;
        els.box.style.top = `${(1 - b.end) * 100}%`;
        els.box.style.height = `${(b.end - b.start) * 100}%`;
      }
      els.box.style.background = `linear-gradient(180deg, hsl(${hue} 75% 68% / 0.55), hsl(${hue} 75% 60% / 0.35))`;
      els.box.style.opacity = String(NOTE_AREA.OPACITY);

      // the dot of this note (same zone), glowing
      const m = markers.find((k) => k.midi === st.midi && (k.zone ?? 0) === (n > 1 ? zone : 0));
      if (m) {
        const centre = (z0 + zw / 2);
        if (axis === 'x') {
          els.dot.style.left = `${m.position * 100}%`;
          els.dot.style.top = '50%';
        } else {
          els.dot.style.left = `${n > 1 ? centre : 50}%`;
          els.dot.style.top = `${(1 - m.position) * 100}%`;
        }
        els.dot.style.background = `radial-gradient(circle, hsl(${hue} 90% 85% / 0.95) 0%, hsl(${hue} 85% 65% / 0.5) 45%, transparent 72%)`;
        els.dot.style.opacity = '1';
      } else {
        els.dot.style.opacity = '0';
      }
    });

    // fingers that left: fade out and clear
    bandEls.current.forEach((els, id) => {
      if (live.has(id)) return;
      els.box.style.opacity = '0';
      els.dot.style.opacity = '0';
      const { box, dot } = els;
      bandEls.current.delete(id);
      setTimeout(() => {
        box.remove();
        dot.remove();
      }, NOTE_AREA.FADE_MS + 40);
    });

    if (activePointers.current.size > 0) bandRaf.current = requestAnimationFrame(stepNoteAreas);
  }, []);

  const startNoteAreas = useCallback(() => {
    if (bandRaf.current === null) bandRaf.current = requestAnimationFrame(stepNoteAreas);
  }, [stepNoteAreas]);

  useEffect(
    () => () => {
      if (bandRaf.current !== null) cancelAnimationFrame(bandRaf.current);
    },
    []
  );

  // The zones changed (or went away): no touch belongs to the old ones
  useEffect(() => {
    zoneTouches.current = [];
    refreshZoneGlow();
  }, [zones?.length, refreshZoneGlow]);

  const [gestureColor, setGestureColor] = useState<GestureColorState>({
    hue: 220,
    saturation: 50,
    lightness: 58,
  });

  const gestureColorRef = useRef<GestureColorState>({
    hue: 220,
    saturation: 50,
    lightness: 58,
  });

  const lastPositionRef = useRef<{ x: number; y: number } | null>(null);

  const ensureAudioReady = useCallback(() => {
    try {
      if (audioEngine.isSuspended()) {
        audioEngine.forceRecreateContext();
      } else {
        audioEngine.initialize();
      }

      audioEngine.forceSilentUnlock();
      audioEngine.resume();
    } catch (err) {
      console.warn('Audio unlock failed:', err);
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const unlock = () => {
      ensureAudioReady();
    };

    el.addEventListener('touchstart', unlock, { passive: true });
    el.addEventListener('touchend', unlock, { passive: true });
    el.addEventListener('pointerup', unlock);

    return () => {
      el.removeEventListener('touchstart', unlock);
      el.removeEventListener('touchend', unlock);
      el.removeEventListener('pointerup', unlock);
    };
  }, [ensureAudioReady]);

  useEffect(() => {
    if (touchPoints.size === 0) {
      if (animationRafId.current !== null) {
        cancelAnimationFrame(animationRafId.current);
        animationRafId.current = null;
      }
      return;
    }

    const tick = () => {
      setAnimationTick(prev => prev + 1);
      animationRafId.current = requestAnimationFrame(tick);
    };

    animationRafId.current = requestAnimationFrame(tick);

    return () => {
      if (animationRafId.current !== null) {
        cancelAnimationFrame(animationRafId.current);
        animationRafId.current = null;
      }
    };
  }, [touchPoints.size]);

  const getFallbackVisualColor = useCallback((x: number, y: number, speed: number): GestureColorState => {
    const normalizedSpeed = clamp(speed * 8, 0, 1);

    const hueBase = hueRange[0] + x * (hueRange[1] - hueRange[0]);
    const hueDrift = mapRange(normalizedSpeed, 0, 1, -5, 10);
    const hue = hueBase + hueDrift;

    const saturation = clamp(
      mapRange(y, 1, 0, 62, 94) + normalizedSpeed * 6,
      55,
      98
    );

    const lightness = clamp(
      mapRange(y, 1, 0, 18, 78) + normalizedSpeed * 4,
      12,
      84
    );

    return { hue, saturation, lightness };
  }, [hueRange]);

  const getVisualColorForPointer = useCallback((pointerId: number, x: number, y: number, speed: number) => {
    const fallback = getFallbackVisualColor(x, y, speed);
    const resolved = getResolvedState ? getResolvedState(pointerId) : null;

    if (
      resolved &&
      typeof resolved.hue === 'number' &&
      typeof resolved.saturation === 'number' &&
      typeof resolved.lightness === 'number'
    ) {
      return {
        hue: remapHueToControlledSpectrum(resolved.hue),
        saturation: clamp(resolved.saturation, 40, 98),
        lightness: clamp(resolved.lightness, 10, 88),
      };
    }

    const audioColor = getVoiceColor ? getVoiceColor(pointerId) : null;

    if (!audioColor) {
      return fallback;
    }

    const controlledHue = remapHueToControlledSpectrum(audioColor.h);

    return {
      hue: controlledHue,
      saturation: clamp(audioColor.s * 0.75 + fallback.saturation * 0.25, 40, 98),
      lightness: clamp(audioColor.l * 0.7 + fallback.lightness * 0.3, 10, 88),
    };
  }, [getFallbackVisualColor, getVoiceColor, getResolvedState]);

  const updateGestureColor = useCallback((x: number, y: number, pointerId?: number) => {
    const prevPos = lastPositionRef.current;

    let speed = 0;
    if (prevPos) {
      const dx = x - prevPos.x;
      const dy = y - prevPos.y;
      speed = Math.sqrt(dx * dx + dy * dy);
    }
    lastPositionRef.current = { x, y };

    const baseColor =
      pointerId !== undefined
        ? getVisualColorForPointer(pointerId, x, y, speed)
        : getFallbackVisualColor(x, y, speed);

    const next = {
      hue: baseColor.hue,
      lightness: gestureColorRef.current.lightness * 0.72 + baseColor.lightness * 0.28,
      saturation: gestureColorRef.current.saturation * 0.72 + baseColor.saturation * 0.28,
    };

    gestureColorRef.current = next;
    setGestureColor(next);
  }, [getFallbackVisualColor, getVisualColorForPointer]);

  const getNormalizedCoords = useCallback((clientX: number, clientY: number) => {
    if (!containerRef.current) return { x: 0, y: 0 };

    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

    return { x, y };
  }, []);

  const isValidInput = useCallback((e: React.PointerEvent): boolean => {
    if (e.pointerType === 'mouse' && e.button !== 0) {
      return false;
    }
    return true;
  }, []);

  const flushPendingMoves = useCallback(() => {
    rafId.current = null;

    if (pendingMoves.current.size === 0) return;

    const updates: Array<{
      id: number;
      x: number;
      y: number;
      prevX: number;
      prevY: number;
      speed: number;
      color: GestureColorState;
      path: Array<{ x: number; y: number }>;
    }> = [];
    let latestColorPointer: number | null = null;
    let latestX = 0;
    let latestY = 0;

    pendingMoves.current.forEach((move, id) => {
      if (move.hasMoved) {
        const dx = move.x - move.prevX;
        const dy = move.y - move.prevY;
        const speed = Math.sqrt(dx * dx + dy * dy);
        const colorForPoint = getVisualColorForPointer(id, move.x, move.y, speed);

        updates.push({
          id,
          x: move.x,
          y: move.y,
          prevX: move.prevX,
          prevY: move.prevY,
          speed,
          color: colorForPoint,
          path: move.path,
        });
        move.path = [];

        latestColorPointer = id;
        latestX = move.x;
        latestY = move.y;
        move.prevX = move.x;
        move.prevY = move.y;
        move.hasMoved = false;
      }
    });

    if (updates.length === 0) return;

    setTouchPoints(prev => {
      const next = new Map(prev);
      updates.forEach(({ id, x, y }) => {
        next.set(id, { id, x, y });
      });
      return next;
    });

    updates.forEach(({ id, speed, color }) => {
      const visual = touchVisualsRef.current.get(id);
      if (visual) {
        visual.lastMoveAt = performance.now();
        visual.lastSpeed = speed;
        visual.color = color;
      }
    });

    if (latestColorPointer !== null) {
      updateGestureColor(latestX, latestY, latestColorPointer);
    }

    const trailAdd = (window as any).__sonaTrailAdd;

    updates.forEach(({ id, x, y, prevX, prevY, color, path }) => {
      const clock = audioClock.current.get(id);
      if (clock && clock.stale) {
        clock.stale = false;
        clock.at = performance.now();
        onTouchMove(id, x, y);
      }
      if (!trailAdd) return;

      const samples = path.length > 0 ? path : [{ x, y }];
      let st = trailState.current.get(id);
      if (!st) {
        st = { px: prevX, py: prevY, mx: prevX, my: prevY, carry: TRAIL_DOT_SPACING };
        trailState.current.set(id, st);
      }

      // Smooth the finger path: quadratic curves between midpoints of consecutive samples,
      // then drop a dot every TRAIL_DOT_SPACING along the curve (even spacing, any frame rate).
      for (const p of samples) {
        const nmx = (st.px + p.x) / 2;
        const nmy = (st.py + p.y) / 2;
        let ax = st.mx;
        let ay = st.my;
        for (let k = 1; k <= TRAIL_CURVE_SUBSTEPS; k++) {
          const t = k / TRAIL_CURVE_SUBSTEPS;
          const u = 1 - t;
          const bx = u * u * st.mx + 2 * u * t * st.px + t * t * nmx;
          const by = u * u * st.my + 2 * u * t * st.py + t * t * nmy;
          const dx = bx - ax;
          const dy = by - ay;
          const dist = Math.sqrt(dx * dx + dy * dy);
          let travelled = st.carry;
          while (travelled <= dist) {
            const f = travelled / dist;
            trailAdd(ax + dx * f, ay + dy * f, color.hue, color.saturation, color.lightness);
            travelled += TRAIL_DOT_SPACING;
          }
          st.carry = travelled - dist;
          ax = bx;
          ay = by;
        }
        st.mx = nmx;
        st.my = nmy;
        st.px = p.x;
        st.py = p.y;
      }
    });
  }, [getVisualColorForPointer, updateGestureColor, onTouchMove]);

  const scheduleFlush = useCallback(() => {
    if (rafId.current === null) {
      rafId.current = requestAnimationFrame(flushPendingMoves);
    }
  }, [flushPendingMoves]);

  useEffect(() => {
    return () => {
      if (rafId.current !== null) {
        cancelAnimationFrame(rafId.current);
        rafId.current = null;
      }
      if (animationRafId.current !== null) {
        cancelAnimationFrame(animationRafId.current);
        animationRafId.current = null;
      }
      pendingMoves.current.clear();
      touchVisualsRef.current.clear();
    };
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (!isValidInput(e)) return;

    ensureAudioReady();

    e.preventDefault();
    e.stopPropagation();

    const id = e.pointerId;
    if (activePointers.current.has(id)) return;

    if (!hasInteracted.current) {
      hasInteracted.current = true;
    }

    onInteractionStart();

    const { x, y } = getNormalizedCoords(e.clientX, e.clientY);
    const now = performance.now();
    const initialColor = getVisualColorForPointer(id, x, y, 0);

    activePointers.current.add(id);
    if (zoneCountRef.current > 1) {
      const n = zoneCountRef.current;
      const zone = Math.max(0, Math.min(n - 1, Math.floor(x * n)));
      zoneTouches.current = zoneTouches.current.filter((t) => t.id !== id);
      zoneTouches.current.push({ id, zone });
      refreshZoneGlow();
    }
    pendingMoves.current.set(id, { x, y, prevX: x, prevY: y, hasMoved: false, path: [] });
    touchVisualsRef.current.set(id, {
      bornAt: now,
      lastMoveAt: now,
      lastSpeed: 0,
      color: initialColor,
    });

    setTouchPoints(prev => {
      const next = new Map(prev);
      next.set(id, { id, x, y });
      return next;
    });

    setIsActive(true);
    onTouchStart(id, x, y);
    startNoteAreas();

    // After the sound starts, so the whole touch (point, glow, first dot, ring) has the note colour
    updateGestureColor(x, y, id);

    // Now the voice exists: its note colour replaces the X-only fallback used before the sound started
    const startColor = getVisualColorForPointer(id, x, y, 0);
    const startVisual = touchVisualsRef.current.get(id);
    if (startVisual) startVisual.color = startColor;

    if ((window as any).__sonaTrailAdd) {
      (window as any).__sonaTrailAdd(
        x,
        y,
        startColor.hue,
        startColor.saturation,
        startColor.lightness
      );
    }

    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch (err) {}
  }, [
    ensureAudioReady,
    getNormalizedCoords,
    getVisualColorForPointer,
    onTouchStart,
    onInteractionStart,
    isValidInput,
    updateGestureColor,
  ]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    const id = e.pointerId;
    if (!activePointers.current.has(id)) return;

    e.preventDefault();

    const { x, y } = getNormalizedCoords(e.clientX, e.clientY);

    const existing = pendingMoves.current.get(id);
    if (existing) {
      existing.x = x;
      existing.y = y;
      existing.hasMoved = true;
      // Keep every intermediate finger sample, not only the last one per frame.
      // On a slow tablet this is what turns a polygon into a curve.
      const native = e.nativeEvent as PointerEvent;
      const samples = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
      if (samples.length > 1) {
        for (const ev of samples) {
          existing.path.push(getNormalizedCoords(ev.clientX, ev.clientY));
        }
      } else {
        existing.path.push({ x, y });
      }
      if (existing.path.length > MAX_PATH_SAMPLES) {
        existing.path.splice(0, existing.path.length - MAX_PATH_SAMPLES);
      }
    } else {
      pendingMoves.current.set(id, { x, y, prevX: x, prevY: y, hasMoved: true, path: [{ x, y }] });
    }

    // Audio follows the finger right away (no wait for the next frame);
    // only the visuals are batched per frame.
    // Events closer than AUDIO_MIN_INTERVAL_MS wait for the frame flush (keeps velocity stable).
    const nowMs = performance.now();
    const clock = audioClock.current.get(id);
    if (!clock || nowMs - clock.at >= AUDIO_MIN_INTERVAL_MS) {
      audioClock.current.set(id, { at: nowMs, stale: false });
      onTouchMove(id, x, y);
    } else {
      clock.stale = true;
    }

    scheduleFlush();
  }, [getNormalizedCoords, scheduleFlush, onTouchMove, refreshZoneGlow, startNoteAreas]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    const id = e.pointerId;
    if (!activePointers.current.has(id)) return;

    e.preventDefault();

    const last = getNormalizedCoords(e.clientX, e.clientY);
    // The ring takes the colour of the note that is sounding (voice still alive here), never the X-only fallback
    const rippleColor = getVisualColorForPointer(id, last.x, last.y, 0);

    activePointers.current.delete(id);
    startNoteAreas(); // one more pass, to fade this touch's area out
    if (zoneTouches.current.some((t) => t.id === id)) {
      zoneTouches.current = zoneTouches.current.filter((t) => t.id !== id);
      refreshZoneGlow();
    }
    pendingMoves.current.delete(id);
    trailState.current.delete(id);
    audioClock.current.delete(id);
    touchVisualsRef.current.delete(id);

    setTouchPoints(prev => {
      const next = new Map(prev);
      next.delete(id);
      if (next.size === 0) {
        setIsActive(false);
        lastPositionRef.current = null;
      }
      return next;
    });

    const echo = onTouchEnd(id);
    if (echo) {
      const batch = ++rippleCount.current;
      setRipples((prev) => [
        ...prev,
        ...echo.map((pulse, i) => ({
          key: `${batch}-${i}`,
          ...last,
          ...pulse,
          color: rippleColor,
        })),
      ]);
    }

    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch (err) {}
  }, [onTouchEnd, getNormalizedCoords, getVisualColorForPointer, startNoteAreas]);

  // The loop plays touches: same light, trail and echo rings as a finger's
  const loopDraw = useRef<(touch: LoopTouch) => void>(() => {});
  const loopLast = useRef<Map<number, { x: number; y: number }>>(new Map());
  loopDraw.current = ({ type, id, x, y, echo }) => {
    const colour = getVisualColorForPointer(id, x, y, 0);
    if (type === 'up') {
      loopLast.current.delete(id);
      touchVisualsRef.current.delete(id);
      setTouchPoints((prev) => {
        const next = new Map(prev);
        next.delete(id);
        return next;
      });
      if (echo) {
        const batch = ++rippleCount.current;
        setRipples((prev) => [...prev, ...echo.map((pulse, i) => ({ key: `${batch}-${i}`, x, y, ...pulse, color: colour }))]);
      }
      return;
    }
    const now = performance.now();
    const from = loopLast.current.get(id) ?? { x, y };
    const speed = Math.hypot(x - from.x, y - from.y);
    const visual = touchVisualsRef.current.get(id);
    if (visual) Object.assign(visual, { lastMoveAt: now, lastSpeed: speed, color: colour });
    else touchVisualsRef.current.set(id, { bornAt: now, lastMoveAt: now, lastSpeed: 0, color: colour });
    setTouchPoints((prev) => new Map(prev).set(id, { id, x, y }));
    const add = (window as any).__sonaTrailAdd;
    if (add) {
      const dots = Math.max(1, Math.ceil(speed / TRAIL_DOT_SPACING));
      for (let k = 1; k <= dots; k++) {
        add(from.x + ((x - from.x) * k) / dots, from.y + ((y - from.y) * k) / dots, colour.hue, colour.saturation, colour.lightness);
      }
    }
    loopLast.current.set(id, { x, y });
  };
  useEffect(() => watchLoop?.((touch) => loopDraw.current(touch)), [watchLoop]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const renderNoteMarkers = () => {
    if (!noteMarkers || noteMarkers.length === 0) return null;

    return (
      <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 5 }}>
        {noteMarkers.map((note, i) => {
          const pct = note.position * 100;
          // On the Y axis the top of the pad is the high note, and position grows with pitch
          const pctY = 100 - pct;

          const roleOpacity: Record<string, number> = {
            anchor: 0.55,
            color: 0.35,
            opening: 0.30,
            tension: 0.45,
            shadow: 0.22,
            motion: 0.15,
            resolution: 0.38,
          };
          const opacity = roleOpacity[note.role] ?? 0.2;
          // The tonic (and the tonic again in each octave) is the biggest dot, then the anchors
          const r = note.isTonic ? 5.2 : note.role === 'anchor' ? 3.5 : note.role === 'tension' ? 3 : 2;

          // The colour of the note on the trail (palette of the tonality); the old position ramp is the fallback
          const hue = note.hue ?? hueRange[0] + note.position * (hueRange[1] - hueRange[0]);

          if (frequencyAxis === 'x') {
            return (
              <g key={i}>
                <line
                  x1={`${pct}%`} y1="0"
                  x2={`${pct}%`} y2="100%"
                  stroke={`hsl(${hue} 70% 65%)`}
                  strokeWidth="0.5"
                  strokeDasharray={note.role === 'anchor' ? 'none' : '3 6'}
                  opacity={opacity * 0.6}
                />
                <circle
                  cx={`${pct}%`} cy="50%"
                  r={r}
                  fill={`hsl(${hue} 80% 70%)`}
                  opacity={opacity}
                />
              </g>
            );
          } else {
            // with scale zones a note lives in its own zone only
            const zoneStart = note.zones && note.zones > 1 ? ((note.zone ?? 0) / note.zones) * 100 : 0;
            const zoneEnd = note.zones && note.zones > 1 ? (((note.zone ?? 0) + 1) / note.zones) * 100 : 100;
            return (
              <g key={i}>
                <line
                  x1={`${zoneStart}%`} y1={`${pctY}%`}
                  x2={`${zoneEnd}%`} y2={`${pctY}%`}
                  stroke={`hsl(${hue} 70% 65%)`}
                  strokeWidth="0.5"
                  strokeDasharray={note.role === 'anchor' ? 'none' : '3 6'}
                  opacity={opacity * 0.6}
                />
                <circle
                  cx={`${(zoneStart + zoneEnd) / 2}%`} cy={`${pctY}%`}
                  r={r}
                  fill={`hsl(${hue} 80% 70%)`}
                  opacity={opacity}
                />
              </g>
            );
          }
        })}
      </svg>
    );
  };

  const renderTouchPoints = () => {
    const now = performance.now();

    return Array.from(touchPoints.values()).map(point => {
      const visual = touchVisualsRef.current.get(point.id);
      const pointColor = visual?.color ?? gestureColorRef.current;
      const resolved = getResolvedState ? getResolvedState(point.id) : null;

      const ageMs = visual ? now - visual.bornAt : 0;
      const timeSinceMoveMs = visual ? now - visual.lastMoveAt : 0;
      const lastSpeed = visual?.lastSpeed ?? 0;

      const attackBoost = clamp(1 - ageMs / GLOW_ATTACK_DURATION_MS, 0, 1) * GLOW_ATTACK_BOOST;
      const movementBoost = Math.min(lastSpeed * GLOW_MOVE_SPEED_SCALE, GLOW_MOVE_BOOST_MAX);
      const idleShrink =
        timeSinceMoveMs <= GLOW_IDLE_SHRINK_AFTER_MS
          ? 0
          : clamp(
              (timeSinceMoveMs - GLOW_IDLE_SHRINK_AFTER_MS) / GLOW_IDLE_SHRINK_DURATION_MS,
              0,
              0.42
            );

      const freqBias = mapRange(point.x, 0, 1, 1.12, 0.88);
      const resolvedScale = typeof resolved?.scale === 'number' ? resolved.scale : 1;
      const resolvedGlow = typeof resolved?.glow === 'number' ? resolved.glow : 0.5;

      // glow do ResolvedState é intensidade, não tamanho bruto
      const glowMultiplier = 0.85 + resolvedGlow * 0.55;

      const scale = Math.max(
        0.66,
        (1 + attackBoost + movementBoost - idleShrink) * resolvedScale
      );

      const size = glowSize * 62 * scale * freqBias * glowMultiplier;
      const coreSize = size * 0.34;
      const glowAlpha = clamp(
        0.24 + resolvedGlow * 0.42 + attackBoost * 0.22 + movementBoost * 0.22,
        0.24,
        0.90
      );

      const shadowAlpha = clamp(
        0.26 + resolvedGlow * 0.48 + attackBoost * 0.24 + movementBoost * 0.24,
        0.26,
        0.98
      );

      return (
        <div
          key={point.id}
          className="absolute rounded-full pointer-events-none"
          style={{
            left: `${point.x * 100}%`,
            top: `${point.y * 100}%`,
            width: size,
            height: size,
            transform: 'translate(-50%, -50%)',
            borderRadius: '999px',
            background: `radial-gradient(circle,
              hsl(${pointColor.hue} ${pointColor.saturation}% ${clamp(pointColor.lightness + 14, 35, 88)}%) 0%,
              hsl(${pointColor.hue} ${pointColor.saturation}% ${pointColor.lightness}% / ${glowAlpha}) 34%,
              hsl(${pointColor.hue} ${pointColor.saturation}% ${clamp(pointColor.lightness - 4, 24, 72)}% / ${glowAlpha * 0.7}) 58%,
              transparent 100%)`,
            boxShadow: `
              0 0 ${size * 0.55}px hsl(${pointColor.hue} ${pointColor.saturation}% ${pointColor.lightness}% / ${shadowAlpha}),
              0 0 ${size * 1.1}px hsl(${pointColor.hue} ${pointColor.saturation}% ${pointColor.lightness}% / ${shadowAlpha * 0.35})
            `,
            willChange: 'transform, width, height, box-shadow',
          }}
        >
          <div
            className="absolute rounded-full"
            style={{
              left: '50%',
              top: '50%',
              width: coreSize,
              height: coreSize,
              transform: 'translate(-50%, -50%)',
              background: `radial-gradient(circle,
                hsl(${pointColor.hue} ${pointColor.saturation}% ${clamp(pointColor.lightness + 20, 40, 94)}%) 0%,
                hsl(${pointColor.hue} ${pointColor.saturation}% ${clamp(pointColor.lightness + 8, 34, 84)}% / 0.85) 55%,
                transparent 100%)`,
              filter: 'blur(1px)',
            }}
          />
        </div>
      );
    });
  };

  const bgHue = isActive ? gestureColor.hue : color.h;
  const bgSat = isActive ? gestureColor.saturation : color.s;
  const bgLight = isActive ? gestureColor.lightness : color.l;

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden touch-none select-none cursor-crosshair ${
        isFullscreen ? 'h-full rounded-none' : `aspect-square rounded-lg ${short ? 'max-h-[45vh] lg:max-h-none' : ''}`
      }`}
      style={{
        background: `
          radial-gradient(circle at 50% 50%, hsl(${bgHue} ${bgSat}% ${bgLight}% / 0.30) 0%, transparent 60%),
          linear-gradient(135deg, hsl(220 20% 8%) 0%, hsl(220 18% 12%) 100%)
        `,
        boxShadow: isActive
          ? `inset 0 0 80px hsl(${gestureColor.hue} ${gestureColor.saturation}% ${gestureColor.lightness}% / 0.25), 0 0 50px hsl(${gestureColor.hue} ${gestureColor.saturation}% ${gestureColor.lightness}% / 0.2)`
          : 'inset 0 2px 10px hsl(220 30% 3% / 0.5)',
        transition: isActive ? 'none' : 'box-shadow 0.3s ease, background 0.3s ease',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={handleContextMenu}
    >
      {zones && zones.length > 1 && (
        <div className="absolute inset-0 flex pointer-events-none" aria-hidden>
          {zones.map((name, i) => (
            <div
              key={`${name}-${i}`}
              className="relative flex-1 basis-0 min-w-0 overflow-hidden flex items-end justify-center pb-2"
              style={{
                borderLeft: i === 0 ? 'none' : `1px solid hsl(${color.h} ${color.s}% ${color.l}% / 0.22)`,
                background: i % 2 === 0 ? 'hsl(0 0% 100% / 0.012)' : 'transparent',
              }}
            >
              <div
                ref={(el) => {
                  zoneGlowEls.current[i] = el;
                }}
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(180deg, hsl(${color.h} ${Math.min(color.s, 70)}% ${Math.min(color.l + 15, 80)}%) 0%, hsl(${color.h} ${Math.min(color.s, 70)}% ${color.l}%) 100%)`,
                  opacity: 0,
                  transition: `opacity ${ZONE_GLOW.FADE_MS}ms ease-out`,
                }}
              />
              <span className="relative text-[10px] uppercase tracking-[0.1em] text-muted-foreground/70 truncate px-1">
                {name}
              </span>
            </div>
          ))}
        </div>
      )}
      <div ref={bandLayerRef} className="absolute inset-0 pointer-events-none" style={{ zIndex: 4 }} aria-hidden />
      <TrailCanvas trailDuration={trailDuration} glowSize={glowSize} color={color} />
      {renderNoteMarkers()}
      {renderTouchPoints()}
      {ripples.map((ripple) => (
        <div
          key={ripple.key}
          className="sona-ripple absolute rounded-full pointer-events-none"
          style={{
            left: `${ripple.x * 100}%`,
            top: `${ripple.y * 100}%`,
            width: glowSize * 130,
            height: glowSize * 130,
            border: `2px solid hsl(${ripple.color.hue} ${ripple.color.saturation}% ${clamp(ripple.color.lightness + 15, 45, 85)}%)`,
            ['--ripple-opacity' as string]: 0.25 + ripple.level * 1.8,
            animationDelay: `${ripple.delay}s`,
            animationDuration: `${ripple.length * 4}s`,
          }}
          onAnimationEnd={() => setRipples((prev) => prev.filter((r) => r.key !== ripple.key))}
        />
      ))}

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          className="w-px h-8 opacity-20"
          style={{ background: `hsl(${bgHue} ${bgSat}% ${bgLight}%)` }}
        />
      </div>

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          className="h-px w-8 opacity-20"
          style={{ background: `hsl(${bgHue} ${bgSat}% ${bgLight}%)` }}
        />
      </div>

      {touchPoints.size === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-center select-none opacity-[0.15]">
            <div
              className="whitespace-nowrap text-3xl sm:text-5xl font-light tracking-[0.25em]"
              style={{ opacity: 0.95, color: `hsl(${bgHue} ${bgSat}% ${bgLight}%)` }}
            >
              SØNA TOUCH
            </div>

            <div
              className="mt-2 text-[10px] sm:text-[11px] tracking-[0.35em] uppercase"
              style={{ opacity: 0.81, color: `hsl(${bgHue} ${bgSat}% ${bgLight}%)` }}
            >
              {tr('A SØM PROTOTYPE')}
            </div>

            <div
              className="mt-2 text-[10px] sm:text-xs tracking-[0.28em] uppercase"
              style={{ opacity: 0.81, color: `hsl(${bgHue} ${bgSat}% ${bgLight}%)` }}
            >
              Marcelo Blanck
            </div>
          </div>
          <div
            className="absolute bottom-6 left-0 right-0 text-center text-xs sm:text-sm text-muted-foreground/60 select-none"
            aria-hidden
          >
            {hint ?? tr('Touch and drag to play')}
          </div>
        </div>
      )}
    </div>
  );
};
