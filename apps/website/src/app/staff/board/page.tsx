import Image from 'next/image';
import { Lock, Trash2 } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { audit } from '@/lib/audit';
import { requirePermission } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { BoardTask, COI_LABEL, PVG_LABEL, TASK_LABEL, TRAINING_LABEL, TrusteeRecord, checkTone, type TrusteeRecordDoc } from '@/lib/board';
import { listManagement } from '@/lib/management';
import { addBoardTask, deleteBoardTask, saveTrusteeRecord, setBoardTaskStatus } from './actions';

export const dynamic = 'force-dynamic';

const TONE = { green: 'bg-emerald-50 text-emerald-700 ring-emerald-200', amber: 'bg-amber-50 text-amber-700 ring-amber-200', red: 'bg-red-50 text-red-700 ring-red-300', grey: 'text-slate-500 ring-slate-200' } as const;
const Pill = ({ tone, children }: { tone: keyof typeof TONE; children: React.ReactNode }) => <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${TONE[tone]}`}>{children}</span>;
const d = (v?: Date | null) => (v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric' }) : null);
const iso = (v?: Date | null) => (v ? new Date(v).toISOString().slice(0, 10) : '');
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';

export default async function BoardPage() {
  const user = await requirePermission('governance.read');
  const canEdit = user.permissions.includes('meetings.manage');
  await connectDb();
  const trustees = (await listManagement({ publishedOnly: false })).filter((p) => p.group === 'trustee');
  const records = new Map((await TrusteeRecord.find({ profileId: { $in: trustees.map((t) => t.id) } }).lean()).map((r) => [r.profileId, r]));
  const tasks = await BoardTask.find().sort({ status: 1, dueAt: 1, createdAt: -1 }).limit(100).lean();
  await audit({ actorAccountId: user.accountId, actorDiscordId: user.discordId, action: 'board.viewed' });

  const rec = (id: string): Partial<TrusteeRecordDoc> => records.get(id) ?? {};
  const noPvg = trustees.filter((t) => rec(t.id).pvgStatus !== 'done').length;
  const noTraining = trustees.filter((t) => rec(t.id).trainingStatus !== 'done').length;
  const coiDue = trustees.filter((t) => rec(t.id).coiStatus !== 'declared').length;
  const soon = trustees.filter((t) => { const r = rec(t.id); return checkTone(true, r.pvgRenewalDue) === 'amber' || checkTone(true, r.trainingRenewalDue) === 'amber'; }).length;

  return (
    <>
      <PageTitle title="Board of Trustees" intro="Trustee records, safeguarding checks and board tasks. Names and roles come from Management Profiles." />

      <section aria-label="Trustees" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {trustees.map((t) => {
          const r = rec(t.id);
          const pvgTone = r.pvgStatus === 'applied' ? 'amber' : checkTone(r.pvgStatus === 'done', r.pvgRenewalDue);
          const trTone = r.trainingStatus === 'booked' ? 'amber' : checkTone(r.trainingStatus === 'done', r.trainingRenewalDue);
          return (
            <article key={t.id} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <div className="flex items-center gap-3">
                {t.photoUrl ? <Image src={t.photoUrl} alt="" width={48} height={48} unoptimized className="h-12 w-12 rounded-full object-cover" />
                  : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-saltire font-bold text-white">{t.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>}
                <div className="min-w-0"><h2 className="truncate text-lg font-semibold text-ink">{t.name}</h2><p className="text-sm font-semibold text-saltire">{t.position}</p></div>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Appointed</dt><dd className="text-ink">{d(r.appointedAt) ?? '—'}</dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">PVG check</dt><dd><Pill tone={pvgTone}>{PVG_LABEL[r.pvgStatus ?? 'not_recorded']}{r.pvgRenewalDue ? ` · renew ${d(r.pvgRenewalDue)}` : ''}</Pill></dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Safeguarding training</dt><dd><Pill tone={trTone}>{TRAINING_LABEL[r.trainingStatus ?? 'needed']}{r.trainingLevel ? ` · ${r.trainingLevel}` : ''}</Pill></dd></div>
                <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Conflict of interest</dt><dd><Pill tone={r.coiStatus === 'declared' ? 'green' : 'amber'}>{COI_LABEL[r.coiStatus ?? 'due']}{r.coiDate ? ` · ${d(r.coiDate)}` : ''}</Pill></dd></div>
              </dl>
              {canEdit && (
                <details className="mt-4 rounded-lg ring-1 ring-slate-200">
                  <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-saltire">Edit record</summary>
                  <form action={saveTrusteeRecord} className="grid grid-cols-2 gap-3 p-3 text-sm">
                    <input type="hidden" name="profileId" value={t.id} />
                    <label className="font-semibold">Appointed<input type="date" name="appointedAt" defaultValue={iso(r.appointedAt)} className={field} /></label>
                    <label className="font-semibold">Term ends<input type="date" name="termEndsAt" defaultValue={iso(r.termEndsAt)} className={field} /></label>
                    <label className="font-semibold">PVG<select name="pvgStatus" defaultValue={r.pvgStatus ?? 'not_recorded'} className={field}><option value="not_recorded">Not recorded</option><option value="applied">Applied</option><option value="done">Done</option></select></label>
                    <label className="font-semibold">PVG date<input type="date" name="pvgDate" defaultValue={iso(r.pvgDate)} className={field} /></label>
                    <label className="col-span-2 font-semibold">PVG renewal due<input type="date" name="pvgRenewalDue" defaultValue={iso(r.pvgRenewalDue)} className={field} /></label>
                    <label className="font-semibold">Training<select name="trainingStatus" defaultValue={r.trainingStatus ?? 'needed'} className={field}><option value="needed">Needed</option><option value="booked">Booked</option><option value="done">Done</option></select></label>
                    <label className="font-semibold">Level<input name="trainingLevel" maxLength={60} placeholder="e.g. Level 3" defaultValue={r.trainingLevel ?? ''} className={field} /></label>
                    <label className="font-semibold">Training date<input type="date" name="trainingDate" defaultValue={iso(r.trainingDate)} className={field} /></label>
                    <label className="font-semibold">Renewal due<input type="date" name="trainingRenewalDue" defaultValue={iso(r.trainingRenewalDue)} className={field} /></label>
                    <label className="font-semibold">Conflict of interest<select name="coiStatus" defaultValue={r.coiStatus ?? 'due'} className={field}><option value="due">Due</option><option value="declared">Declared</option></select></label>
                    <label className="font-semibold">Declared on<input type="date" name="coiDate" defaultValue={iso(r.coiDate)} className={field} /></label>
                    <button type="submit" className="col-span-2 h-10 rounded-md bg-saltire text-sm font-semibold text-white hover:bg-saltire-dark">Save record</button>
                  </form>
                </details>
              )}
            </article>
          );
        })}
        {trustees.length === 0 && <p className="text-slate-500">No trustees yet. Add them in Management Profiles (group: Board of Trustees).</p>}
      </section>

      <div className="mt-6 flex flex-wrap items-start gap-5">
        <section className="min-w-0 flex-[999_1_520px] rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Board tasks</h2>
          {tasks.length === 0 ? <p className="mt-3 text-sm text-slate-500">No tasks yet.</p> : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <caption className="sr-only">Board tasks</caption>
                <thead><tr className="border-b border-slate-200 text-xs uppercase text-slate-500"><th scope="col" className="px-2 py-2">Task</th><th scope="col" className="px-2 py-2">Owner</th><th scope="col" className="px-2 py-2">Due</th><th scope="col" className="px-2 py-2">Status</th>{canEdit && <th scope="col" className="px-2 py-2"><span className="sr-only">Delete</span></th>}</tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {tasks.map((t) => (
                    <tr key={String(t._id)}>
                      <td className="px-2 py-2.5 text-ink">{t.title}</td>
                      <td className="px-2 py-2.5">{t.owner || '—'}</td>
                      <td className="px-2 py-2.5">{d(t.dueAt) ?? '—'}</td>
                      <td className="px-2 py-2.5">
                        {canEdit ? (
                          <form action={setBoardTaskStatus} className="flex gap-1.5">
                            <input type="hidden" name="id" value={String(t._id)} />
                            <label className="sr-only" htmlFor={`ts-${String(t._id)}`}>Status</label>
                            <select id={`ts-${String(t._id)}`} name="status" defaultValue={t.status} className="h-8 rounded border px-1 text-xs"><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="done">Done</option></select>
                            <button type="submit" className="h-8 rounded bg-saltire px-2 text-xs font-semibold text-white">Save</button>
                          </form>
                        ) : <Pill tone={t.status === 'done' ? 'green' : t.status === 'in_progress' ? 'amber' : 'grey'}>{TASK_LABEL[t.status]}</Pill>}
                      </td>
                      {canEdit && (
                        <td className="px-2 py-2.5 text-right">
                          <form action={deleteBoardTask}><input type="hidden" name="id" value={String(t._id)} />
                            <button type="submit" aria-label={`Delete task: ${t.title}`} className="rounded p-1.5 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                          </form>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {canEdit && (
            <form action={addBoardTask} className="mt-4 grid gap-2 sm:grid-cols-[1fr_180px_150px_auto] sm:items-end">
              <label className="text-sm font-semibold">New task<input name="title" required maxLength={200} className={field} /></label>
              <label className="text-sm font-semibold">Owner<input name="owner" maxLength={80} className={field} /></label>
              <label className="text-sm font-semibold">Due<input type="date" name="dueAt" className={field} /></label>
              <button type="submit" className="h-10 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark">Add task</button>
            </form>
          )}
        </section>

        <section className="w-full max-w-sm flex-[1_1_300px] rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Checks due</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {noPvg > 0 && <li className="rounded-lg bg-red-50 p-3 ring-1 ring-red-300">{noPvg} trustee{noPvg === 1 ? '' : 's'} without a completed PVG check</li>}
            {noTraining > 0 && <li className="rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200">{noTraining} trustee{noTraining === 1 ? '' : 's'} need safeguarding training</li>}
            {coiDue > 0 && <li className="rounded-lg bg-blue-50 p-3 ring-1 ring-blue-200">{coiDue} conflict of interest declaration{coiDue === 1 ? '' : 's'} due</li>}
            {soon > 0 && <li className="rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200">{soon} renewal{soon === 1 ? '' : 's'} due within 60 days</li>}
            {noPvg + noTraining + coiDue + soon === 0 && <li className="rounded-lg bg-emerald-50 p-3 ring-1 ring-emerald-200">All checks are up to date.</li>}
          </ul>
          <p className="mt-4 flex items-start gap-1.5 text-xs text-slate-500"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Only status and dates are kept. Never upload PVG certificates or write certificate numbers here.</p>
          {!canEdit && <p className="mt-2 text-xs text-slate-500">The Chairperson or Secretary can update these records.</p>}
        </section>
      </div>
    </>
  );
}
