'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { CheckCircle2, CircleDashed, HeartPulse, Loader, Pause, Play } from 'lucide-react';

export type TimelineStatus = 'done' | 'progress' | 'planned' | 'gap';
/** pulse = heartbeat line to the next dot, flat = flatline (no club), none = last dot */
export type TimelineLine = 'pulse' | 'flat' | 'none';
export interface TimelineItem {
  when: string;
  title: string;
  text: string;
  status: TimelineStatus;
  line: TimelineLine;
  image?: { src: string; alt: string; width: number; height: number; light?: boolean };
}

const STATUS: Record<TimelineStatus, { label: string; icon: React.ReactNode; badge: string; dot: string }> = {
  done: { label: 'History', icon: <CheckCircle2 className="h-4 w-4" aria-hidden="true" />, badge: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/40', dot: 'bg-saltire' },
  progress: { label: 'In progress', icon: <Loader className="h-4 w-4" aria-hidden="true" />, badge: 'bg-amber-400/15 text-amber-200 ring-amber-300/40', dot: 'bg-amber-400' },
  gap: { label: 'No club', icon: <CircleDashed className="h-4 w-4" aria-hidden="true" />, badge: 'bg-slate-400/10 text-slate-300 ring-slate-400/40', dot: 'bg-slate-500' },
  planned: { label: 'Planned', icon: <CircleDashed className="h-4 w-4" aria-hidden="true" />, badge: 'bg-sky-400/10 text-sky-200 ring-sky-300/40', dot: 'bg-[#0b182a]' },
};

const AUTO_MS = 6500;
const FADE_MS = 350;
/* ── ECG geometry (SVG units). Dots sit ON the peaks and dips of the heartbeat. ── */
const BASE = 110;   // baseline (flat line)
const PEAK = 48;    // top of a heartbeat
const DIP = 175;    // bottom of a heartbeat
const VB_H = 230;

type Pt = { x: number; y: number; kind: 'peak' | 'dip' | 'flat' };

/**
 * Builds one continuous heartbeat path. Each non-gap event becomes alternately a peak or a dip.
 * A "gap" event (no club) becomes a long flatline with its label on the line.
 */
function buildEcg(items: TimelineItem[]) {
  const pts: Pt[] = [];
  const poly: [number, number][] = [[0, BASE]];
  const at: number[] = []; // index in `poly` of each event's point
  let x = 20;
  const L = (px: number, py: number) => { poly.push([px, py]); };
  L(x, BASE);
  items.forEach((it, i) => {
    if (it.status === 'gap') {
      const len = 280;
      L(x + len / 2, BASE); at.push(poly.length - 1); pts.push({ x: x + len / 2, y: BASE, kind: 'flat' });
      x += len; L(x, BASE);
      return;
    }
    // P wave, Q dip, R peak, S dip, T wave, then resting baseline.
    // Every historical chapter remains selectable, with labels staggered on alternate beats.
    const start = x;
    const peakY = PEAK + (i % 3 === 1 ? 10 : 0);
    L(start + 12, BASE);
    L(start + 18, BASE - 13);
    L(start + 25, BASE + 7);
    L(start + 40, peakY);
    at.push(poly.length - 1);
    pts.push({ x: start + 40, y: peakY, kind: 'peak' });
    L(start + 52, DIP - (i % 3 === 1 ? 12 : 0));
    L(start + 64, BASE + 7);
    L(start + 72, BASE - 18);
    L(start + 81, BASE);
    x = start + 120;
    L(x, BASE);
  });
  x += 30; L(x, BASE);
  // cumulative length along the line
  const cum: number[] = [0];
  for (let k = 1; k < poly.length; k++) cum.push(cum[k - 1]! + Math.hypot(poly[k]![0] - poly[k - 1]![0], poly[k]![1] - poly[k - 1]![1]));
  const d = 'M' + poly.map(([px, py]) => `${px},${py}`).join(' L');
  return { d, pts, width: x, total: cum[cum.length - 1]!, lengthAt: at.map((k) => cum[k]!) };
}

/**
 * Flat horizontal timeline with an ECG heartbeat line.
 * - Heartbeat while SDKC was racing (1995–2011), flatline while Scotland had no Deaf karting club,
 *   heartbeat returns in 2026.
 * - Press a dot, drag the slider bar, use the mouse wheel, or the arrow keys.
 * - Plays by itself (fade out → next dot → fade in). Pauses on hover/focus. Pause button.
 *   No autoplay, no fading and no moving pulse when "reduce motion" is on.
 */
export function TimelineSlider({ items }: { items: TimelineItem[] }) {
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [reduce, setReduce] = useState(false);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wheelLock = useRef(0);
  const last = items.length - 1;
  const ecgGeo = buildEcg(items);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => { setReduce(mq.matches); if (mq.matches) setPlaying(false); };
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const go = useCallback((next: number) => {
    const target = Math.max(0, Math.min(last, next));
    if (reduce) { setActive(target); return; }
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    setVisible(false);
    fadeTimer.current = setTimeout(() => { setActive(target); setVisible(true); }, FADE_MS);
  }, [last, reduce]);

  useEffect(() => {
    if (!playing || hovering || reduce) return;
    const t = setTimeout(() => go(active >= last ? 0 : active + 1), AUTO_MS);
    return () => clearTimeout(t);
  }, [active, playing, hovering, reduce, go, last]);

  useEffect(() => () => { if (fadeTimer.current) clearTimeout(fadeTimer.current); }, []);

  const onWheel = (e: React.WheelEvent) => {
    const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(delta) < 4) return;
    const now = Date.now();
    if (now - wheelLock.current < 450) return;
    wheelLock.current = now;
    setPlaying(false);
    go(active + (delta > 0 ? 1 : -1));
  };

  const item = items[active]!;
  const s = STATUS[item.status];
  const pct = last > 0 ? (active / last) * 100 : 0;

  return (
    <div className="sdk-about-timeline mt-6" onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)} onFocus={() => setHovering(true)} onBlur={() => setHovering(false)}>
      {/* Heartbeat line — one continuous ECG; each event is a dot on a peak or dip */}
      <div className="mx-auto max-w-[1400px] px-2" onWheel={onWheel}>
        <svg viewBox={`0 0 ${ecgGeo.width} ${VB_H}`} className="h-auto w-full select-none" role="tablist" aria-label="SDK timeline"
          onKeyDown={(e) => {
            const k: Record<string, number> = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: last };
            if (e.key in k) { e.preventDefault(); setPlaying(false); go(k[e.key]!); }
          }}>
          <defs>
            <filter id="ecg-glow" x="-5%" y="-30%" width="110%" height="160%" filterUnits="objectBoundingBox"><feGaussianBlur stdDeviation="3" /><feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          </defs>
          {/* whole line (dim) */}
          <path d={ecgGeo.d} fill="none" stroke="#3187ce" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />
          {/* travelled part (bright, glowing) — drawn up to the active dot with a dash length */}
          <path d={ecgGeo.d} fill="none" stroke="#4aa3ff" strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round" filter="url(#ecg-glow)"
            strokeDasharray={`${ecgGeo.total} ${ecgGeo.total}`}
            strokeDashoffset={ecgGeo.total - (ecgGeo.lengthAt[active] ?? 0)}
            style={{ transition: reduce ? undefined : 'stroke-dashoffset 600ms ease-out' }} />
          {ecgGeo.pts.map((p, i) => {
            const t = items[i]!;
            const on = i === active;
            const passed = i <= active;
            const labelY = i % 2 === 1 ? VB_H - 15 : p.y - 20;
            return (
              <g key={t.when + t.title} role="tab" id={`tl-tab-${i}`} aria-selected={on} aria-controls="tl-panel" aria-label={`${t.when}: ${t.title}`}
                tabIndex={on ? 0 : -1} className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-[#ffbf47]"
                onClick={() => { setPlaying(false); go(i); }}>
                <circle cx={p.x} cy={p.y} r={22} fill="transparent" />
                {p.kind === 'flat' ? (
                  <>
                    <circle cx={p.x} cy={p.y} r={on ? 8 : 6} fill={passed ? '#94a3b8' : '#334155'} stroke={on ? '#fff' : '#64748b'} strokeWidth={on ? 3 : 2} />
                    <text x={p.x} y={p.y - 16} textAnchor="middle" className="font-display" fontSize={22} fontWeight={800} fill={on ? '#fff' : '#94a3b8'}>{t.when}</text>
                  </>
                ) : (
                  <>
                    <circle cx={p.x} cy={p.y} r={on ? 11 : 8} fill={passed ? '#0065bd' : '#0b182a'} stroke={on ? '#fff' : '#4aa3ff'} strokeWidth={on ? 4 : 3}
                      style={on ? { filter: 'drop-shadow(0 0 8px #4aa3ff)' } : undefined} />
                    <text x={p.x} y={labelY} textAnchor="middle" className="font-display" fontSize={17} fontWeight={800} letterSpacing={0.5} fill={on ? '#fff' : 'rgba(255,255,255,0.6)'}>{t.when.toUpperCase()}</text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Flat slider bar */}
      <div className="mx-auto mt-4 flex max-w-4xl flex-wrap items-center gap-3 px-2" onWheel={onWheel}>
        <button type="button" disabled={active === 0} onClick={() => { setPlaying(false); go(active - 1); }} className="rounded-md border border-saltire-light/70 px-3 py-2 text-xs font-bold hover:bg-white/10 disabled:opacity-40">← Previous</button>
        <label htmlFor="tl-range" className="sr-only">Move through the SDK timeline</label>
        <input id="tl-range" type="range" min={0} max={last} step={1} value={active} aria-valuetext={`${item.when}: ${item.title}`}
          onChange={(e) => { setPlaying(false); go(Number(e.target.value)); }}
          className="sdk-range min-w-[120px] flex-1" style={{ '--sdk-range-pct': `${pct}%` } as React.CSSProperties} />
        <button type="button" disabled={active === last} onClick={() => { setPlaying(false); go(active + 1); }} className="rounded-md border border-saltire-light/70 px-3 py-2 text-xs font-bold hover:bg-white/10 disabled:opacity-40">Next →</button>
        {!reduce && (
          <button type="button" onClick={() => setPlaying((p) => !p)} className="inline-flex items-center gap-1.5 rounded-md border border-white/25 px-3 py-1.5 text-xs font-semibold hover:bg-white/10" aria-pressed={!playing}>
            {playing ? <><Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pause</> : <><Play className="h-3.5 w-3.5" aria-hidden="true" /> Play</>}
          </button>
        )}
      </div>

      {/* Description card */}
      <div id="tl-panel" role="tabpanel" aria-labelledby={`tl-tab-${active}`} aria-live="polite" className="mx-auto mt-6 max-w-5xl">
        <article
          className="sdk-about-chapter relative overflow-hidden rounded-xl border border-[#315475] bg-[#081321] p-6 transition-all ease-out" data-year={item.when}
          style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(8px)', transitionDuration: `${FADE_MS}ms` }}
        >
          <p className="sdk-about-eyebrow relative z-10 mb-4">Chapter {String(active + 1).padStart(2, '0')}</p>
          <div className={`relative z-10 grid items-center gap-7 ${item.image ? 'md:grid-cols-[220px_1fr]' : ''}`}>
            {item.image && (
              <div className={`flex items-center justify-center rounded-lg p-4 ${item.image.light ? 'bg-white/90' : 'bg-[#071426] ring-1 ring-[#263c55]'}`}>
                <Image src={item.image.src} alt={item.image.alt} width={item.image.width} height={item.image.height} unoptimized className="h-auto max-h-56 w-full object-contain" />
              </div>
            )}
            <div className={item.image ? 'text-center md:text-left' : 'text-left'}>
              <div className={`flex flex-wrap items-center gap-2 ${item.image ? 'justify-center md:justify-start' : 'justify-start'}`}>
                <span className="font-display text-2xl font-black uppercase text-saltire-light">{item.when}</span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${s.badge}`}>{s.icon}{s.label}</span>
                {item.line === 'flat' && <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400"><HeartPulse className="h-4 w-4" aria-hidden="true" /> Flatline</span>}
              </div>
              <h3 className="mt-3 text-2xl font-bold">{item.title}</h3>
              <p className="mt-2 leading-relaxed text-white/80">{item.text}</p>
              <p className="mt-5 text-xs text-white/50">{active + 1} of {items.length}</p>
            </div>
          </div>
        </article>
      </div>
      <div className="mt-5 flex flex-wrap gap-2" aria-label="Choose a chapter">
        {items.map((chapter, index) => <button key={chapter.when} type="button" onClick={() => { setPlaying(false); go(index); }} aria-pressed={active === index} className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${active === index ? 'border-saltire-light bg-saltire text-white' : 'border-[#315475] bg-[#091626] text-white/80 hover:bg-white/10'}`}>{chapter.when}</button>)}
      </div>
    </div>
  );
}
