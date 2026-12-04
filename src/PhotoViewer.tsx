import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, PointerEvent as ReactPointerEvent } from 'react';
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Circle, Crop, Hand, Highlighter, LoaderCircle, Maximize, Minus, MousePointer2, Palette, Pencil, PenLine, Plus, Redo2, RotateCcw, RotateCw, SlidersHorizontal, Square, Trash2, Type, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { Modal } from './components';
import type { Evidence } from './model';
import { arrowHead, arrowShaftEnd, cropFromPoints, fullPhotoEdit, normalizedPhotoEdit, rotatedCrop, rotationMatrix, renderEditedPhoto, updatePhotoShape } from './photo-editing';
import type { PhotoCrop, PhotoEdit, PhotoShape, Point } from './photo-editing';
import './photo-editor.css';

type Tool='select'|'pan'|'arrow'|'circle'|'rectangle'|'pen'|'highlight'|'text'|'crop';
type Gesture={kind:'draw'|'move'|'resize';id:string;start:Point;original:PhotoShape;end?:'start'|'end';points?:Point[]}|{kind:'crop';anchor:Point}|{kind:'pan';x:number;y:number;left:number;top:number};
const tools=[{id:'select',label:'Seleccionar',icon:MousePointer2},{id:'pan',label:'Mover imagen',icon:Hand},{id:'arrow',label:'Flecha',icon:ArrowUpRight},{id:'circle',label:'Círculo',icon:Circle},{id:'rectangle',label:'Rectángulo',icon:Square},{id:'pen',label:'Lápiz',icon:PenLine},{id:'highlight',label:'Resaltador',icon:Highlighter},{id:'text',label:'Texto',icon:Type},{id:'crop',label:'Recortar',icon:Crop}] as const;
const colors=[{value:'#ef4444',name:'Rojo'},{value:'#f59e0b',name:'Ámbar'},{value:'#facc15',name:'Amarillo'},{value:'#16a34a',name:'Verde'},{value:'#2563eb',name:'Azul'},{value:'#ffffff',name:'Blanco'},{value:'#172f27',name:'Oscuro'}];

