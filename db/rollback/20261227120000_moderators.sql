-- Reverses migrations/20261227120000_moderators.sql. Deletes no data.
revoke delete on public.reports from authenticated;
drop policy if exists "reports_moderator_delete" on public.reports;
