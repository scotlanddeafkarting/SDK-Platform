import Link from 'next/link';
import { CheckCircle2, LogIn } from 'lucide-react';
import { PageHero, SectionTitle } from '@/components/ui';

export const metadata = { title: 'Membership' };

export default function MembershipPage() {
  return (
    <>
      <PageHero eyebrow="Join SDK" title="Membership" intro="Two membership categories. Prices for 2027 will be confirmed by the Board of Trustees." />
      <section className="mx-auto max-w-7xl px-4 py-16">
        <div className="grid gap-6 md:grid-cols-2">
          {[
            { name: 'Adult Membership', age: 'Aged 18 and over', points: ['Championship entry', 'Member events and socials', 'Member Portal access', 'Voting at general meetings (per SDK rules)'] },
            { name: 'Junior Membership', age: 'Aged 14 to 17', points: ['Junior practice sessions', 'Parent or guardian consent required', 'Additional safeguarding protections', 'Member Portal access'] },
          ].map((m) => (
            <div key={m.name} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="tartan h-2" aria-hidden="true" />
              <div className="p-8">
                <h2 className="font-display text-2xl font-extrabold uppercase">{m.name}</h2>
                <p className="mt-1 font-semibold text-saltire">{m.age}</p>
                <p className="mt-4 text-sm text-slate-500">Fee: to be confirmed by the Board</p>
                <ul className="mt-6 space-y-2">
                  {m.points.map((p) => <li key={p} className="flex gap-2"><CheckCircle2 className="h-5 w-5 shrink-0 text-saltire" aria-hidden="true" />{p}</li>)}
                </ul>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-12 rounded-2xl bg-navy p-8 text-white">
          <SectionTitle eyebrow="How to apply" title="Apply online" light />
          <p className="max-w-2xl text-white/80">Sign in with Discord to create your SDK account. Signing in does <strong>not</strong> make you a member — you then complete an application, which the Board reviews.</p>
          <Link href="/signin" className="mt-6 inline-flex items-center gap-2 rounded-md bg-white px-6 py-3 font-bold text-navy hover:bg-mist"><LogIn className="h-5 w-5" aria-hidden="true" /> Start with Discord</Link>
        </div>
      </section>
    </>
  );
}
