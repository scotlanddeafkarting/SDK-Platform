'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <ul className="flex items-center gap-1">
      {items.map((n) => {
        const active = n.href === '/' ? path === '/' : path.startsWith(n.href);
        return (
          <li key={n.href}>
            <Link href={n.href} aria-current={active ? 'page' : undefined}
              className={`whitespace-nowrap rounded-md px-2 py-2 text-[14px] font-semibold transition ${active ? 'bg-saltire text-white shadow-[0_0_14px_rgba(0,101,189,0.7)]' : 'text-white/90 hover:bg-white/10 hover:text-white'}`}>
              {n.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
