import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

// You only ever see this screen once per device — Supabase persists the session
// in localStorage and silently refreshes it after that. There is exactly one
// account: the one you create for yourself in the Supabase dashboard (see README).
export default function AuthGate({ children }) {
  const [session, setSession] = useState(undefined) // undefined = loading
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => setSession(sess))
    return () => sub.subscription.unsubscribe()
  }, [])

  async function handleLogin(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError(error.message)
    setBusy(false)
  }

  if (session === undefined) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ink text-muted font-num text-sm">
        loading…
      </div>
    )
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ink px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-panel border border-line rounded-xl p-8 space-y-5"
        >
          <div>
            <div className="text-xs tracking-widest text-mint font-num uppercase">Portfolio Ledger</div>
            <h1 className="text-2xl font-display font-semibold text-paper mt-1">Sign in</h1>
          </div>
          <div className="space-y-3">
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-panel2 border border-line rounded-lg px-3 py-2.5 text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-mint"
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-panel2 border border-line rounded-lg px-3 py-2.5 text-paper placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-mint"
              required
            />
          </div>
          {error && <p className="text-loss text-sm">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full bg-mint text-ink font-semibold rounded-lg py-2.5 hover:opacity-90 disabled:opacity-50 transition"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    )
  }

  return children
}
