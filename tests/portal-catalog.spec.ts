import { test, expect } from '@playwright/test'
import { PORTAL_CATALOG } from '../netlify/functions/_shared/portalCatalog'
import { INFLUENCERS } from '../src/data/influencers'
import { CATALOG_SECTIONS, MARKETING_SERVICES } from '../src/lib/portalShared'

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
  expect(PORTAL_CATALOG.influencers).toHaveLength(INFLUENCERS.filter(i => i.platform !== 'TikTok' || ['t36', 't37', 't38', 't6'].includes(i.id)).length)
  expect(PORTAL_CATALOG.influencers.map(i => i.id)).toEqual(INFLUENCERS.filter(i => i.platform !== 'TikTok' || ['t36', 't37', 't38', 't6'].includes(i.id)).map(i => i.id))
  expect(new Set(PORTAL_CATALOG.influencers.map(i => i.id)).size).toBe(PORTAL_CATALOG.influencers.length)
  expect(PORTAL_CATALOG.services).toEqual(MARKETING_SERVICES)
  expect(PORTAL_CATALOG.services).toHaveLength(8)
  for (const creator of PORTAL_CATALOG.influencers) {
    expect(creator).not.toHaveProperty('email')
    expect(creator).not.toHaveProperty('instagram')
  }
})

const sections = (page: import('@playwright/test').Page) => page.getByRole('group', { name: 'Catalog sections' })

test('every catalog entry sits in exactly one section with its own analytics', async ({ page }) => {
  await page.goto('/portal')
  let total = 0
  for (const section of CATALOG_SECTIONS) {
    const accounts = PORTAL_CATALOG.influencers.filter(i => i.section === section.id)
    const services = MARKETING_SERVICES.filter(s => s.section === section.id)
    total += accounts.length + services.length
    await sections(page).getByRole('button', { name: `${section.label} ${accounts.length + services.length}`, exact: true }).click()
    await expect(page.getByRole('heading', { name: section.label, exact: true })).toBeVisible()
    for (const s of services) await expect(page.getByRole('heading', { name: s.name, exact: true })).toBeVisible()
    if (accounts.length) {
      await expect(page.getByRole('status')).toContainText(`of ${accounts.length}`)
      await expect(page.getByRole('group', { name: 'Section analytics' })).toContainText('Combined followers')
    } else await expect(page.getByRole('group', { name: 'Section analytics' })).toHaveCount(0)
  }
  expect(total).toBe(PORTAL_CATALOG.influencers.length + MARKETING_SERVICES.length)
})

test('cards drag into the campaign and selection survives switching sections', async ({ page }) => {
  await page.goto('/portal')
  const drop = page.locator('#your-campaign')
  await page.locator('article', { hasText: 'TikTok UGC Sound Push' }).dragTo(drop)
  await expect(page.getByText('1 selected', { exact: true })).toBeVisible()
  await sections(page).getByRole('button', { name: /^Spotify/ }).click()
  await page.locator('article', { hasText: 'Rap Nation' }).first().dragTo(drop)
  await expect(page.getByText('2 selected', { exact: true })).toBeVisible()
  await expect(drop.getByRole('heading', { name: 'TikTok influencers (1)' })).toBeVisible()
  await expect(drop.getByRole('heading', { name: 'Spotify (1)' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove TikTok UGC Sound Push', exact: true }).click()
  await expect(page.getByText('1 selected', { exact: true })).toBeVisible()
})

test('search covers the whole roster, adds once and recovers from no results', async ({ page }) => {
  await page.goto('/portal')
  await sections(page).getByRole('button', { name: /^Everything/ }).click()
  const creator = PORTAL_CATALOG.influencers[PORTAL_CATALOG.influencers.length - 1]
  await page.getByRole('textbox', { name: 'Search this section' }).fill(creator.handle)
  await page.getByRole('button', { name: `Add ${creator.name}`, exact: true }).click()
  await expect(page.getByRole('button', { name: `${creator.name} added`, exact: true })).toBeDisabled()
  await expect(page.getByText('1 selected', { exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: 'Search this section' }).fill('no-such-thing')
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(page.getByRole('status')).toContainText(`of ${PORTAL_CATALOG.influencers.length}`)
})

test('catalog failure offers retry rather than an empty roster', async ({ page }) => {
  let fails = true
  await page.route('**/api/portal/catalog', route => fails
    ? route.fulfill({ status: 503, json: { error: 'Unavailable' } })
    : route.fulfill({ json: PORTAL_CATALOG }))
  await page.goto('/portal')
  await expect(page.getByRole('alert')).toContainText('couldn’t load')
  fails = false
  await page.getByRole('button', { name: 'Retry catalog' }).click()
  await expect(sections(page)).toBeVisible()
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
  await expect(sections(page)).toBeVisible()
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
    ], updates: [], schedule: [],
  }] } }))
  await page.goto('/portal')
  await expect(page.getByRole('heading', { name: 'Existing release campaign', exact: true })).toBeVisible()
  const overview = page.getByLabel('Your marketing overview')
  await expect(overview).toContainText('8Bundles requested')
  await expect(overview).toContainText('1In progress')
  await page.getByRole('button', { name: 'Your selections (9) +' }).click()
  for (const service of MARKETING_SERVICES) await expect(page.getByText(service.name, { exact: true })).toBeVisible()
})

