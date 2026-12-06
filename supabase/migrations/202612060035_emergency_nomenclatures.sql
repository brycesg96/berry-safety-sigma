-- Paso 35. Nomenclaturas administrables y última selección de cada cuenta.
-- Los cambios de sigla renombran los códigos de sus equipos dentro de una sola transacción.
begin;
do $$begin if to_regprocedure('public.berry_emergency_cartilla(text,text)') is null then raise exception 'Aplica primero el paso 34';end if;end;$$;

create table if not exists berry_private.emergency_nomenclatures(
 kind text not null check(kind in('extinguisher','eyewash','shower')),
 prefix text not null check(length(prefix) between 1 and 78 and (prefix ~ '^[A-Z]$' or prefix ~ '^[A-Z0-9][A-Z0-9-]*[A-Z]$')),
 description text not null check(length(btrim(description)) between 1 and 120),
 custom_type boolean not null default true,enabled boolean not null default true,
 revision integer not null default 1 check(revision>0),updated_at timestamptz not null default clock_timestamp(),
 updated_by uuid references public.berry_profiles(id),primary key(kind,prefix)
);
create table if not exists berry_private.emergency_prefix_aliases(
 kind text not null,alias text not null,prefix text not null,primary key(kind,alias),
 foreign key(kind,prefix) references berry_private.emergency_nomenclatures(kind,prefix) on update cascade on delete restrict
);
create table if not exists berry_private.emergency_selections(
 actor_id uuid not null references public.berry_profiles(id) on delete cascade,
 kind text not null check(kind in('extinguisher','eyewash','shower')),prefix text,plate text,
 updated_at timestamptz not null default clock_timestamp(),primary key(actor_id,kind),
 foreign key(kind,prefix) references berry_private.emergency_nomenclatures(kind,prefix) on update cascade on delete restrict,
 check((prefix is not null and plate is null) or (prefix is null and length(plate) between 1 and 80))
);
alter table berry_private.emergency_nomenclatures enable row level security;
alter table berry_private.emergency_prefix_aliases enable row level security;
alter table berry_private.emergency_selections enable row level security;
revoke all on berry_private.emergency_nomenclatures,berry_private.emergency_prefix_aliases,berry_private.emergency_selections from public,anon,authenticated;

create or replace function berry_private.emergency_code_parts(p_code text) returns text[] language sql immutable set search_path='' as $$
 select regexp_match(regexp_replace(upper(btrim(p_code)),'\s+','','g'),'^(.*[A-Z])-*([0-9]+(?:-[0-9]+)*)$');
$$;
create or replace function berry_private.emergency_category(p_type text) returns text language sql immutable set search_path='' as $$
 select case p_type when 'Camion' then 'Camiones' when 'Camión' then 'Camiones' when 'Camioneta' then 'Camionetas' when 'Tractor' then 'Tractores'
 when 'Motosoldadora' then 'Maquinaria' when 'Montacargas' then 'Maquinaria' when 'Retroexcavadora' then 'Maquinaria' when 'Torre de luminarias' then 'Equipos móviles' else 'Instalaciones' end;
$$;
create or replace function berry_private.emergency_prefix_rows(p_kind text)
returns table(prefix text,description text,enabled boolean,revision integer,equipment_count integer,allows_hyphen boolean,aliases text[])
language sql stable security definer set search_path='' as $$
 with equipment as (
  select (berry_private.emergency_code_parts(e.code))[1] prefix,(berry_private.emergency_code_parts(e.code))[2] suffix,
   berry_private.emergency_category(e.placement_kind) category,berry_private.emergency_available(e) available
  from public.berry_emergency_equipment e where e.kind=p_kind and not berry_private.emergency_has_plate(e)
 ), parsed as (
  select prefix,count(*)::integer equipment_count,bool_or(available) available,bool_or(strpos(suffix,'-')>0) allows_hyphen,
   string_agg(distinct category,' · ' order by category) description from equipment where prefix is not null group by prefix
 ), combined as (
  select n.prefix,case when n.custom_type then n.description else coalesce(p.description,n.description) end description,n.enabled,n.revision,
   coalesce(p.equipment_count,0) equipment_count,coalesce(p.allows_hyphen,false) allows_hyphen
  from berry_private.emergency_nomenclatures n left join parsed p on p.prefix=n.prefix where n.kind=p_kind
  union all
  select p.prefix,p.description,p.available,0,p.equipment_count,p.allows_hyphen from parsed p
  where not exists(select 1 from berry_private.emergency_nomenclatures n where n.kind=p_kind and n.prefix=p.prefix)
   and not exists(select 1 from berry_private.emergency_prefix_aliases a where a.kind=p_kind and a.alias=p.prefix)
 ) select c.prefix,c.description,c.enabled,c.revision,c.equipment_count,c.allows_hyphen,
  coalesce((select array_agg(a.alias order by a.alias) from berry_private.emergency_prefix_aliases a where a.kind=p_kind and a.prefix=c.prefix and a.alias<>c.prefix),'{}'::text[])
 from combined c order by c.prefix;
