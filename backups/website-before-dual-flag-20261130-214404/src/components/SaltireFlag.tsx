'use client';
import { useEffect, useRef } from 'react';

/**
 * Scottish Saltire on a flagpole, waving smoothly.
 * Drawn on a <canvas>: the flag is cut into 2-pixel columns, each moved by a
 * travelling wave that grows from the pole to the free edge, with light/shadow
 * on the folds. Pauses when off-screen. Static when "reduce motion" is on.
 */
const BLUE = '#0065BD';

function drawSaltire(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = h / 5; // official proportion: cross width 1/5 of the flag height
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w, h);
  ctx.moveTo(w, 0); ctx.lineTo(0, h);
  ctx.stroke();
}

export function SaltireFlag({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const flagImg = document.createElement('canvas');
    let W = 0, H = 0, fw = 0, fh = 0, poleX = 0, top = 0, dpr = 1;
    let raf = 0, visible = true, start = performance.now();

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      W = Math.round(rect.width * dpr);
      H = Math.round(rect.height * dpr);
      canvas.width = W; canvas.height = H;
      poleX = Math.round(W * 0.06);
      fw = Math.round(W * 0.88);
      fh = Math.round(fw * 0.6); // 5:3
      top = Math.round(H * 0.08);
      flagImg.width = fw; flagImg.height = fh;
      const f = flagImg.getContext('2d');
      if (f) drawSaltire(f, fw, fh);
    };

    const frame = (now: number) => {
      const t = reduce.matches ? 0 : (now - start) / 1000;
      ctx.clearRect(0, 0, W, H);

      // Pole
      const poleW = Math.max(6 * dpr, W * 0.014);
      const grad = ctx.createLinearGradient(poleX - poleW, 0, poleX, 0);
      grad.addColorStop(0, '#9aa4b2'); grad.addColorStop(0.5, '#f1f5f9'); grad.addColorStop(1, '#6b7684');
      ctx.fillStyle = grad;
      ctx.fillRect(poleX - poleW, top - 10 * dpr, poleW, H - top);
      ctx.beginPath();
      ctx.fillStyle = '#d4d9e0';
      ctx.arc(poleX - poleW / 2, top - 12 * dpr, poleW * 0.9, 0, Math.PI * 2);
      ctx.fill();

      // Flag columns
      const step = Math.max(1, Math.round(2 * dpr));
      const amp = fh * 0.06;
      const k = (Math.PI * 2) / (fw * 0.75);
      const speed = 3.2;
      for (let x = 0; x < fw; x += step) {
        const p = x / fw;
        const fade = p * (2 - p); // 0 at the pole, full at the free edge
        const phase = x * k - t * speed;
        const dy = Math.sin(phase) * amp * fade;
        const scaleY = 1 - 0.04 * fade * (1 + Math.cos(phase)) / 2; // slight shortening in folds
        const colH = fh * scaleY;
        const y = top + dy + (fh - colH) / 2;
        ctx.drawImage(flagImg, x, 0, step, fh, poleX + x, y, step + 0.5, colH);
        // Shading by slope of the wave
        const slope = Math.cos(phase) * fade;
        ctx.fillStyle = slope > 0 ? `rgba(255,255,255,${0.16 * slope})` : `rgba(0,0,0,${0.28 * -slope})`;
        ctx.fillRect(poleX + x, y, step + 0.5, colH);
      }
      if (!reduce.matches && visible) raf = requestAnimationFrame(frame);
    };

    resize();
    raf = requestAnimationFrame(frame);

    const ro = new ResizeObserver(() => { resize(); if (reduce.matches) requestAnimationFrame(frame); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e?.isIntersecting ?? true;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(frame);
    });
    io.observe(canvas);
    const onMotion = () => { cancelAnimationFrame(raf); start = performance.now(); raf = requestAnimationFrame(frame); };
    reduce.addEventListener('change', onMotion);

    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); reduce.removeEventListener('change', onMotion); };
  }, []);

  return <canvas ref={ref} className={`block aspect-[5/3.6] w-full ${className}`} role="img" aria-label="Scottish Saltire flag waving on a flagpole" />;
}
