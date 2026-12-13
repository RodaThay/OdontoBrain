create function odontobrain_private.enqueue_whatsapp(tenant uuid, simulate boolean, instance text)
returns table(patient_name text, category text, scheduled_for timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  settings public.whatsapp_automations%rowtype;
  business_day date := (now() at time zone 'America/Sao_Paulo')::date;
  holiday text;
  item record;
  variants jsonb;
  fallback text;
  previous_template text;
  picked text;
  last_variants jsonb := '{}';
  clinic_name text;
  moment timestamptz;
  gap interval;
  rendered text;
begin
  if simulate is null then raise exception 'Modo inválido.' using errcode = '22023'; end if;
  if simulate then
    select * into settings from public.whatsapp_automations a where a.clinic_id = tenant;
  else
    select * into settings from public.whatsapp_automations a where a.clinic_id = tenant for update;
  end if;
  if not found then return; end if;
  if instance is not null and (settings.instance_name is distinct from instance or not exists (
    select 1 from public.clinics c where c.id = tenant and odontobrain_private.plan_rank(c.plan_tier) >= 2
  )) then return; end if;
  if not simulate and settings.instance_name = '' then
    raise exception 'Configure a instância antes de agendar.' using errcode = '22023';
  end if;
  select name into clinic_name from public.clinics where id = tenant;
  holiday := case when settings.enable_holidays then odontobrain_private.whatsapp_holiday(business_day,settings.special_dates) end;
  gap := make_interval(mins => settings.cooldown_minutes);
  select greatest(now(), settings.next_send_at, max(q.scheduled_for) + gap) into moment
  from public.whatsapp_queue q where q.clinic_id = tenant and q.status in ('pending','processing');

  for item in
    select distinct on (candidate.number) candidate.*
    from (
      select p.*, odontobrain_private.whatsapp_number(p.phone) as number, eligible.kind, eligible.key
      from public.patients p
      cross join lateral (
        select event.* from (
          select 'birthday'::text kind, 'birthday:' || business_day::text key, 1 priority
          where settings.enable_birthday and to_char(p.birth_date,'MM-DD') = to_char(business_day,'MM-DD')
          union all select 'recall', 'recall:' || p.last_cleaning_date::text, 2
          where settings.enable_6m_recall and p.last_cleaning_date <= business_day - 180
          union all select 'holiday:' || holiday, 'holiday:' || holiday || ':' || business_day::text, 3 where holiday is not null
        ) event where not exists (select 1 from public.whatsapp_queue q
          where q.clinic_id = tenant and q.patient_id = p.id and q.event_key = event.key)
        order by event.priority limit 1
      ) eligible
      where p.clinic_id = tenant and p.whatsapp_opt_in
    ) candidate
    where candidate.number is not null and not exists (
      select 1 from public.whatsapp_queue q where q.clinic_id = tenant and (
        q.event_day = business_day and (q.phone = candidate.number or q.patient_id = candidate.id)
      )
    )
    order by candidate.number, candidate.id
  loop
    fallback := case item.kind when 'birthday' then settings.birthday_template
      when 'recall' then settings.recall_template else settings.holiday_template end;
    variants := coalesce(settings.message_variations->item.kind,
      case when item.kind like 'holiday:%' then settings.message_variations->'holiday' end, jsonb_build_array(fallback));
    if jsonb_typeof(variants) <> 'array' then continue; end if;
    previous_template := last_variants->>item.kind;
    if previous_template is null then
      select q.template into previous_template from public.whatsapp_queue q where q.clinic_id = tenant and q.category = item.kind
      order by q.scheduled_for desc, q.id desc limit 1;
    end if;
    select v.value #>> '{}' into picked from jsonb_array_elements(variants) v
    where jsonb_typeof(v.value) = 'string' and char_length(btrim(v.value #>> '{}')) between 1 and 2000
    order by ((v.value #>> '{}') is not distinct from previous_template), random() limit 1;
    if picked is null then continue; end if;
    rendered := replace(replace(replace(replace(picked,
      '{{paciente_completo}}',btrim(item.full_name)),
      '{{paciente}}',split_part(regexp_replace(btrim(item.full_name),'\s+',' ','g'),' ',1)),
      '{{clinica}}',clinic_name), '{{ultima_limpeza}}',coalesce(to_char(item.last_cleaning_date,'DD/MM/YYYY'),'sem data registrada'));
    if not simulate then
      insert into public.whatsapp_queue(clinic_id, patient_id, patient_name, phone, event_day, event_key, category, template, message, scheduled_for)
      values (tenant,item.id,item.full_name,item.number,business_day,item.key,item.kind,picked,rendered,moment);
    end if;
    last_variants := jsonb_set(last_variants,array[item.kind],to_jsonb(picked),true);
    patient_name := item.full_name; category := item.kind; scheduled_for := moment;
    return next;
    moment := moment + gap + (random()*20) * interval '1 second';
  end loop;
end;
$$;


create or replace function public.whatsapp_enqueue(simulate boolean)
returns table(patient_name text, category text, scheduled_for timestamptz)
language plpgsql security definer set search_path = '' as $$
declare clinic uuid;
begin
  select p.clinic_id into clinic from public.profiles p where p.id = auth.uid() and p.active;
  if not odontobrain_private.member_can(clinic,'whatsapp') then
    raise exception 'Acesso restrito.' using errcode = '42501';
  end if;
  return query select * from odontobrain_private.enqueue_whatsapp(clinic, simulate, null);
end;
$$;

create function public.whatsapp_enqueue_worker(tenant uuid, instance text, simulate boolean)
returns integer language sql security definer set search_path = '' as $$
  select case when instance ~ '^[a-zA-Z0-9_-]{1,100}$' then (
    select count(*)::integer from odontobrain_private.enqueue_whatsapp(tenant, simulate, instance)
  ) else 0 end;
$$;
revoke execute on function odontobrain_private.enqueue_whatsapp(uuid,boolean,text) from public, anon, authenticated;
revoke execute on function public.whatsapp_enqueue_worker(uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.whatsapp_enqueue_worker(uuid,text,boolean) to service_role;

-- Direct PostgREST writes also go through this plain text boundary.

create function odontobrain_private.plain_text(raw text) returns text
language plpgsql immutable strict set search_path = '' as $$
declare
  result text := raw;
  start_at integer;
  end_at integer;
  opening text[];
  closing text[];
  suffix text;
begin
  if raw !~ '[<>]' then return raw; end if;
  loop
    start_at := strpos(result, '<!--');
    exit when start_at = 0;
    suffix := substring(result from start_at + 4);
    end_at := strpos(suffix, '-->');
    result := left(result, start_at - 1) || case when end_at > 0 then substring(suffix from end_at + 3) else '' end;
  end loop;
  loop
    opening := regexp_match(result, '(<(script|style|iframe|object|svg|math|template)([[:space:]/][^>]*)?>)', 'i');
    exit when opening is null;
    start_at := strpos(result, opening[1]);
    suffix := substring(result from start_at + char_length(opening[1]));
    closing := regexp_match(suffix, '(</' || opening[2] || '[[:space:]]*>)', 'i');
    result := left(result, start_at - 1) || case when closing is null then ''
      else substring(suffix from strpos(suffix, closing[1]) + char_length(closing[1])) end;
  end loop;
  return translate(regexp_replace(result, '</?[[:alpha:]!][^>]*>', '', 'g'), '<>', '');
end;
$$;

create function odontobrain_private.plain_json(raw jsonb) returns jsonb
language plpgsql immutable strict set search_path = '' as $$
begin
  case jsonb_typeof(raw)
    when 'string' then return to_jsonb(odontobrain_private.plain_text(raw #>> '{}'));
    when 'object' then return coalesce((
      select jsonb_object_agg(key, odontobrain_private.plain_json(value)) from jsonb_each(raw)
    ), '{}'::jsonb);
    when 'array' then return coalesce((
      select jsonb_agg(odontobrain_private.plain_json(value) order by ordinality) from jsonb_array_elements(raw) with ordinality
    ), '[]'::jsonb);
    else return raw;
  end case;
end;
$$;

create function odontobrain_private.sanitize_clinical_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  case tg_table_name
    when 'patients' then
      new.full_name := odontobrain_private.plain_text(new.full_name);
      new.notes := odontobrain_private.plain_text(new.notes);
    when 'budgets' then
      new.title := odontobrain_private.plain_text(new.title);
      new.overlays_json := odontobrain_private.plain_json(new.overlays_json);
    when 'appointments' then new.procedure_name := odontobrain_private.plain_text(new.procedure_name);
    when 'transactions' then
      new.description := odontobrain_private.plain_text(new.description);
      new.details := odontobrain_private.plain_json(new.details);
    when 'clinic_workspace' then new.payload := odontobrain_private.plain_json(new.payload);
    when 'whatsapp_automations' then
      new.recall_template := odontobrain_private.plain_text(new.recall_template);
      new.birthday_template := odontobrain_private.plain_text(new.birthday_template);
      new.holiday_template := odontobrain_private.plain_text(new.holiday_template);
      new.message_variations := odontobrain_private.plain_json(new.message_variations);
      new.special_dates := odontobrain_private.plain_json(new.special_dates);
    when 'whatsapp_queue' then
      new.message := odontobrain_private.plain_text(new.message);
      new.template := odontobrain_private.plain_text(new.template);
  end case;
  return new;
end;
$$;

create trigger sanitize_clinical_write before insert or update on public.patients
  for each row execute function odontobrain_private.sanitize_clinical_write();
create trigger sanitize_clinical_write before insert or update of title, overlays_json on public.budgets
  for each row execute function odontobrain_private.sanitize_clinical_write();
create trigger sanitize_clinical_write before insert or update of procedure_name on public.appointments
  for each row execute function odontobrain_private.sanitize_clinical_write();
create trigger sanitize_clinical_write before insert or update of description, details on public.transactions
  for each row execute function odontobrain_private.sanitize_clinical_write();
create trigger sanitize_clinical_write before insert or update of payload on public.clinic_workspace
  for each row execute function odontobrain_private.sanitize_clinical_write();
create trigger sanitize_clinical_write before insert or update of recall_template, birthday_template, holiday_template, message_variations, special_dates on public.whatsapp_automations
  for each row execute function odontobrain_private.sanitize_clinical_write();
create trigger sanitize_clinical_write before insert or update of message, template on public.whatsapp_queue
  for each row execute function odontobrain_private.sanitize_clinical_write();

-- Keep compatibility with legacy records while validating each new or updated value.
alter table public.patients add constraint patients_valid_phone check (
  phone = '' or (
    char_length(phone) <= 32 and phone ~ '^[+]?[0-9[:space:]().-]+$'
    and regexp_replace(phone,'[^0-9]','','g') ~ '^[0-9]{8,15}$'
  )
) not valid;
alter table public.transactions add constraint transactions_finite_amount check (amount < 'Infinity'::numeric) not valid;
alter table public.clinics add constraint clinics_finite_hour_cost check (clinic_hour_cost < 'Infinity'::numeric) not valid;
alter table public.budgets add constraint budgets_finite_total check (total_amount < 'Infinity'::numeric) not valid;
alter table public.profiles add constraint profiles_finite_commission check (commission < 'Infinity'::numeric) not valid;

revoke execute on function odontobrain_private.sanitize_clinical_write() from public, anon, authenticated;
revoke execute on function odontobrain_private.plain_text(text), odontobrain_private.plain_json(jsonb) from public, anon;
grant execute on function odontobrain_private.plain_text(text), odontobrain_private.plain_json(jsonb) to authenticated;

create function odontobrain_private.check_workspace_numbers(entry jsonb, fields text[], maximum numeric, whole boolean)
returns void language plpgsql immutable set search_path = '' as $$
declare field text; value numeric;
begin
  foreach field in array fields loop
    if not (entry ? field) then continue; end if;
    if jsonb_typeof(entry->field) <> 'number' then
      raise exception 'Campo numérico inválido.' using errcode = '23514';
    end if;
    value := (entry->>field)::numeric;
    if value < 0 or value > maximum or (whole and value <> trunc(value)) then
      raise exception 'Campo numérico fora do limite permitido.' using errcode = '23514';
    end if;
  end loop;
end;
$$;

create function odontobrain_private.validate_workspace_numbers() returns trigger
language plpgsql set search_path = '' as $$
declare item jsonb;
begin
  if new.area = 'stock' then
    for item in select * from jsonb_array_elements(coalesce(new.payload->'inventory','[]')) loop
      perform odontobrain_private.check_workspace_numbers(item,array['quantity','minimum'],9007199254740991,true);
      perform odontobrain_private.check_workspace_numbers(item,array['unitCost'],999999999999.99,false);
    end loop;
    for item in select * from jsonb_array_elements(coalesce(new.payload->'inventoryMovements','[]')) loop
      perform odontobrain_private.check_workspace_numbers(item,array['quantity'],9007199254740991,true);
    end loop;
  elsif new.area = 'pricing' then
    for item in select * from jsonb_array_elements(coalesce(new.payload->'procedures','[]')) loop
      perform odontobrain_private.check_workspace_numbers(item,array['material','laboratory','currentPrice','desiredPrice'],999999,false);
      perform odontobrain_private.check_workspace_numbers(item,array['duration'],480,true);
    end loop;
  elsif new.area = 'simulator' then
    for item in select * from jsonb_array_elements(coalesce(new.payload->'fixedCosts','[]')) loop
      perform odontobrain_private.check_workspace_numbers(item,array['amount'],999999,false);
    end loop;
  elsif new.area = 'lab' then
    for item in select * from jsonb_array_elements(coalesce(new.payload->'labJobs','[]')) loop
      perform odontobrain_private.check_workspace_numbers(item,array['amount'],999999999999.99,false);
    end loop;
  end if;
  return new;
end;
$$;
create trigger validate_workspace_numbers before insert or update of payload on public.clinic_workspace
for each row when (new.area in ('stock','pricing','simulator','lab'))
execute function odontobrain_private.validate_workspace_numbers();
revoke execute on function odontobrain_private.check_workspace_numbers(jsonb,text[],numeric,boolean),
  odontobrain_private.validate_workspace_numbers() from public, anon, authenticated;

alter table public.patients add constraint patients_notes_length check (char_length(notes) <= 2400) not valid;
alter table public.budgets add constraint budgets_title_length check (char_length(title) <= 160) not valid;
alter table public.appointments add constraint appointments_procedure_length check (char_length(procedure_name) <= 160) not valid;
alter table public.transactions add constraint transactions_description_length check (char_length(description) <= 240) not valid;
