create function odontobrain_private.standard_fixed_costs() returns jsonb
language sql immutable set search_path = '' as $$
  select $costs$[
    {"id":"standard-team-1","name":"Pró-labore","amount":0,"category":"team"},
    {"id":"standard-team-2","name":"Salários Funcionários / Condução / Alimentação / Cesta Básica","amount":0,"category":"team"},
    {"id":"standard-team-3","name":"Exames Admissional / Demissional","amount":0,"category":"team"},
    {"id":"standard-team-4","name":"Provisionamento férias e 13º","amount":0,"category":"team"},
    {"id":"standard-team-5","name":"Rescisões","amount":0,"category":"team"},
    {"id":"standard-team-6","name":"GPS","amount":0,"category":"team"},
    {"id":"standard-team-7","name":"FGTS","amount":0,"category":"team"},
    {"id":"standard-team-8","name":"Prime / Select","amount":0,"category":"team"},
    {"id":"standard-team-9","name":"Sindicatos","amount":0,"category":"team"},
    {"id":"standard-team-10","name":"Uniforme","amount":0,"category":"team"},
    {"id":"standard-structure-1","name":"Aluguel / IPTU / Condomínio","amount":0,"category":"structure"},
    {"id":"standard-structure-2","name":"Energia / Água","amount":0,"category":"structure"},
    {"id":"standard-structure-3","name":"Telefonia / Internet","amount":0,"category":"structure"},
    {"id":"standard-structure-4","name":"Segurança / Alarme","amount":0,"category":"structure"},
    {"id":"standard-structure-5","name":"Dedetização","amount":0,"category":"structure"},
    {"id":"standard-maintenance-1","name":"Manutenções: Computadores (CPU) / Equipamentos Odontológicos / Geral","amount":0,"category":"maintenance"},
    {"id":"standard-maintenance-2","name":"Material Higiene / Limpeza","amount":0,"category":"maintenance"},
    {"id":"standard-maintenance-3","name":"Brindes / Kit Higiene","amount":0,"category":"maintenance"},
    {"id":"standard-maintenance-4","name":"Café e açúcar (comes e bebes)","amount":0,"category":"maintenance"},
    {"id":"standard-maintenance-5","name":"Dental","amount":0,"category":"maintenance"},
    {"id":"standard-administration-1","name":"Contabilidade","amount":0,"category":"administration"},
    {"id":"standard-administration-2","name":"Taxas: Licença / Lixo séptico / Publicidade","amount":0,"category":"administration"},
    {"id":"standard-administration-3","name":"Assistência Jurídica","amount":0,"category":"administration"},
    {"id":"standard-administration-4","name":"CRO","amount":0,"category":"administration"},
    {"id":"standard-administration-5","name":"Encargos bancários","amount":0,"category":"administration"},
    {"id":"standard-administration-6","name":"Software","amount":0,"category":"administration"},
    {"id":"standard-administration-7","name":"Gráfica","amount":0,"category":"administration"},
    {"id":"standard-administration-8","name":"Site (domínio / hospedagem)","amount":0,"category":"administration"},
    {"id":"standard-administration-9","name":"Marketing (empresa + patrocínio)","amount":0,"category":"administration"},
    {"id":"standard-administration-10","name":"Material escritório","amount":0,"category":"administration"},
    {"id":"standard-administration-11","name":"Correios","amount":0,"category":"administration"},
    {"id":"standard-administration-12","name":"Motoboy","amount":0,"category":"administration"},
    {"id":"standard-administration-13","name":"Fundo de reserva","amount":0,"category":"administration"},
    {"id":"standard-administration-14","name":"Fundo de melhorias","amount":0,"category":"administration"},
    {"id":"standard-administration-15","name":"Outros","amount":0,"category":"administration"}
  ]$costs$::jsonb;
$$;

insert into public.clinic_workspace (clinic_id, area, payload)
select id, 'simulator', jsonb_build_object('fixedCosts', odontobrain_private.standard_fixed_costs()) from public.clinics
on conflict (clinic_id, area) do update
set payload = jsonb_set(public.clinic_workspace.payload, '{fixedCosts}', odontobrain_private.standard_fixed_costs())
where public.clinic_workspace.payload->'fixedCosts' is null or public.clinic_workspace.payload->'fixedCosts' = '[]'::jsonb;


alter table public.profiles add column permissions jsonb not null default '{}'::jsonb
  check (jsonb_typeof(permissions) = 'object');

