create schema if not exists odontobrain_private;

create type public.plan_tier as enum ('estudante', 'basico', 'pro', 'scale');
create type public.verification_status as enum ('pending', 'verified');
create type public.clinic_role as enum ('owner', 'dentist', 'assistant');
create type public.budget_status as enum ('draft', 'sent', 'approved');
create type public.transaction_type as enum ('income', 'expense');
create type public.whatsapp_connection as enum ('disconnected', 'connected');
create type public.appointment_status as enum ('scheduled', 'confirmed', 'waiting', 'inProgress', 'completed', 'noShow', 'canceled');

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  plan_tier public.plan_tier not null default 'pro',
  verification_status public.verification_status not null default 'pending',
  document_number text not null check (length(btrim(document_number)) between 1 and 55),
  clinic_hour_cost numeric(14,2) not null default 0 check (clinic_hour_cost >= 0),
  workspace_version integer not null default 0,
  created_at timestamptz not null default now()
);
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 1 and 90),
  role public.clinic_role not null,
  email text,
  specialty text,
  room text,
  commission numeric(5,2) not null default 0 check (commission between 0 and 100),
  cro text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (clinic_id, id)
);
create unique index profiles_one_owner on public.profiles(clinic_id) where role = 'owner';

create table public.patients (
  id text not null default gen_random_uuid()::text,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 1 and 100),
  phone text not null default '',
  birth_date date,
  last_cleaning_date date,
  whatsapp_opt_in boolean not null default true,
  notes text not null default '',
  code text not null default '',
  odontogram jsonb not null default '{}',
  created_at timestamptz not null default now(),
  primary key (clinic_id, id),
  check (jsonb_typeof(odontogram) = 'object')
);
create table public.budgets (
  id text not null default gen_random_uuid()::text,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id text not null,
  dentist_id uuid not null,
  title text not null,
  panoramic_image_url text,
  overlays_json jsonb not null default '{}',
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  status public.budget_status not null default 'draft',
  is_academic boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (clinic_id, id),
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id),
  foreign key (clinic_id, dentist_id) references public.profiles(clinic_id, id),
  check (jsonb_typeof(overlays_json) = 'object'),
  check (panoramic_image_url is null or panoramic_image_url like clinic_id::text || '/%')
);
create index budgets_patient_idx on public.budgets(clinic_id, patient_id);
create table public.appointments (
  id text not null default gen_random_uuid()::text,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id text not null,
  dentist_id uuid not null,
  procedure_name text not null,
  procedure_id text not null default '',
  scheduled_at timestamptz not null,
  duration integer not null default 30 check (duration between 1 and 480),
  chair integer not null default 1 check (chair between 1 and 50),
  status public.appointment_status not null default 'scheduled',
  reminder_sent boolean not null default false,
  primary key (clinic_id, id),
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id),
  foreign key (clinic_id, dentist_id) references public.profiles(clinic_id, id)
);
create index appointments_schedule_idx on public.appointments(clinic_id, scheduled_at);
create table public.transactions (
  id text not null default gen_random_uuid()::text,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  type public.transaction_type not null,
  category text not null,
  description text not null,
  amount numeric(14,2) not null check (amount >= 0),
  due_date date not null,
  paid_at timestamptz,
  patient_id text,
  budget_id text,
  details jsonb not null default '{}',
  primary key (clinic_id, id),
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id),
  foreign key (clinic_id, budget_id) references public.budgets(clinic_id, id),
  check (jsonb_typeof(details) = 'object')
);
create index transactions_due_idx on public.transactions(clinic_id, due_date);
create table public.whatsapp_automations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null unique references public.clinics(id) on delete cascade,
  instance_name text not null default '',
  connection_status public.whatsapp_connection not null default 'disconnected',
  enable_6m_recall boolean not null default true,
  enable_holidays boolean not null default true,
  enable_birthday boolean not null default true,
  recall_template text not null default 'Olá, {{paciente}}! Vamos agendar sua revisão?',
  holiday_template text not null default 'Olá, {{paciente}}! A equipe da clínica deseja um ótimo feriado.',
  check (length(instance_name) <= 100 and length(recall_template) <= 2000 and length(holiday_template) <= 2000)
);

