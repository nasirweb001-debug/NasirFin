-- Run this in Supabase SQL Editor to store Personal Attendance & Salary permanently in the cloud

create table if not exists public.attendance_settings (
  id text primary key default 'default',
  config jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance_logs (
  work_date date primary key,
  status text not null check (status in ('P', 'L', 'HD', 'A', 'LV', 'WO', 'H')),
  check_in text,
  check_out text,
  worked_hours numeric not null default 0,
  ot_hours numeric not null default 0,
  extra_pay numeric not null default 0,
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists public.salary_transactions (
  id uuid primary key default gen_random_uuid(),
  month text not null,
  tx_date date not null,
  type text not null check (type in ('advance', 'bonus', 'deduction')),
  title text not null,
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.salary_payouts (
  month text primary key,
  amount numeric not null default 0,
  paid_date date not null,
  mode text not null default 'Bank Transfer',
  updated_at timestamptz not null default now()
);
