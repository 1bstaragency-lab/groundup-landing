import { useState, useEffect, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Eye, EyeOff, Loader2, Mail, Lock, Mic2 } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { LiquidButton } from '../ui/liquid-glass-button'

interface SignUpFormProps {
  onSuccess: () => void
  onSwitchToLogin: () => void
  emailRedirectPath?: "/client" | "/dashboard"
}

export function SignUpForm({ onSuccess, onSwitchToLogin, emailRedirectPath = "/dashboard" }: SignUpFormProps) {
  const { signUp, resendVerificationEmail, resetPasswordForEmail } = useAuth()
  const [formData, setFormData] = useState({ artistName: '', email: '', password: '', confirmPassword: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [pendingEmail, setPendingEmail] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [notice, setNotice] = useState('')
  const [existingEmail, setExistingEmail] = useState('')

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown(value => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function handleResend() {
    if (loading || cooldown > 0) return
    setLoading(true)
    setError(null)
    setNotice('')
    try {
      const result = await resendVerificationEmail(pendingEmail, emailRedirectPath)
      if (result.error) setError(result.error)
      else { setNotice('Verification email requested. Check your inbox and spam folder.'); setCooldown(60) }
    } catch { setError('Unable to send the email. Please try again.') }
    finally { setLoading(false) }
  }

  async function handleReset() {
    if (loading || notice) return
    setLoading(true)
    setError(null)
    try {
      const result = await resetPasswordForEmail(existingEmail)
      if (result.error) setError(result.error)
      else setNotice('Password reset requested. Check your inbox and spam folder.')
    } catch { setError('Unable to send the email. Please try again.') }
    finally { setLoading(false) }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (!formData.artistName.trim()) { setError('Please enter your artist name.'); return }
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    if (loading) return
    setLoading(true)
    try {
      const result = await signUp({
        email: formData.email.trim(), password: formData.password,
        artistName: formData.artistName.trim(), emailRedirectPath,
      })
      if (result.error) { setError(result.error); return }
      if (result.alreadyRegistered) {
        setExistingEmail(formData.email.trim())
        setFormData(value => ({ ...value, password: '', confirmPassword: '' }))
        return
      }
      if (result.needsEmailConfirmation) {
        setPendingEmail(formData.email.trim())
        setFormData(value => ({ ...value, password: '', confirmPassword: '' }))
        setCooldown(60)
        return
      }
      onSuccess()
    } catch { setError('Unable to create your account. Please try again.') }
    finally { setLoading(false) }
  }

  if (existingEmail) return (
    <div className="w-full text-white space-y-6">
      <Mail className="text-[#FFD700]" size={36} />
      <h1 className="text-3xl font-black">You already have an account</h1>
      <p className="text-white/70 leading-relaxed"><strong className="break-all">{existingEmail}</strong> is already registered and confirmed, so no verification email was sent. Sign in with your existing password, or reset it if you don’t remember it.</p>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {notice && <p role="status" className="text-[#FFD700]">{notice}</p>}
      <button onClick={onSwitchToLogin} className="w-full rounded-xl bg-[#FFD700] text-black p-4 font-bold">Sign in</button>
      <button onClick={handleReset} disabled={loading || Boolean(notice)} className="w-full rounded-xl border border-white/15 p-4 font-bold disabled:opacity-50">{loading ? 'Sending…' : 'Email me a password reset'}</button>
      <button onClick={() => { setExistingEmail(''); setNotice(''); setError(null) }} className="w-full text-[#FFD700] font-bold">Use a different email</button>
    </div>
  )

  if (pendingEmail) return (
    <div className="w-full text-white space-y-6">
      <Mail className="text-[#FFD700]" size={36} />
      <h1 className="text-3xl font-black">Check your inbox</h1>
      <p className="text-white/70 leading-relaxed">We sent a confirmation link to <strong className="break-all">{pendingEmail}</strong>. Open it to activate your account. If it isn’t there in a few minutes, check spam or resend it below.</p>
      <div className="rounded-2xl border border-white/10 p-5 text-sm text-white/70">
        Your sign-in email is <strong className="text-white break-all">{pendingEmail}</strong>. Use the password you just created after confirming your email.
      </div>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {notice && <p role="status" className="text-[#FFD700]">{notice}</p>}
      <button onClick={handleResend} disabled={loading || cooldown > 0} className="w-full rounded-xl bg-[#FFD700] text-black p-4 font-bold disabled:opacity-50">
        {loading ? 'Sending…' : cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend confirmation email'}
      </button>
      <button onClick={onSwitchToLogin} className="w-full text-[#FFD700] font-bold">Back to sign in</button>
    </div>
  )

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="w-full"
    >
      {/* Header */}
      <div className="mb-10">
        <img
          src="/gu-icon.png"
          alt="GrounduP"
          className="h-12 w-auto mb-8 lg:hidden"
          onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
        />
        <p className="text-[#FFD700] text-[10px] font-black uppercase tracking-[0.35em] mb-3">
          Get started
        </p>
        <h2 className="text-4xl font-black text-white tracking-tighter uppercase leading-none mb-2">
          Create Account
        </h2>
        <p className="text-white/30 text-sm font-medium">
          Join the next generation of artist OS.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Artist Name */}
        <div className="relative group">
          <Mic2
            size={14}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-[#FFD700] transition-colors pointer-events-none z-10"
          />
          <input
            type="text"
            placeholder="Artist name"
            aria-label="Artist name" autoComplete="nickname"
            required
            value={formData.artistName}
            onChange={e => setFormData({ ...formData, artistName: e.target.value })}
            className="w-full bg-zinc-900/60 border border-white/[0.06] rounded-2xl py-3.5 pl-11 pr-5 text-white text-sm font-medium outline-none focus:border-[#FFD700]/35 focus:bg-zinc-900/90 transition-[border-color,background] placeholder:text-white/20"
          />
        </div>

        {/* Email */}
        <div className="relative group">
          <Mail
            size={14}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-[#FFD700] transition-colors pointer-events-none z-10"
          />
          <input
            type="email"
            placeholder="Email address"
            aria-label="Email address" autoComplete="email"
            required
            value={formData.email}
            onChange={e => setFormData({ ...formData, email: e.target.value })}
            className="w-full bg-zinc-900/60 border border-white/[0.06] rounded-2xl py-3.5 pl-11 pr-5 text-white text-sm font-medium outline-none focus:border-[#FFD700]/35 focus:bg-zinc-900/90 transition-[border-color,background] placeholder:text-white/20"
          />
        </div>

        {/* Password */}
        <div className="relative group">
          <Lock
            size={14}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-[#FFD700] transition-colors pointer-events-none z-10"
          />
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Password (min 6 characters)"
            aria-label="Password" autoComplete="new-password" minLength={6}
            required
            value={formData.password}
            onChange={e => setFormData({ ...formData, password: e.target.value })}
            className="w-full bg-zinc-900/60 border border-white/[0.06] rounded-2xl py-3.5 pl-11 pr-12 text-white text-sm font-medium outline-none focus:border-[#FFD700]/35 focus:bg-zinc-900/90 transition-[border-color,background] placeholder:text-white/20"
          />
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword(v => !v)}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white/20 hover:text-white/60 transition-colors"
          >
            {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>

        {/* Confirm Password */}
        <div className="relative group">
          <Lock
            size={14}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-[#FFD700] transition-colors pointer-events-none z-10"
          />
          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Confirm password"
            aria-label="Confirm password" autoComplete="new-password"
            required
            value={formData.confirmPassword}
            onChange={e => setFormData({ ...formData, confirmPassword: e.target.value })}
            className="w-full bg-zinc-900/60 border border-white/[0.06] rounded-2xl py-3.5 pl-11 pr-5 text-white text-sm font-medium outline-none focus:border-[#FFD700]/35 focus:bg-zinc-900/90 transition-[border-color,background] placeholder:text-white/20"
          />
        </div>

        {/* Error */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/20"
          >
            <p role="alert" className="text-red-400 text-xs font-bold">{error}</p>
          </motion.div>
        )}

        {/* Submit */}
        <div className="pt-2">
          <LiquidButton type="submit" disabled={loading} className="w-full justify-center">
            {loading ? (
              <span className="flex items-center gap-2">
                <Loader2 size={14} className="animate-spin" /> Creating Account...
              </span>
            ) : (
              'Create Account'
            )}
          </LiquidButton>
        </div>
      </form>

      {/* Divider */}
      <div className="flex items-center gap-4 my-6">
        <div className="flex-1 h-px bg-white/5" />
        <span className="text-white/20 text-[10px] font-black uppercase tracking-widest">or</span>
        <div className="flex-1 h-px bg-white/5" />
      </div>

      {/* Switch to login */}
      <p className="text-center text-white/30 text-[11px] font-bold">
        Already have an account?{' '}
        <button
          onClick={onSwitchToLogin}
          className="text-[#FFD700] hover:text-[#FFD700]/80 font-black uppercase tracking-widest text-[10px] transition-colors"
        >
          Sign In
        </button>
      </p>
    </motion.div>
  )
}
