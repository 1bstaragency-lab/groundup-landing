/**
 * Campaign scheduling.
 *   ScheduleEditor:  admin: put a date on every selection in one campaign
 *   ScheduleAgenda:  admin: every dated effort across campaigns, by day
 *   ClientSchedule:  client: read-only dates for their campaign
 */
import { useState, type FormEvent } from 'react';
import { CalendarClock, ExternalLink, Trash2 } from 'lucide-react';
import { CATALOG_SECTIONS, SECTION_LABEL, groupBySection, type CatalogSection, type ScheduleStatus } from '../../lib/portalShared';
import { api, ApiError, patch, post, type PortalCampaign, type ScheduleEntry } from '../../lib/portalApi';

const fieldCls = 'h-9 px-3 rounded-lg bg-[#111] border border-white/10 text-xs text-white outline-none focus:border-[#FFD700]/50 [color-scheme:dark]';
const goldCls = 'h-9 px-4 rounded-full bg-[#FFD700] text-black text-xs font-black disabled:opacity-40';
const quietCls = 'h-9 px-4 rounded-full border border-white/15 text-white/80 hover:text-white hover:border-white/30 text-xs font-bold disabled:opacity-40';
const STATUS_TEXT: Record<ScheduleStatus, string> = { scheduled: 'Scheduled', posted: 'Posted', cancelled: 'Cancelled' };

const sectionLabel = (s: string) => SECTION_LABEL[s as CatalogSection] ?? 'Other';
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

