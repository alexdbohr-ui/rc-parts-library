-- RC parts library v1: accounts (invite-only), garage, truck photos, file submissions, print requests, filaments, catalog additions.
-- STATUS Dec 30: APPLIED to project rc-parts-library (bnldmfvruojybvxczauj).
create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  email text not null,
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  is_owner boolean not null default false,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);

create function private.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'approved');
$$;
create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_owner and p.status = 'approved');
$$;
revoke all on function private.is_approved() from public;
revoke all on function private.is_owner() from public;
grant execute on function private.is_approved() to anon, authenticated;
grant execute on function private.is_owner() to anon, authenticated;

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, email, note)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), split_part(coalesce(new.email, 'member'), '@', 1)), 60),
    coalesce(new.email, ''),
    left(new.raw_user_meta_data->>'note', 300)
  );
  return new;
end $$;
revoke all on function private.handle_new_user() from public;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.guard_profiles() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.is_owner is distinct from old.is_owner or new.email is distinct from old.email or new.id is distinct from old.id then
      raise exception 'not allowed';
    end if;
    if new.status is distinct from old.status and (old.is_owner or not (select private.is_owner())) then
      raise exception 'not allowed';
    end if;
  end if;
  return new;
end $$;
create trigger guard_profiles before update on public.profiles
  for each row execute function private.guard_profiles();

alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_owner()));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_update_owner on public.profiles for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));
grant select on public.profiles to authenticated;
grant update (display_name, status) on public.profiles to authenticated;

-- one-time owner claim
create table private.owner_claim (code_hash text primary key);
create function public.claim_owner(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); hit text;
begin
  if uid is null then raise exception 'sign in first'; end if;
  if exists (select 1 from public.profiles where is_owner) then return false; end if;
  delete from private.owner_claim c
    where c.code_hash = encode(sha256(convert_to(coalesce(code, ''), 'UTF8')), 'hex')
    returning c.code_hash into hit;
  if hit is null then return false; end if;
  update public.profiles set is_owner = true, status = 'approved' where id = uid;
  return true;
end $$;
revoke all on function public.claim_owner(text) from public, anon;
grant execute on function public.claim_owner(text) to authenticated;

-- ---------- garage ----------
create table public.user_trucks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  model_slug text check (char_length(model_slug) <= 64),
  custom_brand text check (char_length(custom_brand) <= 60),
  custom_model text check (char_length(custom_model) <= 80),
  scale int check (scale between 5 and 64),
  nickname text not null check (char_length(nickname) between 1 and 60),
  notes text check (char_length(notes) <= 2000),
  measurements jsonb not null default '{}'::jsonb check (pg_column_size(measurements) < 6000),
  profile_status text not null default 'submitted' check (profile_status in ('submitted','in_review','profiled')),
  owner_note text check (char_length(owner_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index user_trucks_owner_idx on public.user_trucks (owner_id);

create function private.guard_user_trucks() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and not (select private.is_owner()) then
    if tg_op = 'INSERT' then
      new.profile_status := 'submitted'; new.owner_note := null;
    elsif new.profile_status is distinct from old.profile_status or new.owner_note is distinct from old.owner_note
       or new.owner_id is distinct from old.owner_id then
      raise exception 'not allowed';
    end if;
  end if;
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return new;
end $$;
create trigger guard_user_trucks before insert or update on public.user_trucks
  for each row execute function private.guard_user_trucks();

alter table public.user_trucks enable row level security;
create policy trucks_select on public.user_trucks for select to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_owner()));
create policy trucks_insert on public.user_trucks for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select private.is_approved()));
create policy trucks_update on public.user_trucks for update to authenticated
  using ((owner_id = (select auth.uid()) and (select private.is_approved())) or (select private.is_owner()))
  with check ((owner_id = (select auth.uid()) and (select private.is_approved())) or (select private.is_owner()));
create policy trucks_delete on public.user_trucks for delete to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_owner()));
grant select, insert, update, delete on public.user_trucks to authenticated;

create table public.truck_photos (
  id uuid primary key default gen_random_uuid(),
  truck_id uuid not null references public.user_trucks(id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  path text not null unique check (char_length(path) <= 300),
  view text not null default 'other' check (view in ('side','front','rear','top','chassis','underside','detail','other')),
  caption text check (char_length(caption) <= 200),
  created_at timestamptz not null default now()
);
create index truck_photos_truck_idx on public.truck_photos (truck_id);
create index truck_photos_owner_idx on public.truck_photos (owner_id);
alter table public.truck_photos enable row level security;
create policy photos_select on public.truck_photos for select to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_owner()));
create policy photos_insert on public.truck_photos for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select private.is_approved())
    and path like (select auth.uid())::text || '/%'
    and exists (select 1 from public.user_trucks t where t.id = truck_id and t.owner_id = (select auth.uid())));
create policy photos_delete on public.truck_photos for delete to authenticated
  using (owner_id = (select auth.uid()) or (select private.is_owner()));
grant select, insert, delete on public.truck_photos to authenticated;

