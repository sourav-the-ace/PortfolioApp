export function fmtMoney(n) {
  const v = Number(n) || 0
  return v.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function fmtPct(n) {
  const v = Number(n) || 0
  return (v * 100).toFixed(2) + '%'
}

export function gainClass(n) {
  const v = Number(n) || 0
  if (v > 0) return 'text-green-600'
  if (v < 0) return 'text-red-600'
  return 'text-slate-500'
}

// Ensures an instrument row exists for a symbol, creating it if needed.
// Returns the instrument id.
export async function ensureInstrument(supabase, symbol, sector = null) {
  const clean = symbol.trim().toUpperCase()
  const { data: existing, error: findErr } = await supabase
    .from('instruments')
    .select('id')
    .eq('symbol', clean)
    .maybeSingle()
  if (findErr) throw findErr
  if (existing) return existing.id

  const { data: created, error: insertErr } = await supabase
    .from('instruments')
    .insert({ symbol: clean, sector })
    .select('id')
    .single()
  if (insertErr) throw insertErr
  return created.id
}