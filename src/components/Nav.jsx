import { NavLink } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

const links = [
  { to: '/', label: 'Portfolio', end: true },
  { to: '/ledger', label: 'Ledger' },
  { to: '/dividends', label: 'Dividends' },
  { to: '/deposits', label: 'Deposits' },
  { to: '/monthly-growth', label: 'Monthly Growth' },
]

export default function Nav() {
  return (
    <header className="border-b border-line bg-panel/60 backdrop-blur sticky top-0 z-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
  <div className="flex items-center gap-4 sm:gap-8 min-w-0">
    <div className="text-sm font-num tracking-widest text-mint uppercase shrink-0">Ledger</div>
    <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
      {links.map((l) => (
        <NavLink
          key={l.to}
          to={l.to}
          end={l.end}
          className={({ isActive }) =>
            `px-3 py-1.5 rounded-md text-sm font-medium transition whitespace-nowrap ${
              isActive ? 'bg-panel2 text-paper' : 'text-muted hover:text-paper'
            }`
          }
        >
          {l.label}
        </NavLink>
      ))}
    </nav>
  </div>
  <button
    onClick={() => supabase.auth.signOut()}
    className="text-xs text-muted hover:text-loss transition shrink-0"
  >
    Sign out
  </button>
</div>
    </header>
  )
}
