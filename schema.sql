-- ============================================================================
-- Portfolio Tracker — Supabase / Postgres schema
-- Run this once in Supabase SQL editor (or via `supabase db push`)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Core tables
-- ----------------------------------------------------------------------------

create table if not exists brokerages (
  id   uuid primary key default gen_random_uuid(),
  code text unique not null,          -- 'SBSL' | 'MSSL' | 'MF'
  name text not null
);

insert into brokerages (code, name)
values ('MF', 'Mutual Fund')
on conflict (code) do nothing;

create table if not exists instruments (
  id     uuid primary key default gen_random_uuid(),
  symbol text unique not null,        -- e.g. 'GP', 'SQURPHARMA'
  name   text,
  sector text
);

-- Stock Instrument Ledger: every buy/sell/charge row you used to enter in the sheet
create table if not exists ledger_entries (
  id             uuid primary key default gen_random_uuid(),
  instrument_id  uuid not null references instruments(id),
  brokerage_id   uuid not null references brokerages(id),
  entry_date     date not null,
  side           text not null check (side in ('Debit','Credit')),  -- Debit = sell/charge, Credit = buy
  units          numeric,             -- null/0 for flat fees (e.g. the CHARGE "instrument")
  price_per_unit numeric,
  commission     numeric not null default 0,
  note           text,
  created_at     timestamptz not null default now()
);
create index if not exists idx_ledger_instrument on ledger_entries(instrument_id);
create index if not exists idx_ledger_brokerage on ledger_entries(brokerage_id);
create index if not exists idx_ledger_date on ledger_entries(entry_date);

-- Deposits (cash you sent to the brokerage, or dividend cash credited into the account)
create table if not exists deposits (
  id           uuid primary key default gen_random_uuid(),
  brokerage_id uuid not null references brokerages(id),
  deposit_date date not null,
  category     text not null check (category in ('cash','dividend')) default 'cash',
  amount       numeric not null,
  note         text,
  created_at   timestamptz not null default now()
);

-- Dividends received, tagged by tax year for filing
create table if not exists dividends (
  id            uuid primary key default gen_random_uuid(),
  instrument_id uuid not null references instruments(id),
  brokerage_id  uuid references brokerages(id),
  payment_date  date not null,
  tax_year      text not null,        -- e.g. '2024-25'
  gross_amount  numeric not null,
  tax_amount    numeric not null default 0,
  note          text,
  created_at    timestamptz not null default now()
);

-- Latest known market price per instrument (written by the fetch-dse-prices edge function,
-- or edited by hand from the app)
create table if not exists stock_prices (
  instrument_id uuid primary key references instruments(id),
  last_price    numeric,
  updated_at    timestamptz default now()
);

-- ----------------------------------------------------------------------------
-- Computed running position (avg cost, holding qty, realized gain) per ledger row.
-- Rebuilt in full whenever ledger_entries changes — cheap at personal-portfolio scale.
-- ----------------------------------------------------------------------------

create table if not exists ledger_positions (
  seq               bigserial primary key,
  ledger_id         uuid not null references ledger_entries(id) on delete cascade,
  instrument_id     uuid not null,
  brokerage_id      uuid not null,
  entry_date        date not null,
  running_units     numeric not null,
  avg_cost_per_unit numeric not null,
  net_cash_amount   numeric not null,   -- negative = cash out (buy/charge), positive = cash in (sell)
  realized_gain     numeric,
  computed_at       timestamptz default now()
);
create index if not exists idx_positions_lookup on ledger_positions(instrument_id, brokerage_id, seq);

create or replace function recalc_ledger_positions() returns void as $$
declare
  r record;
  k text;
  cur_units numeric;
  cur_cost  numeric;
  avg_cost  numeric;
  net_amt   numeric;
  realized  numeric;
  gross     numeric;
