import 'server-only';
import mongoose, { Schema, type Model } from 'mongoose';
import { after } from 'next/server';
import { audit } from '../audit';
import { can, type CurrentUser } from '../auth/session';
import { connectDb } from '../db';
import { createTransaction } from '../finance/service';
import { Account } from '../models';
import { accountsWithPermission, pushTo } from '../push';
import { open, seal, type Sealed } from './crypto';
import { queueMemberRole } from './discord-role';
import { MembershipApplication } from './models';
import { paymentReference, type Category } from './rules';

/**
 * Stage 3: membership payment.
 *  - Treasurer (finance.manage) enters SDK's bank details (encrypted) and the fees.
 *  - After approval the member sees the bank details, amount and reference, and taps "I have paid".
 *  - The Treasurer checks the bank, then records "Payment received" with a manual expiry date:
 *    this creates the Finance record + receipt and makes the member Active.
 * Membership fees are non-refundable and non-transferable.
 */
export interface BankDetails {
  name: string;
  sortCode: string; // 00-00-00
  account: string; // 8 digits
}
interface SettingsDoc {
  _id: string;
  bank: Sealed | null;
  fees: Record<Category, number>; // pence, 0 = not set
  updatedBy: string;
}
const schema = new Schema<SettingsDoc>(
  {
    _id: { type: String, default: 'default' },
    bank: { type: Schema.Types.Mixed, default: null },
    fees: { adult: { type: Number, default: 0, min: 0 }, junior: { type: Number, default: 0, min: 0 } },
    updatedBy: { type: String, default: '' },
  },
  { timestamps: true, collection: 'membership_settings' },
);
const MembershipSettings: Model<SettingsDoc> =
  (mongoose.models.MembershipSettings as Model<SettingsDoc> | undefined) ?? mongoose.model<SettingsDoc>('MembershipSettings', schema);

export const NON_REFUNDABLE = 'Membership fees are non-refundable and non-transferable.';
const who = (u: CurrentUser) => u.displayName || u.username;
const treasurer = (u: CurrentUser) => {
  if (!can(u, 'finance.manage')) throw new Error('Only the Treasurer can do this.');
};

export async function paymentSettings(): Promise<{ bank: BankDetails | null; fees: Record<Category, number>; updatedAt: Date | null; updatedBy: string }> {
  await connectDb();
  const s = await MembershipSettings.findById('default').lean();
  let bank: BankDetails | null = null;
  if (s?.bank) {
    try {
      bank = open<BankDetails>(s.bank);
    } catch {
      bank = null; // key changed: Treasurer must enter the details again
    }
  }
  return {
    bank,
    fees: { adult: s?.fees?.adult ?? 0, junior: s?.fees?.junior ?? 0 },
    updatedAt: (s as { updatedAt?: Date } | null)?.updatedAt ?? null,
    updatedBy: s?.updatedBy ?? '',
  };
}

export async function saveBank(u: CurrentUser, input: BankDetails) {
  treasurer(u);
  const name = input.name.trim().replace(/\s+/g, ' ').toUpperCase();
  const digits = input.sortCode.replace(/\D/g, '');
  const account = input.account.replace(/\D/g, '');
  if (name.length < 2 || name.length > 60) throw new Error('Enter the account name as it appears on the bank account.');
  if (digits.length !== 6) throw new Error('Sort code must be 6 numbers, like 12-34-56.');
  if (account.length !== 8) throw new Error('Account number must be 8 numbers.');
  const bank: BankDetails = { name, sortCode: `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`, account };
  await connectDb();
  await MembershipSettings.updateOne({ _id: 'default' }, { $set: { bank: seal(bank), updatedBy: who(u) } }, { upsert: true });
  // The details themselves are never written to the audit log.
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'membership.bank_details_changed', targetId: 'membership_settings' });
}

export async function saveFees(u: CurrentUser, fees: Record<Category, number>) {
  treasurer(u);
  for (const v of Object.values(fees)) if (!Number.isInteger(v) || v < 0 || v > 100000) throw new Error('Enter a fee between £0 and £1,000.');
  await connectDb();
  const before = (await paymentSettings()).fees;
  await MembershipSettings.updateOne({ _id: 'default' }, { $set: { fees, updatedBy: who(u) } }, { upsert: true });
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'membership.fees_changed',
    targetId: 'membership_settings',
    before,
    after: fees,
  });
}

/** What the member needs to pay. Bank details only after approval. */
export async function paymentInfo(accountId: string) {
  await connectDb();
  const app = await MembershipApplication.findOne({ accountId, stage: { $in: ['approved', 'paid_claimed', 'active'] } })
    .sort({ createdAt: -1 })
    .lean();
  if (!app) return null;
  const s = await paymentSettings();
  return {
    applicationId: String(app._id),
    stage: app.stage,
    category: app.category,
    amountPence: s.fees[app.category],
    reference: paymentReference(app.details?.first ?? '', app.details?.surname ?? ''),
    bank: app.stage === 'active' ? null : s.bank,
    claimedAt: app.paymentClaimedAt,
    payment: app.payment,
  };
}

