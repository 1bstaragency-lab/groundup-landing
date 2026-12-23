/**
 * The client-facing catalog, split into channel sections (TikTok, Instagram,
 * X, blogs, Spotify playlists…). Each section shows its own analytics, the
 * marketing bundles that belong to it, and every account in our roster.
 * Cards can be dragged into the campaign or added with the + button.
 */
import { ChannelArtwork } from '../studio/ChannelArtwork';
import { tiltCampaignCard, resetCampaignCard } from './campaignTilt';
import { useEffect, useMemo, useState, type DragEvent, type ReactNode, type CSSProperties } from 'react';
import { Check, ChevronDown, ExternalLink, GripVertical, Loader2, Megaphone, Plus, Search } from 'lucide-react';
import { CATALOG_SECTIONS, SECTION_LABEL, formatUSD, type CatalogSection } from '../../lib/portalShared';
import { fmtCompact, type CatalogInfluencer, type MarketingService } from '../../lib/portalApi';

export type DragPayload = { kind: 'influencer' | 'service'; id: string };
export interface CatalogData { influencers: CatalogInfluencer[]; services: MarketingService[] }

const PAGE = 24;
const THEMES: Record<CatalogSection | 'all', { accent: string; background: string; ink: string; icon: string }> = {
  tiktok: { accent: '#25F4EE', background: 'linear-gradient(120deg, #25F4EE, #FE2C55)', ink: '#050505', icon: '♪' },
  instagram: { accent: '#FF8BCB', background: 'linear-gradient(120deg, #833AB4, #C13584, #B85100)', ink: '#FFFFFF', icon: '◎' },
  twitter: { accent: '#FFFFFF', background: '#FFFFFF', ink: '#000000', icon: '𝕏' },
  blogs: { accent: '#FFFFFF', background: '#FFFFFF', ink: '#000000', icon: '📰' },
  spotify: { accent: '#1ED760', background: '#1ED760', ink: '#05200D', icon: '♫' },
  youtube: { accent: '#FF6868', background: '#CC0000', ink: '#FFFFFF', icon: '▶' },
  soundcloud: { accent: '#FF9A52', background: '#FF8800', ink: '#1F1000', icon: '☁' },
  strategy: { accent: '#87CEFA', background: '#87CEFA', ink: '#092336', icon: '↗' },
  all: { accent: '#FFD700', background: '#FFD700', ink: '#000000', icon: '✦' },
};
const themeStyle = (id: CatalogSection | 'all') => ({ '--channel': THEMES[id].accent }) as CSSProperties;

