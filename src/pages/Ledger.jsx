import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { fmtMoney, fmtDate } from '../lib/format'

const emptyForm = {
  symbol: '', sector: '', brokerage_id: '', entry_date: '', side: 'Credit',
  units: '', price_per_unit: '', commission: '', note: '',
}

export default function Ledger() {
  const [entries, setEntries] = useState([])
  const [instruments, setInstruments] = useState([])
  const [brokerages, setBrokerages] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // Filter & sort states
  const [search, setSearch] = useState('')
  const [brokerageFilter, setBrokerageFilter] = useState('all')
  const [sideFilter, setSideFilter] = useState('all') // 'all' | 'Credit' | 'Debit'
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [sortField, setSortField] = useState('entry_date')
  const [sortAsc, setSortAsc] = useState(false)

  async function loadAll() {
    setLoading(true)
    const [e, i, b] = await Promise.all([
      supabase
        .from('ledger_entries')
        .select('*, instruments(symbol), brokerages(code)')
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1000),
      supabase.from('instruments').select('*').order('symbol'),
      supabase.from('brokerages').select('*').order('code'),
    ])
    setEntries(e.data ?? [])
    setInstruments(i.data ?? [])
    setBrokerages(b.data ?? [])
    if (b.data?.length && !form.brokerage_id) {
      setForm((f) => ({ ...f, brokerage_id: b.data[0].id }))
    }
    setLoading(false)
  }
  useEffect(() => {
    const units = Number(form.units);
    const price = Number(form.price_per_unit);
  
    // 1. Only run calculations if we have a valid volume and price
    if (units > 0 && price > 0 && form.brokerage_id && brokerages.length > 0) {
      
      // 2. Find the selected broker object inside your existing state array
      const selectedBroker = brokerages.find(b => b.id === form.brokerage_id);
      
      if (selectedBroker) {
        // 3. Evaluate the rate dynamically using the 'code' column
        let rate = 0.004; // Default fallback rate (e.g. 0.4%)
        
        if (selectedBroker.code === 'MSSL') {
          rate = 0.0035; // MSSL rate: 0.35%
        } else if (selectedBroker.code === 'SBSL') {
          rate = 0.004; // SBSL rate: 0.4%
        }
  
        // 4. Calculate gross total and apply the rate
        const rawCommission = units * price * rate;
        
        // 5. Round to 2 decimal places to keep currency clean
        const finalCommission = Math.round(rawCommission * 100) / 100;
  
        // 6. Push the updated value straight into your form state
        setForm(prev => ({
          ...prev,
          commission: finalCommission
        }));
      }
    }
  }, [form.brokerage_id, form.units, form.price_per_unit, brokerages]);
  

  useEffect(() => { loadAll() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const symbol = form.symbol.trim().toUpperCase()
      if (!symbol) throw new Error('Instrument symbol is required (use CHARGE for flat fees).')

      let instrument = instruments.find((i) => i.symbol === symbol)
      if (!instrument) {
        const { data, error } = await supabase
          .from('instruments')
          .insert({ symbol, sector: form.sector || null })
          .select()
          .single()
        if (error) throw error
        instrument = data
      }

      const { error: insErr } = await supabase.from('ledger_entries').insert({
        instrument_id: instrument.id,
        brokerage_id: form.brokerage_id,
        entry_date: form.entry_date,
        side: form.side,
        units: form.units === '' ? null : Number(form.units),
        price_per_unit: form.price_per_unit === '' ? null : Number(form.price_per_unit),
        commission: form.commission === '' ? 0 : Number(form.commission),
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
    if (!confirm('Delete this entry? This changes your running average cost for that stock.')) return
    await supabase.from('ledger_entries').delete().eq('id', id)
    await loadAll()
  }

  const filteredEntries = useMemo(() => {
    return entries
      .filter((e) => {
        if (search.trim()) {
          const q = search.trim().toUpperCase()
          const sym = (e.instruments?.symbol || '').toUpperCase()
          const note = (e.note || '').toUpperCase()
          if (!sym.includes(q) && !note.includes(q)) return false
        }
        if (brokerageFilter !== 'all' && e.brokerages?.code !== brokerageFilter && e.brokerage_id !== brokerageFilter) {
          return false
        }
        if (sideFilter !== 'all' && e.side !== sideFilter) {
          return false
        }
        if (startDate && e.entry_date < startDate) {
          return false
        }
        if (endDate && e.entry_date > endDate) {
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
        if (sortField === 'entry_date') {
          valA = a.entry_date || ''
          valB = b.entry_date || ''
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
        }

        valA = Number(valA || 0)
        valB = Number(valB || 0)
        return sortAsc ? valA - valB : valB - valA
      })
  }, [entries, search, brokerageFilter, sideFilter, startDate, endDate, sortField, sortAsc])

  function handleSort(field) {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(field === 'symbol' || field === 'brokerage' ? true : false)
    }
  }

  const hasActiveFilters = search || brokerageFilter !== 'all' || sideFilter !== 'all' || startDate || endDate
  const totalFilteredCommission = useMemo(() => {
    return filteredEntries.reduce((sum, e) => sum + Number(e.commission || 0), 0)
  }, [filteredEntries])

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="bg-panel border border-line rounded-xl p-5 grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
        <Field label="Instrument">
          <input
            list="symbols"
            value={form.symbol}
            onChange={(e) => setForm({ ...form, symbol: e.target.value })}
            placeholder="e.g. GP or CHARGE"
            className="input"
            required
          />
          <datalist id="symbols">
            {instruments.map((i) => <option key={i.id} value={i.symbol} />)}
          </datalist>
        </Field>
        <Field label="Sector (new only)">
          <input value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} className="input" placeholder="Pharma, Telecom/IT…" />
        </Field>
        <Field label="Brokerage">
          <select value={form.brokerage_id} onChange={(e) => setForm({ ...form, brokerage_id: e.target.value })} className="input" required>
            {brokerages.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
          </select>
        </Field>
        <Field label="Date">
          <input type="date" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} className="input" required />
        </Field>
        <Field label="Side">
          <select value={form.side} onChange={(e) => setForm({ ...form, side: e.target.value })} className="input">
            <option value="Credit">Credit (buy)</option>
            <option value="Debit">Debit (sell / charge)</option>
          </select>
        </Field>
        <Field label="Units">
          <input type="number" step="any" value={form.units} onChange={(e) => setForm({ ...form, units: e.target.value })} className="input" placeholder="leave blank for a charge" />
        </Field>
        <Field label="Price / Unit">
          <input type="number" step="any" value={form.price_per_unit} onChange={(e) => setForm({ ...form, price_per_unit: e.target.value })} className="input" />
        </Field>
        <Field label="Commission / Fee">
          <input type="number" step="any" value={form.commission} onChange={(e) => setForm({ ...form, commission: e.target.value })} className="input" />
        </Field>
        <Field label="Note" className="col-span-2 md:col-span-3">
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="input" />
        </Field>
        <button type="submit" disabled={saving} className="bg-mint text-ink font-semibold rounded-lg py-2.5 hover:opacity-90 disabled:opacity-50 transition">
          {saving ? 'Saving…' : 'Add entry'}
        </button>
        {error && <p className="col-span-full text-loss text-sm">{error}</p>}
      </form>

      <div className="bg-panel border border-line rounded-xl overflow-hidden flex flex-col">
        <div className="px-5 py-3 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted uppercase tracking-wide">Stock Instrument Ledger</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-panel2 text-paper font-num border border-line">
              {filteredEntries.length} of {entries.length} entries
            </span>
            {totalFilteredCommission > 0 && (
              <span className="text-xs text-muted font-num hidden sm:inline">
                Commission: <span className="text-paper">{fmtMoney(totalFilteredCommission)}</span>
              </span>
            )}
          </div>
          {hasActiveFilters && (
            <button
              onClick={() => {
                setSearch('')
                setBrokerageFilter('all')
                setSideFilter('all')
                setStartDate('')
                setEndDate('')
              }}
              className="text-xs text-mint hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Filter Toolbar */}
        <div className="p-3 border-b border-line bg-panel2/40 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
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
              <option value="all">All BO Houses</option>
              {brokerages.map((b) => (
                <option key={b.id} value={b.code}>{b.code}</option>
              ))}
            </select>
          </div>
          <div>
            <select
              value={sideFilter}
              onChange={(e) => setSideFilter(e.target.value)}
              className="input py-1.5 text-xs"
            >
              <option value="all">All Sides</option>
              <option value="Credit">Credit (Buy)</option>
              <option value="Debit">Debit (Sell / Fee)</option>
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
                  onClick={() => handleSort('entry_date')}
                  className="px-5 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Date {sortField === 'entry_date' && (sortAsc ? '▲' : '▼')}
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
                  BO House {sortField === 'brokerage' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('side')}
                  className="px-3 py-2.5 font-normal cursor-pointer hover:text-paper transition"
                >
                  Side {sortField === 'side' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('units')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  Units {sortField === 'units' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('price_per_unit')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  Price/Unit {sortField === 'price_per_unit' && (sortAsc ? '▲' : '▼')}
                </th>
                <th
                  onClick={() => handleSort('commission')}
                  className="px-3 py-2.5 font-normal text-right cursor-pointer hover:text-paper transition"
                >
                  Commission {sortField === 'commission' && (sortAsc ? '▲' : '▼')}
                </th>
                <th className="px-5 py-2.5 font-normal"></th>
              </tr>
            </thead>
            <tbody className="font-num">
              {filteredEntries.map((e) => (
                <tr key={e.id} className="border-b border-line/60 hover:bg-panel2 transition group">
                  <td className="px-5 py-2 text-muted">{fmtDate(e.entry_date)}</td>
                  <td className="px-3 py-2 text-paper font-medium">{e.instruments?.symbol}</td>
                  <td className="px-3 py-2 text-muted">{e.brokerages?.code}</td>
                  <td className={`px-3 py-2 font-medium ${e.side === 'Credit' ? 'text-mint' : 'text-loss'}`}>{e.side}</td>
                  <td className="px-3 py-2 text-right">{e.units != null ? Number(e.units).toLocaleString() : '—'}</td>
                  <td className="px-3 py-2 text-right">{e.price_per_unit ? fmtMoney(e.price_per_unit) : '—'}</td>
                  <td className="px-3 py-2 text-right">{fmtMoney(e.commission)}</td>
                  <td className="px-5 py-2 text-right">
                    <button onClick={() => handleDelete(e.id)} className="text-muted hover:text-loss opacity-0 group-hover:opacity-100 transition text-xs">
                      delete
                    </button>
                  </td>
                </tr>
              ))}
              {filteredEntries.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-muted">
                    {hasActiveFilters ? 'No ledger entries match your filter criteria.' : 'No ledger entries yet.'}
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
