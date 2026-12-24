create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  group_tag text not null default 'Personal',
  lender text,
  total_amount numeric(12, 2) not null default 0,
  total_installments integer not null default 0,
  emi_amount numeric(12, 2) not null default 0,
  start_date date,
  status text not null default 'Active' check (status in ('Active', 'Closed')),
  closed_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.emi_installments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans(id) on delete cascade,
  sr_no integer not null,
  due_date date not null,
  amount numeric(12, 2) not null,
  is_paid boolean not null default false,
  paid_date date,
  payment_mode text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_emi_loan_id on public.emi_installments(loan_id);
create index if not exists idx_emi_due_date on public.emi_installments(due_date);
create index if not exists idx_emi_is_paid on public.emi_installments(is_paid);

create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_loans_updated on public.loans;
create trigger trg_loans_updated
  before update on public.loans
  for each row execute function public.set_updated_at();

drop trigger if exists trg_emi_updated on public.emi_installments;
create trigger trg_emi_updated
  before update on public.emi_installments
  for each row execute function public.set_updated_at();

create or replace view public.loan_summary as
select
  l.id,
  l.title,
  l.group_tag,
  l.lender,
  l.total_amount,
  l.total_installments,
  l.emi_amount,
  l.start_date,
  l.status,
  l.closed_date,
  count(e.id) as logged_installments,
  count(e.id) filter (where e.is_paid) as paid_count,
  count(e.id) filter (where not e.is_paid) as pending_count,
  coalesce(sum(e.amount) filter (where e.is_paid), 0) as paid_amount,
  coalesce(sum(e.amount) filter (where not e.is_paid), 0) as pending_amount,
  min(e.due_date) filter (where not e.is_paid) as next_due_date
from public.loans l
left join public.emi_installments e on e.loan_id = l.id
group by l.id;

alter table public.loans enable row level security;
alter table public.emi_installments enable row level security;
