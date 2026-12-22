import { Link, useNavigate } from 'react-router-dom'
import { AuthOrbitPanel } from '../../components/auth/AuthOrbitPanel'
import { SignUpForm } from '../../components/auth/SignUpForm'
import { LoginForm } from '../../components/auth/LoginForm'
import { authLinkError } from '../../lib/authLinkError'

export function ClientAccess({ mode }: { mode: 'signup' | 'login' }) {
  const navigate = useNavigate()
  return (
    <main className="min-h-screen bg-[#090909] text-white lg:grid lg:grid-cols-2">
      <section aria-label="GroundUp platform wheel" className="hidden lg:block relative min-h-screen border-r border-white/10">
        <Link to="/" className="absolute top-8 left-8 z-20 text-sm font-bold text-white/70 hover:text-white">← Back to GrounduP</Link>
        <AuthOrbitPanel />
        <Link to="/privacy" className="absolute bottom-5 left-8 z-20 text-xs text-white/50">Privacy policy</Link>
      </section>
      <section aria-label={mode === 'signup' ? 'Client registration' : 'Client sign in'} className="p-7 sm:p-12 lg:p-16 flex items-center justify-center">
        <div className="w-full max-w-md">
          {mode === 'login' && authLinkError && <p role="alert" className="mb-6 rounded-xl border border-[#FFD700]/30 bg-[#FFD700]/[0.06] p-4 text-sm text-white/80">{authLinkError}</p>}
          {mode === 'signup' ? <SignUpForm emailRedirectPath="/client" onSuccess={() => navigate('/portal', { replace: true })} onSwitchToLogin={() => navigate('/client/login')} />
            : <LoginForm emailRedirectPath="/client" onSuccess={() => navigate('/portal', { replace: true })} onSwitchToSignUp={() => navigate('/client/signup')} />}
          {mode === 'login' && <p className="mt-6 text-center text-xs text-white/50">Got an access code from our team? <Link to="/portal" className="font-bold text-[#FFD700]">Use it here</Link></p>}
        </div>
      </section>
    </main>
  )
}
