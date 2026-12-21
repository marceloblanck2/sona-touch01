// SØNA Touch 01 - Trail Canvas
// Renders gesture trails with configurable decay time
// Each trail point stores position, color, and timestamp
// Canvas renders all points with opacity based on age vs trailDuration

import React, { useRef, useEffect, useCallback } from 'react';
import { HSLColor } from '../../utils/colorUtils';

interface TrailPoint {
  x: number;       // 0-1 normalized
  y: number;       // 0-1 normalized
  hue: number;
  saturation: number;
  lightness: number;
  timestamp: number;
  size: number;     // base size of the glow
}

interface TrailCanvasProps {
  trailDuration: number;  // seconds — how long trails persist
  glowSize: number;       // multiplier for trail point size
  color: HSLColor;        // fallback color
}

// Circular buffer for trail points — avoids GC pressure
// Fewer, softer dots: the trail is drawn as spaced glowing dots (cheap on weak tablets)
const MAX_TRAIL_POINTS = 600;

// Trail canvas does not need device resolution: the glow is blurry by design
const TRAIL_MAX_DPR = 1;

// Colour softening (kept gentle so the trail does not look solid)
const TRAIL_SATURATION_SCALE = 0.8;
const TRAIL_PEAK_ALPHA = 0.3;
const TRAIL_END_SIZE = 0.03; // fraction of the full size left at the very end of the tail (comet)
const TRAIL_SIZE_POWER = 3;
const TRAIL_GAP_FRACTION = 0.018; // distance between trail dots, as a fraction of the pad width (same as the pad's spacing) // above 1 = the tail thins faster along its length, so the end is finer
const TRAIL_FADE_POWER = 1.25; // lower = the tail stays visible longer while it thins

// Pre-rendered glow sprites, cached by quantized colour.
// One drawImage per dot instead of a new radial gradient per dot.
const SPRITE_SIZE = 96;
const spriteCache = new Map<string, HTMLCanvasElement>();

function getGlowSprite(hue: number, sat: number, light: number): HTMLCanvasElement {
  const h = Math.round(hue / 6) * 6;
  const s = Math.round(sat / 10) * 10;
  const l = Math.round(light / 10) * 10;
  const key = `${h}|${s}|${l}`;
  let sprite = spriteCache.get(key);
  if (sprite) return sprite;

  sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const c = sprite.getContext('2d');
  if (c) {
    const r = SPRITE_SIZE / 2;
    const g = c.createRadialGradient(r, r, 0, r, r, r);
    const col = (a: number) => `hsla(${h}, ${s}%, ${l}%, ${a})`;
    // Smooth, gaussian-like falloff: no hard edge, no hard core
    g.addColorStop(0, col(TRAIL_PEAK_ALPHA));
    g.addColorStop(0.3, col(TRAIL_PEAK_ALPHA * 0.75));
    g.addColorStop(0.6, col(TRAIL_PEAK_ALPHA * 0.35));
    g.addColorStop(0.85, col(TRAIL_PEAK_ALPHA * 0.1));
    g.addColorStop(1, col(0));
    c.fillStyle = g;
    c.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  }
  if (spriteCache.size > 400) spriteCache.clear();
  spriteCache.set(key, sprite);
  return sprite;
}

class TrailBuffer {
  private points: TrailPoint[] = new Array(MAX_TRAIL_POINTS);
  private head = 0;
  private count = 0;

  push(point: TrailPoint): void {
    this.points[this.head] = point;
    this.head = (this.head + 1) % MAX_TRAIL_POINTS;
    if (this.count < MAX_TRAIL_POINTS) this.count++;
  }

  forEach(fn: (point: TrailPoint, index: number) => void): void {
    const start = this.count < MAX_TRAIL_POINTS ? 0 : this.head;
    for (let i = 0; i < this.count; i++) {
      const idx = (start + i) % MAX_TRAIL_POINTS;
      fn(this.points[idx], i);
    }
  }

  clear(): void {
    this.head = 0;
    this.count = 0;
  }

  get length(): number {
    return this.count;
  }
}

// Singleton buffer shared across renders
const trailBuffer = new TrailBuffer();
let lastTrailPointAt = 0;

