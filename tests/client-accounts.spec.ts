import { expect, test, type Page } from '@playwright/test'

const user = {
  id: '00000000-0000-4000-8000-000000000001', email: 'artist@example.com',
  aud: 'authenticated', role: 'authenticated', email_confirmed_at: '2026-12-21T12:00:00Z',
  user_metadata: { artist_name: 'Test Artist', must_change_password: false }, app_metadata: {},
  created_at: '2026-12-21T12:00:00Z',
}
const session = { access_token: 'test-access-token', refresh_token: 'test-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('gup_splash_shown', '1'))
  await page.route('**/.netlify/functions/**', route => route.fulfill({ json: { ok: true, skipped: true } }))
  await page.route('**/api/portal/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/me')) return route.fulfill({ json: { client: { id: 1, name: 'Test Artist', company: 'Test Artist', email: user.email } } })
    if (path.endsWith('/catalog')) return route.fulfill({ json: { influencers: [], services: [] } })
    if (path.endsWith('/campaigns')) return route.fulfill({ json: { campaigns: [] } })
    return route.fulfill({ json: { ok: true } })
  })
  await page.route('https://portal-test.supabase.co/**', route => {
    const url = route.request().url()
    if (url.includes('/auth/v1/user')) return route.fulfill({ json: user })
    if (url.includes('/artist_preferences')) return route.fulfill({ json: { user_id: user.id, artist_name: 'Test Artist', genre: 'Hip Hop', plan_tier: 'free' } })
    return route.fulfill({ json: {} })
  })
})

async function fillSignup(page: Page) {
  await page.goto('/client/signup')
  await page.getByRole('textbox', { name: 'Artist name' }).fill('Test Artist')
  await page.getByRole('textbox', { name: 'Email address' }).fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill('a-private-test-password')
  await page.getByLabel('Confirm password', { exact: true }).fill('a-private-test-password')
}

async function authenticate(page: Page, temporary = false) {
  await page.addInitScript(({ session, temporary }) => {
    localStorage.setItem('sb-portal-test-auth-token', JSON.stringify({ ...session, user: { ...session.user, user_metadata: { ...session.user.user_metadata, must_change_password: temporary } } }))
  }, { session, temporary })
}

test('public signup and client signup remain available', async ({ page }) => {
  await page.goto('/signup')
  await expect(page).toHaveURL(/\/signup$/)
  await page.goto('/client/signup')
  await expect(page.getByRole('button', { name: 'Create Account' })).toBeVisible()
})

test('signup without session waits for email confirmation and clears passwords', async ({ page }) => {
  let redirect = ''
  await page.route('**/auth/v1/signup**', route => {
    redirect = new URL(route.request().url()).searchParams.get('redirect_to') || ''
    return route.fulfill({ json: { ...user, email_confirmed_at: null } })
  })
  await fillSignup(page)
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Resend email in/ })).toBeDisabled()
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0)
  expect(redirect).toBe('http://127.0.0.1:4173/client')
  await expect(page).toHaveURL(/\/client\/signup$/)
})

test('signup with an already confirmed email says no email was sent and offers a reset', async ({ page }) => {
  // Supabase reports success with no identities and sends nothing in this case.
  await page.route('**/auth/v1/signup**', route => route.fulfill({ json: { ...user, email_confirmed_at: null, identities: [] } }))
  let reset = ''
  await page.route('**/auth/v1/recover**', route => { reset = route.request().postDataJSON().email; return route.fulfill({ json: {} }) })
  await fillSignup(page)
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page.getByRole('heading', { name: 'You already have an account' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Check your inbox' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Email me a password reset' }).click()
  await expect(page.getByRole('status')).toContainText('Password reset requested')
  expect(reset).toBe(user.email)
})

test('an expired email link explains itself on the sign-in page', async ({ page }) => {
  await page.goto('/client#error=access_denied&error_code=otp_expired&error_description=x')
  await expect(page).toHaveURL(/\/client\/login/)
  await expect(page.getByRole('alert')).toContainText('expired or was already used')
})

test('signup errors remain actionable', async ({ page }) => {
  await page.route('**/auth/v1/signup**', route => route.fulfill({ status: 429, json: { msg: 'Please wait before trying again.' } }))
  await fillSignup(page)
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page.getByRole('alert')).toContainText('Please wait')
  await expect(page.getByRole('button', { name: 'Create Account' })).toBeEnabled()
})

test('signed-out clients cannot open account details', async ({ page }) => {
  await page.goto('/client')
  await expect(page).toHaveURL(/\/client\/login$/)
  await page.goto('/dashboard/account')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('Your account access', { exact: true })).toHaveCount(0)
})

test('authenticated client sees account details and can request a reset', async ({ page }) => {
  await authenticate(page)
  let requestedEmail = ''
  await page.route('**/auth/v1/recover**', route => {
    requestedEmail = route.request().postDataJSON().email
    return route.fulfill({ json: {} })
  })
  await page.goto('/client')
  await expect(page).toHaveURL(/\/portal$/)
  await page.getByRole('link', { name: 'Account', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard\/account$/)
  await expect(page.getByRole('heading', { name: 'Welcome, Test Artist.' })).toBeVisible()
  await expect(page.getByText('artist@example.com', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Email password reset' }).click()
  await expect(page.getByRole('status')).toContainText('Password reset requested')
  expect(requestedEmail).toBe(user.email)
  await expect(page.getByRole('button', { name: 'Reset link requested' })).toBeDisabled()
})

test('temporary-password clients are sent to password setup', async ({ page }) => {
  await authenticate(page, true)
  await page.goto('/client')
  await expect(page).toHaveURL(/\/reset-password$/)
  await expect(page.getByRole('heading', { name: 'Set Your Password' })).toBeVisible()
})

test('mobile signup fits the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/client/signup')
  await expect(page.getByRole('button', { name: 'Create Account' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('client login opens the campaign dashboard', async ({ page }) => {
  await page.route('**/auth/v1/token**', route => route.fulfill({ json: session }))
  await page.goto('/client/login')
  await page.getByRole('textbox', { name: 'Email address' }).fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill('a-private-test-password')
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page).toHaveURL(/\/portal$/)
  await expect(page.getByText('artist@example.com')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /Your sound/ })).toBeVisible()
})

test('signup with an immediate session enters the campaign dashboard', async ({ page }) => {
  await page.route('**/auth/v1/signup**', route => route.fulfill({ json: session }))
  await fillSignup(page)
  await page.getByRole('button', { name: 'Create Account' }).click()
  await expect(page).toHaveURL(/\/portal$/)
})

test('mobile account dashboard fits and supports profile navigation', async ({ page }) => {
  await authenticate(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/dashboard/account')
  await expect(page.getByRole('heading', { name: 'Your account access' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await expect(page.getByRole('link', { name: /Manage your artist profile/ })).toHaveAttribute('href', '/dashboard/profile')
})

test('client sign-in restores the animated platform wheel and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/client/login')
  const wheel = page.getByRole('region', { name: 'GroundUp platform wheel' })
  await expect(wheel).toBeVisible()
  await expect(wheel.getByRole('img', { name: 'GrounduP', exact: true })).toBeVisible()
  await expect(wheel.getByRole('img', { name: 'Spotify', exact: true })).toBeVisible()
  await expect(wheel.locator('[style*="orbit-cw"]').first()).toHaveCSS('animation-name', 'orbit-cw')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(wheel.locator('[style*="orbit-cw"]').first()).toHaveCSS('animation-name', 'none')
})
