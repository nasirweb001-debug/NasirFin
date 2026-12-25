-- Run this in Supabase SQL Editor for NasirFin Udhar Module

create table if not exists public.udhar_entries (
  id uuid default gen_random_uuid() primary key,
  person_name text not null,
  phone text,
  type text check (type in ('lena', 'dena')) not null, -- 'lena' = Wapas Lena, 'dena' = Wapas Dena
  amount numeric not null check (amount > 0),
  paid_amount numeric default 0 check (paid_amount >= 0),
  due_date date,
  status text default 'pending' check (status in ('pending', 'settled')),
  notes text,
  created_at timestamptz default now()
);

-- Part Payment History Table
create table if not exists public.udhar_payments (
  id uuid default gen_random_uuid() primary key,
  udhar_id uuid references public.udhar_entries(id) on delete cascade not null,
  amount numeric not null check (amount > 0),
  paid_date date default current_date not null,
  note text,
  created_at timestamptz default now()
);

-- Optional: Enable RLS (adjust policies based on your auth setup)
-- alter table public.udhar_entries enable row level security;
-- alter table public.udhar_payments enable row level security;
