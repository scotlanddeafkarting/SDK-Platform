import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { boardQuorum } from './meetings';

/**
 * Votes and the decision record.
 *  - trustee: binding Board vote, cast online by people with governance.vote; needs a quorum of ballots.
 *  - member:  a member vote held elsewhere (e.g. at the AGM); the Secretary records the counts.
 *  - poll:    non-binding; any staff member with governance.read can answer.
 * Result rule: more For than Against among votes cast (simple majority). Check this against the SDK constitution.
 */
export const VOTE_TYPES = ['trustee', 'member', 'poll'] as const;
export type VoteType = (typeof VOTE_TYPES)[number];
export const VOTE_TYPE_LABEL: Record<VoteType, string> = { trustee: 'Trustee vote', member: 'Member vote', poll: 'Poll' };
export const CHOICES = ['for', 'against', 'abstain'] as const;
export type Choice = (typeof CHOICES)[number];
export const CHOICE_LABEL: Record<Choice, string> = { for: 'For', against: 'Against', abstain: 'Abstain' };
export type VoteResult = 'passed' | 'failed' | 'no_quorum' | 'recorded';
export const RESULT_LABEL: Record<VoteResult, string> = { passed: 'Passed', failed: 'Not passed', no_quorum: 'No quorum', recorded: 'Recorded' };

export interface Ballot { accountId: string; name: string; choice: Choice; at: Date }
export interface VoteDoc {
  _id: Types.ObjectId;
  title: string;
  description?: string | null;
  type: VoteType;
  status: 'open' | 'closed';
  closesAt?: Date | null;
  proposedBy: string;
  ballots: Ballot[];
  manualCounts?: { for: number; against: number; abstain: number } | null;
  result?: VoteResult | null;
  closedAt?: Date | null;
  closedBy?: string | null;
  createdAt: Date;
}

const schema = new Schema<VoteDoc>(
  {
    title: { type: String, required: true, maxlength: 200 },
    description: { type: String, maxlength: 2000, default: null },
    type: { type: String, enum: VOTE_TYPES, required: true },
    status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
    closesAt: { type: Date, default: null },
    proposedBy: { type: String, required: true, maxlength: 80 },
    ballots: { type: [{ _id: false, accountId: String, name: { type: String, maxlength: 80 }, choice: { type: String, enum: CHOICES }, at: Date }], default: [] },
    manualCounts: { type: { _id: false, for: Number, against: Number, abstain: Number }, default: null },
    result: { type: String, enum: ['passed', 'failed', 'no_quorum', 'recorded', null], default: null },
    closedAt: { type: Date, default: null },
    closedBy: { type: String, maxlength: 80, default: null },
  },
  { timestamps: true, collection: 'votes' },
);
export const Vote: Model<VoteDoc> = (mongoose.models.Vote as Model<VoteDoc> | undefined) ?? mongoose.model<VoteDoc>('Vote', schema);

export function tally(v: Pick<VoteDoc, 'ballots' | 'manualCounts'>): Record<Choice, number> {
  if (v.manualCounts) return { ...v.manualCounts };
  const t = { for: 0, against: 0, abstain: 0 };
  for (const b of v.ballots) t[b.choice]++;
  return t;
}

/** Decide the result when a vote closes. */
export function decide(v: Pick<VoteDoc, 'type' | 'ballots' | 'manualCounts'>): VoteResult {
  const t = tally(v);
  if (v.type === 'poll') return 'recorded';
  if (v.type === 'trustee' && v.ballots.length < boardQuorum()) return 'no_quorum';
  return t.for > t.against ? 'passed' : 'failed';
}
