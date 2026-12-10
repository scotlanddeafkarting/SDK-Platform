import { PageTitle } from '@/components/dashboard';
import { requirePermission } from '@/lib/auth/session';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { connectDb } from '@/lib/db';
import { boardQuorum } from '@/lib/meetings';
import { CHOICE_LABEL, RESULT_LABEL, VOTE_TYPE_LABEL, Vote, tally, type Choice } from '@/lib/votes';
import { castBallot, closeVote, createVote } from './actions';

export const dynamic = 'force-dynamic';

const d = (v?: Date | null) => (v ? new Date(v).toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const card = 'rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'font-display text-sm font-bold uppercase tracking-wide text-ink';
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';
const CH: Record<Choice, string> = { for: 'border-emerald-500', against: 'border-red-500', abstain: 'border-slate-400' };
const CH_ON: Record<Choice, string> = { for: 'bg-emerald-50', against: 'bg-red-50', abstain: 'bg-mist' };
const RES_TONE = { passed: 'bg-emerald-50 text-emerald-700 ring-emerald-200', failed: 'bg-red-50 text-red-700 ring-red-300', no_quorum: 'bg-amber-50 text-amber-700 ring-amber-200', recorded: 'text-slate-500 ring-slate-200' } as const;

export default async function VotingPage() {
  const user = await requirePermission('governance.read');
  const canManage = user.permissions.includes('meetings.manage');
  const canVoteTrustee = user.permissions.includes('governance.vote');
  await connectDb();
  const [open, closed] = await Promise.all([
    Vote.find({ status: 'open' }).sort({ createdAt: -1 }).lean(),
    Vote.find({ status: 'closed' }).sort({ closedAt: -1 }).limit(100).lean(),
  ]);
  const quorum = boardQuorum();

  return (
    <>
      <PageTitle title="Meetings & Decisions" intro={`Formal votes and the decision record. Only trustees can vote on Board decisions; a trustee vote needs at least ${quorum} ballots.`} />
      <SectionTabs tabs={allowedTabs(user.permissions, [{ href: '/staff/meetings', label: 'Meetings', perm: 'governance.read' }, { href: '/staff/voting', label: 'Votes & Decisions', perm: 'governance.read' }])} current="/staff/voting" />
      <div className="flex flex-wrap items-start gap-5">
        <div className="min-w-0 flex-[999_1_560px] space-y-5">
          {open.length === 0 && <section className={card}><p className="text-slate-600">No open votes.</p></section>}
          {open.map((v) => {
            const t = tally(v);
            const mine = v.ballots.find((b) => b.accountId === user.accountId)?.choice;
            const canCast = v.type === 'poll' || (v.type === 'trustee' && canVoteTrustee);
            const pct = Math.min(100, Math.round((v.ballots.length / quorum) * 100));
            const id = String(v._id);
            return (
              <section key={id} className={`${card} border-t-4 border-t-saltire`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-saltire">Open · {VOTE_TYPE_LABEL[v.type]}{v.closesAt ? ` · closes ${d(v.closesAt)}` : ''}</p>
                    <h2 className="mt-1 text-2xl font-bold text-ink">{v.title}</h2>
                    {v.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{v.description}</p>}
                    <p className="mt-1 text-xs text-slate-500">Proposed by {v.proposedBy}</p>
                  </div>
                </div>

                {v.type === 'member' ? (
                  <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm ring-1 ring-blue-200">Member vote held at a meeting or elsewhere. The Chairperson or Secretary records the counts below when it closes.</p>
                ) : (
                  <>
                    {canCast ? (
                      <div className="mt-5">
                        <p className="text-sm font-semibold text-ink">{mine ? `Your vote: ${CHOICE_LABEL[mine]} — you can change it until the vote closes.` : 'Your vote'}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {(['for', 'against', 'abstain'] as const).map((c) => (
                            <form key={c} action={castBallot}>
                              <input type="hidden" name="id" value={id} /><input type="hidden" name="choice" value={c} />
                              <button type="submit" aria-pressed={mine === c} className={`h-12 min-w-[120px] rounded-lg border-2 px-4 text-[15px] font-bold text-ink ${CH[c]} ${mine === c ? CH_ON[c] : ''}`}>{CHOICE_LABEL[c]}</button>
                            </form>
                          ))}
                        </div>
                      </div>
                    ) : <p className="mt-4 text-sm text-slate-500">You can see this vote but only trustees can vote.</p>}

                    <div className="mt-5 grid grid-cols-3 gap-3">
                      {(['for', 'against', 'abstain'] as const).map((c) => (
                        <div key={c} className={`rounded-lg p-3 ring-1 ${c === 'for' ? 'bg-emerald-50 ring-emerald-200' : c === 'against' ? 'bg-red-50 ring-red-300' : 'bg-mist ring-slate-200'}`}>
                          <p className="text-xs font-bold uppercase text-slate-500">{CHOICE_LABEL[c]}</p><p className="mt-1 text-2xl font-bold text-ink">{t[c]}</p>
                        </div>
                      ))}
                    </div>
                    {v.type === 'trustee' && (
                      <div className="mt-4">
                        <div className="flex justify-between text-sm"><span className="font-semibold">Quorum</span><span className={`font-bold ${v.ballots.length >= quorum ? 'text-emerald-700' : 'text-amber-700'}`}>{v.ballots.length} of {quorum} trustee votes{v.ballots.length >= quorum ? ' — quorum met' : ''}</span></div>
                        <div role="img" aria-label={`${v.ballots.length} of ${quorum} trustee votes`} className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-mist ring-1 ring-slate-200">
                          <div className={`h-full ${v.ballots.length >= quorum ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )}
                    <p className="mt-3 text-xs text-slate-500">Voted: {v.ballots.length ? v.ballots.map((b) => b.name).join(', ') : 'nobody yet'}</p>
                  </>
                )}

                {canManage && (
                  <form action={closeVote} className="mt-5 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-4">
                    <input type="hidden" name="id" value={id} />
                    {v.type === 'member' && (
                      <>
                        <label className="text-sm font-semibold">For<input type="number" name="countFor" min={0} required className={`${field} w-24`} /></label>
                        <label className="text-sm font-semibold">Against<input type="number" name="countAgainst" min={0} required className={`${field} w-24`} /></label>
                        <label className="text-sm font-semibold">Abstain<input type="number" name="countAbstain" min={0} required className={`${field} w-24`} /></label>
                      </>
                    )}
                    <button type="submit" className="h-10 rounded-md border border-red-300 px-4 text-sm font-semibold text-red-700 hover:bg-red-50">Close vote and record result</button>
                  </form>
                )}
              </section>
            );
          })}

          {canManage && (
            <section className={card}>
              <h2 className={h2}>New vote</h2>
              <form action={createVote} className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold sm:col-span-2">Motion<input name="title" required maxLength={200} placeholder="e.g. Approve the safeguarding policy" className={field} /></label>
                <label className="text-sm font-semibold sm:col-span-2">Details (optional)<textarea name="description" rows={3} maxLength={2000} className="mt-1 block w-full rounded-md border p-2 text-sm" /></label>
                <label className="text-sm font-semibold">Type<select name="type" defaultValue="trustee" className={field}><option value="trustee">Trustee vote (binding)</option><option value="member">Member vote (record counts)</option><option value="poll">Poll (non-binding)</option></select></label>
                <label className="text-sm font-semibold">Closes (optional)<input type="datetime-local" name="closesAt" className={field} /></label>
                <button type="submit" className="h-11 rounded-md bg-saltire px-4 text-sm font-semibold text-white hover:bg-saltire-dark sm:w-fit">Open vote</button>
              </form>
            </section>
          )}
        </div>

        <section className={`${card} w-full max-w-md flex-[1_1_340px]`}>
          <h2 className={h2}>Decision record</h2>
          {closed.length === 0 ? <p className="mt-3 text-sm text-slate-500">No decisions recorded yet.</p> : (
            <ul className="mt-3 divide-y divide-slate-100">
              {closed.map((v) => {
                const t = tally(v);
                const r = v.result ?? 'recorded';
                return (
                  <li key={String(v._id)} className="py-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <strong className="text-ink">{v.title}</strong>
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${RES_TONE[r]}`}>{RESULT_LABEL[r]}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{VOTE_TYPE_LABEL[v.type]} · {d(v.closedAt)} · For {t.for} · Against {t.against} · Abstain {t.abstain}</p>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4 rounded-lg bg-blue-50 p-3 text-xs ring-1 ring-blue-200">
            <p className="font-semibold">How results are decided</p>
            <p className="mt-1 text-slate-600">More For than Against among votes cast. A trustee vote with fewer than {quorum} ballots is recorded as “No quorum”. Check this matches the SDK constitution.</p>
          </div>
        </section>
      </div>
    </>
  );
}
