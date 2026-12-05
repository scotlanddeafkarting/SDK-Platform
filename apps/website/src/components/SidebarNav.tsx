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

export interface NavItem { href: string; label: string; icon: string }

export function SidebarNav({ items, root }: { items: NavItem[]; root: string }) {
  const path = usePathname();
  return (
    <ul className="space-y-0.5">
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? LayoutDashboard;
        const active = item.href === root ? path === root : path.startsWith(item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition ${active ? 'bg-saltire text-white shadow' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