export function PhotoViewer({photo,photos,onPhotoChange,onClose,onSave}:{photo:Evidence;photos?:Evidence[];onPhotoChange?:(photo:Evidence)=>void;onClose:()=>void;onSave?:(photo:Evidence)=>Promise<void>}){
 const[editing,setEditing]=useState(false),[saving,setSaving]=useState(false);
 const stage=useRef<HTMLDivElement>(null),touches=useRef(new Set<number>()),swipe=useRef<{id:number;x:number;y:number}|null>(null);
 const album=photos?.length&&photos.some(item=>item.id===photo.id)?photos:[photo],index=album.findIndex(item=>item.id===photo.id),browsing=album.length>1&&!!onPhotoChange;
 const move=(direction:number)=>{const next=album[index+direction];if(!editing&&!saving&&next)onPhotoChange?.(next);};
 useEffect(()=>{
  touches.current.clear();swipe.current=null;
  if(!browsing||editing||saving)return;
  const keydown=(event:KeyboardEvent)=>{
   if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
   const dialogs=document.querySelectorAll('[role="dialog"][aria-modal="true"]');
   if(dialogs[dialogs.length-1]!==stage.current?.closest('[role="dialog"]')||(event.target as HTMLElement)?.closest('input,textarea,[contenteditable="true"]'))return;
   if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();const next=album[index+(event.key==='ArrowLeft'?-1:1)];if(next)onPhotoChange?.(next);}
  };
  document.addEventListener('keydown',keydown);return()=>document.removeEventListener('keydown',keydown);
 },[browsing,editing,saving,index,photo.id,photos,onPhotoChange]);
 const touchStart=(event:ReactPointerEvent<HTMLDivElement>)=>{
  if(!browsing||event.pointerType!=='touch')return;
  touches.current.add(event.pointerId);
  swipe.current=touches.current.size===1&&!(event.target as HTMLElement).closest('button')?{id:event.pointerId,x:event.clientX,y:event.clientY}:null;
 };
 const touchEnd=(event:ReactPointerEvent<HTMLDivElement>)=>{
  const start=swipe.current,single=touches.current.size===1;touches.current.delete(event.pointerId);swipe.current=null;
  if(!start||start.id!==event.pointerId||!single||event.type==='pointercancel'||(window.visualViewport?.scale||1)>1.05)return;
  const dx=event.clientX-start.x,dy=event.clientY-start.y;
  if(Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.3)move(dx<0?1:-1);
 };
 return <Modal title={editing?'Editar evidencia fotográfica':'Evidencia fotográfica'} className={editing&&onSave?'photo-editor-dialog':browsing?'photo-gallery-dialog':''} wide onClose={()=>{if(!saving)onClose();}}>
  {editing&&onSave?<PhotoEditor photo={photo} saving={saving} onCancel={()=>setEditing(false)} onSave={async updated=>{setSaving(true);try{await onSave(updated);setEditing(false);}finally{setSaving(false);}}}/>:<><div ref={stage} className={`photo-viewer-stage${browsing?' is-gallery':''}`} onPointerDown={touchStart} onPointerUp={touchEnd} onPointerCancel={touchEnd}><img className="photo-full" src={photo.data} alt={photo.name} draggable={false}/>{onSave&&<button type="button" className="icon-button photo-viewer-edit" aria-label="Editar imagen" title="Editar imagen" onClick={()=>setEditing(true)}><Pencil size={18}/></button>}</div>{browsing&&<div className="photo-gallery-controls" role="group" aria-label="Navegación de fotos"><button type="button" className="icon-button" aria-label="Foto anterior" title="Foto anterior (←)" aria-disabled={index===0} onClick={()=>move(-1)}><ChevronLeft size={22} aria-hidden="true"/></button><span role="status" aria-live="polite" aria-atomic="true">Foto {index+1} de {album.length}</span><button type="button" className="icon-button" aria-label="Foto siguiente" title="Foto siguiente (→)" aria-disabled={index===album.length-1} onClick={()=>move(1)}><ChevronRight size={22} aria-hidden="true"/></button></div>}<p className="photo-caption">{photo.name}</p>{onSave&&<p className="photo-viewer-tip">Usa el lápiz sobre la foto para marcar o ajustar la evidencia.</p>}</>}
 </Modal>;
}
function PhotoEditor({photo,saving,onCancel,onSave}:{photo:Evidence;saving:boolean;onCancel:()=>void;onSave:(photo:Evidence)=>Promise<void>}){
 const[edit,setEdit]=useState<PhotoEdit|null>(null),[history,setHistory]=useState<PhotoEdit[]>([]),[future,setFuture]=useState<PhotoEdit[]>([]);
 const[tool,setTool]=useState<Tool>('select'),[selected,setSelected]=useState<string|null>(null),[color,setColor]=useState('#ef4444'),[thickness,setThickness]=useState(4);
 const[crop,setCrop]=useState<PhotoCrop|null>(null),[aspect,setAspect]=useState<number|null>(null),[text,setText]=useState(''),[error,setError]=useState('');
 const sourceRef=useRef<HTMLImageElement|null>(null),svgRef=useRef<SVGSVGElement>(null),layerRef=useRef<SVGGElement>(null),gesture=useRef<Gesture|null>(null);
 const stageRef=useRef<HTMLDivElement>(null),editorRef=useRef<HTMLDivElement>(null),[viewport,setViewport]=useState({width:600,height:400}),[zoom,setZoom]=useState(1);
 const[displayWidth,setDisplayWidth]=useState(600);
 useEffect(()=>{
  let active=true;const image=new Image();image.src=photo.originalData||photo.data;
  void image.decode().then(()=>{if(active){sourceRef.current=image;const initial=normalizedPhotoEdit(photo.editState,image.naturalWidth,image.naturalHeight);setEdit(initial);setCrop(initial.crop);}}).catch(()=>{if(active)setError('No se pudo abrir esta imagen para editarla.');});
  return()=>{active=false;};
 },[photo.id]);
 useEffect(()=>{if(!svgRef.current)return;const observer=new ResizeObserver(entries=>setDisplayWidth(entries[0].contentRect.width||600));observer.observe(svgRef.current);return()=>observer.disconnect();},[edit!==null]);
 useLayoutEffect(()=>{const stage=stageRef.current;if(!stage)return;const observer=new ResizeObserver(entries=>{const {width,height}=entries[0].contentRect;setViewport(previous=>Math.abs(previous.width-width)<1&&Math.abs(previous.height-height)<1?previous:{width:Math.max(1,width),height:Math.max(1,height)});});observer.observe(stage);return()=>observer.disconnect();},[edit!==null]);
 useLayoutEffect(()=>{const stage=stageRef.current;if(stage)stage.scrollTo({left:Math.max(0,(stage.scrollWidth-stage.clientWidth)/2),top:Math.max(0,(stage.scrollHeight-stage.clientHeight)/2)});},[zoom,viewport.width,viewport.height,edit?.rotation,edit?.crop.x,edit?.crop.y,edit?.crop.width,edit?.crop.height]);
 useLayoutEffect(()=>{if(edit)editorRef.current?.querySelector<HTMLButtonElement>('[aria-label="Seleccionar"]')?.focus({preventScroll:true});},[edit!==null]);
 if(!edit)return <div className="photo-editor-loading">{error?<p role="alert">{error}</p>:<><LoaderCircle size={22} className="spin"/><p>Preparando imagen…</p></>}<EditorButton className="button button-outline" onClick={onCancel}>Volver a la imagen</EditorButton></div>;
 const current=edit,unit=Math.max(current.width,current.height)/600;
 const cropAspect=aspect&&[90,270].includes(current.rotation||0)?1/aspect:aspect;
 const view=tool==='crop'?{x:0,y:0,width:current.width,height:current.height}:current.crop;
 const screen=rotatedCrop(view,current.rotation||0,current.width,current.height);
 const fit=Math.min(viewport.width/screen.width,viewport.height/screen.height),canvasWidth=screen.width*fit*zoom,canvasHeight=screen.height*fit*zoom;
 const handleSize=screen.width/displayWidth*7,shape=current.shapes.find(s=>s.id===selected);
 const textSelected=shape?.type==='text',size=textSelected?(shape.fontSize||24*unit)/unit:thickness;
 function remember(){setHistory(items=>[...items.slice(-39),current]);setFuture([]);setError('');}
 function changeShape(changes:Partial<PhotoShape>){if(!selected)return;remember();setEdit(value=>value&&({...value,shapes:value.shapes.map(s=>s.id===selected?updatePhotoShape(s,changes):s)}));}
 function undo(){if(!history.length||saving)return;setFuture(items=>[...items,current]);setEdit(history[history.length-1]);setHistory(items=>items.slice(0,-1));setSelected(null);setTool('select');}
 function redo(){if(!future.length||saving)return;setHistory(items=>[...items,current]);setEdit(future[future.length-1]);setFuture(items=>items.slice(0,-1));setSelected(null);setTool('select');}
 function point(event:ReactPointerEvent):Point{
  const matrix=layerRef.current?.getScreenCTM(),bounds=svgRef.current!.getBoundingClientRect();
  const p=matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()):{x:view.x+(event.clientX-bounds.left)/bounds.width*view.width,y:view.y+(event.clientY-bounds.top)/bounds.height*view.height};
  return{x:Math.round(Math.max(view.x,Math.min(view.x+view.width,p.x))*10)/10,y:Math.round(Math.max(view.y,Math.min(view.y+view.height,p.y))*10)/10};
 }
 function capture(event:ReactPointerEvent){svgRef.current?.setPointerCapture(event.pointerId);}
 function begin(event:ReactPointerEvent<SVGSVGElement>){
  if(saving||event.button!==0)return;
  if(tool==='pan'){const stage=stageRef.current!;capture(event);gesture.current={kind:'pan',x:event.clientX,y:event.clientY,left:stage.scrollLeft,top:stage.scrollTop};return;}
  const start=point(event);capture(event);
  if(tool==='crop'){gesture.current={kind:'crop',anchor:start};setCrop(cropFromPoints(start,start,cropAspect));return;}
  if(tool==='select'){setSelected(null);return;}
  if(current.shapes.length>=100){setError('Puedes añadir hasta 100 marcas por imagen.');return;}
  if(tool==='text'&&!text.trim()){setError('Escribe el texto que quieres añadir y toca la imagen.');return;}
  remember();
  const added:PhotoShape={id:crypto.randomUUID(),type:tool,x1:start.x,y1:start.y,x2:start.x,y2:start.y,color,stroke:(tool==='highlight'?thickness*3:thickness)*unit};
  if(tool==='pen'||tool==='highlight')added.points=[start];
  if(tool==='text'){
   const font=24*unit,width=Math.min(view.width,Math.max(font,text.trim().length*font*.58)),height=Math.min(font*1.2,view.height);
   added.x1=Math.max(view.x,Math.min(start.x,view.x+view.width-width));added.y1=Math.max(view.y,Math.min(start.y,view.y+view.height-height));added.x2=added.x1+width;added.y2=added.y1+height;added.fontSize=font;added.text=text.trim();
  }
  setEdit(value=>value&&({...value,shapes:[...value.shapes,added]}));setSelected(added.id);
  if(tool==='text'){setTool('select');gesture.current=null;}else gesture.current={kind:'draw',id:added.id,start,original:added};
 }
 function beginShape(event:ReactPointerEvent,target:PhotoShape,end?:'start'|'end'){
  if(tool!=='select'||saving||event.button!==0)return;
  event.stopPropagation();remember();setSelected(target.id);setColor(target.color);setThickness(Math.max(2,Math.min(16,target.stroke/unit/(target.type==='highlight'?3:1))));if(target.type==='text')setText(target.text||'');
  capture(event);gesture.current={kind:end?'resize':'move',id:target.id,start:point(event),original:target,end};
 }
 function move(event:ReactPointerEvent<SVGSVGElement>){
  const active=gesture.current;if(!active||saving)return;
  if(active.kind==='pan'){const stage=stageRef.current!;stage.scrollLeft=active.left+active.x-event.clientX;stage.scrollTop=active.top+active.y-event.clientY;return;}
  const p=point(event);
  if(active.kind==='crop'){setCrop(cropFromPoints(active.anchor,p,cropAspect));return;}
  const original=active.original;let updated:PhotoShape;
  if(active.kind==='draw'&&(original.type==='pen'||original.type==='highlight')){
   let points=active.points||original.points||[active.start];
   if(Math.hypot(p.x-points[points.length-1].x,p.y-points[points.length-1].y)<unit*.4)return;
   if(points.length>=256)points=points.filter((_,index)=>index%2===0);
   points=[...points,p];active.points=points;
   const xs=points.map(value=>value.x),ys=points.map(value=>value.y);
   updated={...original,points,x1:Math.min(...xs),x2:Math.max(...xs),y1:Math.min(...ys),y2:Math.max(...ys)};
  }else if(active.kind==='move'){
   const dx=Math.max(-Math.min(original.x1,original.x2),Math.min(current.width-Math.max(original.x1,original.x2),p.x-active.start.x)),dy=Math.max(-Math.min(original.y1,original.y2),Math.min(current.height-Math.max(original.y1,original.y2),p.y-active.start.y));
   updated=updatePhotoShape(original,{x1:original.x1+dx,x2:original.x2+dx,y1:original.y1+dy,y2:original.y2+dy});
  }else updated=updatePhotoShape(original,active.kind==='resize'&&active.end==='start'?{x1:p.x,y1:p.y}:{x2:p.x,y2:p.y});
  setEdit(value=>value&&({...value,shapes:value.shapes.map(s=>s.id===active.id?updated:s)}));
 }
 function end(event:ReactPointerEvent<SVGSVGElement>){
  const active=gesture.current;gesture.current=null;if(svgRef.current?.hasPointerCapture(event.pointerId))svgRef.current.releasePointerCapture(event.pointerId);
  if(active?.kind==='draw'){setEdit(value=>value&&({...value,shapes:value.shapes.filter(s=>s.id!==active.id||Math.hypot(s.x2-s.x1,s.y2-s.y1)>=unit*3)}));setTool('select');}
 }
 function choose(next:Tool){setTool(next);setSelected(null);gesture.current=null;setError('');if(next==='crop')setCrop(current.crop);if(next==='highlight')setColor('#facc15');}
 function scaleSelected(factor:number){
  if(!shape)return;const cx=(shape.x1+shape.x2)/2,cy=(shape.y1+shape.y2)/2,hx=Math.abs(shape.x2-shape.x1)/2,hy=Math.abs(shape.y2-shape.y1)/2;
  const limited=Math.min(factor,hx?Math.min(cx,current.width-cx)/hx:factor,hy?Math.min(cy,current.height-cy)/hy:factor);
  changeShape({x1:cx+(shape.x1-cx)*limited,x2:cx+(shape.x2-cx)*limited,y1:cy+(shape.y1-cy)*limited,y2:cy+(shape.y2-cy)*limited});
 }
 const corners=crop?[{x:crop.x,y:crop.y,ax:crop.x+crop.width,ay:crop.y+crop.height},{x:crop.x+crop.width,y:crop.y,ax:crop.x,ay:crop.y+crop.height},{x:crop.x,y:crop.y+crop.height,ax:crop.x+crop.width,ay:crop.y},{x:crop.x+crop.width,y:crop.y+crop.height,ax:crop.x,ay:crop.y}]:[];
 const remove=()=>{if(!shape||saving)return;remember();setEdit(value=>value&&({...value,shapes:value.shapes.filter(s=>s.id!==selected)}));setSelected(null);};
 return <div className="photo-editor photo-studio" ref={editorRef} onKeyDown={event=>{
  if((event.target as HTMLElement).matches('input,textarea'))return;
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();event.shiftKey?redo():undo();}
  else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='y'){event.preventDefault();redo();}
  else if((event.key==='Delete'||event.key==='Backspace')&&shape){event.preventDefault();remove();}
 }}>
  <header className="photo-studio-heading"><div className="photo-studio-history"><EditorButton aria-label="Deshacer" title="Deshacer" disabled={!history.length||saving} onClick={undo}><Undo2 size={18}/></EditorButton><EditorButton aria-label="Rehacer" title="Rehacer" disabled={!future.length||saving} onClick={redo}><Redo2 size={18}/></EditorButton><EditorButton aria-label="Restaurar original" title="Restaurar original" disabled={saving} onClick={()=>{remember();setEdit(fullPhotoEdit(current.width,current.height));setSelected(null);setTool('select');}}><RotateCcw size={18}/></EditorButton></div><div className="photo-zoom" role="group" aria-label="Vista de la imagen"><EditorButton aria-label="Alejar imagen" title="Alejar imagen" disabled={saving||zoom<=1} onClick={()=>setZoom(value=>Math.max(1,value-.25))}><ZoomOut size={18}/></EditorButton><EditorButton aria-label="Ajustar imagen" title="Ajustar imagen a la pantalla" disabled={saving} onClick={()=>setZoom(1)}><Maximize size={18}/></EditorButton><output aria-label="Ampliación de la imagen">{Math.round(zoom*100)}%</output><EditorButton aria-label="Acercar imagen" title="Acercar imagen" disabled={saving||zoom>=4} onClick={()=>setZoom(value=>Math.min(4,value+.25))}><ZoomIn size={18}/></EditorButton></div></header>

  <div className="photo-editor-settings"><div className="photo-color-options" role="group" aria-label="Colores de las marcas">{colors.map(item=><button type="button" key={item.value} aria-label={item.name} aria-pressed={(shape?.color||color)===item.value} disabled={saving} style={{background:item.value}} onClick={()=>{setColor(item.value);changeShape({color:item.value});}}/>)}</div><label className="photo-custom-color" title="Color personalizado"><Palette size={16} aria-hidden="true"/><input aria-label="Color de la marca" type="color" value={shape?.color||color} disabled={saving} onChange={event=>{setColor(event.target.value);changeShape({color:event.target.value});}}/></label><label title={textSelected?'Tamaño del texto':'Grosor de la marca'}>{textSelected?<Type size={16} aria-hidden="true"/>:<SlidersHorizontal size={16} aria-hidden="true"/>}<input aria-label={textSelected?'Tamaño del texto':'Grosor de la marca'} type="range" min={textSelected?12:2} max={textSelected?64:16} step={1} value={Math.round(textSelected?size:shape?shape.stroke/unit/(shape.type==='highlight'?3:1):thickness)} disabled={saving} onChange={event=>{const value=Number(event.target.value);if(textSelected)changeShape({fontSize:value*unit,y2:shape.y1+value*unit*1.2});else{setThickness(value);changeShape({stroke:value*unit*(shape?.type==='highlight'?3:1)});}}}/><output>{Math.round(textSelected?size:shape?shape.stroke/unit/(shape.type==='highlight'?3:1):thickness)}</output></label><div className="photo-shape-actions"><EditorButton aria-label="Reducir figura" title="Reducir figura" disabled={!shape||saving} onClick={()=>scaleSelected(.85)}><Minus size={17}/></EditorButton><EditorButton aria-label="Ampliar figura" title="Ampliar figura" disabled={!shape||saving} onClick={()=>scaleSelected(1.15)}><Plus size={17}/></EditorButton><EditorButton aria-label="Eliminar figura" title="Eliminar figura" disabled={!shape||saving} onClick={remove}><Trash2 size={17}/></EditorButton></div></div>
  <div className="photo-editor-workspace">
  <div className="photo-editor-toolbar" role="group" aria-label="Herramientas de imagen">{tools.map(item=><EditorButton key={item.id} type="button" aria-label={item.label} title={item.label} aria-pressed={tool===item.id} disabled={saving} onClick={()=>choose(item.id)}><item.icon size={20}/></EditorButton>)}<EditorButton type="button" aria-label="Girar imagen 90 grados" title="Girar 90°" disabled={saving} onClick={()=>{remember();setEdit({...current,rotation:((current.rotation||0)+90)%360});setTool('select');setSelected(null);setZoom(1);}}><RotateCw size={20}/></EditorButton></div>
  <div className="photo-editor-context">
  {(tool==='text'||textSelected)&&<label className="photo-text-entry">Texto de la marca<input type="text" aria-label="Texto de la marca" maxLength={140} value={textSelected?shape.text||'':text} disabled={saving} onChange={event=>{setText(event.target.value);if(textSelected)changeShape({text:event.target.value});}} placeholder="Escribe una nota breve"/></label>}
  {tool==='crop'&&<div className="photo-crop-presets" role="group" aria-label="Proporción del recorte">{[{label:'Libre',value:null},{label:'Cuadrado',value:1},{label:'4:3',value:4/3},{label:'16:9',value:16/9}].map(item=><EditorButton key={item.label} type="button" disabled={saving} aria-pressed={aspect===item.value} onClick={()=>{setAspect(item.value);if(item.value){const ratio=[90,270].includes(current.rotation||0)?1/item.value:item.value,width=Math.min(current.width,current.height*ratio),height=width/ratio;setCrop({x:(current.width-width)/2,y:(current.height-height)/2,width,height});}}}>{item.label}</EditorButton>)}</div>}
  {tool==='crop'&&<div className="photo-crop-actions"><EditorButton type="button" className="button button-outline" disabled={saving} onClick={()=>setTool('select')}>Cancelar recorte</EditorButton><EditorButton type="button" className="button button-primary" disabled={saving||!crop||crop.width<8||crop.height<8} onClick={()=>{if(!crop)return;remember();setEdit({...current,crop});setTool('select');setSelected(null);setZoom(1);}}><Crop size={16}/>Aplicar recorte</EditorButton></div>}
  <p className="photo-editor-hint" role="status"><strong>{tools.find(item=>item.id===tool)?.label}</strong><span>{tool==='crop'?'Arrastra o ajusta las esquinas del recorte.':tool==='text'?'Escribe una nota y toca la foto.':tool==='pan'?'Arrastra para mover la imagen ampliada.':tool==='select'?'Toca una marca para editarla.':'Arrastra sobre la foto para añadir la marca.'}</span></p>
  </div>
  <div className={'photo-editor-stage'+(tool==='pan'?' is-panning':'')} ref={stageRef}><div className="photo-editor-surface" style={{width:Math.max(viewport.width,canvasWidth),height:Math.max(viewport.height,canvasHeight)}}><div className="photo-editor-canvas" style={{width:canvasWidth,height:canvasHeight}}><svg ref={svgRef} role="img" aria-label="Lienzo de edición" viewBox={[screen.x,screen.y,screen.width,screen.height].join(' ')} style={{aspectRatio:screen.width+' / '+screen.height}} onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
   <g ref={layerRef} transform={rotationMatrix(current.rotation||0,current.width,current.height)}>
    <image href={photo.originalData||photo.data} x={0} y={0} width={current.width} height={current.height}/>
    {current.shapes.map(s=>s.type==='circle'?<ellipse key={s.id} data-shape-type="circle" data-annotation-id={s.id} cx={(s.x1+s.x2)/2} cy={(s.y1+s.y2)/2} rx={Math.abs(s.x2-s.x1)/2} ry={Math.abs(s.y2-s.y1)/2} stroke={s.color} strokeWidth={s.stroke} fill="transparent" onPointerDown={event=>beginShape(event,s)}/>:s.type==='rectangle'?<rect key={s.id} data-shape-type="rectangle" data-annotation-id={s.id} x={Math.min(s.x1,s.x2)} y={Math.min(s.y1,s.y2)} width={Math.abs(s.x2-s.x1)} height={Math.abs(s.y2-s.y1)} stroke={s.color} strokeWidth={s.stroke} fill="transparent" onPointerDown={event=>beginShape(event,s)}/>:s.type==='pen'||s.type==='highlight'?<polyline key={s.id} data-shape-type={s.type} data-annotation-id={s.id} points={(s.points||[]).map(p=>p.x+','+p.y).join(' ')} fill="none" stroke={s.color} strokeWidth={s.stroke} strokeLinecap="round" strokeLinejoin="round" opacity={s.type==='highlight'?.35:1} onPointerDown={event=>beginShape(event,s)}/>:s.type==='text'?<text key={s.id} data-shape-type="text" data-annotation-id={s.id} x={Math.min(s.x1,s.x2)} y={Math.max(s.y1,s.y2)} dominantBaseline="text-after-edge" fontFamily="sans-serif" fontSize={s.fontSize||Math.abs(s.y2-s.y1)} fill={s.color} textLength={Math.max(1,Math.abs(s.x2-s.x1))} lengthAdjust="spacingAndGlyphs" onPointerDown={event=>beginShape(event,s)}>{s.text}</text>:<g key={s.id} data-shape-type="arrow" data-annotation-id={s.id} onPointerDown={event=>beginShape(event,s)}><line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="transparent" strokeWidth={Math.max(s.stroke,unit*18)}/><line x1={s.x1} y1={s.y1} x2={arrowShaftEnd(s).x} y2={arrowShaftEnd(s).y} stroke={s.color} strokeWidth={s.stroke} strokeLinecap="butt" pointerEvents="none"/><polygon points={arrowHead(s).map(p=>p.x+','+p.y).join(' ')} fill={s.color} pointerEvents="none"/></g>)}
    {tool==='select'&&shape&&<g className="photo-selection"><rect x={Math.min(shape.x1,shape.x2)-handleSize} y={Math.min(shape.y1,shape.y2)-handleSize} width={Math.abs(shape.x2-shape.x1)+handleSize*2} height={Math.abs(shape.y2-shape.y1)+handleSize*2} fill="none" stroke="#fff" strokeDasharray={handleSize+' '+handleSize} strokeWidth={handleSize/4} pointerEvents="none"/>{(['start','end'] as const).map(side=><circle key={side} data-handle={side} aria-label={side==='start'?'Redimensionar inicio de figura':'Redimensionar final de figura'} cx={side==='start'?shape.x1:shape.x2} cy={side==='start'?shape.y1:shape.y2} r={handleSize*1.4} fill="#fff" stroke="#23664d" strokeWidth={handleSize/3} onPointerDown={event=>beginShape(event,shape,side)}/>)}</g>}
    {tool==='crop'&&crop&&<g className="photo-crop"><path d={'M0 0H'+current.width+'V'+current.height+'H0Z M'+crop.x+' '+crop.y+'V'+(crop.y+crop.height)+'H'+(crop.x+crop.width)+'V'+crop.y+'Z'} fill="#0009" fillRule="evenodd" pointerEvents="none"/><rect x={crop.x} y={crop.y} width={crop.width} height={crop.height} fill="none" stroke="#fff" strokeWidth={handleSize/3} pointerEvents="none"/>{corners.map((corner,index)=><circle key={index} cx={corner.x} cy={corner.y} r={handleSize*1.4} fill="#fff" stroke="#23664d" strokeWidth={handleSize/3} onPointerDown={event=>{if(saving)return;event.stopPropagation();capture(event);gesture.current={kind:'crop',anchor:{x:corner.ax,y:corner.ay}};}}/>)}</g>}
   </g>
  </svg></div></div></div>
  </div>

  {error&&<p className="error-message" role="alert">{error}</p>}
  <footer className="photo-editor-footer"><span>El original se conserva.</span><EditorButton type="button" className="button button-outline" disabled={saving} onClick={onCancel}>Cancelar edición</EditorButton><EditorButton type="button" className="button button-primary" disabled={saving||tool==='crop'} onClick={async()=>{try{setError('');if(!sourceRef.current)throw new Error('Espera a que cargue la imagen.');await onSave({...photo,originalData:photo.originalData||photo.data,data:renderEditedPhoto(sourceRef.current,current),editState:current});}catch(problem){setError(problem instanceof Error?problem.message:'No se pudieron guardar los cambios.');}}}>{saving?<LoaderCircle size={16} className="spin"/>:<Check size={16}/>}Guardar cambios</EditorButton></footer>
 </div>;
}
function EditorButton({onClick,...props}:ButtonHTMLAttributes<HTMLButtonElement>){
 const handledTouch=useRef(false);
 return <button type="button" {...props} onPointerDown={event=>{if(event.pointerType!=='touch')handledTouch.current=false;}} onPointerUp={event=>{
  if(event.pointerType!=='touch'||props.disabled)return;const bounds=event.currentTarget.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)return;
  event.preventDefault();handledTouch.current=true;event.currentTarget.focus();onClick?.(event);
 }} onClick={event=>{if(handledTouch.current&&event.detail!==0){handledTouch.current=false;return;}handledTouch.current=false;onClick?.(event);}}/>;
}
