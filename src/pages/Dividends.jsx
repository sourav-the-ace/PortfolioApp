import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { fmtMoney, fmtDate } from '../lib/format'

const emptyForm = { symbol: '', brokerage_id: '', payment_date: '', tax_year: '', gross_amount: '', tax_amount: '', note: '' }

export default function Dividends() {
  const [rows, setRows] = useState([])
  const [instruments, setInstruments] = useState([])
  const [brokerages, setBrokerages] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // Filters
  const [search, setSearch] = useState('')
  const [brokerageFilter, setBrokerageFilter] = useState('all')
  const [yearFilter, setYearFilter] = useState('all')
  const [sortField, setSortField] = useState('payment_date')
  const [sortAsc, setSortAsc] = useState(false)

  async function loadAll() {
    setLoading(true)
    const [d, i, b] = await Promise.all([
      supabase.from('dividends').select('*, instruments(symbol), brokerages(code)').order('payment_date', { ascending: false }),
      supabase.from('instruments').select('*').order('symbol'),
      supabase.from('brokerages').select('*').order('code'),
    ])
    setRows(d.data ?? [])
    setInstruments(i.data ?? [])
    setBrokerages(b.data ?? [])
    if (b.data?.length && !form.brokerage_id) setForm((f) => ({ ...f, brokerage_id: b.data[0].id }))
    setLoading(false)
  }

  useEffect(() => { loadAll() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const pivot = useMemo(() => {
    const years = [...new Set(rows.map((r) => r.tax_year))].sort()
    const bySymbol = {}
    for (const r of rows) {
      const sym = r.instruments?.symbol ?? '—'
      bySymbol[sym] ??= { symbol: sym, total: 0 }
      bySymbol[sym][r.tax_year] = (bySymbol[sym][r.tax_year] || 0) + (Number(r.gross_amount) - Number(r.tax_amount))
      bySymbol[sym].total += Number(r.gross_amount) - Number(r.tax_amount)
    }
    return { years, items: Object.values(bySymbol).sort((a, b) => b.total - a.total) }
  }, [rows])

  const grandTotal = pivot.items.reduce((s, i) => s + i.total, 0)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const symbol = form.symbol.trim().toUpperCase()
      if (!symbol) throw new Error('Instrument symbol is required.')
      let instrument = instruments.find((i) => i.symbol === symbol)
      if (!instrument) {
        const { data, error } = await supabase.from('instruments').insert({ symbol }).select().single()
        if (error) throw error
        instrument = data
      }
      const { error: insErr } = await supabase.from('dividends').insert({
        instrument_id: instrument.id,
        brokerage_id: form.brokerage_id,
        payment_date: form.payment_date,
        tax_year: form.tax_year,
        gross_amount: Number(form.gross_amount),
        tax_amount: form.tax_amount === '' ? 0 : Number(form.tax_amount),
        note: form.note || null,
      })
      if (insErr) throw insErr
      setForm({ ...emptyForm, brokerage_id: form.brokerage_id })
      await loadAll()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this dividend record?')) return
    await supabase.from('dividends').delete().eq('id', id)
    await loadAll()
  }

  const taxYears = useMemo(() => {
    return [...new Set(rows.map((r) => r.tax_year).filter(Boolean))].sort().reverse()
  }, [rows])

  const filteredRows = useMemo(() => {
    return rows
      .filter((r) => {
        if (search.trim()) {
          const q = search.trim().toUpperCase()
          const sym = (r.instruments?.symbol || '').toUpperCase()
          const note = (r.note || '').toUpperCase()
          if (!sym.includes(q) && !note.includes(q)) return false
        }
        if (brokerageFilter !== 'all' && r.brokerages?.code !== brokerageFilter && r.brokerage_id !== brokerageFilter) {
          return false
        }
        if (yearFilter !== 'all' && r.tax_year !== yearFilter) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        let valA = a[sortField]
        let valB = b[sortField]

        if (sortField === 'symbol') {
          valA = (a.instruments?.symbol || '').toLowerCase()
          valB = (b.instruments?.symbol || '').toLowerCase()
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
        }
        if (sortField === 'brokerage') {
          valA = (a.brokerages?.code || '').toLowerCase()
          valB = (b.brokerages?.code || '').toLowerCase()
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
        }
        if (sortField === 'payment_date' || sortField === 'tax_year') {
          valA = valA || ''
          valB = valB || ''
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
        }
        if (sortField === 'net_amount') {
          valA = Number(a.gross_amount || 0) - Number(a.tax_amount || 0)
          valB = Number(b.gross_amount || 0) - Number(b.tax_amount || 0)
          return sortAsc ? valA - valB : valB - valA
        }

        valA = Number(valA || 0)
        valB = Number(valB || 0)
        return sortAsc ? valA - valB : valB - valA
      })
  }, [rows, search, brokerageFilter, yearFilter, sortField, sortAsc])

  function handleSort(field) {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(field === 'symbol' || field === 'brokerage' ? true : false)
    }
  }

  const filteredGross = useMemo(() => filteredRows.reduce((s, r) => s + Number(r.gross_amount || 0), 0), [filteredRows])
  const filteredTax = useMemo(() => filteredRows.reduce((s, r) => s + Number(r.tax_amount || 0), 0), [filteredRows])
  const filteredNet = filteredGross - filteredTax
  const hasActiveFilters = search || brokerageFilter !== 'all' || yearFilter !== 'all'

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="bg-panel border border-line rounded-xl p-5 grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
        <Field label="Instrument">
          <input list="symbols" value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value })} className="input" required />
          <datalist id="symbols">{instruments.map((i) => <option key={i.id} value={i.symbol} />)}</datalist>
        </Field>
        <Field label="Brokerage">
          <select value={form.brokerage_id} onChange={(e) => setForm({ ...form, brokerage_id: e.target.value })} className="input" required>
            {brokerages.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
          </select>
        </Field>
        <Field label="Payment Date">
          <input type="date" value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} className="input" required />
        </Field>
        <Field label="Tax Year">
          <input placeholder="2025-26" value={form.tax_year} onChange={(e) => setForm({ ...form, tax_year: e.target.value })} className="input" required />
        </Field>
        <Field label="Gross Amount">
          <input type="number" step="any" value={form.gross_amount} onChange={(e) => setForm({ ...form, gross_amount: e.target.value })} className="input" required />
        </Field>
        <Field label="Tax Withheld">
          <input type="number" step="any" value={form.tax_amount} onChange={(e) => setForm({ ...form, tax_amount: e.target.value })} className="input" />
        </Field>
        <Field label="Note" className="col-span-2">
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="input" />
        </Field>
        <button type="submit" disabled={saving} className="bg-mint text-ink font-semibold rounded-lg py-2.5 hover:opacity-90 disabled:opacity-50 transition">
          {saving ? 'Saving…' : 'Add dividend'}
        </button>
        {error && <p className="col-span-full text-loss text-sm">{error}</p>}
      </form>

      <div className="bg-panel border border-line rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-line text-sm text-muted uppercase tracking-wide flex justify-between">
          <span>Dividends by tax year (net of tax)</span>
          <span className="font-num text-mint">{fmtMoney(grandTotal)}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted border-b border-line">
                <th className="px-5 py-2 font-normal">Instrument</th>
                {pivot.years.map((y) => <th key={y} className="px-3 py-2 font-normal text-right">{y}</th>)}
                <th className="px-5 py-2 font-normal text-right">Total</th>
              </tr>
            </thead>
            <tbody className="font-num">
              {pivot.items.map((item) => (
                <tr key={item.symbol} className="border-b border-line/60 hover:bg-panel2">
                  <td className="px-5 py-2 text-paper">{item.symbol}</td>
                  {pivot.years.map((y) => <td key={y} className="px-3 py-2 text-right">{item[y] ? fmtMoney(item[y]) : '—'}</td>)}
                  <td className="px-5 py-2 text-right text-mint">{fmtMoney(item.total)}</td>
                </tr>
              ))}
              {!loading && pivot.items.length === 0 && (
                <tr><td colSpan={pivot.years.length + 2} className="px-5 py-6 text-center text-muted">No dividends recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-xl overflow-hidden flex flex-col">
        <div className="px-5 py-3 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted uppercase tracking-wide">All dividend records</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-panel2 text-paper font-num border border-line">
              {filteredRows.length} of {rows.length} records
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs font-num">
            <div>Gross: <span className="text-paper font-medium">{fmtMoney(filteredGross)}</span></div>
            <div>Tax: <span className="text-loss font-medium">{fmtMoney(filteredTax)}</span></div>
            <div>Net: <span className="text-mint font-medium">{fmtMoney(filteredNet)}</span></div>
            {hasActiveFilters && (
              <button
                onClick={() => {
                  setSearch('')
                  setBrokerageFilter('all')
                  setYearFilter('all')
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
              placeholder="Search symbol / note..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input py-1.5 text-xs"
            />
          </div>
          <div>
            <select
              value={brokerageFilter}
              onChange={(e) => setBrokerageFilter(e.target.value)}
              className="input py-1.5 text-xs"
            >
              <option value="all">All Brokerages</option>
              {brokerages.map((b) => (
                <option key={b.id} value={b.code}>{b.code}</option>
              ))}
            </select>
          </div>
          <div>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="input py-1.5 text-xs"
            >
              <option value="all">All Tax Years</option>
              {taxYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted border-b border-line select-none">
                <th
                  onClick={() => handleSort('payment_date')}
                  className="px-5 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Date {sortField === 'payment_date' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('symbol')}
                  className="px-3 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Instrument {sortField === 'symbol' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('brokerage')}
                  className="px-3 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Brokerage {sortField === 'brokerage' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('tax_year')}
                  className="px-3 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Tax Year {sortField === 'tax_year' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('gross_amount')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  Gross {sortField === 'gross_amount' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('tax_amount')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  Tax {sortField === 'tax_amount' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('net_amount')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition text-mint"
                >
                  Net {sortField === 'net_amount' && (sortAsc ? '▲' : '▼')}
                </th>
                <th className="px-5 py-2.5 font-normal"></th>
              </tr>
            </thead>
            <tbody className="font-num">
              {filteredRows.map((r) => {
                const net = Number(r.gross_amount || 0) - Number(r.tax_amount || 0)
                return (
                  <tr key={r.id} className="border-b border-line/60 hover:bg-panel2 transition group">
                    <td className="px-5 py-2 text-muted">{fmtDate(r.payment_date)}</td>
                    <td className="px-3 py-2 text-paper font-medium">{r.instruments?.symbol}</td>
                    <td className="px-3 py-2 text-muted">{r.brokerages?.code}</td>
                    <td className="px-3 py-2 text-muted">{r.tax_year}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(r.gross_amount)}</td>
                    <td className="px-3 py-2 text-right text-loss">{fmtMoney(r.tax_amount)}</td>
                    <td className="px-3 py-2 text-right text-mint font-medium">{fmtMoney(net)}</td>
                    <td className="px-5 py-2 text-right">
                      <button onClick={() => handleDelete(r.id)} className="text-muted hover:text-loss opacity-0 group-hover:opacity-100 transition text-xs">delete</button>
                    </td>
                  </tr>
                )
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-muted">
                    {hasActiveFilters ? 'No dividend records match your filter criteria.' : 'No dividends recorded yet.'}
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

function Field({ label, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-xs text-muted mb-1">{label}</span>
      {children}
    </label>
  )
}
