import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, LoaderCircle, Pencil, Plus, RefreshCw, RotateCcw, Search, Tags, Trash2 } from 'lucide-react';
import { Field, Modal } from './components';
import { usePendingChanges } from './manual-save';
import { emergencyNomenclatures, saveEmergencyNomenclature } from './emergency-nomenclatures';
import type { EmergencyNomenclature } from './emergency-nomenclatures';

type Edit={row:EmergencyNomenclature|null;prefix:string;description:string};
export default function EmergencyNomenclatures({onClose}:{onClose:()=>void}){
 const [rows,setRows]=useState<EmergencyNomenclature[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[retry,setRetry]=useState(0),[query,setQuery]=useState('');
 const [edit,setEdit]=useState<Edit|null>(null),[remove,setRemove]=useState<EmergencyNomenclature|null>(null),[busy,setBusy]=useState(false);
 const active=useRef(true),flight=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 useEffect(()=>{let live=true;setLoading(true);setError('');void emergencyNomenclatures('extinguisher').then(value=>{if(live)setRows(value);}).catch(problem=>{if(live)setError(problem.message);}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[retry]);
 const changed=!!edit&&(edit.prefix!==(edit.row?.prefix||'')||edit.description!==(edit.row?.description||''));
 usePendingChanges(changed||busy);
 const valid=!!edit&&/^(?:[A-Z]|[A-Z0-9][A-Z0-9-]*[A-Z])$/.test(edit.prefix)&&edit.prefix.length<=78&&!!edit.description.trim()&&edit.description.trim().length<=120;
 const renaming=!!edit?.row&&edit.row.prefix!==edit.prefix;
 const save=async(row:EmergencyNomenclature|null,prefix:string,description:string,enabled:boolean)=>{
  if(flight.current)return;flight.current=true;setBusy(true);setError('');setNotice('');
  try{
   const result=await saveEmergencyNomenclature('extinguisher',row,prefix,description.trim(),enabled);
   if(!active.current)return;
   setRows(previous=>[...previous.filter(item=>item.prefix!==row?.prefix&&item.prefix!==prefix),result.row].sort((a,b)=>a.prefix.localeCompare(b.prefix)));
   setEdit(null);setRemove(null);setNotice(!enabled?'Nomenclatura eliminada del selector.':result.renamed_equipment?`Nomenclatura actualizada. ${result.renamed_equipment} ${result.renamed_equipment===1?'código de equipo renombrado':'códigos de equipo renombrados'}.`:'Nomenclatura guardada.');
  }catch(problem){if(active.current)setError(problem instanceof Error?problem.message:'No pudimos guardar el cambio.');}
  finally{flight.current=false;if(active.current)setBusy(false);}
 };
 const filtered=rows.filter(row=>`${row.prefix} ${row.description}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()));
 return <Modal title="Nomenclaturas y tipos" wide onClose={()=>{if(!busy)onClose();}}>
  <div className="emergency-nomenclatures">
   {edit?<form onSubmit={event=>{event.preventDefault();if(valid)void save(edit.row,edit.prefix,edit.description,edit.row?.enabled??true);}}>
    <button type="button" className="text-button" disabled={busy} onClick={()=>{setEdit(null);setError('');}}><ArrowLeft size={16}/>Volver a la lista</button>
    <h3>{edit.row?'Editar nomenclatura':'Nueva nomenclatura'}</h3>
    <div className="er-form-grid"><Field label="Nomenclatura" required hint="Letras, números o guiones; termina en una letra.">{props=><input {...props} required autoComplete="off" spellCheck={false} maxLength={78} readOnly={busy} value={edit.prefix} placeholder="Ej. HPF" onChange={event=>setEdit({...edit,prefix:event.target.value.toUpperCase().replace(/\s+/g,'')})}/>}</Field><Field label="Tipo" required hint="Se muestra debajo de la sigla en el selector.">{props=><input {...props} required maxLength={120} readOnly={busy} value={edit.description} placeholder="Ej. Tractores" onChange={event=>setEdit({...edit,description:event.target.value})}/>}</Field></div>
    {renaming&&<div className="emergency-nomenclature-preview" role="status"><strong>{edit.row!.prefix} → {edit.prefix||'…'}</strong><p>Se renombrarán los códigos de {edit.row!.equipment_count} {edit.row!.equipment_count===1?'equipo':'equipos'}. Los números, ceros iniciales y las inspecciones se conservan.</p></div>}
    {error&&<p role="alert" className="error-message">{error}</p>}
    <div className="modal-actions"><button type="button" className="button button-outline" disabled={busy} onClick={()=>{setEdit(null);setError('');}}>Cancelar</button><button type="submit" className="button button-primary" disabled={busy||!valid||!changed}>{busy?<LoaderCircle size={17} className="spin"/>:<Check size={17}/>}Guardar nomenclatura</button></div>
   </form>:remove?<div>
    <h3>¿Eliminar {remove.prefix} del selector?</h3><p className="modal-description">Sus equipos e inspecciones se conservan. Podrás restaurar esta nomenclatura desde aquí.</p>
    {error&&<p role="alert" className="error-message">{error}</p>}
    <div className="modal-actions"><button type="button" className="button button-outline" disabled={busy} onClick={()=>{setRemove(null);setError('');}}>Cancelar</button><button type="button" className="button button-primary" disabled={busy} onClick={()=>void save(remove,remove.prefix,remove.description,false)}>{busy?<LoaderCircle size={17} className="spin"/>:<Trash2 size={17}/>}Eliminar del selector</button></div>
   </div>:<>
    <p className="modal-description">Define las siglas y el tipo de equipo que aparece debajo de cada una.</p>
    <div className="emergency-nomenclature-toolbar"><label className="emergency-nomenclature-search"><Search size={18} aria-hidden="true"/><input type="search" aria-label="Buscar nomenclaturas" placeholder="Buscar sigla o tipo" value={query} onChange={event=>setQuery(event.target.value)}/></label><button type="button" className="button button-primary" disabled={loading||busy||!!error} onClick={()=>{setNotice('');setError('');setEdit({row:null,prefix:'',description:''});}}><Plus size={17}/>Añadir nomenclatura</button></div>
    <button type="button" className="text-button emergency-nomenclature-refresh" disabled={loading||busy} onClick={()=>{setNotice('');setRetry(value=>value+1);}}><RefreshCw size={14}/>Actualizar lista</button>
    {notice&&<p className="emergency-export-notice" role="status"><Check size={17}/>{notice}</p>}
    {loading?<p role="status" className="emergency-export-status"><LoaderCircle size={17} className="spin"/>Cargando nomenclaturas…</p>:error?<div><p className="error-message" role="alert">{error}</p></div>:<ul className="emergency-nomenclature-list" aria-label="Nomenclaturas registradas">{filtered.map(row=><li key={row.prefix}><span className="emergency-nomenclature-mark" aria-hidden="true"><Tags size={19}/></span><div><strong>{row.prefix}</strong>{!row.enabled&&<span className="emergency-nomenclature-retired">Fuera del selector</span>}<p>{row.description}</p><small>{row.equipment_count} {row.equipment_count===1?'equipo':'equipos'}</small></div><div className="emergency-nomenclature-actions"><button type="button" className="icon-button" aria-label={`Editar ${row.prefix}`} title="Editar nomenclatura" disabled={busy} onClick={()=>{setNotice('');setEdit({row,prefix:row.prefix,description:row.description});}}><Pencil size={18}/></button>{row.enabled?<button type="button" className="icon-button" aria-label={`Eliminar ${row.prefix}`} title="Eliminar del selector" disabled={busy} onClick={()=>{setNotice('');setRemove(row);}}><Trash2 size={18}/></button>:<button type="button" className="icon-button" aria-label={`Restaurar ${row.prefix}`} title="Restaurar en el selector" disabled={busy} onClick={()=>void save(row,row.prefix,row.description,true)}><RotateCcw size={18}/></button>}</div></li>)}</ul>}
    {!loading&&!error&&!filtered.length&&<p className="field-hint">No hay nomenclaturas para esta búsqueda.</p>}
   </>}
  </div>
 </Modal>;
}
