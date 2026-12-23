/**
 * /portal: client-facing campaign dashboard.
 *
 * Clients sign in with their verified website account (/client/login) or
 * with an access code from the GrounduP team, set a budget ($350 to $10,000; above that is a custom plan
 * request), drag influencers and marketing bundles into a campaign and
 * submit it. Submitting creates a Stripe invoice; once it's paid the
 * campaign enters the start sequence and admin-posted updates show up
 * in the campaign timeline.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight, Check, Crown, GripVertical, KeyRound, LayoutGrid, Loader2, LogOut, Megaphone, RefreshCw,
  Send, Users, Volume2, VolumeX, Wallet, X,
} from 'lucide-react';
import '../../components/portal/campaignMotion.css';
import { playCampaignPop } from '../../lib/campaignFeedback';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../lib/supabaseClient';
import { MAX_BUDGET, MIN_BUDGET, formatUSD, groupBySection, type CatalogSection } from '../../lib/portalShared';
import {
  api, ApiError, fmtCompact, fmtDate, post,
  type CampaignItem, type PortalCampaign, type PortalClient,
} from '../../lib/portalApi';
import { InvoiceBanner, StageTracker, StatusPill, UpdatesTimeline } from '../../components/portal/CampaignTimeline';
import { CampaignCatalog, type CatalogData, type DragPayload } from '../../components/portal/CampaignCatalog';
import { CampaignAssistant } from '../../components/portal/CampaignAssistant';
import { ChannelShelf } from '../../components/studio/ChannelShelf';
import { SoundTrim, type SoundClip } from '../../components/studio/SoundTrim';
import { RolloutWelcome } from '../../components/portal/RolloutWelcome';
import type { RolloutPlan } from '../../lib/rolloutPlan';
import { ClientSchedule } from '../../components/portal/CampaignSchedule';

function formatReleaseDate(value: string) {
  return new Date(value + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

const inputCls = 'w-full h-11 px-4 rounded-xl bg-white/[0.04] border border-white/10 text-sm outline-none focus:border-[#FFD700]/50 transition-colors placeholder:text-white/25';
const btnGold = 'inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-[#FFD700] text-black text-[11px] font-black uppercase tracking-widest disabled:opacity-40 transition-opacity';
const btnGhost = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-full border border-white/10 text-white/70 hover:text-white hover:border-white/25 text-[11px] font-black uppercase tracking-widest transition-colors';

// ─────────────────────────────────────────────────────────────────────────────
export default function ClientPortal() {
  const { user, loading, signOut } = useAuth();
  const userId = user?.id;
  const [client, setClient] = useState<PortalClient | null>(null);
  const [checking, setChecking] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const loadMe = useCallback(async () => {
    setErr(null);
    try {
      // A website account always wins over an older portal session in this browser.
      if (userId) {
        const { data } = await supabase.auth.getSession();
        if (data.session) await post('/api/portal/session', { token: data.session.access_token });
      }
      const { client } = await api<{ client: PortalClient }>('/api/portal/me');
      setClient(client);
    } catch (e) {
      setClient(null);
      if (userId || !(e instanceof ApiError && e.status === 401)) {
        setErr(e instanceof ApiError && e.status < 500 ? e.message : 'We couldn’t open your dashboard. Please try again.');
      }
    } finally {
      setChecking(false);
    }
  }, [userId]);

  useEffect(() => { document.title = 'Client Dashboard · GrounduP'; }, []);
  useEffect(() => { if (!loading) void loadMe(); }, [loading, loadMe]);

  async function logout() {
    await signOut(); // ends the portal session too
    setClient(null);
  }

  if (user?.mustChangePassword) return <Navigate to="/reset-password" replace />;

  return (
    <div className="portal-page min-h-screen bg-black text-white">
      <header className="px-5 sm:px-8 py-4 border-b border-white/5 flex items-center justify-between sticky top-0 z-30 bg-black/85 backdrop-blur">
        <a href="/" aria-label="GrounduP home"><img src="/logo.webp" alt="GrounduP" className="h-8 w-auto" /></a>
        <div className="flex items-center gap-4">
          <span className="hidden sm:inline text-white/30 text-[10px] font-black uppercase tracking-widest">Client Dashboard</span>
          {client && user && <Link to="/dashboard/account" className="text-white/60 hover:text-white text-xs font-bold">Account</Link>}
          {(client || user) && (
            <button onClick={logout} className="inline-flex items-center gap-1.5 text-white/50 hover:text-white text-[11px] font-bold">
              <LogOut size={13} /> Sign out
            </button>
          )}
        </div>
      </header>
      <main className="portal-main min-w-0 px-4 sm:px-8 py-6 sm:py-10 max-w-7xl mx-auto">
        {checking ? (
          <div className="flex justify-center py-32"><Loader2 className="animate-spin text-white/30" size={20} /></div>
        ) : client ? (
          <Dashboard client={client} />
        ) : err ? (
          <div role="alert" className="max-w-sm mx-auto text-center py-24"><p className="text-white/80 text-sm mb-5">{err}</p><button className={btnGold} onClick={loadMe}>Try again</button></div>
        ) : (
          <AuthScreen onDone={loadMe} />
        )}
      </main>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
function AuthScreen({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ email: '', code: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await post('/api/portal/login', form); onDone(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Couldn’t reach the server. Try again.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="max-w-sm mx-auto py-12">
      <h1 className="font-black text-3xl tracking-tighter mb-2">Campaign dashboard</h1>
      <p className="text-white/60 text-sm mb-8">Sign in to build a campaign, submit it to our team and follow its progress.</p>
      <Link to="/client/login" className={`${btnGold} w-full`}>Sign in</Link>
      <Link to="/client/signup" className={`${btnGhost} w-full mt-3`}>Create an account</Link>

      <form onSubmit={submit} className="space-y-3 mt-10 pt-8 border-t border-white/10">
        <h2 className="font-bold text-sm flex items-center gap-2"><KeyRound size={14} className="text-[#FFD700]" /> Have an access code?</h2>
        <Field label="Email"><input className={inputCls} type="email" autoComplete="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required /></Field>
        <Field label="Access code"><input className={inputCls} autoComplete="off" placeholder="GU-XXXX-XXXX" value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} required /></Field>
        <button className={`${btnGhost} w-full`} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : 'Use access code'}</button>
        {err && <p role="alert" className="text-[#FF6B6B] text-xs">{err}</p>}
      </form>
      <p className="text-white/55 text-xs mt-8">
        Planning a campaign over $10,000?{' '}
        <button onClick={() => setCustomOpen(true)} className="text-[#FFD700] font-bold hover:underline">Request a custom plan</button>
      </p>
      {customOpen && <CustomPlanModal onClose={() => setCustomOpen(false)} />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
type Tab = 'build' | 'campaigns';

function Dashboard({ client }: { client: PortalClient }) {
  const [plan, setPlan] = useState<RolloutPlan | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  useEffect(() => {
    let active = true;
    api<{ plan: RolloutPlan | null }>('/api/portal/rollout-plan').then(result => {
      if (active) { setPlan(result.plan); setPlanOpen(!result.plan); }
    }).catch(() => { /* Dashboard remains available if planning is offline. */ });
    return () => { active = false; };
  }, [client.id]);

  const [tab, setTab] = useState<Tab>('build');
  const [campaigns, setCampaigns] = useState<PortalCampaign[] | null>(null);
  const [seenAt, setSeenAt] = useState(() => {
    try { return localStorage.getItem(`gup-activity-seen-${client.id}`) ?? '' } catch { return '' }
  });
  const unread = (campaigns ?? []).flatMap(c => c.updates).filter(u => u.kind !== 'client' && u.createdAt > seenAt).length;
  useEffect(() => {
    if (tab !== 'campaigns' || !campaigns) return;
    const now = new Date().toISOString();
    setSeenAt(now);
    try { localStorage.setItem(`gup-activity-seen-${client.id}`, now) } catch { /* storage unavailable */ }
  }, [tab, campaigns, client.id]);
  const [refreshing, setRefreshing] = useState(false);
  const [campaignError, setCampaignError] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);
  const userPickedTab = useRef(false);
  const pickTab = (t: Tab) => { userPickedTab.current = true; setTab(t); };

  const loadCampaigns = useCallback(async () => {
    setRefreshing(true);
    try {
      const { campaigns } = await api<{ campaigns: PortalCampaign[] }>('/api/portal/campaigns');
      setCampaigns(campaigns);
      setCampaignError(null);
      return campaigns;
    } catch { setCampaignError('We couldn’t refresh your campaigns. Please try again.'); return null; } finally { setRefreshing(false); }
  }, []);

  // Initial load: land on "My campaigns" if they already have one.
  useEffect(() => {
    loadCampaigns().then(c => { if (c && c.length > 0 && !userPickedTab.current) setTab('campaigns'); });
  }, [loadCampaigns]);

  // Keep updates fresh while the dashboard is open.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') loadCampaigns(); }, 30_000);
    const onFocus = () => loadCampaigns();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [loadCampaigns]);

  return (
    <>
      <div className="portal-dashboard-heading flex flex-wrap items-end justify-between gap-6 mb-8">
        <div>
          <p className="text-[#FFD700] text-[10px] font-black uppercase tracking-[0.25em] mb-2">{client.company || client.name}</p>
          <h1 className="font-black tracking-tighter text-3xl sm:text-5xl">Your sound. <span className="text-[#FFD700] font-normal italic" style={{ fontFamily: '\"Instrument Serif\", Georgia, serif' }}>Your next move.</span></h1>
          <p className="text-white/50 text-sm mt-3">Welcome, {client.name.split(' ')[0]}. Bring your creators, marketing, and campaign updates together.</p>
          <div className="flex flex-wrap items-center gap-x-5">
            <button onClick={() => setPlanOpen(true)} className="text-[#FFD700] text-xs font-bold min-h-11 underline underline-offset-4">{plan?.status === 'complete' ? 'Edit your yearly plan' : 'Set up your yearly plan'}</button>
            <button onClick={() => pickTab('campaigns')} className="text-white/65 text-xs font-bold min-h-11 inline-flex items-center gap-2 underline underline-offset-4">Campaign activity {unread > 0 && <span className="rounded-full bg-[#FFD700] text-black px-2 py-0.5">{unread} new</span>}</button>
          </div>
        </div>
        <nav className="flex p-1 rounded-full bg-white/[0.04] border border-white/10">
          {([['build', 'Build a campaign', <LayoutGrid size={13} key="b" />], ['campaigns', `My campaigns${campaigns?.length ? ` (${campaigns.length})` : ''}`, <Megaphone size={13} key="c" />]] as const).map(([id, label, icon]) => (
            <button
              key={id}
              onClick={() => pickTab(id)}
              className={`inline-flex items-center gap-2 h-9 px-4 rounded-full text-[11px] font-black uppercase tracking-wider transition-colors ${tab === id ? 'bg-[#FFD700] text-black' : 'text-white/50 hover:text-white'}`}
            >
              {icon}{label}
            </button>
          ))}
        </nav>
      </div>

      <div className="portal-overview grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 mb-5 sm:mb-8" aria-label="Your marketing overview">
        {[
          { label: 'Your campaigns', value: campaigns?.length },
          { label: 'In progress', value: campaigns?.filter(c => ['kickoff', 'outreach', 'production', 'live', 'reporting'].includes(c.status)).length },
          { label: 'Creator selections', value: campaigns?.reduce((sum, c) => sum + c.items.filter(i => i.kind === 'influencer').length, 0) },
          { label: 'Bundles requested', value: campaigns?.reduce((sum, c) => sum + c.items.filter(i => i.kind === 'service').length, 0) },
        ].map(stat => <div key={stat.label} className="rounded-2xl border border-white/10 p-4 bg-white/[0.02]"><p className="font-black text-2xl">{stat.value ?? '—'}</p><p className="text-white/50 text-[10px] font-bold uppercase tracking-widest mt-1">{stat.label}</p></div>)}
      </div>
      {campaignError && <div role="alert" className="mb-6 rounded-2xl border border-[#FFD700]/25 p-4 text-sm text-white/70">{campaignError} <button onClick={loadCampaigns} disabled={refreshing} className="text-[#FFD700] underline ml-2">{refreshing ? 'Refreshing…' : 'Retry campaigns'}</button></div>}

      {planOpen && <RolloutWelcome plan={plan} onClose={next => { setPlan(next); setPlanOpen(false); }} />}
      {tab === 'build' ? (
        <Builder client={client} onSubmitted={async (id) => { await loadCampaigns(); setFocusId(id); pickTab('campaigns'); }} />
      ) : (
        campaignError && !campaigns ? null : <CampaignList campaigns={campaigns} refreshing={refreshing} onRefresh={loadCampaigns} focusId={focusId} onNew={() => pickTab('build')} />
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Builder
// ─────────────────────────────────────────────────────────────────────────────
const PRESETS = [350, 1000, 2500, 5000, 10000];

function Builder({ client, onSubmitted }: { client: PortalClient; onSubmitted: (id: number) => void }) {
  const [budget, setBudget] = useState(1000);
  const [budgetText, setBudgetText] = useState('1000');
  const [customOpen, setCustomOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selected, setSelected] = useState<CampaignItem[]>([]);
  const [title, setTitle] = useState('');
  const [goals, setGoals] = useState('');
  const [releaseLink, setReleaseLink] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [soundClip, setSoundClip] = useState<SoundClip | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(() => { try { return localStorage.getItem('gup-campaign-sound') !== 'off'; } catch { return true; } });
  function toggleSound() { const next = !soundEnabled; setSoundEnabled(next); try { localStorage.setItem('gup-campaign-sound', next ? 'on' : 'off'); } catch { /* session-only preference */ } }
  const [mobilePanel, setMobilePanel] = useState<'catalog' | 'campaign'>('catalog');

  const loadCatalog = useCallback(async () => {
    setCatalogError(null);
    setCatalog(null);
    try {
      const data = await api<CatalogData>('/api/portal/catalog');
      if (!data || !Array.isArray(data.influencers) || !Array.isArray(data.services)) throw new Error('Invalid catalog');
      setCatalog(data);
    } catch (e) {
      setCatalogError(e instanceof ApiError && e.status === 401
        ? 'Your session expired. Sign in again to browse the creator network.'
        : 'We couldn’t load the creator network and marketing bundles. Please try again.');
    }
  }, []);

  useEffect(() => { void loadCatalog(); }, [loadCatalog]);

  const selectedKeys = useMemo(() => new Set(selected.map(s => `${s.kind}:${s.id}`)), [selected]);

  function add(p: DragPayload) {
    if (!catalog || selectedKeys.has(`${p.kind}:${p.id}`)) return;
    if (p.kind === 'influencer') {
      const i = catalog.influencers.find(x => x.id === p.id);
      if (i) { setNotice(`${i.name} added to your campaign.`); playCampaignPop(soundEnabled); }
      if (i) setSelected(s => s.some(x => x.kind === 'influencer' && x.id === i.id) ? s : [...s, { kind: 'influencer', id: i.id, name: i.name, section: i.section, detail: `${i.handle} · ${i.platform} · ${fmtCompact(i.followers)}` }]);
    } else {
      const s = catalog.services.find(x => x.id === p.id);
      if (s) { setNotice(`${s.name} added to your campaign.`); playCampaignPop(soundEnabled); }
      if (s) setSelected(cur => cur.some(x => x.kind === 'service' && x.id === s.id) ? cur : [...cur, { kind: 'service', id: s.id, name: s.name, section: s.section, detail: s.startingPrice ? `From ${formatUSD(s.startingPrice * 100)}` : 'Request pricing' }]);
    }
  }
  const remove = (key: string) => { setSelected(s => s.filter(x => `${x.kind}:${x.id}` !== key)); setNotice('Selection removed from your campaign.'); };
  const bundleStartingTotal = selected.reduce((total, item) => total + (item.kind === 'service' ? catalog?.services.find(s => s.id === item.id)?.startingPrice ?? 0 : 0), 0);

  function setBudgetFromText(v: string) {
    setBudgetText(v);
    const n = Number(v.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(n) && n >= MIN_BUDGET && n <= MAX_BUDGET) setBudget(Math.round(n));
  }
  const typed = Number(budgetText.replace(/[^0-9.]/g, ''));
  const overMax = typed > MAX_BUDGET;
  const underMin = budgetText !== '' && typed < MIN_BUDGET;

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    try { add(JSON.parse(e.dataTransfer.getData('text/plain')) as DragPayload); } catch { /* ignore foreign drops */ }
  }

  async function submit() {
    setErr(null);
    if (!title.trim()) { setErr('Give your campaign a name.'); return; }
    if (selected.length === 0) { setErr('Add at least one influencer or marketing bundle to your campaign.'); return; }
    if (overMax || underMin) { setErr(`Set a budget between ${formatUSD(MIN_BUDGET * 100)} and ${formatUSD(MAX_BUDGET * 100)}.`); return; }
    setSubmitting(true);
    try {
      const res = await post<{ campaign: { id: number; invoiceUrl: string | null } }>('/api/portal/campaigns', {
        title, budget, goals, releaseLink, releaseDate: releaseDate || null, soundClip: selected.some(s => s.section === 'tiktok') ? soundClip : null, items: selected.map(s => ({ kind: s.kind, id: s.id })),
      });
      setSelected([]); setTitle(''); setGoals(''); setReleaseLink(''); setReleaseDate(''); setSoundClip(null);
      onSubmitted(res.campaign.id);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally { setSubmitting(false); }
  }

  const [channel, setChannel] = useState<CatalogSection | 'all'>('all');
  const pct = ((budget - MIN_BUDGET) / (MAX_BUDGET - MIN_BUDGET)) * 100;

  return (
    <div className="campaign-builder grid lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] gap-6 items-start">
      <div className="lg:col-span-2 min-w-0">
        <header className="campaign-cover">
          <ChannelShelf value={channel} onChange={setChannel}/>
          <div className="campaign-cover-heading">
            <p className="campaign-cover-kicker">GROUNDUP / RELEASE WORKSPACE</p>
            <h2>CAMPAIGN BUILDER</h2>
            <p>Explore channels, add creators and shape your rollout.</p>
          </div>
        </header>
        <CampaignAssistant catalog={catalog} selectedKeys={selectedKeys} onAdd={add}/>
        <div className="flex items-center justify-between gap-3 mb-4">
          <p className="text-white/60 text-sm">Curate your next release.</p>
          <button onClick={toggleSound} aria-pressed={soundEnabled} aria-label="Campaign sound effects" className="min-h-11 px-3 flex items-center gap-2 rounded-full border border-white/15 text-xs text-white/70">{soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}Sound {soundEnabled ? 'on' : 'off'}</button>
        </div>
        {/* ── Budget ── */}
        <Card>
          <details>
          <summary className="flex items-center gap-2 cursor-pointer list-none">
            <Wallet size={14} className="text-[#FFD700]" />
            <h2 className="font-black text-xl tracking-tight">1. Set your budget</h2>
            <span className="ml-auto text-[#FFD700] font-black">{formatUSD(budget * 100)}</span><span className="text-white/50 text-xs">Edit +</span>
          </summary>
          <div className="grid md:grid-cols-[1fr_auto] gap-6 items-center mt-6">
            <div>
              <div className="flex items-baseline gap-3 mb-4">
                <span className="font-black tracking-tighter text-5xl">{formatUSD(budget * 100)}</span>
                <span className="text-white/30 text-xs">campaign budget</span>
              </div>
              <input
                type="range" min={MIN_BUDGET} max={MAX_BUDGET} step={50} value={budget}
                onChange={e => { setBudget(Number(e.target.value)); setBudgetText(e.target.value); }}
                className="w-full accent-[#FFD700] h-2 cursor-pointer"
                style={{ background: `linear-gradient(to right, #FFD700 ${pct}%, rgba(255,255,255,0.1) ${pct}%)`, borderRadius: 999, appearance: 'none' }}
                aria-label="Campaign budget"
              />
              <div className="flex justify-between text-[10px] text-white/30 font-bold mt-2">
                <span>{formatUSD(MIN_BUDGET * 100)} minimum</span><span>{formatUSD(MAX_BUDGET * 100)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-4">
                {PRESETS.map(p => (
                  <button key={p} onClick={() => { setBudget(p); setBudgetText(String(p)); }}
                    className={`h-8 px-3 rounded-full text-[11px] font-bold border transition-colors ${budget === p && !overMax ? 'bg-white text-black border-white' : 'border-white/10 text-white/60 hover:text-white'}`}>
                    {formatUSD(p * 100)}
                  </button>
                ))}
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 text-xs">$</span>
                  <input value={budgetText} onChange={e => setBudgetFromText(e.target.value)} inputMode="numeric"
                    className="h-8 w-28 pl-6 pr-3 rounded-full bg-white/[0.04] border border-white/10 text-xs outline-none focus:border-[#FFD700]/50" aria-label="Exact budget" />
                </div>
              </div>
              {underMin && <p className="text-[#FBBF24] text-xs mt-3">The minimum campaign budget is {formatUSD(MIN_BUDGET * 100)}.</p>}
              {overMax && (
                <p className="text-[#FBBF24] text-xs mt-3">
                  Budgets over {formatUSD(MAX_BUDGET * 100)} are handled as a custom plan.{' '}
                  <button onClick={() => setCustomOpen(true)} className="underline font-bold">Request one</button>
                </p>
              )}
            </div>
            <button onClick={() => setCustomOpen(true)}
              className="text-left w-full md:w-56 p-5 rounded-2xl border border-[#FFD700]/25 bg-gradient-to-br from-[#FFD700]/[0.12] to-transparent hover:border-[#FFD700]/50 transition-colors">
              <Crown size={18} className="text-[#FFD700] mb-3" />
              <p className="font-black text-lg tracking-tight">$10,000+</p>
              <p className="text-white/60 text-xs mt-1 mb-3">Custom admin plan with a dedicated strategist.</p>
              <span className="inline-flex items-center gap-1 text-[#FFD700] text-[10px] font-black uppercase tracking-widest">Contact us <ArrowRight size={11} /></span>
            </button>
          </div>
          </details>
        </Card>

      </div>

      {/* Keep the catalog beside the drop zone; only the catalog scrolls. */}
      <div id="portal-catalog-panel" data-lenis-prevent className={`${mobilePanel === 'catalog' ? 'block' : 'hidden'} lg:block min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto rounded-3xl overscroll-contain pb-20 lg:pb-0`}>
        <CampaignCatalog section={channel} onSectionChange={setChannel} catalog={catalog} error={catalogError} onRetry={loadCatalog} selectedKeys={selectedKeys} onAdd={add} />
      </div>

      {/* ── Campaign drop zone ── */}
      <aside id="portal-campaign-panel" data-lenis-prevent className={`${mobilePanel === 'campaign' ? 'block' : 'hidden'} lg:block min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto overscroll-contain space-y-4 pb-20 lg:pb-0`}>
        <div
          id="your-campaign"
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false); }}
          onDrop={onDrop}
          className={`scroll-mt-20 rounded-3xl border p-5 transition-colors ${dragOver ? 'campaign-drop-active border-[#FFD700] bg-[#FFD700]/[0.06]' : 'border-white/10 bg-white/[0.02]'}`}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-black text-xl tracking-tight">3. Your campaign</h2>
            <span className="text-white/40 text-[11px] font-bold">{selected.length} selected</span>
          </div>
          <p aria-live="polite" className="text-[#FFD700] text-xs mb-3">{notice}</p>
          <input aria-label="Campaign name" className={inputCls} placeholder="Campaign name, e.g. “Summer single launch”" value={title} onChange={e => setTitle(e.target.value)} maxLength={200} />

          <p className="text-xs text-white/60 mt-3">{dragOver ? 'Release to add to your campaign' : 'Your campaign workspace. Drag from the panel beside you or use Add.'}</p>
          <div data-lenis-prevent className="mt-4 min-h-[180px] max-h-[300px] overflow-y-auto space-y-2 pr-1">
            {selected.length === 0 ? (
              <div className="h-[160px] rounded-2xl border border-dashed border-white/15 flex flex-col items-center justify-center text-center px-6">
                <GripVertical size={18} className="text-white/25 mb-2" />
                <p className="text-white/40 text-xs">Drop a creator or bundle here, or use the Add button on any card.</p>
              </div>
            ) : groupBySection(selected).map(g => (
              <div key={g.id} className="space-y-2">
              <h3 className="text-white/60 text-xs font-bold pt-2">{g.label} ({g.items.length})</h3>
              {g.items.map(s => {
              const key = `${s.kind}:${s.id}`;
              return (
                <div key={key} className="campaign-selected flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/5">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${s.kind === 'influencer' ? 'bg-[#60A5FA]/15 text-[#60A5FA]' : 'bg-[#FFD700]/15 text-[#FFD700]'}`}>
                    {s.kind === 'influencer' ? <Users size={13} /> : <Megaphone size={13} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate">{s.name}</p>
                    {s.detail && <p className="text-white/40 text-[11px] truncate">{s.detail}</p>}
                  </div>
                  <button onClick={() => remove(key)} className="min-w-11 min-h-11 flex items-center justify-center text-white/60 hover:text-white" aria-label={`Remove ${s.name}`}><X size={14} /></button>
                </div>
              );
            })}
              </div>
            ))}
          </div>

          {selected.some(s => s.section === 'tiktok') && <SoundTrim value={soundClip} onChange={setSoundClip} />}
          <textarea aria-label="Campaign goals" className={`${inputCls} h-24 py-3 mt-4 resize-none`} placeholder="Goals, target audience, anything we should know" value={goals} onChange={e => setGoals(e.target.value)} maxLength={5000} />
          <label className="block mt-4 text-xs text-white/70">
            Release date <span className="text-white/40">(optional)</span>
            <input type="date" className={`${inputCls} mt-2 [color-scheme:dark]`} value={releaseDate} onChange={e => setReleaseDate(e.target.value)} />
          </label>
          <input aria-label="Song or release link" className={`${inputCls} mt-3`} placeholder="Song / release link (optional)" inputMode="url" value={releaseLink} onChange={e => setReleaseLink(e.target.value)} maxLength={500} />

          {bundleStartingTotal > 0 && <div className="mt-4 rounded-xl border border-white/10 p-3 text-xs text-white/65">
            <p>Selected bundles start at <strong className="text-white">{formatUSD(bundleStartingTotal * 100)}</strong></p>
            <p className="mt-1">Creator placements and unpriced bundles are quoted separately.</p>
            {budget < bundleStartingTotal && <p className="text-[#FFD700] mt-2">Your budget is below these starting prices. Adjust your budget or selections before submitting.</p>}
          </div>}
          <div className="flex items-center justify-between mt-5 pt-4 border-t border-white/10">
            <span className="text-white/50 text-xs">Invoice total</span>
            <span className="font-black text-xl">{formatUSD(budget * 100)}</span>
          </div>
          <button onClick={submit} disabled={submitting || overMax} className={`${btnGold} w-full mt-4`}>
            {submitting ? <><Loader2 size={14} className="animate-spin" /> Submitting…</> : <><Send size={13} /> Submit campaign</>}
          </button>
          {err && <p className="text-[#FF6B6B] text-xs mt-3">{err}</p>}
          <p className="text-white/30 text-[11px] mt-3 leading-relaxed">
            Submitting sends your campaign to the GrounduP team and creates your invoice. Your campaign starts once it’s paid.
          </p>
        </div>
      </aside>

      <div className="campaign-mobile-action lg:hidden fixed inset-x-4 z-20 rounded-2xl bg-[#FFD700] text-black shadow-2xl">
        <span className="sr-only" role="status">{notice}</span>
        <button aria-label={mobilePanel === 'catalog' ? 'Review campaign' : 'Browse marketing'} onClick={() => { const next = mobilePanel === 'catalog' ? 'campaign' : 'catalog'; setMobilePanel(next); requestAnimationFrame(() => document.getElementById(next === 'campaign' ? 'portal-campaign-panel' : 'portal-catalog-panel')?.scrollIntoView({ behavior: 'instant', block: 'start' })); }} className="w-full min-h-12 px-4 text-sm font-black flex items-center justify-between">
          <span>{selected.length} in your campaign</span><span className="inline-flex items-center gap-1">{mobilePanel === 'catalog' ? 'Review campaign' : 'Browse marketing'}<ArrowRight size={14} /></span>
        </button>
      </div>

      {customOpen && <CustomPlanModal client={client} onClose={() => setCustomOpen(false)} />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
const Card = ({ children }: { children: ReactNode }) => (
  <section className="rounded-3xl border border-white/10 bg-white/[0.02] p-5 sm:p-6">{children}</section>
);

// ─────────────────────────────────────────────────────────────────────────────
// Campaign list / tracking
// ─────────────────────────────────────────────────────────────────────────────
function CampaignList({ campaigns, refreshing, onRefresh, focusId, onNew }: {
  campaigns: PortalCampaign[] | null; refreshing: boolean; onRefresh: () => void; focusId: number | null; onNew: () => void;
}) {
  if (!campaigns) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-white/30" size={20} /></div>;
  if (campaigns.length === 0) {
    return (
      <Card>
        <div className="text-center py-12">
          <p className="text-white/50 text-sm mb-5">You haven’t submitted a campaign yet.</p>
          <button className={btnGold} onClick={onNew}>Build your first campaign</button>
        </div>
      </Card>
    );
  }
  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button className={btnGhost} onClick={onRefresh} disabled={refreshing}>
          <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>
      {campaigns.map(c => <CampaignCard key={c.id} c={c} highlight={c.id === focusId} />)}
    </div>
  );
}

function CampaignCard({ c, highlight }: { c: PortalCampaign; highlight: boolean }) {
  const [showItems, setShowItems] = useState(false);
  const [message, setMessage] = useState('');
  const [replyState, setReplyState] = useState('');
  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    setReplyState('Sending…');
    try {
      await post(`/api/portal/campaigns/${c.id}/replies`, { message });
      setMessage('');
      setReplyState('Message sent. It will appear in campaign activity shortly.');
    } catch { setReplyState('Could not send your message. Please try again.'); }
  }
  const influencers = c.items.filter(i => i.kind === 'influencer').length;
  const services = c.items.length - influencers;
  return (
    <section className={`rounded-3xl border p-5 sm:p-7 bg-white/[0.02] ${highlight ? 'border-[#FFD700]/40' : 'border-white/10'}`}>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h2 className="font-black text-2xl tracking-tight">{c.title}</h2>
          <p className="text-white/40 text-xs mt-1">
            Submitted {fmtDate(c.createdAt)} · {formatUSD(c.budgetCents)} · {influencers} influencer{influencers === 1 ? '' : 's'} · {services} marketing bundle{services === 1 ? '' : 's'}
          </p>
        </div>
        <StatusPill status={c.status} />
      </div>

      <StageTracker status={c.status} />

      <div className="mt-6">
        <InvoiceBanner invoiceUrl={c.invoiceUrl} invoiceNumber={c.invoiceNumber} amount={formatUSD(c.budgetCents)} status={c.status} />
      </div>

      <div className="grid md:grid-cols-[1fr_280px] gap-8 mt-8">
        <div>
          <h3 className="font-black text-lg mb-5">Campaign activity</h3>
          <UpdatesTimeline updates={c.updates} />
          <form onSubmit={sendMessage} className="mt-6 space-y-2">
            <label className="text-sm font-bold" htmlFor={`reply-${c.id}`}>Message the GrounduP team</label>
            <textarea id={`reply-${c.id}`} className="w-full rounded-xl border border-white/15 bg-white/5 p-3 text-sm" value={message} maxLength={5000} onChange={e => setMessage(e.target.value)} placeholder="Ask a question or share feedback…" required />
            <button className={btnGhost} disabled={!message.trim() || replyState === 'Sending…'}>Send message</button>
            <p role="status" className="text-xs text-white/60">{replyState}</p>
          </form>
        </div>
        <div>
          {c.releaseDate && <p className="text-white/70 text-xs mb-4">Release date · <time dateTime={c.releaseDate}>{formatReleaseDate(c.releaseDate)}</time></p>}
          <h3 className="font-bold text-sm mb-4">Schedule</h3>
          <div className="mb-8"><ClientSchedule entries={c.schedule} /></div>
          <button onClick={() => setShowItems(s => !s)} className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 hover:text-white mb-3">
            Your selections ({c.items.length}) {showItems ? '−' : '+'}
          </button>
          {showItems && (
            <ul className="space-y-1.5">
              {c.items.map(i => (
                <li key={`${i.kind}:${i.id}`} className="text-xs">
                  <span className="font-bold">{i.name}</span>
                  {i.detail && <span className="text-white/35"> · {i.detail}</span>}
                </li>
              ))}
            </ul>
          )}
          {c.goals && (
            <>
              <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 mt-6 mb-2">Goals</h3>
              <p className="text-white/60 text-xs whitespace-pre-line">{c.goals}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// $10k+ custom plan request
// ─────────────────────────────────────────────────────────────────────────────
function CustomPlanModal({ client, onClose }: { client?: PortalClient; onClose: () => void }) {
  const [form, setForm] = useState({
    name: client?.name ?? '', email: client?.email ?? '', company: client?.company ?? '',
    budgetRange: '$10,000 – $25,000', timeline: '', message: '',
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await post('/api/portal/custom-request', form); setDone(true); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Couldn’t send. Try again.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="custom-plan-title">
      <div data-lenis-prevent className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-white/10 bg-[#0B0B0D] p-6 sm:p-8 text-left" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-6">
          <div>
            <Crown size={18} className="text-[#FFD700] mb-3" />
            <h2 id="custom-plan-title" className="font-black text-2xl tracking-tight">Custom admin plan</h2>
            <p className="text-white/50 text-sm mt-1">For budgets over $10,000. Tell us about your goals and a strategist will reach out.</p>
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white" aria-label="Close"><X size={18} /></button>
        </div>
        {done ? (
          <div className="text-center py-8">
            <div className="w-12 h-12 rounded-full bg-[#34D399]/15 text-[#34D399] flex items-center justify-center mx-auto mb-4"><Check size={20} /></div>
            <p className="font-bold">Request received</p>
            <p className="text-white/50 text-sm mt-1">The GrounduP team will contact you within one business day.</p>
            <button className={`${btnGold} mt-6`} onClick={onClose}>Done</button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Name"><input className={inputCls} value={form.name} onChange={set('name')} required /></Field>
              <Field label="Email"><input className={inputCls} type="email" value={form.email} onChange={set('email')} required /></Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Company / artist"><input className={inputCls} value={form.company} onChange={set('company')} /></Field>
              <Field label="Budget">
                <select className={inputCls} value={form.budgetRange} onChange={set('budgetRange')}>
                  <option>$10,000 – $25,000</option><option>$25,000 – $50,000</option><option>$50,000 – $100,000</option><option>$100,000+</option>
                </select>
              </Field>
            </div>
            <Field label="Timeline"><input className={inputCls} placeholder="e.g. Release on Aug 15, 6-week push" value={form.timeline} onChange={set('timeline')} /></Field>
            <Field label="What do you want to achieve?"><textarea className={`${inputCls} h-28 py-3 resize-none`} value={form.message} onChange={set('message')} /></Field>
            {err && <p className="text-[#FF6B6B] text-xs">{err}</p>}
            <button className={`${btnGold} w-full`} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : 'Send request'}</button>
          </form>
        )}
      </div>
    </div>
  );
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block"><span className="block text-[10px] font-black uppercase tracking-widest text-white/40 mb-1.5">{label}</span>{children}</label>
);
