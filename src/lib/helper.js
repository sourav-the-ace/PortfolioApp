export { fmtMoney, fmtPct, fmtDate, gainClass } from './format'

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