/** ISO → value for <input type="datetime-local"> in the viewer's own time zone. */
function toLocal(iso: string): string {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function unscheduledItems(c: PortalCampaign) {
  const done = new Set(c.schedule.filter(e => e.status !== 'cancelled').map(e => e.itemKey));
  return c.items.filter(i => !done.has(`${i.kind}:${i.id}`));
}

function useAction(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function run(fn: () => Promise<unknown>): Promise<boolean> {
    setBusy(true); setErr(null);
    try { await fn(); await reload(); return true; }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Couldn’t save. Try again.'); return false; }
    finally { setBusy(false); }
  }
  return { busy, err, run };
}

function EntryRow({ e, campaign, reload }: { e: ScheduleEntry; campaign?: string; reload: () => Promise<void> }) {
  const { busy, err, run } = useAction(reload);
  const [when, setWhen] = useState(toLocal(e.scheduledAt));
  const [link, setLink] = useState(e.link ?? '');
  const save = (body: Record<string, string>) => run(() => patch(`/api/portal-admin/schedule/${e.id}`, body));
  const changed = when !== toLocal(e.scheduledAt) || link !== (e.link ?? '');
  const overdue = e.status === 'scheduled' && new Date(e.scheduledAt).getTime() < Date.now();
  return (
    <li className={`py-3 border-t border-white/5 ${e.status === 'cancelled' ? 'opacity-50' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[10rem] flex-1">
          <p className="text-sm font-bold">{e.title}{overdue && <span className="ml-2 text-xs text-[#FBBF24]">Past due</span>}</p>
          <p className="text-xs text-white/50">{[campaign, sectionLabel(e.section), e.notes].filter(Boolean).join(' · ')}</p>
        </div>
        <input type="datetime-local" aria-label={`Date for ${e.title}`} className={fieldCls} value={when} onChange={ev => setWhen(ev.target.value)} />
        <input type="url" aria-label={`Post link for ${e.title}`} placeholder="Post link" className={`${fieldCls} w-36`} value={link} onChange={ev => setLink(ev.target.value)} />
        <select aria-label={`Status of ${e.title}`} className={fieldCls} value={e.status} disabled={busy} onChange={ev => save({ status: ev.target.value })}>
          {(Object.keys(STATUS_TEXT) as ScheduleStatus[]).map(s => <option key={s} value={s}>{STATUS_TEXT[s]}</option>)}
        </select>
        {changed && <button className={goldCls} disabled={busy || !when} onClick={() => save({ scheduledAt: new Date(when).toISOString(), link })}>Save</button>}
        <button aria-label={`Delete ${e.title} from the schedule`} className="w-9 h-9 flex items-center justify-center text-white/35 hover:text-[#FF6B6B]" disabled={busy}
          onClick={() => { if (confirm(`Remove “${e.title}” from the schedule?`)) run(() => api(`/api/portal-admin/schedule/${e.id}`, { method: 'DELETE' })); }}><Trash2 size={13} /></button>
      </div>
      {err && <p role="alert" className="text-[#FF6B6B] text-xs mt-1">{err}</p>}
    </li>
  );
}

export function ScheduleEditor({ c, reload }: { c: PortalCampaign; reload: () => Promise<void> }) {
  const { busy, err, run } = useAction(reload);
  const open = unscheduledItems(c);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [start, setStart] = useState('');
  const [gap, setGap] = useState('0');
  const [custom, setCustom] = useState({ title: '', section: 'strategy', when: '', notes: '' });

  const openKeys = open.map(i => `${i.kind}:${i.id}`);
  const chosen = openKeys.filter(k => picked.has(k));
  function toggle(keys: string[], on: boolean) {
    setPicked(p => { const n = new Set(p); keys.forEach(k => on ? n.add(k) : n.delete(k)); return n; });
  }
  async function schedule() {
    const from = new Date(start).getTime();
    const entries = chosen.map((itemKey, i) => ({ itemKey, scheduledAt: new Date(from + i * Number(gap) * 3_600_000).toISOString() }));
    if (await run(() => post(`/api/portal-admin/campaigns/${c.id}/schedule`, { entries }))) setPicked(new Set());
  }
  async function addCustom(e: FormEvent) {
    e.preventDefault();
    const { when, ...rest } = custom;
    if (await run(() => post(`/api/portal-admin/campaigns/${c.id}/schedule`, { entries: [{ ...rest, scheduledAt: new Date(when).toISOString() }] }))) {
      setCustom({ title: '', section: 'strategy', when: '', notes: '' });
    }
  }

  return (
    <div>
      <h3 className="font-black text-lg tracking-tight">Schedule</h3>
      <p className="text-white/55 text-xs mt-1 mb-5">{open.length ? `${open.length} of ${c.items.length} selections still need a date.` : 'Every selection has a date.'} The client sees dates, status and post links.</p>

      {open.length > 0 && (
        <div className="rounded-2xl border border-white/10 p-4 mb-6">
          <div data-lenis-prevent className="max-h-72 overflow-y-auto space-y-4 pr-2">
            {groupBySection(open).map(g => {
              const keys = g.items.map(i => `${i.kind}:${i.id}`);
              return (
                <fieldset key={g.id}>
                  <legend className="mb-1.5"><label className="flex items-center gap-2 text-xs font-bold text-white/70"><input type="checkbox" className="accent-[#FFD700]" checked={keys.every(k => picked.has(k))} onChange={e => toggle(keys, e.target.checked)} />{g.label} ({keys.length})</label></legend>
                  <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1 pl-5">
                    {g.items.map((i, n) => <label key={keys[n]} className="flex items-center gap-2 text-sm min-w-0"><input type="checkbox" className="accent-[#FFD700]" checked={picked.has(keys[n])} onChange={e => toggle([keys[n]], e.target.checked)} /><span className="truncate">{i.name}</span></label>)}
                  </div>
                </fieldset>
              );
            })}
          </div>
          <div className="flex flex-wrap items-end gap-3 mt-4 pt-4 border-t border-white/10">
            <label className="text-xs text-white/60">Start<input type="datetime-local" className={`${fieldCls} block mt-1`} value={start} onChange={e => setStart(e.target.value)} /></label>
            <label className="text-xs text-white/60">Spacing
              <select className={`${fieldCls} block mt-1`} value={gap} onChange={e => setGap(e.target.value)}><option value="0">All at once</option><option value="1">1 hour apart</option><option value="4">4 hours apart</option><option value="24">1 day apart</option></select>
            </label>
            <button className={goldCls} disabled={busy || !start || chosen.length === 0} onClick={schedule}>{chosen.length ? `Schedule ${chosen.length}` : 'Schedule selected'}</button>
            {chosen.length < openKeys.length && <button type="button" className={quietCls} onClick={() => toggle(openKeys, true)}>Select all</button>}
          </div>
        </div>
      )}
      {err && <p role="alert" className="text-[#FF6B6B] text-xs mb-3">{err}</p>}

      {c.schedule.length > 0 && <ul className="mb-6">{c.schedule.map(e => <EntryRow key={`${e.id}:${e.scheduledAt}:${e.link}`} e={e} reload={reload} />)}</ul>}

      <form onSubmit={addCustom} className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-white/60 flex-1 min-w-[10rem]">Add other work<input className={`${fieldCls} block mt-1 w-full`} placeholder="e.g. Ad creative due" value={custom.title} onChange={e => setCustom(s => ({ ...s, title: e.target.value }))} maxLength={200} required /></label>
        <label className="text-xs text-white/60">Section<select className={`${fieldCls} block mt-1`} value={custom.section} onChange={e => setCustom(s => ({ ...s, section: e.target.value }))}>{CATALOG_SECTIONS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <label className="text-xs text-white/60">Date<input type="datetime-local" className={`${fieldCls} block mt-1`} value={custom.when} onChange={e => setCustom(s => ({ ...s, when: e.target.value }))} required /></label>
        <label className="text-xs text-white/60 flex-1 min-w-[8rem]">Team note (private)<input className={`${fieldCls} block mt-1 w-full`} value={custom.notes} onChange={e => setCustom(s => ({ ...s, notes: e.target.value }))} /></label>
        <button className={quietCls} disabled={busy}>Add</button>
      </form>
    </div>
  );
}

export function ScheduleAgenda({ campaigns, onOpen, reload }: { campaigns: PortalCampaign[]; onOpen: (id: number) => void; reload: () => Promise<void> }) {
  const [section, setSection] = useState('all');
  const [show, setShow] = useState<'open' | 'all'>('open');
  const title = new Map(campaigns.map(c => [c.id, c.title]));
  const waiting = campaigns.filter(c => !['completed', 'cancelled'].includes(c.status)).map(c => ({ c, n: unscheduledItems(c).length })).filter(x => x.n > 0);
  const entries = campaigns.flatMap(c => c.schedule)
    .filter(e => (section === 'all' || e.section === section) && (show === 'all' || e.status === 'scheduled'))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.id - b.id);
  const days = [...new Set(entries.map(e => day(e.scheduledAt)))];

  return (
    <div className="grid lg:grid-cols-[1fr_300px] gap-6 items-start">
      <section className="rounded-3xl border border-white/10 bg-white/[0.02] p-5 sm:p-6 min-w-0">
        <div className="flex flex-wrap gap-3 mb-6">
          <select aria-label="Filter by section" className={fieldCls} value={section} onChange={e => setSection(e.target.value)}><option value="all">All sections</option>{CATALOG_SECTIONS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          <select aria-label="Filter by status" className={fieldCls} value={show} onChange={e => setShow(e.target.value as 'open' | 'all')}><option value="open">Still to do</option><option value="all">Everything</option></select>
        </div>
        {days.length === 0 ? <p className="text-white/55 text-sm py-10 text-center">Nothing scheduled here. Open a campaign to put dates on its efforts.</p> : days.map(d => (
          <div key={d} className="mb-6">
            <h3 className="font-black text-sm mb-2">{d}</h3>
            <ul>{entries.filter(e => day(e.scheduledAt) === d).map(e => <EntryRow key={`${e.id}:${e.scheduledAt}:${e.link}`} e={e} campaign={title.get(e.campaignId)} reload={reload} />)}</ul>
          </div>
        ))}
      </section>
      <section className="rounded-3xl border border-white/10 bg-white/[0.02] p-5">
        <h3 className="font-black text-sm mb-3">Needs dates</h3>
        {waiting.length === 0 ? <p className="text-white/55 text-xs">Every open campaign is fully scheduled.</p> : (
          <ul className="space-y-1">{waiting.map(({ c, n }) => <li key={c.id}><button onClick={() => onOpen(c.id)} className="w-full flex justify-between gap-3 text-left text-sm py-2 px-2 -mx-2 rounded-lg hover:bg-white/[0.05]"><span className="truncate font-bold">{c.title}</span><span className="text-white/55 shrink-0">{n} left</span></button></li>)}</ul>
        )}
      </section>
    </div>
  );
}

export function ClientSchedule({ entries }: { entries: ScheduleEntry[] }) {
  if (entries.length === 0) return <p className="text-white/50 text-xs">Dates appear here once our team schedules your campaign.</p>;
  return (
    <ul className="space-y-3">
      {entries.map(e => (
        <li key={e.id} className="flex gap-3 text-xs">
          <CalendarClock size={14} className="text-[#FFD700] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold text-sm">{e.title}</p>
            <p className="text-white/60">{day(e.scheduledAt)}, {time(e.scheduledAt)} · {sectionLabel(e.section)} · {STATUS_TEXT[e.status]}</p>
            {e.link && <a href={e.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#FFD700] font-bold hover:underline mt-0.5">View post <ExternalLink size={10} /></a>}
          </div>
        </li>
      ))}
    </ul>
  );
}
