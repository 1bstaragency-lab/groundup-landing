import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Check } from 'lucide-react'
import { SignUpForm } from '../../components/auth/SignUpForm'
import { LoginForm } from '../../components/auth/LoginForm'

export function ClientAccess({ mode }: { mode: 'signup' | 'login' }) {
  const navigate = useNavigate()
  return (
    <main className="min-h-screen bg-[#090909] text-white lg:grid lg:grid-cols-2">
      <section className="p-7 sm:p-12 lg:p-16 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/10">
        <Link to="/" className="text-2xl font-black tracking-tight">Ground<span className="text-[#FFD700]">uP</span><span className="ml-3 text-[10px] uppercase tracking-[.2em] text-white/50">Client portal</span></Link>
        <div className="py-10 lg:py-24 max-w-lg">
          <p className="text-[#FFD700] text-xs font-bold uppercase tracking-[.25em] mb-5">Your next chapter starts here</p>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.05]">Your career.<br />One workspace.</h1>
          <p className="mt-6 text-white/60 leading-relaxed">Set up your account, manage your artist profile, and keep your next release moving.</p>
          <div className="mt-8 space-y-4 text-sm text-white/80">
            {['Create your personal sign-in', 'Confirm your email and get access', 'Build your profile and plan your rollout'].map(text => <p key={text} className="flex gap-3 items-center"><Check size={16} className="text-[#FFD700] shrink-0" />{text}</p>)}
          </div>
        </div>
        <Link to="/privacy" className="text-xs text-white/50 flex items-center gap-2">Privacy policy <ArrowUpRight size={12} /></Link>
      </section>
      <section aria-label={mode === 'signup' ? 'Client registration' : 'Client sign in'} className="p-7 sm:p-12 lg:p-16 flex items-center justify-center">
        <div className="w-full max-w-md">
          {mode === 'signup' ? <SignUpForm emailRedirectPath="/client" onSuccess={() => navigate('/dashboard/account', { replace: true })} onSwitchToLogin={() => navigate('/client/login')} />
            : <LoginForm emailRedirectPath="/client" onSuccess={() => navigate('/dashboard/account', { replace: true })} onSwitchToSignUp={() => navigate('/client/signup')} />}
        </div>
      </section>
    </main>
  )
}
