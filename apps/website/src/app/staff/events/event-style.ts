import type { EventStatus, EventType } from '@/lib/karting';

/** Colour per event type: the strip on each card and the chip in the calendar. */
export const TYPE_COLOUR: Record<EventType, string> = {
  practice: '#58b7ff',
  league: '#f59e0b',
  duo: '#a78bfa',
  quad: '#fb7185',
  sdk_open: '#facc15',
  external: '#34d399',
  edkc_individual: '#f472b6',
  edkc_team: '#ec4899',
  race: '#f59e0b',
  social: '#94a3b8',
  other: '#94a3b8',
};
export const STATUS_TONE: Record<EventStatus, string> = {
  awaiting_approval: 'bg-amber-50 text-amber-800 ring-amber-300',
  draft: 'text-slate-500 ring-slate-300',
  upcoming: 'bg-blue-50 text-saltire ring-blue-200',
  postponed: 'bg-amber-50 text-amber-700 ring-amber-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-300',
  finished: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};
