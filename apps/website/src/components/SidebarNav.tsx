'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell, CalendarDays, Contact, Mail, ClipboardCheck, ClipboardList, CreditCard, FileText, Flag, Gauge, Globe, IdCard, KeyRound, Landmark,
  LayoutDashboard, Megaphone, Network, NotebookPen, PoundSterling, ScrollText, Server, Settings, Shield, ShieldCheck,
  Timer, Trophy, UserCog, UserRound, Users, Vote, BarChart3, type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  Bell, CalendarDays, Contact, Mail, ClipboardCheck, ClipboardList, CreditCard, FileText, Flag, Gauge, Globe, IdCard, KeyRound, Landmark,
  LayoutDashboard, Megaphone, Network, NotebookPen, PoundSterling, ScrollText, Server, Settings, Shield, ShieldCheck,
  Timer, Trophy, UserCog, UserRound, Users, Vote, BarChart3,
};

export interface NavItem { href: string; label: string; icon: string; badge?: number; group?: string; also?: string[] }

export function SidebarNav({ items, root }: { items: NavItem[]; root: string }) {
  const path = usePathname();
  const isActive = (item: NavItem) => (item.href === root ? path === root : path.startsWith(item.href) || (item.also ?? []).some((a) => path.startsWith(a)));
  // Keep the order given; start a new block whenever the group changes.
  const blocks: { group: string; items: NavItem[] }[] = [];
  for (const it of items) {
    const g = it.group ?? '';
    const last = blocks[blocks.length - 1];
    if (last && last.group === g) last.items.push(it); else blocks.push({ group: g, items: [it] });
  }
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => (
        <div key={`${b.group}-${i}`}>
          {b.group ? <p className="px-3 pb-1 text-[11px] font-extrabold uppercase tracking-widest text-sky-400">{b.group}</p> : null}
          <ul className="space-y-0.5">
            {b.items.map((item) => {
              const Icon = ICONS[item.icon] ?? LayoutDashboard;
              const active = isActive(item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition ${active ? 'bg-saltire text-white shadow' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="flex-1">{item.label}</span>
                    {item.badge ? (
                      <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white" aria-label={`${item.badge} new`}>
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
