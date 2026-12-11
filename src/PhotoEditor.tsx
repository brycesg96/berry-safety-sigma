import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, ReactNode, PointerEvent as ReactPointerEvent } from 'react';
import { ArrowUpRight, Check, Circle, Crop, Hand, LoaderCircle, Maximize, Minus, MousePointer2, Palette, PenLine, Plus, Redo2, RotateCcw, RotateCw, Square, Trash2, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { Evidence } from './model';
import { arrowHead, arrowShaftEnd, cropFromPoints, fullPhotoEdit, normalizedPhotoEdit, rotatedCrop, rotationMatrix, renderEditedPhoto, updatePhotoShape } from './photo-editing';
import type { PhotoCrop, PhotoEdit, PhotoShape, Point } from './photo-editing';

const figures = [
 { id:'pen', label:'Lápiz', icon:PenLine },
 { id:'arrow', label:'Flecha', icon:ArrowUpRight },
 { id:'circle', label:'Círculo', icon:Circle },
 { id:'rectangle', label:'Cuadrado', icon:Square },
] as const;
type FigureTool = typeof figures[number]['id'];
type Tool = 'select' | 'pan' | 'crop' | FigureTool;
type Gesture={kind:'draw'|'move'|'resize';id:string;start:Point;original:PhotoShape;end?:'start'|'end';points?:Point[]}|{kind:'crop';anchor:Point}|{kind:'pan';x:number;y:number;left:number;top:number};
const directTools = [
 { id:'select', label:'Seleccionar', icon:MousePointer2 },
 { id:'pan', label:'Mover imagen', icon:Hand },
] as const;
const strokeLevels = [
 { value:'2', label:'Fino', preview:2 },
 { value:'4', label:'Medio', preview:3.5 },
 { value:'8', label:'Grueso', preview:5.5 },
 { value:'16', label:'Muy grueso', preview:8 },
] as const;

function nearestStroke(stroke:number) {
 return strokeLevels.reduce((nearest,level)=>Math.abs(Number(level.value)-stroke)<Math.abs(Number(nearest.value)-stroke)?level:nearest);
}

function StrokeSample({ width }: { width:number }) {
 return <svg width="22" height="20" viewBox="0 0 22 20" aria-hidden="true"><path d="M4 10h14" stroke="currentColor" strokeWidth={width} strokeLinecap="round"/></svg>;
}
type PaletteName = 'drawing' | 'color' | 'stroke';

function FloatingTools({label, icon, options, selected, active, open, disabled, onToggle, onSelect}:{
 label:string; icon:ReactNode; options:readonly {value:string;label:string;icon:ReactNode}[]; selected:string;
 active?:boolean;open:boolean;disabled:boolean;onToggle:()=>void;onSelect:(value:string,label:string)=>void;
}){
 const id=useId(),root=useRef<HTMLDivElement>(null);
 const focusTrigger=()=>root.current?.querySelector('button')?.focus({preventScroll:true});
 return <div className="photo-floating-tools" ref={root} onKeyDown={event=>{
  if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();onToggle();focusTrigger();}
 }}>
  <EditorButton aria-label={label} aria-expanded={open} aria-controls={id} data-active={active} disabled={disabled} onClick={onToggle}>{icon}</EditorButton>
  <div id={id} className="photo-floating-options" data-open={open} role="group" aria-label={label} inert={!open||disabled}>
   {options.map(option=><EditorButton key={option.value} aria-label={option.label} aria-pressed={option.value===selected} onClick={()=>{
    onSelect(option.value,option.label);focusTrigger();
   }}>{option.icon}</EditorButton>)}
  </div>
 </div>;
}

const colors=[{value:'#ef4444',name:'Rojo'},{value:'#f59e0b',name:'Ámbar'},{value:'#facc15',name:'Amarillo'},{value:'#16a34a',name:'Verde'},{value:'#2563eb',name:'Azul'},{value:'#ffffff',name:'Blanco'},{value:'#172f27',name:'Oscuro'}];

