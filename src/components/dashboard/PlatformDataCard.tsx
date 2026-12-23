"use client"

import { Button } from "@heroui/react"
import { useEffect, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Music2, Loader2, RefreshCw, Check, ExternalLink, AlertCircle } from "lucide-react"
import { platformRequest } from '../../lib/platformSync'
import { supabase } from "../../lib/supabaseClient"
import { STATS_REFRESHED_EVENT } from "../../lib/statsRefreshEvent"

export type PlatformId = 'spotify' | 'soundcloud' | 'youtube' | 'tiktok' | 'instagram'

interface PlatformMeta {
  label:      string
  accent:     string  // tailwind color suffix e.g. 'green-400'
  border:     string  // border color class
  bg:         string  // accent background
  urlField:   'spotify_url' | 'soundcloud_url' | 'youtube_url' | 'tiktok_url' | 'instagram_url'
  hint:       string
  placeholder:string
}

const META: Record<PlatformId, PlatformMeta> = {
  tiktok: { label: 'TikTok', accent: 'text-cyan-500', border: 'border-cyan-500/20', bg: 'bg-cyan-500/10 border-cyan-500/20', urlField: 'tiktok_url', hint: 'Paste your TikTok profile URL', placeholder: 'https://www.tiktok.com/@your-handle' },
  instagram: { label: 'Instagram', accent: 'text-pink-500', border: 'border-pink-500/20', bg: 'bg-pink-500/10 border-pink-500/20', urlField: 'instagram_url', hint: 'Paste your Instagram profile URL', placeholder: 'https://www.instagram.com/your-handle/' },
  spotify: {
    label: 'Spotify',
    accent: 'text-green-400',
    border: 'border-green-500/15',
    bg:     'bg-green-500/15 border-green-500/25',
    urlField: 'spotify_url',
    hint:     'Paste your Spotify artist URL',
    placeholder: 'https://open.spotify.com/artist/...',
  },
  soundcloud: {
    label: 'SoundCloud',
    accent: 'text-orange-400',
    border: 'border-orange-500/15',
    bg:     'bg-orange-500/15 border-orange-500/25',
    urlField: 'soundcloud_url',
    hint:     'Paste your SoundCloud profile URL',
    placeholder: 'https://soundcloud.com/your-handle',
  },
  youtube: {
    label: 'YouTube',
    accent: 'text-red-400',
    border: 'border-red-500/15',
    bg:     'bg-red-500/15 border-red-500/25',
    urlField: 'youtube_url',
    hint:     'Paste your YouTube channel URL',
    placeholder: 'https://youtube.com/@your-handle',
  },
}

interface Snapshot {
  profile_id:   string
  display_name: string | null
  stats:        Record<string, number | string | null>
  top_items:    Array<{ name: string; image?: string | null; subtitle?: string | null }> | null
  image_url:    string | null
  fetched_at:   string
}

