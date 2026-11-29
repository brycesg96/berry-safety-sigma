-- Paso 34. Cartilla, identificadores y únicamente las dos fotos del equipo.
-- Conserva la importación, los historiales privados y los envíos ya preparados.
begin;
alter table public.berry_emergency_equipment add column if not exists identifier_kind text check(identifier_kind in('code','plate'));

create or replace function berry_private.emergency_has_plate(e public.berry_emergency_equipment)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(e.identifier_kind='plate',lower(btrim(e.placement_kind))='camioneta',false);
$$;
create or replace function berry_private.emergency_available(e public.berry_emergency_equipment)
returns boolean language sql stable security definer set search_path='' as $$
 select e.enabled and (e.area_id is null or exists(select 1 from public.berry_organization a join public.berry_organization m on m.id=a.parent_id
  where a.id=e.area_id and a.parent_id=e.management_id and a.enabled and m.enabled and a.kind='area' and m.kind='management'));
$$;
revoke all on function berry_private.emergency_has_plate(public.berry_emergency_equipment),berry_private.emergency_available(public.berry_emergency_equipment) from public,anon,authenticated;

create or replace function berry_private.emergency_public_equipment(e public.berry_emergency_equipment) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',e.id,'kind',e.kind,'code',e.code,'area_id',e.area_id,'management_id',e.management_id,
 'location',case when btrim(e.location)<>'' and (e.identifier_kind='plate' or e.classification ilike 'VEH%' or e.placement_kind in('Camioneta','Tractor','Camion','Camión','Motosoldadora','Montacargas','Retroexcavadora','Torre de luminarias'))
  then coalesce(nullif(e.placement_kind,''),'Unidad móvil')||' · '||e.code else e.location end,
 'serial_number',e.serial_number,'brand',e.brand,'agent',e.agent,'capacity',e.capacity,'manufacture_year',e.manufacture_year,
 'expiry_month',e.expiry_month,'last_hydro_date',e.last_hydro_date,'next_hydro_date',e.next_hydro_date,
 'last_hydro_year',e.last_hydro_year,'next_hydro_year',e.next_hydro_year,'enabled',e.enabled,'revision',e.revision,
 'classification',e.classification,'placement_kind',e.placement_kind,'owner_management_id',e.owner_management_id,
 'owner_name',e.owner_name,'owner_management_name',(select name from public.berry_organization where id=e.owner_management_id),
 'area_name',(select name from public.berry_organization where id=e.area_id),
 'management_name',(select name from public.berry_organization where id=e.management_id),
 'legacy_available',exists(select 1 from public.berry_emergency_legacy_records l where l.equipment_id=e.id),
 'legacy_years',(select jsonb_build_object('manufacture',l.original->>'AÑO DE FABRICACIÓN','last_hydro',l.original->>'ÚLTIMA PRUEBA HIDRÓSTATICA','next_hydro',l.original->>'PRÓXIMA PRUEBA HIDRÓSTATICA')
 from public.berry_emergency_legacy_records l where l.equipment_id=e.id order by l.imported_at desc,l.id desc limit 1));
$$;
revoke all on function berry_private.emergency_public_equipment(public.berry_emergency_equipment) from public,anon,authenticated;

create or replace function public.berry_emergency_identifiers(p_kind text)
returns jsonb language sql stable security definer set search_path='' as $$
 with parsed as (
  select regexp_match(regexp_replace(upper(btrim(e.code)),'\s+','','g'),'^(.*[A-Z])-*([0-9]+(?:-[0-9]+)*)$') parts,
   case e.placement_kind when 'Camion' then 'Camiones' when 'Camión' then 'Camiones' when 'Tractor' then 'Tractores'
    when 'Motosoldadora' then 'Maquinaria' when 'Montacargas' then 'Maquinaria' when 'Retroexcavadora' then 'Maquinaria'
    when 'Torre de luminarias' then 'Equipos móviles' else 'Instalaciones' end category
  from public.berry_emergency_equipment e where e.kind=p_kind and berry_private.emergency_available(e) and not berry_private.emergency_has_plate(e)
 ), prefixes as (
  select parts[1] prefix,bool_or(strpos(parts[2],'-')>0) allows_hyphen,string_agg(distinct category,' · ' order by category) description
  from parsed where parts is not null group by parts[1]
 )
 select jsonb_build_object('version','202611290034','prefixes',coalesce(jsonb_agg(jsonb_build_object('prefix',prefix,'allows_hyphen',allows_hyphen,'description',description) order by prefix),'[]'::jsonb)) from prefixes;
