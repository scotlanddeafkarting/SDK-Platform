/**
 * The membership application form: data shape and per-step checks.
 * Pure (no database). The browser uses it for instant errors; the server uses it to refuse bad data.
 */
import {
  checkDob,
  checkEmail,
  checkMobile,
  checkPostcode,
  COMMUNICATION,
  CONTACT_METHODS,
  COUNTRIES,
  EVENT_SUPPORT,
  isBlankMobile,
  MEDIA_ITEMS,
  MEDICAL_QUESTIONS,
  RULE_PARTS,
  type Category,
  type MediaKey,
  type RuleKey,
} from './rules';

export interface Address {
  address: string;
  town: string;
  postcode: string;
  country: string;
}
export interface Details extends Address {
  first: string;
  middle: string;
  surname: string;
  dob: string;
  email: string;
  mobile: string;
  contactBy: string[];
}
export interface Contacts {
  nok: Address & { first: string; surname: string; rel: string; mobile: string; county: string };
  emergencySame: boolean;
  emergency: Address & { name: string; rel: string; mobile: string; email: string; alt: string };
  guardian: Address & { full: string; rel: string; mobile: string; email: string; sameAddress: boolean };
}
export interface Medical {
  communication: string[];
  support: string[];
  otherAdjustments: string;
  answers: (boolean | null)[];
  details: string;
  medication: string;
  medicationLocation: string;
  emergencyPlan: string;
  privateChat: boolean;
  gp: { name: string; practice: string; address: string; phone: string };
  permission: boolean;
  accurate: boolean;
}
export interface Declaration {
  readAt: Partial<Record<RuleKey, string>>;
  agreed: boolean;
  signName: string;
}
export interface GuardianConsent {
  media: Partial<Record<MediaKey, boolean>>;
  confirmed: boolean;
  method: 'screen' | 'upload';
  signName: string;
}

export interface ApplicationForm {
  details: Details;
  contacts: Contacts;
  medical: Medical;
  declaration: Declaration;
  guardian: GuardianConsent;
}
export type StepKey = 'details' | 'contacts' | 'medical' | 'rules' | 'declaration' | 'guardian';
export const STEPS: Record<Category, { key: StepKey; label: string }[]> = {
  adult: [
    { key: 'details', label: 'About you' },
    { key: 'contacts', label: 'Contacts' },
    { key: 'medical', label: 'Medical & access' },
    { key: 'rules', label: 'Rules & safety' },
    { key: 'declaration', label: 'Declaration' },
  ],
  junior: [
    { key: 'details', label: 'About you' },
    { key: 'contacts', label: 'Contacts & guardian' },
    { key: 'medical', label: 'Medical & access' },
    { key: 'rules', label: 'Rules & safety' },
    { key: 'declaration', label: 'Your declaration' },
    { key: 'guardian', label: 'Parent / guardian' },
  ],
};

const addr = (): Address => ({ address: '', town: '', postcode: '', country: 'United Kingdom' });
export function emptyForm(): ApplicationForm {
  return {
    details: { first: '', middle: '', surname: '', dob: '', email: '', mobile: '+44 ', contactBy: ['Email', 'Discord'], ...addr() },
    contacts: {
      nok: { first: '', surname: '', rel: '', mobile: '+44 ', county: '', ...addr() },
      emergencySame: true,
      emergency: { name: '', rel: '', mobile: '+44 ', email: '', alt: '', ...addr() },
      guardian: { full: '', rel: '', mobile: '+44 ', email: '', sameAddress: true, ...addr() },
    },
    medical: {
      communication: [],
      support: [],
      otherAdjustments: '',
      answers: MEDICAL_QUESTIONS.map(() => null),
      details: '',
      medication: '',
      medicationLocation: '',
      emergencyPlan: '',
      privateChat: false,
      gp: { name: '', practice: '', address: '', phone: '' },
      permission: false,
      accurate: false,
    },
    declaration: { readAt: {}, agreed: false, signName: '' },
    guardian: { media: {}, confirmed: false, method: 'screen', signName: '' },
  };
}

export type Errors = Record<string, string>;
const need = (e: Errors, key: string, v: string | undefined, label: string, max = 120) => {
  const t = (v ?? '').trim();
  if (!t) e[key] = `${label} is required`;
  else if (t.length > max) e[key] = `${label} is too long`;
};
const fmt = (e: Errors, key: string, msg: string) => {
  if (msg && !e[key]) e[key] = msg;
};
const mobile = (e: Errors, key: string, v: string, label: string) => {
  if (isBlankMobile(v)) e[key] = `${label} is required`;
  else fmt(e, key, checkMobile(v));
};
const address = (e: Errors, p: string, a: Address, who: string) => {
  need(e, `${p}.address`, a.address, `${who}address`, 200);
  need(e, `${p}.town`, a.town, `${who}town / city`);
  if (!(COUNTRIES as readonly string[]).includes(a.country)) e[`${p}.country`] = 'Choose a country';
  if (!a.postcode.trim()) e[`${p}.postcode`] = `${who}postcode is required`;
  else fmt(e, `${p}.postcode`, checkPostcode(a.postcode, a.country));
};
const onlyFrom = (list: readonly string[], vals: string[]) => vals.every((v) => list.includes(v));

