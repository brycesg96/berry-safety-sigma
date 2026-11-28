-- Paso 32. Fotos de perfil privadas, con propietario verificado y publicación atómica.
begin;
alter table public.berry_profiles add column if not exists avatar_path text,
 add column if not exists avatar_revision integer not null default 0;
do $$begin
 if not exists(select 1 from pg_constraint where conrelid='public.berry_profiles'::regclass and conname='berry_profile_photo_path') then
  alter table public.berry_profiles add constraint berry_profile_photo_path check(avatar_revision>=0 and
   (avatar_path is null or (avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' and split_part(avatar_path,'/',1)=id::text)));
 end if;
end;$$;
revoke update(avatar_path,avatar_revision) on public.berry_profiles from public,anon,authenticated;
create table if not exists berry_private.profile_photo_intents(
 id uuid primary key,user_id uuid not null references public.berry_profiles(id),
 expected_revision integer not null,path text not null unique,created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default clock_timestamp()+interval '30 minutes',completed_at timestamptz
);
alter table berry_private.profile_photo_intents enable row level security;
revoke all on berry_private.profile_photo_intents from public,anon,authenticated;
create index if not exists profile_photo_intents_user on berry_private.profile_photo_intents(user_id,created_at desc);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('berry-profile-photos','berry-profile-photos',false,262144,array['image/jpeg'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.berry_profile_photo_status() returns jsonb
language sql stable set search_path='' as $$select jsonb_build_object('version','202611280032','private',true,'max_bytes',262144,'image_size',320);$$;
revoke all on function public.berry_profile_photo_status() from public,anon;
grant execute on function public.berry_profile_photo_status() to authenticated;

create or replace function public.berry_begin_profile_photo(p_id uuid,p_expected integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=berry_private.require_ready();v_profile public.berry_profiles;v_intent berry_private.profile_photo_intents;
begin
 if p_id is null or p_expected is null or p_expected<0 then raise exception 'INVALID_PROFILE_PHOTO' using errcode='22023';end if;
 select * into v_profile from public.berry_profiles where id=v_actor for update;
 if not berry_private.is_enabled() then raise exception 'ACCOUNT_NOT_READY' using errcode='42501';end if;
 select * into v_intent from berry_private.profile_photo_intents where id=p_id;
 if found then
  if v_intent.user_id<>v_actor then raise exception 'PHOTO_DENIED' using errcode='42501';end if;
  if v_intent.expected_revision<>p_expected then raise exception 'PHOTO_CONFLICT' using errcode='40001';end if;
  if v_intent.completed_at is null and v_intent.expires_at<clock_timestamp() then raise exception 'PHOTO_EXPIRED' using errcode='22023';end if;
 else
  if v_profile.avatar_revision<>p_expected then raise exception 'PHOTO_CONFLICT' using errcode='40001';end if;
  if (select count(*) from berry_private.profile_photo_intents where user_id=v_actor and created_at>clock_timestamp()-interval '1 hour')>=12 then
   raise exception 'PHOTO_RATE_LIMIT' using errcode='54000';
  end if;
  insert into berry_private.profile_photo_intents(id,user_id,expected_revision,path)
   values(p_id,v_actor,p_expected,v_actor::text||'/'||p_id::text||'.jpg') returning * into v_intent;
 end if;
 return jsonb_build_object('id',p_id,'path',v_intent.path,'completed',v_intent.completed_at is not null);
end;$$;
revoke all on function public.berry_begin_profile_photo(uuid,integer) from public,anon;
grant execute on function public.berry_begin_profile_photo(uuid,integer) to authenticated;

create or replace function berry_private.profile_photo_upload_allowed(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select berry_private.is_enabled() and exists(
  select 1 from berry_private.profile_photo_intents i join public.berry_profiles p on p.id=i.user_id
  where i.user_id=auth.uid() and i.path=p_path and i.completed_at is null and i.expires_at>clock_timestamp() and p.avatar_revision=i.expected_revision
 );
$$;
revoke all on function berry_private.profile_photo_upload_allowed(text) from public,anon;
grant execute on function berry_private.profile_photo_upload_allowed(text) to authenticated;

drop policy if exists profile_photos_insert on storage.objects;
create policy profile_photos_insert on storage.objects for insert to authenticated with check(
 bucket_id='berry-profile-photos' and berry_private.profile_photo_upload_allowed(name)
);
drop policy if exists profile_photos_read on storage.objects;
create policy profile_photos_read on storage.objects for select to authenticated using(
 bucket_id='berry-profile-photos' and berry_private.is_enabled() and
 (split_part(name,'/',1)=auth.uid()::text or exists(select 1 from public.berry_profiles p where p.avatar_path=name and p.enabled and p.deleted_at is null))
);
drop policy if exists profile_photos_delete on storage.objects;
create policy profile_photos_delete on storage.objects for delete to authenticated using(
 bucket_id='berry-profile-photos' and berry_private.is_enabled() and split_part(name,'/',1)=auth.uid()::text
 and not exists(select 1 from public.berry_profiles p where p.id=auth.uid() and p.avatar_path=name)
);

create or replace function public.berry_finish_profile_photo(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=berry_private.require_ready();v_profile public.berry_profiles;v_intent berry_private.profile_photo_intents;v_object storage.objects;
begin
 select * into v_profile from public.berry_profiles where id=v_actor for update;
 if not berry_private.is_enabled() then raise exception 'ACCOUNT_NOT_READY' using errcode='42501';end if;
 select * into v_intent from berry_private.profile_photo_intents where id=p_id for update;
 if not found or v_intent.user_id<>v_actor then raise exception 'PHOTO_DENIED' using errcode='42501';end if;
 if v_intent.completed_at is null then
  if v_intent.expires_at<clock_timestamp() then raise exception 'PHOTO_EXPIRED' using errcode='22023';end if;
  if v_profile.avatar_revision<>v_intent.expected_revision then raise exception 'PHOTO_CONFLICT' using errcode='40001';end if;
  select * into v_object from storage.objects where bucket_id='berry-profile-photos' and name=v_intent.path;
  if not found then raise exception 'PHOTO_NOT_STORED' using errcode='22023';end if;
  if coalesce(v_object.metadata->>'mimetype','')<>'image/jpeg' or coalesce((v_object.metadata->>'size')::bigint,0) not between 1 and 262144 then raise exception 'INVALID_PROFILE_PHOTO' using errcode='22023';end if;
  update public.berry_profiles set avatar_path=v_intent.path,avatar_revision=avatar_revision+1 where id=v_actor returning * into v_profile;
  update berry_private.profile_photo_intents set completed_at=clock_timestamp() where id=p_id;
 end if;
 return to_jsonb(v_profile)-'credentials_valid_after';
end;$$;
revoke all on function public.berry_finish_profile_photo(uuid) from public,anon;
grant execute on function public.berry_finish_profile_photo(uuid) to authenticated;

create or replace function public.berry_remove_profile_photo(p_expected integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=berry_private.require_ready();v_profile public.berry_profiles;
begin
 select * into v_profile from public.berry_profiles where id=v_actor for update;
 if not berry_private.is_enabled() then raise exception 'ACCOUNT_NOT_READY' using errcode='42501';end if;
 if p_expected is null or v_profile.avatar_revision<>p_expected then raise exception 'PHOTO_CONFLICT' using errcode='40001';end if;
 if v_profile.avatar_path is not null then
  update public.berry_profiles set avatar_path=null,avatar_revision=avatar_revision+1 where id=v_actor returning * into v_profile;
 end if;
 return to_jsonb(v_profile)-'credentials_valid_after';
end;$$;
revoke all on function public.berry_remove_profile_photo(integer) from public,anon;
grant execute on function public.berry_remove_profile_photo(integer) to authenticated;
notify pgrst,'reload schema';
commit;
select public.berry_profile_photo_status()->>'version' as profile_photo_version;
