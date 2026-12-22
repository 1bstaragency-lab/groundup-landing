import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Scissors, Upload } from 'lucide-react'
import './soundTrim.css'

export type SoundClip = { start: number; end: number; name: string }
const stamp = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}.${Math.floor((n % 1) * 10)}`

export function SoundTrim({ value, onChange }: { value: SoundClip | null; onChange: (clip: SoundClip | null) => void }) {
  const audio = useRef<HTMLAudioElement>(null)
  const urlRef = useRef<string | null>(null)
  const [url, setUrl] = useState('')
  const [duration, setDuration] = useState(0)
  const [bars, setBars] = useState<number[]>([])
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const generation = useRef(0)
  const dragging = useRef<'start' | 'end' | null>(null)
  useEffect(() => () => { generation.current++; if (urlRef.current) URL.revokeObjectURL(urlRef.current) }, [])

  async function load(file?: File) {
    if (!file) return
    if (!file.type.startsWith('audio/') || file.size > 50 * 1024 * 1024) {
      setError('Choose an audio file smaller than 50 MB.'); return
    }
    const id = ++generation.current
    setError(''); audio.current?.pause()
    const context = new AudioContext()
    try {
      const decoded = await context.decodeAudioData(await file.arrayBuffer())
      if (id !== generation.current) return
      if (!Number.isFinite(decoded.duration) || decoded.duration < 1 || decoded.duration > 600) throw new Error('duration')
      const samples = decoded.getChannelData(0)
      const count = 100
      const peaks = Array.from({ length: count }, (_, i) => {
        const from = Math.floor(i * samples.length / count), to = Math.floor((i + 1) * samples.length / count)
        let peak = 0
        for (let j = from; j < to; j += Math.max(1, Math.floor((to - from) / 300))) peak = Math.max(peak, Math.abs(samples[j]))
        return peak
      })
      const max = Math.max(...peaks, 0.01)
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      const next = URL.createObjectURL(file); urlRef.current = next
      setUrl(next); setDuration(decoded.duration); setBars(peaks.map(p => p / max))
      onChange({ name: file.name.slice(0, 150), start: 0, end: Math.min(15, Math.floor(decoded.duration * 10) / 10) })
    } catch { if (id === generation.current) setError('This audio could not be decoded. Use a supported file under 10 minutes.') }
    finally { await context.close() }
  }
  function update(start: number, end: number) {
    audio.current?.pause()
    if (value) onChange({ ...value, start, end })
  }
  async function toggle() {
    const el = audio.current
    if (!el || !value) return
    if (playing) { el.pause(); return }
    el.currentTime = value.start
    try { await el.play() } catch { setError('Audio playback is unavailable in this browser.') }
  }
  return (
    <section className="sound-trim" aria-label="TikTok sound selection">
      <div className="flex items-center justify-between gap-3">
        <div><p className="trim-eyebrow"><Scissors size={13} /> TikTok sound</p><h3 className="font-black text-lg">Choose your excerpt</h3></div>
        <label className="trim-upload"><Upload size={15} /> {url ? 'Replace' : 'Load audio'}<input type="file" accept="audio/*" className="sr-only" onChange={e => { void load(e.target.files?.[0]); e.target.value = '' }} /></label>
      </div>
      <p className="text-white/60 text-xs mt-2">Load your audio to preview an excerpt. Only the filename and time range are saved with the campaign.</p>
      {url && value && <>
        <div className="trim-player">
          <div className="flex items-center gap-3 text-xs font-bold">
            <button type="button" onClick={() => void toggle()} aria-label={playing ? 'Pause excerpt' : 'Play excerpt'} className="trim-play">{playing ? <Pause size={15} /> : <Play size={15} />}</button>
            <span>{stamp(value.start)} → {stamp(value.end)}</span><span className="ml-auto text-[#a9d5ff]">{(value.end - value.start).toFixed(1)}s</span>
          </div>
          <div className="trim-ticks" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <span key={i}>{stamp(duration * i / 4).split('.')[0]}</span>)}</div>
          <div className="trim-wave" aria-hidden="true"
            onPointerDown={e => {
              const rect = e.currentTarget.getBoundingClientRect()
              const t = Math.max(0, Math.min(duration, (e.clientX - rect.left) / rect.width * duration))
              dragging.current = Math.abs(t - value.start) <= Math.abs(t - value.end) ? 'start' : 'end'
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={e => {
              if (!dragging.current) return
              const rect = e.currentTarget.getBoundingClientRect()
              const t = Math.round(Math.max(0, Math.min(duration, (e.clientX - rect.left) / rect.width * duration)) * 10) / 10
              if (dragging.current === 'start') update(Math.min(t, Math.max(0, value.end - 0.5)), value.end)
              else update(value.start, Math.max(value.start + 0.5, Math.min(Math.floor(duration * 10) / 10, t)))
            }}
            onPointerUp={() => { dragging.current = null }}
            onPointerCancel={() => { dragging.current = null }}
            onLostPointerCapture={() => { dragging.current = null }}>
            <div className="trim-window" style={{ left: `${value.start / duration * 100}%`, width: `${(value.end - value.start) / duration * 100}%` }} />
            {bars.map((b, i) => <span key={i} className={i / bars.length * duration >= value.start && i / bars.length * duration <= value.end ? 'trim-on' : ''} style={{ height: `${8 + b * 65}%` }} />)}
          </div>
          <label className="trim-slider">Start <input aria-label="Excerpt start" type="range" min="0" max={Math.max(0, value.end - 0.5)} step=".1" value={value.start} onChange={e => update(Number(e.target.value), value.end)} /></label>
          <label className="trim-slider">End <input aria-label="Excerpt end" type="range" min={Math.min(duration, value.start + 0.5)} max={Math.floor(duration * 10) / 10} step=".1" value={value.end} onChange={e => update(value.start, Number(e.target.value))} /></label>
          <audio ref={audio} src={url} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={() => { if (audio.current && audio.current.currentTime >= value.end) audio.current.pause() }} />
        </div>
        <button type="button" className="text-xs text-white/60 underline mt-3" onClick={() => { audio.current?.pause(); if (urlRef.current) URL.revokeObjectURL(urlRef.current); urlRef.current = null; setUrl(''); setBars([]); onChange(null) }}>Clear excerpt</button>
      </>}
      {!url && value && <p className="text-[#a9d5ff] text-xs mt-2">{value.name} · {stamp(value.start)}–{stamp(value.end)}</p>}
      {error && <p role="alert" className="text-red-300 text-xs mt-2">{error}</p>}
    </section>
  )
}
