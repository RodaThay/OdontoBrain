alter table public.profiles add column role_label text generated always as (
  case role when 'owner' then 'Titular' when 'dentist' then 'Dentista'
    when 'secretary' then 'Secretária' when 'assistant' then 'Assistente' end
) stored;

drop function public.edit_clinic_member(uuid,text,text,text,numeric,boolean,jsonb);
create function public.edit_clinic_member(member_id uuid, display_name text, specialty_name text, room_name text, share numeric, deactivate boolean default false, access_patch jsonb default null, new_role public.clinic_role default null)
returns void language plpgsql security definer set search_path = '' as $$
declare tenant uuid; member_role public.clinic_role; old_address text; new_address text;
begin
  select clinic_id into tenant from public.profiles where id = auth.uid() and role = 'owner' and active;
  if tenant is null or not odontobrain_private.is_member(tenant, 2, 'owner') then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  perform 1 from public.clinics where id = tenant for update;
  select role into member_role from public.profiles where id = member_id and clinic_id = tenant and active;
  if not found or (deactivate and member_role = 'owner') then raise exception 'Membro inválido.' using errcode = '42501'; end if;
  if new_role is not null and (member_role not in ('assistant','secretary') or new_role not in ('assistant','secretary') or deactivate) then
    raise exception 'Mudança de cargo inválida.' using errcode = '42501';
  end if;
  if access_patch is not null then
    if member_role not in ('assistant','secretary') or jsonb_typeof(access_patch) <> 'object' or exists (
      select 1 from jsonb_each(access_patch) entry where jsonb_typeof(entry.value) <> 'boolean'
        or not (entry.key = any(odontobrain_private.staff_modules()))
    ) then raise exception 'Permissões inválidas.' using errcode = '42501'; end if;
  end if;
  if deactivate then
    update public.profiles set active = false where id = member_id and clinic_id = tenant;
  else
    update public.profiles set role = coalesce(new_role, member_role), full_name = left(btrim(display_name), 90), specialty = left(btrim(specialty_name), 100),
      room = left(btrim(room_name), 80), commission = case when member_role in ('assistant','secretary') then 0 else share end,
      permissions = profiles.permissions || coalesce(access_patch,'{}')
    where id = member_id and clinic_id = tenant;
  end if;
  if new_role is distinct from member_role and new_role is not null then
    old_address := odontobrain_private.chat_address(member_role, member_id);
    new_address := odontobrain_private.chat_address(new_role, member_id);
    update public.clinic_workspace w set payload = w.payload || jsonb_build_object(
      'clinicMessages', coalesce((select jsonb_agg(m || case when m->>'sender' = old_address then jsonb_build_object('sender', new_address) else '{}'::jsonb end
        || case when m->>'recipient' = old_address then jsonb_build_object('recipient', new_address) else '{}'::jsonb end order by seq)
        from jsonb_array_elements(coalesce(w.payload->'clinicMessages', '[]')) with ordinality as messages(m, seq)), '[]'::jsonb),
      'receptionAlerts', coalesce((select jsonb_agg(a || case when a->>'sender' = old_address then jsonb_build_object('sender', new_address) else '{}'::jsonb end order by seq)
        from jsonb_array_elements(coalesce(w.payload->'receptionAlerts', '[]')) with ordinality as alerts(a, seq)), '[]'::jsonb)
    ) where w.clinic_id = tenant and w.area = 'collaboration';
  end if;
  update public.clinics set workspace_version = workspace_version + 1 where id = tenant;
end;
$$;

revoke execute on function public.edit_clinic_member(uuid,text,text,text,numeric,boolean,jsonb,public.clinic_role) from public, anon;
grant execute on function public.edit_clinic_member(uuid,text,text,text,numeric,boolean,jsonb,public.clinic_role) to authenticated;


insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('clinic-documents','clinic-documents',false,8388608,array[
  'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain','text/markdown','application/vnd.oasis.opendocument.text','application/rtf'
]) on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create function odontobrain_private.owns_document_folder(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.profiles p where p.id = (select auth.uid()) and p.active
    and p.clinic_id::text = split_part(object_name,'/',1) and odontobrain_private.member_can(p.clinic_id,'documents'));
$$;
revoke execute on function odontobrain_private.owns_document_folder(text) from public,anon;
grant execute on function odontobrain_private.owns_document_folder(text) to authenticated;
create policy clinic_documents_read on storage.objects for select to authenticated using (
  bucket_id = 'clinic-documents' and odontobrain_private.owns_document_folder(name));
create policy clinic_documents_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'clinic-documents' and odontobrain_private.owns_document_folder(name));
create function odontobrain_private.is_unlinked_clinic_document(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select odontobrain_private.owns_document_folder(object_name) and not exists (
    select 1 from public.clinic_workspace w
    cross join lateral jsonb_array_elements(coalesce(w.payload->'importedDocuments','[]')) item
    where w.clinic_id::text = split_part(object_name,'/',1) and w.area = 'documents' and item->>'path' = object_name
  );
$$;
revoke execute on function odontobrain_private.is_unlinked_clinic_document(text) from public,anon;
grant execute on function odontobrain_private.is_unlinked_clinic_document(text) to authenticated;
create policy clinic_documents_cleanup on storage.objects for delete to authenticated using (
  bucket_id = 'clinic-documents' and owner_id::text = (select auth.uid())::text
  and odontobrain_private.is_unlinked_clinic_document(name));

-- Names are shared with the lab without giving staff access to patient charts.
create or replace function public.read_agenda_patients()
returns table(id text, full_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name from public.patients p
  where odontobrain_private.member_can(p.clinic_id,'laboratory')
    or (odontobrain_private.member_can(p.clinic_id,'agenda') and exists (
      select from public.appointments a where a.clinic_id = p.clinic_id and a.patient_id = p.id
    ))
  order by p.id;
$$;
