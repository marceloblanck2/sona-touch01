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
  hue: number;
  saturation: number;
  lightness: number;
  timestamp: number;
  size: number;     // base size of the glow
  thinningMs: number; // shorter for faster gestures
}

interface TrailCanvasProps {
  trailDuration: number;  // seconds — how long trails persist
  glowSize: number;       // multiplier for trail point size
  color: HSLColor;        // fallback color
}

// Circular buffer for trail points — avoids GC pressure
const MAX_TRAIL_POINTS = 4000; // a fast 8 s gesture must not lose its tail early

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
    speed = 0
  ) => {
    const pace = Math.min(speed / COMET.FAST_SPEED, 1);
    trailBuffer.push({
      x, y,
      hue, saturation, lightness,
      timestamp: performance.now(),
      size: 24 + Math.random() * 8, // 80% of original size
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

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      
      // Resize canvas if needed
      if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);
      }

      // Clear
      ctx.clearRect(0, 0, rect.width, rect.height);

      if (trailDuration <= 0) {
        animFrameRef.current = requestAnimationFrame(render);
        return;
      }

      const now = performance.now();
      const durationMs = trailDuration * 1000;

      // Draw oldest first. Each point replaces what is under it instead of
      // adding to it: stacked points would stay saturated and hide the fade.
      trailBuffer.forEach((point) => {
        const age = now - point.timestamp;
        if (age > durationMs) return; // expired

        // 1 at birth, 0 at the trail time: fading starts with the attack
        const life = 1 - age / durationMs;

        // Thins as soon as it is left behind, then only fades. A trail shorter
        // than the thinning time ends before getting all the way there.
        const thinned = Math.min(age / point.thinningMs, 1);
        const size = point.size * glowSize * (1 - (1 - COMET.END_SIZE) * thinned);

        const px = point.x * rect.width;
        const py = point.y * rect.height;
        const tone = `${point.hue}, ${point.saturation}%, ${point.lightness}%`;

        const paint = (operation: GlobalCompositeOperation, alpha: number) => {
          const gradient = ctx.createRadialGradient(px, py, 0, px, py, size);
          gradient.addColorStop(0, `hsla(${tone}, ${alpha})`);
          gradient.addColorStop(0.4, `hsla(${tone}, ${alpha * 0.5})`);
          gradient.addColorStop(1, `hsla(${tone}, 0)`);
          ctx.globalCompositeOperation = operation;
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(px, py, size, 0, Math.PI * 2);
          ctx.fill();
        };

        paint('destination-out', 1); // clear under the point
        paint('lighter', 0.85 * life); // then lay its own brightness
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
