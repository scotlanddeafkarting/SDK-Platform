import { EVENT_TYPE_LABEL, TYPE_CHAMP, TYPE_PAY, type EventType, type PayMethod } from '@/lib/karting';

/**
 * The event form boxes, shared by "create" and "edit" (staff page and Member Portal).
 * The boxes depend on the event type (picked first). Members: practice + pay yourself only.
 */
export interface EventValues {
  name: string;
  circuit: string;
  startsAt: string; // "2026-12-25T19:30", UK time
  capacity: number | '';
  fee: string; // "25.00"
  payMethod: PayMethod;
  payInfo: string;
  accessNotes: string;
  details: string;
  championshipId: string;
  round: string;
  hostClub: string;
  country: string;
  endsAt: string;
  entryDeadline: string; // "2027-04-30"
  feeText: string;
  docLinks: string;
}
export interface SeasonOption {
  id: string;
  name: string;
  kind: string;
  rounds: { name: string; free: boolean }[];
}
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';
const PAY_LABEL: Record<PayMethod, string> = {
  sdk_bank: 'SDK bank transfer (Treasurer pays the circuit)',
  circuit: 'Pay yourself (online or on the day)',
};

/**
 * part: "details" or "payment" shows only those boxes (New event wizard steps); "all" shows everything (Edit).
 * Details: name, circuit, date, places, season, host club. Payment: fee, how people pay, link / how to enter, logo.
 */
