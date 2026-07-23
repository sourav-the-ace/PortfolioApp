import { fmtMoney, gainClass } from '../lib/format'

export default function StatCard({ label, value, sub, signed = false }) {
  const cls = signed ? gainClass(value) : 'text-paper'
  return (
    <div className="bg-panel border border-line rounded-xl px-5 py-4">
      <div className="text-xs text-muted uppercase tracking-wide">{label}</div>
      <div className={`font-num text-xl mt-1.5 ${cls}`}>{fmtMoney(value)}</div>
      {sub && <div className="text-xs text-muted mt-1 font-num">{sub}</div>}
    </div>
  )
}
