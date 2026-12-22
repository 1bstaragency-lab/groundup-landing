import { useEffect, useRef, useState } from 'react'
import { motion, MotionConfig, useReducedMotion } from 'motion/react'
import CircularText from '../components/studio/CircularText'
import { ChannelArtwork } from '../components/studio/ChannelArtwork'
import { ArrowRight, AudioLines, Check, Layers3, ListOrdered, Plus, SlidersHorizontal, X } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/studio/ui/tabs'
import { Button } from '../components/ui/button'
import SpotlightCard from '../components/studio/SpotlightCard'
import { SoundTrim, type SoundClip } from '../components/studio/SoundTrim'
import { CATALOG_SECTIONS, MARKETING_SERVICES, formatUSD, type CatalogSection } from '../lib/portalShared'
import './studioPreview.css'

type View = 'compose' | 'sequence' | 'review'
const views: { id: View; label: string; icon: typeof Layers3 }[] = [
  { id: 'compose', label: 'Compose', icon: Layers3 },
  { id: 'sequence', label: 'Sequence', icon: ListOrdered },
  { id: 'review', label: 'Review', icon: SlidersHorizontal },
]

function RecordArtwork({ animate }: { animate: boolean }) {
  const ring = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ring.current
    if (!el) return
    const resize = () => el.style.setProperty('--ring-scale', String(el.clientWidth / 144))
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return (
    <div className="studio-record-wrap">
    <svg className="studio-record" viewBox="0 0 300 300" aria-hidden="true">
      <defs>
        <radialGradient id="record-base"><stop stopColor="#3b3a34"/><stop offset=".5" stopColor="#191a18"/><stop offset="1" stopColor="#090a09"/></radialGradient>
        <linearGradient id="record-shine" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#d4d0b8" stopOpacity=".4"/><stop offset=".45" stopColor="#888778" stopOpacity=".05"/><stop offset="1" stopColor="#c2b99b" stopOpacity=".25"/></linearGradient>
        <clipPath id="record-clip"><circle cx="150" cy="150" r="143"/></clipPath>
      </defs>
      <circle cx="150" cy="150" r="144" fill="url(#record-base)" stroke="#5f5b4a"/>
      {Array.from({ length: 56 }, (_, i) => <circle key={i} cx="150" cy="150" r={43 + i * 1.78} fill="none" stroke="#858274" strokeOpacity={i % 3 === 0 ? '.33' : '.16'} strokeWidth=".7"/>)}
      <g clipPath="url(#record-clip)" className="record-reflection">
        <path d="M150 150 L8 40 L65 0 Z M150 150 L292 260 L235 300 Z" fill="url(#record-shine)"/>
      </g>
      <circle cx="150" cy="150" r="39" fill="#e5ba27"/>
      <circle cx="150" cy="150" r="33" fill="none" stroke="#433909" strokeOpacity=".55"/>
      <image href="/gu-icon.png" x="125" y="133" width="50" height="32"/>
      <circle cx="150" cy="150" r="3" fill="#191911"/>
    </svg>
    <div ref={ring} className="studio-record-ring" aria-hidden="true">
      <div className="studio-record-ring-inner"><CircularText text="GROUNDUP • RELEASE STUDIO • " size={144} fontSize={9} fontWeight={800} color="#e5ba27" spinDuration={animate ? 35 : 0} onHover="slowDown" /></div>
    </div>
    </div>
  )
}

