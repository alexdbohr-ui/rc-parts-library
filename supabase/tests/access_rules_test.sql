-- Access-rules test for the RC parts library. Paste the whole file into the Supabase SQL editor and run it.
-- Everything the test creates is rolled back (a real owner, if one exists, is set aside only inside the rolled-back part).
-- The pass/fail lines are kept in private.t_res. At the end it deletes the three throwaway test accounts and a scratch table.
create table if not exists private.t_res (n int, actor text, sql text, expect text, got text, pass boolean);
truncate private.t_res;
do $do$
declare
  m uuid; o uuid; w uuid;
  tests jsonb; t jsonb; res jsonb := '[]'::jsonb;
  s text; got text; n int; i int := 0; actor text; uid uuid;
begin
  select id into strict m from auth.users where email = 'rcpl-test-member@example.com';
  select id into strict o from auth.users where email = 'rcpl-test-other@example.com';
  select id into strict w from auth.users where email = 'rcpl-test-owner@example.com';
  tests := $j$[
  ["pg","x","update public.profiles set is_owner=false where is_owner","*"],
  ["pg","q","select count(*) from public.profiles where status <> 'pending' and id in ('{M}','{O}','{W}')","0"],
  ["pg","x","insert into public.catalog_items(id,kind,visibility,data) values ('rcpl-test-public','part','public','{}')","1"],
  ["pg","x","insert into public.filaments(id,name) values ('{F1}','Test black')","1"],
  ["pg","x","insert into private.owner_claim values (encode(sha256(convert_to('rcpl-test-claim-code','UTF8')),'hex'))","1"],

  ["anon","q","select count(*) from public.catalog_items where visibility='members'","0"],
  ["anon","q","select count(*) from public.catalog_items where id='rcpl-test-public'","1"],
  ["anon","x","select 1 from public.profiles","err"],
  ["anon","x","select 1 from public.user_trucks","err"],
  ["anon","x","select 1 from public.submissions","err"],
  ["anon","x","select 1 from public.print_requests","err"],
  ["anon","x","select 1 from public.filaments","err"],
  ["anon","x","select public.claim_owner('rcpl-test-claim-code')","err"],
  ["anon","x","insert into public.catalog_items(id,kind,data) values ('rcpl-test-anon','part','{}')","err"],
  ["anon","q","select count(*) from storage.objects where bucket_id in ('part-files','truck-photos')","0"],

  ["M","q","select count(*) from public.profiles","1"],
  ["M","q","select count(*) from public.catalog_items where visibility='members'","0"],
  ["M","q","select count(*) from public.filaments","0"],
  ["M","x","insert into public.user_trucks(id,nickname) values ('{T1}','Test truck')","err"],
  ["M","x","insert into public.submissions(url) values ('https://example.com/a')","err"],
  ["M","x","insert into public.print_requests(part_title) values ('x')","err"],
  ["M","x","update public.profiles set status='approved' where id='{M}'","err"],
  ["M","x","update public.profiles set is_owner=true where id='{M}'","err"],
  ["M","x","insert into storage.objects(bucket_id,name) values ('part-files','{M}/s/pending.stl')","err"],
  ["M","q","select public.claim_owner('wrong-code')::text","false"],

  ["W","q","select public.claim_owner('rcpl-test-claim-code')::text","true"],
  ["W","q","select is_owner::text||'/'||status from public.profiles where id='{W}'","true/approved"],
  ["M","q","select public.claim_owner('rcpl-test-claim-code')::text","false"],
  ["pg","q","select count(*) from private.owner_claim where code_hash = encode(sha256(convert_to('rcpl-test-claim-code','UTF8')),'hex')","0"],
  ["W","q","select (count(*) >= 3)::text from public.profiles","true"],
  ["W","x","update public.profiles set status='approved' where id='{M}'","1"],
  ["W","x","update public.profiles set is_owner=true where id='{M}'","err"],
  ["W","x","update public.profiles set status='declined' where id='{W}'","err"],

  ["M","q","select (count(*) >= 5)::text from public.catalog_items where visibility='members'","true"],
  ["M","q","select count(*) from public.filaments","1"],
  ["M","x","insert into public.user_trucks(id,nickname,model_slug,profile_status,owner_note) values ('{T1}','Test truck','fms-f100','profiled','x')","1"],
  ["M","q","select profile_status||'/'||coalesce(owner_note,'null') from public.user_trucks where id='{T1}'","submitted/null"],
  ["M","x","update public.user_trucks set notes='n', measurements=jsonb_build_object('wb',324) where id='{T1}'","1"],
  ["M","x","update public.user_trucks set profile_status='profiled' where id='{T1}'","err"],
  ["M","x","update public.user_trucks set owner_id='{O}' where id='{T1}'","err"],
  ["M","x","insert into public.user_trucks(owner_id,nickname) values ('{O}','x')","err"],
  ["M","x","insert into public.truck_photos(truck_id,path,view) values ('{T1}','{M}/t1/a.jpg','side')","1"],
  ["M","x","insert into public.truck_photos(truck_id,path) values ('{T1}','{O}/t1/b.jpg')","err"],
  ["M","x","insert into public.submissions(id,url,title) values ('{S1}','https://example.com/part','Test')","1"],
  ["M","x","insert into public.submissions(url,status) values ('https://example.com/b','added')","err"],
  ["M","x","insert into public.submissions(url,review_notes) values ('https://example.com/c','x')","err"],
  ["M","x","insert into public.submissions(file_path,file_name) values ('{O}/x.stl','x.stl')","err"],
  ["M","x","insert into public.submissions(url) values ('javascript:alert(1)')","err"],
  ["M","x","update public.submissions set status='added' where id='{S1}'","0"],
  ["M","x","insert into public.print_requests(id,part_title,color_pref,submission_id,truck_id,filament_id) values ('{R1}','Test part','Orange','{S1}','{T1}','{F1}')","1"],
  ["M","x","insert into public.print_requests(part_title,owner_note) values ('x','note')","err"],
  ["M","x","insert into public.print_requests(part_title,status) values ('x','done')","err"],
  ["M","x","insert into public.print_requests(part_title,requester_id) values ('x','{O}')","err"],
  ["M","x","update public.print_requests set status='done' where id='{R1}'","0"],
  ["M","x","insert into public.filaments(name) values ('hack')","err"],
  ["M","x","insert into public.catalog_items(id,kind,data) values ('rcpl-test-member','part','{}')","err"],
  ["M","x","update public.catalog_items set visibility='public' where visibility='members'","0"],
  ["M","x","delete from public.catalog_items","0"],
  ["M","x","update public.profiles set display_name='Renamed' where id='{M}'","1"],
  ["M","x","update public.profiles set status='declined' where id='{M}'","err"],
  ["M","x","update public.profiles set display_name='hack' where id='{O}'","0"],
  ["M","x","insert into storage.objects(bucket_id,name) values ('part-files','{M}/s/test.stl')","1"],
  ["M","x","insert into storage.objects(bucket_id,name) values ('part-files','{M}/s/test.exe')","err"],
  ["M","x","insert into storage.objects(bucket_id,name) values ('part-files','{O}/s/test.stl')","err"],
  ["M","x","insert into storage.objects(bucket_id,name) values ('truck-photos','{M}/t1/a.jpg')","1"],
  ["M","q","select count(*) from storage.objects where bucket_id in ('part-files','truck-photos')","2"],

  ["O","x","insert into public.user_trucks(nickname) values ('pending try')","err"],
  ["W","x","update public.profiles set status='approved' where id='{O}'","1"],
  ["O","q","select count(*) from public.profiles","1"],
  ["O","q","select count(*) from public.user_trucks","0"],
  ["O","q","select count(*) from public.truck_photos","0"],
  ["O","q","select count(*) from public.submissions","0"],
  ["O","q","select count(*) from public.print_requests","0"],
  ["O","q","select count(*) from storage.objects where bucket_id in ('part-files','truck-photos')","0"],
  ["O","x","update public.user_trucks set nickname='x' where id='{T1}'","0"],
  ["O","x","delete from public.user_trucks where id='{T1}'","0"],
  ["O","x","delete from public.print_requests where id='{R1}'","0"],
  ["O","x","delete from public.submissions where id='{S1}'","0"],
  ["O","x","delete from public.truck_photos","0"],
  ["O","x","insert into public.truck_photos(truck_id,path) values ('{T1}','{O}/t1/c.jpg')","err"],
  ["O","x","insert into public.user_trucks(nickname) values ('Other truck')","1"],

  ["W","q","select count(*) from public.user_trucks where id='{T1}'","1"],
  ["W","q","select count(*) from public.truck_photos where truck_id='{T1}'","1"],
  ["W","q","select count(*) from public.submissions where id='{S1}'","1"],
  ["W","q","select count(*) from public.print_requests where id='{R1}'","1"],
  ["W","q","select count(*) from storage.objects where name like '{M}/%'","2"],
  ["W","x","update public.submissions set status='reviewed', review_notes='ok', reviewed_at=now() where id='{S1}'","1"],
  ["W","x","update public.print_requests set status='accepted', owner_note='soon' where id='{R1}'","1"],
  ["W","x","update public.user_trucks set profile_status='profiled', owner_note='done' where id='{T1}'","1"],
  ["W","x","insert into public.filaments(name,color_hex) values ('Orange PLA','#ff7700')","1"],
  ["W","x","insert into public.catalog_items(id,kind,visibility,data) values ('rcpl-test-owner','idea','members','{}')","1"],
  ["W","x","update public.profiles set status='declined' where id='{O}'","1"],

  ["M","q","select status||'/'||owner_note from public.print_requests where id='{R1}'","accepted/soon"],
  ["M","q","select profile_status||'/'||owner_note from public.user_trucks where id='{T1}'","profiled/done"],
  ["M","x","delete from public.print_requests where id='{R1}'","0"],
  ["M","x","delete from public.submissions where id='{S1}'","0"],
  ["M","x","update public.user_trucks set nickname='Still mine' where id='{T1}'","1"],
  ["M","x","delete from public.truck_photos where truck_id='{T1}'","1"],
  ["M","x","delete from public.user_trucks where id='{T1}'","1"],

  ["O","q","select count(*) from public.catalog_items where visibility='members'","0"],
  ["O","q","select count(*) from public.filaments","0"],
  ["O","x","insert into public.user_trucks(nickname) values ('declined try')","err"],
  ["O","x","insert into public.submissions(url) values ('https://example.com/d')","err"]
  ]$j$::jsonb;

  begin
    for t in select * from jsonb_array_elements(tests) loop
      i := i + 1;
      actor := t->>0;
      s := t->>2;
      s := replace(s, '{M}', m::text); s := replace(s, '{O}', o::text); s := replace(s, '{W}', w::text);
      s := replace(s, '{T1}', '11111111-1111-4111-8111-111111111111');
      s := replace(s, '{S1}', '22222222-2222-4222-8222-222222222222');
      s := replace(s, '{R1}', '33333333-3333-4333-8333-333333333333');
      s := replace(s, '{F1}', '44444444-4444-4444-8444-444444444444');
      execute 'reset role';
      if actor = 'anon' then
        perform set_config('request.jwt.claims', '{"role":"anon"}', true);
        execute 'set local role anon';
      elsif actor <> 'pg' then
        uid := case actor when 'M' then m when 'O' then o else w end;
        perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
        execute 'set local role authenticated';
      end if;
      begin
        if t->>1 = 'q' then
          execute s into got;
        else
          execute s; get diagnostics n = row_count; got := n::text;
        end if;
      exception when others then
        got := 'err: ' || left(sqlerrm, 90);
      end;
      execute 'reset role';
      res := res || jsonb_build_array(jsonb_build_object('n', i, 'actor', actor, 'sql', left(t->>2, 120),
        'expect', t->>3, 'got', coalesce(got, 'null'),
        'pass', case when t->>3 = 'err' then coalesce(got, '') like 'err:%'
                     when t->>3 = '*' then coalesce(got, '') not like 'err:%'
                     else coalesce(got, '') = t->>3 end));
    end loop;
    raise exception 'rcpl_rollback';
  exception when others then
    if sqlerrm <> 'rcpl_rollback' then
      res := res || jsonb_build_array(jsonb_build_object('n', 999, 'actor', 'harness', 'sql', '', 'expect', '', 'got', left(sqlerrm, 200), 'pass', false));
    end if;
  end;
  execute 'reset role';
  insert into private.t_res
    select (e->>'n')::int, e->>'actor', e->>'sql', e->>'expect', e->>'got', (e->>'pass')::boolean
    from jsonb_array_elements(res) e;
end $do$;
delete from auth.users where email in ('rcpl-test-member@example.com','rcpl-test-other@example.com','rcpl-test-owner@example.com');
drop table if exists private.t_calls;
select (select count(*) from private.t_res) as total,
       (select count(*) from private.t_res where pass) as passed,
       (select coalesce(jsonb_agg(to_jsonb(r) order by r.n), '[]'::jsonb) from private.t_res r where not r.pass) as failed;
