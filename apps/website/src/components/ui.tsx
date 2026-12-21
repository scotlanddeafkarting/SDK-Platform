export function PageHero({ eyebrow, title, intro }: { eyebrow?: string; title: string; intro?: string }) {
  return (
    <section className="angle-bottom relative overflow-hidden bg-navy pb-20 pt-14 text-white">
      <div className="racing-stripes absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto max-w-7xl px-4">
        {eyebrow && <p className="font-display text-sm font-bold uppercase text-saltire-light">{eyebrow}</p>}
        <h1 className="font-display mt-2 text-4xl font-extrabold uppercase md:text-5xl">{title}</h1>
        {intro && <p className="mt-4 max-w-2xl text-lg text-white/80">{intro}</p>}
      </div>
    </section>
  );
}
