-- The field-review client sends two photographs. Retain signatures and legajos on old records and outstanding permits.
alter table public.berry_emergency_inspections alter column signature_path drop not null;

create or replace function berry_private.begin_emergency_inspection(p_id uuid,p_token text,p_kind text,p_code text,p_expected integer,p_input jsonb,p_field_review boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_permit berry_private.emergency_permits;v_equipment public.berry_emergency_equipment;v_area public.berry_organization;
 v_file jsonb;v_files jsonb:='[]';v_request jsonb;v_payload jsonb;v_ext text;v_worker text;v_hash text;v_bytes bigint:=0;v_source text;v_headers jsonb;v_limits berry_private.emergency_limits;v_code text;v_area_id uuid;v_location text;v_day date;v_employee text;
begin
 if p_kind is distinct from 'extinguisher' then raise exception 'FORMAT_NOT_AVAILABLE' using errcode='22023';end if;
 if p_id is null or p_token is null or p_token !~ '^[0-9a-f]{64}$' or p_expected is null or p_expected<1 or p_code is null or length(p_code) not between 1 and 80
 or jsonb_typeof(p_input) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_input) k where k<>all(array['worker_name','employee_code','inspection_date','state','notes','files','area_id','location'])) then raise exception 'INVALID_INSPECTION' using errcode='22023';end if;
 if v_actor is not null then perform berry_private.require_ready();select full_name into v_worker from public.berry_profiles where id=v_actor;
 else v_worker:=initcap(regexp_replace(btrim(p_input->>'worker_name'),'\s+',' ','g'));end if;
 v_employee:=case when p_field_review and v_actor is not null then '' else btrim(p_input->>'employee_code') end;
 v_day:=case when p_field_review then (clock_timestamp() at time zone 'America/Lima')::date else (p_input->>'inspection_date')::date end;
 if length(coalesce(v_worker,'')) not between 3 and 160
 or ((not p_field_review or v_actor is null) and length(coalesce(v_employee,'')) not between 1 and 40)
 or v_day is null or v_day>(clock_timestamp() at time zone 'America/Lima')::date
 or (p_input->>'state') is null or (p_input->>'state') not in('operational','attention','out_of_service','expired','used','depressurized','overpressurized','disabled') or length(coalesce(p_input->>'notes',''))>5000
 or ((p_input->>'state')<>'operational' and btrim(coalesce(p_input->>'notes',''))='') or jsonb_typeof(p_input->'files') is distinct from 'array' then raise exception 'INVALID_INSPECTION' using errcode='22023';end if;
 if jsonb_array_length(p_input->'files') not between 1 and 9 or (select count(*) from jsonb_array_elements(p_input->'files') f where f->>'role'='signature')<>(case when p_field_review then 0 else 1 end) then raise exception 'INVALID_FILES' using errcode='22023';end if;
 for v_file in select value from jsonb_array_elements(p_input->'files') loop
  if jsonb_typeof(v_file) is distinct from 'object' or (select count(*) from jsonb_object_keys(v_file))<>5 or v_file->>'id' is null or v_file->>'id' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  or v_file->>'role' is null or v_file->>'role' not in('signature','photo') or length(coalesce(v_file->>'name','')) not between 1 and 200 or v_file->>'name' ~ '[\\/\r\n]'
  or jsonb_typeof(v_file->'size') is distinct from 'number' or v_file->>'size' !~ '^[0-9]+$' then raise exception 'INVALID_FILES' using errcode='22023';end if;
  v_ext:=case v_file->>'mime' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' end;
  if v_ext is null or (v_file->>'size')::bigint not between 1 and 2097152 or (v_file->>'role'='signature' and (v_ext<>'png' or (v_file->>'size')::bigint>1048576)) then raise exception 'INVALID_FILES' using errcode='22023';end if;
  v_bytes:=v_bytes+(v_file->>'size')::bigint;
  v_files:=v_files||jsonb_build_array(v_file||jsonb_build_object('path','public/'||p_id::text||'/'||p_token||'/'||(v_file->>'id')||'.'||v_ext));
 end loop;
 if (select count(distinct f->>'id') from jsonb_array_elements(v_files) f)<>jsonb_array_length(v_files) then raise exception 'INVALID_FILES' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,30));
 select * into v_permit from berry_private.emergency_permits where id=p_id;
 if found then
  if v_permit.secret_hash<>encode(sha256(convert_to(p_token,'UTF8')),'hex') or v_permit.actor_id is distinct from v_actor then raise exception 'UPLOAD_DENIED' using errcode='42501';end if;
  if berry_private.emergency_code_key(v_permit.payload->>'code') is distinct from berry_private.emergency_code_key(p_code) then raise exception 'INSPECTION_CONFLICT' using errcode='40001';end if;
  v_code:=v_permit.payload->>'code';
  if p_field_review then v_day:=(v_permit.payload->>'inspection_date')::date;end if;
 else
  select * into v_equipment from public.berry_emergency_equipment e where e.kind=p_kind and e.enabled and berry_private.emergency_code_key(e.code)=berry_private.emergency_code_key(p_code) for share;
  if v_equipment.id is null then raise exception 'EQUIPMENT_NOT_AVAILABLE' using errcode='22023';end if;
  if v_equipment.revision<>p_expected then raise exception 'EQUIPMENT_CONFLICT' using errcode='40001';end if;
  v_code:=v_equipment.code;v_area_id:=coalesce(v_equipment.area_id,nullif(p_input->>'area_id','')::uuid);
  if v_equipment.area_id is not null and nullif(p_input->>'area_id','') is not null and (p_input->>'area_id')::uuid<>v_equipment.area_id then raise exception 'EQUIPMENT_AREA_FIXED' using errcode='22023';end if;
  select * into v_area from public.berry_organization where id=v_area_id and kind='area' and enabled;
  if v_area.id is null or not exists(select 1 from public.berry_organization where id=v_area.parent_id and kind='management' and enabled)
   or (v_equipment.management_id is not null and v_equipment.management_id<>v_area.parent_id) then raise exception 'AREA_NOT_AVAILABLE' using errcode='22023';end if;
  v_location:=coalesce(nullif(btrim(v_equipment.location),''),nullif(btrim(p_input->>'location'),''));
  if length(coalesce(v_location,'')) not between 1 and 250 then raise exception 'LOCATION_REQUIRED' using errcode='22023';end if;
  if nullif(btrim(v_equipment.location),'') is not null and p_input?'location' and btrim(p_input->>'location') is distinct from btrim(v_equipment.location) then raise exception 'EQUIPMENT_LOCATION_FIXED' using errcode='22023';end if;
 end if;
 v_request:=jsonb_build_object('kind',p_kind,'code',v_code,'revision',p_expected,'worker_name',v_worker,'employee_code',v_employee,'inspection_date',v_day,'state',p_input->>'state','notes',btrim(coalesce(p_input->>'notes','')),'files',p_input->'files');
 -- Optional additions preserve hashes of existing step-30 permits and retries.
 if p_input?'area_id' then v_request:=v_request||jsonb_build_object('area_id',nullif(p_input->>'area_id','')::uuid);end if;
 if p_input?'location' then v_request:=v_request||jsonb_build_object('location',btrim(p_input->>'location'));end if;
 v_hash:=encode(sha256(convert_to(v_request::text,'UTF8')),'hex');
 if v_permit.id is not null then
  if v_permit.request_hash<>v_hash then raise exception 'INSPECTION_CONFLICT' using errcode='40001';end if;
  if v_permit.received_at is null and v_permit.expires_at<clock_timestamp() then raise exception 'UPLOAD_EXPIRED' using errcode='22023';end if;
 else
  perform pg_advisory_xact_lock(20261125,30);
  v_headers:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  v_source:=encode(sha256(convert_to(coalesce(nullif(split_part(v_headers->>'x-forwarded-for',',',1),''),v_headers->>'x-real-ip','unknown'),'UTF8')),'hex');
  select * into v_limits from berry_private.emergency_limits where singleton;
  if (select count(*) from berry_private.emergency_permits where created_at>clock_timestamp()-interval '1 hour')>=v_limits.hourly
   or (select count(*) from berry_private.emergency_permits where created_at>clock_timestamp()-interval '24 hours')>=v_limits.daily
   or (select count(*) from berry_private.emergency_permits where source_hash=v_source and created_at>clock_timestamp()-interval '1 hour')>=v_limits.source_hourly
   or (select coalesce(sum(reserved_bytes),0) from berry_private.emergency_permits where created_at>clock_timestamp()-interval '24 hours')+v_bytes>v_limits.daily_bytes then raise exception 'UPLOAD_RATE_LIMIT' using errcode='54000';end if;
  v_payload:=v_request||jsonb_build_object('equipment',berry_private.emergency_public_equipment(v_equipment)||jsonb_build_object('area_id',v_area.id,'management_id',v_area.parent_id,'area_name',v_area.name,'management_name',(select name from public.berry_organization where id=v_area.parent_id),'location',v_location),
   'assignment_area_id',v_area.id,'assignment_location',v_location,'files',v_files);
  insert into berry_private.emergency_permits(id,secret_hash,request_hash,actor_id,equipment_id,payload,reserved_bytes,source_hash)
   values(p_id,encode(sha256(convert_to(p_token,'UTF8')),'hex'),v_hash,v_actor,v_equipment.id,v_payload,v_bytes,v_source) returning * into v_permit;
 end if;
 return jsonb_build_object('id',p_id,'completed',v_permit.received_at is not null,'files',v_permit.payload->'files');
