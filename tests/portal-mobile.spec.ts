import { test, expect, devices } from '@playwright/test'
import { PORTAL_CATALOG } from '../netlify/functions/_shared/portalCatalog'

test.use({ ...devices['iPhone 13'], defaultBrowserType: 'chromium' })

test('mobile campaign browsing and review work with touch', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
  await page.route('**/api/portal/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/me')) return route.fulfill({ json: { client: { id: 7, name: 'Test Artist', company: 'Studio', email: 'artist@example.com' } } })
    if (path.endsWith('/catalog')) return route.fulfill({ json: PORTAL_CATALOG })
    if (path.endsWith('/campaigns')) return route.fulfill({ json: { campaigns: [] } })
    return route.fulfill({ status: 400 })
  })
  await page.goto('/portal')
  const channel = page.getByLabel('Marketing channel', { exact: true })
  await expect(channel).toBeVisible()
  await channel.selectOption('tiktok')
  await expect(page.getByRole('heading', { name: 'TikTok influencers' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const card = page.locator('article').filter({ hasText: 'TikTok UGC Sound Push' }).first()
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: /Add TikTok UGC Sound Push/ }).tap()
  await page.getByRole('button', { name: 'Review campaign' }).tap()
  await expect(page.getByText('1 selected', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Remove TikTok UGC Sound Push' }).tap()
  await expect(page.getByText('0 selected', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Browse marketing', exact: true }).tap()
  await expect(card).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
