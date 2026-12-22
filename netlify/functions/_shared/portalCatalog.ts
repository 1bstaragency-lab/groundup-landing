/** The portal uses the same roster and service definitions as the existing build.
 * Keep this module server-side: client responses intentionally omit contacts.
 */
import { INFLUENCERS } from '../../../src/data/influencers'
import { MARKETING_SERVICES, sectionForCreator } from '../../../src/lib/portalShared'
import type { CatalogInfluencer } from '../../../src/lib/portalApi'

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

export const PORTAL_INFLUENCERS: CatalogInfluencer[] = INFLUENCERS.map(i => ({
  id: i.id,
  name: i.name,
  handle: i.handle,
  ...publicLink(i),
  platform: i.platform,
  section: sectionForCreator(i.platform, i.category),
  followers: i.followers,
  tier: i.tier ?? null,
  category: i.category ?? null,
  niche: i.niche,
  location: i.location,
  avgViews: i.avgViews ?? null,
  engagementRate: i.engagementRate,
}))

export const PORTAL_CATALOG = { influencers: PORTAL_INFLUENCERS, services: MARKETING_SERVICES }
export const INFLUENCER_BY_ID = new Map(PORTAL_INFLUENCERS.map(i => [i.id, i]))
export const SERVICE_BY_ID = new Map(MARKETING_SERVICES.map(s => [s.id, s]))
