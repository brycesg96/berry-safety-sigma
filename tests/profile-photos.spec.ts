import {test,expect} from './test-fixture';
import type {BrowserContext,Page} from '@playwright/test';
import {mockSafety,safetyActor,safetyManagement} from './safety-fixture';
import {expectAccessible} from './accessibility-fixture';
const origin='https://rwacygoxhkxxxkvushmb.supabase.co';
async function photoFixture(context:BrowserContext){
 await mockSafety(context);
 const profile={id:safetyActor,email:'seguridad@example.invalid',full_name:'Trabajador de Campo',management:'Operaciones',area:'Campo',job_title:'Operario',role:'inspector',enabled:true,must_change_password:false,can_create_inspections:false,can_receive_inspections:false,access_revision:1,yo_seguro_management_id:safetyManagement,yo_seguro_scope_set:true,avatar_path:null as string|null,avatar_revision:0};
 const state={profile,files:new Map<string,Buffer>(),intents:new Map<string,any>(),uploads:0,finishes:0,loseReply:false,ready:true};
 await context.route(`${origin}/rest/v1/berry_profiles*`,route=>route.fulfill({json:new URL(route.request().url()).searchParams.has('id')?profile:[profile]}));
 await context.route(`${origin}/rest/v1/rpc/berry_*profile_photo*`,async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,body=req.postDataJSON();
  if(!state.ready)return route.fulfill({status:404,json:{code:'PGRST202'}});
  if(path.endsWith('photo_status'))return route.fulfill({json:{version:'202611280032'}});
  if(path.endsWith('begin_profile_photo')){if(!state.intents.has(body.p_id))state.intents.set(body.p_id,{id:body.p_id,path:`${safetyActor}/${body.p_id}.jpg`,completed:false});return route.fulfill({json:state.intents.get(body.p_id)});}
  if(path.endsWith('finish_profile_photo')){state.finishes++;const intent=state.intents.get(body.p_id);if(!intent.completed){profile.avatar_path=intent.path;profile.avatar_revision++;intent.completed=true;}if(state.loseReply){state.loseReply=false;return route.fulfill({status:503,json:{message:'Lost response'}});}return route.fulfill({json:profile});}
  if(path.endsWith('remove_profile_photo')){profile.avatar_path=null;profile.avatar_revision++;return route.fulfill({json:profile});}
  return route.fallback();
 });
 await context.route(`${origin}/storage/v1/object/**`,async route=>{
  const req=route.request(),url=decodeURIComponent(new URL(req.url()).pathname);
  if(!url.includes('berry-profile-photos'))return route.fallback();
  const path=url.split('berry-profile-photos/')[1];
  if(req.method()==='POST'){
   state.uploads++;let bytes=req.postDataBuffer()!;const begin=bytes.indexOf(Buffer.from([0xff,0xd8])),end=bytes.lastIndexOf(Buffer.from([0xff,0xd9]));if(begin>=0&&end>begin)bytes=bytes.subarray(begin,end+2);
   state.files.set(path,bytes);return route.fulfill({json:{Key:`berry-profile-photos/${path}`}});
  }
  if(req.method()==='DELETE'){for(const key of req.postDataJSON().prefixes||[])state.files.delete(key);return route.fulfill({json:[]});}
  return route.fulfill({contentType:'image/jpeg',body:state.files.get(path)||Buffer.alloc(0)});
 });
 return state;
}
async function enterProfile(page:Page){await page.goto('./?acceso=cuenta&seccion=perfil');await page.getByLabel(/^Correo electrónico/).fill('seguridad@example.invalid');await page.getByLabel(/^Contraseña/).fill('Fictitious!47');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();await expect(page.getByRole('heading',{name:'Mi perfil',exact:true})).toBeVisible();}
async function selectPhoto(page:Page){
 const data=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=600;const ctx=c.getContext('2d')!;ctx.fillStyle='#c8d8b2';ctx.fillRect(0,0,800,600);ctx.fillStyle='#315e46';ctx.fillRect(0,0,400,600);return c.toDataURL('image/png').split(',')[1];});
 await page.getByLabel('Archivo de foto de perfil',{exact:true}).setInputFiles({name:'foto.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
 await expect(page.getByRole('dialog',{name:'Ajustar foto de perfil',exact:true})).toBeVisible();
 await page.getByRole('slider',{name:'Acercamiento de la foto de perfil',exact:true}).fill('1.5');
 await page.getByRole('img',{name:'Encuadre de la foto de perfil',exact:true}).press('ArrowRight');
 await page.getByRole('button',{name:'Usar esta foto',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
}
for(const width of [1440,768,390])test(`perfil con foto circular, encuadre, carga ligera, persistencia y eliminación (${width}px)`,async({page,context})=>{
 const state=await photoFixture(context);await page.setViewportSize({width,height:1000});await enterProfile(page);
 await expect(page.getByRole('heading',{name:'Datos personales',exact:true})).toBeVisible();await expectAccessible(page);
 await selectPhoto(page);await expect(page.getByRole('button',{name:'Entrar al espacio de trabajo',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Guardar foto',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Foto actualizada.'})).toBeVisible();
 expect(state.uploads).toBe(1);expect(state.profile.avatar_revision).toBe(1);expect([...state.files.values()][0].length).toBeLessThan(262144);
 await expect(page.locator('.profile-portrait .profile-avatar img')).toHaveCount(1);
 const dimensions=await page.locator('.profile-portrait img').evaluate(async (element:HTMLImageElement)=>{await element.decode();return[element.naturalWidth,element.naturalHeight];});expect(dimensions).toEqual([320,320]);
 await expectAccessible(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:test.info().outputPath(`mi-perfil-${width}.png`),fullPage:true});
 await page.getByRole('button',{name:'Entrar al espacio de trabajo',exact:true}).click();await expect(page.getByRole('heading',{name:'Yo Seguro',exact:true})).toBeVisible();
 const menu=page.getByRole('button',{name:'Abrir menú',exact:true});if(await menu.isVisible())await menu.click();await expect(page.locator('.user-card .profile-avatar img')).toHaveCount(1);
 await page.getByRole('button',{name:'Editar mi perfil',exact:true}).click();await expect(page.locator('.profile-modal-avatar img')).toHaveCount(1);
 await page.getByRole('button',{name:'Ir a mi perfil',exact:true}).click();await expect(page.locator('.profile-portrait img')).toHaveCount(1);
 await page.getByRole('button',{name:'Quitar',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Foto retirada.'})).toBeVisible();expect(state.profile.avatar_path).toBeNull();await expect(page.locator('.profile-portrait img')).toHaveCount(0);
});
test('reintentar una confirmación perdida conserva la misma foto y no la sube otra vez',async({page,context})=>{
 const state=await photoFixture(context);state.loseReply=true;await enterProfile(page);await selectPhoto(page);await page.getByRole('button',{name:'Guardar foto',exact:true}).click();await expect(page.getByRole('alert')).toContainText('reintentar');await expectAccessible(page);await page.getByRole('button',{name:'Guardar foto',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Foto actualizada.'})).toBeVisible();expect(state.uploads).toBe(1);expect(state.finishes).toBe(2);expect(state.profile.avatar_revision).toBe(1);
});
test('sin el paso de fotos activo el perfil conserva las iniciales y permite editar sus datos',async({page,context})=>{
 const state=await photoFixture(context);state.ready=false;await enterProfile(page);await expect(page.getByRole('button',{name:'Elegir foto de perfil',exact:true})).toBeDisabled();await expect(page.getByRole('textbox',{name:'Nombres y apellidos',exact:true})).toBeEnabled();await expect(page.locator('.profile-portrait .profile-avatar')).toHaveText('TD');
});
