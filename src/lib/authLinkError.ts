/**
 * Supabase sends people back with #error_code=… when an email link is expired or
 * already used. Read it once at load, before a redirect drops the hash.
 */
const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))

export const authLinkError: string | null = !params.get('error')
  ? null
  : params.get('error_code') === 'otp_expired'
    ? 'That email link has expired or was already used. Try signing in. If your email still isn’t confirmed, you can resend the link from here.'
    : 'We couldn’t verify that email link. Try signing in to request a new one.'
