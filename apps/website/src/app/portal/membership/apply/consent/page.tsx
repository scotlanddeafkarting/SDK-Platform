import Image from 'next/image';
import { notFound } from 'next/navigation';
import { PrintButton } from '@/components/PrintButton';
import { requireUser } from '@/lib/auth/session';
import { MEDIA_ITEMS } from '@/lib/membership/rules';
import { currentApplication } from '@/lib/membership/service';

export const dynamic = 'force-dynamic';

/** One-page parent / guardian consent form to print, sign and upload (junior applications). */
export default async function ConsentPage() {
  const user = await requireUser();
  const app = await currentApplication(user.accountId);
  if (!app || app.category !== 'junior') notFound();
  const name = [app.details?.first, app.details?.surname].filter(Boolean).join(' ') || '____________________';
  const box = 'inline-block h-5 w-5 border-2 border-slate-700 align-middle';
  return (
    <>
      <div className="mb-4 flex justify-end print:hidden"><PrintButton /></div>
      <article className="sdk-paper mx-auto max-w-2xl rounded-xl bg-white p-10 text-slate-900 ring-1 ring-slate-200" style={{ colorScheme: 'light' }}>
        <header className="flex items-start justify-between gap-4">
          <Image src="/brand/sdk-logo-secondary.png" alt="Scotland Deaf Karting" width={320} height={228} className="h-16 w-auto" />
          <div className="text-right"><p className="text-xl font-extrabold uppercase tracking-wide text-[#0065bd]">Parent / guardian consent</p><p className="text-sm text-slate-600">Junior Member (14–17) · Membership 2027</p><p className="font-mono text-sm">{app.applicationNo ?? 'Application in progress'}</p></div>
        </header>
        <hr className="my-5 border-0 border-t-2 border-[#0065bd]" />
        <p className="text-sm"><span className="text-slate-500">Junior applicant:</span> <strong>{name}</strong></p>
        <h2 className="mt-6 text-sm font-bold uppercase tracking-wide">Photos and media: tick Yes or No on every line</h2>
        <table className="mt-2 w-full text-sm">
          <tbody>{MEDIA_ITEMS.map(([k, label]) => <tr key={k} className="border-b border-slate-200"><td className="py-2.5">{label}</td><td className="w-20 py-2.5"><span className={box} /> Yes</td><td className="w-20 py-2.5"><span className={box} /> No</td></tr>)}</tbody>
        </table>
        <p className="mt-2 text-xs text-slate-600">Unmarked lines are not consent. Saying No never affects membership or racing. You can change these at any time.</p>
        <h2 className="mt-6 text-sm font-bold uppercase tracking-wide">Guardian declaration</h2>
        <p className="mt-2 text-sm leading-relaxed">I am the parent or legal guardian of the junior applicant named above. I confirm the declarations in the membership application, the photo and media choices above, and give permission for age-appropriate participation, subject to venue requirements and SDK safeguarding arrangements.</p>
        <dl className="mt-8 grid grid-cols-[170px_1fr] gap-y-8 text-sm">
          <dt className="text-slate-600">Full name</dt><dd className="border-b border-slate-700" />
          <dt className="text-slate-600">Relationship</dt><dd className="border-b border-slate-700" />
          <dt className="text-slate-600">Signature</dt><dd className="border-b border-slate-700" />
          <dt className="text-slate-600">Date</dt><dd className="border-b border-slate-700" />
        </dl>
        <p className="mt-8 rounded-md bg-slate-100 px-3 py-2.5 text-xs text-slate-700">Take a clear photo or scan of this page and upload it in the application. The SDK Safeguarding Officer will contact you before the membership is approved.</p>
        <p className="mt-6 border-t border-slate-200 pt-3 text-xs text-slate-500">Scotland Deaf Karting · Drive • Communicate • Belong</p>
      </article>
    </>
  );
}
