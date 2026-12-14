create or replace function odontobrain_private.whatsapp_number(raw text) returns text
language sql immutable set search_path = '' as $$
  select case
    when digits ~ '^[1-9][0-9]{9,10}$' then '55' || digits
    when digits ~ '^55[1-9][0-9]{9,10}$' then digits
    when btrim(raw) like '+%' and digits not like '55%' and digits ~ '^[1-9]([0-9]{7,8}|[0-9]{11,14})$' then digits
  end from (select regexp_replace(raw,'[^0-9]','','g') as digits) normalized;
$$;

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
  update public.whatsapp_queue q set status = 'failed', failure = case
    when not p.whatsapp_opt_in then 'Autorização de envio revogada'
    when odontobrain_private.whatsapp_number('+' || q.phone) is null
      or odontobrain_private.whatsapp_number(p.phone) is null then 'Telefone inválido após normalização'
    else 'Número ou regra de envio alterados' end
  from public.patients p
  where q.clinic_id = tenant and q.patient_id = p.id and p.clinic_id = tenant and q.status = 'pending'
    and (not p.whatsapp_opt_in or odontobrain_private.whatsapp_number('+' || q.phone) is null
      or odontobrain_private.whatsapp_number(p.phone) is distinct from odontobrain_private.whatsapp_number('+' || q.phone)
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
