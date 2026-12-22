import { eq } from 'drizzle-orm'
import { db } from '../../../db/index.js'
import { portalSettings } from '../../../db/schema.js'
import { SOUNDCLOUD_HOST_REFERENCES } from './soundcloudHosts'
import { soundcloudSnapshot } from './soundcloudSnapshot'

export interface HostAnalytics {
  profileUrl: string
  followers: number | null
  following: number | null
  trackPlays: number | null
  sourceUrl: string
  checkedAt: string
  status: 'pending' | 'verified'
}
const KEY = 'soundcloud_host_analytics_v1'
export async function readHostAnalytics(): Promise<HostAnalytics[]> {
  const [row] = await db.select().from(portalSettings).where(eq(portalSettings.key, KEY))
  const saved = row ? JSON.parse(row.value) as HostAnalytics[] : []
  const merged = new Map(saved.map(r => [r.profileUrl, r]))
  for (const fresh of soundcloudSnapshot) {
    const previous = merged.get(fresh.profileUrl)
    if (!previous || Date.parse(fresh.checkedAt) > Date.parse(previous.checkedAt)) merged.set(fresh.profileUrl, fresh)
  }
  return [...merged.values()]
}
export async function saveHostAnalytics(rows: HostAnalytics[]) {
  await db.insert(portalSettings).values({ key: KEY, value: JSON.stringify(rows) })
    .onConflictDoUpdate({ target: portalSettings.key, set: { value: JSON.stringify(rows) } })
}
export function validHostMetric(value: unknown): value is Omit<HostAnalytics, 'checkedAt' | 'status'> {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  if (typeof v.profileUrl !== 'string' || !SOUNDCLOUD_HOST_REFERENCES.some(u => u === v.profileUrl) || !v.profileUrl.startsWith('https://soundcloud.com/')) return false
  if (typeof v.sourceUrl !== 'string') return false
  try { if (new URL(v.sourceUrl).protocol !== 'https:') return false } catch { return false }
  return ['followers', 'following', 'trackPlays'].every(k => v[k] === null || (typeof v[k] === 'number' && Number.isSafeInteger(v[k]) && (v[k] as number) >= 0)) &&
    ['followers', 'following', 'trackPlays'].some(k => typeof v[k] === 'number')
}