end;$$;
revoke all on function berry_private.begin_emergency_inspection(uuid,text,text,text,integer,jsonb,boolean) from public,anon,authenticated;

create or replace function public.berry_begin_emergency_inspection(p_id uuid,p_token text,p_kind text,p_code text,p_expected integer,p_input jsonb)
returns jsonb language sql security definer set search_path='' as $$
 select berry_private.begin_emergency_inspection(p_id,p_token,p_kind,p_code,p_expected,p_input,false);
$$;
revoke all on function public.berry_begin_emergency_inspection(uuid,text,text,text,integer,jsonb) from public;
grant execute on function public.berry_begin_emergency_inspection(uuid,text,text,text,integer,jsonb) to anon,authenticated;

create or replace function public.berry_begin_emergency_inspection(p_id uuid,p_token text,p_kind text,p_code text,p_expected integer,p_input jsonb,p_public_photos_version text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existed boolean;ticket jsonb;files jsonb;
 field_review boolean:=p_public_photos_version='202612120036';
begin
 if coalesce(p_public_photos_version,'') not in ('202611290034','202612120036') or p_id is null then raise exception 'INVALID_INSPECTION' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,30));
 select exists(select 1 from berry_private.emergency_permits where id=p_id) into existed;
 if not existed then
  if length(coalesce(p_input->>'notes',''))>250 then raise exception 'INVALID_INSPECTION' using errcode='22023';end if;
  if jsonb_typeof(p_input->'files') is distinct from 'array' then raise exception 'INVALID_FILES' using errcode='22023';end if;
  if jsonb_array_length(p_input->'files')<>(case when field_review then 2 else 3 end)
   or (select count(*) from jsonb_array_elements(p_input->'files') f where f->>'role'='photo')<>2
   or (select count(*) from jsonb_array_elements(p_input->'files') f where f->>'role'='photo' and f->>'name'='Extintor completo')<>1
   or (select count(*) from jsonb_array_elements(p_input->'files') f where f->>'role'='photo' and f->>'name'='Cartilla del extintor')<>1 then raise exception 'INVALID_FILES' using errcode='22023';end if;
 end if;
 ticket:=berry_private.begin_emergency_inspection(p_id,p_token,p_kind,p_code,p_expected,p_input,field_review);
 if not existed then
  select jsonb_agg(case when f->>'role'='photo' then f||jsonb_build_object('path','published/'||p_id::text||'/'||(f->>'id')||'.'||case f->>'mime' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' end) else f end order by ord)
   into files from jsonb_array_elements(ticket->'files') with ordinality as items(f,ord);
  update berry_private.emergency_permits set payload=jsonb_set(payload,'{files}',files) where id=p_id;
  ticket:=jsonb_set(ticket,'{files}',files);
 end if;
 return ticket||jsonb_build_object('version',p_public_photos_version,'public_photos',coalesce((select bool_and((f->>'path') like 'published/%') from jsonb_array_elements(ticket->'files') f where f->>'role'='photo'),false));
end;$$;
revoke all on function public.berry_begin_emergency_inspection(uuid,text,text,text,integer,jsonb,text) from public;
grant execute on function public.berry_begin_emergency_inspection(uuid,text,text,text,integer,jsonb,text) to anon,authenticated;

create or replace function berry_private.emergency_public_photos(i public.berry_emergency_inspections)
returns jsonb language sql immutable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('name',name,'path',path) order by case name when 'Extintor completo' then 0 else 1 end),'[]'::jsonb)
 from (select distinct on(f->>'name') f->>'name' name,f->>'path' path from jsonb_array_elements(i.photos) f
  where f->>'name' in('Extintor completo','Cartilla del extintor') and (f->>'path') is distinct from i.signature_path
   and f->>'path' ~ ('^published/'||i.id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$') order by f->>'name',f->>'path') selected;
$$;
revoke all on function berry_private.emergency_public_photos(public.berry_emergency_inspections) from public,anon,authenticated;

create or replace function public.berry_emergency_catalog_options()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform berry_private.require_admin();
 return (select jsonb_build_object(
  'brand',coalesce(jsonb_agg(value order by lower(value),value) filter (where field='brand'),'[]'::jsonb),
  'agent',coalesce(jsonb_agg(value order by lower(value),value) filter (where field='agent'),'[]'::jsonb),
  'capacity',coalesce(jsonb_agg(value order by lower(value),value) filter (where field='capacity'),'[]'::jsonb)
 ) from (
  select distinct field,btrim(value) value
  from public.berry_emergency_equipment e
  cross join lateral (values ('brand',e.brand),('agent',e.agent),('capacity',e.capacity)) fields(field,value)
  where e.kind='extinguisher' and btrim(value)<>'' ) options);
end;
$$;
revoke all on function public.berry_emergency_catalog_options() from public,anon;
grant execute on function public.berry_emergency_catalog_options() to authenticated;
