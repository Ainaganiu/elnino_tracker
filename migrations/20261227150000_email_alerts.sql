-- Email alerts, one per address. A row is made only after the person opens the link sent to that address.
-- Holds personal data: no grants or policies for anon or authenticated.
-- Rollback: db/rollback/20261227150000_email_alerts.sql (apply it as a new migration).
create table public.email_subscriptions (
  email        text primary key check (char_length(email) between 6 and 254 and email = lower(email)),
  place_name   text not null check (char_length(place_name) between 1 and 120),
  lat          numeric(4, 2) not null check (lat between -90 and 90),
  lon          numeric(5, 2) not null check (lon between -180 and 180),
  threshold    smallint not null check (threshold between 30 and 55),
  last_sent_on date,
  created_at   timestamptz not null default now()
);
alter table public.email_subscriptions enable row level security;
grant select, insert, update, delete on public.email_subscriptions to service_role;
