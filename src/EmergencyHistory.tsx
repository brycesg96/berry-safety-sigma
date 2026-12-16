import { useEffect, useId, useState } from 'react';
import { ArrowUpRight, FileSpreadsheet, Image, LoaderCircle } from 'lucide-react';
import { Modal } from './components';
import { formatDate } from './model';
import { organizationLabel } from './organization-label';
import { EMERGENCY_STATES, emergencyHistory, emergencyInspection, emergencyImage, emergencyYearLabel } from './emergency-equipment';
import type { EmergencyHistoryItem, EmergencyInspection } from './emergency-equipment';

export function EmergencyHistory({equipmentId,revision,active}:{equipmentId:string;revision:number;active:boolean}){
 const titleId=useId();
 const[page,setPage]=useState(0),[rows,setRows]=useState<EmergencyHistoryItem[]>([]),[count,setCount]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState<EmergencyHistoryItem|null>(null),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(!active)return;
  let current=true;
  setLoading(true);setError('');
  void emergencyHistory(equipmentId,page*10).then(result=>{
   if(current){setRows(result.rows);setCount(result.count);}
  }).catch(problem=>{
   if(current){setRows([]);setError(problem instanceof Error?problem.message:'No pudimos consultar el historial.');}
  }).finally(()=>{if(current)setLoading(false);});
  return()=>{current=false;};
 },[equipmentId,page,revision,retry,active]);
 if(!active)return null;
 return <section className="er-card er-history" aria-labelledby={titleId}>
  <header className="er-history-heading">
   <span className="er-action-icon"><FileSpreadsheet size={19} aria-hidden="true"/></span>
   <div><h2 id={titleId}>Descarga la inspección de este extintor</h2><p>Formato Excel oficial pendiente.</p></div>
  </header>
  {error?<div><p className="error-message" role="alert">{error}</p><button className="button button-outline" onClick={()=>setRetry(value=>value+1)}>Reintentar consulta</button></div>:loading?<p role="status"><LoaderCircle size={17} className="spin"/> Consultando revisiones…</p>:rows.length?<div className="er-history-list">{rows.map(row=><button type="button" className="er-history-item" key={row.id} onClick={()=>setSelected(row)} aria-label={`Ver inspección de ${row.worker_name} del ${formatDate(row.inspection_date)}`}><span><strong>{row.worker_name}</strong><small>{formatDate(row.inspection_date)} · {row.submission_source==='guest'?'Sin cuenta':'Con cuenta'}</small></span><span className={`er-state er-state-${row.state}`}>{EMERGENCY_STATES[row.state]}</span><ArrowUpRight size={18} aria-hidden="true"/></button>)}</div>:<p className="er-muted">Todavía no hay revisiones disponibles para tu cuenta.</p>}
  {count>10&&<div className="er-history-pagination"><span>Página {page+1}</span><button className="button button-outline" disabled={loading||page===0} onClick={()=>setPage(value=>value-1)}>Anterior</button><button className="button button-outline" disabled={loading||(page+1)*10>=count} onClick={()=>setPage(value=>value+1)}>Siguiente</button></div>}
  {selected&&<InspectionDetailLoader id={selected.id} onClose={()=>setSelected(null)}/>}
 </section>;
}
function InspectionDetailLoader({id,onClose}:{id:string;onClose:()=>void}){
 const[row,setRow]=useState<EmergencyInspection|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;setRow(null);setError('');void emergencyInspection(id).then(value=>{if(active)setRow(value);}).catch(problem=>{if(active)setError(problem instanceof Error?problem.message:'No pudimos abrir la inspección.');});return()=>{active=false;};},[id,retry]);
 if(row)return <InspectionDetail inspection={row} onClose={onClose}/>;
 return <Modal title="Detalle de inspección" onClose={onClose}>{error?<><p className="error-message" role="alert">{error}</p><button className="button button-outline" onClick={()=>setRetry(value=>value+1)}>Reintentar detalle</button></>:<p role="status"><LoaderCircle size={17} className="spin"/>Abriendo la inspección…</p>}</Modal>;
}
function InspectionDetail({inspection,onClose}:{inspection:EmergencyInspection;onClose:()=>void}){
 const[images,setImages]=useState<{url:string;name:string;signature:boolean}[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;const urls:string[]=[];setLoading(true);setError('');setImages([]);const files=[...(inspection.signature_path?[{path:inspection.signature_path,name:`Firma de ${inspection.worker_name}`,signature:true}]:[]),...inspection.photos.map(photo=>({...photo,signature:false}))];void Promise.all(files.map(async file=>{const url=await emergencyImage(file.path);if(!active){URL.revokeObjectURL(url);return null;}urls.push(url);return{url,name:file.name,signature:file.signature};})).then(result=>{if(active)setImages(result.filter((image):image is NonNullable<typeof image>=>!!image));}).catch(problem=>{if(active)setError(problem instanceof Error?problem.message:'No pudimos abrir las evidencias.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;urls.forEach(url=>URL.revokeObjectURL(url));};},[inspection.id,retry]);
 const equipment=inspection.equipment_snapshot;
 return <Modal title={`Inspección · ${equipment.code}`} wide onClose={onClose}><div className="er-detail"><span className={`er-state er-state-${inspection.state}`}>{EMERGENCY_STATES[inspection.state]}</span><dl><div><dt>Responsable</dt><dd>{inspection.worker_name}</dd></div>{inspection.submission_source==='guest'&&<div><dt>N° de legajo</dt><dd>{inspection.employee_code}</dd></div>}<div><dt>Fecha de inspección</dt><dd>{formatDate(inspection.inspection_date)}</dd></div><div><dt>Ubicación registrada</dt><dd>{equipment.location}</dd></div><div><dt>N° de serie registrado</dt><dd>{equipment.serial_number||'No indicado'}</dd></div><div><dt>Marca / capacidad</dt><dd>{[equipment.brand,equipment.capacity].filter(Boolean).join(' · ')||'No indicado'}</dd></div><div><dt>Tipo / agente extintor</dt><dd>{equipment.agent||'No indicado'}</dd></div><div><dt>Año de fabricación</dt><dd>{equipment.manufacture_year||'No indicado'}</dd></div><div><dt>Vencimiento</dt><dd>{equipment.expiry_month||'No indicado'}</dd></div><div><dt>Última prueba hidrostática</dt><dd>{equipment.last_hydro_date?formatDate(equipment.last_hydro_date):emergencyYearLabel(equipment.last_hydro_year,equipment.legacy_years?.last_hydro)||'No indicado'}</dd></div><div><dt>Próxima prueba hidrostática</dt><dd>{equipment.next_hydro_date?formatDate(equipment.next_hydro_date):emergencyYearLabel(equipment.next_hydro_year,equipment.legacy_years?.next_hydro,true)||'No indicado'}</dd></div><div><dt>Área registrada</dt><dd>{organizationLabel(equipment.area_name)||'No indicada'}</dd></div></dl><h3>Observaciones</h3><p className="er-notes">{inspection.notes||'Sin observaciones registradas.'}</p>
  {loading?<p role="status"><LoaderCircle size={17} className="spin"/> Abriendo evidencias…</p>:error?<div><p className="error-message" role="alert">{error}</p><button className="button button-outline" onClick={()=>setRetry(value=>value+1)}>Reintentar imágenes</button></div>:<div className="er-detail-images">{images.map(image=><figure key={image.url} className={image.signature?'is-signature':''}><img src={image.url} alt={image.name}/><figcaption><Image size={14} aria-hidden="true"/>{image.signature?'Firma registrada':image.name}</figcaption></figure>)}</div>}
  <div className="modal-actions"><button className="button button-outline" onClick={onClose}>Cerrar</button></div></div></Modal>;
}
