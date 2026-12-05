import { HeroTitle } from './HeroTitle';
/**
 * Page hero for public pages — matches the home page style
 * (dark navy, glowing chequer tiles, tartan corners, italic display heading).
 * Static: no WebGL, so inner pages stay light and fast.
 */
import { SaltireHero } from './SaltireHero';


export function PublicPageHero({ eyebrow, title, intro, children, animatedSaltire = false }: { eyebrow?: string; title: React.ReactNode; intro?: string; children?: React.ReactNode; animatedSaltire?: boolean }) {
  return (
    <section className="sdk-page-hero relative isolate overflow-hidden border-b border-saltire/60">
      {animatedSaltire && <><SaltireHero /><span className="sdk-stats-shade absolute inset-0" aria-hidden="true"/></>}
      <span className="sdk-tartan-corner" aria-hidden="true" />
      <div className="relative z-[2] mx-auto max-w-[1500px] px-6 py-12 lg:px-12 lg:py-14">
        {eyebrow && <p className="text-sm font-bold uppercase tracking-[0.2em] text-saltire-light">{eyebrow}</p>}
        <HeroTitle className="font-display mt-2 max-w-4xl text-4xl font-black uppercase leading-[1.02] md:text-5xl">{title}</HeroTitle>
        <div className="mt-4 h-1 w-full max-w-md bg-gradient-to-r from-saltire-light via-saltire to-transparent" aria-hidden="true" />
        {intro && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[#d0dcea]">{intro}</p>}
        {children}
      </div>
    </section>
  );
}
