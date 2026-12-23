import { useRef, useState, type FormEvent } from 'react'
import { ArrowUp, Check, ExternalLink, Sparkles, X } from 'lucide-react'
import { post, ApiError } from '../../lib/portalApi'
import { formatUSD } from '../../lib/portalShared'
import type { CampaignSuggestions } from '../../lib/campaignAssistant'
import type { CatalogData, DragPayload } from './CampaignCatalog'
import './campaignAssistant.css'

export function CampaignAssistant({ catalog, selectedKeys, onAdd }: {
  catalog: CatalogData | null
  selectedKeys: Set<string>
  onAdd: (item: DragPayload) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [prompt, setPrompt] = useState('')
  const [result, setResult] = useState<CampaignSuggestions | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function suggest(e: FormEvent) {
    e.preventDefault()
    if (!prompt.trim() || busy) return
    setBusy(true); setError(''); setResult(null)
    try {
      const data = await post<CampaignSuggestions>('/api/portal/campaign-suggestions', { prompt: prompt.trim() })
      setResult(data)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t load suggestions. Please try again.')
    } finally { setBusy(false) }
  }

  const rows = (result?.suggestions ?? []).flatMap(s => {
    const item = s.kind === 'influencer'
      ? catalog?.influencers.find(i => i.id === s.id)
      : catalog?.services.find(i => i.id === s.id)
    return item ? [{ ...s, item }] : []
  })
  const bundleTotal = rows.reduce((sum, r) => sum + ('startingPrice' in r.item ? r.item.startingPrice ?? 0 : 0), 0)

  return <>
    <button type="button" className="campaign-assistant-trigger" onClick={() => dialog.current?.showModal()} disabled={!catalog}>
      <span className="assistant-icon"><Sparkles size={18}/></span>
      <span><strong>Campaign assistant</strong><small>Describe your release to find suggestions</small></span>
      <span className="assistant-trigger-arrow" aria-hidden>↗</span>
    </button>
    <dialog ref={dialog} className="campaign-assistant-dialog" aria-labelledby="assistant-title">
      <div className="assistant-head">
        <span className="assistant-eyebrow"><Sparkles size={14}/> GrounduP assistant</span>
        <button type="button" className="assistant-close" onClick={() => dialog.current?.close()} aria-label="Close campaign assistant"><X size={20}/></button>
      </div>
      <h2 id="assistant-title">What are you promoting?</h2>
      <p className="assistant-description">Describe your sound, audience, budget or preferred platforms. We’ll suggest matches from the GrounduP catalog.</p>
      <form onSubmit={suggest}>
        <label htmlFor="assistant-prompt">Your brief</label>
        <div className="assistant-input">
          <textarea id="assistant-prompt" autoFocus maxLength={600} value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="Find TikTok creators under 50K followers to promote a rock song…"/>
          <button type="submit" disabled={!prompt.trim() || busy} aria-label="Generate suggestions"><ArrowUp size={20}/></button>
        </div>
      </form>
      {!result && !busy && <div className="assistant-examples">
        {['TikTok creators under 50K for a rock song', 'Promote my single with a $1,500 budget'].map(example =>
          <button type="button" key={example} onClick={() => setPrompt(example)}>{example}</button>)}
      </div>}
      {busy && <p role="status" className="assistant-description">Finding catalog matches…</p>}
      {error && <p role="alert" className="assistant-error">{error}</p>}
      {result && <section className="assistant-results" aria-live="polite">
        <h3>Suggested campaign</h3><p className="assistant-description">{result.summary}</p>
        {!rows.length && <p className="assistant-description">No catalog entries match these constraints. Try a broader brief.</p>}
        {rows.map(r => {
          const added = selectedKeys.has(`${r.kind}:${r.id}`)
          return <article className="assistant-result" key={`${r.kind}:${r.id}`}>
            <div><strong>{r.item.name}</strong>
              <p>{r.kind === 'influencer' && 'platform' in r.item
                ? `${r.item.platform} · ${r.item.metricsVerified === false || !r.item.followers ? 'Audience size unverified' : `${r.item.followers.toLocaleString()} followers`}`
                : 'Marketing bundle'}</p>
              <small>{r.reason}</small>
              {'profileUrl' in r.item && r.item.profileUrl && <a href={r.item.profileUrl} target="_blank" rel="noopener noreferrer">View profile <ExternalLink size={12}/></a>}
            </div>
            <button type="button" disabled={added} onClick={() => onAdd({ kind: r.kind, id: r.id })}>{added ? <><Check size={14}/> Added</> : '+ Add'}</button>
          </article>
        })}
        {bundleTotal > 0 && <p className="assistant-description">Suggested bundles start at {formatUSD(bundleTotal * 100)} combined. Creator pricing is quoted separately.</p>}
        <button type="button" className="assistant-done" onClick={() => dialog.current?.close()}>Return to campaign</button>
      </section>}
    </dialog>
  </>
}
