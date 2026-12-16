import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageTitle } from '@/components/dashboard';
import { can, requireUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { MEDICAL_QUESTIONS } from '@/lib/membership/rules';
import { viewMedical } from '@/lib/membership/staff';
import { safetyPlanAction } from '../../actions';

export const dynamic = 'force-dynamic';

export default async function Medical({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireUser();
  if (!can(user, 'safeguarding.manage')) redirect('/staff/members/applications?error=Only the Safeguarding Officer can open medical information.');
  const { id } = await params;
  const sp = await searchParams;
  await connectDb();
  const { app, medical: m, safetyPlan, reviewedAt, reviewedBy } = await viewMedical(user, id);
  const name = [app.details?.first, app.details?.surname].filter(Boolean).join(' ');
  const row = (k: string, v?: string) => (
    <div className="grid grid-cols-[180px_1fr] gap-4 py-1.5 text-sm">
      <dt className="text-slate-500">{k}</dt>
      <dd className="whitespace-pre-wrap">{v || '—'}</dd>
    </div>
  );
  return (
    <>
      <PageTitle
        title={`Medical · ${name}`}
        intro={`${app.applicationNo} · ${app.category === 'junior' ? 'Junior' : 'Adult'}. Confidential. This view has been recorded in the Audit Log.`}
      />
      <Link href={`/staff/members/applications?id=${id}`} className="text-sm font-semibold text-saltire underline">
        ← Back to application
      </Link>
      {sp.ok && (
        <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-300">
          {sp.ok}
        </p>
      )}
      {sp.error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 ring-1 ring-red-300">
          {sp.error}
        </p>
      )}
      {!m ? (
        <p className="mt-4 rounded-xl bg-white p-5 text-sm ring-1 ring-slate-200">No medical answers saved.</p>
      ) : (
        <>
          <section className="mt-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h2 className="mb-3 font-display text-sm font-bold uppercase tracking-wide">Health questions</h2>
            <ul className="divide-y divide-slate-100">
              {MEDICAL_QUESTIONS.map((q, i) => {
                const yes = m.answers[i] === true;
                return (
                  <li key={q} className={`flex items-center justify-between gap-3 px-2 py-2 text-sm ${yes ? 'bg-amber-50 font-semibold' : ''}`}>
                    <span>{q}</span>
                    <span className={`rounded px-2 py-0.5 text-xs font-bold ring-1 ${yes ? 'text-amber-800 ring-amber-400' : 'text-slate-500 ring-slate-300'}`}>
                      {yes ? 'YES' : 'No'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="mt-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h2 className="mb-3 font-display text-sm font-bold uppercase tracking-wide">Details</h2>
            <dl>
              {row('Details', m.details)}
              {row('Medication', m.medication)}
              {row('Medication kept', m.medicationLocation)}
              {row('Emergency plan', m.emergencyPlan)}
              {row('Private chat wanted', m.privateChat ? 'Yes' : 'No')}
              {row('GP', [m.gp?.name, m.gp?.practice, m.gp?.address, m.gp?.phone].filter(Boolean).join(' · '))}
            </dl>
          </section>
        </>
      )}
      <section className="mt-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-amber-300">
        <h2 className="mb-1 font-display text-sm font-bold uppercase tracking-wide">Safety plan for events</h2>
        <p className="mb-3 text-xs text-slate-500">
          {reviewedAt ? `Last reviewed ${new Date(reviewedAt).toLocaleString('en-GB', { timeZone: 'Europe/London' })} by ${reviewedBy}` : 'Not reviewed yet'}
        </p>
        <form action={safetyPlanAction}>
          <input type="hidden" name="id" value={id} />
          <label className="block text-sm font-semibold">
            What staff need to know or do at events (keep it short, no diagnosis)
            <textarea name="plan" rows={4} maxLength={1000} defaultValue={safetyPlan} className="mt-1 block w-full rounded-md border px-3 py-2 text-sm" />
          </label>
          <button type="submit" className="mt-3 inline-flex h-10 items-center rounded-md bg-saltire px-4 text-sm font-semibold text-white">
            Save safety plan
          </button>
        </form>
      </section>
    </>
  );
}
