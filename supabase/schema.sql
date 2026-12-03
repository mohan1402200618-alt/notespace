-- Run this once in Supabase SQL Editor for the Notespace project.
-- All private tables are protected by row-level security.

create table if not exists public.notespace_notes (
  owner_id uuid not null references auth.users(id) on delete cascade,
  note_id text not null,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  is_deleted boolean not null default false,
  primary key (owner_id, note_id)
);

alter table public.notespace_notes enable row level security;
revoke all on public.notespace_notes from anon;
grant select, insert, update, delete on public.notespace_notes to authenticated;
drop policy if exists "Owners manage their Notespace notes" on public.notespace_notes;
create policy "Owners manage their Notespace notes"
  on public.notespace_notes for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create table if not exists public.notespace_folders (
  owner_id uuid not null references auth.users(id) on delete cascade,
  folder_name text not null,
  primary key (owner_id, folder_name)
);

alter table public.notespace_folders enable row level security;
revoke all on public.notespace_folders from anon;
grant select, insert, update, delete on public.notespace_folders to authenticated;
drop policy if exists "Owners manage their Notespace folders" on public.notespace_folders;
create policy "Owners manage their Notespace folders"
  on public.notespace_folders for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create table if not exists public.notespace_shares (
  share_token uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  note_id text not null,
  created_at timestamptz not null default now(),
  unique (owner_id, note_id)
);

alter table public.notespace_shares enable row level security;
revoke all on public.notespace_shares from anon;
grant select, insert, update, delete on public.notespace_shares to authenticated;
drop policy if exists "Owners manage their Notespace share links" on public.notespace_shares;
create policy "Owners manage their Notespace share links"
  on public.notespace_shares for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create or replace function public.get_notespace_shared_note(requested_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select n.payload
  from public.notespace_shares as s
  join public.notespace_notes as n
    on n.owner_id = s.owner_id and n.note_id = s.note_id
  where s.share_token = requested_token
    and n.is_deleted = false
  limit 1;
$$;

revoke all on function public.get_notespace_shared_note(uuid) from public;
grant execute on function public.get_notespace_shared_note(uuid) to anon, authenticated;