$$;
-- Seed known namespaces only once; reapplying never restores a retired or renamed option.
insert into berry_private.emergency_nomenclatures(kind,prefix,description,custom_type,enabled)
 select k.kind,r.prefix,r.description,false,r.enabled from (values('extinguisher'),('eyewash'),('shower')) k(kind)
 cross join lateral berry_private.emergency_prefix_rows(k.kind) r where r.revision=0 on conflict do nothing;
insert into berry_private.emergency_nomenclatures(kind,prefix,description,custom_type)
 select 'extinguisher','HPF','Instalaciones',false
 where not exists(select 1 from berry_private.emergency_prefix_aliases where kind='extinguisher' and alias='HPF') on conflict do nothing;

create or replace function public.berry_emergency_identifiers(p_kind text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('version','202612060035','prefixes',coalesce(jsonb_agg(jsonb_build_object('prefix',r.prefix,'allows_hyphen',r.allows_hyphen,'description',r.description,'aliases',r.aliases) order by r.prefix),'[]'::jsonb))
 from berry_private.emergency_prefix_rows(p_kind) r where r.enabled;
$$;
create or replace function public.berry_admin_emergency_nomenclatures(p_kind text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform berry_private.require_admin();
 if p_kind not in('extinguisher','eyewash','shower') or p_kind is null then raise exception 'INVALID_NOMENCLATURE' using errcode='22023';end if;
 return jsonb_build_object('version','202612060035','rows',coalesce((select jsonb_agg(to_jsonb(r) order by r.prefix) from berry_private.emergency_prefix_rows(p_kind) r),'[]'::jsonb));
end;$$;
create or replace function public.berry_save_emergency_nomenclature(p_kind text,p_original text,p_expected integer,p_prefix text,p_description text,p_enabled boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=berry_private.require_admin();old berry_private.emergency_nomenclatures;row record;new_prefix text:=regexp_replace(upper(btrim(p_prefix)),'\s+','','g');affected integer:=0;
begin
 if p_kind is null or p_kind not in('extinguisher','eyewash','shower') or p_expected is null or p_expected<0 or p_enabled is null
  or new_prefix is null or length(new_prefix) not between 1 and 78 or not(new_prefix ~ '^[A-Z]$' or new_prefix ~ '^[A-Z0-9][A-Z0-9-]*[A-Z]$')
  or length(coalesce(btrim(p_description),'')) not between 1 and 120 then raise exception 'INVALID_NOMENCLATURE' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('emergency-prefix:'||p_kind,35));
 if p_original is null then
  if p_expected<>0 then raise exception 'NOMENCLATURE_CONFLICT' using errcode='40001';end if;
  if exists(select 1 from berry_private.emergency_prefix_rows(p_kind) r where r.prefix=new_prefix)
   or exists(select 1 from berry_private.emergency_prefix_aliases a where a.kind=p_kind and a.alias=new_prefix) then raise exception 'NOMENCLATURE_EXISTS' using errcode='23505';end if;
  insert into berry_private.emergency_nomenclatures(kind,prefix,description,enabled,updated_by) values(p_kind,new_prefix,btrim(p_description),p_enabled,actor);
 else
  select * into old from berry_private.emergency_nomenclatures n where n.kind=p_kind and n.prefix=p_original for update;
  if not found then
   select * into row from berry_private.emergency_prefix_rows(p_kind) r where r.prefix=p_original;
   if row is null or p_expected<>0 then raise exception 'NOMENCLATURE_CONFLICT' using errcode='40001';end if;
   insert into berry_private.emergency_nomenclatures(kind,prefix,description,enabled,custom_type,updated_by) values(p_kind,p_original,row.description,row.enabled,false,actor) returning * into old;
  elsif old.revision<>p_expected then raise exception 'NOMENCLATURE_CONFLICT' using errcode='40001';end if;
  if new_prefix<>p_original then
   if exists(select 1 from berry_private.emergency_prefix_rows(p_kind) r where r.prefix=new_prefix)
    or exists(select 1 from berry_private.emergency_prefix_aliases a where a.kind=p_kind and a.alias=new_prefix and a.prefix<>p_original) then raise exception 'NOMENCLATURE_EXISTS' using errcode='23505';end if;
   if exists(select 1 from public.berry_emergency_equipment e where e.kind=p_kind and not berry_private.emergency_has_plate(e)
    and (berry_private.emergency_code_parts(e.code))[1]=p_original and length(new_prefix||'-'||(berry_private.emergency_code_parts(e.code))[2])>80) then raise exception 'EQUIPMENT_CODE_TOO_LONG' using errcode='22023';end if;
   insert into berry_private.emergency_prefix_aliases(kind,alias,prefix) values(p_kind,p_original,p_original) on conflict do nothing;
  end if;
  update berry_private.emergency_nomenclatures n set prefix=new_prefix,description=btrim(p_description),custom_type=true,enabled=p_enabled,
   revision=n.revision+1,updated_at=clock_timestamp(),updated_by=actor where n.kind=p_kind and n.prefix=p_original;
  if new_prefix<>p_original then
   update public.berry_emergency_equipment e set code=new_prefix||'-'||(berry_private.emergency_code_parts(e.code))[2],revision=e.revision+1,updated_at=clock_timestamp(),updated_by=actor
    where e.kind=p_kind and not berry_private.emergency_has_plate(e) and (berry_private.emergency_code_parts(e.code))[1]=p_original;
   get diagnostics affected=row_count;
  end if;
 end if;
 return jsonb_build_object('version','202612060035','row',(select to_jsonb(r) from berry_private.emergency_prefix_rows(p_kind) r where r.prefix=new_prefix),'renamed_equipment',affected);
end;$$;

create or replace function berry_private.emergency_resolve_prefix(p_kind text,p_prefix text) returns text
language sql stable security definer set search_path='' as $$
 select coalesce((select n.prefix from berry_private.emergency_nomenclatures n where n.kind=p_kind and n.prefix=p_prefix),
  (select a.prefix from berry_private.emergency_prefix_aliases a where a.kind=p_kind and a.alias=p_prefix),p_prefix);
$$;
create or replace function berry_private.emergency_resolve_code(p_kind text,p_code text) returns text
language plpgsql stable security definer set search_path='' as $$
declare parts text[]:=berry_private.emergency_code_parts(p_code);canonical text;
begin
 if parts is null or exists(select 1 from public.berry_emergency_equipment e where e.kind=p_kind and berry_private.emergency_code_key(e.code)=berry_private.emergency_code_key(p_code)) then return p_code;end if;
 canonical:=berry_private.emergency_resolve_prefix(p_kind,parts[1]);
 return case when canonical=parts[1] then p_code else canonical||'-'||parts[2] end;
end;$$;
create or replace function berry_private.emergency_canonical_code() returns trigger
language plpgsql security definer set search_path='' as $$
declare parts text[];canonical text;
begin
 if (tg_op='INSERT' and new.identifier_kind is null) or berry_private.emergency_has_plate(new) then return new;end if;
 parts:=berry_private.emergency_code_parts(new.code);
 if parts is not null then
  canonical:=berry_private.emergency_resolve_prefix(new.kind,parts[1]);
  if canonical<>parts[1] then new.code:=canonical||'-'||parts[2];end if;
 end if;
 return new;
end;$$;
drop trigger if exists emergency_canonical_code on public.berry_emergency_equipment;
create trigger emergency_canonical_code before insert or update of code,identifier_kind,placement_kind,classification on public.berry_emergency_equipment for each row execute function berry_private.emergency_canonical_code();

create or replace function berry_private.emergency_selection_actor(p_actor uuid) returns uuid
language plpgsql stable security definer set search_path='' as $$
begin
 if p_actor is null or auth.uid() is distinct from p_actor or not exists(select 1 from public.berry_profiles p where p.id=p_actor and p.enabled and not p.must_change_password) then raise exception 'NOT_ALLOWED' using errcode='42501';end if;
 return p_actor;
end;$$;
create or replace function public.berry_emergency_selection(p_actor uuid,p_kind text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 perform berry_private.emergency_selection_actor(p_actor);
 return jsonb_build_object('version','202612060035','selection',(
  select jsonb_build_object('value',coalesce(s.prefix,s.plate),'is_plate',s.plate is not null) from berry_private.emergency_selections s
  where s.actor_id=p_actor and s.kind=p_kind and (exists(select 1 from berry_private.emergency_nomenclatures n where n.kind=s.kind and n.prefix=s.prefix and n.enabled)
   or exists(select 1 from public.berry_emergency_equipment e where e.kind=s.kind and e.code=s.plate and berry_private.emergency_has_plate(e) and berry_private.emergency_available(e)))));
end;$$;
create or replace function public.berry_save_emergency_selection(p_actor uuid,p_kind text,p_value text,p_is_plate boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare value text:=regexp_replace(upper(btrim(p_value)),'\s+','','g');row record;
begin
 perform berry_private.emergency_selection_actor(p_actor);
 if p_kind is null or p_kind not in('extinguisher','eyewash','shower') or p_is_plate is null or value is null or length(value) not between 1 and 80 then raise exception 'INVALID_SELECTION' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('emergency-prefix:'||p_kind,35));
 if p_is_plate then
  select e.code into value from public.berry_emergency_equipment e where e.kind=p_kind and berry_private.emergency_code_key(e.code)=berry_private.emergency_code_key(value) and berry_private.emergency_has_plate(e) and berry_private.emergency_available(e);
  if value is null then raise exception 'INVALID_SELECTION' using errcode='22023';end if;
 else
  value:=berry_private.emergency_resolve_prefix(p_kind,value);
  select * into row from berry_private.emergency_prefix_rows(p_kind) r where r.prefix=value and r.enabled;
  if row is null then raise exception 'INVALID_SELECTION' using errcode='22023';end if;
  insert into berry_private.emergency_nomenclatures(kind,prefix,description,custom_type,updated_by) values(p_kind,value,row.description,false,p_actor) on conflict do nothing;
 end if;
 insert into berry_private.emergency_selections(actor_id,kind,prefix,plate) values(p_actor,p_kind,case when not p_is_plate then value end,case when p_is_plate then value end)
 on conflict(actor_id,kind) do update set prefix=excluded.prefix,plate=excluded.plate,updated_at=clock_timestamp();
 return public.berry_emergency_selection(p_actor,p_kind);
end;$$;

revoke all on function berry_private.emergency_code_parts(text),berry_private.emergency_category(text),berry_private.emergency_prefix_rows(text),berry_private.emergency_resolve_prefix(text,text),berry_private.emergency_resolve_code(text,text),berry_private.emergency_canonical_code(),berry_private.emergency_selection_actor(uuid) from public,anon,authenticated;
revoke all on function public.berry_admin_emergency_nomenclatures(text),public.berry_save_emergency_nomenclature(text,text,integer,text,text,boolean),public.berry_emergency_selection(uuid,text),public.berry_save_emergency_selection(uuid,text,text,boolean) from public,anon;
grant execute on function public.berry_admin_emergency_nomenclatures(text),public.berry_save_emergency_nomenclature(text,text,integer,text,text,boolean),public.berry_emergency_selection(uuid,text),public.berry_save_emergency_selection(uuid,text,text,boolean) to authenticated;
-- Public catalogue exposes only names, type labels and number formats.
revoke all on function public.berry_emergency_identifiers(text) from public;
grant execute on function public.berry_emergency_identifiers(text) to anon,authenticated;

-- Old labels continue to resolve to the same equipment after a rename.
create or replace function public.berry_emergency_lookup(p_kind text,p_code text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('equipment',berry_private.emergency_public_equipment(e),'latest',(
  select q.item from (
   select i.inspection_date inspection_day,i.created_at sort_time,1 priority,jsonb_build_object('inspection_date',i.inspection_date,'state',i.state) item
   from public.berry_emergency_inspections i where i.equipment_id=e.id
   union all
   select l.official_date,l.imported_at,0,jsonb_build_object('inspection_date',l.official_date,'state',case upper(l.state_original)
    when 'OPERATIVO' then 'operational' when 'VENCIDO' then 'expired' when 'USADO' then 'used' when 'DESPRESURIZADO' then 'depressurized'
    when 'SOBREPRESURIZADO' then 'overpressurized' when 'DESHABILITADO' then 'disabled' end,
    'state_label',case when btrim(l.state_original) in('','-') then 'Sin estado consignado' else l.state_original end,'source','legacy','date_column','H')
   from public.berry_emergency_legacy_records l where l.equipment_id=e.id and l.official_date is not null
  ) q order by q.inspection_day desc,q.priority desc,q.sort_time desc limit 1))
 from public.berry_emergency_equipment e
 where e.kind=p_kind and length(p_code) between 1 and 80 and berry_private.emergency_code_key(e.code)=berry_private.emergency_code_key(berry_private.emergency_resolve_code(p_kind,p_code)) and e.enabled
 and (e.area_id is null or exists(select 1 from public.berry_organization a join public.berry_organization m on m.id=a.parent_id
  where a.id=e.area_id and a.parent_id=e.management_id and a.enabled and m.enabled and a.kind='area' and m.kind='management'));
$$;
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
  and berry_private.emergency_code_key(e.code)=berry_private.emergency_code_key(berry_private.emergency_resolve_code(p_kind,p_code)) and berry_private.emergency_available(e);
$$;
commit;
select public.berry_emergency_identifiers('extinguisher')->>'version' as emergency_nomenclatures_version;
