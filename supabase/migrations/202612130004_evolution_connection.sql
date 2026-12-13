
alter table public.whatsapp_queue add column error_message text generated always as (failure) stored;
grant select (error_message) on public.whatsapp_queue to authenticated;

create function public.whatsapp_worker_instances(requested_clinic uuid default null)
returns table(clinic_id uuid, instance_name text)
language sql stable security definer set search_path = '' as $$
  select a.clinic_id, a.instance_name from public.whatsapp_automations a
  join public.clinics c on c.id = a.clinic_id
  where (requested_clinic is null or a.clinic_id = requested_clinic) and a.instance_name <> ''
    and odontobrain_private.plan_rank(c.plan_tier) >= 2;
$$;

create function public.whatsapp_update_instance(tenant uuid, previous_name text, new_name text, connected boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.whatsapp_automations a
  set instance_name = new_name, connection_status = case when connected then 'connected'::public.whatsapp_connection
    else 'disconnected'::public.whatsapp_connection end
  from public.clinics c
  where a.clinic_id = tenant and c.id = tenant and odontobrain_private.plan_rank(c.plan_tier) >= 2
    and a.instance_name = previous_name and new_name ~ '^[a-zA-Z0-9_-]{1,100}$'
    and (a.instance_name = new_name or (
      a.connection_status = 'disconnected' and not exists (
        select 1 from public.whatsapp_queue q where q.clinic_id = tenant and q.status in ('pending','processing')
      )
    ));
  return found;
end;
$$;

create function public.whatsapp_reserve_test(tenant uuid, instance text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare active public.whatsapp_automations%rowtype;
begin
  select a.* into active from public.whatsapp_automations a join public.clinics c on c.id = a.clinic_id
  where a.clinic_id = tenant and a.instance_name = instance and a.connection_status = 'connected'
    and odontobrain_private.plan_rank(c.plan_tier) >= 2 for update of a;
  if not found or active.next_send_at > now() or exists (
    select 1 from public.whatsapp_queue q where q.clinic_id = tenant and q.status = 'processing'
  ) then return false; end if;
  update public.whatsapp_automations set next_send_at = now() + make_interval(mins => active.cooldown_minutes)
  where clinic_id = tenant;
  return true;
end;
$$;

revoke execute on function public.whatsapp_worker_instances(uuid), public.whatsapp_update_instance(uuid,text,text,boolean),
  public.whatsapp_reserve_test(uuid,text) from public, anon, authenticated;
grant execute on function public.whatsapp_worker_instances(uuid), public.whatsapp_update_instance(uuid,text,text,boolean),
  public.whatsapp_reserve_test(uuid,text) to service_role;

create or replace function public.whatsapp_claim(tenant uuid, instance text)
returns table(id uuid, number text, message text)
language plpgsql security definer set search_path = '' as $$
declare settings public.whatsapp_automations%rowtype;
begin
  select a.* into settings from public.whatsapp_automations a join public.clinics c on c.id = a.clinic_id
  where a.clinic_id = tenant and a.instance_name = instance and instance <> '' and a.connection_status = 'connected'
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


create or replace function public.whatsapp_finish(job uuid, delivered boolean, reason text)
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
      set next_send_at = greatest(a.next_send_at, now() + make_interval(mins => a.cooldown_minutes))
      where a.clinic_id = tenant;
  end if;
end;
$$;



-- Instance identity and connection status are managed only by the server connection flow.
create or replace function public.save_whatsapp_preferences(preferences jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  tenant uuid;
  minutes int := (preferences->>'cooldown_minutes')::int;
  variations jsonb := preferences->'message_variations';
  dates jsonb := preferences->'special_dates';
begin
  select p.clinic_id into tenant from public.profiles p where p.id=auth.uid() and p.active;
  if not odontobrain_private.member_can(tenant,'whatsapp') then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if minutes is null or minutes not between 5 and 120
    or jsonb_typeof(variations) is distinct from 'object' or jsonb_typeof(dates) is distinct from 'array' then
    raise exception 'Preferências inválidas.' using errcode = '22023';
  end if;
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
    cooldown_minutes = minutes, message_variations = variations, special_dates = dates,
    enable_6m_recall = (preferences->>'enable_6m_recall')::boolean,
    enable_birthday = (preferences->>'enable_birthday')::boolean,
    enable_holidays = (preferences->>'enable_holidays')::boolean
  where a.clinic_id = tenant;
end;
$$;
