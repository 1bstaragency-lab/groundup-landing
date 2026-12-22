export const STAGES = ['Getting started', 'Building an audience', 'Growing consistent releases', 'Established artist or team'] as const
export const CADENCES = ['Still planning', '1–2 releases', '3–5 releases', '6+ releases'] as const
export const BUDGETS = ['Not sure yet', 'Under $2,500', '$2,500–$5,000', '$5,000–$10,000', '$10,000–$25,000', '$25,000+'] as const
export const CHANNELS = ['TikTok', 'Spotify', 'Instagram / Meta ads', 'YouTube', 'SoundCloud', 'Blogs / press'] as const
export interface RolloutPlan {
  goal: string
  stage: string
  cadence: string
  budget: string
  channels: string[]
  status: 'complete' | 'skipped'
  updatedAt: string
}
export function validPlan(v: unknown): v is Omit<RolloutPlan, 'updatedAt'> {
  if (!v || typeof v !== 'object') return false
  const p = v as Record<string, unknown>
  return (p.status === 'complete' || p.status === 'skipped') &&
    typeof p.goal === 'string' && p.goal.length <= 500 &&
    typeof p.stage === 'string' && (p.stage === '' || STAGES.some(x => x === p.stage)) &&
    typeof p.cadence === 'string' && (p.cadence === '' || CADENCES.some(x => x === p.cadence)) &&
    typeof p.budget === 'string' && (p.budget === '' || BUDGETS.some(x => x === p.budget)) &&
    Array.isArray(p.channels) && p.channels.length <= CHANNELS.length &&
    p.channels.every(x => typeof x === 'string' && CHANNELS.some(c => c === x))
}
export function suggestedQuarterlyRange(budget: string): string | null {
  const ranges: Record<string, string> = {
    'Under $2,500': 'Under $625', '$2,500–$5,000': '$625–$1,250',
    '$5,000–$10,000': '$1,250–$2,500', '$10,000–$25,000': '$2,500–$6,250',
    '$25,000+': '$6,250+',
  }
  return ranges[budget] ?? null
}
