import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { fmtMoney, fmtPct, gainClass } from '../lib/format'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

function monthLabel(dateStr) {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

export default function MonthlyGrowth() {
  const [rows, setRows] = useState([])
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // Filters
  const [yearFilter, setYearFilter] = useState('all')
  const [sortDesc, setSortDesc] = useState(true)

  async function loadAll() {
    setLoading(true)
    const { data } = await supabase.from('v_monthly_overview').select('*').order('month_date')
    setRows(data ?? [])
    setLoading(false)
  }

  useEffect(() => { loadAll() }, [])

  const chartData = useMemo(
    () =>
      rows.map((r) => ({
        month: monthLabel(r.month_date),
        'Total Deposit': Number(r.total_deposit || 0),
        'Ending Balance': Number(r.ending_balance || 0),
      })),
    [rows]
  )

  async function handleSync() {
    setSyncing(true)
    setError('')
    try {
      const { error: rpcErr } = await supabase.rpc('sync_monthly_overview')
      if (rpcErr) throw rpcErr
      await loadAll()
    } catch (err) {
      setError(err.message)
    } finally {
      setSyncing(false)
    }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this month\'s record?')) return
    await supabase.from('monthly_overview').delete().eq('id', id)
    await loadAll()
  }

  const years = useMemo(() => {
    const set = new Set()
    for (const r of rows) {
      if (r.month_date) {
        set.add(r.month_date.substring(0, 4))
      }
    }
    return Array.from(set).sort().reverse()
  }, [rows])

  const filteredRows = useMemo(() => {
    return rows
      .filter((r) => {
        if (yearFilter !== 'all' && (!r.month_date || !r.month_date.startsWith(yearFilter))) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        const dateA = a.month_date || ''
        const dateB = b.month_date || ''
        return sortDesc ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB)
      })
  }, [rows, yearFilter, sortDesc])

  if (loading) return <div className="text-muted font-num text-sm">loading…</div>

  return (
    <div className="space-y-6">
      <div className="bg-panel border border-line rounded-xl p-5 flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="text-sm text-paper font-medium">Monthwise Portfolio Overview</div>
          <div className="text-xs text-muted mt-1">
            Updates automatically on every ledger change, deposit, or price refresh.
          </div>
        </div>
        <div className="flex items-center gap-3">
          {error && <p className="text-loss text-sm">{error}</p>}
          <button
            onClick={handleSync}
            disabled={syncing}
            className="bg-mint text-ink font-semibold rounded-lg px-4 py-2 hover:opacity-90 disabled:opacity-50 transition"
          >
            {syncing ? 'Syncing…' : 'Sync now'}
          </button>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-xl p-5">
        <div className="text-sm text-muted uppercase tracking-wide mb-3">Total Deposit vs Ending Balance</div>
        {chartData.length === 0 ? (
          <div className="text-muted text-sm">No data yet — hit "Sync now" once you have ledger or deposit entries.</div>
        ) : (
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#22332D" />
              <XAxis dataKey="month" stroke="#7C9189" fontSize={12} />
              <YAxis stroke="#7C9189" fontSize={12} tickFormatter={(v) => fmtMoney(v)} width={90} />
              <Tooltip
                contentStyle={{ background: '#152420', border: '1px solid #22332D', borderRadius: 8, fontSize: 12 }}
                formatter={(v) => fmtMoney(v)}
              />
              <Legend />
              <Line type="monotone" dataKey="Total Deposit" stroke="#4FD1E8" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="Ending Balance" stroke="#3FE0A5" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="bg-panel border border-line rounded-xl overflow-hidden flex flex-col">
        <div className="px-5 py-3 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted uppercase tracking-wide">
              Monthwise Portfolio Overview {loading && <span className="normal-case">— loading…</span>}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-panel2 text-paper font-num border border-line">
              {filteredRows.length} of {rows.length} months
            </span>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="input py-1 text-xs w-auto"
            >
              <option value="all">All Years</option>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button
              onClick={() => setSortDesc(!sortDesc)}
              className="px-2.5 py-1 text-xs bg-panel2 border border-line rounded-lg text-muted hover:text-paper transition"
              title="Toggle Date Order"
            >
              {sortDesc ? 'Newest First ▼' : 'Oldest First ▲'}
            </button>
            {yearFilter !== 'all' && (
              <button
                onClick={() => setYearFilter('all')}
                className="text-xs text-mint hover:underline ml-1"
              >
                Reset
              </button>
            )}
          </div>
        </div>
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted border-b border-line select-none">
                <th className="px-5 py-2 font-normal">Month</th>
                <th className="px-3 py-2 font-normal text-right">Starting Balance</th>
                <th className="px-3 py-2 font-normal text-right">New Deposit</th>
                <th className="px-3 py-2 font-normal text-right">Total Deposit</th>
                <th className="px-3 py-2 font-normal text-right">Withdrawal</th>
                <th className="px-3 py-2 font-normal text-right">Ending Balance</th>
                <th className="px-5 py-2 font-normal text-right">Gain/Loss</th>
                <th className="px-3 py-2 font-normal"></th>
              </tr>
            </thead>
            <tbody className="font-num">
              {filteredRows.map((r) => (
                <tr key={r.id} className="border-b border-line/60 hover:bg-panel2 transition group">
                  <td className="px-5 py-2 text-paper font-medium">{monthLabel(r.month_date)}</td>
                  <td className="px-3 py-2 text-right">{fmtMoney(r.starting_balance)}</td>
                  <td className="px-3 py-2 text-right">{fmtMoney(r.new_deposit)}</td>
                  <td className="px-3 py-2 text-right">{fmtMoney(r.total_deposit)}</td>
                  <td className="px-3 py-2 text-right">{fmtMoney(r.withdrawal)}</td>
                  <td className="px-3 py-2 text-right">{fmtMoney(r.ending_balance)}</td>
                  <td className={`px-5 py-2 text-right ${gainClass(r.gain_loss_pct)}`}>{fmtPct(r.gain_loss_pct)}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="text-muted hover:text-loss opacity-0 group-hover:opacity-100 transition text-xs"
                    >
                      delete
                    </button>
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-muted">No records match the selected filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}