/**
 * Client-facing campaign portal API — /api/portal/*
 *
 *   POST /api/portal/session          { token } verified website account -> portal session
 *   POST /api/portal/login            { email, code } admin-issued access code
 *   POST /api/portal/logout
 *   GET  /api/portal/me
 *   GET  /api/portal/catalog          influencers + marketing services (no contact info)
 *   GET  /api/portal/campaigns        the client's campaigns with their update timelines
 *   POST /api/portal/campaigns        submit a campaign -> creates a Stripe invoice
 *   POST /api/portal/custom-request   $10k+ custom plan request
 */
import { readPlan, savePlan } from './_shared/rolloutPlan'
import { validPlan } from '../../src/lib/rolloutPlan'
import type { Config } from '@netlify/functions'
import { eq, sql } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { portalCampaigns, portalClients, portalCustomRequests, portalUpdates, portalSettings, type CampaignItem } from '../../db/schema.js'
import { loadPortalCatalog, SERVICE_BY_ID } from './_shared/portalCatalog'
import { MAX_BUDGET, MIN_BUDGET } from '../../src/lib/portalShared'
import {
  CLIENT_COOKIE, clearCookie, clientForSupabaseToken, clientSessionCookie, createInvoiceForCampaign, error,
  getSessionClient, json, loadCampaignsWithUpdates, readJson, str, syncPayments, verifyAccessCode,
} from './_shared/portal'

function shortNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}

