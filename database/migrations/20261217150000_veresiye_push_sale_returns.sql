-- Shared Yunus ProPOS database migration.
-- Notify MEYUBA Veresiye customers when a return lowers a credit/split customer's balance.
-- Reuses the existing Vault-backed dispatcher and signed webhook validation.
alter table public.push_events
  drop constraint if exists push_events_event_type_check;

alter table public.push_events
  add constraint push_events_event_type_check
  check (event_type = any (array['sales'::text, 'customer_payments'::text, 'sale_returns'::text]));

drop trigger if exists sd_veresiye_push_sale_returns_insert on public.sale_returns;

create trigger sd_veresiye_push_sale_returns_insert
  after insert on public.sale_returns
  for each row
  execute function public.sd_veresiye_dispatch_push_webhook();
