import { test, expect, devices } from '@playwright/test'

test('Studio preview composes, sequences and reviews a campaign', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
  await page.goto('/studio-preview')
  await expect(page.getByRole('heading', { name: 'Campaign Studio.' })).toBeVisible()
  await page.getByRole('button', { name: 'Add', exact: true }).first().click()
  await page.getByRole('tab', { name: /Sequence/ }).click()
  await expect(page.getByRole('heading', { name: 'Choose your excerpt' })).toBeVisible()
  await page.getByRole('tab', { name: /Review/ }).click()
  await page.getByPlaceholder('Name your release').fill('Test release')
  await expect(page.getByText('TikTok UGC Sound Push')).toBeVisible()
})

test.describe('mobile', () => {
  test.use({ viewport: devices['iPhone 13'].viewport, hasTouch: true, isMobile: true })
  test('Studio navigation fits the viewport', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
    await page.goto('/studio-preview')
    await page.getByRole('tab', { name: /Sequence/ }).tap()
    await expect(page.getByRole('heading', { name: 'Sequence your rollout' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
})

test('sound picker decodes local audio and adjusts the excerpt', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
  await page.goto('/studio-preview')
  await page.getByRole('button', { name: 'Add', exact: true }).first().click()
  await page.getByRole('tab', { name: /Sequence/ }).click()
  const sampleRate = 8000, samples = sampleRate * 3
  const wav = Buffer.alloc(44 + samples * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + samples * 2, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28)
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(Math.sin(i * .2) * 9000), 44 + i * 2)
  await page.locator('input[type=file]').setInputFiles({ name: 'demo.wav', mimeType: 'audio/wav', buffer: wav })
  await expect(page.getByRole('slider', { name: 'Excerpt start' })).toBeVisible()
  await page.getByRole('slider', { name: 'Excerpt start' }).fill('1')
  await page.getByRole('tab', { name: /Review/ }).click()
  await expect(page.getByText(/Sound · demo.wav · 1.0–3.0s/)).toBeVisible()
})

test('channel filters and motion preference remain accessible', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
  await page.goto('/studio-preview')
  await page.getByRole('button', { name: 'TikTok', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'TikTok UGC Sound Push' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Spotify Playlist Push' })).toHaveCount(0)
  const motion = page.getByRole('button', { name: 'Reduce Studio motion' })
  await motion.click()
  await expect(motion).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(motion).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Add', exact: true }).first().click()
  await expect(page.getByText('1 selected')).toBeVisible()
})

test('system reduced motion is respected', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
  await page.goto('/studio-preview')
  await expect(page.getByRole('button', { name: 'Reduce Studio motion' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Add', exact: true }).first()).toBeVisible()
})
