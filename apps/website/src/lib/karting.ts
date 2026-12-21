import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';

/**
 * SDK Karting Management: drivers, events, registrations and EDKC team selection.
 * Rules that SDK sets (team sizes, fees) are stored as data, never fixed in code.
 * SDK software never replaces circuit safety briefings, marshals or official timing.
 */

/* ── Drivers ── */
export const DRIVER_CATEGORIES = ['adult', 'junior'] as const;
export type DriverCategory = (typeof DRIVER_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<DriverCategory, string> = { adult: 'Adult', junior: 'Junior' };
export const DRIVER_GENDERS = ['men', 'women'] as const; // used only for EDKC team selection
export type DriverGender = (typeof DRIVER_GENDERS)[number];

export interface DriverDoc {
  _id: Types.ObjectId;
  name: string;
  number: number;
  category: DriverCategory;
  selectionGroup?: DriverGender | null;
  accountId?: string | null; // linked SDK account (membership status comes from there)
  codeOfConduct: boolean;
  guardianConsent: boolean; // juniors only
  emergencyContact: boolean; // "on file" flag only — the details stay in the member record
  active: boolean;
  createdAt: Date;
}
const driverSchema = new Schema<DriverDoc>(
  {
    name: { type: String, required: true, maxlength: 80 },
    number: { type: Number, required: true, min: 1, max: 999, unique: true },
    category: { type: String, enum: DRIVER_CATEGORIES, required: true },
    selectionGroup: { type: String, enum: [...DRIVER_GENDERS, null], default: null },
    accountId: { type: String, default: null, index: true },
    codeOfConduct: { type: Boolean, default: false },
    guardianConsent: { type: Boolean, default: false },
    emergencyContact: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'drivers' },
);
export const Driver: Model<DriverDoc> = (mongoose.models.Driver as Model<DriverDoc> | undefined) ?? mongoose.model<DriverDoc>('Driver', driverSchema);

export interface Eligibility {
  ok: boolean;
  reasons: string[];
}
/** A driver may race when: active, membership active (if linked), Code of Conduct signed, emergency contact on file, and juniors have guardian consent. */
export function eligibility(
  d: Pick<DriverDoc, 'active' | 'category' | 'codeOfConduct' | 'guardianConsent' | 'emergencyContact'>,
  membership: string | null,
): Eligibility {
  const reasons: string[] = [];
  if (!d.active) reasons.push('Driver is inactive');
  if (membership === null) reasons.push('No SDK account linked');
  else if (membership !== 'active') reasons.push('Membership not active');
  if (!d.codeOfConduct) reasons.push('Code of Conduct not signed');
  if (!d.emergencyContact) reasons.push('No emergency contact on file');
  if (d.category === 'junior' && !d.guardianConsent) reasons.push('No parent/guardian consent');
  return { ok: reasons.length === 0, reasons };
}

/* ── Events ── */
export const EVENT_TYPES = ['race', 'practice', 'social', 'external', 'other'] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  race: 'Championship race',
  practice: 'Practice',
  social: 'Social / rental',
  external: 'External event (another club hosts)',
  other: 'Other',
};

