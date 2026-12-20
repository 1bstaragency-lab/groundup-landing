/**
 * /portal: client-facing campaign dashboard.
 *
 * Clients sign in with the email + access code the GrounduP team gave
 * them, set a budget ($350 to $10,000; above that is a custom plan
 * request), drag influencers and marketing efforts into a campaign and
 * submit it. Submitting creates a Stripe invoice; once it's paid the
 * campaign enters the start sequence and admin-posted updates show up
 * in the campaign timeline.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react';
import {
  ArrowRight, Check, Crown, GripVertical, KeyRound, LayoutGrid, Loader2, LogOut, Megaphone, Plus, RefreshCw,
  Search, Send, Users, Wallet, X,
} from 'lucide-react';
import { MAX_BUDGET, MIN_BUDGET, formatUSD } from '../../lib/portalShared';
import {
  api, ApiError, fmtCompact, fmtDate, post,
  type CampaignItem, type CatalogInfluencer, type MarketingService, type PortalCampaign, type PortalClient,
} from '../../lib/portalApi';
import { InvoiceBanner, StageTracker, StatusPill, UpdatesTimeline } from '../../components/portal/CampaignTimeline';

const inputCls = 'w-full h-11 px-4 rounded-xl bg-white/[0.04] border border-white/10 text-sm outline-none focus:border-[#FFD700]/50 transition-colors placeholder:text-white/25';
const btnGold = 'inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-[#FFD700] text-black text-[11px] font-black uppercase tracking-widest disabled:opacity-40 transition-opacity';
const btnGhost = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-full border border-white/10 text-white/70 hover:text-white hover:border-white/25 text-[11px] font-black uppercase tracking-widest transition-colors';

// ─────────────────────────────────────────────────────────────────────────────
export default function ClientPortal() {
  const [client, setClient] = useState<PortalClient | null>(null);
  const [checking, setChecking] = useState(true);

  const loadMe = useCallback(async () => {
    try {
      const { client } = await api<{ client: PortalClient }>('/api/portal/me');
      setClient(client);
    } catch {
      setClient(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => { document.title = 'Client Dashboard · GrounduP'; loadMe(); }, [loadMe]);

  async function logout() {
    await post('/api/portal/logout').catch(() => {});
    setClient(null);
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="px-5 sm:px-8 py-4 border-b border-white/5 flex items-center justify-between sticky top-0 z-30 bg-black/85 backdrop-blur">
        <a href="/" aria-label="GrounduP home"><img src="/logo.webp" alt="GrounduP" className="h-8 w-auto" /></a>
        <div className="flex items-center gap-4">
          <span className="hidden sm:inline text-white/30 text-[10px] font-black uppercase tracking-widest">Client Dashboard</span>
          {client && (
            <button onClick={logout} className="inline-flex items-center gap-1.5 text-white/50 hover:text-white text-[11px] font-bold">
              <LogOut size={13} /> Sign out
            </button>
          )}
        </div>
      </header>
      <main className="px-5 sm:px-8 py-10 max-w-7xl mx-auto">
        {checking ? (
          <div className="flex justify-center py-32"><Loader2 className="animate-spin text-white/30" size={20} /></div>
        ) : client ? (
          <Dashboard client={client} />
        ) : (
          <AuthScreen onDone={loadMe} />
        )}
      </main>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
type AuthMode = 'signin' | 'signup';

function AuthScreen({ onDone }: { onDone: () => void }) {
  const [mode, setModeState] = useState<AuthMode>(() => window.location.pathname.startsWith('/portal/signup') ? 'signup' : 'signin');
  const [form, setForm] = useState({ name: '', company: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));

  function setMode(m: AuthMode) {
    setModeState(m); setErr(null);
    window.history.replaceState(null, '', m === 'signup' ? '/portal/signup' : '/portal');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      if (mode === 'signup') await post('/api/portal/signup', form);
      else await post('/api/portal/login', { email: form.email, password: form.password });
      window.history.replaceState(null, '', '/portal');
      onDone();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Couldn’t reach the server. Try again.');
    } finally { setBusy(false); }
  }

  const signup = mode === 'signup';
  return (
    <div className="max-w-sm mx-auto text-center py-12">
      <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-6">
        <KeyRound size={18} className="text-[#FFD700]" />
      </div>
      <h1 className="font-black text-3xl tracking-tighter mb-2">{signup ? 'Create your account' : 'Campaign Dashboard'}</h1>
      <p className="text-white/40 text-sm mb-8">
        {signup ? 'Set your budget, pick creators and launch campaigns with the GrounduP team.' : 'Sign in with your email and password, or the access code the GrounduP team sent you.'}
      </p>

      <div className="flex p-1 rounded-full bg-white/[0.04] border border-white/10 mb-6">
        {(['signin', 'signup'] as const).map(m => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`flex-1 h-9 rounded-full text-[11px] font-black uppercase tracking-wider transition-colors ${mode === m ? 'bg-[#FFD700] text-black' : 'text-white/50 hover:text-white'}`}>
            {m === 'signin' ? 'Sign in' : 'Sign up'}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-3 text-left">
        {signup && (
          <>
            <Field label="Your name"><input className={inputCls} autoComplete="name" value={form.name} onChange={set('name')} required maxLength={200} /></Field>
            <Field label="Company / artist name"><input className={inputCls} autoComplete="organization" value={form.company} onChange={set('company')} maxLength={200} /></Field>
          </>
        )}
        <Field label="Email"><input className={inputCls} type="email" autoComplete="email" placeholder="you@company.com" value={form.email} onChange={set('email')} required /></Field>
        <Field label={signup ? 'Password (8+ characters)' : 'Password or access code'}>
          <input className={inputCls} type="password" autoComplete={signup ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} required minLength={signup ? 8 : 1} />
        </Field>
        <button className={`${btnGold} w-full !mt-5`} disabled={busy}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : signup ? 'Create account' : 'Sign in'}
        </button>
      </form>
      {err && <p className="text-[#FF6B6B] text-xs mt-4">{err}</p>}
      <p className="text-white/40 text-xs mt-6">
        {signup ? 'Already have an account? ' : 'New to GrounduP? '}
        <button onClick={() => setMode(signup ? 'signin' : 'signup')} className="text-[#FFD700] font-bold hover:underline">{signup ? 'Sign in' : 'Create an account'}</button>
      </p>
      <p className="text-white/30 text-xs mt-8">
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
  const [tab, setTab] = useState<Tab>('build');
  const [campaigns, setCampaigns] = useState<PortalCampaign[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [focusId, setFocusId] = useState<number | null>(null);
  const userPickedTab = useRef(false);
  const pickTab = (t: Tab) => { userPickedTab.current = true; setTab(t); };

  const loadCampaigns = useCallback(async () => {
    setRefreshing(true);
    try {
      const { campaigns } = await api<{ campaigns: PortalCampaign[] }>('/api/portal/campaigns');
      setCampaigns(campaigns);
      return campaigns;
    } catch { return null; } finally { setRefreshing(false); }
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
      <div className="flex flex-wrap items-end justify-between gap-6 mb-8">
        <div>
          <p className="text-[#FFD700] text-[10px] font-black uppercase tracking-[0.25em] mb-2">{client.company || client.name}</p>
          <h1 className="font-black tracking-tighter text-3xl sm:text-4xl">Welcome, {client.name.split(' ')[0]}</h1>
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

      {tab === 'build' ? (
        <Builder client={client} onSubmitted={async (id) => { await loadCampaigns(); setFocusId(id); pickTab('campaigns'); }} />
      ) : (
        <CampaignList campaigns={campaigns} refreshing={refreshing} onRefresh={loadCampaigns} focusId={focusId} onNew={() => pickTab('build')} />
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Builder
// ─────────────────────────────────────────────────────────────────────────────
type DragPayload = { kind: 'influencer' | 'service'; id: string };
const PRESETS = [350, 1000, 2500, 5000, 10000];
const PLATFORMS = ['All', 'TikTok', 'Instagram', 'Twitter', 'Spotify', 'YouTube', 'SoundCloud'];

function Builder({ client, onSubmitted }: { client: PortalClient; onSubmitted: (id: number) => void }) {
  const [budget, setBudget] = useState(1000);
  const [budgetText, setBudgetText] = useState('1000');
  const [customOpen, setCustomOpen] = useState(false);
  const [catalog, setCatalog] = useState<{ influencers: CatalogInfluencer[]; services: MarketingService[] } | null>(null);
  const [selected, setSelected] = useState<CampaignItem[]>([]);
  const [title, setTitle] = useState('');
  const [goals, setGoals] = useState('');
  const [releaseLink, setReleaseLink] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    api<{ influencers: CatalogInfluencer[]; services: MarketingService[] }>('/api/portal/catalog').then(setCatalog).catch(() => setCatalog({ influencers: [], services: [] }));
  }, []);

  const selectedKeys = useMemo(() => new Set(selected.map(s => `${s.kind}:${s.id}`)), [selected]);

  function add(p: DragPayload) {
    if (!catalog || selectedKeys.has(`${p.kind}:${p.id}`)) return;
    if (p.kind === 'influencer') {
      const i = catalog.influencers.find(x => x.id === p.id);
      if (i) setSelected(s => [...s, { kind: 'influencer', id: i.id, name: i.name, detail: `${i.handle} · ${i.platform} · ${fmtCompact(i.followers)}` }]);
    } else {
      const s = catalog.services.find(x => x.id === p.id);
      if (s) setSelected(cur => [...cur, { kind: 'service', id: s.id, name: s.name, detail: s.category }]);
    }
  }
  const remove = (key: string) => setSelected(s => s.filter(x => `${x.kind}:${x.id}` !== key));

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
    if (selected.length === 0) { setErr('Drag at least one influencer or marketing effort into your campaign.'); return; }
    if (overMax || underMin) { setErr(`Set a budget between ${formatUSD(MIN_BUDGET * 100)} and ${formatUSD(MAX_BUDGET * 100)}.`); return; }
    setSubmitting(true);
    try {
      const res = await post<{ campaign: { id: number; invoiceUrl: string | null } }>('/api/portal/campaigns', {
        title, budget, goals, releaseLink, items: selected.map(s => ({ kind: s.kind, id: s.id })),
      });
      setSelected([]); setTitle(''); setGoals(''); setReleaseLink('');
      onSubmitted(res.campaign.id);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
    } finally { setSubmitting(false); }
  }

  const pct = ((budget - MIN_BUDGET) / (MAX_BUDGET - MIN_BUDGET)) * 100;

  return (
    <div className="grid lg:grid-cols-[1fr_380px] gap-6 items-start">
      <div className="space-y-6 min-w-0">
        {/* ── Budget ── */}
        <Card>
          <div className="flex items-center gap-2 mb-5">
            <Wallet size={14} className="text-[#FFD700]" />
            <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/60">1 · Set your budget</h2>
          </div>
          <div className="grid md:grid-cols-[1fr_auto] gap-6 items-center">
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
        </Card>

        {/* ── Catalog ── */}
        <Catalog catalog={catalog} selectedKeys={selectedKeys} onAdd={add} />
      </div>

      {/* ── Campaign drop zone ── */}
      <aside className="lg:sticky lg:top-20 space-y-4">
        <div
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={`rounded-3xl border p-5 transition-colors ${dragOver ? 'border-[#FFD700] bg-[#FFD700]/[0.06]' : 'border-white/10 bg-white/[0.02]'}`}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/60">3 · Your campaign</h2>
            <span className="text-white/40 text-[11px] font-bold">{selected.length} selected</span>
          </div>
          <input className={inputCls} placeholder="Campaign name, e.g. “Summer single launch”" value={title} onChange={e => setTitle(e.target.value)} maxLength={200} />

          <div data-lenis-prevent className="mt-4 min-h-[160px] max-h-[340px] overflow-y-auto space-y-2 pr-1">
            {selected.length === 0 ? (
              <div className="h-[160px] rounded-2xl border border-dashed border-white/15 flex flex-col items-center justify-center text-center px-6">
                <GripVertical size={18} className="text-white/25 mb-2" />
                <p className="text-white/40 text-xs">Drag influencers and marketing efforts here, or tap <Plus size={10} className="inline" /> on a card.</p>
              </div>
            ) : selected.map(s => {
              const key = `${s.kind}:${s.id}`;
              return (
                <div key={key} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/5">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${s.kind === 'influencer' ? 'bg-[#60A5FA]/15 text-[#60A5FA]' : 'bg-[#FFD700]/15 text-[#FFD700]'}`}>
                    {s.kind === 'influencer' ? <Users size={13} /> : <Megaphone size={13} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate">{s.name}</p>
                    {s.detail && <p className="text-white/40 text-[11px] truncate">{s.detail}</p>}
                  </div>
                  <button onClick={() => remove(key)} className="text-white/30 hover:text-white" aria-label={`Remove ${s.name}`}><X size={14} /></button>
                </div>
              );
            })}
          </div>

          <textarea className={`${inputCls} h-24 py-3 mt-4 resize-none`} placeholder="Goals, target audience, anything we should know" value={goals} onChange={e => setGoals(e.target.value)} maxLength={5000} />
          <input className={`${inputCls} mt-3`} placeholder="Song / release link (optional)" value={releaseLink} onChange={e => setReleaseLink(e.target.value)} maxLength={500} />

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

      {customOpen && <CustomPlanModal client={client} onClose={() => setCustomOpen(false)} />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
function Catalog({ catalog, selectedKeys, onAdd }: {
  catalog: { influencers: CatalogInfluencer[]; services: MarketingService[] } | null;
  selectedKeys: Set<string>;
  onAdd: (p: DragPayload) => void;
}) {
  const [view, setView] = useState<'influencers' | 'services'>('influencers');
  const [q, setQ] = useState('');
  const [platform, setPlatform] = useState('All');
  const [limit, setLimit] = useState(36);

  const influencers = useMemo(() => {
    if (!catalog) return [];
    const needle = q.trim().toLowerCase();
    return catalog.influencers
      .filter(i => platform === 'All' || i.platform === platform)
      .filter(i => !needle || `${i.name} ${i.handle} ${i.niche} ${i.location} ${i.category ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => b.followers - a.followers);
  }, [catalog, q, platform]);

  function dragStart(e: DragEvent, p: DragPayload) {
    e.dataTransfer.setData('text/plain', JSON.stringify(p));
    e.dataTransfer.effectAllowed = 'copy';
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2">
          <Users size={14} className="text-[#FFD700]" />
          <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/60">2 · Browse and drag into your campaign</h2>
        </div>
        <div className="flex p-1 rounded-full bg-white/[0.04] border border-white/10">
          {(['influencers', 'services'] as const).map(v => (
            <button key={v} onClick={() => setView(v)}
              className={`h-8 px-4 rounded-full text-[10px] font-black uppercase tracking-wider ${view === v ? 'bg-white text-black' : 'text-white/50 hover:text-white'}`}>
              {v === 'influencers' ? `Influencers${catalog ? ` (${catalog.influencers.length})` : ''}` : 'Marketing efforts'}
            </button>
          ))}
        </div>
      </div>

      {!catalog ? (
        <div className="flex justify-center py-16"><Loader2 className="animate-spin text-white/30" size={18} /></div>
      ) : view === 'services' ? (
        <div className="grid sm:grid-cols-2 gap-3">
          {catalog.services.map(s => {
            const added = selectedKeys.has(`service:${s.id}`);
            return (
              <div key={s.id} draggable={!added} onDragStart={e => dragStart(e, { kind: 'service', id: s.id })}
                className={`group p-4 rounded-2xl border transition-colors ${added ? 'border-[#FFD700]/30 bg-[#FFD700]/[0.04]' : 'border-white/10 bg-white/[0.02] hover:border-white/25 cursor-grab active:cursor-grabbing'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2 min-w-0">
                    <GripVertical size={14} className="text-white/20 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-widest text-[#FFD700]/80 mb-1">{s.category}</p>
                      <p className="font-bold text-sm">{s.name}</p>
                      <p className="text-white/45 text-xs mt-1 leading-relaxed">{s.description}</p>
                    </div>
                  </div>
                  <AddButton added={added} onClick={() => onAdd({ kind: 'service', id: s.id })} label={s.name} />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 mb-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
              <input className={`${inputCls} pl-10 h-10`} placeholder="Search by name, niche or city" value={q} onChange={e => { setQ(e.target.value); setLimit(36); }} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map(p => (
                <button key={p} onClick={() => { setPlatform(p); setLimit(36); }}
                  className={`h-10 px-3 rounded-xl text-[11px] font-bold border transition-colors ${platform === p ? 'bg-white text-black border-white' : 'border-white/10 text-white/50 hover:text-white'}`}>
                  {p === 'Twitter' ? 'X / Twitter' : p}
                </button>
              ))}
            </div>
          </div>
          {influencers.length === 0 ? (
            <p className="text-white/40 text-sm py-10 text-center">No influencers match that search.</p>
          ) : (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {influencers.slice(0, limit).map(i => {
                const added = selectedKeys.has(`influencer:${i.id}`);
                return (
                  <div key={i.id} draggable={!added} onDragStart={e => dragStart(e, { kind: 'influencer', id: i.id })}
                    className={`p-4 rounded-2xl border transition-colors ${added ? 'border-[#FFD700]/30 bg-[#FFD700]/[0.04]' : 'border-white/10 bg-white/[0.02] hover:border-white/25 cursor-grab active:cursor-grabbing'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm truncate">{i.name}</p>
                        <p className="text-white/40 text-[11px] truncate">{i.handle}</p>
                      </div>
                      <AddButton added={added} onClick={() => onAdd({ kind: 'influencer', id: i.id })} label={i.name} />
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      <Tag>{i.platform === 'Twitter' ? 'X' : i.platform}</Tag>
                      {i.tier && <Tag>{i.tier}</Tag>}
                      {i.category && <Tag>{i.category}</Tag>}
                    </div>
                    <p className="text-white/50 text-xs mt-2 truncate">{i.niche}</p>
                    <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-white/5">
                      <Stat label="Followers" value={fmtCompact(i.followers)} />
                      <Stat label="Avg views" value={i.avgViews ? fmtCompact(i.avgViews) : '—'} />
                      <Stat label="Engage" value={`${i.engagementRate}%`} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {influencers.length > limit && (
            <div className="flex justify-center mt-5">
              <button className={btnGhost} onClick={() => setLimit(l => l + 36)}>Show more ({influencers.length - limit} left)</button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function AddButton({ added, onClick, label }: { added: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} disabled={added} aria-label={added ? `${label} added` : `Add ${label}`}
      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${added ? 'bg-[#FFD700] text-black' : 'bg-white/5 text-white/60 hover:bg-white hover:text-black'}`}>
      {added ? <Check size={13} /> : <Plus size={13} />}
    </button>
  );
}

const Tag = ({ children }: { children: ReactNode }) => (
  <span className="px-2 py-0.5 rounded-md bg-white/5 text-white/60 text-[10px] font-bold">{children}</span>
);
const Stat = ({ label, value }: { label: string; value: string }) => (
  <div><p className="font-black text-sm">{value}</p><p className="text-white/30 text-[9px] uppercase tracking-wider font-bold">{label}</p></div>
);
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
  const influencers = c.items.filter(i => i.kind === 'influencer').length;
  const services = c.items.length - influencers;
  return (
    <section className={`rounded-3xl border p-5 sm:p-7 bg-white/[0.02] ${highlight ? 'border-[#FFD700]/40' : 'border-white/10'}`}>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h2 className="font-black text-2xl tracking-tight">{c.title}</h2>
          <p className="text-white/40 text-xs mt-1">
            Submitted {fmtDate(c.createdAt)} · {formatUSD(c.budgetCents)} · {influencers} influencer{influencers === 1 ? '' : 's'} · {services} marketing effort{services === 1 ? '' : 's'}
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
          <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 mb-5">Campaign updates</h3>
          <UpdatesTimeline updates={c.updates} />
        </div>
        <div>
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
