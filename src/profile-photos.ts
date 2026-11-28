import { supabaseClient } from './supabase';
import type { CloudProfile } from './cloud-account';

type CacheEntry={promise:Promise<string>;controller:AbortController;url?:string};
const cache=new Map<string,CacheEntry>(),listeners=new Set<()=>void>();
let scope='',epoch=0;
const overrides=new Map<string,{path:string|null;revision:number}>();
export const avatarCacheVersion=()=>epoch;
export function subscribeAvatars(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
function emit(){epoch++;listeners.forEach(listener=>listener());}
export function setAvatarSession(userId:string){
 if(scope===userId)return;
 scope=userId;for(const entry of cache.values()){entry.controller.abort();if(entry.url)URL.revokeObjectURL(entry.url);}cache.clear();overrides.clear();emit();
}
export function avatarOverride(userId:string|undefined){return userId?overrides.get(userId):undefined;}
export function publishAvatar(profile:Pick<CloudProfile,'id'|'avatar_path'|'avatar_revision'>){
 overrides.set(profile.id,{path:profile.avatar_path||null,revision:profile.avatar_revision||0});
 for(const[key,entry]of cache)if(key.startsWith(profile.id+'/')){entry.controller.abort();if(entry.url)URL.revokeObjectURL(entry.url);cache.delete(key);}
 emit();
}
export async function avatarImage(path:string):Promise<string>{
 if(!scope||!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i.test(path))throw new Error('Foto no disponible.');
 const known=cache.get(path);if(known)return known.promise;
 const actor=scope,controller=new AbortController();
 const entry:CacheEntry={controller,promise:Promise.resolve('')};
 entry.promise=(async()=>{
  const {data,error}=await supabaseClient().storage.from('berry-profile-photos').download(path,{}, {signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
  if(error||!data||controller.signal.aborted||scope!==actor)throw new Error('Foto no disponible.');
  const url=URL.createObjectURL(data);entry.url=url;return url;
 })().catch(error=>{if(cache.get(path)===entry)cache.delete(path);throw error;});
 cache.set(path,entry);
 if(cache.size>128){const candidate=[...cache.entries()].find(([key,item])=>key!==path&&item.url);if(candidate){URL.revokeObjectURL(candidate[1].url!);cache.delete(candidate[0]);}}
 return entry.promise;
}
export type ProfilePhotoIntent={id:string;expected:number;uploaded:boolean;path?:string};
export type AvatarProfile=CloudProfile&{avatar_path:string|null;avatar_revision:number};
function failure(error:{code?:string;message?:string}){
 if(error.code==='40001'||error.message?.includes('PHOTO_CONFLICT'))return new Error('Tu foto cambió en otra sesión. Descarta este intento, revisa la foto actual y vuelve a guardar si quieres cambiarla.');
 if(error.message?.includes('PHOTO_RATE_LIMIT'))return new Error('Has cambiado la foto varias veces. Espera unos minutos y vuelve a intentarlo.');
 if(error.message?.includes('PHOTO_EXPIRED'))return new Error('Venció el tiempo de este cambio. Descarta el intento y elige la foto otra vez.');
 return new Error('No pudimos confirmar tu foto. Conservamos el encuadre para que puedas reintentar.');
}
function profile(value:unknown,expectedId:string):AvatarProfile{
 const row=value as AvatarProfile|null;
 if(!row||row.id!==expectedId||!Number.isInteger(row.avatar_revision)||row.avatar_revision<0||row.avatar_path!==null&&(typeof row.avatar_path!=='string'||!row.avatar_path.startsWith(expectedId+'/')))throw new Error('No pudimos verificar la foto guardada.');
 return row;
}
export async function profilePhotosReady(){
 const{data,error}=await supabaseClient().rpc('berry_profile_photo_status').abortSignal(AbortSignal.timeout(15000));
 if(error?.code==='PGRST202')return false;if(error)throw new Error('No pudimos comprobar la carga de fotos.');
 return data?.version==='202611280032';
}
export async function currentAvatar(userId:string){
 const{data,error}=await supabaseClient().from('berry_profiles').select('*').eq('id',userId).abortSignal(AbortSignal.timeout(15000)).maybeSingle();
 if(error)throw failure(error);return profile(data,userId);
}
export async function saveProfilePhoto(userId:string,blob:Blob,intent:ProfilePhotoIntent,isCurrent:()=>boolean){
 if(blob.type!=='image/jpeg'||blob.size<1||blob.size>262144)throw new Error('La foto no tiene el formato o tamaño esperado. Elige otra imagen.');
 const client=supabaseClient();
 if(!isCurrent())throw new Error('La sesión cambió.');
 const{data,error}=await client.rpc('berry_begin_profile_photo',{p_id:intent.id,p_expected:intent.expected}).abortSignal(AbortSignal.timeout(20000));
 if(!isCurrent())throw new Error('La sesión cambió.');
 if(error)throw failure(error);
 const path=userId+'/'+intent.id+'.jpg';
 if(data?.id!==intent.id||data.path!==path)throw new Error('No pudimos verificar el destino de la foto.');
 intent.path=path;
 if(!data.completed&&!intent.uploaded){
  const upload=await client.storage.from('berry-profile-photos').upload(path,blob,{contentType:'image/jpeg',upsert:false});
  if(!isCurrent())throw new Error('La sesión cambió.');
  if(upload.error&&!['409','Duplicate'].includes(String((upload.error as {statusCode?:string}).statusCode||upload.error.name)))throw failure(upload.error);
  intent.uploaded=true;
 }
 const result=await client.rpc('berry_finish_profile_photo',{p_id:intent.id}).abortSignal(AbortSignal.timeout(20000));
 if(!isCurrent())throw new Error('La sesión cambió.');
 if(result.error)throw failure(result.error);
 const saved=profile(result.data,userId);publishAvatar(saved);return saved;
}
export async function removeProfilePhoto(userId:string,expected:number,isCurrent:()=>boolean){
 if(!isCurrent())throw new Error('La sesión cambió.');
 const result=await supabaseClient().rpc('berry_remove_profile_photo',{p_expected:expected}).abortSignal(AbortSignal.timeout(15000));
 if(!isCurrent())throw new Error('La sesión cambió.');
 if(result.error){
  if(result.error.code==='40001'){
   const latest=await currentAvatar(userId);if(isCurrent()&&!latest.avatar_path&&latest.avatar_revision>expected){publishAvatar(latest);return latest;}
  }
  throw failure(result.error);
 }
 const saved=profile(result.data,userId);publishAvatar(saved);return saved;
}
export async function discardAvatarFile(path?:string){
 if(!path||!scope||!path.startsWith(scope+'/'))return;
 await supabaseClient().storage.from('berry-profile-photos').remove([path]).catch(()=>{});
}
