'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { X, UserRound, ShieldAlert, Trophy, Pencil } from 'lucide-react';
type Tab = 'details' | 'discipline' | 'racing' | 'edit';
export function MemberProfileModal({closeHref,initialTab,canEdit,details,discipline,racing,editor}:{closeHref:string;initialTab:Tab;canEdit:boolean;details:ReactNode;discipline:ReactNode;racing:ReactNode;editor:ReactNode}){
  const router=useRouter();
  const ref=useRef<HTMLDialogElement>(null);
  const [tab,setTab]=useState<Tab>(initialTab);
  useEffect(()=>{setTab(initialTab)},[initialTab]);
  useEffect(()=>{const el=ref.current; if(el && !el.open) el.showModal(); return ()=>{if(el?.open) el.close();};},[]);
  const close=()=>router.replace(closeHref,{scroll:false});
  const tabs=[{id:'details' as const,label:'Member Details',icon:UserRound},{id:'discipline' as const,label:'Disciplinary History',icon:ShieldAlert},{id:'racing' as const,label:'Racing Stats',icon:Trophy},...(canEdit?[{id:'edit' as const,label:'Edit Card',icon:Pencil}]:[])];
  return <dialog ref={ref} aria-labelledby="sdk-member-modal-title" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}} className="fixed inset-0 m-auto max-h-[88dvh] w-[calc(100%-2rem)] max-w-4xl overflow-hidden rounded-2xl border border-sky-700 bg-[#091626] p-0 text-white shadow-2xl backdrop:bg-black/70">
    <div className="flex max-h-[88dvh] flex-col">
      <header className="flex items-center justify-between border-b border-sky-900 bg-gradient-to-r from-[#10243a] to-[#0b192a] px-5 py-4"><h2 id="sdk-member-modal-title" className="text-xl font-bold">Member Profile</h2><button type="button" onClick={close} aria-label="Close member profile" className="rounded-lg border border-sky-800 p-2 hover:bg-sky-900"><X className="h-5 w-5"/></button></header>
      <nav aria-label="Member profile sections" className="flex shrink-0 flex-wrap gap-2 border-b border-sky-900 px-4 py-3">{tabs.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${tab===id?'bg-[#0065bd] text-white':'text-sky-200 hover:bg-sky-900/40'}`}><Icon className="h-4 w-4" aria-hidden="true"/>{label}</button>)}</nav>
      <div className="min-h-0 overflow-y-auto p-5 sm:p-6">{tab==='details'?details:tab==='discipline'?discipline:tab==='racing'?racing:canEdit?editor:details}</div>
      <footer className="flex shrink-0 justify-end border-t border-sky-900 px-5 py-3"><button type="button" onClick={close} className="rounded-lg border border-sky-800 px-4 py-2 text-sm font-semibold">Close</button></footer>
    </div>
  </dialog>;
}
