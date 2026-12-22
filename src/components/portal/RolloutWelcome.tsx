import { useEffect, useRef, useState } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { BUDGETS, CADENCES, CHANNELS, STAGES, type RolloutPlan } from '../../lib/rolloutPlan'
import { post } from '../../lib/portalApi'
import './rolloutWelcome.css'

const empty = { goal: '', stage: '', cadence: '', budget: '', channels: [] as string[] }

export function RolloutWelcome({ plan, onClose }: { plan: RolloutPlan | null; onClose: (plan: RolloutPlan | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [form, setForm] = useState(plan?.status === 'complete' ? plan : empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => { el?.close() }
  }, [])

  async function save(skip: boolean) {
    if (skip && plan?.status === 'complete') { onClose(plan); return }
    setBusy(true); setError('')
    try {
      const body = skip ? { ...empty, status: 'skipped' } : { ...form, status: 'complete' }
      const result = await post<{ plan: RolloutPlan }>('/api/portal/rollout-plan', body)
      onClose(result.plan)
    } catch { setError('We couldn’t save your answers. Please try again.') }
    finally { setBusy(false) }
  }

  return (
    <dialog ref={dialog} className="rollout-dialog" aria-labelledby="rollout-title" onCancel={e => { e.preventDefault(); if (!busy) void save(true) }}>
      <div className="rollout-content">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[#FFD700] text-[10px] font-black uppercase tracking-[.2em]">Welcome to GrounduP</p>
            <h2 id="rollout-title" className="text-2xl sm:text-3xl font-black tracking-tight mt-1">Plan your year</h2>
          </div>
          <button type="button" disabled={busy} onClick={() => void save(true)} aria-label="Close questionnaire" className="h-11 w-11 shrink-0 rounded-full border border-white/15 grid place-items-center text-white/70"><X size={18} /></button>
        </div>
        <p className="text-white/70 text-sm mt-2">A few details help us shape your rollout around your goals.</p>
        <form onSubmit={e => { e.preventDefault(); void save(false) }} className="mt-5 space-y-4">
          <label className="rollout-label">What are you working toward?
            <input value={form.goal} onChange={e => setForm(f => ({ ...f, goal: e.target.value }))} maxLength={500} placeholder="e.g. Grow listeners for my next EP" />
          </label>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="rollout-label">Where are you now?
              <select value={form.stage} onChange={e => setForm(f => ({ ...f, stage: e.target.value }))}><option value="">Select a stage</option>{STAGES.map(x => <option key={x}>{x}</option>)}</select>
            </label>
            <label className="rollout-label">Release plans this year
              <select value={form.cadence} onChange={e => setForm(f => ({ ...f, cadence: e.target.value }))}><option value="">Select a cadence</option>{CADENCES.map(x => <option key={x}>{x}</option>)}</select>
            </label>
          </div>
          <label className="rollout-label">Comfortable annual planning range (optional)
            <select value={form.budget} onChange={e => setForm(f => ({ ...f, budget: e.target.value }))}><option value="">Prefer not to say</option>{BUDGETS.map(x => <option key={x}>{x}</option>)}</select>
          </label>
          <p className="text-white/60 text-xs leading-relaxed">This helps us space campaigns across the year and suggest coverage that fits your comfort level. Your range is optional and creates no spending commitment.</p>
          <fieldset>
            <legend className="text-sm font-bold mb-2">Channels you’re interested in</legend>
            <div className="flex flex-wrap gap-2">{CHANNELS.map(c => {
              const selected = form.channels.includes(c)
              return <button key={c} type="button" aria-pressed={selected} onClick={() => setForm(f => ({ ...f, channels: selected ? f.channels.filter(x => x !== c) : [...f.channels, c] }))} className={`min-h-10 px-3 rounded-full border text-xs font-bold ${selected ? 'border-[#FFD700] bg-[#FFD700]/15 text-[#FFD700]' : 'border-white/15 text-white/65'}`}>{c}</button>
            })}</div>
          </fieldset>
          {error && <p role="alert" className="text-red-300 text-sm">{error}</p>}
          <div className="flex gap-3 items-center pt-1">
            <button disabled={busy} type="submit" className="min-h-12 flex-1 rounded-full bg-[#FFD700] text-black font-black text-sm flex items-center justify-center gap-2">{busy ? 'Saving…' : 'Save planning details'} <ArrowRight size={15} /></button>
            <button disabled={busy} type="button" onClick={() => void save(true)} className="min-h-12 px-3 text-white/65 text-sm font-bold">{plan?.status === 'complete' ? 'Cancel' : 'Skip'}</button>
          </div>
        </form>
      </div>
    </dialog>
  )
}
