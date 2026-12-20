import 'server-only';
import { isValidObjectId } from 'mongoose';
import { after } from 'next/server';
import { audit } from '../audit';
import { can, type CurrentUser } from '../auth/session';
import { connectDb } from '../db';
import { Account } from '../models';
import { pushTo } from '../push';
import { open } from './crypto';
import type { Medical } from './form';
import { MembershipApplication, MembershipMedical, type ApplicationDoc } from './models';

/**
 * Staff side of applications. Who may do what:
 *  - Adults: Membership Officer (members.approve) approves, asks for info, declines.
 *  - Juniors: the Safeguarding Officer (safeguarding.manage) approves, after contacting the parent / guardian.
 *  - Medical answers: Safeguarding Officer only; every view is audited.
 */
export const QUEUE_STAGES = ['submitted', 'info', 'approved', 'paid_claimed'] as const;
const who = (u: CurrentUser) => u.displayName || u.username;
const note = (text: string, u: CurrentUser) => ({ at: new Date(), text, by: who(u) });
/** Phone alert to the applicant. General wording only: it shows on the lock screen. */
const tellApplicant = (accountId: string) =>
  after(() =>
    pushTo([accountId], 'membership', {
      title: 'SDK membership',
      body: 'Your membership application has an update. Open the Member Portal to see it.',
      url: '/portal/membership',
      tag: 'sdk-membership',
    }),
  );

export const canReview = (u: CurrentUser, app: Pick<ApplicationDoc, 'category'>) =>
  app.category === 'junior' ? can(u, 'safeguarding.manage') || can(u, 'members.approve') : can(u, 'members.approve');
export const canApprove = (u: CurrentUser, app: Pick<ApplicationDoc, 'category'>) =>
  app.category === 'junior' ? can(u, 'safeguarding.manage') : can(u, 'members.approve');

export async function listQueue() {
  await connectDb();
  return MembershipApplication.find(
    { stage: { $in: [...QUEUE_STAGES] } },
    { applicationNo: 1, kind: 1, category: 1, stage: 1, 'details.first': 1, 'details.surname': 1, submittedAt: 1, paymentClaimedAt: 1, accountId: 1 },
  )
    .sort({ submittedAt: 1 })
    .lean();
}

async function load(id: string) {
  if (!isValidObjectId(id)) throw new Error('Application not found');
  await connectDb();
  const app = await MembershipApplication.findById(id);
  if (!app) throw new Error('Application not found');
  return app;
}
/** Renewing members stay Active until their membership actually expires, so their status is not changed here. */
const setAccount = (accountId: string, status: string) =>
  Account.updateOne({ sdkAccountId: accountId, membershipStatus: { $ne: 'active' } }, { $set: { membershipStatus: status } });

export async function approve(u: CurrentUser, id: string, sg?: { method: string; date: string; note: string }) {
  const app = await load(id);
  if (!canApprove(u, app))
    throw new Error(app.category === 'junior' ? 'Only the Safeguarding Officer can approve a junior.' : 'You cannot approve applications.');
  if (app.stage !== 'submitted') throw new Error('This application is not waiting for approval.');
  if (app.category === 'junior') {
    if (!sg?.method || !sg.date) throw new Error('Record how and when you contacted the parent or guardian.');
    app.safeguarding = { method: sg.method, date: sg.date, note: sg.note.slice(0, 1000), by: who(u), at: new Date() };
    app.history.push(note(`Safeguarding Officer confirmed with the parent / guardian (${sg.method.toLowerCase()}) and approved`, u));
  } else app.history.push(note('Approved by the Membership Officer', u));
  app.stage = 'approved';
  app.approvedAt = new Date();
  app.approvedBy = who(u);
  await app.save();
  await setAccount(app.accountId, 'awaiting_payment');
  tellApplicant(app.accountId);
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'membership.application_approved',
    targetId: app.applicationNo,
    after: { category: app.category },
  });
}

export async function requestInfo(u: CurrentUser, id: string, items: string[], message: string) {
  const app = await load(id);
  if (!canReview(u, app)) throw new Error('You cannot review this application.');
  if (app.stage !== 'submitted') throw new Error('Only a submitted application can be sent back.');
  if (items.length === 0) throw new Error('Tick at least one part that needs fixing.');
  app.infoRequest = { items, message: message.slice(0, 1500), at: new Date(), by: who(u) };
  app.stage = 'info';
  app.history.push(note(`Asked for more information: ${items.join(', ')}`, u));
  await app.save();
  await setAccount(app.accountId, 'application_incomplete');
  tellApplicant(app.accountId);
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'membership.info_requested', targetId: app.applicationNo, after: { items } });
}

export async function decline(u: CurrentUser, id: string, reason: string, message: string) {
  const app = await load(id);
  if (!canReview(u, app)) throw new Error('You cannot review this application.');
  if (!['submitted', 'info'].includes(app.stage)) throw new Error('This application can no longer be declined here.');
  if (reason.trim().length < 3) throw new Error('Write a reason (staff only).');
  app.decision = { by: who(u), at: new Date(), reason: reason.slice(0, 1000), message: message.slice(0, 1500) };
  app.stage = 'declined';
  app.history.push(note('Declined', u));
  await app.save();
  await setAccount(app.accountId, 'rejected');
  tellApplicant(app.accountId);
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'membership.application_declined', targetId: app.applicationNo, reason });
}

/** Safeguarding Officer: hold a junior application with a private note (no approval). */
export async function hold(u: CurrentUser, id: string, text: string) {
  const app = await load(id);
  if (!can(u, 'safeguarding.manage')) throw new Error('Only the Safeguarding Officer can hold an application.');
  app.safeguarding = { method: app.safeguarding?.method ?? '', date: app.safeguarding?.date ?? '', note: text.slice(0, 1000), by: who(u), at: new Date() };
  app.history.push(note('Held by the Safeguarding Officer (private note)', u));
  await app.save();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'membership.application_held', targetId: app.applicationNo });
}

/** Decrypt medical answers for the Safeguarding Officer. Audited every time. */
export async function viewMedical(u: CurrentUser, id: string) {
  if (!can(u, 'safeguarding.manage')) throw new Error('Only the Safeguarding Officer can open medical information.');
  const app = await load(id);
  const med = await MembershipMedical.findOne({ applicationId: id }).lean();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'membership.medical_viewed', targetId: app.applicationNo });
  return {
    app: app.toObject(),
    medical: med ? open<Medical>(med.sealed) : null,
    safetyPlan: med?.safetyPlan ?? '',
    reviewedAt: med?.reviewedAt ?? null,
    reviewedBy: med?.reviewedBy ?? null,
  };
}

export async function saveSafetyPlan(u: CurrentUser, id: string, plan: string) {
  if (!can(u, 'safeguarding.manage')) throw new Error('Only the Safeguarding Officer can do this.');
  const app = await load(id);
  await MembershipMedical.updateOne({ applicationId: id }, { $set: { safetyPlan: plan.slice(0, 1000), reviewedAt: new Date(), reviewedBy: who(u) } });
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'membership.medical_reviewed', targetId: app.applicationNo });
}