/** Errors for one step ({} = fine). Keys are field paths, e.g. "contacts.nok.mobile". */
export function checkStep(step: StepKey, f: ApplicationForm, category: Category): Errors {
  const e: Errors = {};
  if (step === 'details') {
    const d = f.details;
    need(e, 'details.first', d.first, 'First name', 60);
    if (d.middle.length > 60) e['details.middle'] = 'Middle name is too long';
    need(e, 'details.surname', d.surname, 'Surname', 60);
    if (!d.dob.trim()) e['details.dob'] = 'Date of birth is required';
    else fmt(e, 'details.dob', checkDob(d.dob, category));
    if (!d.email.trim()) e['details.email'] = 'Email is required';
    else fmt(e, 'details.email', checkEmail(d.email));
    mobile(e, 'details.mobile', d.mobile, 'Mobile / text number');
    address(e, 'details', d, '');
    if (d.contactBy.length === 0) e['details.contactBy'] = 'Choose at least one way to contact you';
    if (!onlyFrom(CONTACT_METHODS, d.contactBy)) e['details.contactBy'] = 'Invalid choice';
  }
  if (step === 'contacts') {
    const { nok, emergency: em, guardian: g } = f.contacts;
    need(e, 'contacts.nok.first', nok.first, 'Next of kin first name', 60);
    need(e, 'contacts.nok.surname', nok.surname, 'Next of kin surname', 60);
    need(e, 'contacts.nok.rel', nok.rel, 'Relationship', 60);
    mobile(e, 'contacts.nok.mobile', nok.mobile, 'Next of kin mobile');
    address(e, 'contacts.nok', nok, 'Next of kin ');
    if (!f.contacts.emergencySame) {
      need(e, 'contacts.emergency.name', em.name, 'Emergency contact name', 120);
      need(e, 'contacts.emergency.rel', em.rel, 'Emergency contact relationship', 60);
      mobile(e, 'contacts.emergency.mobile', em.mobile, 'Emergency contact mobile');
      if (em.email.trim()) fmt(e, 'contacts.emergency.email', checkEmail(em.email));
      address(e, 'contacts.emergency', em, 'Emergency contact ');
    }
    if (category === 'junior') {
      need(e, 'contacts.guardian.full', g.full, 'Parent / guardian full name', 120);
      need(e, 'contacts.guardian.rel', g.rel, 'Parent / guardian relationship', 60);
      mobile(e, 'contacts.guardian.mobile', g.mobile, 'Parent / guardian mobile');
      if (g.email.trim()) fmt(e, 'contacts.guardian.email', checkEmail(g.email));
      if (!g.sameAddress) address(e, 'contacts.guardian', g, 'Parent / guardian ');
    }
  }
  if (step === 'medical') {
    const m = f.medical;
    if (!onlyFrom(COMMUNICATION, m.communication) || !onlyFrom(EVENT_SUPPORT, m.support)) e['medical.communication'] = 'Invalid choice';
    if (m.answers.length !== MEDICAL_QUESTIONS.length || m.answers.some((a) => a === null)) e['medical.answers'] = 'Answer Yes or No to all 15 questions';
    for (const [k, v, max] of [
      ['otherAdjustments', m.otherAdjustments, 500],
      ['details', m.details, 2000],
      ['medication', m.medication, 300],
      ['medicationLocation', m.medicationLocation, 200],
      ['emergencyPlan', m.emergencyPlan, 1000],
    ] as const)
      if (v.length > max) e[`medical.${k}`] = 'Too long';
    if (!m.permission) e['medical.permission'] = 'Please tick “I give permission”';
    if (!m.accurate) e['medical.accurate'] = 'Please confirm your answers are correct';
  }
  if (step === 'rules') {
    if (RULE_PARTS.some(([k]) => !f.declaration.readAt[k])) e['rules'] = 'Please open and read all four parts';
  }
  if (step === 'declaration') {
    if (!f.declaration.agreed) e['declaration.agreed'] = 'Please tick “I agree”';
    need(e, 'declaration.signName', f.declaration.signName, 'Your full name', 120);
  }
  if (step === 'guardian' && category === 'junior') {
    const g = f.guardian;
    if (MEDIA_ITEMS.some(([k]) => typeof g.media[k] !== 'boolean')) e['guardian.media'] = 'Answer Yes or No for all 5 photo and media questions';
    if (!g.confirmed) e['guardian.confirmed'] = 'Please confirm the guardian declaration';
    if (g.method === 'screen') need(e, 'guardian.signName', g.signName, 'Parent / guardian full name', 120);
  }
  return e;
}

/** Every step for this category, in order. */
export function checkAll(f: ApplicationForm, category: Category): Errors {
  return Object.assign({}, ...STEPS[category].map((s) => checkStep(s.key, f, category)));
}
