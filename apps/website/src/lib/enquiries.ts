import 'server-only';
import mongoose, { Schema, type Model, type Types } from 'mongoose';

export const ENQUIRY_TOPICS = [
  { key: 'membership', label: 'How to join / membership', to: 'Secretary' },
  { key: 'chairperson', label: 'Contact the Chairperson', to: 'Chairperson' },
  { key: 'treasurer', label: 'Fees and payments (Treasurer)', to: 'Treasurer' },
  { key: 'secretary', label: 'General club business (Secretary)', to: 'Secretary' },
  { key: 'events', label: 'Events and race days', to: 'Fixture & Event Officer' },
  { key: 'safeguarding', label: 'Safeguarding concern', to: 'Safeguarding Officer' },
  { key: 'other', label: 'Something else', to: 'Secretary' },
] as const;
export type EnquiryTopic = (typeof ENQUIRY_TOPICS)[number]['key'];

export interface EnquiryDoc {
  _id: Types.ObjectId;
  topic: EnquiryTopic;
  name: string;
  replyMethod: 'email' | 'text' | 'whatsapp' | 'discord'; // discord: old messages only
  replyTo: string; // email address
  phone?: string; // UK mobile, only when they chose text or WhatsApp
  alertMessageId?: string; // Discord alert message (so it can be removed when the enquiry is deleted)
  alertWebhookKey?: string; // which CONTACT_WEBHOOK_* env var posted it
  message: string;
  status: 'new' | 'replied' | 'closed';
  createdAt: Date;
}

const schema = new Schema<EnquiryDoc>(
  {
    topic: { type: String, enum: ENQUIRY_TOPICS.map((t) => t.key), required: true },
    name: { type: String, required: true, maxlength: 80 },
    replyMethod: { type: String, enum: ['email', 'text', 'whatsapp', 'discord'], required: true },
    replyTo: { type: String, required: true, maxlength: 120 },
    phone: { type: String, maxlength: 20 },
    alertMessageId: { type: String, maxlength: 32 },
    alertWebhookKey: { type: String, maxlength: 40 },
    message: { type: String, required: true, maxlength: 2000 },
    status: { type: String, enum: ['new', 'replied', 'closed'], default: 'new' },
  },
  { timestamps: { createdAt: true, updatedAt: true }, collection: 'enquiries' },
);
schema.index({ createdAt: -1 });

export const Enquiry: Model<EnquiryDoc> =
  (mongoose.models.Enquiry as Model<EnquiryDoc> | undefined) ?? mongoose.model<EnquiryDoc>('Enquiry', schema);
