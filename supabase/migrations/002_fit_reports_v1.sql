-- APPLIED Dec 31, 2026 as migration fit_reports_v1. "I printed this": a member reports how a part fit on one of their trucks.
create table public.fit_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  part_ref text not null check (char_length(part_ref) between 1 and 80),
  part_title text check (char_length(part_title) <= 160),
  truck_id uuid references public.user_trucks(id) on delete set null,
  model_slug text check (char_length(model_slug) <= 60),
  truck_label text check (char_length(truck_label) <= 120),
  result text not null check (result in ('fit', 'adj', 'no')),
  scale_pct numeric check (scale_pct between 10 and 400),
  notes text check (char_length(notes) <= 1000),
  photo_path text check (char_length(photo_path) <= 300),
  created_at timestamptz not null default now()
);
create index fit_reports_part_idx on public.fit_reports (part_ref);
create index fit_reports_reporter_idx on public.fit_reports (reporter_id);
create index fit_reports_truck_idx on public.fit_reports (truck_id);
alter table public.fit_reports enable row level security;
-- Signed-out visitors may read only which part, which model, the result and the scale. Never who, notes or photos.
revoke all on public.fit_reports from anon, authenticated;
grant select (part_ref, model_slug, result, scale_pct, created_at) on public.fit_reports to anon;
grant select, insert, delete on public.fit_reports to authenticated;
create policy fit_reports_public_read on public.fit_reports for select to anon using (true);
create policy fit_reports_member_read on public.fit_reports for select to authenticated
  using ((select private.is_approved()) or reporter_id = (select auth.uid()));
create policy fit_reports_insert on public.fit_reports for insert to authenticated
  with check ((select private.is_approved()) and reporter_id = (select auth.uid())
    and (truck_id is null or exists (select 1 from public.user_trucks t where t.id = truck_id and t.owner_id = (select auth.uid())))
    and (photo_path is null or photo_path like ((select auth.uid())::text || '/%')));
create policy fit_reports_delete on public.fit_reports for delete to authenticated
  using (reporter_id = (select auth.uid()) or (select private.is_owner()));
