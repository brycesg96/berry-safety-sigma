import { supabaseClient } from './supabase';
import type { EmergencyKind } from './emergency-equipment';
import type { EmergencyCodePrefix } from './emergency-codes';

export const NOMENCLATURES_VERSION='202612060035';
export const NOMENCLATURES_CHANGED='berry-emergency-nomenclatures-changed';
export type EmergencyNomenclature=EmergencyCodePrefix & {description:string;enabled:boolean;revision:number;equipment_count:number};
export type EmergencySelection={value:string;is_plate:boolean};
function problem(error:{code?:string}){
 return new Error(error.code==='PGRST202'?'Falta activar el paso 35 en Supabase.':error.code==='40001'?'Esta nomenclatura cambió. Actualiza la lista antes de volver a editarla.':error.code==='23505'?'La sigla o uno de los códigos resultantes ya existe. No se aplicó ningún cambio.':error.code==='42501'?'Tu cuenta no tiene acceso a esta operación.':error.code==='22023'?'Revisa la sigla y el tipo. La sigla debe terminar en una letra.':'No pudimos guardar el cambio. Comprueba la conexión y actualiza la lista antes de reintentar.');
}
export async function emergencyNomenclatures(kind:EmergencyKind){
 const {data,error}=await supabaseClient().rpc('berry_admin_emergency_nomenclatures',{p_kind:kind}).abortSignal(AbortSignal.timeout(15000));
 if(error)throw problem(error);
 if(data?.version!==NOMENCLATURES_VERSION||!Array.isArray(data.rows))throw new Error('No pudimos verificar las nomenclaturas.');
 return data.rows as EmergencyNomenclature[];
}
export async function saveEmergencyNomenclature(kind:EmergencyKind,original:EmergencyNomenclature|null,prefix:string,description:string,enabled:boolean){
 const {data,error}=await supabaseClient().rpc('berry_save_emergency_nomenclature',{p_kind:kind,p_original:original?.prefix??null,p_expected:original?.revision??0,p_prefix:prefix,p_description:description,p_enabled:enabled}).abortSignal(AbortSignal.timeout(20000));
 if(error)throw problem(error);
 if(data?.version!==NOMENCLATURES_VERSION||data.row?.prefix!==prefix)throw new Error('Actualiza la lista para comprobar el resultado del cambio.');
 window.dispatchEvent(new Event(NOMENCLATURES_CHANGED));
 return data as {row:EmergencyNomenclature;renamed_equipment:number};
}
export async function emergencySelection(actor:string,kind:EmergencyKind,signal:AbortSignal):Promise<EmergencySelection|null>{
 const {data,error}=await supabaseClient().rpc('berry_emergency_selection',{p_actor:actor,p_kind:kind}).abortSignal(AbortSignal.any([signal,AbortSignal.timeout(10000)]));
 if(error)throw problem(error);
 if(data?.version!==NOMENCLATURES_VERSION)throw new Error('No pudimos verificar tu última selección.');
 return data.selection&&typeof data.selection.value==='string'&&typeof data.selection.is_plate==='boolean'?data.selection:null;
}
export async function saveEmergencySelection(actor:string,kind:EmergencyKind,selection:EmergencySelection){
 const {error}=await supabaseClient().rpc('berry_save_emergency_selection',{p_actor:actor,p_kind:kind,p_value:selection.value,p_is_plate:selection.is_plate}).abortSignal(AbortSignal.timeout(10000));
 if(error)throw problem(error);
}