export default async (req: Request) => {
  const route = new URL(req.url).pathname.replace(/^\/api\/portal\/?/, '').replace(/\/$/, '')
  const method = req.method

  // ── Auth ───────────────────────────────────────────────────────────────────
  if (route === 'session' && method === 'POST') {
    const { token } = await readJson<{ token: string }>(req)
    const result = await clientForSupabaseToken(str(token, 10_000))
    if (result === 'unavailable') return error(503, 'We couldn’t check your account right now. Please try again.')
    if (result === 'invalid') return error(401, 'Confirm your email, then sign in again.')
    return json({ ok: true }, { headers: { 'Set-Cookie': await clientSessionCookie(result.id) } })
  }

  if (route === 'login' && method === 'POST') {
    const body = await readJson<{ email: string; code: string }>(req)
    const email = str(body.email, 320).toLowerCase()
    const code = str(body.code, 200)
    if (!email || !code) return error(400, 'Enter your email and access code.')
    const [client] = await db.select().from(portalClients).where(eq(portalClients.email, email))
    const ok = client && verifyAccessCode(code, client.accessCodeHash)
    if (!ok) {
      await new Promise(r => setTimeout(r, 600))
      return error(401, 'That email and access code don’t match.')
    }
    await db.update(portalClients).set({ lastLoginAt: new Date() }).where(eq(portalClients.id, client.id))
    return json({ ok: true }, { headers: { 'Set-Cookie': await clientSessionCookie(client.id) } })
  }

  if (route === 'logout' && method === 'POST') {
    return json({ ok: true }, { headers: { 'Set-Cookie': clearCookie(CLIENT_COOKIE) } })
  }

  // ── Public: custom plan requests can come from signed-out visitors too ─────
  if (route === 'custom-request' && method === 'POST') {
    const client = await getSessionClient(req)
    const body = await readJson<Record<string, string>>(req)
    const name = str(body.name, 200) || client?.name || ''
    const email = (str(body.email, 320) || client?.email || '').toLowerCase()
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return error(400, 'Name and a valid email are required.')
    const [row] = await db.insert(portalCustomRequests).values({
      clientId: client?.id ?? null,
      name,
      email,
      company: str(body.company, 200) || client?.company || '',
      budgetRange: str(body.budgetRange, 100),
      timeline: str(body.timeline, 200),
      message: str(body.message, 5000),
    }).returning({ id: portalCustomRequests.id })
    return json({ ok: true, id: row.id }, { status: 201 })
  }

  // ── Everything below requires a signed-in client ───────────────────────────
  const client = await getSessionClient(req)
  if (!client) return error(401, 'Not signed in')

  if (route === 'me' && method === 'GET') {
    return json({ client: { id: client.id, name: client.name, company: client.company, email: client.email } })
  }

  if (route === 'rollout-plan' && method === 'GET') {
    return json({ plan: await readPlan(client.id) })
  }
  if (route === 'rollout-plan' && method === 'POST') {
    const body = await readJson<unknown>(req)
    if (!validPlan(body)) return error(400, 'Please check your planning answers.')
    const plan = {
      goal: body.goal.trim(), stage: body.stage, cadence: body.cadence, budget: body.budget,
      channels: [...new Set(body.channels)], status: body.status, updatedAt: new Date().toISOString(),
    }
    await savePlan(client.id, plan)
    return json({ plan })
  }

  if (route === 'campaign-suggestions' && method === 'POST') {
    const body = await readJson<{ prompt?: unknown }>(req)
    const prompt = str(body.prompt, 600)
    if (!prompt) return error(400, 'Describe what you want to market first.')
    if (!process.env.ANTHROPIC_API_KEY) return error(503, 'The campaign assistant is unavailable right now.')
    // Atomic per-client cooldown across function instances limits repeated model calls.
    const key = `campaign_assistant_last:${client.id}`
    const now = Date.now()
    const allowed = await db.insert(portalSettings).values({ key, value: String(now) })
      .onConflictDoUpdate({
        target: portalSettings.key,
        set: { value: String(now) },
        setWhere: sql`cast(${portalSettings.value} as bigint) <= ${now - 15000}`,
      }).returning({ key: portalSettings.key })
    if (!allowed.length) return error(429, 'Please wait a few seconds before requesting more suggestions.')
    try {
      const { suggestCampaign } = await import('./_shared/campaignAssistant')
      return json(await suggestCampaign(prompt, await loadPortalCatalog()))
    } catch {
      return error(502, 'Suggestions are temporarily unavailable. Please try again.')
    }
  }

  if (route === 'catalog' && method === 'GET') {
    return json(await loadPortalCatalog())
  }

  if (route === 'campaigns' && method === 'GET') {
    let campaigns = await loadCampaignsWithUpdates(client.id)
    if (await syncPayments(campaigns)) campaigns = await loadCampaignsWithUpdates(client.id)
    return json({ campaigns: campaigns.map(c => ({
      ...c,
      invoiceError: undefined,
      // Internal notes and cancelled slots stay with the team.
      schedule: c.schedule.filter(e => e.status !== 'cancelled').map(e => ({ ...e, notes: undefined })),
    })) })
  }

  const replyMatch = route.match(/^campaigns\/(\d+)\/replies$/)
  if (replyMatch && method === 'POST') {
    const [campaign] = await db.select().from(portalCampaigns)
      .where(eq(portalCampaigns.id, Number(replyMatch[1])))
    if (!campaign || campaign.clientId !== client.id) return error(404, 'Campaign not found.')
    const body = await readJson<{ message?: unknown }>(req)
    const message = str(body.message, 5000)
    if (!message) return error(400, 'Write a message first.')
    await db.insert(portalUpdates).values({
      campaignId: campaign.id, kind: 'client', title: 'Client message', body: message,
    })
    return json({ ok: true }, { status: 201 })
  }

  if (route === 'campaigns' && method === 'POST') {
    const body = await readJson<{ title: string; budget: number; goals: string; releaseLink: string; releaseDate?: string | null; soundClip?: { start: number; end: number; name: string } | null; items: { kind: string; id: string }[] }>(req)
    const title = str(body.title, 200)
    const budget = Math.round(Number(body.budget))
    if (!title) return error(400, 'Give your campaign a name.')
    if (!Number.isFinite(budget) || budget < MIN_BUDGET || budget > MAX_BUDGET) {
      return error(400, `Budget must be between $${MIN_BUDGET} and $${MAX_BUDGET.toLocaleString()}.`)
    }

    const releaseDate = body.releaseDate || null
    if (releaseDate !== null) {
      if (typeof releaseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) ||
          releaseDate < '1900-01-01' || releaseDate > '9999-12-31' ||
          !Number.isFinite(Date.parse(releaseDate)) ||
          new Date(releaseDate).toISOString().slice(0, 10) !== releaseDate) {
        return error(400, 'Enter a valid release date.')
      }
    }

    const catalog = await loadPortalCatalog()
    const creators = new Map(catalog.influencers.map(i => [i.id, i]))
    const seen = new Set<string>()
    const items: CampaignItem[] = []
    for (const raw of Array.isArray(body.items) ? body.items.slice(0, 200) : []) {
      const key = `${raw?.kind}:${raw?.id}`
      if (seen.has(key)) continue
      seen.add(key)
      if (raw?.kind === 'influencer') {
        const i = creators.get(String(raw.id))
        if (i) items.push({ kind: 'influencer', id: i.id, name: i.name, section: i.section, detail: `${i.handle} · ${i.platform} · ${shortNum(i.followers)} followers` })
      } else if (raw?.kind === 'service') {
        const s = SERVICE_BY_ID.get(String(raw.id))
        if (s) items.push({ kind: 'service', id: s.id, name: s.name, section: s.section, detail: s.category })
      }
    }
    if (items.length === 0) return error(400, 'Drag at least one influencer or marketing effort into your campaign.')
    const clip = body.soundClip
    if (clip && items.some(i => i.section === 'tiktok')) {
      if (typeof clip.name !== 'string' || !Number.isFinite(clip.start) || !Number.isFinite(clip.end) ||
          clip.start < 0 || clip.end > 600 || clip.end - clip.start < 0.4) return error(400, 'Invalid sound excerpt.')
      const item = items.find(i => i.section === 'tiktok')!
      item.detail = `${item.detail ?? ''} · Sound: ${str(clip.name, 150).replace(/[\r\n]/g, ' ')} (${clip.start.toFixed(1)}–${clip.end.toFixed(1)}s)`
    }


    const [campaign] = await db.insert(portalCampaigns).values({
      clientId: client.id,
      title,
      budgetCents: budget * 100,
      goals: str(body.goals, 5000),
      releaseLink: str(body.releaseLink, 500),
      releaseDate,
      items,
      status: 'submitted',
    }).returning()
    await db.insert(portalUpdates).values({
      campaignId: campaign.id,
      kind: 'system',
      title: 'Campaign submitted',
      body: `${items.length} selection${items.length === 1 ? '' : 's'} sent to the GrounduP team.`,
    })

    const withInvoice = await createInvoiceForCampaign(campaign, client)
    return json({
      campaign: { id: withInvoice.id, status: withInvoice.status, invoiceUrl: withInvoice.invoiceUrl },
      invoiceFailed: !withInvoice.invoiceUrl,
    }, { status: 201 })
  }

  return error(404, 'Not found')
}

export const config: Config = {
  path: '/api/portal/*',
}
