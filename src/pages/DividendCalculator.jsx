import { useEffect, useState, useMemo } from 'react'
import { supabase } from '../lib/supabaseClient'
import { fmtMoney, fmtPct } from '../lib/format'
import StatCard from '../components/StatCard'

const LOCAL_STORAGE_KEY = 'portfolio_dps_estimates_v1'

export default function DividendCalculator() {
  const [holdings, setHoldings] = useState([])
  const [brokerages, setBrokerages] = useState([])
  const [loading, setLoading] = useState(true)

  // Filter states
  const [tab, setTab] = useState('combined') // 'combined' | brokerage code
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'with_dividend' | 'zero_dividend'
  const [sortField, setSortField] = useState('net_dividend')
  const [sortAsc, setSortAsc] = useState(false)

  // Map of symbol -> DPS (Dividend Per Share in BDT)
  const [dpsMap, setDpsMap] = useState(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  useEffect(() => {
    async function load() {
      setLoading(true)
      const [h, b] = await Promise.all([
        supabase.from('v_holdings').select('*').order('symbol'),
        supabase.from('brokerages').select('*').order('code'),
      ])
      setHoldings(h.data ?? [])
      setBrokerages(b.data ?? [])
      setLoading(false)
    }
    load()
  }, [])

  // Persist dpsMap to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(dpsMap))
    } catch (e) {
      console.error('Failed to save dividend map to localStorage:', e)
    }
  }, [dpsMap])

  function handleDpsChange(symbol, value) {
    setDpsMap((prev) => ({
      ...prev,
      [symbol]: value,
    }))
  }

  function handleClearAll() {
    if (!confirm('Reset all entered dividend estimates to 0?')) return
    setDpsMap({})
  }

  // Aggregate holdings if combined, or filter by active brokerage tab
  const activeHoldings = useMemo(() => {
    const raw = tab === 'combined'
      ? holdings
      : holdings.filter((h) => h.brokerage_code === tab)

    if (tab !== 'combined') {
      return raw.map((h) => {
        const dps = Number(dpsMap[h.symbol] || 0)
        const units = Number(h.units || 0)
        const gross = units * dps
        const tax = gross * 0.15 // flat 15% tax
        const net = gross - tax
        const ltp = Number(h.last_price || 0)
        const avgCost = Number(h.avg_cost || 0)
        const yieldMkt = ltp > 0 ? (dps / ltp) : 0
        const yieldCost = avgCost > 0 ? (dps / avgCost) : 0
        const marketValue = Number(h.current_value || (units * ltp))

        return {
          ...h,
          dps,
          gross_dividend: gross,
          tax_amount: tax,
          net_dividend: net,
          yield_mkt: yieldMkt,
          yield_cost: yieldCost,
          current_value: marketValue,
        }
      })
    }

    // Combined: group by symbol
    const grouped = {}
    for (const h of raw) {
      const sym = h.symbol
      if (!grouped[sym]) {
        grouped[sym] = {
          symbol: sym,
          sector: h.sector,
          units: 0,
          total_cost: 0,
          current_value: 0,
          last_price: Number(h.last_price || 0),
          brokerages: [],
        }
      }
      grouped[sym].units += Number(h.units || 0)
      grouped[sym].total_cost += Number(h.total_cost || 0)
      grouped[sym].current_value += Number(h.current_value || 0)
      if (h.brokerage_code && !grouped[sym].brokerages.includes(h.brokerage_code)) {
        grouped[sym].brokerages.push(h.brokerage_code)
      }
    }

    return Object.values(grouped).map((item) => {
      const dps = Number(dpsMap[item.symbol] || 0)
      const units = item.units
      const gross = units * dps
      const tax = gross * 0.15 // flat 15% tax
      const net = gross - tax
      const ltp = item.last_price
      const avgCost = units > 0 ? (item.total_cost / units) : 0
      const yieldMkt = ltp > 0 ? (dps / ltp) : 0
      const yieldCost = avgCost > 0 ? (dps / avgCost) : 0

      return {
        ...item,
        avg_cost: avgCost,
        dps,
        gross_dividend: gross,
        tax_amount: tax,
        net_dividend: net,
        yield_mkt: yieldMkt,
        yield_cost: yieldCost,
      }
    })
  }, [holdings, tab, dpsMap])

  // Filtered and sorted holdings
  const filteredHoldings = useMemo(() => {
    return activeHoldings
      .filter((h) => {
        if (search.trim()) {
          const q = search.trim().toUpperCase()
          const sym = (h.symbol || '').toUpperCase()
          const sec = (h.sector || '').toUpperCase()
          if (!sym.includes(q) && !sec.includes(q)) return false
        }
        if (statusFilter === 'with_dividend' && (h.dps || 0) <= 0) {
          return false
        }
        if (statusFilter === 'zero_dividend' && (h.dps || 0) > 0) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        let valA = a[sortField]
        let valB = b[sortField]

        if (sortField === 'symbol' || sortField === 'sector') {
          valA = (valA || '').toLowerCase()
          valB = (valB || '').toLowerCase()
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
        }

        valA = Number(valA || 0)
        valB = Number(valB || 0)
        return sortAsc ? valA - valB : valB - valA
      })
  }, [activeHoldings, search, statusFilter, sortField, sortAsc])

  function handleSort(field) {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(field === 'symbol' || field === 'sector' ? true : false)
    }
  }

  // Summary Metrics over all active holdings (regardless of table filter)
  const totals = useMemo(() => {
    let totalGross = 0
    let totalTax = 0
    let totalNet = 0
    let totalMarketValue = 0
    let totalCostBasis = 0

    for (const h of activeHoldings) {
      totalGross += h.gross_dividend
      totalTax += h.tax_amount
      totalNet += h.net_dividend
      totalMarketValue += Number(h.current_value || 0)
      totalCostBasis += Number(h.total_cost || 0)
    }

    const monthlyNet = totalNet / 12
    const portfolioNetYieldMkt = totalMarketValue > 0 ? (totalNet / totalMarketValue) : 0
    const portfolioNetYieldCost = totalCostBasis > 0 ? (totalNet / totalCostBasis) : 0

    return {
      totalGross,
      totalTax,
      totalNet,
      monthlyNet,
      totalMarketValue,
      totalCostBasis,
      portfolioNetYieldMkt,
      portfolioNetYieldCost,
    }
  }, [activeHoldings])

  const hasActiveFilters = search || statusFilter !== 'all'

  if (loading) return <div className="text-muted font-num text-sm">loading…</div>

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-panel border border-line rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-paper">Current Yearly Dividend Calculator</h1>
          <p className="text-xs text-muted mt-1">
            Input your expected yearly dividend per stock (DPS). Automatically calculates gross dividend, flat 15% tax deduction, and net yearly dividend in real time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setTab('combined')}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                tab === 'combined' ? 'bg-mint text-ink border-mint font-semibold' : 'border-line text-muted hover:text-paper'
              }`}
            >
              Combined
            </button>
            {brokerages.map((b) => (
              <button
                key={b.id}
                onClick={() => setTab(b.code)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  tab === b.code ? 'bg-mint text-ink border-mint font-semibold' : 'border-line text-muted hover:text-paper'
                }`}
              >
                {b.code}
              </button>
            ))}
          </div>
          <button
            onClick={handleClearAll}
            className="px-3 py-1.5 rounded-lg text-xs bg-panel2 border border-line text-muted hover:text-loss transition"
            title="Reset all dividend inputs"
          >
            Clear Inputs
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Gross Yearly Dividend" value={totals.totalGross} signed />
        <StatCard label="Tax Withheld (15%)" value={-totals.totalTax} signed />
        <StatCard
          label="Net Yearly Dividend"
          value={totals.totalNet}
          signed
          sub={`Yield: ${fmtPct(totals.portfolioNetYieldMkt)} of portfolio`}
        />
        <StatCard
          label="Projected Monthly Income"
          value={totals.monthlyNet}
          signed
          sub="Net after 15% tax / 12"
        />
      </div>

      {/* Main Table Card */}
      <div className="bg-panel border border-line rounded-xl overflow-hidden flex flex-col">
        <div className="px-5 py-3 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted uppercase tracking-wide">
              Stock Dividend Projections ({tab.toUpperCase()})
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-panel2 text-paper font-num border border-line">
              {filteredHoldings.length} stocks
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-num">
            <div>Total Net: <span className="text-mint font-semibold">{fmtMoney(totals.totalNet)}</span></div>
            {hasActiveFilters && (
              <button
                onClick={() => {
                  setSearch('')
                  setStatusFilter('all')
                }}
                className="text-xs text-mint hover:underline font-sans ml-2"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="p-3 border-b border-line bg-panel2/40 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div>
            <input
              type="text"
              placeholder="Search symbol / sector..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input py-1.5 text-xs"
            />
          </div>
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input py-1.5 text-xs"
            >
              <option value="all">All Stocks ({activeHoldings.length})</option>
              <option value="with_dividend">With Dividend Entered (&gt; 0)</option>
              <option value="zero_dividend">No Dividend Entered Yet (= 0)</option>
            </select>
          </div>
          <div className="flex items-center justify-end text-xs text-muted pr-2">
            <span>💾 Changes automatically save to browser</span>
          </div>
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted border-b border-line select-none">
                <th
                  onClick={() => handleSort('symbol')}
                  className="px-5 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Instrument {sortField === 'symbol' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('units')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  Units {sortField === 'units' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('last_price')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  LTP {sortField === 'last_price' && (sortAsc ? '▲' : '▼')}
                </th>
                <th className="px-4 py-2.5 font-normal text-right text-mint">
                  Yearly DPS (BDT) ✎
                </th>
                <th
                  onClick={() => handleSort('gross_dividend')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  Gross Div {sortField === 'gross_dividend' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('tax_amount')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition text-loss/80"
                >
                  Tax (15%) {sortField === 'tax_amount' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('net_dividend')}
                  className="px-4 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition text-mint font-semibold"
                >
                  Net Div {sortField === 'net_dividend' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('yield_mkt')}
                  className="px-5 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  Yield % {sortField === 'yield_mkt' && (sortAsc ? '▲' : '▼')}
                </th>
              </tr>
            </thead>
            <tbody className="font-num">
              {filteredHoldings.map((h) => {
                const currentVal = dpsMap[h.symbol] ?? ''
                return (
                  <tr key={h.symbol} className="border-b border-line/60 hover:bg-panel2 transition group">
                    <td className="px-5 py-2 text-paper font-medium">
                      <div className="flex items-center gap-1.5">
                        <span>{h.symbol}</span>
                        {h.brokerages && h.brokerages.length > 0 && (
                          <span className="text-[10px] text-muted font-normal">
                            ({h.brokerages.join(', ')})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted font-normal">{h.sector || '—'}</div>
                    </td>
                    <td className="px-3 py-2 text-right">{Number(h.units).toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-muted">{fmtMoney(h.last_price)}</td>
                    <td className="px-4 py-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="0.00"
                          value={currentVal}
                          onChange={(e) => handleDpsChange(h.symbol, e.target.value)}
                          className="w-24 px-2 py-1 bg-ink border border-line rounded text-right font-num text-sm text-paper focus:outline-none focus:border-mint focus:ring-1 focus:ring-mint"
                        />
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right text-paper font-medium">
                      {h.gross_dividend > 0 ? fmtMoney(h.gross_dividend) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-loss">
                      {h.tax_amount > 0 ? `-${fmtMoney(h.tax_amount)}` : '—'}
                    </td>
                    <td className="px-4 py-2 text-right text-mint font-semibold">
                      {h.net_dividend > 0 ? fmtMoney(h.net_dividend) : '—'}
                    </td>
                    <td className="px-5 py-2 text-right text-muted">
                      {h.yield_mkt > 0 ? fmtPct(h.yield_mkt) : '—'}
                    </td>
                  </tr>
                )
              })}
              {filteredHoldings.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-muted">
                    {hasActiveFilters ? 'No holdings match your filters.' : 'No holdings found in portfolio.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
