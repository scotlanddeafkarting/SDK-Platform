import Image from 'next/image';
import Link from 'next/link';
import { Bell, LogOut, Menu } from 'lucide-react';
import type { CurrentUser } from '@/lib/auth/session';
import { demoNotifications } from '@/lib/demo-data';
import { MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { CopyrightYear } from './CopyrightYear';
import { SidebarNav, type NavItem } from './SidebarNav';

export function DashboardShell({ user, mode, nav, children }: { user: CurrentUser; mode: 'member' | 'staff'; nav: NavItem[]; children: React.ReactNode }) {
  const root = mode === 'staff' ? '/staff' : '/portal';
  const sidebar = (
    <>
      <Link href="/" className="flex items-center gap-3 px-2" aria-label="SDK website home">
        <Image src="/brand/sdk-logo-secondary.png" alt="" width={48} height={34} className="h-9 w-auto" />
        <span className="font-display text-xs font-bold uppercase leading-tight text-white">Scotland<br />Deaf Karting</span>
      </Link>
      <p className="font-display mt-6 px-3 text-[11px] font-bold uppercase tracking-widest text-saltire-light">{mode === 'staff' ? 'Staff Dashboard' : 'Member Portal'}</p>
      <nav aria-label={mode === 'staff' ? 'Staff sections' : 'Member sections'} className="mt-2">
        <SidebarNav items={nav} root={root} />
      </nav>
      <form action="/api/auth/signout" method="post" className="mt-4 border-t border-white/10 pt-4">
        <button type="submit" className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-white/75 hover:bg-red-500/20 hover:text-white">
          <LogOut className="h-4 w-4" aria-hidden="true" /> Sign Out
        </button>
      </form>
    </>
  );

  return (
    <div className={`sdk-dashboard min-h-screen bg-mist lg:flex ${mode === "member" ? "sdk-member-shell" : ""}`}>
      <aside className="hidden w-72 shrink-0 flex-col bg-navy p-4 lg:flex">
        <div className="tartan -mx-4 -mt-4 mb-4 h-1.5" aria-hidden="true" />
        <div className="flex-1 overflow-y-auto">{sidebar}</div>
      </aside>
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <details className="relative lg:hidden">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium"><Menu className="h-4 w-4" aria-hidden="true" /> Menu</summary>
            <div className="absolute left-0 mt-2 max-h-[80vh] w-72 overflow-y-auto rounded-lg bg-navy p-4 shadow-xl">{sidebar}</div>
          </details>

          {user.isStaff ? (
            <div role="group" aria-label="Choose view" className="inline-flex rounded-lg bg-mist p-1 ring-1 ring-slate-200">
              <Link href="/portal" aria-current={mode === 'member' ? 'true' : undefined} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${mode === 'member' ? 'bg-white text-saltire shadow' : 'text-slate-600 hover:text-ink'}`}>Member View</Link>
              <Link href="/staff" aria-current={mode === 'staff' ? 'true' : undefined} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${mode === 'staff' ? 'bg-saltire text-white shadow' : 'text-slate-600 hover:text-ink'}`}>Staff View</Link>
            </div>
          ) : (
            <span className="font-display hidden text-sm font-bold uppercase text-slate-500 sm:block">Drive • Communicate • Belong.</span>
          )}

          <div className="flex items-center gap-3">
            <Link href="/portal/notifications" className="relative rounded-full p-2 text-slate-600 hover:bg-mist" aria-label={`Notifications: ${demoNotifications.length} unread`}>
              <Bell className="h-5 w-5" aria-hidden="true" />
              <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-saltire text-[10px] font-bold text-white">{demoNotifications.length}</span>
            </Link>
            <div className="flex items-center gap-3">
              <Image src={user.avatar} alt="" width={40} height={40} className="h-10 w-10 rounded-full ring-2 ring-saltire" />
              <div className="hidden text-sm leading-tight sm:block">
                <p className="font-semibold">{user.displayName}</p>
                <p className="text-xs text-slate-500">{user.sdkMemberId} · {MEMBERSHIP_STATUS_LABELS[user.membershipStatus]}</p>
              </div>
            </div>
          </div>
        </header>
        <main id="main" className="flex-1 p-4 md:p-8">{children}</main>
        <footer className="border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 md:px-8">
          © <CopyrightYear /> Scotland Deaf Karting (SDK). All rights reserved. · Designed &amp; Developed by{' '}
          <a href="https://revcreativedeveloper.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-saltire hover:underline">REV Creative Developer</a>.
        </footer>
      </div>
    </div>
  );
}
