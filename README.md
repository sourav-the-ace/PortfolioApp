# 📊 Portfolio Tracker & Ledger — Comprehensive Architecture & Overview

> **A modern, terminal-styled equity portfolio tracker and ledger management system designed for individual investors in the Bangladesh capital markets (DSE/CSE).**

---

## 📑 Table of Contents
1. [Executive Summary](#-executive-summary)
2. [Software Architect Perspective](#-1-software-architect-perspective)
   - [2.1 System Design & Architecture Topology](#21-system-design--architecture-topology)
   - [2.2 Architecture Patterns & Principles](#22-architecture-patterns--principles)
   - [2.3 Database Schema & View-Driven Abstraction](#23-database-schema--view-driven-abstraction)
   - [2.4 Entity-Relationship Diagram (ERD)](#24-entity-relationship-diagram-erd)
   - [2.5 Scalability & Data Throughput Assessment](#25-scalability--data-throughput-assessment)
   - [2.6 Security Audit & Critical Vulnerabilities](#26-security-audit--critical-vulnerabilities)
3. [Software Developer Perspective](#-2-software-developer-perspective)
   - [3.1 Codebase Structure & File Mapping](#31-codebase-structure--file-mapping)
   - [3.2 Component Hierarchy & Data Flow](#32-component-hierarchy--data-flow)
   - [3.3 Key Implementation Deep-Dives](#33-key-implementation-deep-dives)
   - [3.4 Code Smells, Technical Debt & Refactoring Targets](#34-code-smells-technical-debt--refactoring-targets)
   - [3.5 Development & Build Workflow](#35-development--build-workflow)
4. [Product Manager Perspective](#-3-product-manager-perspective)
   - [4.1 Product Vision & Target Audience](#41-product-vision--target-audience)
   - [4.2 Feature Matrix & Capabilities](#42-feature-matrix--capabilities)
   - [4.3 User Journey & Workflows](#43-user-journey--workflows)
   - [4.4 UI/UX & Design System Evaluation](#44-uiux--design-system-evaluation)
   - [4.5 Feature Gaps & Strategic Opportunities](#45-feature-gaps--strategic-opportunities)
5. [Actionable Roadmap & Strategic Recommendations](#-4-actionable-roadmap--strategic-recommendations)
   - [5.1 Priority Matrix (P0 / P1 / P2)](#51-priority-matrix-p0--p1--p2)
   - [5.2 Guiding Questions for Engineering & Product Alignment](#52-guiding-questions-for-engineering--product-alignment)

---

## 🚀 Executive Summary

The **Portfolio Tracker & Ledger** is a Single-Page Application (SPA) built with **React 18**, **Vite**, **Tailwind CSS**, and **Supabase (PostgreSQL)**. It delivers a fast, low-friction, high-density financial cockpit for investors managing stock and mutual fund holdings across multiple Beneficiary Owner (BO) / investment accounts (such as Mona Financial Services Ltd [MSSL], Sheltech Brokerage Ltd [SBSL], and Mutual Fund [MF]).

```
┌────────────────────────────────────────────────────────────────────────┐
│                          Tech Stack At a Glance                        │
├───────────────────┬────────────────────────────────────────────────────┤
│ Frontend Core     │ React 18.3, React Router DOM 6.26, Vite 5.4        │
├───────────────────┼────────────────────────────────────────────────────┤
│ Styling & UI      │ Tailwind CSS 3.4, Custom Dark Palette, PostCSS     │
├───────────────────┼────────────────────────────────────────────────────┤
│ Visualizations    │ Recharts 2.12 (Interactive Pie/Donut & Line Charts)│
├───────────────────┼────────────────────────────────────────────────────┤
│ Backend / DB      │ Supabase (PostgreSQL 15+, PostgREST, Auth, RPC)   │
├───────────────────┼────────────────────────────────────────────────────┤
│ Batch Utilities   │ Node.js ES Modules, csv-parse                      │
├───────────────────┼────────────────────────────────────────────────────┤
│ Target Market     │ Bangladesh Stock Market (DSE/CSE) — Taka (en-BD)   │
└───────────────────┴────────────────────────────────────────────────────┘
```

---

## 🏛️ 1. Software Architect Perspective

### 2.1 System Design & Architecture Topology

The application employs a **Serverless / BaaS (Backend-as-a-Service)** architecture model:

```mermaid
flowchart TD
    subgraph Client["Frontend Client (SPA)"]
        UI["React 18 SPA (Vite + Tailwind)"]
        Router["React Router v6"]
        AuthG["AuthGate Component"]
        ClientLib["@supabase/supabase-js Client"]
        Recharts["Recharts Visualization Engine"]
        
        UI --> Router
        Router --> AuthG
        AuthG --> ClientLib
        UI --> Recharts
    end

    subgraph SupabaseCloud["Supabase Cloud Infrastructure (BaaS)"]
        AuthService["GoTrue Auth Service"]
        PostgREST["PostgREST HTTP Gateway"]
        
        subgraph PostgresEngine["PostgreSQL Database Engine"]
            Tables[("Base Tables\n- instruments\n- brokerages\n- ledger_entries\n- deposits\n- dividends\n- monthly_overview")]
            Views[("Computed Views\n- v_holdings\n- v_realized_gain\n- v_charges\n- v_deposits_summary\n- v_dividends_summary\n- v_cash_flow\n- v_monthly_overview")]
            RPC[("Stored Procedures\n- sync_monthly_overview()")]
            Triggers[("Triggers & Recalculations")]
        end
    end

    subgraph OfflineScripts["Batch / Administration"]
        ImportScript["import.mjs (CSV Seeder)"]
    end

    ClientLib <-->|"JWT Session / OAuth"| AuthService
    ClientLib <-->|"REST API Queries & Filters"| PostgREST
    PostgREST <--> Tables
    PostgREST <--> Views
    ClientLib <-->|"RPC Calls"| RPC
    RPC --> Tables
    Triggers --> Tables
    
    ImportScript -->|"Bypasses RLS via Service Role"| PostgREST
```

---

### 2.2 Architecture Patterns & Principles

1. **Thin Client / Smart Database Pattern**:
   - The React frontend does not compute weighted average cost basis, realized gains, or FIFO/LIFO matching in JavaScript. Instead, heavy financial aggregation and mathematical accounting are delegated to PostgreSQL SQL Views (`v_holdings`, `v_realized_gain`, `v_cash_flow`, etc.).
   - The UI acts primarily as a presentation and ingestion layer, keeping client bundles lightweight and avoiding financial calculation discrepancies.

2. **View-Driven State Hydration**:
   - On the `Portfolio` overview page, seven independent PostgreSQL views are fetched in parallel using `Promise.all`:
     - `brokerages`
     - `v_holdings`
     - `v_realized_gain`
     - `v_charges`
     - `v_deposits_summary`
     - `v_dividends_summary`
     - `v_cash_flow`
   - The client then merges these tabular view streams into normalized in-memory brokerage rows and a combined portfolio aggregate.

3. **Reactive Auth Gating**:
   - `AuthGate` wraps the entire route tree, intercepting unauthenticated sessions, persisting JWT tokens in `localStorage`, and listening to `onAuthStateChange` events for automatic token refreshes.

---

### 2.3 Database Schema & View-Driven Abstraction

Based on code-level queries, relationships, and the seeder script, the underlying PostgreSQL relational structure is mapped as follows:

```mermaid
erDiagram
    BROKERAGES ||--o{ LEDGER_ENTRIES : "executes through"
    BROKERAGES ||--o{ DEPOSITS : "receives into"
    BROKERAGES ||--o{ DIVIDENDS : "clears through"
    
    INSTRUMENTS ||--o{ LEDGER_ENTRIES : "traded as"
    INSTRUMENTS ||--o{ DIVIDENDS : "yields"

    BROKERAGES {
        uuid id PK
        varchar code "e.g. MSSL, SBSL, MF"
        varchar name "Full Brokerage Name"
        timestamptz created_at
    }

    INSTRUMENTS {
        uuid id PK
        varchar symbol UK "e.g. GP, BATBC, CHARGE"
        varchar sector "e.g. Telecom, Pharma"
        timestamptz created_at
    }

    LEDGER_ENTRIES {
        uuid id PK
        uuid instrument_id FK
        uuid brokerage_id FK
        date entry_date
        varchar side "Credit (Buy) | Debit (Sell/Fee)"
        numeric units "Nullable for flat charges"
        numeric price_per_unit "Nullable for flat charges"
        numeric commission "Brokerage transaction fee"
        text note
        timestamptz created_at
    }

    DEPOSITS {
        uuid id PK
        uuid brokerage_id FK
        date deposit_date
        varchar category "cash | dividend"
        numeric amount
        text note
        timestamptz created_at
    }

    DIVIDENDS {
        uuid id PK
        uuid instrument_id FK
        uuid brokerage_id FK
        date payment_date
        varchar tax_year "e.g. 2024-25, 2025-26"
        numeric gross_amount
        numeric tax_amount
        text note
        timestamptz created_at
    }

    MONTHLY_OVERVIEW {
        uuid id PK
        date month_date
        numeric starting_balance
        numeric new_deposit
        numeric total_deposit
        numeric withdrawal
        numeric ending_balance
        numeric gain_loss_pct
        timestamptz created_at
    }
```

#### SQL View Layer Responsibilities

| SQL View Name | Architectural Responsibility |
| :--- | :--- |
| `v_holdings` | Calculates active share quantities, average purchase cost basis, current market value (via LTP), and unrealized gain/loss per instrument per brokerage. |
| `v_realized_gain` | Computes historical closed-trade realized profit/loss by comparing sale debits with historical average cost basis. |
| `v_charges` | Sums standalone operational charges and account fees (entries where symbol = `'CHARGE'`). |
| `v_deposits_summary` | Aggregates lifetime cash deposits vs. dividend deposits per brokerage account. |
| `v_dividends_summary` | Computes total net dividends received (`gross_amount - tax_amount`) per brokerage. |
| `v_cash_flow` | Calculates net liquid cash balance by tallying deposits, trade purchases, trade sales, dividends, and commissions. |
| `v_monthly_overview` | Aggregates month-over-month snapshots of capital deployed vs ending asset valuation. |

---

### 2.4 Scalability & Data Throughput Assessment

```mermaid
graph LR
    A[Current State: ~1k Records] -->|Rapid Trade Execution| B[Medium Scale: 10k - 50k Records]
    B -->|Multi-Year Active Trading| C[High Scale: >100k Records]

    style A fill:#3FE0A5,stroke:#22332D,color:#0B1210
    style B fill:#F2C94C,stroke:#22332D,color:#0B1210
    style C fill:#F2545B,stroke:#22332D,color:#FFFFFF
```

1. **Client-Side Query Bottleneck (`Ledger.jsx`)**:
   - `supabase.from('ledger_entries').select(...).limit(1000)` hardcodes a 1,000-row limit. Active high-frequency traders or multi-year ledgers will experience data truncation in UI views without pagination.
2. **PostgreSQL View Recalculation Overhead**:
   - Dynamic views calculating weighted average costs over thousands of historical ledger entries require sequential scans unless backed by indexed materialized views or ledger rollup snapshots.
3. **Network Fan-Out on Page Mount**:
   - The `Portfolio` view initiates 7 concurrent HTTP requests to PostgREST. While fast for low latency connections, consolidating these into a single RPC call (e.g. `get_portfolio_summary()`) would reduce roundtrips and connection pool contention.

---

### 2.5 Security Audit & Critical Vulnerabilities

> [!CAUTION]
> ### 🚨 CRITICAL SECURITY FINDING: Hardcoded Service Role Key
> In `src/import.mjs`, a **Supabase `service_role` JWT secret** is hardcoded directly into source code.
> 
> - **Impact**: The `service_role` token completely bypasses PostgreSQL Row-Level Security (RLS). Anyone with read access to the repo can perform unrestricted read, write, update, and drop operations on the database.
> - **Remediation**: 
>   1. Immediately rotate the Supabase API keys via the Supabase Management Console.
>   2. Migrate `src/import.mjs` to consume environment variables: `process.env.SUPABASE_SERVICE_ROLE_KEY`.
>   3. Add `.env` to `.gitignore` and ensure no secrets are committed to version control.

```mermaid
flowchart TD
    Vulnerability["Hardcoded service_role Key in src/import.mjs"]
    Risk1["Bypasses All Database RLS Policies"]
    Risk2["Allows Unauthenticated DB Manipulation"]
    Action["Action Plan: Rotate API Key -> Move to Env Variable -> Add Git Secret Scanning"]
    
    Vulnerability --> Risk1
    Vulnerability --> Risk2
    Risk1 --> Action
    Risk2 --> Action

    style Vulnerability fill:#F2545B,stroke:#22332D,color:#FFFFFF
    style Action fill:#3FE0A5,stroke:#22332D,color:#0B1210
```

---

## 💻 2. Software Developer Perspective

### 3.1 Codebase Structure & File Mapping

```
portfolio-app/frontend/
├── index.html                  # HTML entry point with Google Fonts (Space Grotesk, IBM Plex Mono, Inter)
├── package.json                # Project dependencies and npm scripts
├── postcss.config.js           # PostCSS configuration for Tailwind CSS
├── tailwind.config.js          # Custom dark palette (ink, panel, mint, gain, loss, muted, paper)
├── vite.config.js              # Vite React bundler configuration
├── .env.example                # Template for Supabase URL and Anon Key
│
├── src/
│   ├── main.jsx                # React root bootstrap (<React.StrictMode>)
│   ├── App.jsx                 # Top-level route switch & layout wrapper
│   ├── index.css               # Global Tailwind directives, custom scrollbars, typography styles
│   ├── import.mjs              # Standalone Node script for batch CSV imports (Ledger, Deposits, Dividends)
│   │
│   ├── components/
│   │   ├── AuthGate.jsx        # Authentication gate & login modal with Supabase session listener
│   │   ├── Nav.jsx             # Top bar header, active route pill indicators & mobile drawer menu
│   │   └── StatCard.jsx        # Reusable metric card with color-coded positive/negative values
│   │
│   ├── lib/
│   │   ├── supabaseClient.js   # Supabase JS SDK client initialization
│   │   ├── format.js           # Number, date, currency (en-BD), and gain percentage formatting
│   │   └── helper.js           # Supplementary helpers (ensureInstrument, formatting duplicates)
│   │
│   └── pages/
│       ├── Portfolio.jsx       # Main dashboard: Holdings table, sector allocation chart & multi-BO tabs
│       ├── Ledger.jsx          # Stock transaction ledger with automated commission calculation
│       ├── Dividends.jsx       # Dividend entry form & cross-year tax pivot matrix
│       ├── Deposits.jsx        # Capital injection & dividend deposit logs
│       └── MonthlyGrowth.jsx   # Month-over-month performance overview & Recharts trend lines
```

---

### 3.2 Component Hierarchy & Data Flow

```mermaid
flowchart TD
    Index["main.jsx"] --> App["App.jsx"]
    App --> AuthGate["AuthGate.jsx"]
    
    subgraph AuthenticatedScope["Authenticated App Context"]
        AuthGate --> Nav["Nav.jsx (Responsive Header & Mobile Drawer)"]
        AuthGate --> MainContent["<main> Router Outlet"]
        
        MainContent --> P_Port["pages/Portfolio.jsx"]
        MainContent --> P_Ledg["pages/Ledger.jsx"]
        MainContent --> P_Div["pages/Dividends.jsx"]
        MainContent --> P_Dep["pages/Deposits.jsx"]
        MainContent --> P_Grow["pages/MonthlyGrowth.jsx"]
        
        P_Port --> StatCard["components/StatCard.jsx"]
        P_Port --> PieRecharts["Recharts: PieChart (Sector Allocations)"]
        P_Grow --> LineRecharts["Recharts: LineChart (Growth Trends)"]
        
        P_Port -.-> FormatLib["lib/format.js"]
        P_Ledg -.-> FormatLib
        P_Div -.-> FormatLib
        P_Dep -.-> FormatLib
        P_Grow -.-> FormatLib
    end

    style AuthenticatedScope fill:#101B18,stroke:#22332D,color:#EAF3EF
```

---

### 3.3 Key Implementation Deep-Dives

#### 1. Dynamic Commission Calculation Engine (`Ledger.jsx`)
When a user specifies transaction volume (`units`), price per share (`price_per_unit`), and selects a brokerage house, a `useEffect` automatically calculates the brokerage fee based on the BO House commission rate rules:

$$\text{Raw Commission} = \text{Units} \times \text{Price} \times \text{Broker Rate}$$

$$\text{Final Commission} = \frac{\text{round}(\text{Raw Commission} \times 100)}{100}$$

```javascript
// Rate rules evaluated via getBrokerageCommissionRate() in src/lib/helper.js:
// - MSSL: 0.35% (0.0035)
// - SBSL / Default: 0.40% (0.0040)
// - MF (Mutual Fund): 0% (0)
const rate = getBrokerageCommissionRate(selectedBroker.code);
const rawCommission = units * price * rate;
const finalCommission = Math.round(rawCommission * 100) / 100;
```

#### 2. Cross-Year Dividend Tax Pivot Matrix (`Dividends.jsx`)
To present dividends categorized by tax year, `Dividends.jsx` constructs an in-memory 2D pivot table from flat records:

```javascript
const pivot = useMemo(() => {
  const years = [...new Set(rows.map((r) => r.tax_year))].sort()
  const bySymbol = {}
  for (const r of rows) {
    const sym = r.instruments?.symbol ?? '—'
    bySymbol[sym] ??= { symbol: sym, total: 0 }
    const netAmount = Number(r.gross_amount) - Number(r.tax_amount)
    bySymbol[sym][r.tax_year] = (bySymbol[sym][r.tax_year] || 0) + netAmount
    bySymbol[sym].total += netAmount
  }
  return { years, items: Object.values(bySymbol).sort((a, b) => b.total - a.total) }
}, [rows])
```

---

### 3.4 Code Smells, Technical Debt & Refactoring Targets

```mermaid
graph TD
    subgraph TechnicalDebt["Technical Debt Inventory"]
        TD1["Duplicate Formatters in lib/format.js & lib/helper.js"]
        TD2["Hardcoded Broker Commission Rates in UI React Component"]
        TD3["Non-Atomic Instrument Upserts during Trade Creation"]
        TD4["Dead Code: ensureInstrument in helper.js is unused"]
        TD5["Stray Artifact Directory: src/{pages,components,lib}"]
    end

    subgraph ProposedSolutions["Target Modernizations"]
        S1["Consolidate into single lib/format.js"]
        S2["Store commission_rate in brokerages table"]
        S3["Create atomic PostgreSQL Stored Procedure / RPC"]
        S4["Standardize on shared helper or remove dead code"]
        S5["Delete stray directory from git tracking"]
    end

    TD1 --> S1
    TD2 --> S2
    TD3 --> S3
    TD4 --> S4
    TD5 --> S5

    style TechnicalDebt fill:#152420,stroke:#22332D,color:#EAF3EF
    style ProposedSolutions fill:#101B18,stroke:#3FE0A5,color:#EAF3EF
```

1. **Duplicate Formatter Code**:
   - `src/lib/format.js` and `src/lib/helper.js` contain duplicate definitions of `fmtMoney`, `fmtPct`, and `gainClass`. 
   - Moreover, `format.js` uses theme-defined classes (`text-mint`, `text-loss`), whereas `helper.js` uses standard Tailwind classes (`text-green-600`, `text-red-600`), resulting in styling inconsistencies.
2. **Hardcoded Commission Rates in React View**:
   - Brokerage commission rates (`0.0035` vs `0.004`) are hardcoded in `src/pages/Ledger.jsx`. Adding a new brokerage house requires modifying the React source code. Commission rates should be stored as a column (`commission_rate numeric`) in the `brokerages` table.
3. **Non-Atomic Instrument Creation**:
   - `Ledger.jsx` checks if an instrument exists; if not, it inserts into `instruments` and then inserts into `ledger_entries`. If the second request fails, an orphaned instrument remains without rollback protection.
4. **Stray Directory**:
   - `src/{pages,components,lib}` exists in the repository due to an unexpanded shell command (`mkdir src/{pages,components,lib}`). This should be removed.

---

### 3.5 Development & Build Workflow

#### Prerequisites
- **Node.js**: v18.0+ or v20.0+
- **npm** or **pnpm** / **yarn**
- Active **Supabase** project instance

#### Local Setup Instructions
```bash
# 1. Clone repository & navigate to workspace
git clone <repo-url>
cd portfolio-app/frontend

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Edit .env and supply your Supabase URL & Anon Key:
# VITE_SUPABASE_URL=https://your-project.supabase.co
# VITE_SUPABASE_ANON_KEY=eyJhbGciOi...

# 4. Start local development server (Vite HMR)
npm run dev

# 5. Build for production
npm run build

# 6. Preview production build
npm run preview
```

---

## 📈 3. Product Manager Perspective

### 4.1 Product Vision & Target Audience

```
  ┌────────────────────────────────────────────────────────────────────────┐
  │                           Product Mission                              │
  │  Empower retail stock investors in Bangladesh with an ultra-clean,     │
  │  real-time, multi-brokerage dashboard that replaces chaotic Excel     │
  │  sheets with automated average costing, dividend tracking, and growth. │
  └────────────────────────────────────────────────────────────────────────┘
```

#### User Personas
1. **The Active DSE Investor**: Manages accounts across 2+ brokerage/investment accounts (e.g., MSSL, SBSL, and MF) to participate in IPOs, mutual funds, and secondary trading; needs a unified view of combined net worth and available cash.
2. **The Dividend Growth Investor**: Tracks yield per company, net tax deductions under Bangladeshi tax law (10% / 15% withholding), and tax-year dividend distributions (e.g. FY 2024-25).
3. **The Discretionary Swing Trader**: Needs instant access to cost basis, realized gains on closed positions, and accurate commission fee deductions.

---

### 4.2 Feature Matrix & Capabilities

| Feature Module | User Capability | Status | Business Value |
| :--- | :--- | :---: | :--- |
| **Combined Portfolio Cockpit** | View aggregated net worth, available cash, cost basis, realized & unrealized P/L across all BO accounts. | ✅ Live | High: Unified view without logging into multiple brokerage apps. |
| **Multi-BO Tab Switcher** | Filter holdings and cash flow metrics by individual account type (MSSL, SBSL, MF). | ✅ Live | High: Simplifies account reconciliation. |
| **Sector Allocation Breakdown** | Donut chart and ranked list visualizing capital exposure across market sectors (Pharma, Telecom, Bank, etc.). | ✅ Live | Medium: Risk management and portfolio rebalancing. |
| **Automated Ledger Entry** | Record Buy/Sell/Charge entries with automatic commission calculation and symbol autocomplete. | ✅ Live | High: Eliminates manual commission calculation errors. |
| **Tax-Year Dividend Matrix** | Multi-year pivot table calculating net dividend yield after automated tax withholding. | ✅ Live | Very High: Prepares investors for annual income tax filings. |
| **Deposit & Liquidity Log** | Track cash deposits vs. reinvested dividends per brokerage. | ✅ Live | Medium: Accurate capital contribution tracking. |
| **Monthwise Growth Snapshots** | Visual trend line comparing cumulative deposits vs ending portfolio valuation with one-click DB sync. | ✅ Live | High: Long-term performance visualization. |
| **Live Price Feed (LTP API)** | Real-time / 15-minute delayed price sync with the Dhaka Stock Exchange. | ⚠️ Planned | Critical: Currently relies on DB price updates. |
| **CSV / Excel Import & Export** | Self-serve UI to upload trade confirmations or export tax reports. | ⚠️ Planned | High: Streamlines onboarding and data portability. |

---

### 4.3 User Journey & Workflows

```mermaid
sequenceDiagram
    autonumber
    actor Investor as Stock Investor
    participant UI as React Dashboard
    participant Ledger as Ledger Engine
    participant Supabase as Supabase Database
    participant Views as SQL Computation Views

    Investor->>UI: Login via AuthGate (Email & Password)
    UI->>Supabase: Authenticate & Store JWT in localStorage
    Supabase-->>UI: Session Established
    
    Investor->>UI: Navigate to Ledger -> Enter Trade (Buy 500 GP @ 280.50 via MSSL)
    UI->>UI: Auto-calculate commission (0.35% = 490.88 BDT)
    Investor->>UI: Click "Add entry"
    UI->>Supabase: Insert into `ledger_entries`
    Supabase->>Views: Triggers View Recalculations
    
    Investor->>UI: Switch to "Portfolio" Page
    UI->>Views: Query `v_holdings`, `v_realized_gain`, `v_cash_flow`
    Views-->>UI: Returns updated average cost, total value, and available cash
    UI->>Investor: Displays updated KPI Cards, Holdings Table & Sector Chart
    
    Investor->>UI: Navigate to "Monthly Growth" -> Click "Sync now"
    UI->>Supabase: Execute RPC `sync_monthly_overview()`
    Supabase-->>UI: Snapshot generated for current month
    UI->>Investor: Renders updated Deposit vs Balance chart
```

---

### 4.4 UI/UX & Design System Evaluation

- **Color Palette & Visual Hierarchy**:
  - Dark Mode (`#0B1210` ink background, `#101B18` panel containers) inspired by modern developer/financial terminals (Bloomberg / Linear / TradingView aesthetics).
  - Accents: Mint (`#3FE0A5`) for positive gains and active states, Coral Red (`#F2545B`) for losses, Slate (`#7C9189`) for secondary metadata.
- **Typography**:
  - `Space Grotesk` for brand headers and page titles.
  - `IBM Plex Mono` with `tabular-nums` for precise alignment of financial numbers and currency amounts.
  - `Inter` for crisp body copy and data table readability.
- **Responsiveness**:
  - Full mobile responsiveness with a collapsible side drawer, body scroll locking, and touch-friendly target areas.

---

### 4.5 Feature Gaps & Strategic Opportunities

```mermaid
mindmap
  root((Portfolio Tracker Evolution))
    Market Integration
      Live DSE Scraping / Webhook
      Automated LTP Price Refresh
      Historical EOD Stock Price Charts
    Investor Tools
      Dividend Yield & Payout Calendar
      Portfolio XIRR / CAGR Calculation
      Benchmark Comparison vs DSEX Index
    Compliance & Tax
      One-Click Tax Certificate PDF
      Capital Gains Tax Calculation
      Yearly Statement Export
    Data Management
      In-App CSV Upload / Exporter
      BO Account Statement Parser
      Multi-User / Family Portfolio Sharing
```

---

## 🗺️ 4. Actionable Roadmap & Strategic Recommendations

### 5.1 Priority Matrix (P0 / P1 / P2)

```mermaid
quadrantChart
    title Action Priority Matrix
    x-axis Low Effort --> High Effort
    y-axis Low Impact --> High Impact
    quadrant-1 Strategic Bets (P1)
    quadrant-2 Quick Wins (P0)
    quadrant-3 Nice to Have (P2)
    quadrant-4 Reconsider / Deprioritize
    "Rotate Exposed Supabase Key": [0.15, 0.95]
    "Remove Stray Directory": [0.05, 0.40]
    "Consolidate Formatters": [0.20, 0.65]
    "Move Broker Commission to DB": [0.30, 0.80]
    "Add Server-Side Pagination": [0.55, 0.85]
    "Automated DSE Price Feed": [0.80, 0.92]
    "In-App CSV Import/Export": [0.60, 0.75]
    "XIRR & Tax Report Generator": [0.75, 0.70]
```

#### Phase 1: Immediate Remediation (P0 — Days 1 to 3)
1. **Rotate Secrets**: Rotate the Supabase service role key exposed in `src/import.mjs` and transition batch scripts to read from environment variables.
2. **Codebase Cleanup**:
   - Remove stray folder `src/{pages,components,lib}`.
   - Delete duplicate functions in `src/lib/helper.js` and standardize all imports on `src/lib/format.js`.
   - Remove unused `ensureInstrument` or adopt it consistently in place of inline queries.

#### Phase 2: Architectural Stabilization (P1 — Sprints 1 to 2)
1. **Dynamic Brokerage Rates**:
   - Add `commission_rate` column to the `brokerages` table.
   - Update `Ledger.jsx` to compute commission dynamically using `selectedBroker.commission_rate` rather than hardcoded string checks.
2. **Atomic Trade Ingestion via RPC**:
   - Implement a PostgreSQL stored procedure `record_trade(...)` that ensures instrument creation, ledger entry insertion, and recalculation triggers execute in a single atomic transaction.
3. **Pagination & Virtualization**:
   - Replace `.limit(1000)` in `Ledger.jsx` with server-side cursor/offset pagination or infinite scroll for ledger entries.

#### Phase 3: Product Enhancement & Automation (P2 — Sprints 3+)
1. **Automated Market Data Feed**:
   - Integrate a scheduled Supabase Edge Function or background worker to scrape/fetch Latest Traded Prices (LTP) from DSE daily at market close.
2. **Self-Service Import / Export**:
   - Add a frontend modal to drag-and-drop CSV statements directly from brokerage portals (MSSL / SBSL transaction exports).
3. **Tax & Performance Reporting**:
   - Generate downloadable PDF tax reports summarizing total capital gains and net dividend withholding for the National Board of Revenue (NBR) tax submissions.

---

### 5.2 Guiding Questions for Engineering & Product Alignment

1. **Multi-Tenancy & Data Isolation**:
   - *Question*: Is this application intended purely as a single-user private tool, or will it transition into a multi-tenant SaaS for multiple retail investors?
   - *Implication*: If transitioning to multi-tenant, all database tables and views must enforce `user_id` filtering and strict RLS policies.
2. **Market Price Source**:
   - *Question*: How are instrument `last_price` (LTP) values currently refreshed in the database?
   - *Implication*: If currently manual, implementing an automated edge function for DSE daily prices will drastically improve unrealized gain tracking accuracy.
3. **Cash Withdrawal Handling**:
   - *Question*: How are capital withdrawals tracked? (Currently, `Deposits.jsx` records positive cash/dividend inflows, and `v_monthly_overview` includes a `withdrawal` column).
   - *Implication*: A formal `Withdrawals` UI or negative deposit category will prevent cash balance drift.

---

*Document compiled and maintained for the Portfolio Tracker development team.*
