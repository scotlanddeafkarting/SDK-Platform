/** What a visitor may see about an event. Safe for browser components. */
export interface PublicEvent {
  id: string;
  title: string;
  type: string;
  art: 'practice' | 'championship' | 'social' | 'other';
  date: string; // "2027-01-23", UK
  time: string; // "10:00", UK
  venue: string;
  status: 'upcoming' | 'postponed' | 'cancelled' | 'past';
  note?: string;
}
