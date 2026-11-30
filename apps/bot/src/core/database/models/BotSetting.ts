/**
 * Small values the bot needs to remember between restarts
 * (e.g. a fingerprint of the commands last sent to Discord).
 */
import { model, Schema } from 'mongoose';

export interface BotSettingDoc {
  key: string;
  value: string;
}

const schema = new Schema<BotSettingDoc>(
  {
    key: { type: String, required: true, unique: true },
    value: { type: String, required: true },
  },
  { timestamps: true, versionKey: false },
);

export const BotSetting = model<BotSettingDoc>('BotSetting', schema);

export async function getBotSetting(key: string): Promise<string | null> {
  const doc = await BotSetting.findOne({ key }).lean();
  return doc?.value ?? null;
}

export async function setBotSetting(key: string, value: string): Promise<void> {
  await BotSetting.updateOne({ key }, { $set: { value } }, { upsert: true });
}
