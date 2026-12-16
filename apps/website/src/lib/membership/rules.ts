/**
 * Membership application: shared rules and wording.
 * Pure functions only (no database), used by both the browser form and the server,
 * so the same checks run in both places. The server always re-checks.
 */

export type Category = 'adult' | 'junior';
export const COUNTRIES = ['United Kingdom', 'Latvia', 'Ireland', 'Other country'] as const;
export type Country = (typeof COUNTRIES)[number];
export const CONTACT_METHODS = ['Email', 'Text', 'Discord', 'WhatsApp', 'Video call'] as const;
export const COMMUNICATION = ['BSL', 'Written English / text', 'Spoken English', 'Lipreading'] as const;
export const EVENT_SUPPORT = ['BSL interpreter', 'Visual briefing', 'Visual race signals'] as const;

export const MEDICAL_QUESTIONS = [
  'Heart condition, chest pain or blood pressure concerns',
  'Fainting, blackouts or loss of consciousness',
  'Epilepsy or seizures',
  'Asthma or other breathing condition',
  'Diabetes or risk of low blood sugar',
  'Severe allergies or anaphylaxis',
  'Vision difficulties affecting driving',
  'Balance or dizziness affecting driving',
  'Recent injury, surgery or concussion',
  'Joint, muscle or mobility condition affecting kart control',
  'ADHD or another condition requiring safety adjustments',
  'Medication affecting alertness or driving',
  'Other conditions affecting safe participation',
  'Medical advice not to drive or participate',
  'Any emergency assistance or additional safety adjustment needed',
] as const;

export const MEDIA_ITEMS = [
  ['photos', 'Photos during SDK events'],
  ['video', 'Video recording during SDK events'],
  ['website', 'Publish on the SDK website'],
  ['social', 'Publish on SDK social media'],
  ['results', 'Publish name, race results and standings'],
] as const;
export type MediaKey = (typeof MEDIA_ITEMS)[number][0];

export const RULE_PARTS = [
  [
    'championships',
    'Championships and Scotland Team',
    [
      'You can race in all three SDK championships: Individual League, Duo Team and Quad Team. Race entry fees are separate.',
      'Individual racing at the European Deaf Karting Championship is self-funded.',
      'Membership does not guarantee a place in the Scotland Team. Selection is a separate process.',
    ],
  ],
  [
    'conduct',
    'Code of conduct',
    [
      'Treat everyone with dignity and respect.',
      'No discrimination, bullying, harassment, threats or unsafe conduct.',
      'Race fairly and follow flags, lights and officials.',
      'Keep personal information private. Respect moderation on Discord and social media.',
      'Breaches may lead to warnings, suspension or removal, with the right to appeal.',
    ],
  ],
  [
    'safety',
    'Health, safety and insurance',
    [
      'Attend the accessible safety briefing before driving.',
      'Wear venue-approved helmet and safety kit.',
      'Never drive when impaired by alcohol, drugs, medication, tiredness or injury.',
      'Karting carries real risk, including serious injury.',
      'Membership does not include personal accident or travel insurance.',
    ],
  ],
  [
    'safeguarding',
    'Safeguarding and member welfare',
    [
      'SDK keeps children, young people and adults at risk safe.',
      'Report concerns to the Safeguarding Officer. In an emergency, call 999.',
      'Keep appropriate boundaries with junior members.',
      'Never retaliate against someone who raises a concern.',
    ],
  ],
] as const;
export type RuleKey = (typeof RULE_PARTS)[number][0];

/* ── Typing help (browser) ── */

/** Date of birth: numbers only, slashes added. */
export function formatDob(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

/** Mobile: UK by default (07… becomes +44 7…); any other country code after + is kept. */
export function formatMobile(v: string): string {
  let d = v.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  if (d === '' || d === '+') return '+';
  if (d.startsWith('0')) d = `+44${d.slice(1)}`;
  if (!d.startsWith('+')) d = `+${d}`;
  const cc = d.startsWith('+44') ? '+44' : d.startsWith('+371') ? '+371' : null;
  if (!cc) return d.slice(0, 16);
  const rest = d.slice(cc.length).slice(0, cc === '+44' ? 10 : 8);
  return `${cc} ${rest.length > 4 ? `${rest.slice(0, 4)} ${rest.slice(4)}` : rest}`;
}

export const isBlankMobile = (v: string) => ['', '+', '+44', '+371'].includes(v.replace(/\s/g, ''));

/* ── Checks (browser and server). Each returns '' when fine, or the message to show. ── */

export function checkEmail(v: string): string {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Enter a full email address, like name@domain.com';
}

export function checkMobile(v: string): string {
  const n = v.replace(/[\s()-]/g, '');
  if (n.startsWith('+44')) return /^\+447\d{9}$/.test(n) ? '' : 'UK mobile: +44 then 10 digits starting with 7';
  if (n.startsWith('+371')) return /^\+3712\d{7}$/.test(n) ? '' : 'Latvian mobile: +371 then 8 digits starting with 2';
  return /^\+[1-9]\d{6,14}$/.test(n) ? '' : 'Start with + and the country code, then the number';
}

export function checkPostcode(v: string, country: string): string {
  const p = v.trim();
  if (country === 'United Kingdom') return /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i.test(p) ? '' : 'Enter a UK postcode, like G1 1AA';
  if (country === 'Latvia') return /^LV-?\d{4}$/i.test(p) ? '' : 'Latvian postcode: LV- then 4 numbers';
  if (country === 'Ireland') return /^[A-Z\d]{3}\s?[A-Z\d]{4}$/i.test(p) ? '' : 'Irish Eircode: 7 letters and numbers';
  return p.length >= 2 && p.length <= 12 ? '' : 'Check the postcode';
}

/** Age today from DD/MM/YYYY, or null if the date is not real. */
export function ageFromDob(v: string, now = new Date()): number | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v.trim());
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCDate() !== day || d.getUTCMonth() !== month - 1) return null;
  let age = now.getFullYear() - year;
  if (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day)) age--;
  return age >= 0 && age <= 110 ? age : null;
}

export function checkDob(v: string, category: Category): string {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(v.trim())) return 'Use DD/MM/YYYY';
  const age = ageFromDob(v);
  if (age === null) return 'That date does not exist';
  if (category === 'junior' && (age < 14 || age > 17)) return `Junior membership is for ages 14 to 17. You are ${age}.`;
  if (category === 'adult' && age < 18) return `Adult membership is for 18 and over. You are ${age}: choose Junior instead.`;
  return '';
}

/** Bank reference: initial + surname + MEMBERSHIP, max 18 characters (UK bank limit). */
export function paymentReference(first: string, surname: string): string {
  const s = surname
    .trim()
    .toUpperCase()
    .replace(/[^A-Z' -]/g, '');
  const i = first.trim().charAt(0).toUpperCase();
  return `${`${i} ${s}`.slice(0, 18 - ' MEMBERSHIP'.length).trim()} MEMBERSHIP`;
}
