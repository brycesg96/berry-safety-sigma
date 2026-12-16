import { useEffect, useRef, useState } from 'react';
import { Camera, LoaderCircle, Maximize2 } from 'lucide-react';
import { emergencyPublicImage } from './emergency-equipment';
import { PhotoViewer } from './PhotoViewer';
import type { Evidence } from './model';

type Photo={name:string;path:string};
export function EmergencyLatestPhotos({photos=[],active,onRefresh}:{photos?:Photo[];active:boolean;onRefresh:()=>void}){
 const [images,setImages]=useState<Evidence[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0),[selected,setSelected]=useState<Evidence|null>(null);
 const key=photos.map(photo=>photo.path).join('|'),loaded=useRef(''),kept=useRef<string[]>([]);
 useEffect(()=>{setImages([]);setSelected(null);setError('');loaded.current='';kept.current.forEach(url=>URL.revokeObjectURL(url));kept.current=[];},[key]);
 useEffect(()=>()=>{kept.current.forEach(url=>URL.revokeObjectURL(url));},[]);
 useEffect(()=>{
  if(!active||!key||loaded.current===key)return;
  let live=true,keep=false;const urls:string[]=[],controller=new AbortController();setLoading(true);setError('');
  void Promise.all(photos.map(async photo=>{const url=await emergencyPublicImage(photo.path,controller.signal);if(!live){URL.revokeObjectURL(url);return null;}urls.push(url);return{id:photo.path,name:photo.name,data:url};})).then(rows=>{if(live){keep=true;kept.current=urls;loaded.current=key;setImages(rows.filter((row):row is Evidence=>!!row));setLoading(false);}}).catch(()=>{if(live)setError('No pudimos cargar las fotos de la última inspección.');}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;controller.abort();if(!keep)urls.forEach(url=>URL.revokeObjectURL(url));};
 },[key,active,retry]);
 return <div className="er-latest-photos" aria-label="Fotos de la última inspección">
  {!key?<div className="er-latest-photo-empty"><Camera size={20} aria-hidden="true"/><p>Sin fotografías por el momento.</p></div>:!error&&(loading||loaded.current!==key)?<p className="er-loading" role="status"><LoaderCircle size={17} className="spin" aria-hidden="true"/>Cargando fotografías…</p>:error?<div><p className="error-message" role="alert">{error}</p><button type="button" className="text-button" onClick={()=>{onRefresh();setRetry(value=>value+1);}}>Reintentar fotografías</button></div>:<div className="er-latest-photo-grid">{images.map(image=><button type="button" key={image.id} onClick={()=>setSelected(image)} aria-haspopup="dialog" aria-label={`Ver ${image.name.toLocaleLowerCase('es')} de la última inspección`}>
   <span className="er-latest-photo-image"><img src={image.data} alt="" decoding="async"/></span>
   <span className="er-latest-photo-caption">{image.name}<Maximize2 size={15} aria-hidden="true"/></span>
  </button>)}</div>}
  {selected&&<PhotoViewer photo={selected} photos={images} onPhotoChange={setSelected} onClose={()=>setSelected(null)}/>}
 </div>;
}