export function PhotoEditor({photo,saving,onCancel,onSave}:{photo:Evidence;saving:boolean;onCancel:()=>void;onSave:(photo:Evidence)=>Promise<void>}){
 const[edit,setEdit]=useState<PhotoEdit|null>(null),[history,setHistory]=useState<PhotoEdit[]>([]),[future,setFuture]=useState<PhotoEdit[]>([]);
 const[tool,setTool]=useState<Tool>('select'),[selected,setSelected]=useState<string|null>(null),[color,setColor]=useState('#ef4444'),[thickness,setThickness]=useState(4);
 const [figure,setFigure]=useState<FigureTool>('arrow');
 const[crop,setCrop]=useState<PhotoCrop|null>(null),[cropRotation,setCropRotation]=useState(0),[error,setError]=useState('');
 const sourceRef=useRef<HTMLImageElement|null>(null),svgRef=useRef<SVGSVGElement>(null),layerRef=useRef<SVGGElement>(null),gesture=useRef<Gesture|null>(null);
 const stageRef=useRef<HTMLDivElement>(null),editorRef=useRef<HTMLDivElement>(null),[viewport,setViewport]=useState({width:600,height:400}),[zoom,setZoom]=useState(1);
 const [palette,setPalette]=useState<PaletteName|null>(null),[status,setStatus]=useState('');
 const touches=useRef(new Map<number,Point>()), multiTouch=useRef(false);
 const restoreTouch=useRef<(()=>void)|null>(null);
 const pinch=useRef<{distance:number;zoom:number;anchor:Point}|null>(null);
 const zoomAnchor=useRef<{anchor:Point;target:Point}|null>(null);
 useEffect(()=>{
  if(!status||!selected)return;
  const timer=window.setTimeout(()=>setStatus(''),1600);
  return()=>window.clearTimeout(timer);
 },[status,selected]);
 const[displayWidth,setDisplayWidth]=useState(600);
 useEffect(()=>{
  let active=true;const image=new Image();image.src=photo.originalData||photo.data;
  void image.decode().then(()=>{if(active){sourceRef.current=image;const initial=normalizedPhotoEdit(photo.editState,image.naturalWidth,image.naturalHeight);setEdit(initial);setCrop(initial.crop);}}).catch(()=>{if(active)setError('No se pudo abrir esta imagen para editarla.');});
  return()=>{active=false;};
 },[photo.id]);
 useEffect(()=>{if(!svgRef.current)return;const observer=new ResizeObserver(entries=>setDisplayWidth(entries[0].contentRect.width||600));observer.observe(svgRef.current);return()=>observer.disconnect();},[edit!==null]);
 useLayoutEffect(()=>{const stage=stageRef.current;if(!stage)return;const observer=new ResizeObserver(entries=>{const {width,height}=entries[0].contentRect;setViewport(previous=>Math.abs(previous.width-width)<1&&Math.abs(previous.height-height)<1?previous:{width:Math.max(1,width),height:Math.max(1,height)});});observer.observe(stage);return()=>observer.disconnect();},[edit!==null]);
 useLayoutEffect(()=>{
  const stage=stageRef.current,svg=svgRef.current,position=zoomAnchor.current;
  zoomAnchor.current=null;
  if(!stage||!svg)return;
  if(position){
   const bounds=svg.getBoundingClientRect();
   stage.scrollLeft+=bounds.left+bounds.width*position.anchor.x-position.target.x;
   stage.scrollTop+=bounds.top+bounds.height*position.anchor.y-position.target.y;
  }else{
   stage.scrollTo({left:(stage.scrollWidth-stage.clientWidth)/2,top:(stage.scrollHeight-stage.clientHeight)/2});
  }
 },[zoom,viewport.width,viewport.height,tool==='crop',cropRotation,edit?.rotation,edit?.crop.x,edit?.crop.y,edit?.crop.width,edit?.crop.height]);
 useLayoutEffect(()=>{if(edit)editorRef.current?.querySelector<HTMLButtonElement>('[aria-label="Seleccionar"]')?.focus({preventScroll:true});},[edit!==null]);
 useLayoutEffect(()=>{
  const viewport=window.visualViewport,backdrop=editorRef.current?.closest<HTMLElement>('.modal-backdrop');
  if(!viewport||!backdrop)return;
  const fit=()=>{if(viewport.scale!==1)return;backdrop.style.setProperty('--photo-viewport-height',`${viewport.height}px`);backdrop.style.setProperty('--photo-viewport-top',`${viewport.offsetTop}px`);};
  fit();viewport.addEventListener('resize',fit);viewport.addEventListener('scroll',fit);
  return()=>{viewport.removeEventListener('resize',fit);viewport.removeEventListener('scroll',fit);backdrop.style.removeProperty('--photo-viewport-height');backdrop.style.removeProperty('--photo-viewport-top');};
 },[edit!==null]);
 if(!edit)return <div className="photo-editor-loading">{error?<p role="alert">{error}</p>:<><LoaderCircle size={22} className="spin"/><p>Preparando imagen…</p></>}<EditorButton className="button button-outline" onClick={onCancel}>Volver a la imagen</EditorButton></div>;
 const current=edit,unit=Math.max(current.width,current.height)/600;
 const rotation=tool==='crop'?cropRotation:current.rotation||0;
 const view=tool==='crop'?{x:0,y:0,width:current.width,height:current.height}:current.crop;
 const screen=rotatedCrop(view,rotation,current.width,current.height);
 const fit=Math.min(viewport.width/screen.width,viewport.height/screen.height),canvasWidth=screen.width*fit*zoom,canvasHeight=screen.height*fit*zoom;
 const handleSize=screen.width/displayWidth*7,shape=current.shapes.find(s=>s.id===selected);
 const figureChoice=figures.find(option=>option.id===figure)!;
 const FigureIcon=figureChoice.icon;
 const stroke=shape ? shape.stroke/unit/(shape.type==='highlight'?3:1) : thickness;
 const strokeChoice=nearestStroke(stroke);
 const activeColor=shape?.color||color;
 function remember(){setHistory(items=>[...items.slice(-39),current]);setFuture([]);setError('');}
 function changeShape(changes:Partial<PhotoShape>){if(!selected)return;remember();setEdit(value=>value&&({...value,shapes:value.shapes.map(s=>s.id===selected?updatePhotoShape(s,changes):s)}));}
 function undo(){if(!history.length||saving)return;setFuture(items=>[...items,current]);setEdit(history[history.length-1]);setHistory(items=>items.slice(0,-1));choose('select');}
 function redo(){if(!future.length||saving)return;setHistory(items=>[...items,current]);setEdit(future[future.length-1]);setFuture(items=>items.slice(0,-1));choose('select');}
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
  if(tool==='crop'){gesture.current={kind:'crop',anchor:start};setCrop(cropFromPoints(start,start,null));return;}
  if(tool==='select'){setSelected(null);setStatus('');return;}
  if(current.shapes.length>=100){setError('Puedes añadir hasta 100 marcas por imagen.');return;}
  remember();
  const added:PhotoShape={id:crypto.randomUUID(),type:tool,x1:start.x,y1:start.y,x2:start.x,y2:start.y,color,stroke:thickness*unit};
  if(tool==='pen')added.points=[start];
  setEdit(value=>value&&({...value,shapes:[...value.shapes,added]}));setSelected(added.id);
  gesture.current={kind:'draw',id:added.id,start,original:added};
 }
 function beginShape(event:ReactPointerEvent,target:PhotoShape,end?:'start'|'end'){
  if(tool!=='select'||saving||event.button!==0)return;
  event.stopPropagation();setStatus('');remember();setSelected(target.id);setColor(target.color);setThickness(Number(nearestStroke(target.stroke/unit/(target.type==='highlight'?3:1)).value));
  capture(event);gesture.current={kind:end?'resize':'move',id:target.id,start:point(event),original:target,end};
 }
 function move(event:ReactPointerEvent<SVGSVGElement>){
  const active=gesture.current;if(!active||saving)return;
  if(active.kind==='pan'){const stage=stageRef.current!;stage.scrollLeft=active.left+active.x-event.clientX;stage.scrollTop=active.top+active.y-event.clientY;return;}
  const p=point(event);
  if(active.kind==='crop'){setCrop(cropFromPoints(active.anchor,p,null));return;}
  const original=active.original;let updated:PhotoShape;
  if(active.kind==='draw'&&(original.type==='pen'||original.type==='highlight')){
   let points=active.points||original.points||[active.start];
   if(Math.hypot(p.x-points[points.length-1].x,p.y-points[points.length-1].y)<unit*.4)return;
   if(points.length>=256)points=points.filter((_,index)=>index%2===0);
   points=[...points,p];active.points=points;
   const xs=points.map(value=>value.x),ys=points.map(value=>value.y);
   updated={...original,points,x1:Math.min(...xs),x2:Math.max(...xs),y1:Math.min(...ys),y2:Math.max(...ys)};
  }else if(active.kind==='draw'&&original.type==='rectangle'){
   const square=cropFromPoints(active.start,p,1);
   updated={...original,x1:square.x,y1:square.y,x2:square.x+square.width,y2:square.y+square.height};
  }else if(active.kind==='move'){
   const dx=Math.max(-Math.min(original.x1,original.x2),Math.min(current.width-Math.max(original.x1,original.x2),p.x-active.start.x)),dy=Math.max(-Math.min(original.y1,original.y2),Math.min(current.height-Math.max(original.y1,original.y2),p.y-active.start.y));
   updated=updatePhotoShape(original,{x1:original.x1+dx,x2:original.x2+dx,y1:original.y1+dy,y2:original.y2+dy});
  }else updated=updatePhotoShape(original,active.kind==='resize'&&active.end==='start'?{x1:p.x,y1:p.y}:{x2:p.x,y2:p.y});
  setEdit(value=>value&&({...value,shapes:value.shapes.map(s=>s.id===active.id?updated:s)}));
 }
 function end(event:ReactPointerEvent<SVGSVGElement>){
  const active=gesture.current;gesture.current=null;if(svgRef.current?.hasPointerCapture(event.pointerId))svgRef.current.releasePointerCapture(event.pointerId);
  if(active?.kind==='draw'){setEdit(value=>value&&({...value,shapes:value.shapes.filter(s=>s.id!==active.id||Math.hypot(s.x2-s.x1,s.y2-s.y1)>=unit*3)}));setTool('select');setStatus('');}
 }
 function choose(next:Tool){
  setPalette(null);setStatus('');setTool(next);setSelected(null);gesture.current=null;setError('');
  if(next==='crop'){setCrop(current.crop);setCropRotation(current.rotation||0);}
 }
 function touchGeometry(){
  const [first,second]=touches.current.values();
  return {distance:Math.hypot(first.x-second.x,first.y-second.y),center:{x:(first.x+second.x)/2,y:(first.y+second.y)/2}};
 }
 function beginTouch(event:ReactPointerEvent<HTMLDivElement>){
  if(event.pointerType!=='touch'||saving)return;
  touches.current.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(touches.current.size===1){
   restoreTouch.current=()=>{
    setEdit(current);setHistory(history);setFuture(future);setSelected(selected);
    setColor(color);setThickness(thickness);setCrop(crop);setError(error);setStatus(status);
   };
   return;
  }
  event.stopPropagation();
  if(multiTouch.current||touches.current.size!==2)return;
  multiTouch.current=true;
  restoreTouch.current?.();
  restoreTouch.current=null;
  gesture.current=null;
  const {center,distance}=touchGeometry(),bounds=svgRef.current!.getBoundingClientRect();
  pinch.current={distance:Math.max(1,distance),zoom,anchor:{x:(center.x-bounds.left)/bounds.width,y:(center.y-bounds.top)/bounds.height}};
 }
 function moveTouch(event:ReactPointerEvent<HTMLDivElement>){
  if(event.pointerType!=='touch'||!touches.current.has(event.pointerId))return;
  touches.current.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(!multiTouch.current)return;
  event.stopPropagation();
  const active=pinch.current;
  if(!active||touches.current.size!==2||saving)return;
  const {center,distance}=touchGeometry();
  const next=Math.max(1,Math.min(4,active.zoom*distance/active.distance));
  if(next===zoom)return;
  zoomAnchor.current={anchor:active.anchor,target:center};
  setZoom(next);
 }
 function endTouch(event:ReactPointerEvent<HTMLDivElement>){
  if(event.pointerType!=='touch'||!touches.current.delete(event.pointerId))return;
  if(multiTouch.current){event.stopPropagation();pinch.current=null;}
  else if(event.type==='pointercancel'){restoreTouch.current?.();gesture.current=null;}
  if(!touches.current.size){multiTouch.current=false;restoreTouch.current=null;}
 }
 function togglePalette(next:PaletteName){setPalette(value=>value===next?null:next);}
 function selectOption(label:string){setPalette(null);setStatus(label);}

 function scaleSelected(factor:number){
  if(!shape)return;const cx=(shape.x1+shape.x2)/2,cy=(shape.y1+shape.y2)/2,hx=Math.abs(shape.x2-shape.x1)/2,hy=Math.abs(shape.y2-shape.y1)/2;
  const limited=Math.min(factor,hx?Math.min(cx,current.width-cx)/hx:factor,hy?Math.min(cy,current.height-cy)/hy:factor);
  changeShape({x1:cx+(shape.x1-cx)*limited,x2:cx+(shape.x2-cx)*limited,y1:cy+(shape.y1-cy)*limited,y2:cy+(shape.y2-cy)*limited});
 }
 const corners=crop?[{x:crop.x,y:crop.y,ax:crop.x+crop.width,ay:crop.y+crop.height},{x:crop.x+crop.width,y:crop.y,ax:crop.x,ay:crop.y+crop.height},{x:crop.x,y:crop.y+crop.height,ax:crop.x+crop.width,ay:crop.y},{x:crop.x+crop.width,y:crop.y+crop.height,ax:crop.x,ay:crop.y}]:[];
 const remove=()=>{if(!shape||saving)return;remember();setEdit(value=>value&&({...value,shapes:value.shapes.filter(s=>s.id!==selected)}));setSelected(null);setStatus('');};
 return <div className="photo-editor photo-studio" ref={editorRef} onPointerDownCapture={event=>{if(!(event.target as Element).closest('.photo-floating-tools'))setPalette(null);}} onKeyDown={event=>{
  if((event.target as HTMLElement).matches('input,textarea'))return;
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();event.shiftKey?redo():undo();}
  else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='y'){event.preventDefault();redo();}
  else if((event.key==='Delete'||event.key==='Backspace')&&shape){event.preventDefault();remove();}
 }}>
  <header className="photo-studio-heading"><div className="photo-studio-history"><EditorButton aria-label="Deshacer" title="Deshacer" disabled={!history.length||saving} onClick={undo}><Undo2 size={18}/></EditorButton><EditorButton aria-label="Rehacer" title="Rehacer" disabled={!future.length||saving} onClick={redo}><Redo2 size={18}/></EditorButton><EditorButton aria-label="Restaurar original" title="Restaurar original" disabled={saving} onClick={()=>{remember();setEdit(fullPhotoEdit(current.width,current.height));choose('select');}}><RotateCcw size={18}/></EditorButton></div><div className="photo-zoom" role="group" aria-label="Vista de la imagen"><EditorButton aria-label="Alejar imagen" title="Alejar imagen" disabled={saving||zoom<=1} onClick={()=>setZoom(value=>Math.max(1,value-.25))}><ZoomOut size={18}/></EditorButton><EditorButton aria-label="Ajustar imagen" title="Ajustar imagen a la pantalla" disabled={saving} onClick={()=>setZoom(1)}><Maximize size={18}/></EditorButton><output aria-label="Ampliación de la imagen">{Math.round(zoom*100)}%</output><EditorButton aria-label="Acercar imagen" title="Acercar imagen" disabled={saving||zoom>=4} onClick={()=>setZoom(value=>Math.min(4,value+.25))}><ZoomIn size={18}/></EditorButton></div></header>

  <div className="photo-editor-workspace">
  <div className={'photo-editor-stage'+(tool==='pan'?' is-panning':'')} ref={stageRef} onPointerDownCapture={beginTouch} onPointerMoveCapture={moveTouch} onPointerUpCapture={endTouch} onPointerCancelCapture={endTouch}><div className="photo-editor-surface" style={{width:Math.max(viewport.width,canvasWidth),height:Math.max(viewport.height,canvasHeight)}}><div className="photo-editor-canvas" style={{width:canvasWidth,height:canvasHeight}}><svg ref={svgRef} role="img" aria-label="Lienzo de edición" viewBox={[screen.x,screen.y,screen.width,screen.height].join(' ')} style={{aspectRatio:screen.width+' / '+screen.height}} onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
   <g ref={layerRef} transform={rotationMatrix(rotation,current.width,current.height)}>
    <image href={photo.originalData||photo.data} x={0} y={0} width={current.width} height={current.height} style={{filter:`brightness(${current.brightness ?? 100}%)`}}/>
    {current.shapes.map(s=>s.type==='circle'?<ellipse key={s.id} data-shape-type="circle" data-annotation-id={s.id} cx={(s.x1+s.x2)/2} cy={(s.y1+s.y2)/2} rx={Math.abs(s.x2-s.x1)/2} ry={Math.abs(s.y2-s.y1)/2} stroke={s.color} strokeWidth={s.stroke} fill="transparent" onPointerDown={event=>beginShape(event,s)}/>:s.type==='rectangle'?<rect key={s.id} data-shape-type="rectangle" data-annotation-id={s.id} x={Math.min(s.x1,s.x2)} y={Math.min(s.y1,s.y2)} width={Math.abs(s.x2-s.x1)} height={Math.abs(s.y2-s.y1)} stroke={s.color} strokeWidth={s.stroke} fill="transparent" onPointerDown={event=>beginShape(event,s)}/>:s.type==='pen'||s.type==='highlight'?<polyline key={s.id} data-shape-type={s.type} data-annotation-id={s.id} points={(s.points||[]).map(p=>p.x+','+p.y).join(' ')} fill="none" stroke={s.color} strokeWidth={s.stroke} strokeLinecap="round" strokeLinejoin="round" opacity={s.type==='highlight'?.35:1} onPointerDown={event=>beginShape(event,s)}/>:s.type==='text'?<text key={s.id} data-shape-type="text" data-annotation-id={s.id} x={Math.min(s.x1,s.x2)} y={Math.max(s.y1,s.y2)} dominantBaseline="text-after-edge" fontFamily="sans-serif" fontSize={s.fontSize||Math.abs(s.y2-s.y1)} fill={s.color} textLength={Math.max(1,Math.abs(s.x2-s.x1))} lengthAdjust="spacingAndGlyphs" onPointerDown={event=>beginShape(event,s)}>{s.text}</text>:<g key={s.id} data-shape-type="arrow" data-annotation-id={s.id} onPointerDown={event=>beginShape(event,s)}><line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="transparent" strokeWidth={Math.max(s.stroke,unit*18)}/><line x1={s.x1} y1={s.y1} x2={arrowShaftEnd(s).x} y2={arrowShaftEnd(s).y} stroke={s.color} strokeWidth={s.stroke} strokeLinecap="butt" pointerEvents="none"/><polygon points={arrowHead(s).map(p=>p.x+','+p.y).join(' ')} fill={s.color} pointerEvents="none"/></g>)}
    {tool==='select'&&shape&&<g className="photo-selection"><rect x={Math.min(shape.x1,shape.x2)-handleSize} y={Math.min(shape.y1,shape.y2)-handleSize} width={Math.abs(shape.x2-shape.x1)+handleSize*2} height={Math.abs(shape.y2-shape.y1)+handleSize*2} fill="none" stroke="#fff" strokeDasharray={handleSize+' '+handleSize} strokeWidth={handleSize/4} pointerEvents="none"/>{(['start','end'] as const).map(side=><circle key={side} data-handle={side} aria-label={side==='start'?'Redimensionar inicio de figura':'Redimensionar final de figura'} cx={side==='start'?shape.x1:shape.x2} cy={side==='start'?shape.y1:shape.y2} r={handleSize*1.4} fill="#fff" stroke="#23664d" strokeWidth={handleSize/3} onPointerDown={event=>beginShape(event,shape,side)}/>)}</g>}
    {tool==='crop'&&crop&&<g className="photo-crop"><path d={'M0 0H'+current.width+'V'+current.height+'H0Z M'+crop.x+' '+crop.y+'V'+(crop.y+crop.height)+'H'+(crop.x+crop.width)+'V'+crop.y+'Z'} fill="#0009" fillRule="evenodd" pointerEvents="none"/><rect x={crop.x} y={crop.y} width={crop.width} height={crop.height} fill="none" stroke="#fff" strokeWidth={handleSize/3} pointerEvents="none"/>{corners.map((corner,index)=><circle key={index} cx={corner.x} cy={corner.y} r={handleSize*1.4} fill="#fff" stroke="#23664d" strokeWidth={handleSize/3} onPointerDown={event=>{if(saving)return;event.stopPropagation();capture(event);gesture.current={kind:'crop',anchor:{x:corner.ax,y:corner.ay}};}}/>)}</g>}
   </g>
  </svg></div></div></div>
  </div>

  <div className="photo-editor-dock">
  {tool==='crop'&&<div className="photo-crop-actions">
   <EditorButton className="button button-outline" disabled={saving} onClick={()=>choose('select')}>Cancelar recorte</EditorButton>
   <EditorButton className="button button-outline photo-crop-rotate" aria-label="Girar imagen 90 grados" title="Girar 90°" disabled={saving}
    onClick={()=>{setCropRotation(value=>(value+90)%360);setZoom(1);}}><RotateCw size={18}/></EditorButton>
   <EditorButton className="button button-primary" disabled={saving||!crop||crop.width<8||crop.height<8} onClick={()=>{
    if(!crop)return;remember();setEdit({...current,crop,rotation:cropRotation});choose('select');setZoom(1);
   }}>Aplicar recorte</EditorButton>
  </div>}
  <div className="photo-editor-toolbar" role="group" aria-label="Herramientas de imagen">
   {directTools.map(item=><EditorButton key={item.id} aria-label={item.label} title={item.label} aria-pressed={tool===item.id} disabled={saving} onClick={()=>choose(item.id)}><item.icon size={20}/></EditorButton>)}
   <FloatingTools label={`Dibujo: ${figureChoice.label}`} active={tool===figure} selected={figure} disabled={saving} open={palette==='drawing'} onToggle={()=>togglePalette('drawing')}
    icon={<FigureIcon size={20}/>} options={figures.map(item=>({value:item.id,label:item.label,icon:<item.icon size={19}/>}))}
    onSelect={(value,label)=>{const next=figures.find(item=>item.id===value);if(next){setFigure(next.id);choose(next.id);selectOption(label);}}}/>
   <FloatingTools label={`Color de la marca: ${colors.find(item=>item.value===activeColor)?.name||'Personalizado'}`} selected={activeColor} disabled={saving} open={palette==='color'} onToggle={()=>togglePalette('color')}
    icon={<><Palette size={20}/><span className="photo-current-color" style={{background:activeColor}}/></>}
    options={colors.map(item=>({value:item.value,label:item.name,icon:<span className="photo-color-swatch" style={{background:item.value}}/>}))}
    onSelect={(value,label)=>{setColor(value);if(value!==activeColor)changeShape({color:value});selectOption(label);}}/>
   <FloatingTools label={`Grosor de la marca: ${strokeChoice.label}`} selected={strokeChoice.value} disabled={saving} open={palette==='stroke'} onToggle={()=>togglePalette('stroke')}
    icon={<StrokeSample width={strokeChoice.preview}/>} options={strokeLevels.map(level=>({...level,icon:<StrokeSample width={level.preview}/>}))}
    onSelect={(value,label)=>{const size=Number(value);setThickness(size);if(size!==stroke)changeShape({stroke:size*unit*(shape?.type==='highlight'?3:1)});selectOption(label);}}/>
   <EditorButton aria-label="Recortar" title="Recortar" aria-pressed={tool==='crop'} disabled={saving} onClick={()=>{if(tool!=='crop')choose('crop');}}><Crop size={20}/></EditorButton>
  </div>
  {error&&<p className="error-message" role="alert">{error}</p>}
  <footer className="photo-editor-footer"><EditorButton type="button" className="photo-editor-cancel" aria-label="Cancelar edición" title="Cancelar edición" disabled={saving} onClick={onCancel}><X size={22}/></EditorButton>{tool==='select'&&shape&&!status?<div className="photo-shape-actions" role="group" aria-label="Ajustar marca seleccionada">
   <EditorButton aria-label="Reducir figura" title="Reducir figura" disabled={saving} onClick={()=>scaleSelected(.85)}><Minus size={17}/></EditorButton>
   <EditorButton aria-label="Ampliar figura" title="Ampliar figura" disabled={saving} onClick={()=>scaleSelected(1.15)}><Plus size={17}/></EditorButton>
   <EditorButton aria-label="Eliminar figura" title="Eliminar figura" disabled={saving} onClick={remove}><Trash2 size={17}/></EditorButton>
   </div>:<p className="photo-tool-status" role="status">{status||(tool==='crop'?'Recortar':figures.find(item=>item.id===tool)?.label||directTools.find(item=>item.id===tool)?.label)}</p>}<EditorButton type="button" className="button button-primary" aria-label="Guardar cambios" disabled={saving||tool==='crop'} onClick={async()=>{try{setError('');if(!sourceRef.current)throw new Error('Espera a que cargue la imagen.');await onSave({...photo,originalData:photo.originalData||photo.data,data:renderEditedPhoto(sourceRef.current,current),editState:current});}catch(problem){setError(problem instanceof Error?problem.message:'No se pudieron guardar los cambios.');}}}>{saving?<LoaderCircle size={16} className="spin"/>:<Check size={16}/>}<span>{saving?'Guardando…':'Guardar'}</span></EditorButton></footer>
  </div>
 </div>;
}
function EditorButton({onClick,...props}:ButtonHTMLAttributes<HTMLButtonElement>){
 const handledTouch=useRef(false),touchStart=useRef<Point|null>(null);
 return <button type="button" {...props} onPointerDown={event=>{touchStart.current=event.pointerType==='touch'?{x:event.clientX,y:event.clientY}:null;if(event.pointerType!=='touch')handledTouch.current=false;}} onPointerCancel={()=>{touchStart.current=null;}} onPointerUp={event=>{
  if(event.pointerType!=='touch'||props.disabled)return;const bounds=event.currentTarget.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)return;
  event.preventDefault();handledTouch.current=true;const start=touchStart.current;touchStart.current=null;if(!start||Math.hypot(event.clientX-start.x,event.clientY-start.y)>8)return;event.currentTarget.focus({preventScroll:true});onClick?.(event);
 }} onClick={event=>{if(handledTouch.current&&event.detail!==0){handledTouch.current=false;return;}handledTouch.current=false;onClick?.(event);}}/>;
}
