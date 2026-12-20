/**
 * Client-facing campaign portal API — /api/portal/*
 *
 *   POST /api/portal/signup           { name, company, email, password } -> creates account + session
 *   POST /api/portal/login            { email, password } (password or admin-issued access code)
 *   POST /api/portal/logout
 *   GET  /api/portal/me
 *   GET  /api/portal/catalog          influencers + marketing services (no contact info)
 *   GET  /api/portal/campaigns        the client's campaigns with their update timelines
 *   POST /api/portal/campaigns        submit a campaign -> creates a Stripe invoice
 *   POST /api/portal/custom-request   $10k+ custom plan request
 */
import type { Config } from '@netlify/functions'
import { eq } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { portalCampaigns, portalClients, portalCustomRequests, portalUpdates, type CampaignItem } from '../../db/schema.js'
import { INFLUENCERS } from '../../src/data/influencers'
import { MARKETING_SERVICES, MAX_BUDGET, MIN_BUDGET } from '../../src/lib/portalShared'
import {
  CLIENT_COOKIE, clearCookie, clientSessionCookie, createInvoiceForCampaign, error, getSessionClient,
  generateAccessCode, hashAccessCode, hashPassword, json, loadCampaignsWithUpdates, readJson, str, syncPayments,
  verifyAccessCode, verifyPassword,
} from './_shared/portal'

const PUBLIC_INFLUENCERS = INFLUENCERS.map(i => ({
  id: i.id,
  name: i.name,
  handle: i.handle,
  platform: i.platform,
  followers: i.followers,
  tier: i.tier ?? null,
  category: i.category ?? null,
  niche: i.niche,
  location: i.location,
  avgViews: i.avgViews ?? null,
  engagementRate: i.engagementRate,
}))
const INFLUENCER_BY_ID = new Map(PUBLIC_INFLUENCERS.map(i => [i.id, i]))
const SERVICE_BY_ID = new Map(MARKETING_SERVICES.map(s => [s.id, s]))

function shortNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}

export default async (req: Request) => {
  const route = new URL(req.url).pathname.replace(/^\/api\/portal\/?/, '').replace(/\/$/, '')
  const method = req.method

  // ── Auth ───────────────────────────────────────────────────────────────────
  if (route === 'signup' && method === 'POST') {
    const body = await readJson<Record<string, string>>(req)
    const name = str(body.name, 200)
    const company = str(body.company, 200)
    const email = str(body.email, 320).toLowerCase()
    const password = typeof body.password === 'string' ? body.password.slice(0, 200) : ''
    if (!name) return error(400, 'Enter your name.')
    if (!/^\S+@\S+\.\S+$/.test(email)) return error(400, 'Enter a valid email address.')
    if (password.length < 8) return error(400, 'Choose a password with at least 8 characters.')
    const [existing] = await db.select({ id: portalClients.id }).from(portalClients).where(eq(portalClients.email, email))
    if (existing) return error(409, 'An account with that email already exists. Sign in instead.')
    const [client] = await db.insert(portalClients).values({
      name, company, email,
      // Self-serve accounts sign in with their password; the access code is
      // a random value nobody knows until an admin resets it.
      accessCodeHash: hashAccessCode(generateAccessCode()),
      passwordHash: hashPassword(password),
      lastLoginAt: new Date(),
    }).onConflictDoNothing().returning({ id: portalClients.id })
    if (!client) return error(409, 'An account with that email already exists. Sign in instead.')
    return json({ ok: true }, { status: 201, headers: { 'Set-Cookie': await clientSessionCookie(client.id) } })
  }

  if (route === 'login' && method === 'POST') {
    const body = await readJson<{ email: string; password: string; code: string }>(req)
    const email = str(body.email, 320).toLowerCase()
    const secret = typeof (body.password ?? body.code) === 'string' ? String(body.password ?? body.code).slice(0, 200) : ''
    if (!email || !secret) return error(400, 'Enter your email and password.')
    const [client] = await db.select().from(portalClients).where(eq(portalClients.email, email))
    const ok = client && (verifyPassword(secret, client.passwordHash) || verifyAccessCode(secret, client.accessCodeHash))
    if (!ok) {
      await new Promise(r => setTimeout(r, 600))
      return error(401, 'That email and password don’t match.')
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

  if (route === 'catalog' && method === 'GET') {
    return json({ influencers: PUBLIC_INFLUENCERS, services: MARKETING_SERVICES })
  }

  if (route === 'campaigns' && method === 'GET') {
    let campaigns = await loadCampaignsWithUpdates(client.id)
    if (await syncPayments(campaigns)) campaigns = await loadCampaignsWithUpdates(client.id)
    return json({ campaigns: campaigns.map(c => ({ ...c, invoiceError: undefined })) })
  }

  if (route === 'campaigns' && method === 'POST') {
    const body = await readJson<{ title: string; budget: number; goals: string; releaseLink: string; items: { kind: string; id: string }[] }>(req)
    const title = str(body.title, 200)
    const budget = Math.round(Number(body.budget))
    if (!title) return error(400, 'Give your campaign a name.')
    if (!Number.isFinite(budget) || budget < MIN_BUDGET || budget > MAX_BUDGET) {
      return error(400, `Budget must be between $${MIN_BUDGET} and $${MAX_BUDGET.toLocaleString()}.`)
    }

    const seen = new Set<string>()
    const items: CampaignItem[] = []
    for (const raw of Array.isArray(body.items) ? body.items.slice(0, 200) : []) {
      const key = `${raw?.kind}:${raw?.id}`
      if (seen.has(key)) continue
      seen.add(key)
      if (raw?.kind === 'influencer') {
        const i = INFLUENCER_BY_ID.get(String(raw.id))
        if (i) items.push({ kind: 'influencer', id: i.id, name: i.name, detail: `${i.handle} · ${i.platform} · ${shortNum(i.followers)} followers` })
      } else if (raw?.kind === 'service') {
        const s = SERVICE_BY_ID.get(String(raw.id))
        if (s) items.push({ kind: 'service', id: s.id, name: s.name, detail: s.category })
      }
    }
    if (items.length === 0) return error(400, 'Drag at least one influencer or marketing effort into your campaign.')

    const [campaign] = await db.insert(portalCampaigns).values({
      clientId: client.id,
      title,
      budgetCents: budget * 100,
      goals: str(body.goals, 5000),
      releaseLink: str(body.releaseLink, 500),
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
