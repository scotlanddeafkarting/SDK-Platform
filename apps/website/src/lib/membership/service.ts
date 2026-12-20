import 'server-only';
import { after } from 'next/server';
import sharp from 'sharp';
import { audit } from '../audit';
import type { CurrentUser } from '../auth/session';
import { connectDb } from '../db';
import { Account } from '../models';
import { accountsWithPermission, pushTo } from '../push';
import type { Permission } from '../rbac';
import { open, seal } from './crypto';
import { checkAll, checkStep, emptyForm, STEPS, type ApplicationForm, type Medical, type StepKey } from './form';
import { MembershipApplication, MembershipMedical, MembershipSignature, nextApplicationNo, type ApplicationDoc } from './models';
import { ageFromDob, RULE_PARTS, type Category } from './rules';

/** Stages where the applicant can still change things. */
const EDITABLE = ['draft', 'info'] as const;
/** Info-request item → the step it unlocks. */
export const INFO_ITEMS: Record<string, StepKey> = {
  'Contact details': 'details',
  'Next of kin': 'contacts',
  'Emergency contact': 'contacts',
  'Parent / guardian details': 'contacts',
  'Guardian signature': 'guardian',
  'Declaration signature': 'declaration',
  'Something else': 'details',
};

const by = (u: CurrentUser) => u.displayName || u.username;
const history = (text: string, who: string) => ({ at: new Date(), text, by: who });

/** The person's current application (not declined / withdrawn), or null. */
export async function currentApplication(accountId: string) {
  await connectDb();
  return MembershipApplication.findOne({ accountId, stage: { $nin: ['declined', 'withdrawn', 'active'] } }).sort({ createdAt: -1 });
}

export async function startApplication(user: CurrentUser, category: Category) {
  const existing = await currentApplication(user.accountId);
  if (existing) return existing;
  const f = emptyForm();
  const doc = await MembershipApplication.create({
    accountId: user.accountId,
    discordId: user.discordId,
    category,
    stage: 'draft',
    details: f.details,
    contacts: f.contacts,
    access: { communication: [], support: [], otherAdjustments: '' },
    declaration: { readAt: {}, agreed: false, signName: '', signedAt: null },
    guardian: { media: {}, confirmed: false, method: 'screen', signName: '', signedAt: null, signatureId: null },
    history: [history(`Started ${category} application`, by(user))],
  });
  await Account.updateOne(
    { sdkAccountId: user.accountId, membershipStatus: { $in: ['guest', 'rejected', 'cancelled'] } },
    { $set: { membershipStatus: 'application_incomplete' } },
  );
  return doc;
}

/** Renewal opens this many days before expiry (and any time after it has expired). */
export const RENEWAL_OPENS_DAYS = 30;

/** The person's last completed membership application, or null. */
export async function lastMembership(accountId: string) {
  await connectDb();
  return MembershipApplication.findOne({ accountId, stage: 'active' }).sort({ createdAt: -1 });
}

/** Can this person renew now? (Has been a member; expiry within 30 days, or already expired.) */
export async function canRenew(accountId: string): Promise<boolean> {
  await connectDb();
  const acc = await Account.findOne({ sdkAccountId: accountId }, { membershipStatus: 1, membershipExpiresAt: 1 }).lean();
  if (!acc || !(await lastMembership(accountId))) return false;
  if (acc.membershipStatus === 'expired') return true;
  if (acc.membershipStatus !== 'active' || !acc.membershipExpiresAt) return false;
  return new Date(acc.membershipExpiresAt).getTime() - Date.now() <= RENEWAL_OPENS_DAYS * 86400000;
}

/**
 * Starts a renewal: a new application prefilled from the last membership (details, contacts, access, medical).
 * Rules, declaration and parent / guardian consent must be done again. Category is set from age today,
 * so a junior who has turned 18 renews as an adult. It then goes through staff review like a new application.
 */
