/**
 * Admin API for the campaign portal — /api/portal-admin/*
 * Protected by PORTAL_ADMIN_PASSWORD (server-side env var) + signed cookie.
 *
 *   POST   login { password } / logout, GET me
 *   GET    overview                       clients, campaigns (+updates), custom requests
 *   POST   clients { name, company, email }   -> returns a one-time access code
 *   POST   clients/:id/reset-code             -> returns a new access code
 *   PATCH  campaigns/:id { status }
 *   POST   campaigns/:id/updates { title, body, metricLabel, metricValue, link, status? }
 *   POST   campaigns/:id/invoice              retry Stripe invoice creation
 *   POST   campaigns/:id/mark-paid            record an offline payment
 *   POST   campaigns/:id/schedule { entries: [{ itemKey?, title?, scheduledAt, notes? }] }
 *   PATCH  schedule/:id { scheduledAt?, status?, link?, notes? } / DELETE schedule/:id
 *   DELETE updates/:id
 *   PATCH  requests/:id { status }
 */
import { allPlans } from './_shared/rolloutPlan'
import { readHostAnalytics, saveHostAnalytics } from './_shared/soundcloudAnalytics'
import { SOUNDCLOUD_HOST_REFERENCES } from './_shared/soundcloudHosts'
import { readMusicResearch, saveMusicResearch } from './_shared/musicCreatorResearch'
import { readDiscovery, saveDiscovery } from './_shared/creatorDiscovery'
import { soundNetworkAdminRecords } from './_shared/tiktokSoundNetwork'
import type { Config } from '@netlify/functions'
import { desc, eq } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { portalCampaigns, portalClients, portalCustomRequests, portalSchedule, portalUpdates } from '../../db/schema.js'
import { ALL_STATUSES, CATALOG_SECTIONS, SCHEDULE_STATUSES, STATUS_LABEL, type CampaignStatus, type ScheduleStatus } from '../../src/lib/portalShared'
import {
  ADMIN_COOKIE, adminSessionCookie, checkAdminPassword, clearCookie, createInvoiceForCampaign, error,
  generateAccessCode, hashAccessCode, isAdmin, json, loadCampaignsWithUpdates, markCampaignPaid, readJson, str,
  syncPayments,
} from './_shared/portal'

function parseDate(v: unknown): Date | null {
  const d = typeof v === 'string' && v ? new Date(v) : null
  return d && Number.isFinite(d.getTime()) ? d : null
}

async function getCampaign(id: number) {
  const [c] = await db.select().from(portalCampaigns).where(eq(portalCampaigns.id, id))
  return c ?? null
}

