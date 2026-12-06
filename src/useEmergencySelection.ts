import { useEffect, useRef } from 'react';
import type { EmergencyKind } from './emergency-equipment';
import type { EmergencyCodePrefix } from './emergency-codes';
import { splitEmergencyCode } from './emergency-codes';
import { emergencySelection, saveEmergencySelection } from './emergency-nomenclatures';
import type { EmergencySelection } from './emergency-nomenclatures';

type Cached={selection:EmergencySelection;pending:boolean};
const key=(actor:string,kind:EmergencyKind)=>`berry-emergency-selection-v1:${actor}:${kind}`;
const equal=(a?:EmergencySelection|null,b?:EmergencySelection|null)=>a?.value===b?.value&&a?.is_plate===b?.is_plate;
function read(actor:string,kind:EmergencyKind):Cached|null{
 try{const value=JSON.parse(localStorage.getItem(key(actor,kind))||'null');return value&&typeof value.selection?.value==='string'&&typeof value.selection.is_plate==='boolean'?value:null;}catch{return null;}
}
function write(actor:string,kind:EmergencyKind,value:Cached){try{localStorage.setItem(key(actor,kind),JSON.stringify(value));}catch{/* Account preferences also live on the server. */}}
// Serialize explicit choices, never numeric keystrokes. p_actor also binds queued saves
// to their original account if authentication changes while a request is waiting.
const queues=new Map<string,Promise<void>>();
function persist(actor:string,kind:EmergencyKind,selection:EmergencySelection){
 const id=key(actor,kind),queued=(queues.get(id)||Promise.resolve()).catch(()=>{}).then(async()=>{
  await saveEmergencySelection(actor,kind,selection);
  if(equal(read(actor,kind)?.selection,selection))write(actor,kind,{selection,pending:false});
 }).catch(()=>{/* Keep the local pending choice for the next visit. */});
 queues.set(id,queued);void queued.finally(()=>{if(queues.get(id)===queued)queues.delete(id);});
}
export function useEmergencySelection({actor,kind,prefixes,managed,onRestore,blocked=false}:{actor?:string;kind:EmergencyKind;prefixes:EmergencyCodePrefix[]|null;managed:boolean;onRestore:(value:string,plate:boolean)=>void;blocked?:boolean}){
 const restore=useRef(onRestore);restore.current=onRestore;
 const interacting=useRef(blocked);interacting.current=blocked;
 const rows=useRef(prefixes);rows.current=prefixes;
 const guest=useRef(new Map<EmergencyKind,EmergencySelection>()),scope=actor||'guest';
 const state=useRef<{scope:string;kind:EmergencyKind;initialized:boolean;touched:boolean;recorded:boolean;selection:EmergencySelection|null}>({scope,kind,initialized:false,touched:false,recorded:false,selection:null});
 const validate=(choice:EmergencySelection|null)=>{
  if(choice?.is_plate)return choice;
  const found=rows.current?.find(row=>row.prefix===choice?.value||row.aliases?.includes(choice?.value||''));
  return found?{value:found.prefix,is_plate:false}:{value:rows.current?.find(row=>row.prefix==='HPF')?.prefix||rows.current?.[0]?.prefix||'',is_plate:false};
 };
 const apply=(choice:EmergencySelection|null)=>{
  const valid=validate(choice);state.current.selection=valid;state.current.recorded=!actor||equal(read(actor,kind)?.selection,valid);
  restore.current(valid.value?(valid.is_plate?valid.value:valid.value+'-'):'',valid.is_plate);
 };
 useEffect(()=>{
  if(state.current.scope!==scope||state.current.kind!==kind)state.current={scope,kind,initialized:false,touched:false,recorded:false,selection:null};
  if(!prefixes||state.current.initialized)return;
  state.current.initialized=true;
  apply(actor?read(actor,kind)?.selection||null:guest.current.get(kind)||null);
 },[scope,kind,prefixes]);
 useEffect(()=>{
  if(!actor||!managed)return;
  const controller=new AbortController(),cached=read(actor,kind);
  if(cached?.pending){const choice=validate(cached.selection);write(actor,kind,{selection:choice,pending:true});persist(actor,kind,choice);return;}
  void emergencySelection(actor,kind,controller.signal).then(choice=>{
   if(controller.signal.aborted||state.current.scope!==scope||state.current.kind!==kind||state.current.touched||interacting.current)return;
   if(choice)write(actor,kind,{selection:choice,pending:false});
   if(rows.current)apply(choice);
  }).catch(()=>{/* A cached account choice or HPF remains usable offline. */});
  return()=>controller.abort();
 },[actor,kind,managed,scope]);
 return (code:string,plate=false)=>{
  state.current.touched=true;
  const value=plate?code:splitEmergencyCode(code)?.prefix;
  if(!value)return;
  const choice={value,is_plate:plate};
  if(equal(state.current.selection,choice)&&state.current.recorded)return;
  state.current.selection=choice;state.current.recorded=true;
  if(actor){write(actor,kind,{selection:choice,pending:managed});if(managed)persist(actor,kind,choice);}
  else guest.current.set(kind,choice);
 };
}
