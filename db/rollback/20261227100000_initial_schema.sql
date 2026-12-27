-- Reverses migrations/20261227100000_initial_schema.sql. DESTROYS all reports and alert subscriptions.
drop function if exists public.take_quota(text, date, integer);
drop table if exists public.usage_counters, public.alert_subscriptions, public.reports;
