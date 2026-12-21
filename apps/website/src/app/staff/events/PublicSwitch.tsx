import { Clock, Globe, Lock } from 'lucide-react';
import type { EventStatus } from '@/lib/karting';
import { setEventPublic } from './actions';

type Visibility = 'public' | 'waiting' | 'members';

/** Where an event shows: the staff choice plus whether it is published yet. */
function visibilityOf(ev: { showOnWebsite?: boolean; status: EventStatus }): Visibility {
  if (!ev.showOnWebsite) return 'members';
  return ev.status === 'draft' || ev.status === 'awaiting_approval' ? 'waiting' : 'public';
}

const LOOK = {
  public: { label: 'Public website', tone: 'bg-emerald-50 text-emerald-800', Icon: Globe, message: 'Public: visitors can see this event now.' },
  waiting: { label: 'Public after Publish', tone: 'bg-amber-50 text-amber-900', Icon: Clock, message: 'Waiting: it will show after this event is published.' },
  members: { label: 'Members only', tone: 'bg-mist text-slate-700', Icon: Lock, message: 'Not public: this event is not on the public website.' },
} as const;

/** Label on each event card: icon and words, never colour alone. */
export function VisibilityLabel({ ev }: { ev: { showOnWebsite?: boolean; status: EventStatus } }) {
  const { label, tone, Icon } = LOOK[visibilityOf(ev)];
  return (
    <span className={`mt-3 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold ${tone}`}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {label}
    </span>
  );
}

/** "Show on public website" in the event panel. Only people who can publish may change it. */
export function PublicSwitch({ id, ev, canPublish }: { id: string; ev: { showOnWebsite?: boolean; status: EventStatus }; canPublish: boolean }) {
  const on = !!ev.showOnWebsite;
  const { tone, message } = LOOK[visibilityOf(ev)];
  return (
    <section aria-labelledby="public-switch" className={`rounded-lg p-4 ring-1 ${on ? 'ring-2 ring-[#58b7ff]' : 'ring-slate-200'}`}>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 id="public-switch" className="text-base font-extrabold text-ink">
            Show on public website
          </h3>
          <p id="public-switch-hint" className="mt-0.5 text-sm text-slate-600">
            Anyone can see it, without signing in. No names, bookings or payments are shown.
          </p>
        </div>
        {canPublish ? (
          <form action={setEventPublic} className="shrink-0">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="show" value={on ? '0' : '1'} />
            <button
              type="submit"
              role="switch"
              aria-checked={on}
              aria-labelledby="public-switch"
              aria-describedby="public-switch-hint"
              className="flex h-11 items-center gap-2.5 rounded-md px-1 text-base font-extrabold text-ink"
            >
              <span className="w-8 text-right">{on ? 'On' : 'Off'}</span>
              <span className={`flex h-8 w-14 items-center rounded-full border-2 px-1 ${on ? 'justify-end border-[#8fd0ff] bg-saltire' : 'justify-start border-[#8aa3bd] bg-[#24374c]'}`}>
                <span className="h-5 w-5 rounded-full" style={{ backgroundColor: '#fff' }} />
              </span>
            </button>
          </form>
        ) : (
          <span className="shrink-0 text-base font-extrabold text-ink">{on ? 'On' : 'Off'}</span>
        )}
      </div>
      <p role="status" className={`mt-3 rounded-lg px-3 py-2.5 text-sm font-semibold ${tone}`}>
        {message}
      </p>
      {!canPublish && <p className="mt-2 text-xs text-slate-500">Only staff who can publish events can change this.</p>}
    </section>
  );
}
