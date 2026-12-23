import { eq } from 'drizzle-orm'
import { db } from '../../../db/index.js'
import { portalSettings } from '../../../db/schema.js'
import type { MusicCreatorResearch } from '../../../src/lib/musicCreatorResearch'
import type { CatalogInfluencer } from '../../../src/lib/portalApi'

// Public directory observations. Rates on the directory are masked, and
// audience figures are platform-reported, not independently verified.
const INITIAL: MusicCreatorResearch[] = [
  { id: 'mayarra', name: 'Mayarra', platform: 'TikTok', sourceUrl: 'https://collabstr.com/mayarra', sourceName: 'Collabstr', checkedOn: '2026-12-22', followers: 1600000, avgViews: 70000, engagementRate: 11.2, genre: 'Rap / hip-hop', rateUsd: null, rateSourceUrl: '', status: 'pending' },
  { id: 'andrea-chiarini', name: 'Andrea Chiarini', platform: 'TikTok', sourceUrl: 'https://collabstr.com/andreachiariniguitarist', sourceName: 'Collabstr', checkedOn: '2026-12-22', followers: 1300000, avgViews: 1400000, engagementRate: 4, genre: 'Classical crossover / guitar', rateUsd: null, rateSourceUrl: '', status: 'pending' },
  { id: 'leytink', name: 'LEYTINK', platform: 'TikTok', sourceUrl: 'https://collabstr.com/leytink', sourceName: 'Collabstr', checkedOn: '2026-12-22', followers: 13800000, avgViews: 12000, engagementRate: 0, genre: 'Music / pop', rateUsd: null, rateSourceUrl: '', status: 'pending' },
]
const KEY = 'music_creator_research_v1'
export async function readMusicResearch(): Promise<MusicCreatorResearch[]> {
  const [row] = await db.select().from(portalSettings).where(eq(portalSettings.key, KEY))
  return row ? JSON.parse(row.value) as MusicCreatorResearch[] : INITIAL.map(i => ({ ...i }))
}
export async function saveMusicResearch(rows: MusicCreatorResearch[]) {
  const value = JSON.stringify(rows)
  await db.insert(portalSettings).values({ key: KEY, value })
    .onConflictDoUpdate({ target: portalSettings.key, set: { value } })
}
export function approvedMusicCreators(rows: MusicCreatorResearch[]): CatalogInfluencer[] {
  return rows.filter(r => r.status === 'approved').map(r => ({
    id: `music-research-${r.id}`, name: r.name, handle: `${r.sourceName} · ${r.name}`,
    platform: r.platform, section: r.platform === 'TikTok' ? 'tiktok' : r.platform === 'Instagram' ? 'instagram' : 'youtube',
    followers: r.followers ?? 0, avgViews: r.avgViews, engagementRate: r.engagementRate ?? 0,
    metricsVerified: false, tier: null, category: null, niche: r.genre, location: '—',
    profileUrl: r.sourceUrl, profileLinkLabel: `View on ${r.sourceName}`,
    externalRate: r.rateUsd === null ? null : { amountUsd: r.rateUsd, sourceUrl: r.rateSourceUrl, checkedOn: r.checkedOn },
    researchSource: { name: r.sourceName, url: r.sourceUrl, checkedOn: r.checkedOn },
  }))
}