export async function startRenewal(user: CurrentUser) {
  const existing = await currentApplication(user.accountId);
  if (existing) return existing;
  if (!(await canRenew(user.accountId))) throw new Error('Renewal opens 30 days before your membership expires.');
  const prev = (await lastMembership(user.accountId))!;
  const age = ageFromDob(prev.details?.dob ?? '');
  const category: Category = age !== null && age >= 18 ? 'adult' : prev.category;
  const doc = await MembershipApplication.create({
    accountId: user.accountId,
    discordId: user.discordId,
    kind: 'renewal',
    category,
    stage: 'draft',
    details: prev.details,
    contacts: category === 'adult' ? { ...prev.contacts, guardian: emptyForm().contacts.guardian } : prev.contacts,
    access: prev.access,
    declaration: { readAt: {}, agreed: false, signName: '', signedAt: null },
    guardian: { media: {}, confirmed: false, method: 'screen', signName: '', signedAt: null, signatureId: null },
    history: [history(`Started ${category} renewal${category !== prev.category ? ' (now an adult)' : ''}`, by(user))],
  });
  // Medical answers: copy the encrypted copy as it is, for the member to check.
  const med = await MembershipMedical.findOne({ applicationId: String(prev._id) }).lean();
  if (med) await MembershipMedical.create({ applicationId: String(doc._id), accountId: user.accountId, sealed: med.sealed });
  await Account.updateOne({ sdkAccountId: user.accountId, membershipStatus: 'expired' }, { $set: { membershipStatus: 'application_incomplete' } });
  await audit({
    actorAccountId: user.accountId,
    actorDiscordId: user.discordId,
    action: 'membership.renewal_started',
    targetId: String(doc._id),
    after: { category },
  });
  return doc;
}

/** The form as the applicant sees it (medical decrypted for them only). */
export async function loadForm(app: ApplicationDoc): Promise<ApplicationForm> {
  const f = emptyForm();
  const med = await MembershipMedical.findOne({ applicationId: String(app._id) }).lean();
  const m: Medical = med ? { ...f.medical, ...open<Medical>(med.sealed) } : { ...f.medical, ...app.access };
  const readAt = Object.fromEntries(Object.entries(app.declaration?.readAt ?? {}).map(([k, v]) => [k, new Date(v as Date).toISOString()]));
  return {
    details: { ...f.details, ...app.details },
    contacts: {
      ...f.contacts,
      ...app.contacts,
      nok: { ...f.contacts.nok, ...app.contacts?.nok },
      emergency: { ...f.contacts.emergency, ...app.contacts?.emergency },
      guardian: { ...f.contacts.guardian, ...app.contacts?.guardian },
    },
    medical: m,
    declaration: { readAt, agreed: !!app.declaration?.agreed, signName: app.declaration?.signName ?? '' },
    guardian: {
      media: app.guardian?.media ?? {},
      confirmed: !!app.guardian?.confirmed,
      method: app.guardian?.method ?? 'screen',
      signName: app.guardian?.signName ?? '',
    },
  };
}

function editableSteps(app: ApplicationDoc): StepKey[] {
  if (app.stage === 'draft') return STEPS[app.category].map((s) => s.key);
  if (app.stage === 'info') return [...new Set((app.infoRequest?.items ?? []).map((i) => INFO_ITEMS[i]).filter(Boolean))] as StepKey[];
  return [];
}

/** Save one step. Returns field errors ({} = saved). */
export async function saveStep(user: CurrentUser, step: StepKey, f: ApplicationForm): Promise<Record<string, string>> {
  const app = await currentApplication(user.accountId);
  if (!app || !(EDITABLE as readonly string[]).includes(app.stage)) return { _: 'This application can no longer be changed.' };
  if (!editableSteps(app).includes(step)) return { _: 'This part is locked.' };
  const errors = checkStep(step, f, app.category);
  if (Object.keys(errors).length) return errors;
  const id = String(app._id);
  if (step === 'details') app.details = { ...f.details, postcode: f.details.postcode.toUpperCase().trim() };
  if (step === 'contacts') app.contacts = f.contacts;
  if (step === 'medical') {
    const m = f.medical;
    app.access = { communication: m.communication, support: m.support, otherAdjustments: m.otherAdjustments };
    await MembershipMedical.updateOne({ applicationId: id }, { $set: { accountId: user.accountId, sealed: seal(m) } }, { upsert: true });
  }
  if (step === 'rules') {
    const readAt = { ...(app.declaration?.readAt ?? {}) };
    for (const [k] of RULE_PARTS) if (!readAt[k] && f.declaration.readAt[k]) readAt[k] = new Date();
    app.declaration = { ...app.declaration, readAt };
  }
  if (step === 'declaration') app.declaration = { ...app.declaration, agreed: true, signName: f.declaration.signName.trim(), signedAt: new Date() };
  if (step === 'guardian') {
    if (f.guardian.method === 'upload' && !app.guardian?.signatureId) return { 'guardian.upload': 'Upload the signed consent page first' };
    if (f.guardian.method === 'screen' && app.guardian?.method !== 'screen') return { 'guardian.signature': 'Please sign in the box' };
    app.guardian = {
      ...app.guardian,
      media: f.guardian.media,
      confirmed: true,
      method: f.guardian.method,
      signName: f.guardian.signName.trim(),
      signedAt: new Date(),
    };
  }
  app.markModified('details');
  app.markModified('contacts');
  app.markModified('access');
  app.markModified('declaration');
  app.markModified('guardian');
  await app.save();
  return {};
}

