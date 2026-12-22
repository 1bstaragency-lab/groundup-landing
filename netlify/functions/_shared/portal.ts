/**
 * Shared server code for the client campaign portal:
 *   - signed session cookies for clients and admins
 *   - access-code hashing
 *   - Stripe invoice creation + payment sync
 *   - response helpers
 */
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import Stripe from 'stripe'
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '../../../db/index.js'
import { portalCampaigns, portalClients, portalSchedule, portalSettings, portalUpdates } from '../../../db/schema.js'
import { formatUSD } from '../../../src/lib/portalShared'

export const CLIENT_COOKIE = 'gu_portal'
export const ADMIN_COOKIE = 'gu_portal_admin'
const CLIENT_SESSION_DAYS = 30
const ADMIN_SESSION_DAYS = 7

// ── Responses ────────────────────────────────────────────────────────────────
export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')
  headers.set('Cache-Control', 'no-store')
  return new Response(JSON.stringify(data), { ...init, headers })
}

export function error(status: number, message: string): Response {
  return json({ error: message }, { status })
}

export async function readJson<T>(req: Request): Promise<Partial<T>> {
  try { return (await req.json()) as Partial<T> } catch { return {} }
}

export function str(v: unknown, max = 2000): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

// ── Session signing ──────────────────────────────────────────────────────────
let cachedSecret: string | null = null

/** The HMAC key lives in the database, generated once on first use. */
async function sessionSecret(): Promise<string> {
  if (cachedSecret) return cachedSecret
  await db.insert(portalSettings)
    .values({ key: 'session_secret', value: randomBytes(32).toString('hex') })
    .onConflictDoNothing()
  const [row] = await db.select().from(portalSettings).where(eq(portalSettings.key, 'session_secret'))
  cachedSecret = row.value
  return cachedSecret
}

async function sign(payload: string): Promise<string> {
  return createHmac('sha256', await sessionSecret()).update(payload).digest('hex')
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

async function issue(subject: string, days: number): Promise<{ token: string; expires: Date }> {
  const exp = Math.floor(Date.now() / 1000) + days * 86400
  const payload = `${subject}.${exp}`
  return { token: `${payload}.${await sign(payload)}`, expires: new Date(exp * 1000) }
}

async function verify(token: string | undefined): Promise<string | null> {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [subject, expStr, mac] = parts
  const exp = parseInt(expStr, 10)
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return null
  if (!safeEqual(mac, await sign(`${subject}.${expStr}`))) return null
  return subject
}

export function getCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('cookie') ?? ''
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return undefined
}