/** External event: another club hosts it (e.g. an open championship abroad). SDK only shares it: members enter and pay the host. */
export interface ExternalInfo {
  hostClub: string;
  country: string;
  endsAt: Date | null;
  entryDeadline: Date | null;
  feeText: string | null; // any currency, e.g. "€120"
  docLinks: string | null;
}
/** awaiting_approval: created by a member; staff (Fixture & Event Officer) check it before it is published. */
export const EVENT_STATUSES = ['awaiting_approval', 'draft', 'upcoming', 'postponed', 'cancelled', 'finished'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
export const PAY_METHODS = ['sdk_bank', 'circuit'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const PAY_METHOD_LABEL: Record<PayMethod, string> = {
  sdk_bank: 'SDK bank transfer',
  circuit: 'Pay the circuit yourself (online or on the day)',
};
export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  awaiting_approval: 'Awaiting approval',
  draft: 'Draft',
  upcoming: 'Upcoming',
  postponed: 'Postponed',
  cancelled: 'Cancelled',
  finished: 'Finished',
};

/**
 * A place at an event. driverId is a Driver id (staff entry) or "acc:<sdkAccountId>" (member booked it).
 */
export interface Registration {
  driverId: string;
  heat?: string | null;
  paid: boolean;
  checkedIn: boolean;
  at: Date;
  accountId?: string | null;
  name?: string | null;
  category?: DriverCategory | null;
  claimedAt?: Date | null;
  movedFrom?: string | null;
  /** 'pending_so' = junior, held until the Safeguarding Officer has checked with the parent / guardian. */
  state?: 'booked' | 'pending_so';
  soApproved?: { by: string; at: Date } | null;
  discordId?: string | null;
}
export interface KartEventDoc {
  _id: Types.ObjectId;
  name: string;
  type: EventType;
  circuit: string;
  startsAt: Date;
  status: EventStatus;
  capacity: number;
  feePence?: number | null;
  details?: string | null;
  registrations: Registration[];
  waitingList: string[]; // driver ids or "acc:<sdkAccountId>"
  /** Short code for bank references, e.g. "P0702". */
  payCode?: string | null;
  accessNotes?: string | null;
  cancelled?: { reason: string; movedTo: string | null; at: Date; by: string } | null;
  circuitPayment?: { amountPence: number; txId: string; at: Date; by: string } | null;
  unpaidAlertAt?: Date | null;
  /** sdk_bank: members pay SDK by bank transfer (staff-created events only). circuit: everyone pays the circuit directly. */
  payMethod?: PayMethod;
  /** circuit: booking link or instructions, e.g. "Pay at reception on the day". */
  payInfo?: string | null;
  external?: ExternalInfo | null;
  createdBy?: { accountId: string; name: string; staff: boolean } | null;
  /** Written by SDK Guardian: Discord Event, sign-up post, announcement, reminders sent. */
  discord?: Record<string, unknown> | null;
  createdAt: Date;
}
const eventSchema = new Schema<KartEventDoc>(
  {
    name: { type: String, required: true, maxlength: 120 },
    type: { type: String, enum: EVENT_TYPES, default: 'race' },
    circuit: { type: String, required: true, maxlength: 120 },
    startsAt: { type: Date, required: true, index: true },
    status: { type: String, enum: EVENT_STATUSES, default: 'draft' },
    capacity: { type: Number, required: true, min: 1, max: 500 },
    feePence: { type: Number, min: 0, default: null },
    details: { type: String, maxlength: 4000, default: null },
    registrations: {
      type: [
        {
          _id: false,
          driverId: String,
          heat: { type: String, maxlength: 30, default: null },
          paid: { type: Boolean, default: false },
          checkedIn: { type: Boolean, default: false },
          at: Date,
          accountId: { type: String, default: null },
          name: { type: String, maxlength: 120, default: null },
          category: { type: String, enum: [...DRIVER_CATEGORIES, null], default: null },
          claimedAt: { type: Date, default: null },
          movedFrom: { type: String, default: null },
          state: { type: String, enum: ['booked', 'pending_so'], default: 'booked' },
          soApproved: { type: Schema.Types.Mixed, default: null },
          discordId: { type: String, default: null },
        },
      ],
      default: [],
    },
    waitingList: { type: [String], default: [] },
    payCode: { type: String, maxlength: 6, default: null },
    accessNotes: { type: String, maxlength: 500, default: null },
    cancelled: { type: Schema.Types.Mixed, default: null },
    circuitPayment: { type: Schema.Types.Mixed, default: null },
    unpaidAlertAt: { type: Date, default: null },
    discord: { type: Schema.Types.Mixed, default: null },
    payMethod: { type: String, enum: PAY_METHODS, default: 'sdk_bank' },
    payInfo: { type: String, maxlength: 500, default: null },
    external: { type: Schema.Types.Mixed, default: null },
    createdBy: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true, collection: 'kart_events' },
);
export const KartEvent: Model<KartEventDoc> =
  (mongoose.models.KartEvent as Model<KartEventDoc> | undefined) ?? mongoose.model<KartEventDoc>('KartEvent', eventSchema);

/* ── EDKC team selection ── */
export interface TeamSelectionDoc {
  _id: Types.ObjectId;
  key: string; // e.g. "edkc"
  name: string; // "EDKC — European Deaf Karting Championship"
  limits: Record<DriverGender, number>; // set by SDK per championship
  managers: Record<DriverGender, string | null>;
  captains: Record<DriverGender, string | null>; // driver ids
  selected: Record<DriverGender, string[]>; // driver ids, in order
  reserves: Record<DriverGender, string[]>;
}
const selectionSchema = new Schema<TeamSelectionDoc>(
  {
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true, maxlength: 120 },
    limits: { men: { type: Number, default: 8 }, women: { type: Number, default: 4 } },
    managers: { men: { type: String, default: null }, women: { type: String, default: null } },
    captains: { men: { type: String, default: null }, women: { type: String, default: null } },
    selected: { men: { type: [String], default: [] }, women: { type: [String], default: [] } },
    reserves: { men: { type: [String], default: [] }, women: { type: [String], default: [] } },
  },
  { timestamps: true, collection: 'team_selections' },
);
export const TeamSelection: Model<TeamSelectionDoc> =
  (mongoose.models.TeamSelection as Model<TeamSelectionDoc> | undefined) ?? mongoose.model<TeamSelectionDoc>('TeamSelection', selectionSchema);

