import { EVENT_TYPE_LABEL, EVENT_TYPES, type EventType, type PayMethod } from '@/lib/karting';

/**
 * The event form boxes, shared by "create" and "edit" (staff page and Member Portal).
 * staff = may choose any type and SDK bank transfer. Members: practice + pay the circuit only.
 */
export interface EventValues {
  name: string;
  type: EventType;
  circuit: string;
  startsAt: string; // "2026-12-25T19:30", UK time
  capacity: number | '';
  fee: string; // "25.00"
  payMethod: PayMethod;
  payInfo: string;
  accessNotes: string;
  details: string;
}
const field = 'mt-1 block h-10 w-full rounded-md border px-2 text-sm';

export function EventFields({ v, staff }: { v?: Partial<EventValues>; staff: boolean }) {
  return (
    <>
      <label className="text-sm font-semibold">
        Name
        <input name="name" required maxLength={120} defaultValue={v?.name} placeholder="e.g. SDK Round 1" className={field} />
      </label>
      {staff ? (
        <label className="text-sm font-semibold">
          Type
          <select name="type" defaultValue={v?.type ?? 'race'} className={field}>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {EVENT_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="type" value="practice" />
      )}
      <label className="text-sm font-semibold">
        Circuit
        <input name="circuit" required maxLength={120} defaultValue={v?.circuit} placeholder="e.g. Larkhall Circuit" className={field} />
      </label>
      <label className="text-sm font-semibold">
        Date and time (UK)
        <input type="datetime-local" name="startsAt" required defaultValue={v?.startsAt} className={field} />
      </label>
      <label className="text-sm font-semibold">
        Places
        <input type="number" name="capacity" required min={1} max={500} defaultValue={v?.capacity} className={field} />
      </label>
      <label className="text-sm font-semibold">
        {staff ? 'Entry fee £ (optional)' : 'Fee £ (paid to the circuit, optional)'}
        <input name="fee" inputMode="decimal" defaultValue={v?.fee} placeholder="e.g. 25.00" className={field} />
      </label>
      {staff ? (
        <label className="text-sm font-semibold">
          How do people pay?
          <select name="payMethod" defaultValue={v?.payMethod ?? 'sdk_bank'} className={field}>
            <option value="sdk_bank">SDK bank transfer (Treasurer pays the circuit)</option>
            <option value="circuit">Pay the circuit yourself (online or on the day)</option>
          </select>
        </label>
      ) : (
        <input type="hidden" name="payMethod" value="circuit" />
      )}
      <label className={`text-sm font-semibold ${staff ? '' : 'sm:col-span-2'}`}>
        Circuit booking link or payment instructions (if paying the circuit)
        <input name="payInfo" maxLength={500} defaultValue={v?.payInfo} placeholder="https://… or Pay at reception on the day" className={field} />
      </label>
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
  );
}
