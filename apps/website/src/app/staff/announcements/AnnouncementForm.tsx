'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ANN_CATEGORIES, AUDIENCE_LABEL, type AnnAudience, type DiscordPing, type DiscordStyle } from '@/lib/announcements-shared';
import { saveAnnouncement } from './actions';

export interface AnnFormValues {
  id?: string;
  title: string;
  body: string;
  category: string;
  audience: AnnAudience;
  bslVideoName: string; // BSL video already attached ('' = none)
  bslVideoState: 'none' | 'waiting' | 'posted';
  toWebsite: boolean;
  toPortal: boolean;
  toDiscord: boolean;
  featured: boolean;
  publishAt: string;
  discordStyle: DiscordStyle;
  discordPing: DiscordPing;
  discordButton: boolean;
}

const field = 'mt-1 block w-full rounded-md border px-3 text-sm';
const plain = (t: string) => t.replace(/\*\*(.+?)\*\*/g, '$1');
const LOGO = '/brand/sdk-logo-secondary.png';

/**
 * Uploads the BSL video to /api/announcements/video in parts (Vercel limits each request to 4.5 MB).
 * Returns the stored file id, which is sent with the form.
 */
async function uploadVideo(file: File, onProgress: (pct: number) => void): Promise<string> {
  const json = async (r: Response) => {
    const body = (await r.json().catch(() => ({}))) as { error?: string } & Record<string, unknown>;
    if (!r.ok) throw new Error(body.error ?? 'Upload failed. Try again.');
    return body;
  };
  const start = await json(
    await fetch('/api/announcements/video', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ size: file.size, name: file.name }),
    }),
  );
  const id = String(start.uploadId);
  const part = Number(start.partBytes);
  const count = Math.ceil(file.size / part);
  for (let n = 0; n < count; n++) {
    await json(await fetch(`/api/announcements/video?id=${id}&n=${n}`, { method: 'PUT', body: file.slice(n * part, (n + 1) * part) }));
    onProgress(Math.round(((n + 1) / count) * 100));
  }
  const done = await json(await fetch(`/api/announcements/video?id=${id}&finish=1`, { method: 'POST' }));
  return String(done.fileId);
}