export function EventFields({
  type,
  v,
  staff,
  seasons = [],
  part = 'all',
}: {
  type: EventType;
  v?: Partial<EventValues>;
  staff: boolean;
  seasons?: SeasonOption[];
  part?: 'all' | 'details' | 'payment';
}) {
  const ext = type === 'external';
  const pays = staff ? TYPE_PAY[type] : (['circuit'] as const);
  const kind = TYPE_CHAMP[type];
  const mySeasons = seasons.filter((s) => s.kind === kind);
  const details = part !== 'payment';
  const payment = part !== 'details';
  return (
    <>
      {details && (
        <>
          <input type="hidden" name="type" value={type} />
          {part === 'all' && <p className="text-sm font-bold text-saltire sm:col-span-2">{EVENT_TYPE_LABEL[type]}</p>}
          <label className="text-sm font-semibold sm:col-span-2">
            Name
            <input name="name" required maxLength={120} defaultValue={v?.name} className={field} />
          </label>
          <label className="text-sm font-semibold">
            Circuit
            <input name="circuit" required maxLength={120} defaultValue={v?.circuit} placeholder="e.g. Larkhall Circuit" className={field} />
          </label>
          <label className="text-sm font-semibold">
            Date and time (UK)
            <input type="datetime-local" name="startsAt" required defaultValue={v?.startsAt} className={field} />
          </label>
          <label className="text-sm font-semibold">
            Places <span className="font-normal text-slate-500">(optional, empty = no limit)</span>
            <input type="number" name="capacity" min={1} max={500} defaultValue={v?.capacity === 500 ? '' : v?.capacity} className={field} />
          </label>

          {kind && staff && (
            <fieldset className="grid gap-3 rounded-lg p-3 ring-1 ring-blue-200 sm:col-span-2 sm:grid-cols-2">
              <legend className="px-1 text-sm font-bold text-saltire">Championship season (optional)</legend>
              <p className="text-xs text-slate-500 sm:col-span-2">
                Link this race to a season round. Results entered on the Championship page then count for the standings.
              </p>
              <label className="text-sm font-semibold">
                Season
                <select name="championshipId" defaultValue={v?.championshipId ?? ''} className={field}>
                  <option value="">Not part of a season</option>
                  {mySeasons.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Round
                <select name="round" defaultValue={v?.round || 'new'} className={field}>
                  <option value="new">New round (added to the season)</option>
                  {mySeasons.flatMap((s) =>
                    s.rounds
                      .filter((r) => r.free || r.name === v?.round)
                      .map((r) => (
                        <option key={`${s.id}-${r.name}`} value={r.name}>
                          {s.name}: {r.name}
                        </option>
                      )),
                  )}
                </select>
              </label>
              {mySeasons.length === 0 && <p className="text-xs text-amber-700 sm:col-span-2">No season yet: create one on the Championship page first.</p>}
            </fieldset>
          )}

          {ext && (
            <fieldset className="grid gap-3 rounded-lg p-3 ring-1 ring-slate-200 sm:col-span-2 sm:grid-cols-2">
              <legend className="px-1 text-sm font-bold text-saltire">Host club</legend>
              <label className="text-sm font-semibold">
                Host club
                <input name="hostClub" required maxLength={120} defaultValue={v?.hostClub} className={field} />
              </label>
              <label className="text-sm font-semibold">
                Country
                <input name="country" required maxLength={60} defaultValue={v?.country} className={field} />
              </label>
              <label className="text-sm font-semibold">
                Ends (UK time, optional)
                <input type="datetime-local" name="endsAt" defaultValue={v?.endsAt} className={field} />
              </label>
              <label className="text-sm font-semibold">
                Entry deadline (optional)
                <input type="date" name="entryDeadline" defaultValue={v?.entryDeadline} className={field} />
              </label>
            </fieldset>
          )}

          {type === 'edkc_team' && (
            <p className="rounded-lg bg-mist p-3 text-sm sm:col-span-2">
              The team (selected drivers and reserves) comes from the <strong>Team Management</strong> page. Change it there; this event and Discord show it.
            </p>
          )}

          <label className="text-sm font-semibold sm:col-span-2">
            Communication at this event (optional)
            <input
              name="accessNotes"
              maxLength={500}
              defaultValue={v?.accessNotes}
              placeholder="e.g. Written briefing on screen, BSL interpreter booked, visual flags"
              className={field}
            />
          </label>
          <label className="text-sm font-semibold sm:col-span-2">
            Details (optional)
            <textarea name="details" rows={3} maxLength={4000} defaultValue={v?.details} className="mt-1 block w-full rounded-md border p-2 text-sm" />
          </label>
        </>
      )}

      {payment && (
        <>
          {ext ? (
            <label className="text-sm font-semibold">
              Entry fee (paid to the host, any currency)
              <input name="feeText" maxLength={40} defaultValue={v?.feeText} placeholder="e.g. £120 or €120" className={field} />
            </label>
          ) : (
            <label className="text-sm font-semibold">
              Entry fee £ (optional)
              <input name="fee" inputMode="decimal" defaultValue={v?.fee} placeholder="e.g. 25.00" className={field} />
            </label>
          )}
          <label className="text-sm font-semibold">
            How do people pay?
            {pays.length > 1 ? (
              <select name="payMethod" defaultValue={v?.payMethod ?? pays[0]} className={field}>
                {pays.map((p) => (
                  <option key={p} value={p}>
                    {PAY_LABEL[p]}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input type="hidden" name="payMethod" value={pays[0]} />
                <span className={`${field} flex items-center border-dashed font-semibold`}>{ext ? 'Pay the host club yourself' : PAY_LABEL[pays[0]!]}</span>
              </>
            )}
          </label>
          {(ext || pays.includes('circuit')) && (
            <label className="text-sm font-semibold sm:col-span-2">
              {ext ? 'Link or how to enter' : 'Circuit link or how to pay (if paying yourself)'}
              <input
                name="payInfo"
                required={ext}
                maxLength={500}
                defaultValue={v?.payInfo}
                placeholder={ext ? 'https://… or e.g. Contact NIDKC for payment details' : 'https://… or e.g. Pay at reception on the day'}
                className={field}
              />
            </label>
          )}
          {ext && (
            <>
              <label className="text-sm font-semibold">
                Regulations / documents (link, optional)
                <input name="docLinks" maxLength={500} defaultValue={v?.docLinks} placeholder="https://…" className={field} />
              </label>
              <label className="text-sm font-semibold">
                Host club logo (optional, PNG/JPG, up to 2 MB)
                <input type="file" name="hostLogo" accept="image/png,image/jpeg,image/webp" className="mt-1 block w-full text-sm" />
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  Sent to Discord once when published, then deleted. Not kept in the SDK database.
                </span>
              </label>
            </>
          )}
        </>
      )}
    </>
  );
}
