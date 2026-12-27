-- Heatwave tracker: initial schema. The app has no accounts, so every write goes through the app server.
-- Rollback: db/rollback/20261227100000_initial_schema.sql (apply it as a new migration; there are no down migrations).

-- Community reports: public to read for 24 hours. 3 decimals is about 100 m.
create table public.reports (
  id         uuid primary key default gen_random_uuid(),
  category   text not null check (category in ('extreme_heat', 'power_outage', 'water_shortage')),
  note       text not null default '' check (char_length(note) <= 200),
  lat        numeric(5, 3) not null check (lat between -90 and 90),
  lon        numeric(6, 3) not null check (lon between -180 and 180),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  constraint reports_expire_within_a_day check (expires_at <= created_at + interval '24 hours')
);
create index reports_expires_idx on public.reports (expires_at);
alter table public.reports enable row level security;
create policy "reports_read_live" on public.reports for select to anon, authenticated using (expires_at > now());
grant select on public.reports to anon, authenticated;

-- WhatsApp alerts, one per phone number. Holds personal data: no grants or policies for anon or authenticated.
create table public.alert_subscriptions (
  phone        text primary key check (phone ~ '^[1-9][0-9]{6,14}$'),
  place_name   text not null check (char_length(place_name) between 1 and 120),
  lat          numeric(4, 2) not null check (lat between -90 and 90),
  lon          numeric(5, 2) not null check (lon between -180 and 180),
  threshold    smallint not null check (threshold between 30 and 55),
  last_sent_on date,
  created_at   timestamptz not null default now()
);
alter table public.alert_subscriptions enable row level security;

create table public.usage_counters (
  key    text not null,
  period date not null,
  used   integer not null default 0,
  primary key (key, period)
);
alter table public.usage_counters enable row level security;

-- Counts one use and says whether it is within the limit. Atomic, so parallel requests cannot slip past.
create function public.take_quota(p_key text, p_period date, p_limit integer) returns boolean
language sql set search_path = '' as $$
  insert into public.usage_counters as c (key, period, used) values (p_key, p_period, 1)
  on conflict (key, period) do update set used = c.used + 1
  returning used <= p_limit
$$;
revoke execute on function public.take_quota(text, date, integer) from public, anon, authenticated;

grant select, insert, update, delete on public.reports, public.alert_subscriptions, public.usage_counters to service_role;
grant execute on function public.take_quota(text, date, integer) to service_role;