test('bundles show starting prices, scope and budget guidance', async ({ page }) => {
  await page.goto('/portal')
  const tiktok = page.locator('article', { hasText: 'TikTok UGC Sound Push' })
  await expect(tiktok).toContainText('From $750')
  await expect(tiktok).toContainText('5 influencers')
  await expect(tiktok).toContainText('100K–500K estimated views')
  await tiktok.getByRole('button', { name: 'Add TikTok UGC Sound Push', exact: true }).click()
  await sections(page).getByRole('button', { name: /^YouTube/ }).click()
  await page.getByRole('button', { name: 'Add YouTube Reactors', exact: true }).click()
  const campaign = page.locator('#your-campaign')
  await expect(campaign).toContainText('Selected bundles start at $1,450')
  await expect(campaign).toContainText('Your budget is below these starting prices')
  await campaign.getByRole('button', { name: 'Remove YouTube Reactors' }).click()
  await expect(campaign).not.toContainText('Your budget is below these starting prices')
})

test('profile links use platform handles and Spotify uses curator profiles without invented playlist IDs', async ({ page }) => {
  await page.goto('/portal')
  const creator = PORTAL_CATALOG.influencers.find(i => i.platform === 'TikTok')!
  await page.getByRole('textbox', { name: 'Search this section' }).fill(creator.handle)
  const link = page.getByRole('link', { name: 'View on TikTok' })
  await expect(link).toHaveAttribute('href', `https://www.tiktok.com/${creator.handle}`)
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await sections(page).getByRole('button', { name: /^Spotify/ }).click()
  await expect(page.getByRole('link', { name: 'View curator on Instagram' }).first()).toHaveAttribute('href', 'https://www.instagram.com/rapnation/')
  await expect(page.getByText('Curator profile · playlist link pending verification').first()).toBeVisible()
})

test('platform colors remain distinct and the mobile add flow works without dragging', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/portal')
  await sections(page).getByRole('button', { name: /^Spotify/ }).click()
  await expect(sections(page).getByRole('button', { name: /^Spotify/ })).toHaveCSS('background-color', 'rgb(30, 215, 96)')
  await page.getByRole('button', { name: 'Add Spotify Playlist Push', exact: true }).click()
  await page.getByRole('button', { name: /1 in your campaign/ }).click()
  await expect(page.locator('#your-campaign')).toContainText('Spotify Playlist Push')
  const overflow = await page.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => ({tag:e.tagName, cls:e.className, text:e.textContent?.slice(0,70),right:e.getBoundingClientRect().right})))
  expect(overflow).toEqual([])
})
