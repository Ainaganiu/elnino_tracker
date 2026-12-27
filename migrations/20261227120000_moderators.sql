-- Lets a signed-in moderator remove a false or abusive report through the Data API. Visitors never sign in: sign-up is
-- closed in amplify.jsonc, so the only accounts are ones the owner creates. tests/schema.test.ts checks that it stays so.
-- Rollback: db/rollback/20261227120000_moderators.sql (apply it as a new migration).
create policy "reports_moderator_delete" on public.reports for delete to authenticated
  using ((select auth.uid()) is not null and expires_at > now());
grant delete on public.reports to authenticated;
