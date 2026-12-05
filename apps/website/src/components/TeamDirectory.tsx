'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { UserRound, Users, ArrowRight, X, ChevronLeft, ChevronRight, ShieldCheck, Flag, Mail, ClipboardList } from 'lucide-react';
import type { ManagementCard } from '@/lib/management';

type Group = { key: string; label: string; intro: string };

function Portrait({ card }: { card: ManagementCard }) {
  return <div className="sdk-team-portrait">
    {card.photoUrl ? <Image src={card.photoUrl} alt={card.name || card.position} width={180} height={180} unoptimized className="h-full w-full rounded-full object-cover" /> :
      <div className="flex h-full flex-col items-center justify-center gap-2 rounded-full bg-[#08182b]"><UserRound className="h-12 w-12 text-[#91aac8]" aria-hidden="true"/><span className="text-[10px] font-bold uppercase tracking-wide">Photo<br/>coming soon</span></div>}
  </div>;
}

export function TeamDirectory({ cards, groups }: { cards: ManagementCard[]; groups: readonly Group[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const index = cards.findIndex(c => c.id === selected);
  const current = cards[index];
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (selected !== null && !el.open) el.showModal();
    if (selected === null && el.open) el.close();
  }, [selected]);
  const close = () => { setSelected(null); requestAnimationFrame(() => opener.current?.focus()); };
  return <div className="sdk-team-directory mx-auto max-w-[1500px] space-y-12 px-6 py-10 lg:px-12">
    {groups.map(g => {
      const list = cards.filter(c => c.group === g.key);
      if (!list.length) return null;
      return <section key={g.key} aria-labelledby={'tm-'+g.key}>
        <h2 id={'tm-'+g.key} className="sdk-team-heading font-display text-3xl font-black uppercase">{g.label}</h2>
        <p className="mt-3 max-w-4xl text-white/80">{g.intro}</p>
        <div className={'mt-6 grid gap-5 sm:grid-cols-2 '+(g.key === 'trustee' ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4')}>
          {list.map(c => <button type="button" key={c.id} className="sdk-team-card" onClick={e => { opener.current=e.currentTarget; setSelected(c.id); }}>
            <div className="sdk-team-card-art"><Portrait card={c}/></div>
            <div className="sdk-team-card-body"><h3 className="text-lg font-bold">{c.name.trim() || 'Name to be announced'}</h3><span className="sdk-team-role">{c.position}</span><p className="mt-3 text-sm leading-relaxed text-white/75">{c.description}</p><span className="sdk-team-profile-link">View profile <ArrowRight size={16} aria-hidden="true"/></span></div>
          </button>)}
        </div>
      </section>;
    })}
    <section className="sdk-team-join"><Users className="h-12 w-12 shrink-0 text-saltire-light" aria-hidden="true"/><div className="flex-1"><h2 className="font-display text-2xl font-black uppercase italic">Join the SDK Team</h2><p className="mt-2 text-white/80">Interested in volunteering? Get in touch to discuss supporting SDK events, communications and our racing community.</p></div><Link href="/contact" className="sdk-team-profile-link"><Mail size={18} aria-hidden="true"/> Contact the Team</Link></section>
    <dialog ref={dialog} className="sdk-team-dialog" onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if(e.target===e.currentTarget) close(); }} aria-labelledby="sdk-profile-title">
      {current && <div className="sdk-team-dialog-content">
        <div className="sdk-team-dialog-header"><p className="sdk-about-eyebrow">SDK Team Profile</p><button type="button" className="sdk-team-close" onClick={close} aria-label="Close profile"><X size={22}/></button>
          <div className="mt-5 flex flex-wrap items-center gap-5"><Portrait card={current}/><div><h2 id="sdk-profile-title" className="text-2xl font-black">{current.name.trim() || 'Name to be announced'}</h2><span className="sdk-team-role">{current.position}</span><p className="mt-2 text-white/75">{groups.find(g=>g.key===current.group)?.label}</p></div></div>
        </div>
        <div className="space-y-6 p-6">
          <section><h3 className="flex items-center gap-3 text-lg font-bold"><UserRound className="text-saltire-light" aria-hidden="true"/> Biography</h3><p className="mt-3 text-white/75">Biography coming soon.</p></section>
          <section className="border-t border-[#304c68] pt-5"><h3 className="flex items-center gap-3 text-lg font-bold"><ClipboardList className="text-saltire-light" aria-hidden="true"/> Roles &amp; Responsibilities</h3><p className="mt-3 leading-relaxed text-white/80">{current.description || 'Further details coming soon.'}</p></section>
          <section className="border-t border-[#304c68] pt-5"><h3 className="flex items-center gap-3 text-lg font-bold"><Flag className="text-saltire-light" aria-hidden="true"/> Karting Journey</h3><p className="mt-3 text-white/75">Coming soon.</p></section>
          <div className="flex flex-wrap justify-between gap-3 border-t border-[#304c68] pt-5"><button type="button" disabled={index<=0} onClick={()=>setSelected(cards[index-1]?.id ?? null)} className="sdk-team-profile-link disabled:opacity-40"><ChevronLeft size={16}/> Previous profile</button><button type="button" disabled={index>=cards.length-1} onClick={()=>setSelected(cards[index+1]?.id ?? null)} className="sdk-team-profile-link disabled:opacity-40">Next profile <ChevronRight size={16}/></button></div>
        </div>
      </div>}
    </dialog>
  </div>;
}
