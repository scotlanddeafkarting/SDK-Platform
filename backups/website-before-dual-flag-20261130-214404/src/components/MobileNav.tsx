'use client';
import Link from 'next/link';
import { Menu } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

export function MobileNav({ items }: { items: { href: string; label: string }[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  useEffect(() => { if (ref.current) ref.current.open = false; }, [path]);
  return (
    <details ref={ref} className="relative xl:hidden" onKeyDown={(e) => { if (e.key === 'Escape' && ref.current) { ref.current.open = false; ref.current.querySelector('summary')?.focus(); } }}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md border border-white/20 px-3 py-2.5 text-sm"><Menu className="h-5 w-5" aria-hidden="true" /> Menu</summary>
      <nav aria-label="Mobile main" className="absolute right-0 mt-2 max-h-[75vh] w-60 overflow-y-auto rounded-lg border border-saltire/40 bg-black p-2 shadow-xl">
        <ul>{items.map((n) => <li key={n.href}><Link href={n.href} aria-current={path === n.href ? 'page' : undefined} onClick={() => { if (ref.current) ref.current.open = false; }} className="block rounded px-3 py-2 hover:bg-white/10">{n.label}</Link></li>)}</ul>
      </nav>
    </details>
  );
}
