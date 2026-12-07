import { useState } from 'react';
import { Modal } from './components';
import { PhotoGallery } from './PhotoGallery';
import type { Evidence } from './model';
import type { PhotoEditor } from './PhotoEditor';
import './photo-editor.css';

export function PhotoViewer({photo,photos,onPhotoChange,onClose,onSave}:{photo:Evidence;photos?:Evidence[];onPhotoChange?:(photo:Evidence)=>void;onClose:()=>void;onSave?:(photo:Evidence)=>Promise<void>}){
 const[editing,setEditing]=useState(false),[saving,setSaving]=useState(false);
 const [Editor,setEditor]=useState<typeof PhotoEditor|null>(null);
 const [loading,setLoading]=useState(false),[error,setError]=useState('');
 async function openEditor(){
  if(loading)return;
  setError('');
  if(Editor){setEditing(true);return;}
  setLoading(true);
  try{
   const {PhotoEditor: LoadedEditor}=await import('./PhotoEditor');
   setEditor(()=>LoadedEditor);
   setEditing(true);
  }catch{
   setError('No se pudo cargar el editor de imagen.');
  }finally{setLoading(false);}
 }
 const browsing=!!onPhotoChange&&!!photos&&photos.length>1&&photos.some(item=>item.id===photo.id);
 return <Modal title={editing?'Editar evidencia fotográfica':'Evidencia fotográfica'} className={editing&&onSave?'photo-editor-dialog':browsing?'photo-gallery-dialog':''} wide onClose={()=>{if(!saving)onClose();}}>
  {editing&&onSave&&Editor?<Editor photo={photo} saving={saving} onCancel={()=>setEditing(false)} onSave={async updated=>{setSaving(true);try{await onSave(updated);setEditing(false);}finally{setSaving(false);}}}/>:<PhotoGallery photo={photo} photos={photos} onPhotoChange={onPhotoChange} onEdit={onSave?()=>void openEditor():undefined}/>}
  {loading&&<p role="status">Cargando editor…</p>}
  {error&&<p className="error-message" role="alert">{error}</p>}
 </Modal>;
}
