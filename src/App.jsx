import { BrowserRouter, Routes, Route } from 'react-router-dom'
import AuthGate from './components/AuthGate'
import Nav from './components/Nav'
import Portfolio from './pages/Portfolio'
import Ledger from './pages/Ledger'
import Dividends from './pages/Dividends'
import Deposits from './pages/Deposits'
import MonthlyGrowth from './pages/MonthlyGrowth'
import PriceCalculator from './pages/PriceCalculator'
import DividendCalculator from './pages/DividendCalculator' 



export default function App() {
  return (
    <AuthGate>
      <BrowserRouter>
        <div className="min-h-screen bg-ink">
          <Nav />
          <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
            <Routes>
              <Route path="/" element={<Portfolio />} />
              <Route path="/ledger" element={<Ledger />} />
              <Route path="/dividends" element={<Dividends />} />
              <Route path="/deposits" element={<Deposits />} />
              <Route path="/monthly-growth" element={<MonthlyGrowth />} />
              <Route path="/price-calculator" element={<PriceCalculator />} />
              <Route path="/dividend-calculator" element={<DividendCalculator />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AuthGate>
  )
}
