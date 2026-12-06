import {test,expect} from './test-fixture';
import {mockSafety,enterSafety,safetyActor} from './safety-fixture';

test('un historial grande conserva todos los registros y consulta las páginas restantes con concurrencia limitada',async({page,context})=>{
 await mockSafety(context);await enterSafety(page,false,'hub');
 const draft=await page.evaluate(async actor=>{const {newInspection}=await import('/src/model.ts');return newInspection({name:'Prueba de paginación',email:'seguridad@example.invalid',accountId:actor,storage:'cloud'});},safetyActor);
 const rows=Array.from({length:351},(_,index)=>{const id='f1100000-0000-4000-8000-'+String(index+1).padStart(12,'0');return {id,author_id:safetyActor,data:{...draft,id},revision:1,workflow:'draft',updated_at:new Date(Date.UTC(2026,10,1,0,0,351-index)).toISOString(),final_excel_stored:false};});
 let release!:()=>void;const pages=new Promise<void>(resolve=>release=resolve),offsets:number[]=[];let active=0,maxActive=0,omitRow=false;
 await context.route('**/rest/v1/rpc/berry_cloud_session',route=>route.fulfill({json:safetyActor}));
 await context.route('**/rest/v1/berry_inspections?*',async route=>{
  const url=new URL(route.request().url()),offset=Number(url.searchParams.get('offset')||0);expect(url.searchParams.get('or')).toContain(safetyActor);offsets.push(offset);
  if(offset){active++;maxActive=Math.max(maxActive,active);await pages;active--;}
  const selected=rows.slice(offset,offset+100);if(omitRow&&offset===200)selected.shift();await route.fulfill({json:selected,headers:{'access-control-expose-headers':'content-range','content-range':`${offset}-${offset+selected.length-1}/351`}});
 });
 try{
  const loaded=page.evaluate(async actor=>{const {loadCloudInspections}=await import('/src/cloud-store.ts');const records=await loadCloudInspections(actor);return records.map(item=>item.id);},safetyActor);
  await expect.poll(()=>offsets.length).toBe(4);expect(maxActive).toBe(3);release();const ids=await loaded;expect(ids).toHaveLength(351);expect(new Set(ids).size).toBe(351);expect(ids).toEqual(rows.map(row=>row.id));
  omitRow=true;
  const changed=await page.evaluate(async actor=>{const {loadCloudInspections}=await import('/src/cloud-store.ts');const {getOfflineCache}=await import('/src/offline-store.ts');let error='';try{await loadCloudInspections(actor);}catch(problem){error=(problem as Error).message;}return {error,cached:(await getOfflineCache<any[]>(actor,'inspections'))?.length};},safetyActor);
  expect(changed.error).toContain('La lista de inspecciones cambió');expect(changed.cached).toBe(351);
 }finally{release();}
});
