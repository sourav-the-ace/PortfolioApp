import { useEffect, useState } from 'react'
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

  const total = rows.reduce((s, r) => s + Number(r.amount), 0)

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

      <div className="bg-panel border border-line rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-line text-sm text-muted uppercase tracking-wide flex justify-between">
          <span>All deposits</span>
          <span className="font-num text-paper">{fmtMoney(total)}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted border-b border-line">
                <th className="px-5 py-2 font-normal">Date</th>
                <th className="px-3 py-2 font-normal">Brokerage</th>
                <th className="px-3 py-2 font-normal">Category</th>
                <th className="px-3 py-2 font-normal">Note</th>
                <th className="px-3 py-2 font-normal text-right">Amount</th>
                <th className="px-5 py-2 font-normal"></th>
              </tr>
            </thead>
            <tbody className="font-num">
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line/60 hover:bg-panel2 group">
                  <td className="px-5 py-2 text-muted">{fmtDate(r.deposit_date)}</td>
                  <td className="px-3 py-2 text-paper">{r.brokerages?.code}</td>
                  <td className="px-3 py-2 text-muted capitalize">{r.category}</td>
                  <td className="px-3 py-2 text-muted">{r.note ?? '—'}</td>
                  <td className="px-3 py-2 text-right">{fmtMoney(r.amount)}</td>
                  <td className="px-5 py-2 text-right">
                    <button onClick={() => handleDelete(r.id)} className="text-muted hover:text-loss opacity-0 group-hover:opacity-100 transition text-xs">delete</button>
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-6 text-center text-muted">No deposits recorded yet.</td></tr>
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