create function odontobrain_private.staff_modules() returns text[]
language sql immutable set search_path = '' as $$
  select array['agenda','patients','studio','receivables','cash','whatsapp','stock','laboratory','communication','documents'];
$$;

create function odontobrain_private.member_can(target uuid, feature text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.clinics c on c.id = p.clinic_id
    where p.id = (select auth.uid()) and p.active and p.clinic_id = target
      and odontobrain_private.plan_rank(c.plan_tier) >= case
        when feature in ('agenda','patients','studio','simulator') then 0
        when feature in ('pricing','commercial','receivables','cash','documents') then 1
        when feature in ('whatsapp','stock','laboratory','communication','insurance') then 2
        else 4 end
      and (p.role in ('owner','dentist') or (
        feature = any(odontobrain_private.staff_modules()) and coalesce(
          (p.permissions->>feature)::boolean,
          case when p.role = 'secretary' then feature in ('agenda','patients','studio','receivables','cash','whatsapp','communication')
            else feature in ('agenda','stock','laboratory','communication') end
        )
      ))
  );
$$;

create or replace function odontobrain_private.can_read_workspace(target uuid, area text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when area = 'simulator' then odontobrain_private.member_can(target, 'simulator')
    when area = 'pricing' then odontobrain_private.member_can(target, 'pricing')
    when area = 'stock' then odontobrain_private.member_can(target, 'stock')
    when area = 'lab' then odontobrain_private.member_can(target, 'laboratory')
    when area = 'documents' then odontobrain_private.member_can(target, 'documents')
    when area = 'cash_exclusions' then odontobrain_private.member_can(target, 'cash')
    else false end;
$$;

create function odontobrain_private.transaction_feature(category text) returns text
language sql immutable set search_path = '' as $$
  select case when category = 'insurance' then 'insurance'
    when category = 'receivable' then 'receivables'
    when category like 'cash:%' then 'cash' end;
$$;

revoke execute on function odontobrain_private.member_can(uuid,text), odontobrain_private.transaction_feature(text) from public, anon;
grant execute on function odontobrain_private.member_can(uuid,text), odontobrain_private.transaction_feature(text) to authenticated;

alter policy patients_read on public.patients using (odontobrain_private.member_can(clinic_id,'patients'));
alter policy appointments_read on public.appointments using (odontobrain_private.member_can(clinic_id,'agenda'));
alter policy budgets_read on public.budgets using (
  odontobrain_private.member_can(clinic_id,'studio')
  and (is_academic or odontobrain_private.is_member(clinic_id,1,'any'))
);
alter policy transactions_read on public.transactions using (
  odontobrain_private.member_can(clinic_id, odontobrain_private.transaction_feature(category))
);
alter policy whatsapp_read on public.whatsapp_automations using (odontobrain_private.member_can(clinic_id,'whatsapp'));
alter policy whatsapp_edit on public.whatsapp_automations
  using (odontobrain_private.member_can(clinic_id,'whatsapp'))
  with check (odontobrain_private.member_can(clinic_id,'whatsapp'));
alter policy panoramics_read on storage.objects using (
  bucket_id = 'panoramic-exams' and exists (
    select 1 from public.profiles p where p.id = (select auth.uid())
      and p.clinic_id::text = split_part(name, '/', 1)
      and odontobrain_private.member_can(p.clinic_id,'studio')
  )
);

create function odontobrain_private.chat_address(actor public.clinic_role, actor_id uuid) returns text
language sql immutable set search_path = '' as $$
  select (case when actor in ('owner','dentist') then 'doctor' else actor::text end) || ':' || actor_id::text;
$$;

create function public.read_clinic_collaboration() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'clinicMessages', coalesce((
      select jsonb_agg(m) from jsonb_array_elements(coalesce(w.payload->'clinicMessages','[]')) as m
      where m->>'sender' = actor.address or m->>'recipient' = actor.address
    ), '[]'),
    'receptionAlerts', coalesce((
      select jsonb_agg(a) from jsonb_array_elements(coalesce(w.payload->'receptionAlerts','[]')) as a
      where a->>'sender' = actor.address or actor.address = 'doctor:' || (a->>'doctorId')
    ), '[]')
  )
  from public.profiles p
  cross join lateral (select odontobrain_private.chat_address(p.role, p.id) as address) actor
  left join public.clinic_workspace w on w.clinic_id = p.clinic_id and w.area = 'collaboration'
  where p.id = (select auth.uid()) and p.active and odontobrain_private.member_can(p.clinic_id,'communication');
$$;

