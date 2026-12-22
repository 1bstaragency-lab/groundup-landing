/** The portal uses the same roster and service definitions as the existing build.
 * Keep this module server-side: client responses intentionally omit contacts.
 */
import { INFLUENCERS } from '../../../src/data/influencers'
import { MARKETING_SERVICES, sectionForCreator } from '../../../src/lib/portalShared'
import type { CatalogInfluencer } from '../../../src/lib/portalApi'

export const PORTAL_INFLUENCERS: CatalogInfluencer[] = INFLUENCERS.map(i => ({
  id: i.id,
  name: i.name,
  handle: i.handle,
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
