import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { fmtMoney, fmtDate } from '../lib/format'

const emptyForm = { brokerage_id: '', deposit_date: '', category: 'cash', amount: '', note: '' }

export default function Deposits() {
  const [rows, setRows] = useState([])
  const [brokerages, setBrokerages] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // Filters
  const [brokerageFilter, setBrokerageFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all') // 'all' | 'cash' | 'dividend'
  const [search, setSearch] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [sortField, setSortField] = useState('deposit_date')
  const [sortAsc, setSortAsc] = useState(false)

  async function loadAll() {
    setLoading(true)
    const [d, b] = await Promise.all([
      supabase.from('deposits').select('*, brokerages(code)').order('deposit_date', { ascending: false }),
      supabase.from('brokerages').select('*').order('code'),
    ])
    setRows(d.data ?? [])
    setBrokerages(b.data ?? [])
    if (b.data?.length && !form.brokerage_id) setForm((f) => ({ ...f, brokerage_id: b.data[0].id }))
    setLoading(false)
  }

  useEffect(() => { loadAll() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const { error: insErr } = await supabase.from('deposits').insert({
        brokerage_id: form.brokerage_id,
        deposit_date: form.deposit_date,
        category: form.category,
        amount: Number(form.amount),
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
    if (!confirm('Delete this deposit record?')) return
    await supabase.from('deposits').delete().eq('id', id)
    await loadAll()
  }

  const filteredRows = useMemo(() => {
    return rows
      .filter((r) => {
        if (search.trim()) {
          const q = search.trim().toUpperCase()
          const note = (r.note || '').toUpperCase()
          const code = (r.brokerages?.code || '').toUpperCase()
          if (!note.includes(q) && !code.includes(q)) return false
        }
        if (brokerageFilter !== 'all' && r.brokerages?.code !== brokerageFilter && r.brokerage_id !== brokerageFilter) {
          return false
        }
        if (categoryFilter !== 'all' && r.category !== categoryFilter) {
          return false
        }
        if (startDate && r.deposit_date < startDate) {
          return false
        }
        if (endDate && r.deposit_date > endDate) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        let valA = a[sortField]
        let valB = b[sortField]

        if (sortField === 'brokerage') {
          valA = (a.brokerages?.code || '').toLowerCase()
          valB = (b.brokerages?.code || '').toLowerCase()
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
        }
        if (sortField === 'category') {
          valA = (a.category || '').toLowerCase()
          valB = (b.category || '').toLowerCase()
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
        }
        if (sortField === 'deposit_date') {
          valA = a.deposit_date || ''
          valB = b.deposit_date || ''
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
        }

        valA = Number(valA || 0)
        valB = Number(valB || 0)
        return sortAsc ? valA - valB : valB - valA
      })
  }, [rows, search, brokerageFilter, categoryFilter, startDate, endDate, sortField, sortAsc])

  function handleSort(field) {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(field === 'brokerage' || field === 'category' ? true : false)
    }
  }

  const total = rows.reduce((s, r) => s + Number(r.amount), 0)
  const filteredTotal = filteredRows.reduce((s, r) => s + Number(r.amount), 0)
  const hasActiveFilters = search || brokerageFilter !== 'all' || categoryFilter !== 'all' || startDate || endDate

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="bg-panel border border-line rounded-xl p-5 grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
        <Field label="Brokerage">
          <select value={form.brokerage_id} onChange={(e) => setForm({ ...form, brokerage_id: e.target.value })} className="input" required>
            {brokerages.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
          </select>
        </Field>
        <Field label="Date">
          <input type="date" value={form.deposit_date} onChange={(e) => setForm({ ...form, deposit_date: e.target.value })} className="input" required />
        </Field>
        <Field label="Category">
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="input">
            <option value="cash">Cash deposit</option>
            <option value="dividend">Dividend deposit</option>
          </select>
        </Field>
        <Field label="Amount">
          <input type="number" step="any" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="input" required />
        </Field>
        <Field label="Note">
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="input" />
        </Field>
        <button type="submit" disabled={saving} className="bg-mint text-ink font-semibold rounded-lg py-2.5 hover:opacity-90 disabled:opacity-50 transition col-span-2 md:col-span-1">
          {saving ? 'Saving…' : 'Add deposit'}
        </button>
        {error && <p className="col-span-full text-loss text-sm">{error}</p>}
      </form>

      <div className="bg-panel border border-line rounded-xl overflow-hidden flex flex-col">
        <div className="px-5 py-3 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted uppercase tracking-wide">All deposits</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-panel2 text-paper font-num border border-line">
              {filteredRows.length} of {rows.length} records
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-num text-sm text-paper">
              {hasActiveFilters ? (
                <>
                  <span className="text-muted text-xs mr-1">Filtered:</span>
                  <span className="text-mint">{fmtMoney(filteredTotal)}</span>
                  <span className="text-muted text-xs ml-2">(Total: {fmtMoney(total)})</span>
                </>
              ) : (
                fmtMoney(total)
              )}
            </span>
            {hasActiveFilters && (
              <button
                onClick={() => {
                  setBrokerageFilter('all')
                  setCategoryFilter('all')
                  setSearch('')
                  setStartDate('')
                  setEndDate('')
                }}
                className="text-xs text-mint hover:underline ml-2"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="p-3 border-b border-line bg-panel2/40 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <div>
            <input
              type="text"
              placeholder="Search note / brokerage..."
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
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="input py-1.5 text-xs"
            >
              <option value="all">All Categories</option>
              <option value="cash">Cash Deposit</option>
              <option value="dividend">Dividend Deposit</option>
            </select>
          </div>
          <div>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="input py-1.5 text-xs"
              title="From Date"
              placeholder="From Date"
            />
          </div>
          <div>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="input py-1.5 text-xs"
              title="To Date"
              placeholder="To Date"
            />
          </div>
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted border-b border-line select-none">
                <th
                  onClick={() => handleSort('deposit_date')}
                  className="px-5 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Date {sortField === 'deposit_date' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('brokerage')}
                  className="px-3 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Brokerage {sortField === 'brokerage' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('category')}
                  className="px-3 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Category {sortField === 'category' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('note')}
                  className="px-3 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Note {sortField === 'note' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('amount')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  Amount {sortField === 'amount' && (sortAsc ? '▲' : '▼')}
                </th>
                <th className="px-5 py-2.5 font-normal"></th>
              </tr>
            </thead>
            <tbody className="font-num">
              {filteredRows.map((r) => (
                <tr key={r.id} className="border-b border-line/60 hover:bg-panel2 transition group">
                  <td className="px-5 py-2 text-muted">{fmtDate(r.deposit_date)}</td>
                  <td className="px-3 py-2 text-paper font-medium">{r.brokerages?.code}</td>
                  <td className="px-3 py-2 text-muted capitalize">
                    <span className={`px-2 py-0.5 rounded text-xs ${r.category === 'cash' ? 'bg-mint/10 text-mint' : 'bg-blue-400/10 text-cyan-400'}`}>
                      {r.category}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted">{r.note ?? '—'}</td>
                  <td className="px-3 py-2 text-right font-medium text-paper">{fmtMoney(r.amount)}</td>
                  <td className="px-5 py-2 text-right">
                    <button onClick={() => handleDelete(r.id)} className="text-muted hover:text-loss opacity-0 group-hover:opacity-100 transition text-xs">delete</button>
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-muted">
                    {hasActiveFilters ? 'No deposits match your filter criteria.' : 'No deposits recorded yet.'}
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
