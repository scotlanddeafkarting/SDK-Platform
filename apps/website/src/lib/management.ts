import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { connectDb } from './db';

/**
 * Management profiles shown on the public Management page.
 * Positions are SDK's suggested structure — names stay "To be announced"
 * until staff fill them in through the Staff Dashboard.
 */
export const MANAGEMENT_GROUPS = [
  { key: 'trustee', label: 'Board of Trustees', intro: 'The voting members responsible for the governance, direction and finances of SDK.' },
  { key: 'officer', label: 'Non-Trustee Members', intro: 'Volunteers who run day-to-day SDK activities. They support the Board but do not vote on trustee decisions.' },
  { key: 'racing', label: 'Racing Management', intro: 'Team managers and captains who lead SDK drivers on race days.' }, // not used yet — captains are listed with their main role
] as const;
export type ManagementGroup = (typeof MANAGEMENT_GROUPS)[number]['key'];

export interface ManagementProfileDoc {
  _id: Types.ObjectId;
  group: ManagementGroup;
  position: string;
  name: string;
  description: string;
  order: number;
  published: boolean;
  photo?: Buffer | null;
  photoType?: string | null;
  photoUpdatedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ManagementProfileDoc>(
  {
    group: { type: String, enum: MANAGEMENT_GROUPS.map((g) => g.key), required: true, index: true },
    position: { type: String, required: true, maxlength: 80 },
    name: { type: String, default: '', maxlength: 80 },
    description: { type: String, default: '', maxlength: 600 },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
    photo: { type: Buffer, default: null, select: false },
    photoType: { type: String, default: null },
    photoUpdatedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'management_profiles' },
);

export const ManagementProfile: Model<ManagementProfileDoc> =
  (mongoose.models.ManagementProfile as Model<ManagementProfileDoc> | undefined) ??
  mongoose.model<ManagementProfileDoc>('ManagementProfile', schema);

const DEFAULTS: { group: ManagementGroup; position: string; name: string; description: string }[] = [
  { group: 'trustee', position: 'Chairperson', name: "Corran O'Donnell", description: 'Also SDK Volunteer Creative Developer (website, branding and design).' },
  { group: 'trustee', position: 'Treasurer', name: 'Ryan Sommerville', description: 'Oversees SDK finances and membership fees.' },
  { group: 'trustee', position: 'Trustee', name: 'Kev Cumming', description: 'Also SDK Fixture & Event Officer.' },
  { group: 'trustee', position: 'Trustee', name: 'Stewart Ferrie', description: "Also SDK Men's Captain." },
  { group: 'trustee', position: 'Trustee', name: 'Erika Lever-Hogg', description: 'Also SDK Safeguarding Officer.' },
  { group: 'officer', position: 'Secretary', name: "Samantha O'Donnell", description: "Also SDK Women's Captain." },
  { group: 'officer', position: 'Social Media Officer', name: 'Sophie McKinlay', description: 'SDK news, social media and communications.' },
];

const g = globalThis as unknown as { sdkMgmtSeeded?: Promise<void> };

const SEED_VERSION = 'management-seed-v2';
const seedMarker = mongoose.models.SeedMarker ?? mongoose.model('SeedMarker', new Schema({ _id: String, at: Date }, { collection: 'seed_markers' }));

/**
 * Seeds the SDK Board and officers.
 * - Empty collection: inserts the current list.
 * - Upgrading from the first version: removes ONLY untouched placeholders
 *   (no name and no photo), then adds anyone missing. Profiles edited by staff are kept.
 * Runs once (marker stored in seed_markers).
 */
export function ensureManagementDefaults(): Promise<void> {
  if (!g.sdkMgmtSeeded) {
    g.sdkMgmtSeeded = (async () => {
      await connectDb();
      if (await seedMarker.exists({ _id: SEED_VERSION })) return;
      await ManagementProfile.deleteMany({ name: '', photoType: null });
      const existing = new Set((await ManagementProfile.find({}, { name: 1 }).lean()).map((d) => d.name.trim().toLowerCase()));
      const missing = DEFAULTS.filter((d) => !existing.has(d.name.toLowerCase()));
      if (missing.length) await ManagementProfile.insertMany(missing.map((d) => ({ ...d, order: DEFAULTS.indexOf(d) * 10, published: true })));
      await seedMarker.create({ _id: SEED_VERSION, at: new Date() });
    })().catch((err: unknown) => {
      g.sdkMgmtSeeded = undefined;
      throw err;
    });
  }
  return g.sdkMgmtSeeded;
}

export interface ManagementCard {
  id: string;
  group: ManagementGroup;
  position: string;
  name: string;
  description: string;
  order: number;
  published: boolean;
  photoUrl: string | null;
}

export async function listManagement(opts: { publishedOnly: boolean }): Promise<ManagementCard[]> {
  await ensureManagementDefaults();
  const docs = await ManagementProfile.find(opts.publishedOnly ? { published: true } : {}).sort({ group: 1, order: 1, createdAt: 1 }).lean();
  return docs.map((d) => ({
    id: String(d._id),
    group: d.group,
    position: d.position,
    name: d.name,
    description: d.description,
    order: d.order,
    published: d.published,
    photoUrl: d.photoType ? `/api/management/photo/${String(d._id)}?v=${d.photoUpdatedAt ? new Date(d.photoUpdatedAt).getTime() : 0}` : null,
  }));
}

/** Only PNG, JPEG and WebP, checked by the file's real content (not its name). */
export function detectImageType(buf: Buffer): string | null {
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/** Placeholder cards used if the database cannot be reached. */
export function placeholderCards(): ManagementCard[] {
  return DEFAULTS.map((d, i) => ({ id: `placeholder-${i}`, ...d, order: i * 10, published: true, photoUrl: null }));
}
