-- Special days: holidays, trips, sick days and other dates where a family wants
-- a different schedule. On a special day, routines either follow another
-- weekday's schedule (acts_like_day, 0 = Sunday ... 6 = Saturday) or, when
-- acts_like_day is null, the day is off and no routines are shown. A day off
-- with counts_as_complete = true is excused: it shows as 100% done.

create table public.special_days (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  acts_like_day smallint check (acts_like_day between 0 and 6),
  counts_as_complete boolean not null default false,
  label text check (label is null or char_length(trim(label)) between 1 and 80),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint special_days_valid_range check (ends_on >= starts_on and ends_on - starts_on <= 366),
  constraint special_days_complete_only_when_off check (not counts_as_complete or acts_like_day is null)
);

create index special_days_family_dates_idx on public.special_days (family_id, ends_on, starts_on);
create index special_days_created_by_idx on public.special_days (created_by);

alter table public.special_days enable row level security;

create policy "Parents can manage special days"
  on public.special_days
  for all
  to authenticated
  using (public.is_family_parent(family_id))
  with check (public.is_family_parent(family_id));

revoke all on table public.special_days from anon;
grant select, insert, update, delete on table public.special_days to authenticated;