/** Member: "I have paid". Tells the Treasurer; does not make the member active. */
export async function claimPaid(u: CurrentUser) {
  await connectDb();
  const app = await MembershipApplication.findOne({ accountId: u.accountId, stage: 'approved' });
  if (!app) throw new Error('There is no approved application waiting for payment.');
  app.stage = 'paid_claimed';
  app.paymentClaimedAt = new Date();
  app.history.push({ at: new Date(), text: 'Member says they have paid', by: who(u) });
  await app.save();
  await audit({ actorAccountId: u.accountId, actorDiscordId: u.discordId, action: 'membership.payment_claimed', targetId: app.applicationNo });
  after(async () =>
    pushTo(await accountsWithPermission(['finance.manage']), 'staff', {
      title: 'SDK staff',
      body: 'A payment is waiting for you to check.',
      url: '/staff/finance/membership',
      tag: 'sdk-payments',
    }),
  );
}

/** Treasurer: payment seen in the bank. Expiry date is set by hand. */
export async function confirmPayment(u: CurrentUser, id: string, input: { amountPence: number; receivedOn: Date; expiresOn: Date }) {
  treasurer(u);
  if (!mongoose.isValidObjectId(id)) throw new Error('Application not found');
  await connectDb();
  const app = await MembershipApplication.findById(id);
  if (!app || !['approved', 'paid_claimed'].includes(app.stage)) throw new Error('This application is not waiting for payment.');
  if (!Number.isInteger(input.amountPence) || input.amountPence <= 0) throw new Error('Enter the amount received.');
  if (input.receivedOn.getTime() > Date.now() + 86400000) throw new Error('The date received cannot be in the future.');
  if (input.expiresOn.getTime() <= input.receivedOn.getTime()) throw new Error('The expiry date must be after the date received.');
  const name = [app.details?.first, app.details?.surname].filter(Boolean).join(' ');
  const reference = paymentReference(app.details?.first ?? '', app.details?.surname ?? '');
  const tx = await createTransaction(
    {
      category: app.kind === 'renewal' ? 'membership_renewal' : 'membership_new',
      amountPence: input.amountPence,
      date: input.receivedOn,
      description:
        `${app.category === 'junior' ? 'Junior' : 'Adult'} membership${app.kind === 'renewal' ? ' renewal' : ''} · ${app.applicationNo ?? ''} · ref ${reference}`.slice(
          0,
          200,
        ),
      counterparty: name.slice(0, 120),
      memberAccountId: app.accountId,
      eventRef: null,
      method: 'bank_transfer',
      status: 'paid',
    },
    { accountId: u.accountId, discordId: u.discordId, label: who(u) },
  );
  app.payment = {
    amountPence: input.amountPence,
    receivedOn: input.receivedOn,
    reference,
    txId: tx.txId,
    receiptNo: tx.receiptNo ?? null,
    by: who(u),
    expiresAt: input.expiresOn,
  };
  app.stage = 'active';
  app.history.push({
    at: new Date(),
    text: `Payment received (${tx.txId}); membership active until ${input.expiresOn.toLocaleDateString('en-GB')}`,
    by: who(u),
  });
  app.markModified('payment');
  await app.save();
  await Account.updateOne(
    { sdkAccountId: app.accountId },
    { $set: { membershipStatus: 'active', membershipCategory: app.category, membershipPaidAt: input.receivedOn, membershipExpiresAt: input.expiresOn } },
  );
  // Discord: give the SDK Member role (Guardian). Never blocks the payment being recorded.
  await queueMemberRole({
    discordId: app.discordId,
    active: true,
    category: app.category,
    reason: app.kind === 'renewal' ? 'renewal paid' : 'payment confirmed',
    actorName: who(u),
  }).catch((e: unknown) => console.error('[membership] could not queue Discord role:', e instanceof Error ? e.message : e));
  await audit({
    actorAccountId: u.accountId,
    actorDiscordId: u.discordId,
    action: 'membership.payment_confirmed',
    targetId: app.applicationNo,
    after: { txId: tx.txId, amountPence: input.amountPence, expiresOn: input.expiresOn.toISOString().slice(0, 10) },
  });
  after(() =>
    pushTo([app.accountId], 'membership', {
      title: 'SDK membership',
      body: app.kind === 'renewal' ? 'Your renewal has been confirmed. Thank you!' : 'Your payment has been confirmed. Welcome to SDK!',
      url: '/portal/membership',
      tag: 'sdk-membership',
    }),
  );
  return tx.txId;
}

/** Treasurer's list: approved members who still need to pay, those who say they have paid first. */
export async function paymentQueue() {
  await connectDb();
  const apps = await MembershipApplication.find(
    { stage: { $in: ['approved', 'paid_claimed'] } },
    { applicationNo: 1, kind: 1, category: 1, stage: 1, details: 1, approvedAt: 1, paymentClaimedAt: 1 },
  )
    .sort({ paymentClaimedAt: -1, approvedAt: 1 })
    .lean();
  return apps.map((a) => ({
    id: String(a._id),
    applicationNo: a.applicationNo,
    category: a.category,
    renewal: a.kind === 'renewal',
    stage: a.stage,
    name: [a.details?.first, a.details?.surname].filter(Boolean).join(' '),
    reference: paymentReference(a.details?.first ?? '', a.details?.surname ?? ''),
    approvedAt: a.approvedAt,
    claimedAt: a.paymentClaimedAt,
  }));
}
