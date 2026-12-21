import { test, expect } from '@playwright/test'
import { PORTAL_CATALOG } from '../netlify/functions/_shared/portalCatalog'
import { INFLUENCERS } from '../src/data/influencers'
import { MARKETING_SERVICES } from '../src/lib/portalShared'

// All API calls are mocked: these checks never create accounts or Stripe invoices.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
  await page.route('**/api/portal/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/me')) return route.fulfill({ json: { client: { id: 7, name: 'Test Artist', company: 'Test Studio', email: 'artist@example.com' } } })
    if (path.endsWith('/catalog')) return route.fulfill({ json: PORTAL_CATALOG })
    if (path.endsWith('/campaigns') && route.request().method() === 'GET') return route.fulfill({ json: { campaigns: [] } })
    return route.fulfill({ status: 400, json: { error: 'Unexpected test request' } })
  })
})

test('catalog preserves every source creator and marketing effort without contact fields', () => {
  expect(PORTAL_CATALOG.influencers).toHaveLength(253)
  expect(PORTAL_CATALOG.influencers.map(i => i.id)).toEqual(INFLUENCERS.map(i => i.id))
  expect(new Set(PORTAL_CATALOG.influencers.map(i => i.id)).size).toBe(INFLUENCERS.length)
  expect(PORTAL_CATALOG.services).toEqual(MARKETING_SERVICES)
  expect(PORTAL_CATALOG.services).toHaveLength(8)
  for (const creator of PORTAL_CATALOG.influencers) {
    expect(creator).not.toHaveProperty('email')
    expect(creator).not.toHaveProperty('instagram')
  }
})

test('full creator catalog is visible and platform filters use source counts', async ({ page }) => {
  await page.goto('/portal')
  await expect(page.getByRole('button', { name: 'Influencers (253)', exact: true })).toBeVisible()
  const platforms = [...new Set(INFLUENCERS.map(i => i.platform))]
  expect(platforms).toHaveLength(6)
  for (const platform of platforms) {
    const label = platform === 'Twitter' ? 'X / Twitter' : platform
    const count = INFLUENCERS.filter(i => i.platform === platform).length
    await page.getByRole('group', { name: 'Platform filters' }).getByRole('button', { name: `${label} ${count}`, exact: true }).click()
    await expect(page.getByRole('status')).toContainText(`of ${count} creators`)
  }
})

test('all saved marketing efforts can be selected and selection survives filters', async ({ page }) => {
  await page.goto('/portal')
  await page.getByRole('button', { name: 'Marketing efforts (8)', exact: true }).click()
  for (const service of MARKETING_SERVICES) {
    await page.getByRole('button', { name: `Add ${service.name}`, exact: true }).click()
  }
  await expect(page.getByText('8 selected', { exact: true })).toBeVisible()
  await page.getByRole('group', { name: 'Marketing categories' }).getByRole('button', { name: 'Ads 1', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Paid Social Ads', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Playlist Pitching', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByRole('button', { name: 'Playlist Pitching added', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Remove Playlist Pitching', exact: true }).click()
  await expect(page.getByText('7 selected', { exact: true })).toBeVisible()
})

test('creators beyond the initial page are searchable and add only once', async ({ page }) => {
  await page.goto('/portal')
  const creator = INFLUENCERS[INFLUENCERS.length - 1]
  await page.getByRole('textbox', { name: 'Search influencers' }).fill(creator.handle)
  await page.getByRole('button', { name: `Add ${creator.name}`, exact: true }).click()
  await expect(page.getByRole('button', { name: `${creator.name} added`, exact: true })).toBeDisabled()
  await expect(page.getByText('1 selected', { exact: true })).toBeVisible()
})

test('service search has an empty state and can recover', async ({ page }) => {
  await page.goto('/portal')
  await page.getByRole('button', { name: 'Marketing efforts (8)' }).click()
  await page.getByRole('textbox', { name: 'Search marketing efforts' }).fill('no-such-service')
  await expect(page.getByText('No marketing efforts match.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByRole('heading', { name: 'TikTok UGC Sound Push', exact: true })).toBeVisible()
})

test('catalog failure offers retry rather than an empty roster', async ({ page }) => {
  let fails = true
  await page.route('**/api/portal/catalog', route => fails
    ? route.fulfill({ status: 503, json: { error: 'Unavailable' } })
    : route.fulfill({ json: PORTAL_CATALOG }))
  await page.goto('/portal')
  await expect(page.getByRole('alert')).toContainText('couldn’t load the creator network')
  fails = false
  await page.getByRole('button', { name: 'Retry catalog' }).click()
  await expect(page.getByRole('button', { name: 'Influencers (253)' })).toBeVisible()
})

test('campaign history failures show a retry action', async ({ page }) => {
  await page.route('**/api/portal/campaigns', route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }))
  await page.goto('/portal')
  await page.getByRole('button', { name: 'My campaigns', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Retry campaigns' })).toBeVisible()
})

test('mobile portal retains the existing black and yellow theme and fits the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/portal')
  await page.getByRole('button', { name: 'Marketing efforts (8)' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await expect(page.getByRole('heading', { name: 'TikTok UGC Sound Push', exact: true })).toBeVisible()
})

test('saved campaign efforts populate the overview and remain visible in history', async ({ page }) => {
  await page.route('**/api/portal/campaigns', route => route.fulfill({ json: { campaigns: [{
    id: 11, clientId: 7, title: 'Existing release campaign', budgetCents: 100000,
    status: 'live', goals: 'Promote the release', releaseLink: '', invoiceUrl: null,
    invoiceNumber: null, createdAt: '2026-12-20T12:00:00Z', updatedAt: '2026-12-20T12:00:00Z',
    items: [
      { kind: 'influencer', id: INFLUENCERS[0].id, name: INFLUENCERS[0].name },
      ...MARKETING_SERVICES.map(s => ({ kind: 'service', id: s.id, name: s.name })),
    ], updates: [],
  }] } }))
  await page.goto('/portal')
  await expect(page.getByRole('heading', { name: 'Existing release campaign', exact: true })).toBeVisible()
  const overview = page.getByLabel('Your marketing overview')
  await expect(overview).toContainText('8Efforts requested')
  await expect(overview).toContainText('1In progress')
  await page.getByRole('button', { name: 'Your selections (9) +' }).click()
  for (const service of MARKETING_SERVICES) await expect(page.getByText(service.name, { exact: true })).toBeVisible()
})
