create or replace function odontobrain_private.is_clinic_object_path(object_name text, tenant uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((storage.foldername(object_name))[1] = tenant::text
    and object_name !~ '(^|/)[.]{1,2}(/|$)|//|/$|[%]'
    and strpos(object_name, chr(92)) = 0, false);
$$;
revoke execute on function odontobrain_private.is_clinic_object_path(text, uuid) from public, anon, authenticated;

-- Apply the same clinical permissions to the objects and to the records that reference them.
create or replace function odontobrain_private.panorama_access(object_name text, action text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.clinics c on c.id = p.clinic_id
    where p.id = (select auth.uid()) and p.active
      and odontobrain_private.is_clinic_object_path(object_name,p.clinic_id)
      and odontobrain_private.member_can(p.clinic_id, 'studio')
      and case action
        when 'read' then exists (
          select 1 from public.budgets b where b.clinic_id = p.clinic_id and b.panoramic_image_url = object_name
            and (b.is_academic or odontobrain_private.plan_rank(c.plan_tier) >= 1)
        ) or (
          p.role in ('owner','dentist')
          and not exists (select 1 from public.budgets b where b.clinic_id = p.clinic_id and b.panoramic_image_url = object_name)
        )
        when 'upload' then p.role in ('owner','dentist')
        when 'delete' then p.role in ('owner','dentist')
          and not exists (select 1 from public.budgets b where b.clinic_id = p.clinic_id and b.panoramic_image_url = object_name)
        else false end
  );
$$;

create or replace function odontobrain_private.owns_document_folder(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.active
      and odontobrain_private.is_clinic_object_path(object_name,p.clinic_id)
      and odontobrain_private.member_can(p.clinic_id, 'documents')
  );
$$;

do $$
begin
  if to_regprocedure('odontobrain_private.is_unlinked_clinic_document(text)') is null then
    execute $fn$
      create function odontobrain_private.is_unlinked_clinic_document(object_name text)
      returns boolean language sql stable security definer set search_path = '' as $body$
        select exists (
          select 1 from public.profiles p
          where p.id = (select auth.uid()) and p.active
            and odontobrain_private.is_clinic_object_path(object_name, p.clinic_id)
            and odontobrain_private.member_can(p.clinic_id, 'documents')
        );
      $body$;
    $fn$;
  end if;
end;
$$;

revoke execute on function odontobrain_private.panorama_access(text,text) from public, anon, authenticated;
grant execute on function odontobrain_private.panorama_access(text,text) to authenticated;

insert into storage.buckets (id, name, public)
values
  ('panoramic-exams', 'panoramic-exams', false),
  ('clinic-documents', 'clinic-documents', false)
on conflict (id) do update set public = false;

drop policy if exists panoramics_read on storage.objects;
drop policy if exists panoramics_upload on storage.objects;
drop policy if exists panoramics_cleanup on storage.objects;
drop policy if exists clinic_documents_read on storage.objects;
drop policy if exists clinic_documents_upload on storage.objects;
drop policy if exists clinic_documents_cleanup on storage.objects;
drop function if exists odontobrain_private.can_remove_panorama(text);

-- The restrictive policies keep the boundary even if another permissive policy is present.
create policy panoramics_read on storage.objects for select to authenticated using (bucket_id = 'panoramic-exams');
create policy panoramics_upload on storage.objects for insert to authenticated with check (bucket_id = 'panoramic-exams');
create policy panoramics_cleanup on storage.objects for delete to authenticated using (bucket_id = 'panoramic-exams');
create policy clinic_documents_read on storage.objects for select to authenticated using (bucket_id = 'clinic-documents');
create policy clinic_documents_upload on storage.objects for insert to authenticated with check (bucket_id = 'clinic-documents');
create policy clinic_documents_cleanup on storage.objects for delete to authenticated using (bucket_id = 'clinic-documents');

drop policy if exists odontobrain_private_files_read on storage.objects;
create policy odontobrain_private_files_read on storage.objects as restrictive for select to authenticated using (
  case bucket_id when 'panoramic-exams' then odontobrain_private.panorama_access(name, 'read')
    when 'clinic-documents' then odontobrain_private.owns_document_folder(name) else true end
);

drop policy if exists odontobrain_private_files_add on storage.objects;
create policy odontobrain_private_files_add on storage.objects as restrictive for insert to authenticated with check (
  case bucket_id when 'panoramic-exams' then odontobrain_private.panorama_access(name, 'upload')
    when 'clinic-documents' then odontobrain_private.owns_document_folder(name) else true end
);

drop policy if exists odontobrain_private_files_remove on storage.objects;
create policy odontobrain_private_files_remove on storage.objects as restrictive for delete to authenticated using (
  case bucket_id when 'panoramic-exams' then odontobrain_private.panorama_access(name, 'delete')
    when 'clinic-documents' then owner_id::text = (select auth.uid())::text
      and odontobrain_private.is_unlinked_clinic_document(name) else true end
);

drop policy if exists odontobrain_private_files_no_update on storage.objects;
create policy odontobrain_private_files_no_update on storage.objects as restrictive for update to authenticated
  using (bucket_id not in ('panoramic-exams','clinic-documents'))
  with check (bucket_id not in ('panoramic-exams','clinic-documents'));

drop policy if exists odontobrain_private_files_no_anon on storage.objects;
create policy odontobrain_private_files_no_anon on storage.objects as restrictive for all to anon
  using (bucket_id not in ('panoramic-exams','clinic-documents'))
  with check (bucket_id not in ('panoramic-exams','clinic-documents'));

update storage.buckets set public = false where id in ('panoramic-exams','clinic-documents');

create or replace function odontobrain_private.validate_document_references() returns trigger
language plpgsql set search_path = '' as $$
declare files jsonb := new.payload->'importedDocuments';
begin
  if new.area <> 'documents' or files is null then return new; end if;
  if jsonb_typeof(files) <> 'array' then
    raise exception 'Lista de documentos inválida.' using errcode = '23514';
  end if;
  if exists (
    select 1 from jsonb_array_elements(files) file
    where jsonb_typeof(file) <> 'object'
      or (file ? 'path' and not odontobrain_private.is_clinic_object_path(file->>'path',new.clinic_id))
  ) then
    raise exception 'Referência de documento inválida para esta clínica.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_document_references on public.clinic_workspace;
create trigger validate_document_references before insert or update of clinic_id, area, payload on public.clinic_workspace
for each row when (new.area = 'documents') execute function odontobrain_private.validate_document_references();

revoke all on odontobrain_private.clinic_invites from public, anon, authenticated;
revoke execute on function odontobrain_private.validate_document_references() from public, anon, authenticated;