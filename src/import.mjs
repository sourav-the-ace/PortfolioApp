// import.mjs — run with: node import.mjs
import { createClient } from '@supabase/supabase-js'
import { parse } from 'csv-parse/sync'
import fs from 'fs'

const supabase = createClient(
  'https://eqwvdegvasaiwawgwdhm.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVxd3ZkZWd2YXNhaXdhd2d3ZGhtIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDYyMDQyOCwiZXhwIjoyMTAwMTk2NDI4fQ.HV1Im-jWLopwr_gxwEUSbh2JCJps5ru0aKd4zNEyWKc'   // service role, not anon — bypasses RLS for this one-off import
)

function readCsv(path) {
  return parse(fs.readFileSync(path), { columns: true, skip_empty_lines: true, trim: true })
}

const BROKERAGE_NAMES = {
  MF: 'Mutual Fund',
}

async function getOrCreateBrokerage(code) {
  let { data } = await supabase.from('brokerages').select('id').eq('code', code).maybeSingle()
  if (data) return data.id
  const { data: created, error } = await supabase
    .from('brokerages').insert({ code, name: BROKERAGE_NAMES[code] || code }).select('id').single()
  if (error) throw error
  return created.id
}

async function getOrCreateInstrument(symbol, sector) {
  const clean = symbol.trim().toUpperCase()
  let { data } = await supabase.from('instruments').select('id').eq('symbol', clean).maybeSingle()
  if (data) return data.id
  const { data: created, error } = await supabase
    .from('instruments').insert({ symbol: clean, sector: sector || null }).select('id').single()
  if (error) throw error
  return created.id
}

async function importLedger() {
  const rows = readCsv('./ledger.csv')
  for (const r of rows) {
    const brokerageId = await getOrCreateBrokerage(r['BO House'].trim())
    const symbol = r['Company'].trim().toUpperCase()
    const isCharge = symbol === 'CHARGE'
    const instrumentId = await getOrCreateInstrument(symbol, r['Sector'])

    const { error } = await supabase.from('ledger_entries').insert({
      instrument_id: instrumentId,
      brokerage_id: brokerageId,
      entry_date: r['Date'],                          // must be YYYY-MM-DD
      side: r['Debit/Credit'] === 'Debit' ? 'Debit' : 'Credit',
      units: isCharge ? null : Number(r['Unit']),
      price_per_unit: isCharge ? null : Number(r['Price/Unit']),
      commission: Number(r['Commission'] || 0),
      note: r['Note'] || null,
    })
    if (error) console.error('ledger row failed:', r, error.message)
  }
  console.log(`Imported ${rows.length} ledger rows`)
}

/*async function importDeposits() {
  const rows = readCsv('./deposits.csv')
  for (const r of rows) {
    const brokerageId = await getOrCreateBrokerage(r['BO House'].trim())
    const { error } = await supabase.from('deposits').insert({
      brokerage_id: brokerageId,
      deposit_date: r['Date'],
      category: (r['Category'] || 'cash').toLowerCase(),
      amount: Number(r['Amount']),
    })
    if (error) console.error('deposit row failed:', r, error.message)
  }
  console.log(`Imported ${rows.length} deposits`)
}

async function importDividends() {
  const rows = readCsv('./dividends.csv')
  for (const r of rows) {
    const brokerageId = await getOrCreateBrokerage(r['BO House'].trim())
    const instrumentId = await getOrCreateInstrument(r['Symbol'])
    const { error } = await supabase.from('dividends').insert({
      instrument_id: instrumentId,
      brokerage_id: brokerageId,
      payment_date: r['Payment Date'],
      tax_year: r['Tax Year'],
      gross_amount: Number(r['Gross Amount']),
      tax_amount: Number(r['Tax Amount'] || 0),
    })
    if (error) console.error('dividend row failed:', r, error.message)
  }
  console.log(`Imported ${rows.length} dividends`)
}

await importDeposits()
await importDividends()*/
await importLedger()      // do this first — ledger_entries triggers the recalc
