import { test, expect, devices } from '@playwright/test'
import { normalizeIntent, rankCampaign } from '../netlify/functions/_shared/campaignAssistant'
import { PORTAL_CATALOG } from '../netlify/functions/_shared/portalCatalog'

test('recommendations stay within catalog and respect audience and bundle limits', () => {
  const intent = normalizeIntent({ sections: ['tiktok', 'invalid'], keywords: [], maxFollowers: 50000, budget: 800 })
  expect(intent.sections).toEqual(['tiktok'])
  const suggestions = rankCampaign(intent, PORTAL_CATALOG)
  for (const suggestion of suggestions) {
    if (suggestion.kind === 'influencer') {
      const creator = PORTAL_CATALOG.influencers.find(i => i.id === suggestion.id)!
      expect(creator.section).toBe('tiktok')
      expect(creator.metricsVerified).not.toBe(false)
      expect(creator.followers).toBeLessThanOrEqual(50000)
    } else {
      const bundle = PORTAL_CATALOG.services.find(s => s.id === suggestion.id)!
      expect(bundle.section).toBe('tiktok')
      expect(bundle.startingPrice ?? 0).toBeLessThanOrEqual(800)
    }
  }
  expect(suggestions.some(s => s.id === 'svc-tiktok-ugc')).toBe(true)
})

test.describe('mobile assistant', () => {
  test.use({ viewport: devices['iPhone 13'].viewport, hasTouch: true, isMobile: true })
  test('generates suggestions and adds a bundle for review', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
    await page.route('**/api/portal/**', route => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/me')) return route.fulfill({ json: { client: { id: 7, name: 'Artist', email: 'artist@example.com', company: '' } } })
      if (path.endsWith('/catalog')) return route.fulfill({ json: PORTAL_CATALOG })
      if (path.endsWith('/campaigns')) return route.fulfill({ json: { campaigns: [] } })
      if (path.endsWith('/campaign-suggestions')) return route.fulfill({ json: {
        summary: 'Promote a rock release on TikTok.',
        suggestions: [{ kind: 'service', id: 'svc-tiktok-ugc', reason: 'Matches TikTok.' }],
      } })
      return route.fulfill({ status: 400 })
    })
    await page.goto('/portal')
    await page.getByRole('button', { name: /Campaign assistant/ }).click()
    const dialog = page.getByRole('dialog', { name: 'What are you promoting?' })
    await dialog.getByLabel('Your brief').fill('Promote a rock song on TikTok')
    await dialog.getByRole('button', { name: 'Generate suggestions' }).click()
    await expect(dialog.getByText('Promote a rock release on TikTok.')).toBeVisible()
    await dialog.getByRole('button', { name: '+ Add' }).click()
    await expect(dialog.getByRole('button', { name: 'Added' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Return to campaign' }).click()
    await page.getByRole('button', { name: 'Review campaign' }).click()
    await expect(page.getByRole('button', { name: 'Remove TikTok UGC Sound Push' })).toBeVisible()
  })
})
