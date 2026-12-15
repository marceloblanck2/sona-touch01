// SØNA Pad v2 - Waveform Visualizer Component
//
// Draws from its own animation loop instead of React state: the page used to
// re-render on every audio frame just to feed this canvas, which is too heavy
// for weak devices. The loop is capped at WAVEFORM_FPS, skips silent frames
// and only resizes the canvas when its box changes.

import React, { useRef, useEffect } from 'react';
import { HSLColor } from '../../utils/colorUtils';

interface WaveformProps {
  /** Reads current samples. May fill and return `target` to avoid allocations. */
  getData: (target?: Float32Array) => Float32Array;
  color: HSLColor;
  height?: number;
}

const WAVEFORM_FPS = 30;
const FRAME_INTERVAL_MS = 1000 / WAVEFORM_FPS;
const MAX_DPR = 2;
const SILENCE_THRESHOLD = 0.0005;
const MAX_POINTS = 200;

export const Waveform: React.FC<WaveformProps> = ({
  getData,
  color,
  height = 80,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorRef = useRef(color);
  const getDataRef = useRef(getData);
  colorRef.current = color;
  getDataRef.current = getData;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let boxHeight = 0;
    let dpr = 1;
    let scratch: Float32Array | undefined;
    let lastDraw = 0;
    let lastWasFlat = false;
    let lastColorKey = '';
    let raf = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      if (rect.width === width && rect.height === boxHeight && nextDpr === dpr) return;
      width = rect.width;
      boxHeight = rect.height;
      dpr = nextDpr;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(boxHeight * dpr));
      lastWasFlat = false; // force a redraw after the canvas is cleared by resizing
    };

    const draw = (data: Float32Array) => {
      const c = colorRef.current;
      const hsl = (a: number) => `hsla(${c.h}, ${c.s}%, ${c.l}%, ${a})`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, boxHeight);

      const centerY = boxHeight / 2;

      if (data.length === 0) {
        ctx.beginPath();
        ctx.moveTo(0, centerY);
        ctx.lineTo(width, centerY);
        ctx.strokeStyle = hsl(0.3);
        ctx.lineWidth = 1;
        ctx.stroke();
        return;
      }

      // Background glow
      const bg = ctx.createLinearGradient(0, 0, 0, boxHeight);
      bg.addColorStop(0, hsl(0.05));
      bg.addColorStop(0.5, hsl(0.15));
      bg.addColorStop(1, hsl(0.05));
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, boxHeight);

      // A 80 px tall line does not need 1024 vertices: ~200 look the same and
      // stroking long polylines is what made this canvas expensive on weak devices.
      const step = Math.max(1, Math.floor(data.length / MAX_POINTS));
      const amplitude = centerY * 0.9;
      const sliceWidth = width / data.length;

      ctx.beginPath();
      for (let i = 0; i < data.length; i += step) {
        const x = i * sliceWidth;
        const y = centerY + data[i] * amplitude;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.lineCap = 'round';
      ctx.lineJoin = 'bevel'; // cheaper than round joins on dense polylines

      // Soft glow: a wide translucent stroke instead of shadowBlur,
      // which is very expensive on mobile GPUs.
      ctx.strokeStyle = hsl(0.18);
      ctx.lineWidth = 6;
      ctx.stroke();

      const stroke = ctx.createLinearGradient(0, 0, width, 0);
      stroke.addColorStop(0, hsl(0.4));
      stroke.addColorStop(0.5, hsl(0.8));
      stroke.addColorStop(1, hsl(0.4));
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      if (now - lastDraw < FRAME_INTERVAL_MS) return;
      lastDraw = now;

      resize();
      if (width === 0) return;

      // The engine fills `scratch` when the size matches, otherwise allocates once.
      const data = getDataRef.current(scratch);
      if (data.length > 0) scratch = data;

      let peak = 0;
      for (let i = 0; i < data.length; i++) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
      const flat = peak < SILENCE_THRESHOLD;

      const c = colorRef.current;
      const colorKey = `${c.h}|${c.s}|${c.l}`;
      if (flat && lastWasFlat && colorKey === lastColorKey) return; // nothing new to show

      draw(data);
      lastWasFlat = flat;
      lastColorKey = colorKey;
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      className="w-full rounded-lg overflow-hidden"
      style={{
        height,
        background: 'linear-gradient(135deg, hsl(220 20% 8%) 0%, hsl(220 18% 10%) 100%)',
        border: '1px solid hsl(220 15% 18%)',
      }}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full"
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
};
