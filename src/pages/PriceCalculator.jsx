import { useEffect, useState, useMemo } from 'react'
import { supabase } from '../lib/supabaseClient'
import { fmtMoney, fmtPct } from '../lib/format'
import { BROKERAGE_COMMISSION_RATES, getBrokerageCommissionPct } from '../lib/helper'

export default function PriceCalculator() {
  const [holdings, setHoldings] = useState([])
  const [brokerages, setBrokerages] = useState([])
  const [loading, setLoading] = useState(true)

  // Mode: 'holding' (pick from portfolio) or 'manual' (enter any values)
  const [mode, setMode] = useState('holding')
  const [selectedHoldingKey, setSelectedHoldingKey] = useState('')

  // Current Position Inputs
  const [symbol, setSymbol] = useState('')
  const [currentUnits, setCurrentUnits] = useState('')
  const [currentAvgCost, setCurrentAvgCost] = useState('')
  const [currentLtp, setCurrentLtp] = useState('')

  // New Purchase Inputs
  const [newUnits, setNewUnits] = useState('')
  const [newPrice, setNewPrice] = useState('')
  const [commissionRate, setCommissionRate] = useState(0.35) // in percent, e.g. 0.35%
  const [selectedBroker, setSelectedBroker] = useState('MSSL')

  // Target Exit Simulator
  const [targetPrice, setTargetPrice] = useState('')

  useEffect(() => {
    async function load() {
      setLoading(true)
      const [h, b] = await Promise.all([
        supabase.from('v_holdings').select('*').order('symbol'),
        supabase.from('brokerages').select('*').order('code'),
      ])
      const hData = h.data ?? []
      setHoldings(hData)
      setBrokerages(b.data ?? [])

      if (hData.length > 0) {
        const first = hData[0]
        const key = `${first.instrument_id}-${first.brokerage_id}`
        setSelectedHoldingKey(key)
        applyHolding(first)
      }
      setLoading(false)
    }
    load()
  }, [])

  function applyHolding(h) {
    if (!h) return
    setSymbol(h.symbol || '')
    setCurrentUnits(h.units != null ? String(h.units) : '')
    setCurrentAvgCost(h.avg_cost != null ? String(h.avg_cost) : '')
    setCurrentLtp(h.last_price != null ? String(h.last_price) : '')
    const bCode = h.brokerage_code || 'MSSL'
    setSelectedBroker(bCode)
    setCommissionRate(getBrokerageCommissionPct(bCode))
  }

  function handleSelectHolding(key) {
    setSelectedHoldingKey(key)
    const found = holdings.find((h) => `${h.instrument_id}-${h.brokerage_id}` === key)
    if (found) {
      applyHolding(found)
    }
  }

  function handleBrokerChange(bCode) {
    setSelectedBroker(bCode)
    setCommissionRate(getBrokerageCommissionPct(bCode))
  }

  const brokerPresets = useMemo(() => {
    const codes = new Set([
      ...Object.keys(BROKERAGE_COMMISSION_RATES),
      ...brokerages.map((b) => b.code),
    ])
    return Array.from(codes).sort().map((code) => ({
      code,
      pct: getBrokerageCommissionPct(code),
    }))
  }, [brokerages])

  // Calculations
  const x = Number(currentUnits) || 0
  const oldAvg = Number(currentAvgCost) || 0
  const oldTotalCost = x * oldAvg

  const y = Number(newUnits) || 0
  const z = Number(newPrice) || 0
  const rateFraction = (Number(commissionRate) || 0) / 100

  const newGross = y * z
  const newCommission = Math.round(newGross * rateFraction * 100) / 100
  const newTotalBuyCost = newGross + newCommission

  const updatedTotalUnits = x + y
  const updatedTotalCost = oldTotalCost + newTotalBuyCost
  const updatedAvgCost = updatedTotalUnits > 0 ? updatedTotalCost / updatedTotalUnits : 0

  const diffAvg = updatedAvgCost - oldAvg
  const pctChange = oldAvg > 0 ? (diffAvg / oldAvg) * 100 : 0

  // Break-even price including sell commission
  const breakEvenPrice = rateFraction < 1 ? updatedAvgCost / (1 - rateFraction) : updatedAvgCost

  // Target Exit Calculations
  const target = Number(targetPrice) || 0
  const targetGrossProceeds = updatedTotalUnits * target
  const targetSellCommission = Math.round(targetGrossProceeds * rateFraction * 100) / 100
  const targetNetProceeds = targetGrossProceeds - targetSellCommission
  const targetNetProfit = targetNetProceeds - updatedTotalCost
  const targetRoi = updatedTotalCost > 0 ? (targetNetProfit / updatedTotalCost) * 100 : 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-panel border border-line rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-paper">Average Buy Price Calculator</h1>
          <p className="text-xs text-muted mt-1">
            Calculate your new average cost per share when buying additional lots, including exact broker commissions.
          </p>
        </div>
        <div className="flex items-center gap-1 bg-panel2 p-1 rounded-lg border border-line text-xs">
          <button
            onClick={() => setMode('holding')}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              mode === 'holding' ? 'bg-mint text-ink font-semibold' : 'text-muted hover:text-paper'
            }`}
          >
            From Portfolio ({holdings.length})
          </button>
          <button
            onClick={() => {
              setMode('manual')
              setSymbol('')
              setCurrentUnits('')
              setCurrentAvgCost('')
              setCurrentLtp('')
            }}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              mode === 'manual' ? 'bg-mint text-ink font-semibold' : 'text-muted hover:text-paper'
            }`}
          >
            Custom / Manual
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Inputs Section */}
        <div className="lg:col-span-5 space-y-5">
          {/* Section 1: Current Stock Position */}
          <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                1. Current Holding (x amount)
              </span>
              {mode === 'holding' && (
                <span className="text-xs text-mint font-num">Auto-populated</span>
              )}
            </div>

            {mode === 'holding' && (
              <div>
                <label className="block text-xs text-muted mb-1">Select from Portfolio</label>
                <select
                  value={selectedHoldingKey}
                  onChange={(e) => handleSelectHolding(e.target.value)}
                  className="input text-sm"
                  disabled={loading || holdings.length === 0}
                >
                  {holdings.map((h) => (
                    <option key={`${h.instrument_id}-${h.brokerage_id}`} value={`${h.instrument_id}-${h.brokerage_id}`}>
                      {h.symbol} — {Number(h.units).toLocaleString()} units @ {fmtMoney(h.avg_cost)} ({h.brokerage_code})
                    </option>
                  ))}
                  {holdings.length === 0 && <option value="">No holdings found in portfolio</option>}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted mb-1">Stock Symbol</label>
                <input
                  type="text"
                  placeholder="e.g. GP"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                  className="input uppercase text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Current LTP (Market)</label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 244.50"
                  value={currentLtp}
                  onChange={(e) => setCurrentLtp(e.target.value)}
                  className="input text-sm font-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted mb-1">Current Units (x)</label>
                <input
                  type="number"
                  step="any"
                  placeholder="Units owned"
                  value={currentUnits}
                  onChange={(e) => setCurrentUnits(e.target.value)}
                  className="input text-sm font-num"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Current Avg Cost (BDT)</label>
                <input
                  type="number"
                  step="any"
                  placeholder="Avg cost"
                  value={currentAvgCost}
                  onChange={(e) => setCurrentAvgCost(e.target.value)}
                  className="input text-sm font-num"
                />
              </div>
            </div>

            {x > 0 && oldAvg > 0 && (
              <div className="bg-panel2/60 border border-line/60 rounded-lg p-2.5 flex justify-between items-center text-xs">
                <span className="text-muted">Current Invested Cost:</span>
                <span className="font-num text-paper font-medium">{fmtMoney(oldTotalCost)}</span>
              </div>
            )}
          </div>

          {/* Section 2: Planned New Purchase */}
          <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                2. Planned New Buy
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted mb-1">New Units to Buy</label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 500"
                  value={newUnits}
                  onChange={(e) => setNewUnits(e.target.value)}
                  className="input text-sm font-num"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Buy Price per Unit</label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 235.00"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="input text-sm font-num"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs text-muted">Brokerage & Commission Rate</label>
                <div className="flex items-center gap-1.5 text-xs flex-wrap">
                  {brokerPresets.map(({ code, pct }) => {
                    const isSelected = selectedBroker === code && Number(commissionRate) === pct
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleBrokerChange(code)}
                        className={`px-2 py-0.5 rounded text-[11px] border transition ${
                          isSelected
                            ? 'bg-mint text-ink border-mint font-semibold'
                            : 'border-line text-muted hover:text-paper'
                        }`}
                      >
                        {code} ({pct === 0 ? '0%' : `${pct.toFixed(2)}%`})
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={commissionRate}
                  onChange={(e) => setCommissionRate(e.target.value)}
                  className="input text-sm font-num"
                  placeholder="Commission %"
                />
                <span className="text-xs text-muted font-num">%</span>
              </div>
            </div>

            {/* Quick Summary of New Purchase */}
            {y > 0 && z > 0 && (
              <div className="bg-panel2/80 border border-line rounded-lg p-3 space-y-1.5 text-xs font-num">
                <div className="flex justify-between text-muted">
                  <span>Gross Value:</span>
                  <span className="text-paper">{fmtMoney(newGross)}</span>
                </div>
                <div className="flex justify-between text-muted">
                  <span>Commission ({commissionRate}%):</span>
                  <span className="text-paper">{fmtMoney(newCommission)}</span>
                </div>
                <div className="flex justify-between border-t border-line/60 pt-1.5 font-medium text-paper">
                  <span>Total Cash Required:</span>
                  <span className="text-mint">{fmtMoney(newTotalBuyCost)}</span>
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Target Exit Simulator */}
          <div className="bg-panel border border-line rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                3. Target Price & Profit Simulator
              </span>
              <span className="text-[11px] text-muted">Optional</span>
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">Target Exit Price per Share (BDT)</label>
              <input
                type="number"
                step="any"
                placeholder={updatedAvgCost > 0 ? `e.g. ${(updatedAvgCost * 1.1).toFixed(1)}` : 'e.g. 260'}
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                className="input text-sm font-num"
              />
            </div>
            {target > 0 && updatedTotalUnits > 0 && (
              <div className="bg-panel2/80 border border-line rounded-lg p-3 space-y-1.5 text-xs font-num">
                <div className="flex justify-between text-muted">
                  <span>Total Gross Exit Value:</span>
                  <span className="text-paper">{fmtMoney(targetGrossProceeds)}</span>
                </div>
                <div className="flex justify-between text-muted">
                  <span>Sell Commission ({commissionRate}%):</span>
                  <span className="text-loss">-{fmtMoney(targetSellCommission)}</span>
                </div>
                <div className="flex justify-between text-muted">
                  <span>Net Cash Inflow:</span>
                  <span className="text-paper">{fmtMoney(targetNetProceeds)}</span>
                </div>
                <div className="flex justify-between border-t border-line/60 pt-1.5 font-medium">
                  <span>Projected Net Profit:</span>
                  <span className={targetNetProfit >= 0 ? 'text-mint' : 'text-loss'}>
                    {targetNetProfit >= 0 ? '+' : ''}{fmtMoney(targetNetProfit)} ({fmtPct(targetRoi / 100)})
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Output Dashboard */}
        <div className="lg:col-span-7 space-y-5">
          {/* Main Result Card */}
          <div className="bg-panel border border-line rounded-xl p-6 relative overflow-hidden">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted mb-4">
              Calculation Result & Impact
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-panel2 border border-line rounded-xl p-4">
                <div className="text-xs text-muted mb-1">New Average Cost per Unit</div>
                <div className="text-2xl font-bold font-num text-mint">
                  {updatedTotalUnits > 0 ? fmtMoney(updatedAvgCost) : '—'}
                </div>
                <div className="mt-2 text-xs flex items-center gap-1.5">
                  {oldAvg > 0 && y > 0 ? (
                    diffAvg < 0 ? (
                      <span className="text-mint font-medium font-num">
                        ↓ Averaged down by {fmtMoney(Math.abs(diffAvg))} ({fmtPct(diffAvg / oldAvg)})
                      </span>
                    ) : diffAvg > 0 ? (
                      <span className="text-loss font-medium font-num">
                        ↑ Averaged up by +{fmtMoney(diffAvg)} (+{fmtPct(diffAvg / oldAvg)})
                      </span>
                    ) : (
                      <span className="text-muted">No change in average cost</span>
                    )
                  ) : (
                    <span className="text-muted">Enter new buy units & price</span>
                  )}
                </div>
              </div>

              <div className="bg-panel2 border border-line rounded-xl p-4">
                <div className="text-xs text-muted mb-1">Break-Even Sell Price</div>
                <div className="text-2xl font-bold font-num text-paper">
                  {updatedTotalUnits > 0 ? fmtMoney(breakEvenPrice) : '—'}
                </div>
                <div className="mt-2 text-xs text-muted">
                  Includes {commissionRate}% sell commission on exit
                </div>
              </div>
            </div>

            {/* Comparison Details Table */}
            <div className="mt-6 border border-line rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-panel2/80 text-left text-muted border-b border-line text-xs uppercase tracking-wide">
                    <th className="px-4 py-2.5 font-normal">Metric</th>
                    <th className="px-3 py-2.5 font-normal text-right">Current</th>
                    <th className="px-3 py-2.5 font-normal text-right">New Buy</th>
                    <th className="px-4 py-2.5 font-normal text-right text-paper">After Purchase</th>
                  </tr>
                </thead>
                <tbody className="font-num divide-y divide-line/60">
                  <tr>
                    <td className="px-4 py-2.5 text-muted">Total Units</td>
                    <td className="px-3 py-2.5 text-right text-paper">{x.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right text-mint">+{y.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-paper">{updatedTotalUnits.toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-muted">Price / Unit</td>
                    <td className="px-3 py-2.5 text-right text-paper">{fmtMoney(oldAvg)}</td>
                    <td className="px-3 py-2.5 text-right text-paper">{fmtMoney(z)}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-mint">{fmtMoney(updatedAvgCost)}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-muted">Commission Paid</td>
                    <td className="px-3 py-2.5 text-right text-muted">—</td>
                    <td className="px-3 py-2.5 text-right text-loss">+{fmtMoney(newCommission)}</td>
                    <td className="px-4 py-2.5 text-right text-muted font-num">{fmtMoney(newCommission)}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 text-muted">Total Cost Basis</td>
                    <td className="px-3 py-2.5 text-right text-paper">{fmtMoney(oldTotalCost)}</td>
                    <td className="px-3 py-2.5 text-right text-mint">+{fmtMoney(newTotalBuyCost)}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-paper">{fmtMoney(updatedTotalCost)}</td>
                  </tr>
                  {Number(currentLtp) > 0 && (
                    <tr>
                      <td className="px-4 py-2.5 text-muted">Market Value (at LTP {fmtMoney(currentLtp)})</td>
                      <td className="px-3 py-2.5 text-right text-paper">{fmtMoney(x * Number(currentLtp))}</td>
                      <td className="px-3 py-2.5 text-right text-paper">{fmtMoney(y * Number(currentLtp))}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-paper">
                        {fmtMoney(updatedTotalUnits * Number(currentLtp))}
                      </td>
                    </tr>
                  )}
                  {Number(currentLtp) > 0 && updatedTotalCost > 0 && (
                    <tr>
                      <td className="px-4 py-2.5 text-muted">Unrealized G/L (at LTP)</td>
                      <td className="px-3 py-2.5 text-right font-num">
                        <span className={(x * Number(currentLtp)) - oldTotalCost >= 0 ? 'text-mint' : 'text-loss'}>
                          {fmtMoney((x * Number(currentLtp)) - oldTotalCost)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-muted">—</td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        <span className={(updatedTotalUnits * Number(currentLtp)) - updatedTotalCost >= 0 ? 'text-mint' : 'text-loss'}>
                          {fmtMoney((updatedTotalUnits * Number(currentLtp)) - updatedTotalCost)}
                        </span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Practical Advice / Insight */}
            <div className="mt-5 p-4 rounded-xl bg-panel2/60 border border-line text-xs text-muted leading-relaxed">
              <span className="text-paper font-semibold block mb-1">💡 Formula Grounding:</span>
              <span>
                New Average Cost = <code className="text-mint bg-ink px-1.5 py-0.5 rounded font-num">(Current Cost Basis + (New Units × Price + Commission)) ÷ Total Units</code>.
                The commission is capitalized directly into your cost basis exactly matching the Dhaka Stock Exchange and your broker statement ledger rules.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