$$;
create or replace function public.berry_emergency_vehicle_identifiers(p_kind text,p_query text)
returns jsonb language sql stable security definer set search_path='' as $$
 with query as (select regexp_replace(upper(coalesce(btrim(p_query),'')),'[-\s]+','','g') value), matches as (
  select e.code,e.placement_kind description,berry_private.emergency_code_key(e.code)=(select value from query) exact
  from public.berry_emergency_equipment e,query q
  where e.kind=p_kind and berry_private.emergency_available(e) and berry_private.emergency_has_plate(e)
   and berry_private.emergency_code_key(e.code)<>'PRUEBA' and length(coalesce(p_query,''))<=80 and length(q.value) between 2 and 80 and q.value ~ '^[A-Z0-9]+$'
   and strpos(berry_private.emergency_code_key(e.code),q.value)>0 order by exact desc,e.code limit 20
 ) select jsonb_build_object('version','202611290034','vehicles',coalesce(jsonb_agg(jsonb_build_object('code',code,'description',coalesce(nullif(description,''),'Vehículo')) order by exact desc,code),'[]'::jsonb)) from matches;
$$;
revoke all on function public.berry_emergency_identifiers(text),public.berry_emergency_vehicle_identifiers(text,text) from public;
grant execute on function public.berry_emergency_identifiers(text),public.berry_emergency_vehicle_identifiers(text,text) to anon,authenticated;