begin
  delete from ledger_positions where true;

  create temporary table if not exists pos_state (
    key text primary key,
    units numeric,
    total_cost numeric
  ) on commit drop;
  delete from pos_state where true;

  for r in
    select * from ledger_entries order by entry_date asc, created_at asc, id asc
  loop
    k := r.instrument_id::text || '-' || r.brokerage_id::text;
    select units, total_cost into cur_units, cur_cost from pos_state where key = k;
    if not found then
      cur_units := 0; cur_cost := 0;
    end if;

    gross := coalesce(r.units,0) * coalesce(r.price_per_unit,0);
    realized := null;

    if r.side = 'Credit' then
      -- buy: cash out, add to holding at cost
      net_amt := -(gross + coalesce(r.commission,0));
      cur_cost := cur_cost + gross + coalesce(r.commission,0);
      cur_units := cur_units + coalesce(r.units,0);
    else
      if coalesce(r.units,0) > 0 then
        -- sell: cash in, remove holding at current avg cost, recognize realized gain
        avg_cost := case when cur_units > 0 then cur_cost / cur_units else 0 end;
        net_amt := gross - coalesce(r.commission,0);
        realized := net_amt - (avg_cost * r.units);
        cur_cost := cur_cost - (avg_cost * r.units);
        cur_units := cur_units - r.units;
      else
        -- flat fee / charge row: cash out, no effect on holdings
        net_amt := -coalesce(r.commission,0);
      end if;
    end if;

    avg_cost := case when cur_units > 0 then cur_cost / cur_units else 0 end;

    insert into pos_state(key, units, total_cost) values (k, cur_units, cur_cost)
      on conflict (key) do update set units = excluded.units, total_cost = excluded.total_cost;

    insert into ledger_positions
      (ledger_id, instrument_id, brokerage_id, entry_date, running_units, avg_cost_per_unit, net_cash_amount, realized_gain)
    values
      (r.id, r.instrument_id, r.brokerage_id, r.entry_date, cur_units, avg_cost, net_amt, realized);
  end loop;
end;
$$ language plpgsql
security definer;

create or replace function trg_recalc_ledger() returns trigger as $$
begin
  perform recalc_ledger_positions();
  return null;
end;
$$ language plpgsql;

drop trigger if exists ledger_entries_recalc on ledger_entries;
create trigger ledger_entries_recalc
after insert or update or delete on ledger_entries
for each statement
execute function trg_recalc_ledger();

-- ----------------------------------------------------------------------------
-- Views the app reads from
-- ----------------------------------------------------------------------------

-- latest row per (instrument, brokerage) = current holding
create or replace view v_current_holdings as
select distinct on (instrument_id, brokerage_id)
  instrument_id, brokerage_id, running_units as units, avg_cost_per_unit as avg_cost
from ledger_positions
order by instrument_id, brokerage_id, seq desc;

create or replace view v_holdings as
select
  h.instrument_id,
  i.symbol,
  i.sector,
  h.brokerage_id,
  b.code as brokerage_code,
  h.units,
  h.avg_cost,
  h.units * h.avg_cost as total_cost,
  sp.last_price,
  h.units * sp.last_price as current_value,
  (h.units * sp.last_price) - (h.units * h.avg_cost) as unrealized_gain,
  case when (h.units * h.avg_cost) <> 0
    then ((h.units * sp.last_price) - (h.units * h.avg_cost)) / (h.units * h.avg_cost)
    else 0
  end as unrealized_gain_pct
from v_current_holdings h
join instruments i on i.id = h.instrument_id
join brokerages b on b.id = h.brokerage_id
left join stock_prices sp on sp.instrument_id = h.instrument_id
where h.units > 0;

create or replace view v_realized_gain as
select brokerage_id, sum(coalesce(realized_gain,0)) as realized_gain
from ledger_positions
group by brokerage_id;

create or replace view v_charges as
select brokerage_id, sum(commission) as total_charges
from ledger_entries
where side = 'Debit' and (units is null or units = 0)
group by brokerage_id;

create or replace view v_cash_flow as
select brokerage_id, sum(net_cash_amount) as net_cash_amount
from ledger_positions
group by brokerage_id;

create or replace view v_deposits_summary as
select brokerage_id,
  coalesce(sum(amount) filter (where category = 'cash'), 0) as cash_deposit,
  coalesce(sum(amount) filter (where category = 'dividend'), 0) as dividend_deposit
from deposits
group by brokerage_id;

create or replace view v_dividends_summary as
select brokerage_id,
  sum(gross_amount) as gross_dividend,
  sum(tax_amount) as tax_withheld,
  sum(gross_amount - tax_amount) as net_dividend
from dividends
group by brokerage_id;

-- ----------------------------------------------------------------------------
-- Row Level Security — only a signed-in (authenticated) user can read/write.
-- This app uses exactly one Supabase Auth user (you), see README for setup.
-- ----------------------------------------------------------------------------

alter table brokerages enable row level security;
alter table instruments enable row level security;
alter table ledger_entries enable row level security;
alter table deposits enable row level security;
alter table dividends enable row level security;
alter table stock_prices enable row level security;
alter table ledger_positions enable row level security;

