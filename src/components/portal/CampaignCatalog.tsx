/**
 * The client-facing catalog, split into channel sections (TikTok, Instagram,
 * X, blogs, Spotify playlists…). Each section shows its own analytics, the
 * marketing efforts that belong to it, and every account in our roster.
 * Cards can be dragged into the campaign or added with the + button.
 */
import { useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { Check, GripVertical, Loader2, Megaphone, Plus, Search } from 'lucide-react';
import { CATALOG_SECTIONS, SECTION_LABEL, type CatalogSection } from '../../lib/portalShared';
import { fmtCompact, type CatalogInfluencer, type MarketingService } from '../../lib/portalApi';

export type DragPayload = { kind: 'influencer' | 'service'; id: string };
export interface CatalogData { influencers: CatalogInfluencer[]; services: MarketingService[] }

const PAGE = 24;
const cardCls = (added: boolean) => `p-4 rounded-2xl border transition-colors ${added ? 'border-[#FFD700]/30 bg-[#FFD700]/[0.04]' : 'border-white/10 hover:border-[#FFD700]/35 cursor-grab active:cursor-grabbing'}`;

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const SIZES = [
  { label: '1M+', min: 1_000_000 },
  { label: '100K–1M', min: 100_000 },
  { label: '10K–100K', min: 10_000 },
  { label: 'Under 10K', min: 0 },
];

function SectionAnalytics({ accounts, noun }: { accounts: CatalogInfluencer[]; noun: string }) {
  const views = median(accounts.flatMap(a => a.avgViews ? [a.avgViews] : []));
  const engagement = median(accounts.map(a => a.engagementRate));
  const top = [...accounts].sort((a, b) => b.followers - a.followers).slice(0, 5);
  const sizes = SIZES.map((s, i) => ({ label: s.label, value: accounts.filter(a => a.followers >= s.min && (i === 0 || a.followers < SIZES[i - 1].min)).length }));
  const stats = [
    { label: noun, value: String(accounts.length) },
    { label: 'Combined followers', value: fmtCompact(accounts.reduce((sum, a) => sum + a.followers, 0)) },
    { label: 'Typical engagement', value: engagement === null ? '—' : `${engagement.toFixed(1)}%` },
    ...(views === null ? [] : [{ label: 'Typical views', value: fmtCompact(Math.round(views)) }]),
  ];
  return (
    <div className="mb-8" aria-label="Section analytics" role="group">
      <dl className="flex flex-wrap gap-x-10 gap-y-4 mb-6">
        {stats.map(s => <div key={s.label} className="flex flex-col-reverse"><dt className="text-white/50 text-xs mt-0.5 first-letter:uppercase">{s.label}</dt><dd className="font-black text-2xl tracking-tight">{s.value}</dd></div>)}
      </dl>
      <div className="grid md:grid-cols-2 gap-x-10 gap-y-6">
        <Bars title="Largest audiences" rows={top.map(a => ({ key: a.id, label: a.name, value: a.followers, text: fmtCompact(a.followers), hint: `${a.name}: ${a.followers.toLocaleString()} followers, ${a.engagementRate}% engagement` }))} />
        <Bars title="Audience size mix" rows={sizes.map(s => ({ key: s.label, label: s.label, value: s.value, text: String(s.value), hint: `${s.value} of ${accounts.length} ${noun} have ${s.label} followers` }))} />
      </div>
    </div>
  );
}

function Bars({ title, rows }: { title: string; rows: { key: string; label: string; value: number; text: string; hint: string }[] }) {
  const max = Math.max(...rows.map(r => r.value), 1);
  return (
    <div className="min-w-0">
      <h4 className="text-white/60 text-xs font-bold mb-3">{title}</h4>
      <ul className="space-y-1">
        {rows.map(r => (
          <li key={r.key} title={r.hint} className="grid grid-cols-[minmax(0,7.5rem)_1fr] items-center gap-3 py-1 text-xs rounded hover:bg-white/[0.04]">
            <span className="truncate text-white/70">{r.label}</span>
            <span className="flex items-center gap-2 min-w-0">
              <span className="h-2.5 rounded-r bg-[#FFD700]" style={{ width: `calc((100% - 3rem) * ${r.value / max})`, minWidth: r.value ? 2 : 0 }} />
              <span className="font-bold tabular-nums">{r.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CampaignCatalog({ catalog, error, onRetry, selectedKeys, onAdd }: {
  catalog: CatalogData | null;
  error: string | null;
  onRetry: () => void;
  selectedKeys: Set<string>;
  onAdd: (p: DragPayload) => void;
}) {
  const [section, setSection] = useState<CatalogSection | 'all'>('tiktok');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('followers');
  const [limit, setLimit] = useState(PAGE);

  const meta = CATALOG_SECTIONS.find(s => s.id === section);
  const accounts = useMemo(() => (catalog?.influencers ?? []).filter(i => section === 'all' || i.section === section), [catalog, section]);
  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => accounts
    .filter(i => !needle || `${i.name} ${i.handle} ${i.niche} ${i.location} ${i.category ?? ''}`.toLowerCase().includes(needle))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'engagement' ? b.engagementRate - a.engagementRate : b.followers - a.followers), [accounts, needle, sort]);
  const services = (catalog?.services ?? [])
    .filter(s => section === 'all' || s.section === section)
    .filter(s => !needle || `${s.name} ${s.category} ${s.description}`.toLowerCase().includes(needle));

  function pick(id: CatalogSection | 'all') { setSection(id); setQ(''); setLimit(PAGE); }
  function dragStart(e: DragEvent, p: DragPayload) {
    e.dataTransfer.setData('text/plain', JSON.stringify(p));
    e.dataTransfer.effectAllowed = 'copy';
  }

  if (error) return <Shell><div role="alert" className="rounded-2xl border border-[#FFD700]/25 p-5 space-y-3"><p className="text-white/80 text-sm">{error}</p><button onClick={onRetry} className="h-11 px-6 rounded-full bg-[#FFD700] text-black text-xs font-black">Retry catalog</button><a href="/portal" className="text-xs text-white/60 ml-4 underline">Sign in again</a></div></Shell>;
  if (!catalog) return <Shell><div role="status" className="flex justify-center items-center gap-3 py-16 text-white/50 text-sm"><Loader2 className="animate-spin" size={18} />Loading the catalog…</div></Shell>;

  const count = (id: CatalogSection) => catalog.influencers.filter(i => i.section === id).length + catalog.services.filter(s => s.section === id).length;
  const tabs: { id: CatalogSection | 'all'; label: string; n: number }[] = [
    ...CATALOG_SECTIONS.map(s => ({ id: s.id, label: s.label, n: count(s.id) })),
    { id: 'all', label: 'Everything', n: catalog.influencers.length + catalog.services.length },
  ];

  return (
    <Shell>
      <div className="flex flex-wrap gap-2 mb-8" role="group" aria-label="Catalog sections">
        {tabs.map(t => (
          <button key={t.id} onClick={() => pick(t.id)} aria-pressed={section === t.id}
            className={`min-h-10 px-3.5 rounded-full text-xs font-bold border transition-colors ${section === t.id ? 'bg-[#FFD700] text-black border-[#FFD700]' : 'border-white/10 text-white/70 hover:text-white hover:border-white/25'}`}>
            {t.label} <span className="opacity-60">{t.n}</span>
          </button>
        ))}
      </div>

      <h3 className="font-black text-xl tracking-tight">{meta?.label ?? 'Everything'}</h3>
      <p className="text-white/55 text-sm mt-1 mb-6">{meta?.blurb ?? 'The full roster and every marketing effort in one list.'}</p>
      {accounts.length > 0 && <SectionAnalytics accounts={accounts} noun={meta?.noun ?? 'accounts'} />}

      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-[12rem]">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
          <input aria-label="Search this section" className="w-full h-11 pl-10 pr-4 rounded-xl bg-white/[0.04] border border-white/10 text-sm outline-none focus:border-[#FFD700]/50 placeholder:text-white/35" placeholder="Name, handle, niche or city" value={q} onChange={e => { setQ(e.target.value); setLimit(PAGE); }} />
        </div>
        {accounts.length > 0 && (
          <select aria-label="Sort" value={sort} onChange={e => { setSort(e.target.value); setLimit(PAGE); }} className="h-11 rounded-xl border border-white/10 bg-[#111] px-3 text-xs text-white/80">
            <option value="followers">Most followers</option><option value="engagement">Highest engagement</option><option value="name">Name A–Z</option>
          </select>
        )}
      </div>

      {services.length > 0 && (
        <div className="mb-8">
          <h4 className="text-white/60 text-xs font-bold mb-3">Marketing efforts</h4>
          <div className="grid sm:grid-cols-2 gap-3">
            {services.map(s => {
              const added = selectedKeys.has(`service:${s.id}`);
              return (
                <article key={s.id} draggable={!added} onDragStart={e => dragStart(e, { kind: 'service', id: s.id })} className={cardCls(added)}>
                  <div className="flex items-start gap-3">
                    <Megaphone size={15} className="text-[#FFD700] mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0"><h5 className="font-bold text-sm">{s.name}</h5><p className="text-white/60 text-xs mt-1.5 leading-relaxed">{s.description}</p></div>
                    <AddButton added={added} onClick={() => onAdd({ kind: 'service', id: s.id })} label={s.name} />
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {shown.length > 0 && (
        <>
          <div className="flex items-baseline justify-between gap-3 mb-3">
            <h4 className="text-white/60 text-xs font-bold first-letter:uppercase">{meta?.noun ?? 'accounts'}</h4>
            <p role="status" className="text-xs text-white/50">Showing {Math.min(limit, shown.length)} of {shown.length}</p>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {shown.slice(0, limit).map(i => {
              const added = selectedKeys.has(`influencer:${i.id}`);
              return (
                <article key={i.id} draggable={!added} onDragStart={e => dragStart(e, { kind: 'influencer', id: i.id })} className={cardCls(added)}>
                  <div className="flex items-start gap-2">
                    <GripVertical size={14} className="text-white/25 mt-0.5 -ml-1.5 shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1"><h5 className="font-bold text-sm truncate" title={i.name}>{i.name}</h5><p className="text-white/55 text-xs truncate" title={i.handle}>{i.handle}</p></div>
                    <AddButton added={added} onClick={() => onAdd({ kind: 'influencer', id: i.id })} label={i.name} />
                  </div>
                  <p className="text-white/60 text-xs mt-3 truncate" title={i.niche}>{[section === 'all' ? SECTION_LABEL[i.section] : null, i.niche, i.location !== '—' ? i.location : null].filter(Boolean).join(' · ')}</p>
                  <div className="flex gap-5 mt-3 pt-3 border-t border-white/5">
                    <Stat label="Followers" value={fmtCompact(i.followers)} />
                    {i.avgViews ? <Stat label="Avg views" value={fmtCompact(i.avgViews)} /> : null}
                    <Stat label="Engagement" value={`${i.engagementRate}%`} />
                  </div>
                </article>
              );
            })}
          </div>
          {shown.length > limit && <div className="flex justify-center mt-5"><button className="h-10 px-5 rounded-full border border-white/10 text-white/70 hover:text-white hover:border-white/25 text-xs font-bold" onClick={() => setLimit(l => l + PAGE)}>Show more ({shown.length - limit} left)</button></div>}
        </>
      )}
      {shown.length === 0 && services.length === 0 && (
        <p className="text-white/60 text-sm py-10 text-center">Nothing here matches “{q}”. <button onClick={() => setQ('')} className="text-[#FFD700] underline underline-offset-4">Clear search</button></p>
      )}
      <p className="text-white/50 text-xs leading-relaxed mt-8 pt-4 border-t border-white/10">Figures come from our saved roster, not a live platform sync. We confirm availability and placements after you submit.</p>
    </Shell>
  );
}

const Shell = ({ children }: { children: ReactNode }) => (
  <section id="portal-catalog" className="rounded-3xl border border-white/10 bg-white/[0.02] p-5 sm:p-6 scroll-mt-24">
    <h2 className="font-black text-2xl tracking-tight">2. Choose your marketing</h2>
    <p className="text-white/55 text-sm leading-relaxed mt-2 mb-6">Open a section, then drag a card into your campaign or tap + to add it.</p>
    {children}
  </section>
);

function AddButton({ added, onClick, label }: { added: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} disabled={added} aria-label={added ? `${label} added` : `Add ${label}`}
      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${added ? 'bg-[#FFD700] text-black' : 'bg-white/5 text-white/70 hover:bg-white hover:text-black'}`}>
      {added ? <Check size={14} /> : <Plus size={14} />}
    </button>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div><p className="font-black text-sm">{value}</p><p className="text-white/45 text-[10px]">{label}</p></div>
);
