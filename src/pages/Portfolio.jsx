import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import StatCard from '../components/StatCard'
import { fmtMoney, fmtPct, gainClass } from '../lib/format'
import { isZeroCashBrokerage } from '../lib/helper'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'

const COLORS = ['#3FE0A5', '#4FD1E8', '#F2C94C', '#F2545B', '#9B7BF0', '#F09B4F', '#6EE7B7', '#7C9189']

export default function Portfolio() {
  const [brokerages, setBrokerages] = useState([])
  const [holdings, setHoldings] = useState([])
  const [realized, setRealized] = useState([])
  const [charges, setCharges] = useState([])
  const [deposits, setDeposits] = useState([])
  const [dividends, setDividends] = useState([])
  const [cashFlow, setCashFlow] = useState([])
  const [tab, setTab] = useState('combined') // 'combined' | brokerage code
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [sectorFilter, setSectorFilter] = useState('all')
  const [glFilter, setGlFilter] = useState('all') // 'all' | 'gainers' | 'losers'
  const [sortField, setSortField] = useState('current_value')
  const [sortAsc, setSortAsc] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const [b, h, r, c, d, dv, cf] = await Promise.all([
        supabase.from('brokerages').select('*').order('code'),
        supabase.from('v_holdings').select('*'),
        supabase.from('v_realized_gain').select('*'),
        supabase.from('v_charges').select('*'),
        supabase.from('v_deposits_summary').select('*'),
        supabase.from('v_dividends_summary').select('*'),
        supabase.from('v_cash_flow').select('*'),
      ])
      setBrokerages(b.data ?? [])
      setHoldings(h.data ?? [])
      setRealized(r.data ?? [])
      setCharges(c.data ?? [])
      setDeposits(d.data ?? [])
      setDividends(dv.data ?? [])
      setCashFlow(cf.data ?? [])
      setLoading(false)
    }
    load()
  }, [])

  const byId = (arr, id) => arr.find((x) => x.brokerage_id === id) ?? {}

  const rows = useMemo(() => {
    return brokerages.map((b) => {
      const bh = holdings.filter((h) => h.brokerage_id === b.id)
      const totalCost = bh.reduce((s, h) => s + Number(h.total_cost || 0), 0)
      const currentValue = bh.reduce((s, h) => s + Number(h.current_value || 0), 0)
      const unrealized = currentValue - totalCost
      const rg = Number(byId(realized, b.id).realized_gain || 0)
      const ch = Number(byId(charges, b.id).total_charges || 0)
      const dep = byId(deposits, b.id)
      const cashDeposit = Number(dep.cash_deposit || 0)
      const dividendDeposit = Number(dep.dividend_deposit || 0)
      const div = byId(dividends, b.id)
      const netDividend = Number(div.net_dividend || 0)
      const netCash = Number(byId(cashFlow, b.id).net_cash_amount || 0)
      const availableBalance = isZeroCashBrokerage(b.code)
        ? 0
        : cashDeposit + dividendDeposit + netCash
      const currentBalance = availableBalance + currentValue
      const totalGL = rg + unrealized
      return {
        id: b.id,
        code: b.code,
        totalCost,
        currentValue,
        unrealized,
        realized: rg,
        totalGL,
        charges: ch,
        cashDeposit,
        dividendDeposit,
        netDividend,
        availableBalance,
        currentBalance,
        holdings: bh,
      }
    })
  }, [brokerages, holdings, realized, charges, deposits, dividends, cashFlow])

  const combined = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        totalCost: acc.totalCost + r.totalCost,
        currentValue: acc.currentValue + r.currentValue,
        unrealized: acc.unrealized + r.unrealized,
        realized: acc.realized + r.realized,
        totalGL: acc.totalGL + r.totalGL,
        charges: acc.charges + r.charges,
        cashDeposit: acc.cashDeposit + r.cashDeposit,
        dividendDeposit: acc.dividendDeposit + r.dividendDeposit,
        netDividend: acc.netDividend + r.netDividend,
        availableBalance: acc.availableBalance + r.availableBalance,
        currentBalance: acc.currentBalance + r.currentBalance,
        holdings: [...acc.holdings, ...r.holdings],
      }),
      {
        totalCost: 0, currentValue: 0, unrealized: 0, realized: 0, totalGL: 0,
        charges: 0, cashDeposit: 0, dividendDeposit: 0, netDividend: 0,
        availableBalance: 0, currentBalance: 0, holdings: [],
      }
    )
  }, [rows])

  const active = tab === 'combined' ? combined : rows.find((r) => r.code === tab) ?? combined

  const sectors = useMemo(() => {
    const set = new Set()
    for (const h of active.holdings ?? []) {
      if (h.sector) set.add(h.sector)
    }
    return Array.from(set).sort()
  }, [active])

  const filteredHoldings = useMemo(() => {
    return (active.holdings ?? [])
      .filter((h) => {
        if (search.trim()) {
          const q = search.trim().toUpperCase()
          const sym = (h.symbol || '').toUpperCase()
          const sec = (h.sector || '').toUpperCase()
          if (!sym.includes(q) && !sec.includes(q)) return false
        }
        if (sectorFilter !== 'all' && (h.sector || 'Other') !== sectorFilter) {
          return false
        }
        if (glFilter === 'gainers' && Number(h.unrealized_gain || 0) < 0) {
          return false
        }
        if (glFilter === 'losers' && Number(h.unrealized_gain || 0) >= 0) {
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
  }, [active, search, sectorFilter, glFilter, sortField, sortAsc])

  function handleSort(field) {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(field === 'symbol' || field === 'sector')
    }
  }

  const sectorData = useMemo(() => {
    const map = {}
    for (const h of active.holdings ?? []) {
      const key = h.sector || 'Other'
      map[key] = (map[key] || 0) + Number(h.current_value || 0)
    }
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [active])

  const hasActiveFilters = search || sectorFilter !== 'all' || glFilter !== 'all'
  

  if (loading) return <div className="text-muted font-num text-sm">loading…</div>

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1">
        <TabButton active={tab === 'combined'} onClick={() => setTab('combined')} label="Combined" />
        {brokerages.map((b) => (
          <TabButton key={b.id} active={tab === b.code} onClick={() => setTab(b.code)} label={b.code} />
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Current Balance" value={active.currentBalance} />
        <StatCard label="Available Cash" value={active.availableBalance} signed />
        <StatCard label="Holdings Value" value={active.currentValue} />
        <StatCard label="Total Cost Basis" value={active.totalCost} />
        <StatCard label="Realized G/L" value={active.realized} signed />
        <StatCard label="Unrealized G/L" value={active.unrealized} signed sub={fmtPct(active.totalCost ? active.unrealized / active.totalCost : 0)} />
        <StatCard label="Total Dividend" value={active.netDividend} signed />
        <StatCard label="Charges Paid" value={-active.charges} signed />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-panel border border-line rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-line flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted uppercase tracking-wide">Holdings</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-panel2 text-paper font-num border border-line">
                {filteredHoldings.length} of {(active.holdings ?? []).length}
              </span>
            </div>
            {hasActiveFilters && (
              <button
                onClick={() => {
                  setSearch('')
                  setSectorFilter('all')
                  setGlFilter('all')
                }}
                className="text-xs text-mint hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Filter Bar */}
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
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="input py-1.5 text-xs"
              >
                <option value="all">All Sectors ({sectors.length})</option>
                {sectors.map((sec) => (
                  <option key={sec} value={sec}>{sec}</option>
                ))}
              </select>
            </div>
            <div>
              <select
                value={glFilter}
                onChange={(e) => setGlFilter(e.target.value)}
                className="input py-1.5 text-xs"
              >
                <option value="all">All G/L Status</option>
                <option value="gainers">Profit / Gainers Only</option>
                <option value="losers">Loss / Losers Only</option>
              </select>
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
                    onClick={() => handleSort('sector')}
                    className="px-3 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                  >
                    Sector {sortField === 'sector' && (sortAsc ? '▲' : '▼')}
                  </th>
                  <th
                    onClick={() => handleSort('units')}
                    className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                  >
                    Units {sortField === 'units' && (sortAsc ? '▲' : '▼')}
                  </th>
                  <th
                    onClick={() => handleSort('avg_cost')}
                    className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                  >
                    Avg Cost {sortField === 'avg_cost' && (sortAsc ? '▲' : '▼')}
                  </th>
                  <th
                    onClick={() => handleSort('last_price')}
                    className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                  >
                    LTP {sortField === 'last_price' && (sortAsc ? '▲' : '▼')}
                  </th>
                  <th
                    onClick={() => handleSort('current_value')}
                    className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                  >
                    Value {sortField === 'current_value' && (sortAsc ? '▲' : '▼')}
                  </th>
                  <th
                    onClick={() => handleSort('unrealized_gain_pct')}
                    className="px-5 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                  >
                    G/L % {sortField === 'unrealized_gain_pct' && (sortAsc ? '▲' : '▼')}
                  </th>
                </tr>
              </thead>
              <tbody className="font-num">
                {filteredHoldings.map((h) => (
                  <tr key={`${h.instrument_id}-${h.brokerage_id}`} className="border-b border-line/60 hover:bg-panel2 transition">
                    <td className="px-5 py-2 text-paper font-medium">{h.symbol}</td>
                    <td className="px-3 py-2 text-muted">{h.sector || '—'}</td>
                    <td className="px-3 py-2 text-right">{Number(h.units).toLocaleString()}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(h.avg_cost)}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(h.last_price)}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(h.current_value)}</td>
                    <td className={`px-5 py-2 text-right ${gainClass(h.unrealized_gain_pct)}`}>{fmtPct(h.unrealized_gain_pct)}</td>
                  </tr>
                ))}
                {filteredHoldings.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-muted">
                      {hasActiveFilters ? 'No holdings match your filters.' : 'No holdings yet — add entries in the Ledger.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-panel border border-line rounded-xl p-5">
          <div className="text-sm text-muted uppercase tracking-wide mb-3">Sector Allocation</div>
          {sectorData.length === 0 ? (
            <div className="text-muted text-sm">No data</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={sectorData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                  {sectorData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: '#152420', border: '1px solid #22332D', borderRadius: 8, fontSize: 12 }}
                  formatter={(v) => fmtMoney(v)}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
          <div className="mt-3 space-y-1.5">
            {sectorData.map((s, i) => (
              <div key={s.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="text-muted">{s.name}</span>
                </div>
                <span className="font-num text-paper">{fmtMoney(s.value)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function TabButton({ active, onClick, label }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-1.5 rounded-full text-sm font-medium border transition ${
        active ? 'bg-mint text-ink border-mint' : 'border-line text-muted hover:text-paper'
      }`}
    >
      {label}
    </button>
  )
}
