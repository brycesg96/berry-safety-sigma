export type Point = { x: number; y: number };
export type PhotoCrop = { x: number; y: number; width: number; height: number };
export type PhotoShape = { id: string; type: 'arrow' | 'circle' | 'rectangle' | 'pen' | 'highlight' | 'text'; x1: number; y1: number; x2: number; y2: number; color: string; stroke: number; points?: Point[]; text?: string; fontSize?: number };
export type PhotoEdit = { width: number; height: number; crop: PhotoCrop; shapes: PhotoShape[]; rotation?: number; brightness?: number };
export const fullPhotoEdit = (width: number, height: number): PhotoEdit => ({ width, height, crop: { x: 0, y: 0, width, height }, shapes: [], rotation: 0, brightness: 100 });
export function rectFromPoints(a: Point, b: Point): PhotoCrop {
 return { x: Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y) };
}
export function cropFromPoints(a:Point,b:Point,aspect:number|null):PhotoCrop {
 if(!aspect)return rectFromPoints(a,b);
 const width=Math.min(Math.abs(b.x-a.x),Math.abs(b.y-a.y)*aspect),height=width/aspect;
 return {x:b.x<a.x?a.x-width:a.x,y:b.y<a.y?a.y-height:a.y,width,height};
}
export function rotationMatrix(rotation:number,width:number,height:number) {
 return rotation===90?'matrix(0 1 -1 0 '+height+' 0)':rotation===180?'matrix(-1 0 0 -1 '+width+' '+height+')':rotation===270?'matrix(0 -1 1 0 0 '+width+')':'matrix(1 0 0 1 0 0)';
}
export function rotatedCrop(crop:PhotoCrop,rotation:number,width:number,height:number):PhotoCrop {
 return rotation===90?{x:height-crop.y-crop.height,y:crop.x,width:crop.height,height:crop.width}:rotation===180?{x:width-crop.x-crop.width,y:height-crop.y-crop.height,width:crop.width,height:crop.height}:rotation===270?{x:crop.y,y:width-crop.x-crop.width,width:crop.height,height:crop.width}:crop;
}
export function updatePhotoShape(shape:PhotoShape,changes:Partial<PhotoShape>):PhotoShape {
 const next={...shape,...changes};
 if(['x1','x2','y1','y2'].some(key=>key in changes)){
  const sx=shape.x2!==shape.x1?(next.x2-next.x1)/(shape.x2-shape.x1):1,sy=shape.y2!==shape.y1?(next.y2-next.y1)/(shape.y2-shape.y1):1;
  if(shape.points)next.points=shape.points.map(p=>({x:next.x1+(p.x-shape.x1)*sx,y:next.y1+(p.y-shape.y1)*sy}));
  if(shape.fontSize&&changes.fontSize===undefined)next.fontSize=Math.max(6,Math.abs(shape.fontSize*sy));
 }
 return next;
}
export function normalizedPhotoEdit(edit:PhotoEdit|undefined,width:number,height:number):PhotoEdit {
 if(!edit||edit.width!==width||edit.height!==height||!edit.crop||!Array.isArray(edit.shapes))return fullPhotoEdit(width,height);
 const crop=edit.crop,valid=[crop.x,crop.y,crop.width,crop.height].every(Number.isFinite)&&crop.x>=0&&crop.y>=0&&crop.width>=1&&crop.height>=1&&crop.x+crop.width<=width+1&&crop.y+crop.height<=height+1;
 const brightness=typeof edit.brightness==='number'&&Number.isFinite(edit.brightness)?Math.max(50,Math.min(150,edit.brightness)):100;
 return {width,height,brightness,crop:valid?crop:{x:0,y:0,width,height},rotation:[0,90,180,270].includes(edit.rotation||0)?edit.rotation||0:0,shapes:edit.shapes.slice(0,100).filter(s=>s&&['arrow','circle','rectangle','pen','highlight','text'].includes(s.type)&&[s.x1,s.y1,s.x2,s.y2,s.stroke].every(Number.isFinite)&&s.stroke>0&&/^#[0-9a-f]{6}$/i.test(s.color)).map(s=>({...s,text:typeof s.text==='string'?s.text.slice(0,140):undefined,fontSize:Number.isFinite(s.fontSize)&&s.fontSize!>0?Math.min(s.fontSize!,1600):undefined,points:Array.isArray(s.points)?s.points.filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)).slice(0,500):undefined}))};
}
export function arrowHead(s:PhotoShape):Point[] {
 const angle=Math.atan2(s.y2-s.y1,s.x2-s.x1),length=Math.min(s.stroke*4,Math.hypot(s.x2-s.x1,s.y2-s.y1)*.45);
 return [{x:s.x2,y:s.y2},{x:s.x2-length*Math.cos(angle-Math.PI/6),y:s.y2-length*Math.sin(angle-Math.PI/6)},{x:s.x2-length*Math.cos(angle+Math.PI/6),y:s.y2-length*Math.sin(angle+Math.PI/6)}];
}
export function arrowShaftEnd(s:PhotoShape):Point {
 const [,left,right]=arrowHead(s);return{x:(left.x+right.x)/2,y:(left.y+right.y)/2};
}
export function renderEditedPhoto(source:HTMLImageElement,input:PhotoEdit):string {
 const edit=normalizedPhotoEdit(input,source.naturalWidth,source.naturalHeight);
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(edit.crop.width));canvas.height=Math.max(1,Math.round(edit.crop.height));
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('No se pudo preparar la imagen.');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.translate(-edit.crop.x,-edit.crop.y);ctx.drawImage(source,0,0,edit.width,edit.height);
 const brightness=(edit.brightness??100)/100;
 if(brightness!==1){
  const image=ctx.getImageData(0,0,canvas.width,canvas.height);
  const pixels=image.data;
  for(let index=0;index<pixels.length;index+=4){
   pixels[index]*=brightness;
   pixels[index+1]*=brightness;
   pixels[index+2]*=brightness;
  }
  ctx.putImageData(image,0,0);
 }
 for(const s of edit.shapes){
  ctx.globalAlpha=s.type==='highlight'?.35:1;ctx.strokeStyle=s.color;ctx.fillStyle=s.color;ctx.lineWidth=s.stroke;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
  if(s.type==='circle'){ctx.ellipse((s.x1+s.x2)/2,(s.y1+s.y2)/2,Math.max(.1,Math.abs(s.x2-s.x1)/2),Math.max(.1,Math.abs(s.y2-s.y1)/2),0,0,Math.PI*2);ctx.stroke();}
  else if(s.type==='rectangle'){ctx.strokeRect(Math.min(s.x1,s.x2),Math.min(s.y1,s.y2),Math.abs(s.x2-s.x1),Math.abs(s.y2-s.y1));}
  else if(s.type==='pen'||s.type==='highlight'){const points=s.points||[];points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();}
  else if(s.type==='text'){ctx.font=String(s.fontSize||Math.abs(s.y2-s.y1)||24)+'px sans-serif';ctx.textBaseline='bottom';ctx.fillText(s.text||'',Math.min(s.x1,s.x2),Math.max(s.y1,s.y2),Math.max(1,Math.abs(s.x2-s.x1)));}
  else{const end=arrowShaftEnd(s);ctx.lineCap='butt';ctx.moveTo(s.x1,s.y1);ctx.lineTo(end.x,end.y);ctx.stroke();const head=arrowHead(s);ctx.beginPath();ctx.moveTo(head[0].x,head[0].y);ctx.lineTo(head[1].x,head[1].y);ctx.lineTo(head[2].x,head[2].y);ctx.closePath();ctx.fill();}
 }
 const rotation=edit.rotation||0;if(!rotation)return canvas.toDataURL('image/jpeg',.9);
 const output=document.createElement('canvas');output.width=rotation===180?canvas.width:canvas.height;output.height=rotation===180?canvas.height:canvas.width;
 const target=output.getContext('2d');if(!target)throw new Error('No se pudo girar la imagen.');
 target.translate(output.width/2,output.height/2);target.rotate(rotation*Math.PI/180);target.drawImage(canvas,-canvas.width/2,-canvas.height/2);
 return output.toDataURL('image/jpeg',.9);
}
