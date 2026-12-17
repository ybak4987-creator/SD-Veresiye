-- MEYUBA Veresiye: separate audit ledger for owner-authorized payment reminders.
-- Additive only: does not alter ProPOS sales, customers, balances, or existing push_events.
create table if not exists public.push_reminder_events (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  requested_by_staff_id uuid,
  status text not null default 'processing'
    check (status in ('processing', 'sent', 'partial_failed', 'failed', 'no_subscribers')),
  sent_count integer not null default 0 check (sent_count >= 0),
  total_count integer not null default 0 check (total_count >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint push_reminder_events_counts_check check (sent_count <= total_count or total_count = 0)
);

create index if not exists push_reminder_events_business_customer_created_idx
  on public.push_reminder_events (business_id, customer_id, created_at desc);

alter table public.push_reminder_events enable row level security;
revoke all on table public.push_reminder_events from public, anon, authenticated;
grant all on table public.push_reminder_events to service_role;

comment on table public.push_reminder_events is
  'Audit ledger for admin-PIN-authorized MEYUBA Veresiye payment reminder Web Push sends.';
