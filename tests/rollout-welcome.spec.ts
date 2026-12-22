import { test, expect, devices } from '@playwright/test'

test.use({ ...devices['iPhone 13'], defaultBrowserType: 'chromium' })

test('welcome plan is optional, saved, and editable on mobile', async ({ page }) => {
  let plan: Record<string, unknown> | null = null
  await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
  await page.route('**/api/portal/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/me')) return route.fulfill({ json: { client: { id: 7, name: 'Test Artist', company: 'Studio', email: 'artist@example.com' } } })
    if (path.endsWith('/rollout-plan')) {
      if (route.request().method() === 'POST') plan = { ...route.request().postDataJSON(), updatedAt: new Date().toISOString() }
      return route.fulfill({ json: { plan } })
    }
    if (path.endsWith('/campaigns')) return route.fulfill({ json: { campaigns: [] } })
    if (path.endsWith('/catalog')) return route.fulfill({ json: { influencers: [], services: [] } })
    return route.fulfill({ status: 400 })
  })
  await page.goto('/portal')
  const modal = page.getByRole('dialog', { name: 'Plan your year' })
  await expect(modal).toBeVisible()
  await modal.getByLabel('What are you working toward?').fill('Grow my EP audience')
  await modal.getByLabel('Where are you now?').selectOption('Building an audience')
  await modal.getByLabel('Comfortable annual planning range (optional)').selectOption('$5,000–$10,000')
  await modal.getByRole('button', { name: 'TikTok' }).tap()
  await modal.getByRole('button', { name: 'Save planning details' }).tap()
  await expect(modal).toHaveCount(0)
  expect(plan).toMatchObject({ goal: 'Grow my EP audience', status: 'complete', channels: ['TikTok'] })
  await page.reload()
  await expect(modal).toHaveCount(0)
  await page.getByRole('button', { name: 'Edit your yearly plan' }).tap()
  await expect(modal.getByLabel('What are you working toward?')).toHaveValue('Grow my EP audience')
  await modal.getByRole('button', { name: 'Cancel' }).tap()
  await expect(modal).toHaveCount(0)
})
