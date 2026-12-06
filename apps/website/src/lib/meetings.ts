import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** Board meetings, AGMs and their minutes. Approved minutes are locked. */
export const MEETING_TYPES = ['board', 'agm', 'egm', 'other'] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];
export const MEETING_TYPE_LABEL: Record<MeetingType, string> = { board: 'Board meeting', agm: 'AGM', egm: 'Special general meeting', other: 'Other meeting' };
export const ATTENDANCE = ['no_reply', 'attending', 'apologies', 'absent'] as const;
export type Attendance = (typeof ATTENDANCE)[number];
export const ATTENDANCE_LABEL: Record<Attendance, string> = { no_reply: 'No reply', attending: 'Attending', apologies: 'Apologies', absent: 'Absent' };

/** Minimum trustees present for a quorum. Set by the SDK constitution — change BOARD_QUORUM if it differs. */
export function boardQuorum(): number {
  const n = Number.parseInt(process.env.BOARD_QUORUM ?? '', 10);
  return Number.isInteger(n) && n > 0 ? n : 3;
}

export interface Attendee { profileId: string; name: string; role: string; isTrustee: boolean; status: Attendance }
export interface MeetingDoc {
  _id: Types.ObjectId;
  title: string;
  type: MeetingType;
  startsAt: Date;
  location?: string | null;
  videoLink?: string | null;
  agenda: string[];
  attendees: Attendee[];
  minutesText?: string | null;
  minutesStatus: 'none' | 'draft' | 'approved';
  minutesApprovedAt?: Date | null;
  minutesApprovedBy?: string | null;
  createdAt: Date;
}

const schema = new Schema<MeetingDoc>(
  {
    title: { type: String, required: true, maxlength: 150 },
    type: { type: String, enum: MEETING_TYPES, default: 'board' },
    startsAt: { type: Date, required: true, index: true },
    location: { type: String, maxlength: 200, default: null },
    videoLink: { type: String, maxlength: 300, default: null },
    agenda: { type: [{ type: String, maxlength: 300 }], default: [] },
    attendees: {
      type: [{ _id: false, profileId: String, name: { type: String, maxlength: 80 }, role: { type: String, maxlength: 80 }, isTrustee: Boolean, status: { type: String, enum: ATTENDANCE, default: 'no_reply' } }],
      default: [],
    },
    minutesText: { type: String, maxlength: 50000, default: null },
    minutesStatus: { type: String, enum: ['none', 'draft', 'approved'], default: 'none' },
    minutesApprovedAt: { type: Date, default: null },
    minutesApprovedBy: { type: String, maxlength: 80, default: null },
  },
  { timestamps: true, collection: 'meetings' },
);
export const Meeting: Model<MeetingDoc> =
  (mongoose.models.Meeting as Model<MeetingDoc> | undefined) ?? mongoose.model<MeetingDoc>('Meeting', schema);

export function quorumOf(m: Pick<MeetingDoc, 'attendees'>): { present: number; needed: number; met: boolean } {
  const needed = boardQuorum();
  const present = m.attendees.filter((a) => a.isTrustee && a.status === 'attending').length;
  return { present, needed, met: present >= needed };
}
