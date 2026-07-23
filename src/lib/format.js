export function fmtMoney(n) {
  if (n === null || n === undefined || isNaN(n)) return '—'
  const v = Number(n)
  return v.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function fmtPct(n) {
  if (n === null || n === undefined || isNaN(n)) return '—'
  return `${(Number(n) * 100).toFixed(2)}%`
}

export function fmtDate(d) {
  if (!d) return '—'
  return new Date(d).toISOString().slice(0, 10)
}

export function gainClass(n) {
  if (n === null || n === undefined || isNaN(n)) return 'text-muted'
  return Number(n) >= 0 ? 'text-mint' : 'text-loss'
}
