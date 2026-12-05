import Image from 'next/image';
import { ImagePlus, Plus, Trash2, UserRound } from 'lucide-react';
import { MANAGEMENT_GROUPS, listManagement } from '@/lib/management';
import { addManagementProfile, deleteManagementProfile, saveManagementProfile } from './management-actions';

const input = 'w-full rounded-md border border-slate-300 px-3 py-2 text-sm';

export async function ManagementEditor() {
  const cards = await listManagement({ publishedOnly: false });
  return (
    <div className="space-y-10">
      {MANAGEMENT_GROUPS.map((g) => (
        <section key={g.key} aria-labelledby={`grp-${g.key}`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id={`grp-${g.key}`} className="font-display text-lg font-bold uppercase">{g.label}</h2>
            <form action={addManagementProfile}>
              <input type="hidden" name="group" value={g.key} />
              <button type="submit" className="inline-flex items-center gap-2 rounded-md bg-saltire px-3 py-2 text-sm font-semibold text-white hover:bg-saltire-dark"><Plus className="h-4 w-4" aria-hidden="true" /> Add position</button>
            </form>
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            {cards.filter((c) => c.group === g.key).map((c) => (
              <div key={c.id} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <form action={saveManagementProfile} className="grid gap-4 sm:grid-cols-[120px_1fr]">
                  <input type="hidden" name="id" value={c.id} />
                  <div className="flex flex-col items-center gap-2">
                    {c.photoUrl && c.published ? (
                      <Image src={c.photoUrl} alt={`Photo of ${c.name || c.position}`} width={120} height={120} unoptimized className="h-[120px] w-[120px] rounded-full object-cover ring-2 ring-saltire" />
                    ) : (
                      <span className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-mist ring-2 ring-slate-300"><UserRound className="h-12 w-12 text-slate-500" aria-hidden="true" /></span>
                    )}
                    {c.photoUrl && !c.published && <p className="text-center text-xs text-slate-500">Photo saved (shown when published)</p>}
                    <label className="flex w-full cursor-pointer items-center justify-center gap-1 rounded-md border border-slate-300 px-2 py-1.5 text-xs font-semibold">
                      <ImagePlus className="h-4 w-4" aria-hidden="true" /> Upload photo
                      <input type="file" name="photo" accept="image/png,image/jpeg,image/webp" className="sr-only" />
                    </label>
                    {c.photoUrl && <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="removePhoto" /> Remove photo</label>}
                  </div>
                  <div className="grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="text-xs font-semibold">Position (title)<input name="position" defaultValue={c.position} required maxLength={80} className={`mt-1 ${input}`} /></label>
                      <label className="text-xs font-semibold">Name<input name="name" defaultValue={c.name} maxLength={80} placeholder="To be announced" className={`mt-1 ${input}`} /></label>
                    </div>
                    <label className="text-xs font-semibold">Description<textarea name="description" defaultValue={c.description} maxLength={600} rows={3} className={`mt-1 ${input}`} /></label>
                    <div className="flex flex-wrap items-end gap-4">
                      <label className="text-xs font-semibold">Group
                        <select name="group" defaultValue={c.group} className={`mt-1 ${input}`}>{MANAGEMENT_GROUPS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
                      </label>
                      <label className="w-24 text-xs font-semibold">Order<input type="number" name="order" defaultValue={c.order} min={0} max={9999} className={`mt-1 ${input}`} /></label>
                      <label className="flex items-center gap-2 pb-2 text-sm font-semibold"><input type="checkbox" name="published" defaultChecked={c.published} /> Show on website</label>
                    </div>
                    <div className="flex justify-end"><button type="submit" className="rounded-md bg-saltire px-4 py-2 text-sm font-semibold text-white hover:bg-saltire-dark">Save</button></div>
                  </div>
                </form>
                <form action={deleteManagementProfile} className="mt-3 border-t border-slate-200 pt-3 text-right">
                  <input type="hidden" name="id" value={c.id} />
                  <button type="submit" className="inline-flex items-center gap-1 text-xs font-semibold text-red-400 hover:underline"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete position</button>
                </form>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
