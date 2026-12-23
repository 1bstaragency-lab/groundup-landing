import { Link } from 'react-router-dom'
import { ArrowUpRight, BarChart2, Camera, Music2, Play, Radio, Users } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { usePlatformStats, formatStat } from '../../hooks/usePlatformStats'
import { INK, DIM, FAINT, CARD } from '../../lib/dashboard-theme'
import { NumberTicker } from '@/components/ui/number-ticker'
import { Status, StatusIndicator, StatusLabel } from '@/components/ui/status'
import { GOLDD } from '../../lib/brand-tokens'

const platforms = [
  { id: 'spotify', name: 'Spotify', icon: Music2, color: '#1DB954', metrics: [['monthlyListeners', 'Monthly listeners'], ['followers', 'Followers']] },
  { id: 'instagram', name: 'Instagram', icon: Camera, color: '#C65386', metrics: [['followers', 'Followers'], ['views', 'Views']] },
  { id: 'tiktok', name: 'TikTok', icon: Play, color: '#29B8BE', metrics: [['followers', 'Followers'], ['views', 'Views']] },
  { id: 'youtube', name: 'YouTube', icon: BarChart2, color: '#E03C31', metrics: [['subscribers', 'Subscribers'], ['videos', 'Videos']] },
  { id: 'soundcloud', name: 'SoundCloud', icon: Radio, color: '#F47721', metrics: [['followers', 'Followers'], ['plays', 'Plays']] },
] as const

function metricValue(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return formatStat(value)
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value.replace(/,/g, '')))) {
    return formatStat(Number(value.replace(/,/g, '')))
  }
  return '—'
}

export function ArtistOverview() {
  const { user, profile } = useAuth()
  const stats = usePlatformStats(user?.id)
  const name = profile?.artist_name ?? user?.artistName
  const displayName = name && !name.includes('@') ? name : 'Artist'
  const connected = platforms.filter(p => stats.snapshots[p.id]).length
  const headline = [
    { label: 'Spotify listeners', value: stats.monthlyListeners },
    { label: 'Spotify followers', value: stats.spotifyFollowers },
    { label: 'YouTube subscribers', value: stats.ytSubscribers },
    { label: 'SoundCloud followers', value: stats.scFollowers },
  ]
  return <div className="space-y-6 lg:space-y-8">
    <header>
      <p className="text-[10px] font-black uppercase tracking-[0.25em] mb-2" style={{ color: GOLDD }}>Artist OS</p>
      <h1 className="text-3xl lg:text-5xl font-black uppercase tracking-tighter" style={{ color: INK }}>Welcome, {displayName}</h1>
      <p className="text-sm mt-2" style={{ color: DIM }}>Your artist analytics across connected platforms.</p>
    </header>
    <section aria-label="Artist highlights" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {headline.map(item => <div key={item.label} className="rounded-2xl p-4 sm:p-5 min-w-0" style={{ background: CARD, border: `1px solid ${FAINT}` }}>
        <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: DIM }}>{item.label}</p>
        <p className="text-2xl sm:text-3xl font-black mt-2" style={{ color: INK }}>{stats.loading || item.value === null ? '—' : <NumberTicker value={item.value} className="text-inherit tracking-tight" aria-label={formatStat(item.value)} />}</p>
      </div>)}
    </section>
    <section className="space-y-3" aria-label="Platform analytics">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-black uppercase tracking-tight" style={{ color: INK }}>Platform performance</h2>
          <p className="text-xs mt-1" style={{ color: DIM }}><Users size={12} className="inline mr-1" />{stats.loading ? 'Loading platforms' : `${connected} platforms with data`}</p></div>
        <Link to="/dashboard/analytics" className="inline-flex items-center gap-1 text-xs font-bold underline underline-offset-4" style={{ color: GOLDD }}>Manage connections <ArrowUpRight size={14} /></Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {platforms.map(p => {
          const snapshot = stats.snapshots[p.id]
          const Icon = p.icon
          return <article key={p.id} className="rounded-2xl p-5 space-y-4" style={{ background: CARD, border: `1px solid ${FAINT}` }}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-black flex items-center gap-2" style={{ color: INK }}><Icon size={18} style={{ color: p.color }} />{p.name}</h3>
              {stats.loading ? <span className="text-xs" style={{ color: DIM }}>Loading</span> :
                <Status status={snapshot ? 'online' : 'offline'} style={{ color: DIM }}>
                  <StatusIndicator /><StatusLabel>{snapshot ? 'Data available' : 'No data'}</StatusLabel>
                </Status>}
            </div>
            {snapshot ? <>
              <div className="grid grid-cols-2 gap-3">{p.metrics.map(([key, label]) => <div key={key}>
                <p className="text-xs" style={{ color: DIM }}>{label}</p>
                <p className="text-xl font-black" style={{ color: INK }}>{metricValue(snapshot.stats?.[key])}</p>
              </div>)}</div>
              <p className="text-xs" style={{ color: DIM }}>Updated {new Date(snapshot.fetched_at).toLocaleString()}</p>
            </> : <p className="text-sm" style={{ color: DIM }}><Link to={`/dashboard/analytics#${p.id}`} className="font-bold underline underline-offset-4" style={{ color: GOLDD }}>Connect {p.name}</Link></p>}
          </article>
        })}
      </div>
    </section>
  </div>
}