function formatNum(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === '') return '—'
  const num = typeof n === 'string' ? parseFloat(n) : n
  if (!Number.isFinite(num)) return String(n)
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`
  if (num >= 1_000)     return `${(num / 1_000).toFixed(1)}K`
  return num.toLocaleString()
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000), h = Math.floor(diff / 3600000), d = Math.floor(diff / 86400000)
  if (m < 1)  return 'just now'
  if (m < 60) return `${m}m ago`
  if (h < 24) return `${h}h ago`
  return `${d}d ago`
}

interface StatTile {
  label: string
  value: number | string | null | undefined
}

function statTiles(platform: PlatformId, snap: Snapshot): StatTile[] {
  const s = snap.stats ?? {}
  switch (platform) {
    case 'tiktok':
    case 'instagram':
      return [{ label: 'Followers', value: s.followers }, { label: 'Views', value: s.views }, { label: 'Likes', value: s.likes }]
    case 'spotify':
      return [
        { label: 'Monthly Listeners', value: s.monthlyListeners as number | null },
      ]
    case 'soundcloud':
      return [
        { label: 'Followers', value: s.followers as number | null },
        { label: 'Plays',     value: s.plays     as number | null },
        { label: 'Tracks',    value: s.tracks    as number | null },
      ]
    case 'youtube':
      return [
        { label: 'Subscribers', value: s.subscribers as number | null },
        { label: 'Videos',      value: s.videos      as number | null },
      ]
  }
}

export function PlatformDataCard({ userId, platform }: { userId: string; platform: PlatformId }) {
  const meta = META[platform]
  const [url, setUrl]           = useState('')
  const [savedUrl, setSavedUrl] = useState('')
  const [latest, setLatest]     = useState<Snapshot | null>(null)
  const [loading, setLoading]   = useState(true)
  const [fetching, setFetching] = useState(false)
  const [error, setError]       = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [prefsRes, snapRes] = await Promise.all([
        supabase.from('artist_preferences').select(meta.urlField).eq('user_id', userId).maybeSingle(),
        supabase.from('platform_snapshots')
          .select('profile_id, display_name, stats, top_items, image_url, fetched_at')
          .eq('user_id', userId).eq('platform', platform)
          .order('fetched_at', { ascending: false }).limit(1).maybeSingle(),
      ])
      if (cancelled) return

      // If the column doesn't exist yet, surface that clearly so the user runs SQL
      if (prefsRes.error) {
        const msg = String(prefsRes.error.message ?? prefsRes.error)
        if (/column|does not exist|schema/i.test(msg)) {
          setError(`Schema missing — run the platform_snapshots SQL migration in Supabase to enable link binding.`)
        } else {
          console.warn(`[${platform}] prefs load error:`, msg)
        }
      }
      if (snapRes.error) {
        const msg = String(snapRes.error.message ?? snapRes.error)
        if (/relation|does not exist|table/i.test(msg)) {
          setError(`Schema missing — run the platform_snapshots SQL migration in Supabase to enable link binding.`)
        } else {
          console.warn(`[${platform}] snapshot load error:`, msg)
        }
      }

      const u = (prefsRes.data as Record<string, string> | null)?.[meta.urlField] ?? ''
      setSavedUrl(u)
      setUrl(u)
      setLatest((snapRes.data as Snapshot | null) ?? null)
      setLoading(false)
    })()
    return () => { cancelled = true }
  }, [userId, platform, meta.urlField])

  // Auto-refresh-on-login (stats-refresh.ts) writes fresh snapshots straight
  // to Supabase — re-pull ours when it announces a completed sync, so the
  // card updates live without a manual "Refresh" click or a page reload.
  useEffect(() => {
    function onStatsRefreshed() {
      supabase.from('platform_snapshots')
        .select('profile_id, display_name, stats, top_items, image_url, fetched_at')
        .eq('user_id', userId).eq('platform', platform)
        .order('fetched_at', { ascending: false }).limit(1).maybeSingle()
        .then(({ data }) => { if (data) setLatest(data as Snapshot) })
    }
    window.addEventListener(STATS_REFRESHED_EVENT, onStatsRefreshed)
    return () => window.removeEventListener(STATS_REFRESHED_EVENT, onStatsRefreshed)
  }, [userId, platform])

  async function syncNow(submitUrl: string) {
    setFetching(true)
    setError(null)
    try {
      const res = await platformRequest('platform-fetch', { userId, url: submitUrl, expectedPlatform: platform })
      if (!res.ok) throw new Error('Sign in required')
      const data = await res.json()
      if (!data.ok || !data.data) {
        setError(data.message ?? 'Could not fetch.')
      } else if (data.data.platform !== platform) {
        setError(`That looks like a ${data.data.platform} link, not ${meta.label}. Use the ${data.data.platform} card.`)
      } else {
        setSavedUrl(submitUrl)
        setLatest({
          profile_id:   data.data.profileId,
          display_name: data.data.displayName,
          stats:        data.data.stats,
          top_items:    data.data.topItems ?? [],
          image_url:    data.data.imageUrl,
          fetched_at:   new Date().toISOString(),
        })
        if (Array.isArray(data.warnings) && data.warnings.length) {
          setError(`Stored snapshot, but: ${data.warnings.join(' · ')}`)
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Network error — try again.')
    } finally {
      setFetching(false)
    }
  }

  if (loading) {
    return (
      <div id={platform} className={`bg-[var(--dash-card-alt)] border ${meta.border} rounded-3xl p-8 flex items-center justify-center`}>
        <Loader2 size={16} className={`${meta.accent} opacity-60 animate-spin`} />
      </div>
    )
  }

  const tiles = latest ? statTiles(platform, latest) : []

  return (
    <div id={platform} className={`bg-[var(--dash-card-alt)] border ${meta.border} rounded-3xl p-6 backdrop-blur-xl`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${meta.bg} ${meta.accent} shrink-0 border`}>
            <Music2 size={16} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className={`${meta.accent} text-[10px] font-black uppercase tracking-[0.3em]`}>{meta.label}</p>
              {savedUrl && (
                <span className="flex items-center gap-1 text-[8px] font-black uppercase tracking-widest text-green-400 bg-green-500/10 border border-green-500/20 px-1.5 py-0.5 rounded-full">
                  <Check size={8} strokeWidth={3} /> Linked
                </span>
              )}
            </div>
            <h3 className="text-[rgb(var(--dash-fg))] font-black text-base sm:text-lg tracking-tighter truncate">
              {latest?.display_name ?? (savedUrl ? 'Syncing…' : 'Not connected')}
            </h3>
          </div>
        </div>
        {savedUrl && (
          <button
            onClick={() => syncNow(savedUrl)}
            disabled={fetching}
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[rgba(var(--dash-fg),0.05)] border border-[rgba(var(--dash-fg),0.15)] text-[rgba(var(--dash-fg),0.6)] hover:text-[rgb(var(--dash-fg))] text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50 shrink-0"
          >
            {fetching ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
            {fetching ? 'Syncing' : 'Refresh'}
          </button>
        )}
      </div>

      {/* URL input */}
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="flex-1 flex items-center bg-[var(--dash-card)] border border-[var(--dash-border)] rounded-xl px-3 py-2.5 min-w-0">
          <ExternalLink size={12} className="text-[rgba(var(--dash-fg),0.46)] mr-2 shrink-0" />
          <input
            type="url"
            value={url}
            onChange={e => setUrl(e.target.value)}
            placeholder={meta.placeholder}
            className="flex-1 bg-transparent text-[rgb(var(--dash-fg))] text-xs font-medium placeholder:text-[rgba(var(--dash-fg),0.35)] outline-none min-w-0"
          />
        </div>
        <Button
          onPress={() => url.trim() && void syncNow(url.trim())}
          isDisabled={!url.trim() || fetching}
          variant="secondary"
          className={`shrink-0 font-black uppercase tracking-widest text-[10px] ${url.trim() ? meta.accent : ''}`}
        >
          {fetching ? <Loader2 size={11} className="animate-spin" /> : savedUrl === url ? <RefreshCw size={11} /> : <Check size={11} />}
          {fetching ? 'Fetching' : savedUrl === url && savedUrl ? 'Re-sync' : 'Sync'}
        </Button>
      </div>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="flex items-start gap-2 px-3 py-2 rounded-xl bg-red-500/8 border border-red-500/20 mb-3">
            <AlertCircle size={11} className="text-red-400 mt-0.5 shrink-0" />
            <p className="text-red-400 text-[11px] font-medium">{error}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats grid */}
      {latest && (
        <>
          <div className={`grid gap-2 ${tiles.length === 1 ? 'grid-cols-1' : tiles.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {tiles.map(t => (
              <div key={t.label} className="bg-[var(--dash-card-alt)] border border-[var(--dash-border)] rounded-xl p-3">
                <p className={`${meta.accent} text-[9px] font-black uppercase tracking-widest mb-1`}>{t.label}</p>
                <p className="text-[rgb(var(--dash-fg))] font-black text-xl tracking-tight">
                  {typeof t.value === 'string' ? t.value : formatNum(t.value as number | null)}
                </p>
              </div>
            ))}
          </div>



          {/* Top items (Spotify tracks etc.) */}
          {latest.top_items && latest.top_items.length > 0 && (
            <ul className="space-y-1 mt-3">
              {latest.top_items.slice(0, 5).map((t, i) => (
                <li key={i} className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--dash-card-alt)] border border-[var(--dash-border)]">
                  <div className="w-7 h-7 rounded bg-[rgba(var(--dash-fg),0.08)] flex items-center justify-center overflow-hidden shrink-0">
                    {t.image
                      ? <img src={t.image} alt="" className="w-full h-full object-cover" />
                      : <span className="text-[rgba(var(--dash-fg),0.5)] text-[9px] font-black">{i + 1}</span>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[rgb(var(--dash-fg))] text-xs font-medium truncate">{t.name}</p>
                    {t.subtitle && (
                      <p className={`text-[10px] font-bold mt-0.5 ${meta.accent}`}>{t.subtitle}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <p className="text-[rgba(var(--dash-fg),0.42)] text-[9px] font-bold uppercase tracking-widest text-right mt-3">
            Last synced {timeAgo(latest.fetched_at)}
          </p>
        </>
      )}

      {!latest && !savedUrl && (
        <p className="text-[rgba(var(--dash-fg),0.5)] text-[10px] font-medium text-center py-3">
          {meta.hint} — we pull public stats from the page.
        </p>
      )}
    </div>
  )
}