-- ---------- file and link submissions ----------
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  submitter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  url text check (url is null or (char_length(url) <= 600 and url ~* '^https?://')),
  file_path text check (char_length(file_path) <= 300),
  file_name text check (char_length(file_name) <= 200),
  file_size bigint,
  title text check (char_length(title) <= 140),
  notes text check (char_length(notes) <= 2000),
  truck_id uuid references public.user_trucks(id) on delete set null,
  for_model text check (char_length(for_model) <= 80),
  origin text not null default 'found' check (origin in ('found','own_design','remix')),
  preview_title text check (char_length(preview_title) <= 300),
  preview_image text check (preview_image is null or (char_length(preview_image) <= 600 and preview_image ~* '^https://')),
  status text not null default 'new' check (status in ('new','reviewed','added','declined')),
  review_notes text check (char_length(review_notes) <= 4000),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check (url is not null or file_path is not null)
);
create index submissions_submitter_idx on public.submissions (submitter_id);
create index submissions_truck_idx on public.submissions (truck_id);
create index submissions_status_idx on public.submissions (status);
alter table public.submissions enable row level security;
create policy subs_select on public.submissions for select to authenticated
  using (submitter_id = (select auth.uid()) or (select private.is_owner()));
create policy subs_insert on public.submissions for insert to authenticated
  with check (submitter_id = (select auth.uid()) and (select private.is_approved())
    and status = 'new' and review_notes is null and reviewed_at is null
    and (file_path is null or file_path like (select auth.uid())::text || '/%'));
create policy subs_update_owner on public.submissions for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));
create policy subs_delete on public.submissions for delete to authenticated
  using ((submitter_id = (select auth.uid()) and status = 'new') or (select private.is_owner()));
grant select, insert, update, delete on public.submissions to authenticated;

-- ---------- filaments and print requests ----------
create table public.filaments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  material text check (char_length(material) <= 30),
  color_hex text check (color_hex is null or color_hex ~ '^#[0-9a-fA-F]{6}$'),
  in_stock boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.filaments enable row level security;
create policy filaments_select on public.filaments for select to authenticated using ((select private.is_approved()));
create policy filaments_insert on public.filaments for insert to authenticated with check ((select private.is_owner()));
create policy filaments_update on public.filaments for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy filaments_delete on public.filaments for delete to authenticated using ((select private.is_owner()));
grant select, insert, update, delete on public.filaments to authenticated;

create table public.print_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  part_ref text check (char_length(part_ref) <= 80),
  part_title text not null check (char_length(part_title) between 1 and 160),
  part_url text check (part_url is null or (char_length(part_url) <= 600 and part_url ~* '^https?://')),
  submission_id uuid references public.submissions(id) on delete set null,
  truck_id uuid references public.user_trucks(id) on delete set null,
  truck_label text check (char_length(truck_label) <= 120),
  color_pref text check (char_length(color_pref) <= 120),
  color_alt text check (char_length(color_alt) <= 120),
  filament_id uuid references public.filaments(id) on delete set null,
  quantity int not null default 1 check (quantity between 1 and 10),
  notes text check (char_length(notes) <= 1000),
  status text not null default 'requested' check (status in ('requested','accepted','printing','done','declined')),
  owner_note text check (char_length(owner_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index print_requests_requester_idx on public.print_requests (requester_id);
create index print_requests_status_idx on public.print_requests (status);
create index print_requests_submission_idx on public.print_requests (submission_id);
create index print_requests_truck_idx on public.print_requests (truck_id);
create index print_requests_filament_idx on public.print_requests (filament_id);
alter table public.print_requests enable row level security;
create policy preq_select on public.print_requests for select to authenticated
  using (requester_id = (select auth.uid()) or (select private.is_owner()));
create policy preq_insert on public.print_requests for insert to authenticated
  with check (requester_id = (select auth.uid()) and (select private.is_approved()) and status = 'requested' and owner_note is null);
create policy preq_update_owner on public.print_requests for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));
create policy preq_delete on public.print_requests for delete to authenticated
  using ((requester_id = (select auth.uid()) and status = 'requested') or (select private.is_owner()));
grant select, insert, update, delete on public.print_requests to authenticated;

-- ---------- catalog additions (merged with the static catalog in the site) ----------
create table public.catalog_items (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  kind text not null check (kind in ('part','model','idea')),
  visibility text not null default 'public' check (visibility in ('public','members')),
  data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.catalog_items enable row level security;
create policy catalog_public on public.catalog_items for select to anon, authenticated using (visibility = 'public');
create policy catalog_members on public.catalog_items for select to authenticated using ((select private.is_approved()));
create policy catalog_insert on public.catalog_items for insert to authenticated with check ((select private.is_owner()));
create policy catalog_update on public.catalog_items for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy catalog_delete on public.catalog_items for delete to authenticated using ((select private.is_owner()));
grant select on public.catalog_items to anon;
grant select, insert, update, delete on public.catalog_items to authenticated;

-- link preview pictures, written only by the preview function
create table public.part_thumbs (
  url text primary key check (char_length(url) <= 600),
  image text check (image is null or (char_length(image) <= 600 and image ~* '^https://')),
  title text check (char_length(title) <= 300),
  fetched_at timestamptz not null default now()
);
alter table public.part_thumbs enable row level security;
create policy thumbs_select on public.part_thumbs for select to anon, authenticated using (true);
grant select on public.part_thumbs to anon, authenticated;

-- ---------- storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('truck-photos', 'truck-photos', false, 8388608, array['image/jpeg','image/png','image/webp']),
  ('part-files', 'part-files', false, 52428800, null);
create policy rcpl_upload_own on storage.objects for insert to authenticated
  with check (bucket_id in ('truck-photos','part-files')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_approved())
    and (bucket_id <> 'part-files' or lower(storage.extension(name)) in ('stl','3mf','step','stp','obj','zip')));
create policy rcpl_read_own_or_owner on storage.objects for select to authenticated
  using (bucket_id in ('truck-photos','part-files')
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_owner())));
create policy rcpl_delete_own_or_owner on storage.objects for delete to authenticated
  using (bucket_id in ('truck-photos','part-files')
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_owner())));
