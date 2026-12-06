import {test,expect} from './test-fixture';
import {mockSafety} from './safety-fixture';

function gate(){let release!:()=>void;const promise=new Promise<void>(resolve=>{release=resolve;});return {promise,release};}
test('el acceso conserva la misma animación y consulta configuración e inspecciones sin esperar datos independientes',async({page,context})=>{
 await mockSafety(context,true);
 const profile=gate(),schema=gate(),directory=gate(),inspections=gate();const gates=[profile,schema,directory,inspections];
 const started={profile:false,schema:false,directory:false,inspections:false};
 await context.route('**/rest/v1/**',async route=>{
  const url=new URL(route.request().url());
  const key=url.pathname.endsWith('/berry_profiles')?(url.searchParams.has('id')?'profile':'directory'):url.pathname.endsWith('/berry_schema_status')?'schema':url.pathname.endsWith('/berry_inspections')?'inspections':null;
  if(key){started[key]=true;await ({profile,schema,directory,inspections})[key].promise;}
  await route.fallback();
 });
 try{
  await page.goto('./?acceso=cuenta');await page.getByLabel(/^Correo electrónico/).fill('seguridad@example.invalid');await page.getByLabel(/^Contraseña/).fill('Fictitious!47');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
  await expect.poll(()=>started.profile&&started.schema).toBe(true);
  const overlay=page.locator('.access-transition-overlay');await expect(overlay.getByRole('status')).toHaveText('Preparando tu espacio de trabajo…');
  await overlay.locator('.berry-skeleton-frame').evaluate(element=>(window as any).startupFrame=element);
  profile.release();schema.release();
  await expect.poll(()=>started.directory&&started.inspections).toBe(true);
  expect(await overlay.locator('.berry-skeleton-frame').evaluate(element=>element===(window as any).startupFrame)).toBe(true);
  directory.release();await expect(page.getByRole('heading',{name:'Mis inspecciones',exact:true})).toHaveCount(0);
  await expect(overlay.getByRole('status')).toHaveText('Preparando tu espacio de trabajo…');
  expect(await overlay.locator('.berry-skeleton-frame').evaluate(element=>element===(window as any).startupFrame)).toBe(true);
  inspections.release();await expect(page.getByRole('heading',{name:'Mis inspecciones',exact:true})).toBeVisible();await expect(overlay).toBeHidden();
 }finally{for(const item of gates)item.release();}
});

test('el acceso inicial no descarga el editor, la administración ni el exportador PDF',async({page,context})=>{
 await mockSafety(context);const requests:string[]=[];page.on('request',request=>requests.push(new URL(request.url()).pathname));
 await page.goto('./?acceso=cuenta');await expect(page.getByRole('heading',{name:'Inicia sesión',exact:true})).toBeVisible();
 expect(requests.filter(path=>['/src/App.tsx','/src/CloudWorkspace.tsx','/src/InspectionDashboard.tsx','/src/CloudAdministration.tsx','/src/pdf.ts','/src/ProfilePhotoPicker.tsx'].includes(path))).toEqual([]);
 expect(await page.getByAltText('Hortifrut',{exact:true}).first().getAttribute('src')).toContain('hortifrut.svg');
});

test('cerrar sesión durante la transición impide que una respuesta tardía vuelva a abrir la cuenta',async({page,context})=>{
 await mockSafety(context,true);const profile=gate();let requested=false;
 await context.route('**/rest/v1/berry_profiles?*',async route=>{requested=true;await profile.promise;await route.fallback();});
 try{
  await page.goto('./?acceso=cuenta');await page.getByLabel(/^Correo electrónico/).fill('seguridad@example.invalid');await page.getByLabel(/^Contraseña/).fill('Fictitious!47');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();await expect.poll(()=>requested).toBe(true);
  await page.locator('.access-transition-overlay').getByRole('button',{name:'Cerrar sesión en este dispositivo',exact:true}).click();await expect(page.getByRole('heading',{name:'Inicia sesión',exact:true})).toBeVisible();profile.release();await expect(page.getByRole('heading',{name:'Mis inspecciones',exact:true})).toHaveCount(0);
 }finally{profile.release();}
});

test('un módulo que no se descarga ofrece un reintento y recupera la sesión sin pedir otra contraseña',async({page,context})=>{
 await mockSafety(context);let fail=true,tokens=0;page.on('request',request=>{if(new URL(request.url()).pathname==='/auth/v1/token')tokens++;});
 await page.route('**/src/CloudWorkspace.tsx*',route=>fail?route.abort('failed'):route.continue());
 await page.goto('./?acceso=cuenta');await page.getByLabel(/^Correo electrónico/).fill('seguridad@example.invalid');await page.getByLabel(/^Contraseña/).fill('Fictitious!47');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
 await expect(page.getByRole('heading',{name:'No pudimos abrir esta pantalla',exact:true})).toBeVisible();await expect(page.locator('.access-transition-overlay')).toBeHidden();fail=false;
 await page.getByRole('button',{name:'Volver a cargar',exact:true}).click();await expect(page.getByRole('heading',{name:'Yo Seguro',exact:true})).toBeVisible();expect(tokens).toBe(1);
});
