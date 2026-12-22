import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { api, ApiError, post } from '../../lib/portalApi';

/** Shared sign-in for /admin and /portal/admin: one password, one session. */
export function AdminLogin({ title, onDone }: { title: string; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);
  useEffect(() => {
    api<{ configured: boolean }>('/api/portal-admin/status').then(r => setConfigured(r.configured)).catch(() => {});
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await post('/api/portal-admin/login', { password }); onDone(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Couldn’t reach the server.'); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="max-w-xs mx-auto text-center py-20 space-y-3 text-white">
      <KeyRound size={20} className="text-[#FFD700] mx-auto mb-4" />
      <h1 className="font-black text-2xl tracking-tight mb-4">{title}</h1>
      {!configured && (
        <p className="text-[#FBBF24] text-xs leading-relaxed p-3 rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/[0.06]">
          Admin sign-in is locked until the <code>PORTAL_ADMIN_PASSWORD</code> environment variable is set in Netlify.
        </p>
      )}
      <input type="password" autoFocus autoComplete="current-password" aria-label="Admin password" placeholder="Admin password" value={password} onChange={e => setPassword(e.target.value)}
        className="w-full h-10 px-3.5 rounded-xl bg-white/[0.04] border border-white/10 text-sm outline-none focus:border-[#FFD700]/50 placeholder:text-white/35" />
      <button className="w-full h-10 rounded-full bg-[#FFD700] text-black text-xs font-black inline-flex items-center justify-center disabled:opacity-40" disabled={busy || !password}>{busy ? <Loader2 size={14} className="animate-spin" /> : 'Sign in'}</button>
      {err && <p role="alert" className="text-[#FF6B6B] text-xs">{err}</p>}
    </form>
  );
}
