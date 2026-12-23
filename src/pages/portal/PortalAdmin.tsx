/**
 * /portal/admin: GrounduP operator console for the client campaign portal.
 * Create client logins, review submitted campaigns, move them through the
 * pipeline, post updates the client sees on their dashboard, and track
 * $10k+ custom plan requests. Protected by PORTAL_ADMIN_PASSWORD.
 */
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarClock, Check, Copy, CreditCard, ExternalLink, Inbox, KeyRound, Loader2, LogOut, Megaphone, Plus, RefreshCw, Send, Trash2, Users } from 'lucide-react';
import { ALL_STATUSES, STATUS_LABEL, formatUSD, groupBySection } from '../../lib/portalShared';
import { api, ApiError, fmtDate, fmtDateTime, patch, post, type AdminClient, type CustomRequest, type PortalCampaign } from '../../lib/portalApi';
import { suggestedQuarterlyRange, type RolloutPlan } from '../../lib/rolloutPlan';
import { StageTracker, StatusPill, UpdatesTimeline } from '../../components/portal/CampaignTimeline';
import { AdminLogin } from '../../components/portal/AdminLogin';
import { ScheduleAgenda, ScheduleEditor } from '../../components/portal/CampaignSchedule';

const inputCls = 'w-full h-10 px-3.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm outline-none focus:border-[#FFD700]/50 transition-colors placeholder:text-white/25';
const btnGold = 'inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-[#FFD700] text-black text-[11px] font-black uppercase tracking-widest disabled:opacity-40';
const btnGhost = 'inline-flex items-center justify-center gap-2 h-9 px-4 rounded-full border border-white/10 text-white/70 hover:text-white hover:border-white/25 text-[11px] font-black uppercase tracking-widest disabled:opacity-40';

interface Overview { clients: AdminClient[]; campaigns: PortalCampaign[]; requests: CustomRequest[]; plans?: Record<number, RolloutPlan> }

export default function PortalAdmin() {
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    document.title = 'Campaign Admin · GrounduP';
    api('/api/portal-admin/me').then(() => setAuthed(true)).catch(() => setAuthed(false));
  }, []);

  async function logout() { await post('/api/portal-admin/logout').catch(() => {}); setAuthed(false); }

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="px-5 sm:px-8 py-4 border-b border-white/5 flex items-center justify-between sticky top-0 z-30 bg-black/85 backdrop-blur">
        <div className="flex items-center gap-3">
          <a href="/" aria-label="GrounduP home"><img src="/logo.webp" alt="GrounduP" className="h-8 w-auto" /></a>
          <span className="px-2 py-0.5 rounded-md bg-[#FFD700]/15 text-[#FFD700] text-[9px] font-black uppercase tracking-widest">Campaign admin</span>
        </div>
        {authed && <div className="flex items-center gap-5"><a href="/admin" className="text-white/60 hover:text-white text-xs font-bold">Users &amp; waitlist</a><button onClick={logout} className="inline-flex items-center gap-1.5 text-white/50 hover:text-white text-[11px] font-bold"><LogOut size={13} /> Sign out</button></div>}
      </header>
      <main className="px-5 sm:px-8 py-8 max-w-7xl mx-auto">
        {authed === null ? <Spinner /> : authed ? <Console /> : <AdminLogin title="Campaign admin" onDone={() => setAuthed(true)} />}
      </main>
    </div>
  );
}

const Spinner = () => <div className="flex justify-center py-32"><Loader2 className="animate-spin text-white/30" size={20} /></div>;

// ─────────────────────────────────────────────────────────────────────────────
type Tab = 'campaigns' | 'schedule' | 'clients' | 'requests' | 'discovery' | 'hosts';

