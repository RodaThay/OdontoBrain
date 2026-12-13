
alter table public.whatsapp_automations
  add column cooldown_minutes smallint not null default 5 check (cooldown_minutes between 5 and 120),
  add column birthday_template text not null default 'Feliz aniversário, {{paciente}}! Um abraço da equipe da {{clinica}}.',
  add column message_variations jsonb not null default '{}' check (jsonb_typeof(message_variations) = 'object' and octet_length(message_variations::text) <= 200000),
  add column special_dates jsonb not null default '[]' check (jsonb_typeof(special_dates) = 'array' and jsonb_array_length(special_dates) <= 20),
  add column next_send_at timestamptz;

-- Changing a clinic's instance is an administrative action. The worker also checks its server-side allowlist.
revoke update(instance_name) on public.whatsapp_automations from authenticated;
create table public.whatsapp_queue (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id text not null,
  patient_name text not null,
  phone text not null,
  event_day date not null,
  event_key text not null,
  category text not null,
  template text not null,
  message text not null,
  scheduled_for timestamptz not null,
  attempted_at timestamptz,
  sent_at timestamptz,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  failure text,
  foreign key (clinic_id, patient_id) references public.patients(clinic_id,id) on delete cascade,
  unique (clinic_id, patient_id, event_key),
  unique (clinic_id, phone, event_day)
);
create index whatsapp_queue_schedule on public.whatsapp_queue (clinic_id, scheduled_for, id) where status = 'pending';
create index whatsapp_queue_campaign on public.whatsapp_queue (clinic_id, category, scheduled_for desc);
create index whatsapp_queue_patient_day on public.whatsapp_queue (clinic_id, patient_id, event_day);
create index whatsapp_queue_timeline on public.whatsapp_queue (clinic_id, scheduled_for);
create unique index whatsapp_queue_single_claim on public.whatsapp_queue (clinic_id) where status = 'processing';
alter table public.whatsapp_queue enable row level security;
revoke all on public.whatsapp_queue from public, anon, authenticated;
grant select (id, clinic_id, patient_name, category, scheduled_for, status, failure) on public.whatsapp_queue to authenticated;
create policy whatsapp_queue_read on public.whatsapp_queue for select to authenticated
  using (odontobrain_private.member_can(clinic_id,'whatsapp'));

create function odontobrain_private.whatsapp_easter(y integer) returns date
language plpgsql immutable set search_path = '' as $$
declare
  a int := y % 19; b int := y / 100; c int := y % 100;
  h int := (19*a + b - b/4 - (b - (b+8)/25 + 1)/3 + 15) % 30;
  l int := (32 + 2*(b%4) + 2*(c/4) - h - c%4) % 7;
  n int := h + l - 7*((a + 11*h + 22*l)/451) + 114;
begin
  return make_date(y,n/31,n%31+1);
end;
$$;

create function odontobrain_private.whatsapp_holiday(day date, custom jsonb) returns text
language sql stable set search_path = '' as $$
  select coalesce(
    (select case when value->>'id' ~ '^[a-zA-Z0-9_-]{1,64}$' then value->>'id' end
     from jsonb_array_elements(custom) with ordinality d(value, seq)
     where value->>'day' = to_char(day,'MM-DD') order by seq limit 1),
    case
      when to_char(day,'MM-DD') = '12-25' then 'natal'
      when to_char(day,'MM-DD') = '01-01' then 'ano-novo'
      when day = odontobrain_private.whatsapp_easter(extract(year from day)::int) then 'pascoa'
      when extract(month from day) = 5 and extract(dow from day) = 0 and extract(day from day) between 8 and 14 then 'maes'
      when extract(month from day) = 8 and extract(dow from day) = 0 and extract(day from day) between 8 and 14 then 'pais'
      when to_char(day,'MM-DD') = '10-25' then 'dentista'
      when to_char(day,'MM-DD') = '10-01' then 'outubro-rosa'
      when to_char(day,'MM-DD') = '11-01' then 'novembro-azul'
    end
  );