/** The EDKC selection, created with SDK's agreed limits (8 men, 4 women) the first time it is opened. */
export async function getEdkcSelection() {
  return TeamSelection.findOneAndUpdate(
    { key: 'edkc' },
    { $setOnInsert: { key: 'edkc', name: 'EDKC — European Deaf Karting Championship', limits: { men: 8, women: 4 } } },
    { upsert: true, new: true },
  ).lean();
}

/* ── Championships ── */
export const CHAMP_KINDS = ['league', 'duo', 'quad'] as const;
export type ChampKind = (typeof CHAMP_KINDS)[number];
export const CHAMP_LABEL: Record<ChampKind, string> = { league: 'League Championship', duo: 'Duo Driver Championship', quad: 'Quad Driver Championship' };
export const RESULT_STATUSES = ['finished', 'dnf', 'dns', 'dsq'] as const;
export type ResultStatus = (typeof RESULT_STATUSES)[number];

export interface RoundResult {
  driverId: string;
  position: number | null;
  status: ResultStatus;
  fastestLap: boolean;
  points?: number;
}
export interface Round {
  name: string;
  isFinal: boolean;
  multiplier: number;
  eventId?: string | null;
  status: 'pending' | 'draft' | 'published';
  results: RoundResult[];
  publishedAt?: Date | null;
}
export interface PointsTable {
  positions: number[];
  fastestLap: number;
  attendance: number;
  tieBreak: string;
}
export interface ChampionshipDoc {
  _id: Types.ObjectId;
  season: number;
  kind: ChampKind;
  name: string;
  points: PointsTable;
  rounds: Round[];
  standingsPublished: boolean;
  createdAt: Date;
}
const champSchema = new Schema<ChampionshipDoc>(
  {
    season: { type: Number, required: true, min: 2000, max: 2100 },
    kind: { type: String, enum: CHAMP_KINDS, required: true },
    name: { type: String, required: true, maxlength: 120 },
    points: {
      positions: { type: [Number], default: [] },
      fastestLap: { type: Number, default: 0 },
      attendance: { type: Number, default: 0 },
      tieBreak: { type: String, maxlength: 300, default: '' },
    },
    rounds: {
      type: [
        {
          _id: false,
          name: { type: String, maxlength: 40 },
          isFinal: Boolean,
          multiplier: { type: Number, default: 1, min: 0, max: 5 },
          eventId: { type: String, default: null },
          status: { type: String, enum: ['pending', 'draft', 'published'], default: 'pending' },
          publishedAt: { type: Date, default: null },
          results: {
            type: [
              {
                _id: false,
                driverId: String,
                position: { type: Number, default: null },
                status: { type: String, enum: RESULT_STATUSES, default: 'finished' },
                fastestLap: { type: Boolean, default: false },
                points: Number,
              },
            ],
            default: [],
          },
        },
      ],
      default: [],
    },
    standingsPublished: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'championships' },
);
champSchema.index({ season: 1, kind: 1 }, { unique: true });
export const Championship: Model<ChampionshipDoc> =
  (mongoose.models.Championship as Model<ChampionshipDoc> | undefined) ?? mongoose.model<ChampionshipDoc>('Championship', champSchema);

/** Positions that score (SDK points table covers 1st–24th). No fastest-lap or attendance points. */
export const SCORING_POSITIONS = 24;
export const TIE_BREAK_RULE = 'Ties are decided by the Fixture & Event Officer with the approval of a trustee.';

/** Points for one result, using the table in force when the round is published. */
export function pointsFor(r: Pick<RoundResult, 'position' | 'status'>, t: PointsTable, multiplier: number): number {
  if (r.status !== 'finished' || !r.position) return 0;
  return Math.round((t.positions[r.position - 1] ?? 0) * multiplier * 10) / 10;
}

/** Standings from PUBLISHED rounds only, using the points saved at publish time. Equal points are flagged as a tie, never auto-broken. */
export function standings(c: Pick<ChampionshipDoc, 'rounds'>): { driverId: string; total: number; perRound: (number | null)[]; tied: boolean }[] {
  const map = new Map<string, { total: number; perRound: (number | null)[] }>();
  c.rounds.forEach((r, i) => {
    if (r.status !== 'published') return;
    for (const res of r.results) {
      const e = map.get(res.driverId) ?? { total: 0, perRound: c.rounds.map(() => null) };
      e.perRound[i] = res.points ?? 0;
      e.total += res.points ?? 0;
      map.set(res.driverId, e);
    }
  });
  const rows = [...map.entries()]
    .map(([driverId, e]) => ({ driverId, perRound: e.perRound, total: Math.round(e.total * 10) / 10 }))
    .sort((a, b) => b.total - a.total);
  return rows.map((r) => ({ ...r, tied: r.total > 0 && rows.filter((x) => x.total === r.total).length > 1 }));
}