create policy "auth full access" on brokerages       for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth full access" on instruments      for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth full access" on ledger_entries    for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth full access" on deposits          for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth full access" on dividends         for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth full access" on stock_prices      for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "auth full access" on ledger_positions  for select using (auth.role() = 'authenticated');

-- ----------------------------------------------------------------------------
-- Monthwise Portfolio Overview (manual monthly snapshot log)
-- ----------------------------------------------------------------------------

create table if not exists monthly_overview (
  id               uuid primary key default gen_random_uuid(),
  month_date       date not null unique,   -- always store as the 1st of the month, e.g. '2025-01-01'
  starting_balance numeric not null default 0,
  new_deposit      numeric not null default 0,
  withdrawal       numeric not null default 0,
  ending_balance   numeric not null default 0,
  note             text,
  created_at       timestamptz not null default now()
);

alter table monthly_overview enable row level security;
create policy "auth full access" on monthly_overview
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- total_deposit = running cumulative (new_deposit - withdrawal) across all months
-- gain_loss_pct = (ending - starting - new_deposit + withdrawal) / starting
create or replace view v_monthly_overview as
select
  id,
  month_date,
  starting_balance,
  new_deposit,
  withdrawal,
  ending_balance,
  sum(new_deposit - withdrawal) over (order by month_date) as total_deposit,
  case when starting_balance <> 0
    then (ending_balance - starting_balance - new_deposit + withdrawal) / starting_balance
    else 0
  end as gain_loss_pct
from monthly_overview
order by month_date;

-- ----------------------------------------------------------------------------
-- Live total balance (cash + holdings), combined across all brokerages
-- Note: MF (Mutual Fund) always has 0 available cash.
-- ----------------------------------------------------------------------------
create or replace view v_total_balance as
select
  coalesce((
    select sum(d.cash_deposit + d.dividend_deposit)
    from v_deposits_summary d
    join brokerages b on b.id = d.brokerage_id
    where upper(b.code) <> 'MF'
  ), 0)
  + coalesce((
    select sum(cf.net_cash_amount)
    from v_cash_flow cf
    join brokerages b on b.id = cf.brokerage_id
    where upper(b.code) <> 'MF'
  ), 0)
  + coalesce((select sum(current_value) from v_holdings), 0) as total_balance;

-- ----------------------------------------------------------------------------
-- Keeps monthly_overview in sync automatically. Call this (or let triggers
-- call it) any time the ledger, deposits, or prices change.
-- ----------------------------------------------------------------------------
create or replace function sync_monthly_overview() returns void as $$
declare
  cur_month  date := date_trunc('month', current_date)::date;
  prev_month date;
  prev_ending numeric;
  cur_balance numeric;
  month_deposit numeric;
  month_withdrawal numeric;
begin
  select total_balance into cur_balance from v_total_balance;
  cur_balance := coalesce(cur_balance, 0);

  select coalesce(sum(amount) filter (where amount > 0), 0),
         coalesce(sum(-amount) filter (where amount < 0), 0)
    into month_deposit, month_withdrawal
  from deposits
  where category = 'cash'
    and date_trunc('month', deposit_date)::date = cur_month;

  if not exists (select 1 from monthly_overview where month_date = cur_month) then
    select month_date into prev_month from monthly_overview order by month_date desc limit 1;
    if prev_month is not null then
      select ending_balance into prev_ending from monthly_overview where month_date = prev_month;
    else
      prev_ending := cur_balance; -- very first month, no history to inherit
    end if;

    insert into monthly_overview (month_date, starting_balance, new_deposit, withdrawal, ending_balance)
    values (cur_month, coalesce(prev_ending, 0), month_deposit, month_withdrawal, cur_balance);
  else
    update monthly_overview
    set new_deposit   = month_deposit,
        withdrawal    = month_withdrawal,
        ending_balance = cur_balance
    where month_date = cur_month;
  end if;
end;
$$ language plpgsql security definer;

create or replace function trg_sync_monthly() returns trigger as $$
begin
  perform sync_monthly_overview();
  return null;
end;
$$ language plpgsql;

drop trigger if exists deposits_sync_monthly on deposits;
create trigger deposits_sync_monthly
after insert or update or delete on deposits
for each statement execute function trg_sync_monthly();

drop trigger if exists stock_prices_sync_monthly on stock_prices;
create trigger stock_prices_sync_monthly
after insert or update or delete on stock_prices
for each statement execute function trg_sync_monthly();