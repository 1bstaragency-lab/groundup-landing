import { Check, CircleCheck, Clock, CreditCard, ExternalLink, Flag, Sparkles, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { CAMPAIGN_STAGES, STATUS_LABEL, type CampaignStatus } from '../../lib/portalShared';
import { fmtDateTime, type CampaignUpdate } from '../../lib/portalApi';

const GOLD = '#FFD700';

export function StatusPill({ status }: { status: CampaignStatus }) {
  const tone =
    status === 'awaiting_payment' ? { c: '#FBBF24', bg: 'rgba(251,191,36,0.12)' } :
    status === 'completed' ? { c: '#60A5FA', bg: 'rgba(96,165,250,0.12)' } :
    status === 'cancelled' ? { c: '#9CA3AF', bg: 'rgba(156,163,175,0.12)' } :
    status === 'submitted' ? { c: '#D1D5DB', bg: 'rgba(209,213,219,0.1)' } :
    { c: '#34D399', bg: 'rgba(52,211,153,0.12)' };
  const live = status === 'live';
  return (
    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest whitespace-nowrap" style={{ color: tone.c, background: tone.bg }}>
      <span className="relative flex h-1.5 w-1.5">
        {live && <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ background: tone.c }} />}
        <span className="relative inline-flex rounded-full h-1.5 w-1.5" style={{ background: tone.c }} />
      </span>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

/** Horizontal progress through the campaign pipeline. */
export function StageTracker({ status }: { status: CampaignStatus }) {
  const current = CAMPAIGN_STAGES.findIndex(s => s.id === status);
  if (status === 'cancelled') {
    return <p className="text-white/40 text-xs">This campaign was cancelled.</p>;
  }
  return (
    <div>
      <ol className="flex items-center gap-1.5" aria-label="Campaign progress">
        {CAMPAIGN_STAGES.map((s, i) => {
          const done = i < current || status === 'completed';
          const active = i === current && status !== 'completed';
          return (
            <li key={s.id} className="flex-1 min-w-0" title={s.label}>
              <div
                className="h-1.5 rounded-full transition-colors"
                style={{ background: done ? GOLD : active ? 'rgba(255,215,0,0.45)' : 'rgba(255,255,255,0.08)' }}
              />
              <p className={`hidden md:block mt-2 text-[9px] font-black uppercase tracking-wider truncate ${active ? 'text-[#FFD700]' : done ? 'text-white/60' : 'text-white/25'}`}>
                {s.label}
              </p>
            </li>
          );
        })}
      </ol>
      <p className="md:hidden mt-2 text-[10px] font-black uppercase tracking-wider text-[#FFD700]">
        Step {Math.max(current, 0) + 1} of {CAMPAIGN_STAGES.length}: {CAMPAIGN_STAGES[Math.max(current, 0)].label}
      </p>
      <p className="text-white/40 text-xs mt-2">{CAMPAIGN_STAGES[Math.max(current, 0)]?.blurb}</p>
    </div>
  );
}

function iconFor(kind: string): ReactNode {
  if (kind === 'milestone') return <Flag size={13} />;
  if (kind === 'stage') return <CircleCheck size={13} />;
  if (kind === 'system') return <Clock size={13} />;
  return <Sparkles size={13} />;
}

export function UpdatesTimeline({ updates, renderActions }: { updates: CampaignUpdate[]; renderActions?: (u: CampaignUpdate) => ReactNode }) {
  if (updates.length === 0) {
    return <p className="text-white/30 text-xs py-4">No updates yet.</p>;
  }
  return (
    <ol className="relative border-l border-white/10 ml-3 space-y-6">
      {updates.map(u => (
        <li key={u.id} className="pl-6 relative">
          <span
            className="absolute -left-3 top-0 w-6 h-6 rounded-full flex items-center justify-center border"
            style={u.kind === 'update' || u.kind === 'milestone'
              ? { background: 'rgba(255,215,0,0.12)', borderColor: 'rgba(255,215,0,0.35)', color: GOLD }
              : { background: '#111', borderColor: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.5)' }}
          >
            {iconFor(u.kind)}
          </span>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-bold text-sm text-white">{u.title}</p>
            <div className="flex items-center gap-3">
              <time className="text-white/30 text-[11px]">{fmtDateTime(u.createdAt)}</time>
              {renderActions?.(u)}
            </div>
          </div>
          {u.body && <p className="text-white/60 text-sm mt-1 whitespace-pre-line leading-relaxed">{u.body}</p>}
          {(u.metricValue || u.link) && (
            <div className="flex flex-wrap items-center gap-2 mt-3">
              {u.metricValue && (
                <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10">
                  <TrendingUp size={12} className="text-[#34D399]" />
                  <span className="font-black text-sm">{u.metricValue}</span>
                  {u.metricLabel && <span className="text-white/40 text-[11px]">{u.metricLabel}</span>}
                </span>
              )}
              {u.link && (
                <a href={u.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#FFD700] hover:underline">
                  View <ExternalLink size={11} />
                </a>
              )}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

export function InvoiceBanner({ invoiceUrl, invoiceNumber, amount, status }: { invoiceUrl: string | null; invoiceNumber: string | null; amount: string; status: CampaignStatus }) {
  if (status === 'awaiting_payment' && invoiceUrl) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl border border-[#FFD700]/30 bg-[#FFD700]/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FFD700]/15 flex items-center justify-center text-[#FFD700]"><CreditCard size={16} /></div>
          <div>
            <p className="font-bold text-sm">Invoice {invoiceNumber ?? ''} · {amount}</p>
            <p className="text-white/50 text-xs">Your campaign starts as soon as payment is received.</p>
          </div>
        </div>
        <a href={invoiceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#FFD700] text-black text-[11px] font-black uppercase tracking-widest">
          Pay invoice <ExternalLink size={12} />
        </a>
      </div>
    );
  }
  if (status === 'submitted' && !invoiceUrl) {
    return (
      <div className="p-4 rounded-2xl border border-white/10 bg-white/[0.03] text-white/60 text-sm">
        We’re preparing your invoice. It will appear here shortly.
      </div>
    );
  }
  if (invoiceUrl) {
    return (
      <a href={invoiceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-xs text-white/50 hover:text-white">
        <Check size={13} className="text-[#34D399]" /> Paid · Invoice {invoiceNumber ?? ''} <ExternalLink size={11} />
      </a>
    );
  }
  return null;
}
