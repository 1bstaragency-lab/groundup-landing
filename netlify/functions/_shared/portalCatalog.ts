/** The portal uses the same roster and service definitions as the existing build.
 * Keep this module server-side: client responses intentionally omit contacts.
 */
import { INFLUENCERS } from '../../../src/data/influencers'
import { MARKETING_SERVICES, sectionForCreator } from '../../../src/lib/portalShared'
import type { CatalogInfluencer } from '../../../src/lib/portalApi'
import { SOUNDCLOUD_HOST_REFERENCES } from './soundcloudHosts'
import { soundNetworkCreators } from './tiktokSoundNetwork'

/** Only publish web links, never contact addresses. Spotify handles in the
 * legacy roster are curator aliases, not playlist IDs: don't invent URLs. */
function publicLink(i: (typeof INFLUENCERS)[number]) {
  if (i.profileUrl) {
    try { const url = new URL(i.profileUrl); if (url.protocol === 'https:' && !url.username && !url.password) return { profileUrl: url.href, profileLinkLabel: `View on ${i.platform}` }; } catch { /* invalid source URL */ }
  }
  const handle = i.handle.replace(/^@/, '');
  const bases: Record<string, string> = { TikTok: 'https://www.tiktok.com/@', Instagram: 'https://www.instagram.com/', Twitter: 'https://x.com/', YouTube: 'https://www.youtube.com/@', SoundCloud: 'https://soundcloud.com/' };
  if (bases[i.platform] && /^[a-zA-Z0-9_.-]+$/.test(handle)) return { profileUrl: bases[i.platform] + encodeURIComponent(handle), profileLinkLabel: `View on ${i.platform === 'Twitter' ? 'X' : i.platform}` };
  if (i.platform === 'Spotify' && i.instagram && /^[a-zA-Z0-9_.]+$/.test(i.instagram)) return { profileUrl: `https://www.instagram.com/${encodeURIComponent(i.instagram)}/`, profileLinkLabel: 'View curator on Instagram' };
  return { profileUrl: null, profileLinkLabel: undefined };
}

// The legacy TikTok roster contains unsupported names and metrics. Keep only
// profiles with public evidence until additional creators are reviewed.
const verifiedTikTok: Record<string, { followers: number; url: string; checkedAt: string }> = {
  "t36": {
    "followers": 1900000,
    "url": "https://www.tiktok.com/@jaygonalwaysputakonit",
    "checkedAt": "2026-12-23T03:38:51.871645+00:00"
  },
  "t37": {
    "followers": 1600000,
    "url": "https://www.tiktok.com/@jaaliyahtv",
    "checkedAt": "2026-12-23T03:38:51.872053+00:00"
  },
  "t38": {
    "followers": 1400000,
    "url": "https://www.tiktok.com/@nefertiti061",
    "checkedAt": "2026-12-23T03:38:51.872162+00:00"
  },
  "t39": {
    "followers": 1200000,
    "url": "https://www.tiktok.com/@vinoschh",
    "checkedAt": "2026-12-23T03:38:51.872211+00:00"
  }
}
// Keep unreviewed non-TikTok listings as supplied, with their existing direct links.
// TikTok counts use the public profile snapshot; post metrics need separate review.
export const PORTAL_INFLUENCERS: CatalogInfluencer[] = INFLUENCERS.filter(i => i.platform !== 'TikTok' || i.id in verifiedTikTok).map(i => ({
  id: i.id,
  name: i.name,
  handle: i.handle,
  ...publicLink(i),
  platform: i.platform,
  section: sectionForCreator(i.platform, i.category),
  followers: verifiedTikTok[i.id]?.followers ?? i.followers,
  metricsVerified: verifiedTikTok[i.id] ? false : undefined,
  ...(verifiedTikTok[i.id] ? { researchSource: { name: 'Public TikTok profile', url: verifiedTikTok[i.id].url, checkedOn: verifiedTikTok[i.id].checkedAt } } : {}),
  tier: i.tier ?? null,
  category: i.category ?? null,
  niche: i.niche,
  location: i.location,
  avgViews: verifiedTikTok[i.id] ? null : i.avgViews ?? null,
  engagementRate: verifiedTikTok[i.id] ? 0 : i.engagementRate,
}))

export const PORTAL_CATALOG = { influencers: PORTAL_INFLUENCERS, services: MARKETING_SERVICES }
export const INFLUENCER_BY_ID = new Map(PORTAL_INFLUENCERS.map(i => [i.id, i]))
export const SERVICE_BY_ID = new Map(MARKETING_SERVICES.map(s => [s.id, s]))

export async function loadPortalCatalog() {
  const { readDiscovery, approvedCreators } = await import('./creatorDiscovery')
  const discovered = approvedCreators(await readDiscovery())
  const { readHostAnalytics } = await import('./soundcloudAnalytics')
  const analytics = await readHostAnalytics()
  const byUrl = new Map(analytics.map(row => [row.profileUrl, row]))
  const soundcloud = SOUNDCLOUD_HOST_REFERENCES
    .filter(url => url.startsWith('https://soundcloud.com/'))
    .map((url): CatalogInfluencer => {
      const handle = new URL(url).pathname.slice(1)
      const existing = PORTAL_INFLUENCERS.find(i => i.platform === 'SoundCloud' && i.handle.replace(/^@/, '').toLowerCase() === handle.toLowerCase())
      const row = byUrl.get(url)
      return {
        id: existing?.id ?? `sc-host-${handle}`,
        name: existing?.name ?? handle,
        handle: `@${handle}`,
        profileUrl: url,
        profileLinkLabel: 'View on SoundCloud',
        platform: 'SoundCloud', section: 'soundcloud',
        followers: row?.followers ?? 0,
        metricsVerified: row?.status === 'verified',
        tier: null, category: null, niche: 'Underground / cloud rap',
        location: '—', avgViews: null, engagementRate: 0,
        ...(row ? { soundcloudAnalytics: {
          followers: row.followers, following: row.following,
          checkedAt: row.checkedAt, sourceUrl: row.sourceUrl, status: row.status,
        } } : {}),
      }
    })
  const { readMusicResearch, approvedMusicCreators } = await import('./musicCreatorResearch')
  const researched = approvedMusicCreators(await readMusicResearch())
  const base = [...PORTAL_INFLUENCERS.filter(i => i.platform !== 'SoundCloud'), ...soundcloud, ...discovered, ...researched]
  const tiktokHandles = new Set(base.filter(i => i.platform === 'TikTok').map(i => i.handle.replace(/^@/, '').toLowerCase()))
  const additions = soundNetworkCreators().filter(i => !tiktokHandles.has(i.handle.replace(/^@/, '').toLowerCase()))
  return {
    influencers: [...base, ...additions],
    services: MARKETING_SERVICES,
  }
}
