-- ============================================================================
-- RLS adversarial tests — run by OWNER in Supabase SQL Editor.
-- Transactional: everything rolls back; production data is untouched.
-- Prerequisites: schema.sql + audit-hardening migration applied.
-- Replace the two UUIDs with real auth.users ids (one normal, one admin),
-- or create throwaway users first. Expected results are in comments;
-- any "UNEXPECTED" notice = investigate before launch.
-- ============================================================================
begin;

-- Fixture profiles (rolled back at the end).
insert into public.profiles (id, email, role)
values ('00000000-0000-4000-8000-0000000000a1', 'rls-user@test.invalid', 'user'),
       ('00000000-0000-4000-8000-0000000000a2', 'rls-admin@test.invalid', 'admin')
on conflict (id) do update set role = excluded.role;

-- Act as the normal user.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';

-- 1. Self-promote must fail.
do $$ begin
  update public.profiles set role = 'admin'
   where id = '00000000-0000-4000-8000-0000000000a1';
  raise notice 'UNEXPECTED: self-promotion succeeded';
exception when others then
  raise notice 'OK 1: self-promotion blocked (%)', sqlerrm;
end $$;

-- 2. Promote another user must fail (invisible row and/or trigger).
do $$ declare n int; begin
  update public.profiles set role = 'user'
   where id = '00000000-0000-4000-8000-0000000000a2';
  get diagnostics n = row_count;
  raise notice 'OK 2: other-profile update affected % rows (expect 0)', n;
exception when others then
  raise notice 'OK 2: other-profile update blocked (%)', sqlerrm;
end $$;

-- 3. Insert a second profile as admin must fail.
do $$ begin
  insert into public.profiles (id, email, role)
  values ('00000000-0000-4000-8000-0000000000a3', 'rls-x@test.invalid', 'admin');
  raise notice 'UNEXPECTED: insert-as-admin succeeded';
exception when others then
  raise notice 'OK 3: insert-as-admin blocked (%)', sqlerrm;
end $$;

-- 4. Upsert self to admin must fail.
do $$ begin
  insert into public.profiles (id, email, role)
  values ('00000000-0000-4000-8000-0000000000a1', 'rls-user@test.invalid', 'user')
  on conflict (id) do update set role = 'admin';
  raise notice 'UNEXPECTED: upsert self-promotion succeeded';
exception when others then
  raise notice 'OK 4: upsert self-promotion blocked (%)', sqlerrm;
end $$;

-- 5. Read another user's wallet rows: expect 0.
do $$ declare n int; begin
  select count(*) into n from public.gift_cards
   where user_id = '00000000-0000-4000-8000-0000000000a2';
  raise notice 'OK 5: other-user gift_cards visible = % (expect 0)', n;
end $$;

-- 6. Write a wallet row for another user must fail.
do $$ begin
  insert into public.gift_cards (user_id, brand, code, pin)
  values ('00000000-0000-4000-8000-0000000000a2', 'Test', '', '');
  raise notice 'UNEXPECTED: cross-user wallet insert succeeded';
exception when others then
  raise notice 'OK 6: cross-user wallet insert blocked (%)', sqlerrm;
end $$;

-- 7. PIN storage must fail (CHECK pin='').
do $$ begin
  insert into public.gift_cards (user_id, brand, code, pin)
  values ('00000000-0000-4000-8000-0000000000a1', 'Test', '', '1234');
  raise notice 'UNEXPECTED: PIN insert succeeded';
exception when others then
  raise notice 'OK 7: PIN insert blocked (%)', sqlerrm;
end $$;

-- 8. Unverified/archived offers must not be publicly readable.
do $$ declare n int; begin
  select count(*) into n from public.offers where not verified or status <> 'active';
  raise notice 'OK 8: unverified/inactive offers visible to user = % (expect 0)', n;
end $$;

-- 9. Research candidates must not be readable by normal users.
do $$ declare n int; begin
  select count(*) into n from public.offer_candidates;
  raise notice 'OK 9: offer_candidates visible to user = % (expect 0)', n;
exception when undefined_table then
  raise notice 'SKIP 9: research migration not run yet';
end $$;

-- Act as admin: legit operations must still work.
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}';

-- 10. Admin can promote another user (rolled back).
do $$ declare n int; begin
  update public.profiles set role = 'admin'
   where id = '00000000-0000-4000-8000-0000000000a1';
  get diagnostics n = row_count;
  raise notice 'OK 10: admin promotion affected % rows (expect 1)', n;
exception when others then
  raise notice 'UNEXPECTED: admin promotion failed (%)', sqlerrm;
end $$;

-- 11. Personal offers: other user rows invisible / cross-user insert blocked
--     (skipped until offer-community migration is approved + run).
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
do $$ declare n int; begin
  select count(*) into n from public.personal_offers
   where owner_user_id = '00000000-0000-4000-8000-0000000000a2';
  raise notice 'OK 11: other-user personal_offers visible = % (expect 0)', n;
exception when undefined_table then
  raise notice 'SKIP 11: offer-community migration not run yet';
end $$;

-- 12. Community: normal user cannot approve own submission.
do $$ declare n int; begin
  update public.community_offer_submissions set submission_status = 'approved'
   where submitted_by = '00000000-0000-4000-8000-0000000000a1';
  get diagnostics n = row_count;
  raise notice 'OK 12: self-approve update affected % rows (expect 0 or blocked)', n;
exception when undefined_table then
  raise notice 'SKIP 12: offer-community migration not run yet';
when others then
  raise notice 'OK 12: self-approve blocked (%)', sqlerrm;
end $$;

reset role;
rollback;
-- End of tests. Nothing above persists.