-- Separate the additional prototype modules so RLS can filter each one independently.
create table public.clinic_workspace (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  area text not null check (area in ('simulator', 'pricing', 'stock', 'lab', 'documents', 'collaboration', 'cash_exclusions')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  primary key (clinic_id, area)
);
create table odontobrain_private.clinic_invites (
  token uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  role public.clinic_role not null check (role <> 'owner'),
  expires_at timestamptz not null default (now() + interval '48 hours'),
  used_at timestamptz
);
alter table odontobrain_private.clinic_invites enable row level security;

create function odontobrain_private.plan_rank(public.plan_tier) returns integer
language sql immutable set search_path = '' as $$
  select case $1 when 'estudante' then 0 when 'basico' then 1 when 'pro' then 2 when 'scale' then 3 end
$$;

create function odontobrain_private.is_member(target uuid, minimum integer, mode text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.clinics c on c.id = p.clinic_id
    where p.id = (select auth.uid()) and p.active and p.clinic_id = target
      and odontobrain_private.plan_rank(c.plan_tier) >= minimum
      and (mode = 'any' or mode = 'owner' and p.role = 'owner'
        or mode = 'clinical' and p.role in ('owner', 'dentist'))
  );
$$;

create function odontobrain_private.can_read_workspace(target uuid, area text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case area
    when 'simulator' then odontobrain_private.is_member(target, 0, 'clinical')
    when 'collaboration' then odontobrain_private.is_member(target, 2, 'any')
    when 'stock' then odontobrain_private.is_member(target, 2, 'any')
    when 'lab' then odontobrain_private.is_member(target, 2, 'clinical')
    when 'pricing' then odontobrain_private.is_member(target, 1, 'clinical')
    when 'documents' then odontobrain_private.is_member(target, 1, 'clinical')
    when 'cash_exclusions' then odontobrain_private.is_member(target, 1, 'clinical')
    else false end;
$$;

alter table public.clinics enable row level security;
alter table public.profiles enable row level security;
alter table public.patients enable row level security;
alter table public.budgets enable row level security;
alter table public.appointments enable row level security;
alter table public.transactions enable row level security;
alter table public.whatsapp_automations enable row level security;
alter table public.clinic_workspace enable row level security;

create policy clinics_read on public.clinics for select to authenticated using (odontobrain_private.is_member(id, 0, 'any'));
create policy profiles_read on public.profiles for select to authenticated using (odontobrain_private.is_member(clinic_id, 0, 'any'));
create policy patients_read on public.patients for select to authenticated using (odontobrain_private.is_member(clinic_id, 0, 'clinical'));
create policy budgets_read on public.budgets for select to authenticated using (
  odontobrain_private.is_member(clinic_id, case when is_academic then 0 else 1 end, 'clinical')
);
create policy appointments_read on public.appointments for select to authenticated using (odontobrain_private.is_member(clinic_id, 0, 'clinical'));
create policy transactions_read on public.transactions for select to authenticated using (
  odontobrain_private.is_member(clinic_id, case when category = 'insurance' then 2 else 1 end, 'clinical')
);
create policy whatsapp_read on public.whatsapp_automations for select to authenticated using (odontobrain_private.is_member(clinic_id, 2, 'clinical'));
create policy whatsapp_edit on public.whatsapp_automations for update to authenticated
  using (odontobrain_private.is_member(clinic_id, 2, 'owner')) with check (odontobrain_private.is_member(clinic_id, 2, 'owner'));
create policy workspace_read on public.clinic_workspace for select to authenticated using (odontobrain_private.can_read_workspace(clinic_id, area));

-- Writes to the clinical tables run through the versioned, atomic RPC below.
revoke all on public.clinics, public.profiles, public.patients, public.budgets, public.appointments,
  public.transactions, public.whatsapp_automations, public.clinic_workspace from public, anon, authenticated;
grant select on public.clinics, public.profiles, public.patients, public.budgets, public.appointments,
  public.transactions, public.whatsapp_automations, public.clinic_workspace to authenticated;
grant update (instance_name, enable_6m_recall, enable_holidays, enable_birthday, recall_template, holiday_template)
  on public.whatsapp_automations to authenticated;
grant usage on schema odontobrain_private to authenticated;
revoke execute on function odontobrain_private.plan_rank(public.plan_tier), odontobrain_private.is_member(uuid, integer, text),
  odontobrain_private.can_read_workspace(uuid, text) from public, anon, authenticated;
grant execute on function odontobrain_private.is_member(uuid, integer, text), odontobrain_private.can_read_workspace(uuid, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('panoramic-exams', 'panoramic-exams', false, 6291456, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy panoramics_read on storage.objects for select to authenticated using (
  bucket_id = 'panoramic-exams' and (storage.foldername(name))[1] in (
    select p.clinic_id::text from public.profiles p where p.id = (select auth.uid()) and p.active and p.role <> 'assistant'
  )
);
create policy panoramics_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'panoramic-exams' and (storage.foldername(name))[1] in (
    select p.clinic_id::text from public.profiles p where p.id = (select auth.uid()) and p.active and p.role <> 'assistant'
  )
);
create function odontobrain_private.can_remove_panorama(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.active and p.role <> 'assistant'
      and split_part(object_name, '/', 1) = p.clinic_id::text
      and not exists (select 1 from public.budgets b where b.clinic_id = p.clinic_id and b.panoramic_image_url = object_name)
  );
$$;
revoke execute on function odontobrain_private.can_remove_panorama(text) from public, anon, authenticated;
grant execute on function odontobrain_private.can_remove_panorama(text) to authenticated;
create policy panoramics_cleanup on storage.objects for delete to authenticated using (
  bucket_id = 'panoramic-exams' and odontobrain_private.can_remove_panorama(name)
);

create function public.create_clinic_invite(invited_role public.clinic_role)
returns uuid language plpgsql security definer set search_path = '' as $$
declare tenant uuid; tier public.plan_tier; invite uuid;
begin
  select p.clinic_id, c.plan_tier into tenant, tier
  from public.profiles p join public.clinics c on c.id = p.clinic_id
  where p.id = auth.uid() and p.role = 'owner' and p.active for update of c;
  if tenant is null or invited_role is null or invited_role = 'owner' or odontobrain_private.plan_rank(tier) < 2
    or (invited_role = 'dentist' and tier <> 'scale') then
    raise exception 'Convite indisponível para este plano ou perfil.' using errcode = '42501';
  end if;
  if tier = 'pro' and (select count(*) from public.profiles where clinic_id = tenant and role = 'assistant' and active) >= 2 then
    raise exception 'O plano Pro permite até dois auxiliares ativos.' using errcode = '23514';
  end if;
  insert into odontobrain_private.clinic_invites(clinic_id, role) values (tenant, invited_role) returning token into invite;
  return invite;
end;
$$;

create function odontobrain_private.provision_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  details jsonb := coalesce(new.raw_user_meta_data, '{}');
  tenant uuid;
  tier public.plan_tier;
  invite odontobrain_private.clinic_invites%rowtype;
  invited_token text := nullif(details->>'invite_token', '');
  person text := left(btrim(coalesce(details->>'full_name','')), 90);
  document text := left(btrim(coalesce(details->>'document_number','')), 55);
begin
  if details->>'odontobrain_signup' is distinct from 'true' then return new; end if;
  if invited_token is not null then
    select * into invite from odontobrain_private.clinic_invites where token = invited_token::uuid and used_at is null and expires_at > now() for update;
    if not found then raise exception 'Convite inválido ou expirado.'; end if;
    select plan_tier into tier from public.clinics where id = invite.clinic_id for update;
    if odontobrain_private.plan_rank(tier) < 2 or (invite.role = 'dentist' and tier <> 'scale') or
      (tier = 'pro' and (select count(*) from public.profiles where clinic_id = invite.clinic_id and role = 'assistant' and active) >= 2) then
      raise exception 'Convite indisponível para o plano atual.';
    end if;
    insert into public.profiles(id, clinic_id, full_name, role, email, cro)
    values(new.id, invite.clinic_id, person, invite.role, new.email, nullif(document,''));
    update odontobrain_private.clinic_invites set used_at = now() where token = invite.token;
  else
    tier := case when details->>'plan_tier' in ('estudante','basico','pro','scale')
      then (details->>'plan_tier')::public.plan_tier else 'pro'::public.plan_tier end;
    insert into public.clinics(name, plan_tier, document_number)
    values(left(btrim(coalesce(details->>'clinic_name','')),100), tier, document) returning id into tenant;
    insert into public.profiles(id, clinic_id, full_name, role, email, cro)
    values(new.id, tenant, person, 'owner', new.email, case when tier <> 'estudante' then document end);
    insert into public.whatsapp_automations(clinic_id) values (tenant);
  end if;
  return new;
end;
$$;
create trigger odontobrain_provision_auth_user
after insert on auth.users for each row execute function odontobrain_private.provision_auth_user();

create function public.edit_clinic_member(member_id uuid, display_name text, specialty_name text, room_name text, share numeric, deactivate boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare tenant uuid; member_role public.clinic_role;
begin
  select clinic_id into tenant from public.profiles where id = auth.uid() and role = 'owner' and active;
  if tenant is null or not odontobrain_private.is_member(tenant, 2, 'owner') then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  perform 1 from public.clinics where id = tenant for update;
  select role into member_role from public.profiles where id = member_id and clinic_id = tenant and active;
  if not found or (deactivate and member_role = 'owner') then raise exception 'Membro inválido.' using errcode = '42501'; end if;
  if deactivate then
    update public.profiles set active = false where id = member_id and clinic_id = tenant;
  else
    update public.profiles set full_name = left(btrim(display_name), 90), specialty = left(btrim(specialty_name), 100),
      room = left(btrim(room_name), 80), commission = case when member_role = 'assistant' then 0 else share end
    where id = member_id and clinic_id = tenant;
  end if;
  update public.clinics set workspace_version = workspace_version + 1 where id = tenant;
end;
$$;

create function public.save_clinic_workspace(expected_version integer, patch jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  tenant uuid;
  tier public.plan_tier;
  actor public.clinic_role;
  revision integer;
  key text;
  value jsonb;
  item jsonb;
  row_id text;
begin
  select p.clinic_id, p.role, c.plan_tier, c.workspace_version into tenant, actor, tier, revision
  from public.profiles p join public.clinics c on c.id = p.clinic_id
  where p.id = auth.uid() and p.active for update of c;
  if tenant is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if revision is distinct from expected_version then
    raise exception 'A clínica foi atualizada em outra sessão. Tente novamente.' using errcode = '40001';
  end if;

  for key, value in select * from jsonb_each(patch) loop
    if key = 'clinic' then
      if actor <> 'owner' or odontobrain_private.plan_rank(tier) < 2 then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
      update public.clinics set name = value->>'name' where id = tenant;
      continue;
    end if;

    if key in ('simulator','pricing','stock','lab','documents','collaboration','cash_exclusions') then
      if not odontobrain_private.can_read_workspace(tenant, key) then raise exception 'Recurso indisponível no plano ou perfil.' using errcode = '42501'; end if;
      if key = 'simulator' and tier = 'estudante' and jsonb_typeof(value->'pricing') = 'object' then
        value := jsonb_set(value, '{pricing}', (value->'pricing') - 'rates' - 'discountRate');
      end if;
      insert into public.clinic_workspace(clinic_id, area, payload) values (tenant, key, value)
        on conflict (clinic_id, area) do update set payload = excluded.payload;
      if key = 'simulator' then
        update public.clinics set clinic_hour_cost = coalesce((value->>'hourCost')::numeric, 0) where id = tenant;
      end if;
      continue;
    end if;

    if actor = 'assistant' or key not in ('patients', 'budgets', 'appointments', 'transactions')
      or (key = 'transactions' and odontobrain_private.plan_rank(tier) < 1) then
      raise exception 'Recurso indisponível no plano ou perfil.' using errcode = '42501';
    end if;

    for item in select * from jsonb_array_elements(coalesce(value->'upsert', '[]')) loop
      if key = 'patients' then
        insert into public.patients(clinic_id,id,full_name,phone,birth_date,last_cleaning_date,whatsapp_opt_in,notes,code,odontogram)
        values(tenant,item->>'id',item->>'full_name',item->>'phone',(item->>'birth_date')::date,(item->>'last_cleaning_date')::date,
          (item->>'whatsapp_opt_in')::boolean,item->>'notes',item->>'code',item->'odontogram')
        on conflict (clinic_id,id) do update set
          full_name=excluded.full_name,phone=excluded.phone,birth_date=excluded.birth_date,last_cleaning_date=excluded.last_cleaning_date,
          whatsapp_opt_in=excluded.whatsapp_opt_in,notes=excluded.notes,code=excluded.code,odontogram=excluded.odontogram;
      elsif key = 'budgets' then
        if tier = 'estudante' and (item->>'status' <> 'draft' or exists (
          select 1 from public.budgets b where b.clinic_id = tenant and b.id = (item->>'id') and not b.is_academic
        )) then raise exception 'Orçamento comercial exige plano profissional.' using errcode = '42501'; end if;
        insert into public.budgets(clinic_id,id,patient_id,dentist_id,title,panoramic_image_url,overlays_json,total_amount,status,is_academic)
        values(tenant,item->>'id',item->>'patient_id',(item->>'dentist_id')::uuid,item->>'title',item->>'panoramic_image_url',
          item->'overlays_json',(item->>'total_amount')::numeric,(item->>'status')::public.budget_status,tier = 'estudante')
        on conflict (clinic_id,id) do update set
          patient_id=excluded.patient_id,dentist_id=excluded.dentist_id,title=excluded.title,panoramic_image_url=excluded.panoramic_image_url,
          overlays_json=excluded.overlays_json,total_amount=excluded.total_amount,status=excluded.status,is_academic=excluded.is_academic;
      elsif key = 'appointments' then
        insert into public.appointments(clinic_id,id,patient_id,dentist_id,procedure_name,procedure_id,scheduled_at,duration,chair,status)
        values(tenant,item->>'id',item->>'patient_id',(item->>'dentist_id')::uuid,item->>'procedure_name',item->>'procedure_id',
          (item->>'scheduled_at')::timestamptz,(item->>'duration')::integer,(item->>'chair')::integer,(item->>'status')::public.appointment_status)
        on conflict (clinic_id,id) do update set
          patient_id=excluded.patient_id,dentist_id=excluded.dentist_id,procedure_name=excluded.procedure_name,procedure_id=excluded.procedure_id,
          scheduled_at=excluded.scheduled_at,duration=excluded.duration,chair=excluded.chair,status=excluded.status;
      else
        if odontobrain_private.plan_rank(tier) < 2 and (item->>'category' = 'insurance' or exists (
          select 1 from public.transactions t where t.clinic_id = tenant and t.id = (item->>'id') and t.category = 'insurance'
        )) then raise exception 'Convênios exigem o plano Pro.' using errcode = '42501'; end if;
        insert into public.transactions(clinic_id,id,type,category,description,amount,due_date,paid_at,details,patient_id,budget_id)
        values(tenant,item->>'id',(item->>'type')::public.transaction_type,item->>'category',item->>'description',
          (item->>'amount')::numeric,(item->>'due_date')::date,(item->>'paid_at')::timestamptz,item->'details',item->>'patient_id',item->>'budget_id')
        on conflict (clinic_id,id) do update set
          type=excluded.type,category=excluded.category,description=excluded.description,amount=excluded.amount,
          due_date=excluded.due_date,paid_at=excluded.paid_at,details=excluded.details,patient_id=excluded.patient_id,budget_id=excluded.budget_id;
      end if;
    end loop;

    if key = 'transactions' then
      for row_id in select * from jsonb_array_elements_text(coalesce(value->'remove', '[]')) loop
        delete from public.transactions where clinic_id = tenant and id = row_id
          and (category <> 'insurance' or odontobrain_private.plan_rank(tier) >= 2);
      end loop;
    end if;
  end loop;
  update public.clinics set workspace_version = workspace_version + 1 where id = tenant returning workspace_version into revision;
  return revision;
end;
$$;

revoke execute on function odontobrain_private.provision_auth_user() from public, anon, authenticated;
revoke execute on function public.create_clinic_invite(public.clinic_role),
  public.edit_clinic_member(uuid,text,text,text,numeric,boolean), public.save_clinic_workspace(integer,jsonb) from public, anon, authenticated;
grant execute on function public.create_clinic_invite(public.clinic_role),
  public.edit_clinic_member(uuid,text,text,text,numeric,boolean), public.save_clinic_workspace(integer,jsonb) to authenticated;

create function public.odontobrain_schema_ready() returns boolean
language sql stable set search_path = '' as $$ select true $$;
revoke execute on function public.odontobrain_schema_ready() from public;
grant execute on function public.odontobrain_schema_ready() to anon, authenticated;