/** Guardian signature: a drawn PNG (on screen) or an uploaded photo / PDF of the signed page. */
export async function saveGuardianSignature(user: CurrentUser, kind: 'screen' | 'upload', input: Buffer): Promise<string> {
  const app = await currentApplication(user.accountId);
  if (!app || app.category !== 'junior' || !editableSteps(app).includes('guardian')) throw new Error('This application cannot take a signature now.');
  let data: Buffer;
  let contentType: 'image/png' | 'image/webp' | 'application/pdf';
  if (kind === 'upload' && input.subarray(0, 5).toString('latin1') === '%PDF-') {
    if (input.length > 2 * 1024 * 1024) throw new Error('PDFs must be under 2 MB.');
    data = input;
    contentType = 'application/pdf';
  } else {
    try {
      const img = sharp(input, { limitInputPixels: 30_000_000 });
      const meta = await img.metadata();
      if (!['png', 'jpeg', 'webp', 'heif'].includes(meta.format ?? '')) throw new Error('format');
      if (kind === 'screen') {
        data = await img.png({ compressionLevel: 9 }).toBuffer();
        contentType = 'image/png';
      } else {
        data = await img.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 75 }).toBuffer();
        contentType = 'image/webp';
      }
    } catch {
      throw new Error('That file could not be read. Use a JPG, PNG or PDF.');
    }
    if (data.length > 2 * 1024 * 1024) throw new Error('The file is too large.');
  }
  const id = String(app._id);
  await MembershipSignature.deleteMany({ applicationId: id });
  const sig = await MembershipSignature.create({ applicationId: id, kind, contentType, size: data.length, data });
  app.guardian = { ...app.guardian, method: kind, signatureId: String(sig._id), confirmed: false };
  app.markModified('guardian');
  await app.save();
  return String(sig._id);
}

/** Final check and submit. Returns errors, or {} when sent. */
export async function submitApplication(user: CurrentUser): Promise<Record<string, string>> {
  const app = await currentApplication(user.accountId);
  if (!app || !(EDITABLE as readonly string[]).includes(app.stage)) return { _: 'This application has already been sent.' };
  const f = await loadForm(app);
  const errors = checkAll(f, app.category);
  if (app.category === 'junior') {
    if (!app.guardian?.signatureId) errors['guardian.signature'] = 'The parent or guardian must sign';
    if (!app.guardian?.confirmed) errors['guardian.confirmed'] = 'The parent or guardian must confirm';
  }
  if (Object.keys(errors).length) return errors;
  const again = app.stage === 'info';
  const renewal = app.kind === 'renewal';
  if (!app.applicationNo) app.applicationNo = await nextApplicationNo();
  app.stage = 'submitted';
  app.submittedAt = app.submittedAt ?? new Date();
  app.history.push(history(again ? 'Updated and sent again by the applicant' : renewal ? 'Renewal submitted' : 'Application submitted', by(user)));
  await app.save();
  // A member renewing stays Active until their membership actually expires.
  await Account.updateOne(
    { sdkAccountId: user.accountId, membershipStatus: { $ne: 'active' } },
    { $set: { membershipStatus: 'application_submitted', membershipCategory: app.category } },
  );
  // Phone alert to whoever reviews it: Safeguarding Officer for juniors, Membership Officer for adults. No names on the lock screen.
  const reviewers: Permission[] = app.category === 'junior' ? ['safeguarding.manage'] : ['members.approve'];
  after(async () =>
    pushTo(await accountsWithPermission(reviewers), 'staff', {
      title: 'SDK staff',
      body: 'A membership application is waiting for review.',
      url: '/staff/members/applications',
      tag: 'sdk-applications',
    }),
  );
  await audit({
    actorAccountId: user.accountId,
    actorDiscordId: user.discordId,
    action: again ? 'membership.application_resubmitted' : 'membership.application_submitted',
    targetId: app.applicationNo,
    after: { category: app.category },
  });
  return {};
}
