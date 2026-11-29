-- Paso 33. Catálogo público mínimo de prefijos, obtenido del inventario activo.
-- No cambia códigos, equipos, inspecciones ni permisos de lectura del detalle.
begin;
create or replace function public.berry_emergency_code_prefixes(p_kind text)
returns jsonb language sql stable security definer set search_path='' as $$
 with available as (
  select e.code from public.berry_emergency_equipment e
  where e.kind=p_kind and e.enabled and
   (e.area_id is null or exists(
    select 1 from public.berry_organization a join public.berry_organization m on m.id=a.parent_id
    where a.id=e.area_id and a.parent_id=e.management_id and a.enabled and m.enabled
     and a.kind='area' and m.kind='management'))
 ), parsed as (
  select regexp_match(regexp_replace(upper(btrim(code)),'\s+','','g'),
   '^(.*[A-Z])-*([0-9]+(?:-[0-9]+)*)$') parts from available
 ), prefixes as (
  select parts[1] prefix,bool_or(strpos(parts[2],'-')>0) allows_hyphen
  from parsed where parts is not null group by parts[1]
 )
 select jsonb_build_object('version','202611290033','prefixes',coalesce(
  jsonb_agg(jsonb_build_object('prefix',prefix,'allows_hyphen',allows_hyphen) order by prefix),'[]'::jsonb))
 from prefixes;
$$;
revoke all on function public.berry_emergency_code_prefixes(text) from public;
grant execute on function public.berry_emergency_code_prefixes(text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
select public.berry_emergency_code_prefixes('extinguisher')->>'version' as emergency_code_prefixes_version;
