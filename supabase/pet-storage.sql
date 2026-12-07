-- Run in the Supabase SQL Editor for the project in VITE_SUPABASE_URL.
-- First enable Firebase Third-party Auth for quotemate-7efa1.
-- This script creates only the pet bucket and its named policies; no paid services.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-models', 'pet-models', false, 20971520, array['model/gltf-binary'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.qm_owns_pet_object(object_name text)
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(
    auth.jwt()->>'iss' = 'https://securetoken.google.com/quotemate-7efa1'
    and auth.jwt()->>'aud' = 'quotemate-7efa1'
    and length(auth.jwt()->>'sub') > 0
    and object_name ~ '^pets/[^/]+/[a-f0-9-]{36}[.]glb$'
    and (storage.foldername(object_name))[2] = auth.jwt()->>'sub',
    false
  );
$$;

revoke all on function public.qm_owns_pet_object(text) from public;
grant execute on function public.qm_owns_pet_object(text) to anon, authenticated;

-- Firebase tokens without a custom role claim use the anon database role.
-- These policies still require a VERIFIED Firebase JWT with the exact issuer,
-- audience and owner UID. A publishable/anon API key alone never passes.
drop policy if exists qm_pet_read on storage.objects;
create policy qm_pet_read on storage.objects
for select to anon, authenticated
using (bucket_id = 'pet-models' and public.qm_owns_pet_object(name));

drop policy if exists qm_pet_upload on storage.objects;
create policy qm_pet_upload on storage.objects
for insert to anon, authenticated
with check (bucket_id = 'pet-models' and public.qm_owns_pet_object(name));

drop policy if exists qm_pet_remove on storage.objects;
create policy qm_pet_remove on storage.objects
for delete to anon, authenticated
using (bucket_id = 'pet-models' and public.qm_owns_pet_object(name));

-- Preserve the owner boundary even if another permissive policy is added later.
drop policy if exists qm_pet_boundary on storage.objects;
create policy qm_pet_boundary on storage.objects as restrictive
for all to anon, authenticated
using (bucket_id <> 'pet-models' or public.qm_owns_pet_object(name))
with check (bucket_id <> 'pet-models' or public.qm_owns_pet_object(name));

-- Files are immutable; a replacement must use a new UUID.
drop policy if exists qm_pet_no_overwrite on storage.objects;
create policy qm_pet_no_overwrite on storage.objects as restrictive
for update to anon, authenticated
using (bucket_id <> 'pet-models')
with check (bucket_id <> 'pet-models');

commit;
