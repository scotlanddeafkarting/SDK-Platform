/**
 * Page hero for public pages — matches the home page style
 * (dark navy, glowing chequer tiles, tartan corners, italic display heading).
 * Static: no WebGL, so inner pages stay light and fast.
 */
import { SaltireHero } from './SaltireHero';

function ChequerTiles() {
  const tiles: [number, number][] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) if ((r + c) % 2 === 0 && c - r > -1) tiles.push([c, r]);
  return (
    <svg viewBox="0 -10 445 220" className="absolute bottom-4 right-8 hidden w-[30%] max-w-[440px] md:block" aria-hidden="true">
      <defs><filter id="page-glow"><feGaussianBlur stdDeviation="2.5" /><feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
      <g transform="translate(120 0) skewX(-35)" filter="url(#page-glow)">
        {tiles.map(([c, r]) => (
          <rect key={`${c}-${r}`} x={c * 62} y={r * 46} width="58" height="42" fill="rgba(40,110,255,0.10)" stroke="rgba(110,170,255,0.7)" strokeWidth="1.5" />
        ))}
      </g>
    </svg>
  );
}

export function PublicPageHero({ eyebrow, title, intro, children, animatedSaltire = false }: { eyebrow?: string; title: React.ReactNode; intro?: string; children?: React.ReactNode; animatedSaltire?: boolean }) {
  return (
    <section className="sdk-page-hero relative isolate overflow-hidden border-b border-saltire/60">
      {animatedSaltire && <><SaltireHero /><span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/></>}
      <ChequerTiles />
      <span className="sdk-tartan-corner" aria-hidden="true" />
      <div className="relative z-[2] mx-auto max-w-[1500px] px-6 py-12 lg:px-12 lg:py-14">
        {eyebrow && <p className="text-sm font-bold uppercase tracking-[0.2em] text-saltire-light">{eyebrow}</p>}
        <h1 className="font-display mt-2 max-w-4xl text-4xl font-black uppercase leading-[1.02] md:text-5xl">{title}</h1>
        <div className="mt-4 h-1 w-full max-w-md bg-gradient-to-r from-saltire-light via-saltire to-transparent" aria-hidden="true" />
        {intro && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[#d0dcea]">{intro}</p>}
        {children}
      </div>
    </section>
  );
}
