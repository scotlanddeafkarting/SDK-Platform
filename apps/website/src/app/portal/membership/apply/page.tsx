import { redirect } from 'next/navigation';
import { PageTitle } from '@/components/dashboard';
import { requireUser } from '@/lib/auth/session';
import { encryptionReady } from '@/lib/membership/crypto';
import { STEPS } from '@/lib/membership/form';
import { canRenew, currentApplication, INFO_ITEMS, lastMembership, loadForm } from '@/lib/membership/service';
import { startAction, startRenewalAction } from './actions';
import { ApplyWizard } from './ApplyWizard';

export const dynamic = 'force-dynamic';

export default async function ApplyPage() {
  const user = await requireUser();
  if (!encryptionReady()) {
    return (<><PageTitle title="Membership Application 2027" /><p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-300">Applications are not open yet: the website is missing its encryption key (MEMBERSHIP_ENCRYPTION_KEY). Please contact SDK.</p></>);
  }
  const app = await currentApplication(user.accountId);
  if (app && !['draft', 'info'].includes(app.stage)) redirect('/portal/membership');

  if (!app && (await lastMembership(user.accountId))) {
    // Existing / past member: renew instead of a new application.
    if (!(await canRenew(user.accountId))) redirect('/portal/membership');
    return (
      <>
        <PageTitle title="Renew your membership" intro="Drive • Communicate • Belong." />
        <section className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="font-display text-3xl font-bold">Renew your SDK membership</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm">
            <li>Check your details, contacts and medical information. We have filled in what you told us last time.</li>
            <li>Read the rules and sign the declaration again{' '}(and parent / guardian consent again for juniors).</li>
            <li>SDK reviews your renewal, then you pay by bank transfer.</li>
          </ol>
          <p className="mt-3 text-sm text-slate-600">If you have turned 18, you will renew as an adult member.</p>
          <form action={startRenewalAction}>
            <button type="submit" className="mt-5 inline-flex h-11 items-center rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark">Start renewal</button>
          </form>
        </section>
      </>
    );
  }

  if (!app) {
    return (
      <>
        <PageTitle title="Membership Application 2027" intro="Join Scotland Deaf Karting. Drive • Communicate • Belong." />
        <section className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="font-display text-3xl font-bold">Who is joining?</h2>
          <p className="mt-1 text-slate-600">Takes about 10 minutes. Your answers are saved after each step, so you can finish later.</p>
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            <form action={startAction}>
              <input type="hidden" name="category" value="adult" />
              <button type="submit" className="h-full w-full rounded-2xl border-2 border-[#58b7ff] bg-blue-50 p-6 text-left">
                <span className="rounded-md bg-saltire px-2.5 py-1 text-xs font-extrabold tracking-widest text-white">18+</span>
                <strong className="mt-3 block font-display text-4xl leading-none">ADULT MEMBER</strong>
                <span className="mt-3 block text-sm leading-relaxed text-slate-600">For you, aged 18 or over.<br />Full voting rights at general meetings.<br />Race in all three SDK championships.</span>
                <span className="mt-4 block font-bold text-saltire">Start adult application →</span>
              </button>
            </form>
            <form action={startAction}>
              <input type="hidden" name="category" value="junior" />
              <button type="submit" className="h-full w-full rounded-2xl border-2 border-amber-500 bg-amber-50 p-6 text-left">
                <span className="rounded-md bg-amber-700 px-2.5 py-1 text-xs font-extrabold tracking-widest text-white">14–17</span>
                <strong className="mt-3 block font-display text-4xl leading-none">JUNIOR MEMBER</strong>
                <span className="mt-3 block text-sm leading-relaxed text-slate-600">For young people aged 14 to 17.<br /><strong className="text-amber-700">A parent or legal guardian must give consent.</strong><br />No voting rights. Race in all three championships.</span>
                <span className="mt-4 block font-bold text-amber-700">Start junior application →</span>
              </button>
            </form>
          </div>
          <p className="mt-5 text-sm text-slate-600">🔒 Your details are private. Medical information is encrypted and only seen by the Safeguarding Officer. Never post this information in Discord or group chats.</p>
        </section>
      </>
    );
  }

  const steps = STEPS[app.category];
  const editable = app.stage === 'draft' ? steps.map((s) => s.key) : [...new Set((app.infoRequest?.items ?? []).map((i) => INFO_ITEMS[i]).filter(Boolean))];
  return (
    <>
      <PageTitle title={app.kind === 'renewal' ? 'Membership renewal' : 'Membership Application 2027'} intro="Join Scotland Deaf Karting. Drive • Communicate • Belong." />
      {app.stage === 'info' && app.infoRequest && (
        <div role="alert" className="mb-5 rounded-xl border-2 border-amber-500 bg-amber-50 p-4">
          <p className="font-bold">Action needed on your application</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{app.infoRequest.message}</p>
          <ul className="mt-2 list-disc pl-5 text-sm">{app.infoRequest.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      )}
      <ApplyWizard
        category={app.category}
        initial={await loadForm(app)}
        editable={editable as string[]}
        hasSignature={!!app.guardian?.signatureId}
        signatureKind={app.guardian?.method ?? 'screen'}
        resubmit={app.stage === 'info'}
        discordName={user.username}
      />
    </>
  );
}