function cookie(name: string, value: string, expires: Date): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Expires=${expires.toUTCString()}; HttpOnly; Secure; SameSite=Lax`
}

export function clearCookie(name: string): string {
  return `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax`
}

export async function clientSessionCookie(clientId: number): Promise<string> {
  const { token, expires } = await issue(`c${clientId}`, CLIENT_SESSION_DAYS)
  return cookie(CLIENT_COOKIE, token, expires)
}

export async function adminSessionCookie(): Promise<string> {
  const { token, expires } = await issue('admin', ADMIN_SESSION_DAYS)
  return cookie(ADMIN_COOKIE, token, expires)
}

/** Returns the signed-in client row, or null. */
export async function getSessionClient(req: Request) {
  const subject = await verify(getCookie(req, CLIENT_COOKIE))
  if (!subject?.startsWith('c')) return null
  const id = parseInt(subject.slice(1), 10)
  if (!Number.isFinite(id)) return null
  const [client] = await db.select().from(portalClients).where(eq(portalClients.id, id))
  return client ?? null
}

export async function isAdmin(req: Request): Promise<boolean> {
  return (await verify(getCookie(req, ADMIN_COOKIE))) === 'admin'
}

/** Rejects a function call unless it carries a valid admin session. */
export function requireAdmin(handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> =>
    (await isAdmin(req)) ? handler(req) : error(401, 'Not signed in')
}

/**
 * Finds or creates the portal client for a website account. The email must be
 * verified: that is what makes it safe to attach a login our team set up earlier.
 * Returns 'unavailable' when the account service can't be reached.
 */
export async function clientForSupabaseToken(token: string): Promise<{ id: number } | 'invalid' | 'unavailable'> {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return 'unavailable'
  let res: Response
  try {
    res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } })
  } catch { return 'unavailable' }
  if (res.status >= 500 || res.status === 429) return 'unavailable'
  if (!res.ok) return 'invalid'
  const user = await res.json() as { id?: string; email?: string; email_confirmed_at?: string | null; user_metadata?: { artist_name?: unknown } }
  const email = str(user.email, 320).toLowerCase()
  if (!user.id || !email || !user.email_confirmed_at) return 'invalid'

  const seen = { lastLoginAt: new Date() }
  const [known] = await db.update(portalClients).set(seen)
    .where(eq(portalClients.supabaseUserId, user.id)).returning({ id: portalClients.id })
  if (known) return known

  const artist = str(user.user_metadata?.artist_name, 200)
  await db.insert(portalClients).values({
    name: artist || email.split('@')[0], company: artist, email, supabaseUserId: user.id,
    // Random until an admin issues a code; this client signs in with their account.
    accessCodeHash: hashAccessCode(generateAccessCode()), ...seen,
  }).onConflictDoNothing()
  await db.update(portalClients).set({ supabaseUserId: user.id, ...seen })
    .where(and(eq(portalClients.email, email), isNull(portalClients.supabaseUserId)))
  const [client] = await db.select({ id: portalClients.id }).from(portalClients).where(eq(portalClients.supabaseUserId, user.id))
  return client ?? 'invalid'
}

export function checkAdminPassword(password: string): 'ok' | 'wrong' | 'not_configured' {
  const expected = process.env.PORTAL_ADMIN_PASSWORD
  if (!expected) return 'not_configured'
  return password && safeEqual(password, expected) ? 'ok' : 'wrong'
}

// ── Access codes ─────────────────────────────────────────────────────────────
/** Human-friendly code like "GU-7KQ4-M9XP" (no ambiguous characters). */
export function generateAccessCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = randomBytes(8)
  const chars = Array.from(bytes, b => alphabet[b % alphabet.length])
  return `GU-${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`
}

function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function hashAccessCode(code: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(normalizeCode(code), salt, 32).toString('hex')
  return `${salt}:${hash}`
}

export function verifyAccessCode(code: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  return safeEqual(scryptSync(normalizeCode(code), salt, 32).toString('hex'), hash)
}

// ── Stripe ───────────────────────────────────────────────────────────────────
let stripeClient: Stripe | null = null
function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('Stripe is not configured (STRIPE_SECRET_KEY missing)')
  stripeClient ??= new Stripe(key)
  return stripeClient
}

type Campaign = typeof portalCampaigns.$inferSelect
type Client = typeof portalClients.$inferSelect

/**
 * Creates, finalizes and sends a Stripe invoice for the campaign budget.
 * On success the campaign moves to `awaiting_payment` with the hosted
 * invoice link saved. On failure the error is stored on the campaign so
 * an admin can see it and retry.
 */
export async function createInvoiceForCampaign(campaign: Campaign, client: Client): Promise<Campaign> {
  try {
    const s = stripe()
    let customerId = client.stripeCustomerId
    if (!customerId) {
      const customer = await s.customers.create({
        email: client.email,
        name: client.company || client.name,
        metadata: { portal_client_id: String(client.id) },
      })
      customerId = customer.id
      await db.update(portalClients).set({ stripeCustomerId: customerId }).where(eq(portalClients.id, client.id))
    }

    const invoice = await s.invoices.create({
      customer: customerId,
      collection_method: 'send_invoice',
      days_until_due: 7,
      auto_advance: false,
      pending_invoice_items_behavior: 'exclude',
      description: `GrounduP campaign: ${campaign.title}`,
      metadata: { portal_campaign_id: String(campaign.id) },
    })
    await s.invoiceItems.create({
      customer: customerId,
      invoice: invoice.id,
      amount: campaign.budgetCents,
      currency: 'usd',
      description: `Campaign budget — ${campaign.title} (${campaign.items.length} selections)`,
    })
    const finalized = await s.invoices.finalizeInvoice(invoice.id!, { auto_advance: false })
    try { await s.invoices.sendInvoice(invoice.id!) } catch (e) { console.warn('[portal] sendInvoice failed', e) }

    const [updated] = await db.update(portalCampaigns).set({
      status: 'awaiting_payment',
      stripeInvoiceId: finalized.id,
      invoiceUrl: finalized.hosted_invoice_url ?? null,
      invoiceNumber: finalized.number ?? null,
      invoiceError: null,
      updatedAt: new Date(),
    }).where(eq(portalCampaigns.id, campaign.id)).returning()

    await db.insert(portalUpdates).values({
      campaignId: campaign.id,
      kind: 'system',
      title: `Invoice ${finalized.number ?? ''} issued`.replace('  ', ' '),
      body: `Your invoice for ${formatUSD(campaign.budgetCents)} is ready. Your campaign starts as soon as payment is received.`,
    })
    return updated
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown Stripe error'
    console.error('[portal] invoice creation failed', message)
    const [updated] = await db.update(portalCampaigns)
      .set({ invoiceError: message, updatedAt: new Date() })
      .where(eq(portalCampaigns.id, campaign.id)).returning()
    return updated
  }
}

/**
 * Moves a campaign into the start sequence once payment lands. The status
 * guard in the WHERE clause makes this idempotent under concurrent calls.
 */
export async function markCampaignPaid(campaignId: number, note?: string): Promise<boolean> {
  const rows = await db.update(portalCampaigns)
    .set({ status: 'kickoff', paidAt: new Date(), updatedAt: new Date() })
    .where(and(eq(portalCampaigns.id, campaignId), inArray(portalCampaigns.status, ['submitted', 'awaiting_payment'])))
    .returning({ id: portalCampaigns.id })
  if (rows.length === 0) return false
  await db.insert(portalUpdates).values({
    campaignId,
    kind: 'milestone',
    title: 'Payment received: campaign kickoff',
    body: note ?? 'Thank you! Your campaign is now in the start sequence. The GrounduP team is building your strategy and lining up creators. Updates will appear here as the days go on.',
  })
  return true
}

/** Checks Stripe for any unpaid invoices on these campaigns and records payments. */
export async function syncPayments(campaigns: Campaign[]): Promise<boolean> {
  const pending = campaigns.filter(c => c.stripeInvoiceId && (c.status === 'awaiting_payment' || c.status === 'submitted'))
  if (pending.length === 0 || !process.env.STRIPE_SECRET_KEY) return false
  let changed = false
  await Promise.all(pending.map(async c => {
    try {
      const inv = await stripe().invoices.retrieve(c.stripeInvoiceId!)
      if (inv.status === 'paid' && await markCampaignPaid(c.id)) changed = true
    } catch (e) {
      console.warn('[portal] invoice sync failed', c.id, e instanceof Error ? e.message : e)
    }
  }))
  return changed
}


/** Campaigns (optionally for one client), newest first, each with its update timeline and schedule. */
export async function loadCampaignsWithUpdates(clientId?: number) {
  const campaigns = await db.select().from(portalCampaigns)
    .where(clientId === undefined ? undefined : eq(portalCampaigns.clientId, clientId))
    .orderBy(desc(portalCampaigns.createdAt))
  const ids = campaigns.map(c => c.id)
  const updates = ids.length
    ? await db.select().from(portalUpdates).where(inArray(portalUpdates.campaignId, ids)).orderBy(desc(portalUpdates.createdAt), desc(portalUpdates.id))
    : []
  const schedule = ids.length
    ? await db.select().from(portalSchedule).where(inArray(portalSchedule.campaignId, ids)).orderBy(asc(portalSchedule.scheduledAt), asc(portalSchedule.id))
    : []
  return campaigns.map(c => ({
    ...c,
    updates: updates.filter(u => u.campaignId === c.id),
    schedule: schedule.filter(e => e.campaignId === c.id),
  }))
}
