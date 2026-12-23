import { supabase } from './supabaseClient'

export async function platformRequest(endpoint: 'platform-fetch' | 'stats-refresh', body: object) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again to sync your platforms.')
  return fetch(`/.netlify/functions/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  })
}
