-- Evaluate the membership check once per query.
alter policy availability_authenticated_read on public.availability_readings
  using ((select app_private.is_dashboard_member()));
alter policy availability_documents_read on public.availability_documents
  using ((select app_private.is_dashboard_member()));
