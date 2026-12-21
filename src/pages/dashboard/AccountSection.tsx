import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CheckCircle2, Copy, KeyRound, Mail, UserRound, CalendarDays, Music2 } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { CARD, DIM, FAINT, INK } from '../../lib/dashboard-theme'
import { GOLDD } from '../../lib/brand-tokens'

export function AccountSection() {
  const { user, profile, resetPasswordForEmail } = useAuth()
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const loginUrl = `${window.location.origin}/client/login`
  const name = profile?.artist_name || user?.artistName || 'Artist'
  const ready = Boolean(profile?.artist_name && profile?.genre)
  const cardStyle = { background: CARD, border: `1px solid ${FAINT}` }

  async function sendReset() {
    if (!user?.email || sending || sent) return
    setSending(true); setError(''); setNotice('')
    try {
      const result = await resetPasswordForEmail(user.email)
      if (result.error) setError(result.error)
      else { setSent(true); setNotice('Password reset requested. Check your inbox for the secure link.') }
    } catch { setError('We couldn’t send the reset link. Please try again.') }
    finally { setSending(false) }
  }

  async function copyAccess() {
    setError(''); setNotice('')
    try {
      await navigator.clipboard.writeText(`GrounduP client portal\n${loginUrl}\nEmail: ${user?.email ?? ''}`)
      setNotice('Sign-in link and email copied. Your password is not included.')
    } catch { setError('Copy is unavailable. Select your email and sign-in link below to copy them manually.') }
  }

  return (
    <div className="space-y-7 max-w-6xl mx-auto" style={{ color: INK }}>
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div><p className="text-xs font-bold uppercase tracking-[.25em] mb-3" style={{ color: GOLDD }}>Client workspace</p><h1 className="text-3xl sm:text-5xl font-black tracking-tight">Welcome, {name}.</h1><p className="mt-3 text-sm" style={{ color: DIM }}>Your access, profile, and next steps — all in one place.</p></div>
        <Link to="/dashboard/rollouts" className="inline-flex items-center gap-2 rounded-xl bg-[#FFD700] text-black px-5 py-3 text-sm font-bold">Plan a release <ArrowUpRight size={16} /></Link>
      </header>
      <section aria-label="Account overview" className="grid sm:grid-cols-3 gap-4">
        {[{ label: 'Account access', value: user?.emailConfirmed ? 'Email confirmed' : 'Signed in', icon: Mail }, { label: 'Artist profile', value: ready ? 'Profile saved' : 'Ready to set up', icon: UserRound }, { label: 'Current plan', value: profile ? profile.plan_tier || 'free' : 'Not loaded', icon: Music2 }].map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl p-5" style={cardStyle}><Icon size={19} style={{ color: GOLDD }} /><p className="text-xs mt-5 mb-1" style={{ color: DIM }}>{label}</p><p className="font-bold text-lg capitalize">{value}</p></div>
        ))}
      </section>
      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-5">
        <section className="rounded-3xl p-6 sm:p-8" style={cardStyle}>
          <div className="flex items-center gap-3 mb-6"><KeyRound size={20} style={{ color: GOLDD }} /><h2 className="font-bold text-xl">Your account access</h2></div>
          <dl className="space-y-5 text-sm"><div><dt style={{ color: DIM }}>Sign-in email</dt><dd className="font-semibold mt-1 break-all">{user?.email}</dd></div><div><dt style={{ color: DIM }}>Sign-in link</dt><dd className="font-semibold mt-1 break-all"><a href={loginUrl} className="underline underline-offset-4">{loginUrl}</a></dd></div><div><dt style={{ color: DIM }}>Password</dt><dd className="mt-1">Use the password you created for this account.</dd></div></dl>
          <p className="text-xs leading-relaxed mt-5" style={{ color: DIM }}>Keep your password private. You can request a secure reset link whenever you need to change it.</p>
          <div className="flex flex-wrap gap-3 mt-6"><button onClick={copyAccess} className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold" style={{ border: `1px solid ${FAINT}` }}><Copy size={14} />Copy sign-in details</button><button onClick={sendReset} disabled={sending || sent} className="rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-50" style={{ border: `1px solid ${FAINT}` }}>{sending ? 'Sending…' : sent ? 'Reset link requested' : 'Email password reset'}</button></div>
          {notice && <p role="status" className="text-sm mt-4" style={{ color: GOLDD }}>{notice}</p>}
          {error && <p role="alert" className="text-sm text-red-600 mt-4">{error}</p>}
        </section>
        <section className="rounded-3xl p-6 sm:p-8" style={cardStyle}>
          <p className="text-xs uppercase tracking-widest font-bold mb-3" style={{ color: GOLDD }}>Make yourself at home</p><h2 className="font-bold text-2xl mb-6">Your next steps</h2>
          <div className="space-y-3">
            <div className="flex gap-3 p-4 rounded-2xl" style={{ border: `1px solid ${FAINT}` }}><CheckCircle2 size={20} className="shrink-0" style={{ color: GOLDD }} /><div><p className="font-bold text-sm">Account created</p><p className="text-xs mt-1" style={{ color: DIM }}>You’re signed in to your personal workspace.</p></div></div>
            <Link to="/dashboard/profile" className="flex gap-3 p-4 rounded-2xl" style={{ border: `1px solid ${FAINT}` }}><UserRound size={20} className="shrink-0" style={{ color: GOLDD }} /><div className="flex-1"><p className="font-bold text-sm">{ready ? 'Manage your artist profile' : 'Complete your artist profile'}</p><p className="text-xs mt-1" style={{ color: DIM }}>Add your artist details and connect your platforms.</p></div><ArrowUpRight size={16} /></Link>
            <Link to="/dashboard/scheduler" className="flex gap-3 p-4 rounded-2xl" style={{ border: `1px solid ${FAINT}` }}><CalendarDays size={20} className="shrink-0" style={{ color: GOLDD }} /><div className="flex-1"><p className="font-bold text-sm">Plan your next campaign</p><p className="text-xs mt-1" style={{ color: DIM }}>Organize the work behind your next release.</p></div><ArrowUpRight size={16} /></Link>
          </div>
        </section>
      </div>
    </div>
  )
}