export default async (req: Request) => {
  const route = new URL(req.url).pathname.replace(/^\/api\/portal-admin\/?/, '').replace(/\/$/, '')
  const parts = route.split('/')
  const method = req.method

  if (route === 'status' && method === 'GET') {
    return json({ configured: Boolean(process.env.PORTAL_ADMIN_PASSWORD) })
  }

  if (route === 'login' && method === 'POST') {
    const { password } = await readJson<{ password: string }>(req)
    const result = checkAdminPassword(typeof password === 'string' ? password : '')
    if (result === 'not_configured') return error(503, 'Admin password is not configured yet (PORTAL_ADMIN_PASSWORD).')
    if (result === 'wrong') {
      await new Promise(r => setTimeout(r, 600))
      return error(401, 'Wrong password.')
    }
    return json({ ok: true }, { headers: { 'Set-Cookie': await adminSessionCookie() } })
  }
  if (route === 'logout' && method === 'POST') {
    return json({ ok: true }, { headers: { 'Set-Cookie': clearCookie(ADMIN_COOKIE) } })
  }

  if (!(await isAdmin(req))) return error(401, 'Not signed in')

  if (route === 'soundcloud-hosts' && method === 'GET') return json({ references: SOUNDCLOUD_HOST_REFERENCES, analytics: await readHostAnalytics() })
  if (route === 'soundcloud-hosts' && method === 'PATCH') {
    const body = await readJson<{ profileUrl: string; reviewed: boolean }>(req)
    if (!body.reviewed) return error(400, 'Verify the source first')
    const rows = await readHostAnalytics()
    const row = rows.find(r => r.profileUrl === body.profileUrl)
    if (!row) return error(404, 'Analytics not found')
    row.status = 'verified'
    await saveHostAnalytics(rows)
    return json({ ok: true })
  }
  if (route === 'music-research' && method === 'GET') return json({ rows: await readMusicResearch() })
  if (route === 'music-research' && method === 'PATCH') {
    const body = await readJson<{ id: string; status: string; rateUsd: number | null; rateSourceUrl: string; reviewed: boolean }>(req)
    if (typeof body.status !== 'string' || !['pending', 'approved', 'rejected'].includes(body.status) || (body.status === 'approved' && body.reviewed !== true)) return error(400, 'Review the source before approving.')
    if (body.rateUsd !== null) {
      if (typeof body.rateUsd !== 'number' || !Number.isFinite(body.rateUsd) || body.rateUsd <= 0 || body.rateUsd > 1000000) return error(400, 'Enter a valid rate.')
      try {
        const url = new URL(body.rateSourceUrl ?? '')
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error()
      } catch { return error(400, 'Provide an HTTPS source for the rate.') }
    }
    const rows = await readMusicResearch()
    const row = rows.find(r => r.id === body.id)
    if (!row) return error(404, 'Creator not found.')
    row.status = body.status as typeof row.status
    row.rateUsd = body.rateUsd
    row.rateSourceUrl = body.rateUsd === null ? '' : (body.rateSourceUrl ?? '')
    await saveMusicResearch(rows)
    return json({ ok: true })
  }

  if (route === 'tiktok-sound-network' && method === 'GET') return json({ creators: soundNetworkAdminRecords() })

  if (route === 'creator-discovery' && method === 'GET') return json({ candidates: await readDiscovery() })
  if (route === 'creator-discovery' && method === 'PATCH') {
    const body = await readJson<{ handle: string; status: string; reviewed: boolean }>(req)
    if (!body.handle || !['approved', 'rejected'].includes(body.status ?? '')) return error(400, 'Invalid review')
    if (body.status === 'approved' && body.reviewed !== true) return error(400, 'Verify the public bio and profile first')
    const candidates = await readDiscovery()
    const candidate = candidates.find(c => c.handle === body.handle)
    if (!candidate) return error(404, 'Candidate not found')
    candidate.status = body.status as 'approved' | 'rejected'
    await saveDiscovery(candidates)
    return json({ ok: true })
  }

  if (route === 'me') return json({ ok: true })

  if (route === 'overview' && method === 'GET') {
    let campaigns = await loadCampaignsWithUpdates()
    if (await syncPayments(campaigns)) campaigns = await loadCampaignsWithUpdates()
    const clients = await db.select({
      id: portalClients.id, name: portalClients.name, company: portalClients.company, email: portalClients.email,
      createdAt: portalClients.createdAt, lastLoginAt: portalClients.lastLoginAt,
    }).from(portalClients).orderBy(desc(portalClients.createdAt))
    const requests = await db.select().from(portalCustomRequests).orderBy(desc(portalCustomRequests.createdAt))
    return json({ clients, campaigns, requests, plans: await allPlans() })
  }

  // ── Clients ────────────────────────────────────────────────────────────────
  if (route === 'clients' && method === 'POST') {
    const body = await readJson<Record<string, string>>(req)
    const name = str(body.name, 200)
    const email = str(body.email, 320).toLowerCase()
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return error(400, 'Name and a valid email are required.')
    const [existing] = await db.select({ id: portalClients.id }).from(portalClients).where(eq(portalClients.email, email))
    if (existing) return error(409, 'A client with that email already exists. Reset their code instead.')
    const code = generateAccessCode()
    const [client] = await db.insert(portalClients).values({
      name, email, company: str(body.company, 200), accessCodeHash: hashAccessCode(code),
    }).returning({ id: portalClients.id })
    return json({ id: client.id, accessCode: code }, { status: 201 })
  }

  if (parts[0] === 'clients' && parts[2] === 'reset-code' && method === 'POST') {
    const id = parseInt(parts[1], 10)
    const code = generateAccessCode()
    const rows = await db.update(portalClients).set({ accessCodeHash: hashAccessCode(code) })
      .where(eq(portalClients.id, id)).returning({ id: portalClients.id })
    if (!rows.length) return error(404, 'Client not found')
    return json({ id, accessCode: code })
  }

  // ── Campaigns ──────────────────────────────────────────────────────────────
  if (parts[0] === 'campaigns' && parts[1]) {
    const campaign = await getCampaign(parseInt(parts[1], 10))
    if (!campaign) return error(404, 'Campaign not found')

    if (!parts[2] && method === 'PATCH') {
      const { status } = await readJson<{ status: string }>(req)
      if (!ALL_STATUSES.includes(status as CampaignStatus)) return error(400, 'Unknown status')
      if (status !== campaign.status) {
        await db.update(portalCampaigns).set({ status: status as string, updatedAt: new Date() }).where(eq(portalCampaigns.id, campaign.id))
        await db.insert(portalUpdates).values({
          campaignId: campaign.id, kind: 'stage',
          title: `Stage: ${STATUS_LABEL[status as CampaignStatus]}`,
        })
      }
      return json({ ok: true })
    }

    if (parts[2] === 'updates' && method === 'POST') {
      const body = await readJson<Record<string, string>>(req)
      const title = str(body.title, 200)
      if (!title) return error(400, 'An update needs a title.')
      const link = str(body.link, 1000)
      await db.insert(portalUpdates).values({
        campaignId: campaign.id,
        kind: 'update',
        title,
        body: str(body.body, 10000),
        metricLabel: str(body.metricLabel, 100) || null,
        metricValue: str(body.metricValue, 100) || null,
        link: /^https?:\/\//i.test(link) ? link : null,
      })
      const status = body.status as CampaignStatus | undefined
      if (status && status !== campaign.status && ALL_STATUSES.includes(status)) {
        await db.update(portalCampaigns).set({ status, updatedAt: new Date() }).where(eq(portalCampaigns.id, campaign.id))
      } else {
        await db.update(portalCampaigns).set({ updatedAt: new Date() }).where(eq(portalCampaigns.id, campaign.id))
      }
      return json({ ok: true }, { status: 201 })
    }

    if (parts[2] === 'schedule' && method === 'POST') {
      const body = await readJson<{ entries: { itemKey?: string; title?: string; section?: string; scheduledAt?: string; notes?: string }[] }>(req)
      const entries = Array.isArray(body.entries) ? body.entries : []
      if (entries.length === 0 || entries.length > 300) return error(400, 'Choose what to schedule.')
      const rows: (typeof portalSchedule.$inferInsert)[] = []
      for (const e of entries) {
        const scheduledAt = parseDate(e?.scheduledAt)
        if (!scheduledAt) return error(400, 'Choose a valid date and time.')
        const item = e.itemKey ? campaign.items.find(i => `${i.kind}:${i.id}` === e.itemKey) : undefined
        if (e.itemKey && !item) return error(400, 'That selection isn’t part of this campaign.')
        const title = item?.name ?? str(e.title, 200)
        if (!title) return error(400, 'Name the work you’re scheduling.')
        const section = item ? item.section : CATALOG_SECTIONS.find(s => s.id === e.section)?.id
        rows.push({ campaignId: campaign.id, itemKey: e.itemKey || null, title, section: section ?? 'other', scheduledAt, notes: str(e.notes, 2000) })
      }
      await db.insert(portalSchedule).values(rows)
      return json({ ok: true }, { status: 201 })
    }

    if (parts[2] === 'invoice' && method === 'POST') {
      if (campaign.stripeInvoiceId) return error(409, 'This campaign already has an invoice.')
      const [client] = await db.select().from(portalClients).where(eq(portalClients.id, campaign.clientId))
      const updated = await createInvoiceForCampaign(campaign, client)
      if (!updated.invoiceUrl) return error(502, updated.invoiceError ?? 'Invoice creation failed')
      return json({ ok: true, invoiceUrl: updated.invoiceUrl })
    }

    if (parts[2] === 'mark-paid' && method === 'POST') {
      const ok = await markCampaignPaid(campaign.id, 'Payment received. Your campaign is now in the start sequence. The GrounduP team is building your strategy and lining up creators.')
      if (!ok) return error(409, 'Campaign is already past the payment step.')
      return json({ ok: true })
    }
  }

  if (parts[0] === 'schedule' && parts[1]) {
    const where = eq(portalSchedule.id, parseInt(parts[1], 10) || 0)
    if (method === 'DELETE') {
      await db.delete(portalSchedule).where(where)
      return json({ ok: true })
    }
    if (method === 'PATCH') {
      const body = await readJson<{ scheduledAt: string; status: string; link: string; notes: string }>(req)
      const change: Partial<typeof portalSchedule.$inferInsert> = {}
      if (body.scheduledAt !== undefined) {
        const scheduledAt = parseDate(body.scheduledAt)
        if (!scheduledAt) return error(400, 'Choose a valid date and time.')
        change.scheduledAt = scheduledAt
      }
      if (body.status !== undefined) {
        if (!SCHEDULE_STATUSES.includes(body.status as ScheduleStatus)) return error(400, 'Unknown status')
        change.status = body.status
      }
      if (body.link !== undefined) {
        const link = str(body.link, 1000)
        if (link && !/^https?:\/\//i.test(link)) return error(400, 'Links must start with https://')
        change.link = link || null
      }
      if (body.notes !== undefined) change.notes = str(body.notes, 2000)
      if (Object.keys(change).length === 0) return error(400, 'Nothing to change')
      const rows = await db.update(portalSchedule).set(change).where(where).returning({ id: portalSchedule.id })
      return rows.length ? json({ ok: true }) : error(404, 'Schedule entry not found')
    }
  }

  if (parts[0] === 'updates' && parts[1] && method === 'DELETE') {
    await db.delete(portalUpdates).where(eq(portalUpdates.id, parseInt(parts[1], 10)))
    return json({ ok: true })
  }

  if (parts[0] === 'requests' && parts[1] && method === 'PATCH') {
    const { status } = await readJson<{ status: string }>(req)
    if (!['new', 'contacted', 'closed'].includes(status ?? '')) return error(400, 'Unknown status')
    await db.update(portalCustomRequests).set({ status: status as string }).where(eq(portalCustomRequests.id, parseInt(parts[1], 10)))
    return json({ ok: true })
  }

  return error(404, 'Not found')
}

export const config: Config = {
  path: '/api/portal-admin/*',
}
