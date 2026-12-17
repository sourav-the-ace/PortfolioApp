export { fmtMoney, fmtPct, fmtDate, gainClass } from './format'

export const BROKERAGE_COMMISSION_RATES = {
  MSSL: 0.0035, // 0.35%
  SBSL: 0.004,  // 0.40%
  MF: 0,        // 0% (Mutual Fund)
}

export const DEFAULT_COMMISSION_RATE = 0.004

export const BROKERAGE_NAMES = {
  MF: 'Mutual Fund',
}

/** Returns the commission rate as a decimal fraction (e.g. 0.0035 for 0.35%). */
export function getBrokerageCommissionRate(code) {
  if (!code) return DEFAULT_COMMISSION_RATE
  const normalized = code.trim().toUpperCase()
  return Object.prototype.hasOwnProperty.call(BROKERAGE_COMMISSION_RATES, normalized)
    ? BROKERAGE_COMMISSION_RATES[normalized]
    : DEFAULT_COMMISSION_RATE
}

/** Returns the commission rate as a percentage number (e.g. 0.35 for 0.35%, 0 for 0%). */
export function getBrokerageCommissionPct(code) {
  return Math.round(getBrokerageCommissionRate(code) * 100 * 10000) / 10000
}

export const ZERO_CASH_BROKERAGES = new Set(['MF'])

/** Returns true for account types whose available cash balance is always zero (e.g. Mutual Funds). */
export function isZeroCashBrokerage(code) {
  if (!code) return false
  return ZERO_CASH_BROKERAGES.has(code.trim().toUpperCase())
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