function Console() {
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>('campaigns');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try { setData(await api<Overview>('/api/portal-admin/overview')); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Failed to load'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // New submissions show up without a manual refresh.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60_000);
    return () => clearInterval(t);
  }, [load]);

  if (!data) return err ? <p className="text-[#FF6B6B] text-sm text-center py-20">{err}</p> : <Spinner />;

  const newRequests = data.requests.filter(r => r.status === 'new').length;
  const awaiting = data.campaigns.filter(c => c.status === 'awaiting_payment').length;
  const active = data.campaigns.filter(c => !['submitted', 'awaiting_payment', 'completed', 'cancelled'].includes(c.status)).length;
  const paidTotal = data.campaigns.filter(c => c.paidAt).reduce((s, c) => s + c.budgetCents, 0);

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        <Kpi label="Active campaigns" value={String(active)} />
        <Kpi label="Awaiting payment" value={String(awaiting)} />
        <Kpi label="Paid to date" value={formatUSD(paidTotal)} />
        <Kpi label="New custom requests" value={String(newRequests)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <nav className="flex p-1 rounded-full bg-white/[0.04] border border-white/10">
          {([['campaigns', 'Campaigns', <Megaphone size={13} key="a" />], ['schedule', 'Schedule', <CalendarClock size={13} key="s" />], ['clients', 'Clients', <Users size={13} key="b" />], ['requests', `Custom requests${newRequests ? ` (${newRequests})` : ''}`, <Inbox size={13} key="c" />], ['discovery', 'TikTok discovery', <Users size={13} key="d" />], ['hosts', 'SoundCloud hosts', <Users size={13} key="e" />]] as const).map(([id, label, icon]) => (
            <button key={id} onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 h-9 px-4 rounded-full text-[11px] font-black uppercase tracking-wider ${tab === id ? 'bg-[#FFD700] text-black' : 'text-white/50 hover:text-white'}`}>
              {icon}{label}
            </button>
          ))}
        </nav>
        <button className={btnGhost} onClick={load} disabled={loading}><RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh</button>
      </div>
      {tab === 'campaigns' && <Campaigns data={data} reload={load} selectedId={selectedId} setSelectedId={setSelectedId} />}
      {tab === 'schedule' && <ScheduleAgenda campaigns={data.campaigns} reload={load} onOpen={id => { setSelectedId(id); setTab('campaigns'); }} />}
      {tab === 'clients' && <Clients clients={data.clients} campaigns={data.campaigns} plans={data.plans ?? {}} reload={load} />}
      {tab === 'discovery' && <CreatorDiscovery />}
      {tab === 'hosts' && <SoundCloudHosts />}
      {tab === 'requests' && <Requests requests={data.requests} reload={load} />}
    </>
  );
}

const Kpi = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
    <p className="font-black text-2xl tracking-tight">{value}</p>
    <p className="text-white/40 text-[10px] font-black uppercase tracking-widest mt-1">{label}</p>
  </div>
);
const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`rounded-3xl border border-white/10 bg-white/[0.02] p-5 sm:p-6 ${className}`}>{children}</section>
);
const Label = ({ children }: { children: ReactNode }) => (
  <span className="block text-[10px] font-black uppercase tracking-widest text-white/40 mb-1.5">{children}</span>
);

// ─────────────────────────────────────────────────────────────────────────────
function Campaigns({ data, reload, selectedId: pickedId, setSelectedId }: { data: Overview; reload: () => Promise<void>; selectedId: number | null; setSelectedId: (id: number) => void }) {
  const selectedId = pickedId ?? data.campaigns[0]?.id ?? null;
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const clientById = useMemo(() => new Map(data.clients.map(c => [c.id, c])), [data.clients]);
  const list = data.campaigns.filter(c => filter === 'all' || !['completed', 'cancelled'].includes(c.status));
  const selected = data.campaigns.find(c => c.id === selectedId) ?? null;

  if (data.campaigns.length === 0) {
    return <Card><p className="text-white/40 text-sm text-center py-10">No campaigns yet. They appear here as soon as a client submits one.</p></Card>;
  }

  return (
    <div className="grid lg:grid-cols-[340px_1fr] gap-6 items-start">
      <Card className="!p-3">
        <div className="flex gap-1 p-2">
          {(['open', 'all'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} className={`h-7 px-3 rounded-full text-[10px] font-black uppercase tracking-wider ${filter === f ? 'bg-white text-black' : 'text-white/40 hover:text-white'}`}>{f === 'open' ? 'Open' : 'All'}</button>
          ))}
        </div>
        <ul className="space-y-1">
          {list.map(c => (
            <li key={c.id}>
              <button onClick={() => setSelectedId(c.id)}
                className={`w-full text-left p-3 rounded-2xl transition-colors ${c.id === selectedId ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-sm truncate">{c.title}</p>
                  <span className="text-white/50 text-xs font-bold shrink-0">{formatUSD(c.budgetCents)}</span>
                </div>
                {c.updates.some(u => u.kind === 'client') && <p className="text-[#FFD700] text-xs mt-1">Client messages · {c.updates.filter(u => u.kind === 'client').length}</p>}
                <div className="flex items-center justify-between gap-2 mt-1.5">
                  <p className="text-white/40 text-[11px] truncate">{clientById.get(c.clientId)?.company || clientById.get(c.clientId)?.name}</p>
                  <StatusPill status={c.status} />
                </div>
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="text-white/30 text-xs p-3">Nothing open.</li>}
        </ul>
      </Card>
      {selected ? <CampaignDetail key={selected.id} c={selected} client={clientById.get(selected.clientId)} reload={reload} /> : <Card><p className="text-white/40 text-sm">Select a campaign.</p></Card>}
    </div>
  );
}

function CampaignDetail({ c, client, reload }: { c: PortalCampaign; client?: AdminClient; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({ title: '', body: '', metricLabel: '', metricValue: '', link: '', status: '' });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key); setErr(null);
    try { await fn(); await reload(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Request failed'); }
    finally { setBusy(null); }
  }

  async function postUpdate(e: FormEvent) {
    e.preventDefault();
    await run('update', async () => {
      await post(`/api/portal-admin/campaigns/${c.id}/updates`, form);
      setForm({ title: '', body: '', metricLabel: '', metricValue: '', link: '', status: '' });
    });
  }

  const unpaid = c.status === 'submitted' || c.status === 'awaiting_payment';

  return (
    <div className="space-y-5 min-w-0">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-[#FFD700] text-[10px] font-black uppercase tracking-[0.2em] mb-1">{client?.company || client?.name} · {client?.email}</p>
            <h2 className="font-black text-2xl tracking-tight">{c.title}</h2>
            <p className="text-white/40 text-xs mt-1">#{c.id} · submitted {fmtDateTime(c.createdAt)} · {formatUSD(c.budgetCents)}{c.paidAt ? ` · paid ${fmtDate(c.paidAt)}` : ''}</p>
          </div>
          <label className="block">
            <Label>Stage</Label>
            <select className={`${inputCls} w-52`} value={c.status} disabled={busy === 'status'}
              onChange={e => run('status', () => patch(`/api/portal-admin/campaigns/${c.id}`, { status: e.target.value }))}>
              {ALL_STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </label>
        </div>
        <StageTracker status={c.status} />

        {/* Invoice */}
        <div className="mt-6 p-4 rounded-2xl border border-white/10 bg-black/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CreditCard size={16} className="text-[#FFD700]" />
            <div>
              <p className="text-sm font-bold">
                {c.stripeInvoiceId ? `Stripe invoice ${c.invoiceNumber ?? c.stripeInvoiceId}` : 'No invoice yet'}
                {c.paidAt && <span className="text-[#34D399]"> · Paid</span>}
              </p>
              {c.invoiceError && !c.stripeInvoiceId && <p className="text-[#FF6B6B] text-xs mt-0.5">Stripe error: {c.invoiceError}</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {c.invoiceUrl && <a className={btnGhost} href={c.invoiceUrl} target="_blank" rel="noreferrer">Open <ExternalLink size={11} /></a>}
            {!c.stripeInvoiceId && (
              <button className={btnGhost} disabled={!!busy} onClick={() => run('invoice', () => post(`/api/portal-admin/campaigns/${c.id}/invoice`))}>
                {busy === 'invoice' ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Create invoice
              </button>
            )}
            {unpaid && (
              <button className={btnGhost} disabled={!!busy}
                onClick={() => { if (confirm('Record this campaign as paid outside Stripe and start it?')) run('paid', () => post(`/api/portal-admin/campaigns/${c.id}/mark-paid`)); }}>
                <Check size={12} /> Mark paid
              </button>
            )}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6 mt-6">
          <div>
            <Label>Selections ({c.items.length})</Label>
            <ul data-lenis-prevent className="space-y-1.5 max-h-56 overflow-y-auto pr-2">
              {groupBySection(c.items).map(g => (
                <li key={g.id} className="pb-2">
                  <p className="text-white/60 text-xs font-bold mb-1">{g.label} ({g.items.length})</p>
                  <ul className="space-y-1">{g.items.map(i => <li key={`${i.kind}:${i.id}`} className="text-xs"><span className="font-bold">{i.name}</span>{i.detail && <span className="text-white/50"> · {i.detail}</span>}</li>)}</ul>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <Label>Goals</Label>
            <p className="text-white/60 text-xs whitespace-pre-line">{c.goals || '—'}</p>
            {c.releaseDate && <><div className="h-4" /><Label>Release date</Label><p className="text-white/60 text-xs"><time dateTime={c.releaseDate}>{c.releaseDate}</time></p></>}
            {c.releaseLink && (<><div className="h-4" /><Label>Release link</Label>
              <a href={/^https?:\/\//.test(c.releaseLink) ? c.releaseLink : `https://${c.releaseLink}`} target="_blank" rel="noreferrer" className="text-[#FFD700] text-xs break-all hover:underline">{c.releaseLink}</a></>)}
          </div>
        </div>
        {err && <p className="text-[#FF6B6B] text-xs mt-4">{err}</p>}
      </Card>

      <Card><ScheduleEditor c={c} reload={reload} /></Card>

      <Card>
        <h3 className="text-lg font-black mb-2">Publish campaign activity</h3>
        <p className="text-xs text-white/60 mb-3">Choose a milestone, then add the creator, date or campaign details before publishing.</p>
        <div className="flex flex-wrap gap-2 mb-4">
          {['Inquiry sent', 'Creator locked in', 'Creator post scheduled', 'Creator post live', 'Meta ads started', 'Instagram ads started', 'TikTok ads started', 'YouTube ads started', 'Spotify ads started'].map(title =>
            <button key={title} type="button" className={btnGhost} onClick={() => setForm(f => ({ ...f, title }))}>{title}</button>)}
        </div>
        <form onSubmit={postUpdate} className="space-y-3">
          <input className={inputCls} placeholder="Title, e.g. “Day 3: 12 creators posted”" value={form.title} onChange={set('title')} required maxLength={200} />
          <textarea className={`${inputCls} h-28 py-3 resize-none`} placeholder="What happened, what's next…" value={form.body} onChange={set('body')} />
          <div className="grid sm:grid-cols-4 gap-3">
            <input className={inputCls} placeholder="Metric value (48.2K)" value={form.metricValue} onChange={set('metricValue')} />
            <input className={inputCls} placeholder="Metric label (views)" value={form.metricLabel} onChange={set('metricLabel')} />
            <input className={`${inputCls} sm:col-span-2`} placeholder="Link (https://…)" value={form.link} onChange={set('link')} />
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="block">
              <Label>Also move to stage (optional)</Label>
              <select className={`${inputCls} w-56`} value={form.status} onChange={set('status')}>
                <option value="">Keep current stage</option>
                {ALL_STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </label>
            <button className={btnGold} disabled={busy === 'update' || !form.title.trim()}>
              {busy === 'update' ? <Loader2 size={14} className="animate-spin" /> : <Send size={13} />} Publish update
            </button>
          </div>
        </form>
      </Card>

      <Card>
        <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/60 mb-5">Timeline (what the client sees)</h3>
        <UpdatesTimeline updates={c.updates} renderActions={u => (
          <button className="text-white/25 hover:text-[#FF6B6B]" aria-label="Delete update"
            onClick={() => { if (confirm(`Delete “${u.title}”?`)) run(`del${u.id}`, () => api(`/api/portal-admin/updates/${u.id}`, { method: 'DELETE' })); }}>
            <Trash2 size={12} />
          </button>
        )} />
      </Card>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
function Clients({ clients, campaigns, plans, reload }: { clients: AdminClient[]; campaigns: PortalCampaign[]; plans: Record<number, RolloutPlan>; reload: () => Promise<void> }) {
  const [form, setForm] = useState({ name: '', company: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ email: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function create(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await post<{ accessCode: string }>('/api/portal-admin/clients', form);
      setIssued({ email: form.email.trim().toLowerCase(), code: r.accessCode });
      setForm({ name: '', company: '', email: '' });
      await reload();
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Failed'); }
    finally { setBusy(false); }
  }

  async function reset(c: AdminClient) {
    if (!confirm(`Generate a new access code for ${c.email}? Their old code stops working.`)) return;
    try {
      const r = await post<{ accessCode: string }>(`/api/portal-admin/clients/${c.id}/reset-code`);
      setIssued({ email: c.email, code: r.accessCode });
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Failed'); }
  }

  const portalUrl = `${window.location.origin}/portal`;
  const message = issued ? `Your GrounduP campaign dashboard: ${portalUrl}\nEmail: ${issued.email}\nAccess code: ${issued.code}` : '';

  return (
    <div className="grid lg:grid-cols-[360px_1fr] gap-6 items-start">
      <Card>
        <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/60 mb-4 flex items-center gap-2"><Plus size={13} /> Onboard a client</h3>
        <form onSubmit={create} className="space-y-3">
          <label className="block"><Label>Contact name</Label><input className={inputCls} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required /></label>
          <label className="block"><Label>Company / artist</Label><input className={inputCls} value={form.company} onChange={e => setForm(f => ({ ...f, company: e.target.value }))} /></label>
          <label className="block"><Label>Email (used to sign in)</Label><input type="email" className={inputCls} value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required /></label>
          <button className={`${btnGold} w-full`} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : 'Create login'}</button>
          {err && <p className="text-[#FF6B6B] text-xs">{err}</p>}
        </form>
        {issued && (
          <div className="mt-5 p-4 rounded-2xl border border-[#FFD700]/30 bg-[#FFD700]/[0.06]">
            <p className="text-[10px] font-black uppercase tracking-widest text-[#FFD700] mb-2">Send this to the client. The code is shown only once.</p>
            <pre className="text-xs whitespace-pre-wrap text-white/80 font-mono">{message}</pre>
            <button className={`${btnGhost} mt-3`} onClick={() => { navigator.clipboard.writeText(message); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
              {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}
      </Card>
      <Card>
        {clients.length === 0 ? <p className="text-white/40 text-sm py-6 text-center">No clients yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[10px] font-black uppercase tracking-widest text-white/35">
                <th className="pb-3 pr-4">Client</th><th className="pb-3 pr-4">Email</th><th className="pb-3 pr-4">Campaigns</th><th className="pb-3 pr-4">Last sign-in</th><th className="pb-3" />
              </tr></thead>
              <tbody>
                {clients.map(c => (
                  <tr key={c.id} className="border-t border-white/5">
                    <td className="py-3 pr-4"><p className="font-bold">{c.company || c.name}</p>{c.company && <p className="text-white/40 text-xs">{c.name}</p>}
                      {plans[c.id]?.status === 'complete' && <details className="mt-2 text-xs text-white/70 max-w-sm">
                        <summary className="cursor-pointer text-[#FFD700] font-bold">Yearly planning details</summary>
                        <div className="space-y-1 mt-2">
                          <p>Goal · {plans[c.id].goal || 'Not shared'}</p>
                          <p>Stage · {plans[c.id].stage || 'Not shared'}</p>
                          <p>Releases · {plans[c.id].cadence || 'Not shared'}</p>
                          <p>Annual range · {plans[c.id].budget || 'Not shared'}</p>
                          <p>Channels · {plans[c.id].channels.join(', ') || 'Not shared'}</p>
                          {suggestedQuarterlyRange(plans[c.id].budget) && <p>Equal quarterly planning range · {suggestedQuarterlyRange(plans[c.id].budget)} per quarter</p>}
                        </div>
                      </details>}
                    </td>
                    <td className="py-3 pr-4 text-white/60">{c.email}</td>
                    <td className="py-3 pr-4 text-white/60">{campaigns.filter(x => x.clientId === c.id).length}</td>
                    <td className="py-3 pr-4 text-white/40 text-xs">{c.lastLoginAt ? fmtDateTime(c.lastLoginAt) : 'Never'}</td>
                    <td className="py-3 text-right"><button className={btnGhost} onClick={() => reset(c)}><KeyRound size={12} /> New code</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
function Requests({ requests, reload }: { requests: CustomRequest[]; reload: () => Promise<void> }) {
  if (requests.length === 0) return <Card><p className="text-white/40 text-sm text-center py-10">No custom plan requests yet.</p></Card>;
  async function setStatus(id: number, status: string) { await patch(`/api/portal-admin/requests/${id}`, { status }).catch(() => {}); await reload(); }
  return (
    <div className="grid md:grid-cols-2 gap-4">
      {requests.map(r => (
        <Card key={r.id}>
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <p className="font-bold">{r.name}{r.company && <span className="text-white/40 font-normal"> · {r.company}</span>}</p>
              <a href={`mailto:${r.email}`} className="text-[#FFD700] text-xs hover:underline">{r.email}</a>
            </div>
            <select className={`${inputCls} w-32 h-8 text-xs`} value={r.status} onChange={e => setStatus(r.id, e.target.value)}>
              <option value="new">New</option><option value="contacted">Contacted</option><option value="closed">Closed</option>
            </select>
          </div>
          <p className="text-xs text-white/60"><span className="font-bold text-white">{r.budgetRange}</span>{r.timeline && ` · ${r.timeline}`}</p>
          {r.message && <p className="text-sm text-white/70 mt-3 whitespace-pre-line">{r.message}</p>}
          <p className="text-white/30 text-[11px] mt-3">{fmtDateTime(r.createdAt)}</p>
        </Card>
      ))}
    </div>
  );
}

interface DiscoveryRow { agency?: string | null; agencySourceUrl?: string | null; artist?: string; soundUrl?: string; soundVideoCount?: number; postUrl?: string; postViews?: number | null; handle: string; name: string; sourceUrl: string; bioExcerpt: string; businessEmail: string; foundAt: string; followers: number | null; status: string }
function CreatorDiscovery() {
  const [rows, setRows] = useState<DiscoveryRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { const data = await api<{ candidates: DiscoveryRow[] }>('/api/portal-admin/creator-discovery'); setRows(data.candidates); setError(''); }
    catch { setError('Could not load discovery results.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function review(handle: string, status: 'approved' | 'rejected') {
    setBusy(true);
    try { await patch('/api/portal-admin/creator-discovery', { handle, status, reviewed: status === 'approved' }); await load(); }
    catch { setError('Could not save review.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4"><h2 className="text-xl font-black">TikTok discovery</h2>
    <SoundNetworkReview />
    <p className="text-sm text-white/60">Search runs Mondays at 10 a.m. Eastern during daylight saving time, 9 a.m. otherwise. Check the profile and business bio before approving a listing.</p>
    {error && <p role="alert">{error} <button onClick={load} className={btnGhost}>Retry</button></p>}
    {rows?.length === 0 && <p className="text-white/60">No candidates yet. The weekly search requires Anthropic web search access.</p>}
    {rows?.map(r => <article key={r.handle} className="rounded-2xl border border-white/10 p-5 space-y-2">
      <h3 className="font-bold">{r.name} · @{r.handle}</h3><p className="text-xs text-white/60">{r.status} · Found {fmtDate(r.foundAt)} · Followers {r.followers ?? 'unknown'}</p>
      <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#FFD700] underline">Open TikTok profile</a>
      {r.artist && <p className="text-sm text-white/70">Artist sound · {r.artist} {r.soundVideoCount != null && `· ${r.soundVideoCount.toLocaleString()} sound videos`} {r.postViews != null && `· ${r.postViews.toLocaleString()} post views`}</p>}
      <div className="flex gap-4 text-sm text-[#FFD700] underline">{r.soundUrl && <a href={r.soundUrl} target="_blank" rel="noopener noreferrer">Open sound</a>}{r.postUrl && <a href={r.postUrl} target="_blank" rel="noopener noreferrer">Open top post</a>}</div>
      <p className="text-sm text-white/70">{r.bioExcerpt}</p><p className="text-sm">Business contact: <a className="underline" href={`mailto:${r.businessEmail}`}>{r.businessEmail}</a></p>
      {r.agency && <p className="text-sm">Agency / management: {r.agency} {r.agencySourceUrl && /^https:\/\//i.test(r.agencySourceUrl) && <a className="underline text-[#FFD700]" href={r.agencySourceUrl} target="_blank" rel="noopener noreferrer">Source</a>}</p>}
      <div className="flex gap-3"><button disabled={busy} className={btnGold} onClick={() => review(r.handle, 'approved')}>Approve after checking</button><button disabled={busy} className={btnGhost} onClick={() => review(r.handle, 'rejected')}>Reject</button></div>
    </article>)}
  </section>;
}

interface SoundNetworkRow {
  handle: string; name: string; profileUrl: string; sound: string; artist: string
  contact: string | null; followers: number | null; status: string
}
function SoundNetworkReview() {
  const [rows, setRows] = useState<SoundNetworkRow[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      const data = await api<{ creators: SoundNetworkRow[] }>('/api/portal-admin/tiktok-sound-network')
      setRows(data.creators); setError('')
    } catch { setError('Could not load sound-network contacts.') }
  }, [])
  useEffect(() => { void load() }, [load])
  return <section className="space-y-3">
    <h3 className="font-bold">Sound-grid network</h3>
    <p className="text-xs text-white/60">Contact details are visible to admins only. Pending profiles are excluded from the campaign catalog.</p>
    {error && <p role="alert">{error} <button className={btnGhost} onClick={load}>Retry</button></p>}
    <div className="grid gap-2 sm:grid-cols-2">{rows?.map(row => <article key={row.handle} className="rounded-xl border border-white/10 p-3 space-y-1">
      <a className="text-[#FFD700] underline text-sm" href={row.profileUrl} target="_blank" rel="noopener noreferrer">@{row.handle}</a>
      <p className="text-xs text-white/60">{row.artist} · {row.sound} · {row.status}</p>
      <p className="text-xs text-white/70">{row.followers?.toLocaleString() ?? 'Followers pending'} · {row.contact ?? 'Contact pending'}</p>
    </article>)}</div>
  </section>
}

function SoundCloudHosts() {
  const [links, setLinks] = useState<string[] | null>(null);
  const [analytics, setAnalytics] = useState<{ profileUrl: string; followers: number | null; following: number | null; trackPlays: number | null; sourceUrl: string; checkedAt: string; status: string }[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const data = await api<{ references: string[]; analytics: typeof analytics }>('/api/portal-admin/soundcloud-hosts'); setLinks(data.references); setAnalytics(data.analytics); setError(''); }
    catch { setError('Could not load host references.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return <section className="space-y-4"><h2 className="text-xl font-black">SoundCloud hosts</h2>
    <p className="text-sm text-white/60">Recommended references for underground and cloud rap. Check each host before adding to a campaign.</p>
    {error && <p role="alert">{error} <button onClick={load} className={btnGhost}>Retry</button></p>}
    <p className="text-xs text-white/55">Analytics refresh Mondays at 15:00 UTC when web search is available. Check source figures before verifying.</p>
    <ul className="grid sm:grid-cols-2 gap-2">{links?.map(url => {
      const row = analytics.find(a => a.profileUrl === url);
      return <li key={url} className="rounded-xl border border-white/10 p-3 space-y-2">
        <a className="text-sm text-[#FFD700] underline break-all" href={url} target="_blank" rel="noopener noreferrer">{url}</a>
        {row ? <><p className="text-xs text-white/70">Followers {row.followers?.toLocaleString() ?? 'unknown'} · Following {row.following?.toLocaleString() ?? 'unknown'} · Track plays {row.trackPlays?.toLocaleString() ?? 'unknown'}</p>
          <p className="text-xs text-white/50">{row.status} · {fmtDate(row.checkedAt)}</p>
          <a className="text-xs text-[#FFD700] underline" href={row.sourceUrl} target="_blank" rel="noopener noreferrer">Evidence source</a>
          {row.status === 'pending' && <button className={btnGhost} onClick={async () => { try { await patch('/api/portal-admin/soundcloud-hosts', { profileUrl: url, reviewed: true }); await load(); } catch { setError('Could not verify analytics.'); } }}>Mark verified after review</button>}
        </> : <p className="text-xs text-white/50">Analytics unverified</p>}
      </li>;
    })}</ul>
  </section>;
}