export const TrailCanvas: React.FC<TrailCanvasProps> = ({
  trailDuration,
  glowSize,
  color,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);

  // Add a point to the trail (called from parent via ref)
  const addTrailPoint = useCallback((
    x: number, y: number,
    hue: number, saturation: number, lightness: number
  ) => {
    lastTrailPointAt = performance.now();
    trailBuffer.push({
      x, y,
      hue, saturation: saturation * TRAIL_SATURATION_SCALE, lightness,
      timestamp: performance.now(),
      size: 26 + Math.random() * 8,
    });
  }, []);

  // Expose addTrailPoint via a global ref so XYPad can call it
  useEffect(() => {
    (window as any).__sonaTrailAdd = addTrailPoint;
    return () => {
      delete (window as any).__sonaTrailAdd;
    };
  }, [addTrailPoint]);

  // Clear trails when duration changes to 0
  useEffect(() => {
    if (trailDuration === 0) {
      trailBuffer.clear();
    }
  }, [trailDuration]);

  // Animation loop — renders trail with decay
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let dirty = true;

    const render = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, TRAIL_MAX_DPR);
      const rect = canvas.getBoundingClientRect();
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);

      // Resize canvas only when needed
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        dirty = true;
      }

      const now = performance.now();
      const durationMs = trailDuration * 1000;

      // Nothing to draw and nothing to erase: skip the frame work
      if (trailDuration <= 0 || trailBuffer.length === 0 || now - lastTrailPointAt > durationMs) {
        if (dirty) {
          ctx.clearRect(0, 0, rect.width, rect.height);
          dirty = false;
        }
        animFrameRef.current = requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, rect.width, rect.height);
      dirty = true;

      // The fine end of the tail would turn into separate dots on a big pad (the dots are about 2% of the
      // pad apart, in pixels), so between two dots that no longer touch we draw the ones in between.
      const maxGap = TRAIL_GAP_FRACTION * rect.width;
      let prevPx = 0;
      let prevPy = 0;
      let prevSize = 0;
      let prevAlpha = 0;
      let hasPrev = false;

      // Draw each trail point
      trailBuffer.forEach((point) => {
        const age = now - point.timestamp;
        if (age > durationMs) return; // expired

        // Opacity: 1 at birth → 0 at death, with easing
        const life = 1 - age / durationMs;
        const easedLife = Math.pow(life, TRAIL_FADE_POWER); // fade, kept gentle so the thinning is seen

        // Thins as it ages, down to TRAIL_END_SIZE: the tail ends fine and the head stays full
        const size = point.size * glowSize * (TRAIL_END_SIZE + (1 - TRAIL_END_SIZE) * Math.pow(life, TRAIL_SIZE_POWER));

        const px = point.x * rect.width;
        const py = point.y * rect.height;

        // Draw glow sprite (one drawImage per dot)
        const sprite = getGlowSprite(point.hue, point.saturation, point.lightness);

        // Fill the gap to the previous dot of the same stroke (only where the tail is thin)
        if (hasPrev) {
          const dist = Math.hypot(px - prevPx, py - prevPy);
          const reach = Math.max(size, 1) * 1.3;
          if (dist > reach && dist < maxGap * 3) {
            const steps = Math.min(8, Math.ceil(dist / reach));
            for (let k = 1; k < steps; k++) {
              const t = k / steps;
              const s = prevSize + (size - prevSize) * t;
              ctx.globalAlpha = prevAlpha + (easedLife - prevAlpha) * t;
              ctx.drawImage(
                sprite,
                prevPx + (px - prevPx) * t - s,
                prevPy + (py - prevPy) * t - s,
                s * 2,
                s * 2
              );
            }
          }
        }

        ctx.globalAlpha = easedLife;
        ctx.drawImage(sprite, px - size, py - size, size * 2, size * 2);

        prevPx = px;
        prevPy = py;
        prevSize = size;
        prevAlpha = easedLife;
        hasPrev = true;
      });
      ctx.globalAlpha = 1;

      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [trailDuration, glowSize]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ width: '100%', height: '100%' }}
    />
  );
};
