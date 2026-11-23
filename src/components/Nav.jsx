import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

const links = [
  { to: '/', label: 'Portfolio', end: true },
  { to: '/ledger', label: 'Ledger' },
  { to: '/dividends', label: 'Dividends' },
  { to: '/deposits', label: 'Deposits' },
  { to: '/monthly-growth', label: 'Monthly Growth' },
  { to: '/price-calculator', label: 'Price Calculator' },
  { to: '/dividend-calculator', label: 'Dividend Calculator' },
]

export default function Nav() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()
  const currentLabel =
    links.find((l) => (l.end ? location.pathname === l.to : location.pathname.startsWith(l.to)))
      ?.label ?? ''

  // Lock body scroll while the drawer is open
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [drawerOpen])

  // Close on Escape
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') setDrawerOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <header className="border-b border-line bg-panel/60 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-8 min-w-0">
            {/* Hamburger — mobile only */}
            <button
              onClick={() => setDrawerOpen(true)}
              className="md:hidden -ml-2 p-2 text-muted hover:text-paper transition"
              aria-label="Open navigation menu"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>

            <span className="md:hidden text-sm font-medium text-paper truncate">
              {currentLabel}
            </span>

            {/* Desktop nav */}
            <nav className="hidden md:flex items-center gap-1">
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

      {/* Overlay */}
      <div
        onClick={() => setDrawerOpen(false)}
        className={`fixed inset-0 bg-black/50 z-20 transition-opacity duration-300 md:hidden ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Left drawer */}
      <aside
        className={`fixed top-0 left-0 h-full w-64 bg-panel border-r border-line z-30 flex flex-col
          transition-transform duration-300 ease-out md:hidden ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-line">
          <span className="text-xs font-num tracking-widest text-mint uppercase">Menu</span>
          <button
            onClick={() => setDrawerOpen(false)}
            className="p-1 text-muted hover:text-paper transition"
            aria-label="Close navigation menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <nav className="flex flex-col p-3 gap-1">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `px-4 py-2.5 rounded-lg text-sm font-medium transition ${
                  isActive ? 'bg-panel2 text-paper' : 'text-muted hover:text-paper hover:bg-panel2'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
      </aside>
    </>
  )
}