/** Bold (**text**) shown as bold in the website / portal preview. Text only — never HTML. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\*\*.+?\*\*)/g)
        .map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>))}
    </>
  );
}

export function AnnouncementForm({ initial, canEveryone }: { initial: AnnFormValues; canEveryone: boolean }) {
  const [v, setV] = useState(initial);
  const [tab, setTab] = useState<'web' | 'portal' | 'discord'>(initial.toDiscord ? 'discord' : 'web');
  const [newVideo, setNewVideo] = useState<File | null>(null);
  const [videoSrc, setVideoSrc] = useState('');
  const [videoError, setVideoError] = useState('');
  const [removeVideo, setRemoveVideo] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null); // % while the video uploads
  const uploadRef = useRef<HTMLInputElement>(null);
  /** With a new video: upload it first, put its id in the form, then submit again with the same button. */
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    if (!newVideo || uploadRef.current?.value) return;
    e.preventDefault();
    if (uploading !== null) return;
    const form = e.currentTarget;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    setVideoError('');
    setUploading(0);
    uploadVideo(newVideo, setUploading)
      .then((fileId) => {
        if (uploadRef.current) uploadRef.current.value = fileId;
        form.requestSubmit(submitter ?? undefined);
      })
      .catch((err: unknown) => setVideoError(err instanceof Error ? err.message : 'Upload failed. Try again.'))
      .finally(() => setUploading(null));
  };
  useEffect(
    () => () => {
      if (videoSrc) URL.revokeObjectURL(videoSrc);
    },
    [videoSrc],
  );
  /** Returns false if the file was rejected. */
  const pickVideo = (file: File | null): boolean => {
    setVideoError('');
    if (videoSrc) URL.revokeObjectURL(videoSrc);
    if (file && file.size > 10 * 1024 * 1024) {
      setVideoError(`That video is ${(file.size / 1048576).toFixed(1)} MB. Discord allows 10 MB: trim or compress it.`);
      setNewVideo(null);
      setVideoSrc('');
      return false;
    }
    if (uploadRef.current) uploadRef.current.value = ''; // a new choice must be uploaded again
    setNewVideo(file);
    setVideoSrc(file ? URL.createObjectURL(file) : '');
    return true;
  };
  const set = <K extends keyof AnnFormValues>(k: K, val: AnnFormValues[K]) => setV((o) => ({ ...o, [k]: val }));
  const isPublic = v.audience === 'everyone';
  const webOn = isPublic && v.toWebsite;
  const linkOnly = !isPublic;
  const text = plain(v.body);
  const title = v.title || 'Your title';
  const ping = { none: '', members: '@SDK Member', everyone: '@everyone' }[v.discordPing];
  const discordBody = linkOnly
    ? `A new ${v.audience === 'staff' ? 'staff' : 'members-only'} announcement is in the Member Portal. Sign in to read it.`
    : text.length > 1500
      ? `${text.slice(0, 1500)}…`
      : text;

  const dest = (name: 'toWebsite' | 'toPortal' | 'toDiscord', label: string, hint: string, disabled = false) => (
    <label
      className={`flex min-w-[190px] flex-1 cursor-pointer items-start gap-2 rounded-lg px-3 py-2 ring-1 ring-slate-300 has-[:checked]:bg-[#0c2747] has-[:checked]:ring-2 has-[:checked]:ring-[#58b7ff] ${disabled ? 'cursor-not-allowed opacity-55' : ''}`}
    >
      <input
        type="checkbox"
        name={name}
        checked={v[name] && !disabled}
        disabled={disabled}
        onChange={(e) => set(name, e.target.checked)}
        className="mt-0.5 h-4 w-4"
      />
      <span>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </label>
  );
  const tabBtn = (k: typeof tab, label: string) => (
    <button
      key={k}
      type="button"
      role="tab"
      aria-selected={tab === k}
      onClick={() => setTab(k)}
      className={`min-h-10 border-b-[3px] px-3 text-sm font-bold ${tab === k ? 'border-[#58b7ff] text-ink' : 'border-transparent text-slate-500'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-wrap items-start gap-5">
      <form
        action={saveAnnouncement}
        onSubmit={onSubmit}
        className="min-w-0 flex-[1_1_520px] space-y-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
      >
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">{v.id ? 'Edit announcement' : 'Write'}</h2>
        {v.id && <input type="hidden" name="id" value={v.id} />}
        <input ref={uploadRef} type="hidden" name="videoUpload" defaultValue="" />
        <label className="block text-sm font-semibold">
          Title <span className="font-normal text-slate-500">({v.title.length}/150)</span>
          <input
            name="title"
            required
            maxLength={150}
            value={v.title}
            onChange={(e) => set('title', e.target.value)}
            className={`${field} h-11 text-base font-semibold`}
          />
        </label>
        <label className="block text-sm font-semibold">
          Message <span className="font-normal text-slate-500">({v.body.length}/4000 · **bold** works)</span>
          <textarea
            name="body"
            required
            maxLength={4000}
            rows={8}
            value={v.body}
            onChange={(e) => set('body', e.target.value)}
            className={`${field} py-2 leading-relaxed`}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-semibold">
            Category
            <select name="category" value={v.category} onChange={(e) => set('category', e.target.value)} className={`${field} h-10`}>
              {ANN_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Who can see it
            <select name="audience" value={v.audience} onChange={(e) => set('audience', e.target.value as AnnAudience)} className={`${field} h-10`}>
              {Object.entries(AUDIENCE_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <div className="text-sm font-semibold">
            <label htmlFor="bslVideo">BSL video for Discord (optional)</label>
            <input
              id="bslVideo"
              type="file"
              accept="video/mp4,video/quicktime,video/webm"
              disabled={!isPublic}
              onChange={(e) => {
                if (!pickVideo(e.target.files?.[0] ?? null)) e.target.value = ''; // too big: clear the box
              }}
              className="mt-1 block w-full text-sm font-normal file:mr-3 file:h-9 file:rounded-md file:border-0 file:bg-saltire file:px-3 file:font-semibold file:text-white disabled:opacity-50"
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              {!isPublic
                ? 'Public announcements only.'
                : uploading !== null
                  ? `Uploading video… ${uploading}%`
                  : videoError || 'MP4, MOV or WebM · max 10 MB (about 1–2 minutes).'}
            </span>
            {v.bslVideoName && !newVideo && (
              <label className="mt-1 flex items-center gap-2 text-xs font-normal">
                <input type="checkbox" name="removeVideo" checked={removeVideo} onChange={(e) => setRemoveVideo(e.target.checked)} className="h-4 w-4" />
                Remove “{v.bslVideoName}” ({v.bslVideoState === 'posted' ? 'in Discord' : 'waiting to post'})
              </label>
            )}
          </div>
        </div>

        <fieldset>
          <legend className="text-sm font-semibold">Send to</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {dest('toWebsite', 'Website News page', isPublic ? 'Public — anyone can read' : 'Off: public news only', !isPublic)}
            {dest('toPortal', 'Member Portal', 'Dashboard + 🔔 notification')}
            {dest('toDiscord', 'Discord', '#announcement via SDK Guardian')}
          </div>
        </fieldset>

        {v.toDiscord && (
          <div className="rounded-lg bg-[#0d1435] p-4 text-white ring-1 ring-[#3b4aa8]">
            <p className="text-sm font-bold text-[#c7cdff]">Discord options</p>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
              <div role="radiogroup" aria-label="Discord style" className="flex gap-2">
                {(['embed', 'plain'] as const).map((s) => (
                  <label
                    key={s}
                    className={`cursor-pointer rounded-md px-3 py-1.5 font-semibold ring-1 ${v.discordStyle === s ? 'bg-[#5865f2] ring-[#5865f2]' : 'ring-[#42688d]'}`}
                  >
                    <input
                      type="radio"
                      name="discordStyle"
                      value={s}
                      checked={v.discordStyle === s}
                      onChange={() => set('discordStyle', s)}
                      className="sr-only"
                    />
                    {s === 'embed' ? 'Embed (card)' : 'Plain text'}
                  </label>
                ))}
              </div>
              <label className="font-semibold">
                Notify
                <select
                  name="discordPing"
                  value={v.discordPing}
                  onChange={(e) => set('discordPing', e.target.value as DiscordPing)}
                  className="ml-2 h-9 rounded-md bg-[#071426] px-2 ring-1 ring-[#42688d]"
                >
                  <option value="none">Nobody (silent)</option>
                  <option value="members">@SDK Member</option>
                  {canEveryone && <option value="everyone">@everyone</option>}
                </select>
              </label>
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  name="discordButton"
                  checked={v.discordButton}
                  onChange={(e) => set('discordButton', e.target.checked)}
                  className="h-4 w-4"
                />
                Show “{linkOnly ? 'Read in the Member Portal' : 'Read on the SDK website'}” button
              </label>
            </div>
            <p className="mt-2 text-xs text-[#a4b6ce]">
              {linkOnly
                ? 'Members-only / staff: Discord gets a link only, never the message itself.'
                : `The full message is posted.${canEveryone ? '' : ' @everyone is for Trustees only.'}`}
            </p>
          </div>
        )}
        {!v.toDiscord && (
          <>
            <input type="hidden" name="discordStyle" value={v.discordStyle} />
            <input type="hidden" name="discordPing" value={v.discordPing} />
            {v.discordButton && <input type="hidden" name="discordButton" value="on" />}
          </>
        )}

        <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-4">
          <button
            type="submit"
            name="intent"
            value="publish"
            className="h-11 rounded-md bg-saltire px-5 text-sm font-semibold text-white hover:bg-saltire-dark"
          >
            Publish now
          </button>
          <label className="text-sm font-semibold">
            Or schedule for
            <input type="datetime-local" name="publishAt" value={v.publishAt} onChange={(e) => set('publishAt', e.target.value)} className={`${field} h-11`} />
          </label>
          <button type="submit" name="intent" value="schedule" className="h-11 rounded-md border px-4 text-sm font-semibold hover:bg-mist">
            Schedule
          </button>
          <button type="submit" name="intent" value="draft" className="h-11 rounded-md border px-4 text-sm font-semibold hover:bg-mist">
            Save draft
          </button>
          <label className="ml-auto flex items-center gap-2 text-sm">
            <input type="checkbox" name="featured" checked={v.featured} onChange={(e) => set('featured', e.target.checked)} className="h-4 w-4" /> Pin to top of
            News
          </label>
        </div>
      </form>

      <section aria-label="Preview" className="min-w-0 flex-[1_1_420px] rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 lg:sticky lg:top-4">
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-ink">Preview</h2>
        <div role="tablist" className="mb-4 mt-2 flex gap-1 border-b border-slate-200">
          {tabBtn('web', 'Website')}
          {tabBtn('portal', 'Member Portal')}
          {tabBtn('discord', 'Discord')}
        </div>

        {tab === 'web' &&
          (webOn ? (
            <article className="overflow-hidden rounded-xl bg-[#071426] text-white ring-1 ring-[#24486b]">
              <div className="flex h-28 items-end bg-gradient-to-br from-saltire to-[#0a1f3c] p-3">
                <span className="rounded bg-white px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-saltire">{v.category}</span>
              </div>
              <div className="p-4">
                <p className="text-xs text-[#a4b6ce]">
                  {new Date().toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}{' '}
                  · SDK
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold leading-tight">{title}</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#dbe6f3]">
                  <Rich text={v.body} />
                </p>
              </div>
            </article>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">
              {isPublic ? 'Website is switched off for this announcement.' : 'Members-only and staff news never appears on the public website.'}
            </p>
          ))}

        {tab === 'portal' &&
          (v.toPortal ? (
            <div className="rounded-xl bg-[#071426] p-4 text-white ring-1 ring-[#24486b]">
              <p className="mb-2 text-[11px] font-extrabold tracking-widest text-[#58b7ff]">MEMBER PORTAL · LATEST NEWS</p>
              <div className="flex gap-3">
                <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-saltire">
                  📢
                </span>
                <div>
                  <strong>{title}</strong>
                  <p className="mt-1 text-sm text-[#c0cede]">{text.length > 140 ? `${text.slice(0, 140)}…` : text}</p>
                  <p className="mt-1 text-xs text-[#a4b6ce]">
                    Just now · <span className="text-[#58b7ff]">Read more</span>
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">Member Portal is switched off for this announcement.</p>
          ))}

        {tab === 'discord' &&
          (v.toDiscord ? (
            <div className="rounded-lg bg-[#313338] p-4 text-[#dbdee1]">
              <div className="flex gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={LOGO} alt="" className="h-10 w-10 flex-none rounded-full bg-white object-contain p-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px]">
                    <strong className="text-white">SDK Guardian</strong> <span className="rounded bg-[#5865f2] px-1 text-[10px] text-white">APP</span>{' '}
                    <span className="text-xs text-[#949ba4]">Today</span>
                  </p>
                  {ping && <p className="text-[15px] text-[#c9cdfb]">{ping}</p>}
                  {v.discordStyle === 'embed' ? (
                    <div className="mt-1.5 max-w-[432px] rounded border-l-4 border-saltire bg-[#2b2d31] px-3.5 pb-3.5 pt-2.5">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={LOGO} alt="" className="h-4 w-5 rounded-sm bg-white object-contain" />
                        Scotland Deaf Karting · {v.category}
                      </p>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={LOGO} alt="" className="float-right ml-3 mt-1.5 h-16 w-20 rounded bg-white object-contain p-1" />
                      <p className="mt-1.5 font-bold text-[#00a8fc]">{title}</p>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-snug">{discordBody}</p>
                      <p className="mt-3 text-xs text-[#949ba4]">Drive • Communicate • Belong</p>
                    </div>
                  ) : (
                    <p className="mt-1 whitespace-pre-wrap text-[15px] leading-snug">
                      <strong className="text-white">{title}</strong>
                      {'\n'}
                      {discordBody}
                    </p>
                  )}
                  {!linkOnly && videoSrc && (
                    <video src={videoSrc} controls className="mt-2 max-h-56 max-w-[400px] rounded-md bg-black" aria-label="BSL video preview" />
                  )}
                  {!linkOnly && !videoSrc && v.bslVideoName && !removeVideo && (
                    <div className="mt-2 flex h-32 max-w-[400px] items-center justify-center rounded-md bg-black text-sm text-white">▶ {v.bslVideoName}</div>
                  )}
                  {v.discordButton && (
                    <span className="mt-2 block w-fit rounded bg-[#4e5058] px-3.5 py-1.5 text-sm text-white">
                      {linkOnly ? 'Read in the Member Portal' : 'Read on the SDK website'} ↗
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">Discord is switched off for this announcement.</p>
          ))}
      </section>
    </div>
  );
}