$$;

create function odontobrain_private.whatsapp_number(raw text) returns text
language sql immutable set search_path = '' as $$
  select case
    when btrim(raw) !~ '^\+?[0-9(). -]+$' then null
    when digits ~ '^[1-9][0-9]{7,14}$' and btrim(raw) like '+%' then digits
    when digits ~ '^[1-9][0-9]{9,10}$' then '55' || digits
    when digits ~ '^55[1-9][0-9]{9,10}$' then digits
  end from (select regexp_replace(raw,'[^0-9]','','g') as digits) normalized;
$$;

-- Preview runs the same eligibility and schedule calculations without writing any queue rows.
create function public.whatsapp_enqueue(simulate boolean)
returns table(patient_name text, category text, scheduled_for timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  tenant uuid;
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
  select p.clinic_id into tenant from public.profiles p where p.id = auth.uid() and p.active;
  if not odontobrain_private.member_can(tenant,'whatsapp') then
    raise exception 'Acesso restrito.' using errcode = '42501';
  end if;
  if simulate is null then raise exception 'Modo inválido.' using errcode = '22023'; end if;
  if simulate then
    select * into settings from public.whatsapp_automations a where a.clinic_id = tenant;
  else
    select * into settings from public.whatsapp_automations a where a.clinic_id = tenant for update;
  end if;
  if not found then return; end if;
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

create function public.whatsapp_claim(tenant uuid, instance text)
returns table(id uuid, number text, message text)
language plpgsql security definer set search_path = '' as $$
declare settings public.whatsapp_automations%rowtype;
begin
  select a.* into settings from public.whatsapp_automations a join public.clinics c on c.id = a.clinic_id
  where a.clinic_id = tenant and a.instance_name = instance and instance <> ''
    and odontobrain_private.plan_rank(c.plan_tier) >= 2 for update of a skip locked;
  if not found then return; end if;
  update public.whatsapp_queue q set status = 'failed', failure = 'Resultado do envio não confirmado'
  where q.clinic_id = tenant and q.status = 'processing' and q.attempted_at < now() - interval '2 minutes';
  if settings.next_send_at > now() or exists (
    select 1 from public.whatsapp_queue q where q.clinic_id = tenant and q.status = 'processing'
  ) then return; end if;
  update public.whatsapp_queue q set status = 'failed', failure = 'Autorização, número ou regra de envio alterados'
  from public.patients p
  where q.clinic_id = tenant and q.patient_id = p.id and p.clinic_id = tenant and q.status = 'pending'
    and (not p.whatsapp_opt_in or odontobrain_private.whatsapp_number(p.phone) is distinct from q.phone
      or (q.category = 'recall' and (not settings.enable_6m_recall or q.event_key is distinct from ('recall:' || p.last_cleaning_date::text)))
      or (q.category = 'birthday' and not settings.enable_birthday)
      or (q.category like 'holiday:%' and not settings.enable_holidays));
  return query
    update public.whatsapp_queue q set status = 'processing', attempted_at = now()
    where q.id = (select next.id from public.whatsapp_queue next where next.clinic_id = tenant and next.status = 'pending'
      and next.scheduled_for <= now() order by next.scheduled_for, next.id limit 1)
    returning q.id, q.phone, q.message;
  if found then
    update public.whatsapp_automations a set next_send_at = now() + make_interval(mins => settings.cooldown_minutes)
      + (random()*20) * interval '1 second' where a.clinic_id = tenant;
  end if;
end;
$$;

create function public.whatsapp_finish(job uuid, delivered boolean, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare tenant uuid;
begin
  select q.clinic_id into tenant from public.whatsapp_queue q where q.id = job;
  if tenant is null then return; end if;
  perform 1 from public.whatsapp_automations a where a.clinic_id = tenant for update;
  update public.whatsapp_queue q
    set status = case when delivered then 'sent' else 'failed' end,
      sent_at = case when delivered then now() end, failure = case when not delivered then left(reason,120) end
    where q.id = job and q.status = 'processing';
  if found then
    update public.whatsapp_automations a
      set next_send_at = greatest(a.next_send_at, now() + make_interval(mins => a.cooldown_minutes)),
          connection_status = case when delivered then 'connected'::public.whatsapp_connection else a.connection_status end
      where a.clinic_id = tenant;
  end if;
end;
$$;


create function public.save_whatsapp_preferences(preferences jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  tenant uuid; actor public.clinic_role;
  settings public.whatsapp_automations%rowtype;
  instance text := preferences->>'instance_name';
  minutes int := (preferences->>'cooldown_minutes')::int;
  variations jsonb := preferences->'message_variations';
  dates jsonb := preferences->'special_dates';
begin
  select p.clinic_id,p.role into tenant,actor from public.profiles p where p.id=auth.uid() and p.active;
  if not odontobrain_private.member_can(tenant,'whatsapp') then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  select * into settings from public.whatsapp_automations a where a.clinic_id = tenant for update;
  if not found then raise exception 'Configuração indisponível.' using errcode = '22023'; end if;
  if instance is null or instance !~ '^[a-zA-Z0-9_-]{0,100}$' or minutes is null or minutes not between 5 and 120
    or jsonb_typeof(variations) is distinct from 'object' or jsonb_typeof(dates) is distinct from 'array' then
    raise exception 'Preferências inválidas.' using errcode = '22023';
  end if;
  if instance is distinct from settings.instance_name and (actor <> 'owner' or exists (
    select 1 from public.whatsapp_queue q where q.clinic_id = tenant and q.status in ('pending','processing')
  )) then raise exception 'Mudança de instância indisponível.' using errcode = '42501'; end if;
  if exists (
    select 1 from jsonb_each(variations) entry
    where entry.key !~ '^(recall|birthday|holiday(:[a-zA-Z0-9_-]{1,64})?)$'
      or case when jsonb_typeof(entry.value) = 'array' then jsonb_array_length(entry.value) > 12 or exists (
        select 1 from jsonb_array_elements(entry.value) v where jsonb_typeof(v.value) <> 'string' or char_length(v.value #>> '{}') not between 1 and 2000
      ) else true end
  ) or jsonb_array_length(dates) > 20 or exists (
    select 1 from jsonb_array_elements(dates) item
    where coalesce(item->>'id','') !~ '^[a-zA-Z0-9_-]{1,64}$' or coalesce(char_length(item->>'title'),0) not between 1 and 80
      or coalesce(item->>'day','') !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
  ) then raise exception 'Variações ou datas inválidas.' using errcode = '22023'; end if;
  update public.whatsapp_automations a set
    connection_status = case when a.instance_name is distinct from instance then 'disconnected'::public.whatsapp_connection else a.connection_status end,
    instance_name = instance, cooldown_minutes = minutes, message_variations = variations, special_dates = dates,
    enable_6m_recall = (preferences->>'enable_6m_recall')::boolean,
    enable_birthday = (preferences->>'enable_birthday')::boolean,
    enable_holidays = (preferences->>'enable_holidays')::boolean
  where a.clinic_id = tenant;
end;
$$;

revoke execute on function public.save_whatsapp_preferences(jsonb), public.whatsapp_enqueue(boolean) from public, anon;
grant execute on function public.save_whatsapp_preferences(jsonb), public.whatsapp_enqueue(boolean) to authenticated;
revoke execute on function public.whatsapp_claim(uuid,text), public.whatsapp_finish(uuid,boolean,text) from public, anon, authenticated;
grant execute on function public.whatsapp_claim(uuid,text), public.whatsapp_finish(uuid,boolean,text) to service_role;