export default function StudioPreview() {
  const [view, setView] = useState<View>('compose')
  const [selected, setSelected] = useState<string[]>([])
  const [budget, setBudget] = useState(2500)
  const [clip, setClip] = useState<SoundClip | null>(null)
  const [title, setTitle] = useState('')
  const [channel, setChannel] = useState<CatalogSection | 'all'>('all')
  const systemReduced = useReducedMotion()
  const [motionOff, setMotionOff] = useState(() => {
    try { return localStorage.getItem('groundup-studio-motion') === 'off' } catch { return false }
  })
  const animate = !motionOff && !systemReduced
  function toggleMotion() {
    const next = !motionOff
    setMotionOff(next)
    try { localStorage.setItem('groundup-studio-motion', next ? 'off' : 'on') } catch { /* session preference */ }
  }
  const items = selected.flatMap(id => MARKETING_SERVICES.filter(s => s.id === id))
  const tiktok = items.some(s => s.section === 'tiktok')
  function toggle(id: string) { setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]) }
  function move(index: number, delta: number) {
    setSelected(s => { const next = [...s]; const dest = index + delta; if (dest < 0 || dest >= next.length) return s; [next[index], next[dest]] = [next[dest], next[index]]; return next })
  }
  return (
    <MotionConfig reducedMotion={animate ? "user" : "always"}><Tabs data-motion={animate ? "on" : "off"} value={view} onValueChange={v => { if (v === 'compose' || v === 'sequence' || v === 'review') setView(v) }} className="studio-preview">
      <aside className="studio-sidebar">
        <a href="/" className="studio-brand"><img src="/gu-icon.png" alt="" /><span>GrounduP<small>STUDIO</small></span></a>
        <div className="studio-side-label">Workspace</div>
        <TabsList aria-label="Studio sections" className="studio-nav" variant="line">{views.map(({ id, label, icon: Icon }, index) => (
          <TabsTrigger key={id} value={id}>
            {view === id && <motion.span className="studio-active-indicator" layoutId="studio-active-tab" transition={{ type: 'spring', stiffness: 380, damping: 32 }} aria-hidden="true" />}
            <Icon size={17}/><span>{label}</span><small>0{index + 1}</small>
          </TabsTrigger>
        ))}</TabsList>
        <a className="studio-back" href="/portal">Back to dashboard <ArrowRight size={14}/></a>
      </aside>
      <main className="studio-main">
        <header className="studio-top"><span>GrounduP Studio <b>/</b> Campaign workspace</span>
          <div className="studio-top-actions">
            <button className="studio-motion-toggle" aria-label="Reduce Studio motion" aria-pressed={!animate} onClick={toggleMotion} disabled={Boolean(systemReduced)}>{systemReduced ? 'Motion reduced' : motionOff ? 'Motion off' : 'Motion on'}</button>
            <span className="studio-preview-tag"><i/> Design preview</span>
          </div>
        </header>
        <div className="studio-body">
          <section className="studio-hero">
            <div className="studio-hero-text"><p className="studio-kicker"><span/> Release workspace</p><h1>Campaign<br/><em>Studio.</em></h1><p>Shape the sound, select your channels, and sequence your release.</p></div>
            <div className="studio-art"><RecordArtwork animate={animate}/><span>GUP / 33⅓ RPM</span></div>
          </section>
          <TabsContent value="compose"><section>
            <div className="studio-section-head"><div><p className="studio-kicker">01 / Library</p><h2>Choose your channels</h2></div><AudioLines size={22}/></div>
            <div className="studio-filters" role="group" aria-label="Filter marketing channels">
              <button aria-pressed={channel === 'all'} onClick={() => setChannel('all')}>All channels</button>
              {CATALOG_SECTIONS.map(c => <button key={c.id} aria-pressed={channel === c.id} onClick={() => setChannel(c.id)}>{c.label.replace(/ influencers$/i, '')}</button>)}
            </div>
            <div className="studio-library">{MARKETING_SERVICES.filter(s => channel === 'all' || s.section === channel).map((s, index) => {
              const active = selected.includes(s.id)
              const content = <>
                <div className="studio-bundle-top"><span className="studio-index">{String(index + 1).padStart(2, '0')}</span><span className="studio-channel">{s.section}</span></div>
                <ChannelArtwork channel={s.section}/>
                <h3>{s.name}</h3><p>{s.description}</p>
                <div className="studio-bundle-foot"><span>{s.startingPrice ? `From ${formatUSD(s.startingPrice * 100)}` : 'Request pricing'}</span><Button className="studio-add" variant="outline" onClick={() => toggle(s.id)} aria-pressed={active}>{active ? <Check size={15}/> : <Plus size={15}/>} {active ? 'Added' : 'Add'}</Button></div>
              </>
              return animate
                ? <SpotlightCard key={s.id} className="studio-bundle" spotlightColor="#e5ba27" intensity={0.35} ambient={false} flare={false}>{content}</SpotlightCard>
                : <div key={s.id} className="studio-bundle">{content}</div>
            })}</div>
            {!MARKETING_SERVICES.some(s => channel === 'all' || s.section === channel) && <p className="studio-empty">No bundles in this channel yet. Choose All channels to explore the library.</p>}
          </section></TabsContent>
          <TabsContent value="sequence"><section>
            <div className="studio-section-head"><div><p className="studio-kicker">02 / Timeline</p><h2>Sequence your rollout</h2></div></div>
            {items.length === 0 && <p className="studio-empty">Add a channel in Compose to start your sequence.</p>}
            {items.map((s, i) => <div className="studio-sequence" key={s.id}><span className="studio-index">0{i + 1}</span><strong>{s.name}</strong><button disabled={i === 0} onClick={() => move(i, -1)}>Earlier</button><button disabled={i === items.length - 1} onClick={() => move(i, 1)}>Later</button></div>)}
            {tiktok && <SoundTrim value={clip} onChange={setClip}/>}
          </section></TabsContent>
          <TabsContent value="review"><section>
            <div className="studio-section-head"><div><p className="studio-kicker">03 / Review</p><h2>Campaign brief</h2></div></div>
            <label className="studio-field">Campaign name<input value={title} onChange={e => setTitle(e.target.value)} placeholder="Name your release"/></label>
            <label className="studio-field">Planning budget <strong>{formatUSD(budget * 100)}</strong><input type="range" min="350" max="10000" step="50" value={budget} onChange={e => setBudget(Number(e.target.value))}/></label>
            {items.map(s => <div className="studio-sequence" key={s.id}><strong>{s.name}</strong><button aria-label={`Remove ${s.name}`} onClick={() => toggle(s.id)}><X size={16}/></button></div>)}
            {clip && tiktok && <p className="studio-empty">Sound · {clip.name} · {clip.start.toFixed(1)}–{clip.end.toFixed(1)}s</p>}
            <p className="studio-empty">Design preview only. Campaigns and audio are not submitted here.</p>
            <a className="studio-link" href="/portal">Open live campaign builder <ArrowRight size={15}/></a>
          </section></TabsContent>
        </div>
      </main>
      <div className="studio-dock"><span aria-live="polite">{selected.length} selected</span><button onClick={() => setView(view === 'compose' ? 'sequence' : view === 'sequence' ? 'review' : 'compose')}>{view === 'compose' ? 'Sequence' : view === 'sequence' ? 'Review' : 'Compose'} <ArrowRight size={16}/></button></div>
    </Tabs></MotionConfig>
  )
}
