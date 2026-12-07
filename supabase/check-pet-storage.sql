-- Read-only checks; no files or application records are created.
begin read only;
do $$
declare
  test_path text := 'pets/cli-policy-test/00000000-0000-0000-0000-000000000000.glb';
begin
  if not exists (select 1 from storage.buckets where id = 'pet-models'
    and public = false and file_size_limit = 20971520
    and allowed_mime_types = array['model/gltf-binary']) then
    raise exception 'Pet bucket configuration mismatch';
  end if;
  if (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
    and policyname in ('qm_pet_read', 'qm_pet_upload', 'qm_pet_remove', 'qm_pet_boundary', 'qm_pet_no_overwrite')) <> 5 then
    raise exception 'Missing pet policies';
  end if;
  perform set_config('request.jwt.claims', '{}', true);
  if public.qm_owns_pet_object(test_path) then raise exception 'Anonymous access must be denied'; end if;
  perform set_config('request.jwt.claims', '{"iss":"https://securetoken.google.com/quotemate-7efa1","aud":"quotemate-7efa1","sub":"cli-policy-test"}', true);
  if not public.qm_owns_pet_object(test_path) then raise exception 'Owner access should pass'; end if;
  if public.qm_owns_pet_object('pets/another-user/00000000-0000-0000-0000-000000000000.glb') then
    raise exception 'Another user must be denied';
  end if;
  perform set_config('request.jwt.claims', '{"iss":"https://securetoken.google.com/unrelated-project","aud":"quotemate-7efa1","sub":"cli-policy-test"}', true);
  if public.qm_owns_pet_object(test_path) then raise exception 'Foreign issuer must be denied'; end if;
end $$;
rollback;
select 'pet_storage_checks_passed' as result;
