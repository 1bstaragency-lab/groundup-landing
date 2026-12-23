import { eq } from 'drizzle-orm'
import { db } from '../../../db/index.js'
import { portalSettings } from '../../../db/schema.js'
import type { CatalogInfluencer } from '../../../src/lib/portalApi'

// Edit this list to expand the weekly artist search.
export const DISCOVERY_ARTISTS = ['Playboi Carti', 'Lil Uzi Vert', 'Nettspend', 'Baby Osama', 'OsamaSon', 'Sixbill', 'sosocamo', 'Nine Vicious']
export interface DiscoveryCandidate {
  artist?: string
  soundUrl?: string
  soundVideoCount?: number
  postUrl?: string
  postViews?: number | null
  agency?: string | null
  agencySourceUrl?: string | null
  handle: string
  name: string
  sourceUrl: string
  bioExcerpt: string
  businessEmail: string
  foundAt: string
  followers: number | null
  status: 'pending' | 'approved' | 'rejected'
}
const KEY = 'tiktok_discovery_v1'
export async function readDiscovery(): Promise<DiscoveryCandidate[]> {
  const [row] = await db.select().from(portalSettings).where(eq(portalSettings.key, KEY))
  return row ? JSON.parse(row.value) as DiscoveryCandidate[] : []
}
export async function saveDiscovery(items: DiscoveryCandidate[]) {
  await db.insert(portalSettings).values({ key: KEY, value: JSON.stringify(items) })
    .onConflictDoUpdate({ target: portalSettings.key, set: { value: JSON.stringify(items) } })
}
export function approvedCreators(items: DiscoveryCandidate[]): CatalogInfluencer[] {
  return items.filter(i => i.status === 'approved').map(i => ({
    id: `tt-discovery-${i.handle.toLowerCase()}`, name: i.name, handle: `@${i.handle}`,
    platform: 'TikTok', section: 'tiktok', followers: i.followers ?? 0, tier: null,
    category: null, niche: 'Music promotion', location: '—', avgViews: null, engagementRate: 0,
    profileUrl: `https://www.tiktok.com/@${i.handle}`, profileLinkLabel: 'View on TikTok', metricsVerified: false,
  }))
}
export function validCandidate(value: unknown): value is Omit<DiscoveryCandidate, 'foundAt' | 'status'> {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  if (v.agency != null && (typeof v.agency !== 'string' || !v.agency.trim() || typeof v.agencySourceUrl !== 'string' || !v.agencySourceUrl.startsWith('https://'))) return false
  if (typeof v.handle !== 'string' || !/^[a-zA-Z0-9_.]{2,24}$/.test(v.handle) || typeof v.name !== 'string' || !v.name.trim() || typeof v.bioExcerpt !== 'string' || typeof v.businessEmail !== 'string' || typeof v.sourceUrl !== 'string') return false
  try {
    if (typeof v.artist !== 'string' || !DISCOVERY_ARTISTS.includes(v.artist) || typeof v.soundUrl !== 'string' || typeof v.postUrl !== 'string') return false
    if (typeof v.soundVideoCount !== 'number' || !Number.isSafeInteger(v.soundVideoCount) || v.soundVideoCount <= 200) return false
    const sound = new URL(v.soundUrl)
    const post = new URL(v.postUrl)
    const tiktok = (u: URL) => u.protocol === 'https:' && ['www.tiktok.com', 'tiktok.com'].includes(u.hostname) && !u.username && !u.password
    if (!tiktok(sound) || !/^\/music\/[^/]+/.test(sound.pathname) || !tiktok(post) || !post.pathname.toLowerCase().startsWith(`/@${v.handle.toLowerCase()}/video/`)) return false
    const url = new URL(v.sourceUrl)
    return ['www.tiktok.com', 'tiktok.com'].includes(url.hostname) && url.protocol === 'https:' && url.pathname.toLowerCase().replace(/\/$/, '') === `/@${v.handle.toLowerCase()}` &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.businessEmail) && v.bioExcerpt.toLowerCase().includes(v.businessEmail.toLowerCase()) && /business|collab|promo|inquir|contact|booking|mgmt|management/i.test(v.bioExcerpt) &&
      (v.followers === null || (typeof v.followers === 'number' && Number.isSafeInteger(v.followers) && v.followers > 0))
  } catch { return false }
}
