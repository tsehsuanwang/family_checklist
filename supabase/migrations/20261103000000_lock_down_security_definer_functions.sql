-- Lock down SECURITY DEFINER functions flagged by the Supabase security advisor.
--
-- Postgres grants EXECUTE on new functions to PUBLIC by default, which in Supabase
-- means logged-out visitors (the anon role) could call these through /rest/v1/rpc.

-- Trigger function: only ever runs from the families_add_creator_as_parent trigger.
-- Triggers fire regardless of EXECUTE grants, so nobody needs to call it directly.
revoke execute on function public.add_family_creator_as_parent() from public, anon, authenticated;

-- Functions the app calls (or RLS policies use) on behalf of signed-in parents only.
revoke execute on function public.create_family_for_current_user(text) from public, anon;
revoke execute on function public.add_family_member_by_email(text) from public, anon;
revoke execute on function public.is_family_parent(uuid) from public, anon;

grant execute on function public.create_family_for_current_user(text) to authenticated;
grant execute on function public.add_family_member_by_email(text) to authenticated;
grant execute on function public.is_family_parent(uuid) to authenticated;

-- Add co-parents to the family the inviter currently sees in the app: the one they
-- joined most recently (matches getOrCreateFamilyId in src/lib/family.ts).
create or replace function public.add_family_member_by_email(member_email text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  current_family_id uuid;
  member_user_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select family_id
  into current_family_id
  from public.family_members
  where user_id = auth.uid()
    and role = 'parent'
  order by joined_at desc
  limit 1;

  if current_family_id is null then
    raise exception 'You do not belong to a family';
  end if;

  select id
  into member_user_id
  from auth.users
  where lower(email) = lower(trim(member_email));

  if member_user_id is null then
    raise exception 'No account was found for that email';
  end if;

  insert into public.family_members (family_id, user_id, role)
  values (current_family_id, member_user_id, 'parent')
  on conflict (family_id, user_id) do nothing;

  return current_family_id;
end;
$function$;