const cardCls = (added: boolean) => `campaign-card min-w-0 p-4 rounded-2xl border transition-colors ${added ? 'border-[var(--channel)] bg-white/[0.04]' : 'border-white/10 hover:border-[var(--channel)] cursor-grab active:cursor-grabbing'}`;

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
  const measured = accounts.filter(a => a.platform === 'SoundCloud' ? a.soundcloudAnalytics?.followers != null : a.metricsVerified !== false || !!a.researchSource);
  const views = median(accounts.flatMap(a => a.avgViews ? [a.avgViews] : []));
  const engagement = median(accounts.filter(a => a.platform !== 'SoundCloud' && a.metricsVerified !== false).map(a => a.engagementRate));
  const top = [...measured].sort((a, b) => b.followers - a.followers).slice(0, 5);
  const sizes = SIZES.map((s, i) => ({ label: s.label, value: measured.filter(a => a.followers >= s.min && (i === 0 || a.followers < SIZES[i - 1].min)).length }));
  const stats = [
    { label: noun, value: String(accounts.length) },
    { label: 'Combined followers', value: measured.length ? fmtCompact(measured.reduce((sum, a) => sum + a.followers, 0)) : '—' },
    { label: 'Typical engagement', value: engagement === null ? '—' : `${engagement.toFixed(1)}%` },
    ...(views === null ? [] : [{ label: 'Typical views', value: fmtCompact(Math.round(views)) }]),
  ];
  return (
    <div className="mb-8" aria-label="Section analytics" role="group">
      <dl className="flex flex-wrap gap-x-10 gap-y-4 mb-6">
        {stats.map(s => <div key={s.label} className="flex flex-col-reverse"><dt className="text-white/50 text-xs mt-0.5 first-letter:uppercase">{s.label}</dt><dd className="font-black text-2xl tracking-tight">{s.value}</dd></div>)}
      </dl>
      <details className="md:hidden mb-4 rounded-xl border border-white/10 p-3">
        <summary className="text-xs font-bold text-white/70 cursor-pointer">Explore audience breakdown</summary>
        <div className="space-y-4 mt-4">
          <Bars title="Largest audiences" rows={top.map(a => ({ key: a.id, label: a.name, value: a.followers, text: fmtCompact(a.followers), hint: a.name }))} />
          <Bars title="Audience size mix" rows={sizes.map(s => ({ key: s.label, label: s.label, value: s.value, text: String(s.value), hint: s.label }))} />
        </div>
      </details>
      <div className="hidden md:grid md:grid-cols-2 gap-x-10 gap-y-6">
        <Bars title="Largest audiences" rows={top.map(a => ({ key: a.id, label: a.name, value: a.followers, text: fmtCompact(a.followers), hint: `${a.name}: ${a.followers.toLocaleString()} followers,  ${a.metricsVerified === false ? 'engagement unavailable' : a.engagementRate + '% engagement'}` }))} />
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
              <span className="h-2.5 rounded-r bg-[var(--channel)]" style={{ width: `calc((100% - 3rem) * ${r.value / max})`, minWidth: r.value ? 2 : 0 }} />
              <span className="font-bold tabular-nums">{r.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CampaignCatalog({ catalog, error, onRetry, selectedKeys, onAdd, section, onSectionChange }: {
  section: CatalogSection | 'all';
  onSectionChange: (section: CatalogSection | 'all') => void;
  catalog: CatalogData | null;
  error: string | null;
  onRetry: () => void;
  selectedKeys: Set<string>;
  onAdd: (p: DragPayload) => void;
}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('followers');
  const [limit, setLimit] = useState(PAGE);
  const [openBundleSection, setOpenBundleSection] = useState<string | null>(null);
  useEffect(() => { setQ(''); setLimit(PAGE); }, [section]);

  const meta = CATALOG_SECTIONS.find(s => s.id === section);
  const accounts = useMemo(() => (catalog?.influencers ?? []).filter(i => section === 'all' || i.section === section), [catalog, section]);
  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => accounts
    .filter(i => !needle || `${i.name} ${i.handle} ${i.niche} ${i.location} ${i.category ?? ''}`.toLowerCase().includes(needle))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'engagement' ? b.engagementRate - a.engagementRate : b.followers - a.followers), [accounts, needle, sort]);
  const services = (catalog?.services ?? [])
    .filter(s => section === 'all' || s.section === section)
    .filter(s => !needle || `${s.name} ${s.category} ${s.description}`.toLowerCase().includes(needle));
  const bundleGroups = new Map<string, { section: CatalogSection; label: string; bundles: MarketingService[] }>();
  for (const service of services) {
    const key = service.category === 'Ads' ? service.id : service.section;
    const label = service.category === 'Ads' ? service.name : SECTION_LABEL[service.section];
    const group = bundleGroups.get(key) ?? { section: service.section, label, bundles: [] };
    group.bundles.push(service);
    bundleGroups.set(key, group);
  }

  function dragStart(e: DragEvent, p: DragPayload) {
    e.dataTransfer.setData('text/plain', JSON.stringify(p));
    e.dataTransfer.effectAllowed = 'copy';
  }

  if (error) return <Shell><div role="alert" className="rounded-2xl border border-[#FFD700]/25 p-5 space-y-3"><p className="text-white/80 text-sm">{error}</p><button onClick={onRetry} className="h-11 px-6 rounded-full bg-[#FFD700] text-black text-xs font-black">Retry catalog</button><a href="/portal" className="text-xs text-white/60 ml-4 underline">Sign in again</a></div></Shell>;
  if (!catalog) return <Shell><div role="status" className="flex justify-center items-center gap-3 py-16 text-white/50 text-sm"><Loader2 className="animate-spin" size={18} />Loading the catalog…</div></Shell>;

  return (
    <Shell>
      <div style={themeStyle(section)}>

      <nav aria-label="Marketing sections" className="mb-4">
        <label className="block text-xs font-bold text-white/75 mb-1.5" htmlFor="portal-channel-select">Marketing channel</label>
        <select id="portal-channel-select" className="block w-full min-h-11 rounded-xl border border-white/25 bg-[#171714] px-3 text-white" value={section} onChange={e => onSectionChange(e.target.value as CatalogSection | 'all')}>
          <option value="all">Everything</option>
          {CATALOG_SECTIONS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </nav>

      <h3 className="font-black text-xl tracking-tight text-[var(--channel)]">{meta?.label ?? 'Everything'}</h3>
      <p className="text-white/55 text-sm mt-1 mb-6">{meta?.blurb ?? 'The full roster and every marketing bundle in one list.'}</p>
      {section === 'all' && !needle && <div className="space-y-2 mb-6" aria-label="Platform sections">
        {CATALOG_SECTIONS.map(platform => {
          const creators = catalog.influencers.filter(i => i.section === platform.id);
          const bundles = catalog.services.filter(s => s.section === platform.id);
          const measured = creators.filter(i => (i.metricsVerified !== false || !!i.researchSource) && i.followers > 0 &&
            (i.platform !== 'SoundCloud' || i.soundcloudAnalytics?.followers != null));
          const reach = measured.reduce((sum, i) => sum + (i.platform === 'SoundCloud' ? i.soundcloudAnalytics?.followers ?? 0 : i.followers), 0);
          return <button key={platform.id} type="button" onClick={() => { setOpenBundleSection(null); onSectionChange(platform.id); }}
            style={themeStyle(platform.id)} className="w-full rounded-xl border border-white/10 p-3 text-left hover:border-[var(--channel)]">
            <span className="flex items-center gap-2 font-bold text-sm">
              <span aria-hidden className="text-[var(--channel)]">{THEMES[platform.id].icon}</span>
              <span className="flex-1">{platform.label}</span><ChevronDown size={16} className="-rotate-90 text-white/50"/>
            </span>
            {platform.id === 'strategy' ? <span className="block text-xs text-white/60 mt-1.5 italic">(Instagram / TikTok / YouTube / Spotify)</span> : <span className="block text-xs text-white/60 mt-1.5">
              {creators.length} accounts · {measured.length ? fmtCompact(reach) + ' combined followers' : 'Reach unavailable'} · {bundles.length} bundles
            </span>}
          </button>;
        })}
      </div>}
      {section !== 'all' && services.length > 0 && (
        <div className="mb-8">
          <h4 className="text-white/60 text-xs font-bold mb-3">Marketing bundles</h4>
          <div className="space-y-2">
          {Array.from(bundleGroups.entries()).map(([key, group]) => {
            const bundles = group.bundles;
            const single = bundleGroups.size === 1;
            const expanded = single || !!needle || openBundleSection === key;
            return <div key={key} className="rounded-xl border border-white/10 overflow-hidden">
              {!single && <button type="button" aria-expanded={expanded}
                onClick={() => setOpenBundleSection(expanded ? null : key)}
                className="flex w-full min-h-11 items-center gap-2 px-3 py-2 text-left text-sm font-bold">
                <span style={themeStyle(group.section)} className="text-[var(--channel)]" aria-hidden>{THEMES[group.section].icon}</span>
                <span className="flex-1">{group.label}</span>
                <span className="text-xs text-white/50">{bundles.length}</span>
                <ChevronDown size={16} className={expanded ? 'rotate-180' : ''}/>
              </button>}
              {expanded && <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 p-2">
              {bundles.map(s => {
              const added = selectedKeys.has(`service:${s.id}`);
              return (
                <article key={s.id} onPointerMove={tiltCampaignCard} onPointerLeave={resetCampaignCard} draggable={!added} onDragStart={e => dragStart(e, { kind: 'service', id: s.id })} style={themeStyle(s.section)} className={`campaign-bundle-card ${cardCls(added)}`}>
                  <ChannelArtwork channel={s.section} />
                  <div className="flex items-start gap-3 mt-3">
                    <Megaphone size={15} className="text-[var(--channel)] mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0"><h5 className="font-bold text-sm">{s.name}</h5><p className="text-white/60 text-xs mt-1.5 leading-relaxed">{s.description}</p>
                      <p className="text-[var(--channel)] text-sm font-black mt-3">{s.startingPrice ? `From ${formatUSD(s.startingPrice * 100)}` : 'Request pricing'}</p>
                      {s.highlights && <ul className="mt-2 space-y-1 text-xs text-white/75">{s.highlights.map(text => <li key={text}>✓ {text}</li>)}</ul>}
                    </div>
                    <AddButton added={added} onClick={() => onAdd({ kind: 'service', id: s.id })} label={s.name} />
                  </div>
                </article>
              );
              })}
              </div>}
            </div>
          })}
          </div>
        </div>
      )}

      {section !== 'all' && accounts.length > 0 && <SectionAnalytics accounts={accounts} noun={meta?.noun ?? 'accounts'} />}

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

      {(section !== 'all' || !!needle) && shown.length > 0 && (
        <>
          <div className="flex items-baseline justify-between gap-3 mb-3">
            <h4 className="text-white/60 text-xs font-bold first-letter:uppercase">{meta?.noun ?? 'accounts'}</h4>
            <p role="status" className="text-xs text-white/50">Showing {Math.min(limit, shown.length)} of {shown.length}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            {shown.slice(0, limit).map(i => {
              const added = selectedKeys.has(`influencer:${i.id}`);
              return (
                <article key={i.id} onPointerMove={tiltCampaignCard} onPointerLeave={resetCampaignCard} draggable={!added} onDragStart={e => dragStart(e, { kind: 'influencer', id: i.id })} style={themeStyle(i.section)} className={cardCls(added)}>
                  <div className="flex items-start gap-2">
                    <GripVertical size={14} className="text-white/25 mt-0.5 -ml-1.5 shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1"><h5 className="font-bold text-sm truncate" title={i.name}>{i.name}</h5><p className="text-white/55 text-xs truncate" title={i.handle}>{i.handle}</p></div>
                    <AddButton added={added} onClick={() => onAdd({ kind: 'influencer', id: i.id })} label={i.name} />
                  </div>
                  {i.profileUrl ? <a href={i.profileUrl} target="_blank" rel="noopener noreferrer" draggable={false} onDragStart={e => e.stopPropagation()} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-[var(--channel)] underline underline-offset-4">{i.profileLinkLabel ?? `View on ${i.platform}`}<ExternalLink size={12} /></a> : <p className="text-white/45 text-xs mt-3">Direct link pending verification</p>}
                  {i.platform === 'Spotify' && i.profileLinkLabel?.includes('Instagram') && <p className="text-white/45 text-[11px]">Curator profile · playlist link pending verification</p>}
                  <p className="text-white/60 text-xs mt-3 truncate" title={i.niche}>{[section === 'all' ? SECTION_LABEL[i.section] : null, i.niche, i.location !== '—' ? i.location : null].filter(Boolean).join(' · ')}</p>
                  <div className="flex gap-5 mt-3 pt-3 border-t border-white/5">
                    <Stat label="Followers" value={(i.platform === 'SoundCloud' && i.soundcloudAnalytics?.followers == null) || (i.metricsVerified === false && !i.researchSource && i.platform !== 'SoundCloud') ? 'Unknown' : fmtCompact(i.followers)} />
                    {i.platform === 'SoundCloud' && <Stat label="Following" value={i.soundcloudAnalytics?.following?.toLocaleString() ?? 'Unknown'} />}
                    {i.avgViews ? <Stat label="Avg views" value={fmtCompact(i.avgViews)} /> : null}
                    {i.metricsVerified !== false && <Stat label="Engagement" value={`${i.engagementRate}%`} />}
                  </div>
                  {i.researchSource && (
                    <p className="text-white/45 text-[11px] mt-2">
                      <a href={i.researchSource.url} target="_blank" rel="noopener noreferrer" className="underline">{i.researchSource.name}</a>
                      {' · '}{new Date(i.researchSource.checkedOn).toLocaleDateString()}
                    </p>
                  )}
                  {i.platform === 'SoundCloud' && i.soundcloudAnalytics && (
                    <p className="text-white/45 text-[11px] mt-2">
                      <a href={i.soundcloudAnalytics.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">Public source</a>
                      {' · '}{new Date(i.soundcloudAnalytics.checkedAt).toLocaleDateString()}
                      {i.soundcloudAnalytics.status === 'pending' ? ' · Review pending' : ' · Reviewed'}
                    </p>
                  )}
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
      <p className="text-white/50 text-xs leading-relaxed mt-8 pt-4 border-t border-white/10">Figures come from our saved roster, not a live platform sync. We confirm availability and placements after you submit. Starting prices are planning estimates; final scope and pricing are confirmed with our team.</p>
      </div>
    </Shell>
  );
}

const Shell = ({ children }: { children: ReactNode }) => (
  <section id="portal-catalog" className="rounded-3xl border border-white/10 bg-white/[0.02] p-3 sm:p-6 scroll-mt-24">
    <h2 className="font-black text-2xl tracking-tight">2. Choose your marketing</h2>
    <p className="text-white/55 text-sm leading-relaxed mt-2 mb-5">Choose a platform, explore a profile, then tap Add to build your campaign. On desktop, you can also drag cards into Your campaign.</p>
    {children}
  </section>
);

function AddButton({ added, onClick, label }: { added: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} disabled={added} aria-label={added ? `${label} added` : `Add ${label}`}
      className={`min-w-16 h-11 px-2 gap-1 rounded-full flex items-center justify-center shrink-0 transition-colors ${added ? 'bg-[var(--channel)] text-black' : 'bg-white/5 text-white/70 hover:bg-white hover:text-black'}`}>
      {added ? <Check size={14} /> : <Plus size={14} />}<span className="text-xs font-bold">{added ? 'Added' : 'Add'}</span>
    </button>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div><p className="font-black text-sm">{value}</p><p className="text-white/45 text-[10px]">{label}</p></div>
);
