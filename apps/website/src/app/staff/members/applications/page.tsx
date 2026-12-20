import Link from 'next/link';
import { Fragment } from 'react';
import { isValidObjectId } from 'mongoose';
import { redirect } from 'next/navigation';
import { AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import { PageTitle } from '@/components/dashboard';
import { SectionTabs, allowedTabs } from '@/components/SectionTabs';
import { can, requireUser } from '@/lib/auth/session';
import { connectDb } from '@/lib/db';
import { getRulesState } from '@/lib/discord-roster';
import { ageFromDob, MEDIA_ITEMS, RULE_PARTS } from '@/lib/membership/rules';
import { MembershipApplication } from '@/lib/membership/models';
import { INFO_ITEMS } from '@/lib/membership/service';
import { canApprove, canReview, listQueue } from '@/lib/membership/staff';
import { Account } from '@/lib/models';
import { MEMBERSHIP_STATUSES, MEMBERSHIP_STATUS_LABELS } from '@/lib/rbac';
import { changeMembershipStatus } from '../../actions';
import { approveAction, declineAction, holdAction, infoAction } from './actions';

export const dynamic = 'force-dynamic';

type SP = { id?: string; kind?: string; stage?: string; ok?: string; error?: string };
const STAGE: Record<string, [string, string]> = {
  submitted: ['New', 'text-sky-700'],
  info: ['Waiting for applicant', 'text-orange-600'],
  approved: ['Approved · awaiting payment', 'text-violet-700'],
  paid_claimed: ['Says paid · Treasurer to check', 'text-amber-700'],
  active: ['Active member', 'text-emerald-700'],
  declined: ['Declined', 'text-red-600'],
};
const when = (d?: Date | string | null) =>
  d
    ? new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—';
const day = (d?: Date | string | null) =>
  d ? new Date(d).toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const card = 'mt-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200';
const h2 = 'mb-3 font-display text-sm font-bold uppercase tracking-wide text-ink';
const btn = 'inline-flex h-10 items-center rounded-md px-4 text-sm font-semibold';
const input = 'mt-1 block w-full rounded-md border px-3 py-2 text-sm';

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[150px_1fr] gap-x-4 gap-y-1.5 text-sm">
      {rows.map(([k, v]) => (
        <Fragment key={k}>
          <dt className="text-slate-500">{k}</dt>
          <dd>{v || '—'}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

export default async function Applications({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  if (!can(user, 'members.approve') && !can(user, 'safeguarding.manage')) redirect('/portal?denied=1');
  const sp = await searchParams;
  await connectDb();
  const queue = await listQueue();
  const inKind = queue.filter((a) => !sp.kind || a.category === sp.kind);
  const shown = inKind.filter((a) => !sp.stage || a.stage === sp.stage);
  const selId = sp.id && isValidObjectId(sp.id) ? sp.id : shown[0] ? String(shown[0]._id) : null;
  const app = selId ? await MembershipApplication.findById(selId).lean() : null;
  const account = app ? await Account.findOne({ sdkAccountId: app.accountId }, { discordUsername: 1, inGuild: 1, sdkMemberId: 1 }).lean() : null;
  const rules = app ? await getRulesState([app.discordId]) : null;
  const link = (over: Partial<SP>) =>
    `/staff/members/applications?${new URLSearchParams(Object.entries({ kind: sp.kind ?? '', stage: sp.stage ?? '', ...over }).filter(([, v]) => v) as [string, string][]).toString()}`;
  const others = can(user, 'members.approve')
    ? await Account.find(
        { membershipStatus: { $in: ['active', 'expired', 'suspended', 'cancelled', 'guest'] } },
        { sdkAccountId: 1, sdkMemberId: 1, discordUsername: 1, discordDisplayName: 1, membershipStatus: 1 },
      )
        .sort({ discordDisplayName: 1 })
        .limit(300)
        .lean()
    : [];

  return (
    <>
      <PageTitle
        title="Members"
        intro="Review membership applications. Juniors are approved by the Safeguarding Officer after contacting a parent or guardian."
      />
      <SectionTabs
        current="/staff/members/applications"
        tabs={allowedTabs(user.permissions, [
          { href: '/staff/members', label: 'Members List', perm: 'members.read' },
          {
            href: '/staff/members/applications',
            label: 'Applications',
            perm: 'members.approve',
            badge: queue.filter((a) => a.stage === 'submitted' || a.stage === 'paid_claimed').length,
          },
        ])}
      />
      {sp.ok && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-300">
          {sp.ok}
        </p>
      )}
      {sp.error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700 ring-1 ring-red-300">
          {sp.error}
        </p>
      )}

      <div className="flex flex-wrap items-start gap-5">
        <section aria-label="Applications" className="w-full rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 lg:w-[380px]">
          <nav className="grid grid-cols-3 gap-1.5">
            {[
              ['', 'All'],
              ['adult', 'Adult'],
              ['junior', 'Junior'],
            ].map(([k, l]) => (
              <Link
                key={k}
                href={link({ kind: k, id: '' })}
                aria-current={(sp.kind ?? '') === k ? 'page' : undefined}
                className={`rounded-md py-2 text-center text-sm font-bold ring-1 ${(sp.kind ?? '') === k ? 'bg-saltire text-white ring-saltire' : 'ring-slate-300'}`}
              >
                {l}
              </Link>
            ))}
          </nav>
          <nav className="mt-2 flex flex-wrap gap-1.5">
            {[
              ['', 'All'],
              ['submitted', 'New'],
              ['info', 'Waiting for applicant'],
              ['approved', 'Awaiting payment'],
              ['paid_claimed', 'Says paid'],
            ].map(([k, l]) => (
              <Link
                key={k}
                href={link({ stage: k, id: '' })}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${(sp.stage ?? '') === k ? 'bg-saltire text-white ring-saltire' : 'ring-slate-300'}`}
              >
                {l} ({inKind.filter((a) => !k || a.stage === k).length})
              </Link>
            ))}
          </nav>
          {shown.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No applications here.</p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {shown.map((a) => {
                const on = String(a._id) === selId;
                return (
                  <li key={String(a._id)}>
                    <Link
                      href={link({ id: String(a._id) })}
                      aria-current={on ? 'true' : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ring-1 ${on ? 'bg-blue-50 ring-[#58b7ff]' : 'ring-slate-200 hover:ring-[#58b7ff]'}`}
                    >
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-sm text-ink">{[a.details?.first, a.details?.surname].filter(Boolean).join(' ') || '—'}</strong>
                        <span className="text-xs text-slate-500">
                          <span className="font-mono">{a.applicationNo}</span> · {day(a.submittedAt)}
                        </span>
                      </span>
                      <span className="text-right">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-white ${a.category === 'junior' ? 'bg-amber-700' : 'bg-saltire'}`}
                        >
                          {a.category.toUpperCase()}
                        </span>
                        {a.kind === 'renewal' && (
                          <span className="ml-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-emerald-700 ring-1 ring-emerald-400">
                            RENEWAL
                          </span>
                        )}
                        <span className={`mt-1 block text-xs font-bold ${STAGE[a.stage]?.[1]}`}>{STAGE[a.stage]?.[0]}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {app ? (
          (() => {
            const name = [app.details?.first, app.details?.middle, app.details?.surname].filter(Boolean).join(' ');
            const junior = app.category === 'junior';
            const age = ageFromDob(app.details?.dob ?? '');
            const acc = rules?.accepted.get(app.discordId);
            const sgDone = !junior || ['approved', 'paid_claimed', 'active'].includes(app.stage);
            const mayReview = canReview(user, app);
            const mayApprove = canApprove(user, app);
            const g = app.contacts?.guardian;
            const nok = app.contacts?.nok;
            const em = app.contacts?.emergency;
            const check = (ok: boolean, title: string, note: string) => (
              <li className="flex items-start gap-2.5 text-sm">
                {ok ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
                )}
                <span>
                  <strong>{title}</strong>
                  <span className="block text-xs text-slate-500">{note}</span>
                </span>
              </li>
            );
            const addr = (a?: { address?: string; town?: string; postcode?: string; country?: string }) =>
              [a?.address, a?.town, a?.postcode, a?.country].filter(Boolean).join(', ');
            return (
              <div className="min-w-0 flex-1">
                <section className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs text-slate-500">
                        {app.applicationNo} · submitted {when(app.submittedAt)}
                      </p>
                      <h2 className="mt-1 font-display text-3xl font-bold">{name}</h2>
                      <p className="mt-1 text-sm">
                        <span className={`rounded px-2 py-0.5 text-xs font-extrabold tracking-wider text-white ${junior ? 'bg-amber-700' : 'bg-saltire'}`}>
                          {junior ? 'JUNIOR MEMBER (14–17)' : 'ADULT MEMBER (18+)'}
                        </span>{' '}
                        {app.kind === 'renewal' && (
                          <span className="ml-1 rounded px-2 py-0.5 text-xs font-extrabold tracking-wider text-emerald-700 ring-1 ring-emerald-400">
                            RENEWAL
                          </span>
                        )}
                        <span className={`ml-2 font-bold ${STAGE[app.stage]?.[1]}`}>{STAGE[app.stage]?.[0]}</span>
                      </p>
                    </div>
                    {app.stage === 'submitted' && mayReview && (
                      <div className="flex flex-wrap items-start gap-2">
                        {!junior && mayApprove && (
                          <form action={approveAction}>
                            <input type="hidden" name="id" value={selId!} />
                            <button type="submit" className={`${btn} bg-saltire text-white hover:bg-saltire-dark`}>
                              Approve
                            </button>
                          </form>
                        )}
                        <details className="relative">
                          <summary className={`${btn} cursor-pointer list-none ring-1 ring-slate-300`}>Ask for more info</summary>
                          <form
                            action={infoAction}
                            className="absolute right-0 z-10 mt-2 w-[min(90vw,420px)] rounded-xl bg-white p-4 shadow-xl ring-1 ring-slate-300"
                          >
                            <input type="hidden" name="id" value={selId!} />
                            <p className="text-sm font-semibold">What needs fixing? The applicant can only change these parts.</p>
                            {Object.keys(INFO_ITEMS)
                              .filter((i) => junior || (!i.startsWith('Parent') && !i.startsWith('Guardian')))
                              .map((i) => (
                                <label key={i} className="mt-2 flex items-center gap-2 text-sm">
                                  <input type="checkbox" name="items" value={i} className="h-4 w-4" />
                                  {i}
                                </label>
                              ))}
                            <label className="mt-3 block text-sm font-semibold">
                              Message to the applicant
                              <textarea
                                name="message"
                                rows={4}
                                maxLength={1500}
                                defaultValue={`Hello ${app.details?.first ?? ''}, thank you for your application. Please check and update the parts listed, then send it again. Your place in the queue is kept.`}
                                className={input}
                              />
                            </label>
                            <button type="submit" className={`${btn} mt-3 bg-saltire text-white`}>
                              Send to Member Portal
                            </button>
                          </form>
                        </details>
                        <details className="relative">
                          <summary className={`${btn} cursor-pointer list-none text-red-600 ring-1 ring-red-300`}>Decline</summary>
                          <form
                            action={declineAction}
                            className="absolute right-0 z-10 mt-2 w-[min(90vw,420px)] rounded-xl bg-white p-4 shadow-xl ring-1 ring-red-300"
                          >
                            <input type="hidden" name="id" value={selId!} />
                            <label className="block text-sm font-semibold">
                              Reason (private, staff only)
                              <textarea name="reason" required minLength={3} rows={3} maxLength={1000} className={input} />
                            </label>
                            <label className="mt-3 block text-sm font-semibold">
                              Message to the applicant
                              <textarea
                                name="message"
                                rows={3}
                                maxLength={1500}
                                defaultValue="Thank you for applying. Unfortunately we cannot accept your application at this time. Please contact the Membership Officer if you have any questions."
                                className={input}
                              />
                            </label>
                            <button type="submit" className={`${btn} mt-3 bg-red-700 text-white`}>
                              Decline application
                            </button>
                          </form>
                        </details>
                      </div>
                    )}
                  </div>
                  <ol className="mt-4 flex flex-wrap gap-1.5">
                    {(junior
                      ? [
                          ['Submitted', true],
                          ['Safeguarding confirmed', sgDone],
                          ['Approved', sgDone && app.stage !== 'submitted'],
                          ['Paid', app.stage === 'active'],
                          ['Active', app.stage === 'active'],
                        ]
                      : [
                          ['Submitted', true],
                          ['Approved', ['approved', 'paid_claimed', 'active'].includes(app.stage)],
                          ['Paid', app.stage === 'active'],
                          ['Active', app.stage === 'active'],
                        ]
                    ).map(([l, ok]) => (
                      <li
                        key={String(l)}
                        className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${ok ? 'text-emerald-700 ring-emerald-300' : 'text-slate-500 ring-slate-300'}`}
                      >
                        {ok ? '✓' : '○'} {l}
                      </li>
                    ))}
                  </ol>
                  {app.stage === 'info' && app.infoRequest && (
                    <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300">
                      Waiting for the applicant to update: <strong>{app.infoRequest.items.join(', ')}</strong> (asked {day(app.infoRequest.at)} by{' '}
                      {app.infoRequest.by}).
                    </p>
                  )}
                </section>

                <section className={card}>
                  <h2 className={h2}>Checks</h2>
                  <ul className="grid gap-2">
                    {check(
                      age !== null && (junior ? age >= 14 && age <= 17 : age >= 18),
                      'Age matches category',
                      age === null ? 'Date of birth not readable' : `Age ${age}: ${junior ? 'junior (14–17)' : 'adult (18+)'}`,
                    )}
                    {check(!!account?.inGuild, 'In the SDK Discord server', `@${account?.discordUsername ?? '?'} · Member ID ${account?.sdkMemberId ?? '?'}`)}
                    {check(!!acc, 'Discord rules accepted', acc ? `Accepted ${day(acc.acceptedAt)}` : 'Not accepted in Discord yet')}
                    {check(
                      RULE_PARTS.every(([k]) => app.declaration?.readAt?.[k]),
                      'Rules and safety read',
                      'All four parts, with times below',
                    )}
                    {check(!!app.declaration?.agreed, 'Declaration signed', `Typed “${app.declaration?.signName ?? ''}”`)}
                    {junior &&
                      check(
                        !!app.guardian?.confirmed && !!app.guardian?.signatureId,
                        'Parent / guardian signed',
                        app.guardian?.method === 'upload' ? 'Uploaded a signed page' : 'Signed on screen',
                      )}
                    {junior && check(sgDone, 'Safeguarding Officer confirmed with parent', sgDone ? 'Done' : 'Required before approval')}
                  </ul>
                </section>

                {junior && (
                  <section className={`${card} ring-amber-300`}>
                    <h2 className={h2}>
                      Parent / guardian consent <span className="text-amber-700">(junior)</span>
                    </h2>
                    <div className="flex flex-wrap gap-6">
                      <div className="min-w-[260px] flex-1">
                        <Rows
                          rows={[
                            ['Name', g?.full],
                            ['Relationship', g?.rel],
                            ['Mobile', g?.mobile],
                            ['Email', g?.email || 'not given'],
                            ['Address', g?.sameAddress ? 'Same as applicant' : addr(g)],
                            ['Typed name', app.guardian?.signName || (app.guardian?.method === 'upload' ? 'On the uploaded page' : '—')],
                            ['Signed', when(app.guardian?.signedAt)],
                          ]}
                        />
                      </div>
                      {app.guardian?.signatureId && (
                        <div className="min-w-[240px] flex-1">
                          <p className="mb-1 text-xs text-slate-500">{app.guardian.method === 'upload' ? 'Uploaded signed page' : 'Signature'}</p>
                          <a
                            href={`/api/membership/signature/${app.guardian.signatureId}`}
                            target="_blank"
                            rel="noopener"
                            className="block rounded-lg bg-white p-2 ring-1 ring-slate-300"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`/api/membership/signature/${app.guardian.signatureId}`}
                              alt="Parent or guardian signature"
                              className="max-h-40 w-full object-contain"
                            />
                          </a>
                        </div>
                      )}
                    </div>
                    <h3 className="mt-4 text-sm font-bold">Photos and media choices</h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {MEDIA_ITEMS.map(([k, l]) => {
                        const v = app.guardian?.media?.[k];
                        return (
                          <span
                            key={k}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold ring-1 ${v ? 'text-emerald-700 ring-emerald-300' : 'text-red-600 ring-red-300'}`}
                          >
                            {v ? '✓' : '✗'} {l}: {v ? 'Yes' : 'No'}
                          </span>
                        );
                      })}
                    </div>
                    <div className={`mt-4 rounded-lg p-4 ring-1 ${sgDone ? 'ring-emerald-300' : 'ring-amber-300'}`}>
                      <p className="font-bold">Safeguarding Officer: confirm with the parent / guardian, then approve</p>
                      {app.stage === 'submitted' ? (
                        can(user, 'safeguarding.manage') ? (
                          <form action={approveAction} className="mt-2 grid gap-3 sm:grid-cols-2">
                            <input type="hidden" name="id" value={selId!} />
                            <label className="text-sm font-semibold">
                              How did you contact them?
                              <select name="method" required className={input}>
                                <option>Video call</option>
                                <option>In person</option>
                                <option>Text message</option>
                                <option>Email</option>
                              </select>
                            </label>
                            <label className="text-sm font-semibold">
                              Date
                              <input type="date" name="date" required defaultValue={new Date().toISOString().slice(0, 10)} className={input} />
                            </label>
                            <label className="text-sm font-semibold sm:col-span-2">
                              Private note (Safeguarding Officer only)
                              <textarea name="note" rows={2} maxLength={1000} defaultValue={app.safeguarding?.note ?? ''} className={input} />
                            </label>
                            <div className="flex flex-wrap gap-2 sm:col-span-2">
                              <button type="submit" className={`${btn} bg-saltire text-white`}>
                                Parent confirmed: approve junior
                              </button>
                              <button type="submit" formAction={holdAction} formNoValidate className={`${btn} ring-1 ring-slate-300`}>
                                Concern: hold (save note only)
                              </button>
                            </div>
                          </form>
                        ) : (
                          <p className="mt-1 text-sm text-slate-600">Waiting for the Safeguarding Officer. Only she can approve a junior.</p>
                        )
                      ) : sgDone && app.safeguarding ? (
                        <p className="mt-1 text-sm font-semibold text-emerald-700">
                          ✓ Confirmed by {app.safeguarding.by} · {app.safeguarding.method.toLowerCase()} · {app.safeguarding.date}
                        </p>
                      ) : null}
                      {app.safeguarding?.note && can(user, 'safeguarding.manage') && (
                        <p className="mt-2 rounded bg-mist p-2 text-xs">Private note: {app.safeguarding.note}</p>
                      )}
                    </div>
                  </section>
                )}

                <section className={card}>
                  <h2 className={h2}>Applicant details</h2>
                  <div className="flex flex-wrap gap-6">
                    <div className="min-w-[280px] flex-1">
                      <Rows
                        rows={[
                          ['Date of birth', `${app.details?.dob} (age ${age ?? '?'})`],
                          ['Email', app.details?.email],
                          ['Mobile', app.details?.mobile],
                          ['Address', addr(app.details)],
                          ['Contact by', app.details?.contactBy?.join(', ')],
                        ]}
                      />
                    </div>
                    <div className="min-w-[280px] flex-1">
                      <Rows
                        rows={[
                          ['Next of kin', `${nok?.first ?? ''} ${nok?.surname ?? ''} (${nok?.rel ?? ''})`],
                          ['NOK mobile', nok?.mobile],
                          ['NOK address', addr(nok)],
                          ['Emergency', app.contacts?.emergencySame ? 'Same as next of kin' : `${em?.name} (${em?.rel}) · ${em?.mobile}`],
                        ]}
                      />
                    </div>
                  </div>
                </section>

                <section className={`${card} ring-amber-300`}>
                  <h2 className={h2}>🔒 Medical &amp; access</h2>
                  <p className="text-sm">
                    <strong>Communication:</strong> {app.access?.communication?.join(', ') || '—'} · <strong>At events:</strong>{' '}
                    {app.access?.support?.join(', ') || '—'}
                    {app.access?.otherAdjustments ? ` · ${app.access.otherAdjustments}` : ''}
                  </p>
                  <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-300">
                    <Lock className="mr-1 inline h-4 w-4" aria-hidden="true" />
                    Medical answers are encrypted. Only the Safeguarding Officer can open them, and every view is recorded in the Audit Log.{' '}
                    {can(user, 'safeguarding.manage') && (
                      <Link href={`/staff/members/applications/${selId}/medical`} className="font-semibold underline">
                        Open (Safeguarding Officer)
                      </Link>
                    )}
                  </p>
                </section>

                <section className={card}>
                  <h2 className={h2}>Rules read and declaration</h2>
                  <Rows
                    rows={[
                      ...RULE_PARTS.map(
                        ([k, t]) => [t, app.declaration?.readAt?.[k] ? `✓ read ${when(app.declaration.readAt[k])}` : 'Not read'] as [string, string],
                      ),
                      [
                        'Declaration',
                        app.declaration?.agreed ? `✓ agreed, signed “${app.declaration.signName}” ${when(app.declaration.signedAt)}` : 'Not signed',
                      ],
                    ]}
                  />
                </section>

                <section className={card}>
                  <h2 className={h2}>History</h2>
                  <ol className="space-y-1 text-sm">
                    {[...(app.history ?? [])].reverse().map((h, k) => (
                      <li key={k}>
                        <span className="text-slate-500">{when(h.at)}</span> · {h.text} <span className="text-slate-500">({h.by})</span>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            );
          })()
        ) : (
          <p className="flex-1 rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-600">Choose an application to review it.</p>
        )}
      </div>

      {others.length > 0 && (
        <details className="mt-8 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <summary className="cursor-pointer text-sm font-semibold text-saltire">Change another member&apos;s status (suspend, expire, cancel…)</summary>
          <ul className="mt-3 divide-y divide-slate-100">
            {others.map((a) => (
              <li key={a.sdkAccountId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-semibold text-ink">{a.discordDisplayName ?? a.discordUsername}</span>{' '}
                  <span className="font-mono text-xs text-slate-500">{a.sdkMemberId}</span>
                </span>
                <form action={changeMembershipStatus} className="flex items-center gap-2">
                  <input type="hidden" name="accountId" value={a.sdkAccountId} />
                  <label className="sr-only" htmlFor={`st-${a.sdkAccountId}`}>
                    Status for {a.discordDisplayName ?? a.discordUsername}
                  </label>
                  <select id={`st-${a.sdkAccountId}`} name="status" defaultValue={a.membershipStatus} className="h-9 rounded border px-2 text-sm">
                    {MEMBERSHIP_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {MEMBERSHIP_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="h-9 rounded bg-saltire px-3 text-xs font-semibold text-white">
                    Save
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
