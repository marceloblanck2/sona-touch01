// SØNA Touch 01 - Trail Canvas
// Renders gesture trails with configurable decay time
// Each trail point stores position, color, and timestamp
// Canvas renders all points with opacity based on age vs trailDuration

import React, { useRef, useEffect, useCallback } from 'react';
import { HSLColor } from '../../utils/colorUtils';
import { COMET, GLOW } from '../../utils/constants';

interface TrailPoint {
  x: number;       // 0-1 normalized
  y: number;       // 0-1 normalized
  fromX: number;   // previous point of the same touch (itself when it begins)
  fromY: number;
  hue: number;
  saturation: number;
  lightness: number;
  timestamp: number;
  thinningMs: number; // shorter for faster gestures
}

interface TrailCanvasProps {
  trailDuration: number;  // seconds — how long trails persist
  glowSize: number;       // multiplier for trail point size
  color: HSLColor;        // fallback color
}

// Circular buffer for trail points — avoids GC pressure
const MAX_TRAIL_POINTS = 4000; // several fingers for 8 s without losing the tail
const TRAIL_WIDTH = 32; // px at size 100%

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

// Where each touch was last, to join its points into a line
const lastPoints = new Map<number, { x: number; y: number }>();

// Singleton buffer shared across renders
const trailBuffer = new TrailBuffer();

export const TrailCanvas: React.FC<TrailCanvasProps> = ({
  trailDuration,
  glowSize,
  color,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);

  // Add a point to the trail (called from parent via ref)
  const addTrailPoint = useCallback((
    x: number, y: number,
    hue: number, saturation: number, lightness: number,
    speed = 0,
    touchId = 0,
    begins = false,
    msAgo = 0 // points filled in between two frames were passed earlier
  ) => {
    const from = (!begins && lastPoints.get(touchId)) || { x, y };
    lastPoints.set(touchId, { x, y });
    const pace = Math.min(speed / COMET.FAST_SPEED, 1);
    trailBuffer.push({
      x, y,
      fromX: from.x,
      fromY: from.y,
      hue, saturation, lightness,
      timestamp: performance.now() - msAgo,
      thinningMs: COMET.SLOW_MS - pace * (COMET.SLOW_MS - COMET.FAST_MS),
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

    const render = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2); // enough for a soft trail
      const rect = canvas.getBoundingClientRect();
      
      // Resize only on a real change: canvas sizes are integers, and comparing
      // them with a fractional size would reallocate the canvas every frame.
      const pixelWidth = Math.round(rect.width * dpr);
      const pixelHeight = Math.round(rect.height * dpr);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      // Clear
      ctx.clearRect(0, 0, rect.width, rect.height);

      if (trailDuration <= 0) {
        animFrameRef.current = requestAnimationFrame(render);
        return;
      }

      const now = performance.now();
      const durationMs = trailDuration * 1000;

      // Draw oldest first. Each stretch replaces what is under it instead of
      // adding to it, so overlaps do not hide the fade.
      ctx.lineCap = 'round';
      trailBuffer.forEach((point) => {
        const age = now - point.timestamp;
        if (age > durationMs) return; // expired

        // 1 at birth, 0 at the trail time: fading starts with the attack
        const life = 1 - age / durationMs;

        // Thins as soon as it is left behind, then only fades. A trail shorter
        // than the thinning time ends before getting all the way there.
        const thinned = Math.min(age / point.thinningMs, 1);
        const lineWidth = TRAIL_WIDTH * glowSize * (1 - (1 - COMET.END_SIZE) * thinned);

        ctx.beginPath();
        ctx.moveTo(point.fromX * rect.width, point.fromY * rect.height);
        // a hair of length so that a single point still draws its round dot
        ctx.lineTo(point.x * rect.width + 0.01, point.y * rect.height);
        ctx.lineWidth = lineWidth;

        ctx.globalCompositeOperation = 'destination-out'; // clear under it
        ctx.strokeStyle = '#000';
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over'; // then lay its own brightness
        ctx.strokeStyle = `hsla(${point.hue}, ${point.saturation}%, ${point.lightness}%, ${0.85 * life})`;
        ctx.stroke();
      });
      ctx.globalCompositeOperation = 'source-over';

      // The halo takes its colours and its fade from the trail itself.
      const glow = glowRef.current;
      const glowCtx = glow?.getContext('2d');
      if (glow && glowCtx) {
        const width = Math.max(1, Math.round(rect.width * GLOW.SCALE));
        const height = Math.max(1, Math.round(rect.height * GLOW.SCALE));
        if (glow.width !== width || glow.height !== height) {
          glow.width = width;
          glow.height = height;
        }
        glowCtx.clearRect(0, 0, width, height);
        // several passes make the halo of a thin tail strong enough to see
        for (let i = 0; i < GLOW.PASSES; i++) glowCtx.drawImage(canvas, 0, 0, width, height);
      }

      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [trailDuration, glowSize]);

  return (
    <>
    <canvas
      ref={glowRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{
        width: '100%',
        height: '100%',
        filter: `blur(${GLOW.BLUR_PX * Math.max(0.7, glowSize)}px) saturate(1.4)`,
      }}
    />
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ width: '100%', height: '100%' }}
    />
    </>
  );
};
