import { eq, like } from 'drizzle-orm'
import { db } from '../../../db/index.js'
import { portalSettings } from '../../../db/schema.js'
import type { RolloutPlan } from '../../../src/lib/rolloutPlan'

const prefix = 'client_rollout_plan_v1:'
export async function readPlan(id: number): Promise<RolloutPlan | null> {
  const [row] = await db.select().from(portalSettings).where(eq(portalSettings.key, prefix + id))
  return row ? JSON.parse(row.value) as RolloutPlan : null
}
export async function savePlan(id: number, plan: RolloutPlan) {
  const value = JSON.stringify(plan)
  await db.insert(portalSettings).values({ key: prefix + id, value })
    .onConflictDoUpdate({ target: portalSettings.key, set: { value } })
}
export async function allPlans(): Promise<Record<number, RolloutPlan>> {
  const rows = await db.select().from(portalSettings).where(like(portalSettings.key, prefix + '%'))
  return Object.fromEntries(rows.map(row => [Number(row.key.slice(prefix.length)), JSON.parse(row.value)]))
}
