import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { Camera, Check, ImagePlus, LoaderCircle, Minus, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { Modal } from './components';
import { Avatar } from './Avatar';
import { preparePhoto } from './model';
import type { Evidence } from './model';
import type { CloudProfile } from './cloud-account';
import { currentAvatar, discardAvatarFile, profilePhotosReady, removeProfilePhoto, saveProfilePhoto } from './profile-photos';
import type { AvatarProfile, ProfilePhotoIntent } from './profile-photos';
import { usePendingChanges } from './manual-save';

export function ProfilePhotoPicker({profile,onChange,onBusyChange,isCurrent,disabled=false}:{profile:CloudProfile;onChange:(profile:AvatarProfile)=>void;onBusyChange:(busy:boolean)=>void;isCurrent:()=>boolean;disabled?:boolean}){
 const[ready,setReady]=useState(false),[source,setSource]=useState<Evidence|null>(null),[pending,setPending]=useState<{blob:Blob;url:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const input=useRef<HTMLInputElement>(null),live=useRef(true),current=useRef(isCurrent),intent=useRef<ProfilePhotoIntent|null>(null),previewURL=useRef(''),flight=useRef(false);
 current.current=isCurrent;usePendingChanges(busy||!!pending||!!source);
 useEffect(()=>{live.current=true;let active=true;void profilePhotosReady().then(value=>{if(active)setReady(value);}).catch(()=>{if(active)setReady(false);});return()=>{active=false;live.current=false;if(previewURL.current)URL.revokeObjectURL(previewURL.current);};},[profile.id]);
 useEffect(()=>{onBusyChange(busy||!!pending||!!source);return()=>onBusyChange(false);},[busy,pending,source,onBusyChange]);
 const valid=()=>live.current&&current.current();
 const clear=()=>{if(previewURL.current)URL.revokeObjectURL(previewURL.current);previewURL.current='';setPending(null);setSource(null);intent.current=null;};
 async function run(action:()=>Promise<void>){
  if(flight.current)return;flight.current=true;setBusy(true);setError('');setNotice('');
  try{await action();}catch(problem){if(valid())setError(problem instanceof Error?problem.message:'No pudimos actualizar tu foto.');}
  finally{flight.current=false;if(live.current)setBusy(false);}
 }
 return <section className="profile-photo-picker" aria-label="Foto de perfil">
  <div className="profile-portrait">{pending?<img src={pending.url} alt="Vista previa de tu nueva foto de perfil"/>:<Avatar name={profile.full_name||profile.email} userId={profile.id} path={profile.avatar_path} revision={profile.avatar_revision} size={116}/>}<button type="button" className="profile-camera" aria-label="Elegir foto de perfil" disabled={disabled||busy||!ready||!!pending} onClick={()=>input.current?.click()}><Camera size={19}/></button></div>
  <input ref={input} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Archivo de foto de perfil" disabled={disabled||busy||!ready||!!pending} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void run(async()=>{const photo=await preparePhoto(file);if(valid())setSource(photo);});}}/>
  <div className="profile-photo-actions">{pending?<><button type="button" className="button button-primary" disabled={busy||disabled} onClick={()=>void run(async()=>{
   const operation=intent.current||{id:crypto.randomUUID(),expected:profile.avatar_revision||0,uploaded:false};intent.current=operation;
   const saved=await saveProfilePhoto(profile.id,pending.blob,operation,valid);
   if(valid()){onChange(saved);clear();setNotice('Foto actualizada.');}
   if(profile.avatar_path&&profile.avatar_path!==saved.avatar_path)await discardAvatarFile(profile.avatar_path);
  })}>{busy?<LoaderCircle size={15} className="spin"/>:<Check size={15}/>}Guardar foto</button><button type="button" className="text-button" disabled={busy} onClick={()=>void run(async()=>{
   await discardAvatarFile(intent.current?.path);if(valid()){clear();const latest=await currentAvatar(profile.id);if(valid())onChange(latest);}
  })}><X size={14}/>Descartar</button></>:<><button type="button" className="text-button" disabled={disabled||busy||!ready} onClick={()=>input.current?.click()}><ImagePlus size={15}/>{profile.avatar_path?'Cambiar foto':'Añadir foto'}</button>{profile.avatar_path&&<button type="button" className="text-button profile-remove-photo" disabled={disabled||busy} onClick={()=>void run(async()=>{const saved=await removeProfilePhoto(profile.id,profile.avatar_revision||0,valid);if(valid()){onChange(saved);setNotice('Foto retirada.');}await discardAvatarFile(profile.avatar_path||undefined);})}><Trash2 size={14}/>Quitar</button>}</>}</div>
  {!ready&&<p className="profile-photo-help">La carga de fotos no está disponible en este momento.</p>}
  {error&&<p className="error-message" role="alert">{error}</p>}{notice&&<p role="status" className="profile-photo-notice">{notice}</p>}
  {source&&createPortal(<ProfilePhotoCrop photo={source} onClose={()=>setSource(null)} onSave={blob=>{if(previewURL.current)URL.revokeObjectURL(previewURL.current);const url=URL.createObjectURL(blob);previewURL.current=url;setPending({blob,url});setSource(null);intent.current=null;}}/>,document.body)}
 </section>;
}
function ProfilePhotoCrop({photo,onClose,onSave}:{photo:Evidence;onClose:()=>void;onSave:(blob:Blob)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),image=useRef<HTMLImageElement|null>(null),drag=useRef<{x:number;y:number;cx:number;cy:number}|null>(null);
 const[ready,setReady]=useState(false),[zoom,setZoom]=useState(1),[center,setCenter]=useState({x:0,y:0}),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 useEffect(()=>{let active=true;const source=new Image();source.src=photo.data;void source.decode().then(()=>{if(active){image.current=source;setCenter({x:source.naturalWidth/2,y:source.naturalHeight/2});setReady(true);}}).catch(()=>{if(active)setError('No se pudo abrir la foto. Elige otra imagen.');});return()=>{active=false;};},[photo.id]);
 const crop=()=>{
  const source=image.current;if(!source)return null;const size=Math.min(source.naturalWidth,source.naturalHeight)/zoom;
  return{size,x:Math.max(size/2,Math.min(source.naturalWidth-size/2,center.x))-size/2,y:Math.max(size/2,Math.min(source.naturalHeight-size/2,center.y))-size/2};
 };
 useEffect(()=>{const source=image.current,ctx=canvas.current?.getContext('2d'),rect=crop();if(!source||!ctx||!rect)return;ctx.fillStyle='#fff';ctx.fillRect(0,0,320,320);ctx.drawImage(source,rect.x,rect.y,rect.size,rect.size,0,0,320,320);},[ready,center,zoom]);
 return <Modal title="Ajustar foto de perfil" onClose={()=>{if(!saving)onClose();}}><p className="profile-crop-copy">Arrastra la foto para centrarla y ajusta el acercamiento.</p><div className="profile-crop-stage"><canvas ref={canvas} width={320} height={320} tabIndex={0} role="img" aria-label="Encuadre de la foto de perfil" onPointerDown={event=>{
  if(!ready||saving||event.button!==0)return;const rect=crop()!;drag.current={x:event.clientX,y:event.clientY,cx:rect.x+rect.size/2,cy:rect.y+rect.size/2};event.currentTarget.setPointerCapture(event.pointerId);
 }} onPointerMove={event=>{const start=drag.current,rect=crop();if(!start||!rect)return;const bounds=event.currentTarget.getBoundingClientRect();setCenter({x:start.cx-(event.clientX-start.x)/bounds.width*rect.size,y:start.cy-(event.clientY-start.y)/bounds.height*rect.size});}} onPointerUp={event=>{drag.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}} onPointerCancel={()=>{drag.current=null;}} onKeyDown={event=>{
  const rect=crop();if(!rect)return;const step=rect.size*.04;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();setCenter(value=>({x:value.x+(event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0),y:value.y+(event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0)}));}
 }}/></div><div className="profile-crop-zoom"><Minus size={16}/><input aria-label="Acercamiento de la foto de perfil" type="range" min={1} max={3} step={.05} disabled={!ready||saving} value={zoom} onChange={event=>setZoom(Number(event.target.value))}/><Plus size={16}/><button type="button" className="icon-button" aria-label="Centrar foto de perfil" disabled={!ready||saving} onClick={()=>{const source=image.current!;setZoom(1);setCenter({x:source.naturalWidth/2,y:source.naturalHeight/2});}}><RotateCcw size={17}/></button></div>
  {error&&<p role="alert" className="error-message">{error}</p>}<div className="modal-actions"><button type="button" className="button button-outline" disabled={saving} onClick={onClose}>Cancelar</button><button type="button" className="button button-primary" disabled={!ready||saving} onClick={()=>{setSaving(true);canvas.current?.toBlob(blob=>{if(!blob||blob.size>262144){setError('No pudimos preparar la foto. Elige otra imagen.');setSaving(false);return;}onSave(blob);},'image/jpeg',.88);}}><Check size={16}/>Usar esta foto</button></div>
 </Modal>;
}