-- An explicit category supports future registrations without relying on plate patterns.
create or replace function public.berry_save_emergency_equipment(p_id uuid,p_expected integer,p_data jsonb,p_identifier_kind text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.berry_emergency_equipment;
begin
 if p_identifier_kind is null or p_identifier_kind not in('code','plate') then raise exception 'INVALID_EQUIPMENT' using errcode='22023';end if;
 perform public.berry_save_emergency_equipment(p_id,p_expected,p_data);
 update public.berry_emergency_equipment set identifier_kind=p_identifier_kind where id=p_id returning * into e;
 return berry_private.emergency_public_equipment(e)||jsonb_build_object('identifier_kind',case when berry_private.emergency_has_plate(e) then 'plate' else 'code' end);
end;$$;
revoke all on function public.berry_save_emergency_equipment(uuid,integer,jsonb,text) from public,anon;
grant execute on function public.berry_save_emergency_equipment(uuid,integer,jsonb,text) to authenticated;

-- Public paths contain independent file IDs, never the receipt/upload capability.
-- Signatures and older files keep their existing private paths and permissions.
create or replace function public.berry_begin_emergency_inspection(p_id uuid,p_token text,p_kind text,p_code text,p_expected integer,p_input jsonb,p_public_photos_version text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existed boolean;ticket jsonb;files jsonb;
begin
 if p_public_photos_version is distinct from '202611290034' or p_id is null then raise exception 'INVALID_INSPECTION' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,30));
 select exists(select 1 from berry_private.emergency_permits where id=p_id) into existed;
 if not existed then
  if length(coalesce(p_input->>'notes',''))>250 then raise exception 'INVALID_INSPECTION' using errcode='22023';end if;
  if jsonb_typeof(p_input->'files') is distinct from 'array' then raise exception 'INVALID_FILES' using errcode='22023';end if;
  if jsonb_array_length(p_input->'files')<>3
   or (select count(*) from jsonb_array_elements(p_input->'files') f where f->>'role'='photo')<>2
   or (select count(*) from jsonb_array_elements(p_input->'files') f where f->>'role'='photo' and f->>'name'='Extintor completo')<>1
   or (select count(*) from jsonb_array_elements(p_input->'files') f where f->>'role'='photo' and f->>'name'='Cartilla del extintor')<>1 then raise exception 'INVALID_FILES' using errcode='22023';end if;
 end if;
 ticket:=public.berry_begin_emergency_inspection(p_id,p_token,p_kind,p_code,p_expected,p_input);
 if not existed then
  select jsonb_agg(case when f->>'role'='photo' then f||jsonb_build_object('path','published/'||p_id::text||'/'||(f->>'id')||'.'||case f->>'mime' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' end) else f end order by ord)
   into files from jsonb_array_elements(ticket->'files') with ordinality as items(f,ord);
  update berry_private.emergency_permits set payload=jsonb_set(payload,'{files}',files) where id=p_id;
  ticket:=jsonb_set(ticket,'{files}',files);
 end if;
 return ticket||jsonb_build_object('version','202611290034','public_photos',coalesce((select bool_and((f->>'path') like 'published/%') from jsonb_array_elements(ticket->'files') f where f->>'role'='photo'),false));
end;$$;
revoke all on function public.berry_begin_emergency_inspection(uuid,text,text,text,integer,jsonb,text) from public;
grant execute on function public.berry_begin_emergency_inspection(uuid,text,text,text,integer,jsonb,text) to anon,authenticated;

create or replace function berry_private.emergency_public_photos(i public.berry_emergency_inspections)
returns jsonb language sql immutable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('name',name,'path',path) order by case name when 'Extintor completo' then 0 else 1 end),'[]'::jsonb)
 from (select distinct on(f->>'name') f->>'name' name,f->>'path' path from jsonb_array_elements(i.photos) f
  where f->>'name' in('Extintor completo','Cartilla del extintor') and f->>'path'<>i.signature_path
   and f->>'path' ~ ('^published/'||i.id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$') order by f->>'name',f->>'path') selected;
$$;
revoke all on function berry_private.emergency_public_photos(public.berry_emergency_inspections) from public,anon,authenticated;

create or replace function public.berry_emergency_cartilla(p_kind text,p_code text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('equipment',berry_private.emergency_public_equipment(e)||jsonb_build_object('identifier_kind',case when berry_private.emergency_has_plate(e) then 'plate' else 'code' end),'latest',(
  select q.item from (
   select i.inspection_date inspection_day,i.created_at sort_time,1 priority,i.id,
    jsonb_build_object('inspection_date',i.inspection_date,'state',i.state,'photos',berry_private.emergency_public_photos(i)) item
   from public.berry_emergency_inspections i where i.equipment_id=e.id
   union all
   select l.official_date,l.imported_at,0,l.id,jsonb_build_object('inspection_date',l.official_date,'state',case upper(l.state_original)
    when 'OPERATIVO' then 'operational' when 'VENCIDO' then 'expired' when 'USADO' then 'used' when 'DESPRESURIZADO' then 'depressurized'
    when 'SOBREPRESURIZADO' then 'overpressurized' when 'DESHABILITADO' then 'disabled' end,
    'state_label',case when btrim(l.state_original) in('','-') then 'Sin estado consignado' else l.state_original end,'source','legacy','date_column','H','photos','[]'::jsonb)
   from public.berry_emergency_legacy_records l where l.equipment_id=e.id and l.official_date is not null
  ) q order by q.inspection_day desc,q.priority desc,q.sort_time desc,q.id desc limit 1))
 from public.berry_emergency_equipment e where e.kind=p_kind and length(p_code) between 1 and 80
  and berry_private.emergency_code_key(e.code)=berry_private.emergency_code_key(p_code) and berry_private.emergency_available(e);
$$;
revoke all on function public.berry_emergency_cartilla(text,text) from public;
grant execute on function public.berry_emergency_cartilla(text,text) to anon,authenticated;

create or replace function berry_private.emergency_photo_public(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select case when p_path ~ '^published/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$' then exists(
  select 1 from public.berry_emergency_inspections i join public.berry_emergency_equipment e on e.id=i.equipment_id
  where i.id=split_part(p_path,'/',2)::uuid and berry_private.emergency_available(e)
   and berry_private.emergency_public_photos(i) @> jsonb_build_array(jsonb_build_object('path',p_path))
   and not exists(select 1 from public.berry_emergency_inspections n where n.equipment_id=i.equipment_id and (n.inspection_date,n.created_at,n.id)>(i.inspection_date,i.created_at,i.id))
   and not exists(select 1 from public.berry_emergency_legacy_records l where l.equipment_id=i.equipment_id and l.official_date>i.inspection_date)
 ) else false end;
$$;
revoke all on function berry_private.emergency_photo_public(text) from public;
grant execute on function berry_private.emergency_photo_public(text) to anon;
drop policy if exists emergency_latest_photos_public on storage.objects;
create policy emergency_latest_photos_public on storage.objects for select to anon using(bucket_id='berry-emergency-evidence' and berry_private.emergency_photo_public(name));
notify pgrst,'reload schema';
commit;
select public.berry_emergency_identifiers('extinguisher')->>'version' as yo_reviso_cartilla_version;
