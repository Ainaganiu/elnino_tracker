-- Reverses migrations/20261227150000_email_alerts.sql. Deletes every email subscription.
drop table if exists public.email_subscriptions;