create function odontobrain_private.update_collaboration(tenant uuid, actor public.clinic_role, changes jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  own_address text := odontobrain_private.chat_address(actor, auth.uid());
  saved jsonb;
  messages jsonb;
  alerts jsonb;
  item jsonb;
  old_item jsonb;
  item_index integer;
begin
  if not odontobrain_private.member_can(tenant,'communication') then
    raise exception 'Comunicação indisponível.' using errcode = '42501';
  end if;
  select payload into saved from public.clinic_workspace where clinic_id = tenant and area = 'collaboration';
  messages := coalesce(saved->'clinicMessages','[]');
  alerts := coalesce(saved->'receptionAlerts','[]');

  for item in select * from jsonb_array_elements(coalesce(changes->'clinicMessages','[]')) loop
    select m.value, (m.ordinality - 1)::integer into old_item, item_index
    from jsonb_array_elements(messages) with ordinality m where m.value->>'id' = item->>'id';
    if found then
      if old_item->>'recipient' is distinct from own_address then
        raise exception 'Acesso restrito ? mensagem.' using errcode = '42501';
      end if;
      messages := jsonb_set(messages,array[item_index::text,'read'],'true');
    else
      if item->>'sender' is distinct from own_address or item->>'recipient' = own_address
        or coalesce(item->>'id','') !~ '^[a-f0-9]{32}$' or coalesce(length(btrim(item->>'text')),0) not between 1 and 500
        or not exists (
          select 1 from public.profiles p where p.clinic_id = tenant and p.active
          and odontobrain_private.chat_address(p.role,p.id) = item->>'recipient'
        ) then raise exception 'Mensagem ou destinatário inválido.' using errcode = '42501'; end if;
      messages := messages || jsonb_build_array(jsonb_build_object(
        'id',item->>'id','sender',own_address,'recipient',item->>'recipient','text',btrim(item->>'text'),'sentAt',now()
      ));
    end if;
  end loop;

  for item in select * from jsonb_array_elements(coalesce(changes->'receptionAlerts','[]')) loop
    select a.value, (a.ordinality - 1)::integer into old_item, item_index
    from jsonb_array_elements(alerts) with ordinality a where a.value->>'id' = item->>'id';
    if found then
      if ('doctor:' || (old_item->>'doctorId')) is distinct from own_address then
        raise exception 'Acesso restrito ao aviso.' using errcode = '42501';
      end if;
      alerts := jsonb_set(alerts,array[item_index::text,'acknowledged'],'true');
    else
      if actor = 'assistant' or not odontobrain_private.member_can(tenant,'agenda')
        or item->>'sender' is distinct from own_address
        or coalesce(item->>'id','') !~ '^[a-f0-9]{32}$'
        or not exists (select 1 from public.appointments a where a.clinic_id = tenant and a.id = item->>'appointmentId' and a.status = 'waiting')
        or not exists (select 1 from public.profiles p where p.clinic_id = tenant and p.id::text = item->>'doctorId'
          and p.active and p.role in ('owner','dentist'))
      then raise exception 'Aviso de recepção inválido.' using errcode = '42501'; end if;
      select coalesce(jsonb_agg(a),'[]') into alerts from jsonb_array_elements(alerts) a
        where a->>'appointmentId' is distinct from item->>'appointmentId';
      alerts := alerts || jsonb_build_array(jsonb_build_object(
        'id',item->>'id','sender',own_address,'doctorId',item->>'doctorId','appointmentId',item->>'appointmentId','sentAt',now()
      ));
    end if;
  end loop;

  insert into public.clinic_workspace(clinic_id,area,payload)
  values (tenant,'collaboration',jsonb_build_object('clinicMessages',messages,'receptionAlerts',alerts))
  on conflict (clinic_id,area) do update set payload = excluded.payload;
end;
$$;

revoke execute on function public.read_clinic_collaboration() from public, anon;
grant execute on function public.read_clinic_collaboration() to authenticated;
revoke execute on function odontobrain_private.update_collaboration(uuid,public.clinic_role,jsonb) from public, anon, authenticated;
create or replace function public.create_clinic_invite(invited_role public.clinic_role)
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
  if tier = 'pro' and (select count(*) from public.profiles where clinic_id = tenant and role in ('assistant','secretary') and active) >= 2 then
    raise exception 'O plano Pro permite até dois auxiliares ativos.' using errcode = '23514';
  end if;
  insert into odontobrain_private.clinic_invites(clinic_id, role) values (tenant, invited_role) returning token into invite;
  return invite;
end;
$$;

create or replace function odontobrain_private.provision_auth_user()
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
      (tier = 'pro' and (select count(*) from public.profiles where clinic_id = invite.clinic_id and role in ('assistant','secretary') and active) >= 2) then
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
    insert into public.clinic_workspace(clinic_id,area,payload)
    values (tenant,'simulator',jsonb_build_object('fixedCosts',odontobrain_private.standard_fixed_costs()));
    insert into public.whatsapp_automations(clinic_id) values (tenant);
  end if;
  return new;
end;
$$;

drop function public.edit_clinic_member(uuid,text,text,text,numeric,boolean);
create function public.edit_clinic_member(member_id uuid, display_name text, specialty_name text, room_name text, share numeric, deactivate boolean default false, access_patch jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare tenant uuid; member_role public.clinic_role;
begin
  select clinic_id into tenant from public.profiles where id = auth.uid() and role = 'owner' and active;
  if tenant is null or not odontobrain_private.is_member(tenant, 2, 'owner') then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  perform 1 from public.clinics where id = tenant for update;
  select role into member_role from public.profiles where id = member_id and clinic_id = tenant and active;
  if not found or (deactivate and member_role = 'owner') then raise exception 'Membro inválido.' using errcode = '42501'; end if;
  if access_patch is not null then
    if member_role not in ('assistant','secretary') or jsonb_typeof(access_patch) <> 'object' or exists (
      select 1 from jsonb_each(access_patch) entry where jsonb_typeof(entry.value) <> 'boolean'
        or not (entry.key = any(odontobrain_private.staff_modules()))
    ) then raise exception 'Permissões inválidas.' using errcode = '42501'; end if;
  end if;
  if deactivate then
    update public.profiles set active = false where id = member_id and clinic_id = tenant;
  else
    update public.profiles set full_name = left(btrim(display_name), 90), specialty = left(btrim(specialty_name), 100),
      room = left(btrim(room_name), 80), commission = case when member_role in ('assistant','secretary') then 0 else share end,
      permissions = profiles.permissions || coalesce(access_patch,'{}')
    where id = member_id and clinic_id = tenant;
  end if;
  update public.clinics set workspace_version = workspace_version + 1 where id = tenant;
end;
$$;

revoke execute on function public.edit_clinic_member(uuid,text,text,text,numeric,boolean,jsonb) from public, anon;
grant execute on function public.edit_clinic_member(uuid,text,text,text,numeric,boolean,jsonb) to authenticated;

create or replace function public.save_clinic_workspace(expected_version integer, patch jsonb)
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
  existing_transaction public.transactions%rowtype;
begin
  select p.clinic_id, p.role, c.plan_tier, c.workspace_version into tenant, actor, tier, revision
  from public.profiles p join public.clinics c on c.id = p.clinic_id
  where p.id = auth.uid() and p.active for update of c;
  if tenant is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if revision is distinct from expected_version then
    raise exception 'A clínica foi atualizada em outra sessão. Tente novamente.' using errcode = '40001';
  end if;

  for key, value in select pair.key,pair.value from jsonb_each(patch) pair order by (pair.key = 'collaboration'), pair.key loop
    if key = 'clinic' then
      if actor <> 'owner' or odontobrain_private.plan_rank(tier) < 2 then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
      update public.clinics set name = value->>'name' where id = tenant;
      continue;
    end if;

    if key = 'collaboration' then
      perform odontobrain_private.update_collaboration(tenant,actor,value);
      continue;
    end if;

    if key in ('simulator','pricing','stock','lab','documents','cash_exclusions') then
      if actor in ('assistant','secretary') and key = 'cash_exclusions' then
        raise exception 'Acesso restrito ao ajuste de caixa.' using errcode = '42501';
      end if;
      if key = 'simulator' and (value->'fixedCosts' is null or value->'fixedCosts' = '[]'::jsonb) then
        value := jsonb_set(value,'{fixedCosts}',odontobrain_private.standard_fixed_costs());
      end if;
      if not odontobrain_private.can_read_workspace(tenant, key) then raise exception 'Recurso indisponível no plano ou perfil.' using errcode = '42501'; end if;
      if key = 'simulator' and tier = 'estudante' and jsonb_typeof(value->'pricing') = 'object' then
        value := jsonb_set(value, '{pricing}', (value->'pricing') - 'rates' - 'discountRate' - 'targetMargin');
      end if;
      insert into public.clinic_workspace(clinic_id, area, payload) values (tenant, key, value)
        on conflict (clinic_id, area) do update set payload = excluded.payload;
      if key = 'simulator' then
        update public.clinics set clinic_hour_cost = coalesce((value->>'hourCost')::numeric, 0) where id = tenant;
      end if;
      continue;
    end if;

    if not (case key
      when 'patients' then odontobrain_private.member_can(tenant,'patients')
      when 'budgets' then odontobrain_private.member_can(tenant,'studio')
      when 'appointments' then actor <> 'assistant' and odontobrain_private.member_can(tenant,'agenda')
      when 'transactions' then odontobrain_private.member_can(tenant,'receivables') or odontobrain_private.member_can(tenant,'cash') or odontobrain_private.member_can(tenant,'insurance')
      else false end)
    then raise exception 'Recurso indisponível no plano ou perfil.' using errcode = '42501'; end if;

    for item in select * from jsonb_array_elements(coalesce(value->'upsert', '[]')) loop
      if key = 'patients' then
        insert into public.patients(clinic_id,id,full_name,phone,birth_date,last_cleaning_date,whatsapp_opt_in,notes,code)
        values(tenant,item->>'id',item->>'full_name',item->>'phone',(item->>'birth_date')::date,(item->>'last_cleaning_date')::date,
          (item->>'whatsapp_opt_in')::boolean,item->>'notes',item->>'code')
        on conflict (clinic_id,id) do update set
          full_name=excluded.full_name,phone=excluded.phone,birth_date=excluded.birth_date,last_cleaning_date=excluded.last_cleaning_date,
          whatsapp_opt_in=excluded.whatsapp_opt_in,notes=excluded.notes,code=excluded.code;
      elsif key = 'budgets' then
        if actor in ('assistant','secretary') and (
          (item->>'status') is distinct from 'draft' or (item->>'total_amount')::numeric is distinct from 0::numeric
          or item->>'panoramic_image_url' is not null or item#>'{overlays_json,items}' is distinct from '[]'::jsonb
          or exists (select 1 from public.budgets b where b.clinic_id = tenant and b.id = item->>'id')
        ) then raise exception 'O perfil pode iniciar um orçamento vazio.' using errcode = '42501'; end if;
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
        select * into existing_transaction from public.transactions t where t.clinic_id = tenant and t.id = item->>'id';
        if not odontobrain_private.member_can(tenant, odontobrain_private.transaction_feature(item->>'category'))
          or (existing_transaction.id is not null and not odontobrain_private.member_can(tenant, odontobrain_private.transaction_feature(existing_transaction.category)))
        then raise exception 'Acesso restrito ao lançamento.' using errcode = '42501'; end if;
        if actor in ('assistant','secretary') and item->>'category' = 'receivable' then
          if existing_transaction.id is null or existing_transaction.category <> 'receivable' or existing_transaction.paid_at is not null
            or (item->>'paid_at') is null or existing_transaction.amount is distinct from (item->>'amount')::numeric
            or existing_transaction.due_date is distinct from (item->>'due_date')::date
            or existing_transaction.patient_id is distinct from (item->>'patient_id')
            or existing_transaction.budget_id is distinct from (item->>'budget_id')
            or existing_transaction.description is distinct from (item->>'description')
            or (item->>'type') is distinct from 'income'
          then raise exception 'O perfil só pode dar baixa em uma parcela em aberto.' using errcode = '42501'; end if;
        elsif actor in ('assistant','secretary') and existing_transaction.id is not null then
          raise exception 'O perfil só pode criar lançamentos no caixa.' using errcode = '42501';
        end if;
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
        if actor in ('assistant','secretary') then raise exception 'O perfil não pode excluir lançamentos.' using errcode = '42501'; end if;
        delete from public.transactions where clinic_id = tenant and id = row_id
          and odontobrain_private.member_can(tenant, odontobrain_private.transaction_feature(category));
      end loop;
    end if;
  end loop;
  update public.clinics set workspace_version = workspace_version + 1 where id = tenant returning workspace_version into revision;
  return revision;
end;
$$;


create function public.read_agenda_patients()
returns table(id text, full_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name
  from public.patients p
  where odontobrain_private.member_can(p.clinic_id, 'agenda')
    and exists (
      select 1 from public.appointments a where a.clinic_id = p.clinic_id and a.patient_id = p.id
    )
  order by p.id;
$$;

revoke execute on function public.read_agenda_patients() from public, anon;
grant execute on function public.read_agenda_patients() to authenticated;
