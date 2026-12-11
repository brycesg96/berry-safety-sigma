import {test,expect} from './test-fixture';
import type {BrowserContext,Page} from '@playwright/test';
import {mockEmergency,equipment,openPublicReview} from './emergency-fixture';
import {enterSafety,safetyActor} from './safety-fixture';
import {selectValue} from './select-fixture';
import {expectAccessible} from './accessibility-fixture';
import type {EmergencyNomenclature,EmergencySelection} from '../src/emergency-nomenclatures';
const origin='https://rwacygoxhkxxxkvushmb.supabase.co/rest/v1/rpc/';
const version='202612060035';
const picker=(page:Page)=>page.getByRole('combobox',{name:'Prefijo o placa del equipo',exact:true});
const number=(page:Page)=>page.getByRole('textbox',{name:'Número del equipo',exact:true});
async function prepare(context:BrowserContext,admin=false){
 const state=await mockEmergency(context,admin,true);
 state.equipment=[equipment({code:'HPF-004'}),equipment({id:'ed000000-0000-4000-8000-000000000002',code:'HPT-05',placement_kind:'Tractor'}),equipment({id:'ed000000-0000-4000-8000-000000000003',code:'EUF-092',placement_kind:'Camioneta'})];
 const managed={rows:[{prefix:'HPF',description:'Instalaciones',allows_hyphen:false,enabled:true,revision:1,equipment_count:1,aliases:[]},{prefix:'HPT',description:'Tractores',allows_hyphen:false,enabled:true,revision:1,equipment_count:1,aliases:[]}] as EmergencyNomenclature[],choice:null as EmergencySelection|null,gets:0,saves:[] as any[],adminReads:0,delay:0,conflict:false};
 await context.route(origin+'**',async route=>{
  const path=new URL(route.request().url()).pathname.split('/').at(-1),body=route.request().postDataJSON();
  if(path==='berry_emergency_identifiers')return route.fulfill({json:{version,prefixes:managed.rows.filter(row=>row.enabled).map(({prefix,description,allows_hyphen,aliases})=>({prefix,description,allows_hyphen,aliases}))}});
  if(path==='berry_emergency_selection'){managed.gets++;const selection=managed.choice;if(managed.delay)await new Promise(resolve=>setTimeout(resolve,managed.delay));return route.fulfill({json:{version,selection}});}
  if(path==='berry_save_emergency_selection'){managed.saves.push(body);managed.choice={value:body.p_value,is_plate:body.p_is_plate};return route.fulfill({json:{version,selection:managed.choice}});}
  if(path==='berry_admin_emergency_nomenclatures'){managed.adminReads++;return route.fulfill({json:{version,rows:managed.rows}});}
  if(path==='berry_save_emergency_nomenclature'){
   if(managed.conflict)return route.fulfill({status:409,json:{code:'23505'}});
   const old=managed.rows.find(row=>row.prefix===body.p_original),row:EmergencyNomenclature={...old,prefix:body.p_prefix,description:body.p_description,enabled:body.p_enabled,revision:(old?.revision||0)+1,equipment_count:old?.equipment_count||0,allows_hyphen:old?.allows_hyphen||false,aliases:old?.aliases||[]};
   const renamed=old&&old.prefix!==row.prefix?state.equipment.filter(e=>e.code.startsWith(old.prefix+'-')&&e.identifier_kind!=='plate'):[];
   if(renamed.length){row.aliases=[...row.aliases!,old!.prefix];for(const e of renamed){e.code=row.prefix+e.code.slice(old!.prefix.length);e.revision++;}if(managed.choice?.value===old!.prefix)managed.choice.value=row.prefix;}
   managed.rows=[...managed.rows.filter(item=>item!==old),row];return route.fulfill({json:{version,row,renamed_equipment:renamed.length}});
  }
  return route.fallback();
 });
 return {state,managed};
}
async function openAdmin(page:Page){
 await page.goto('./?acceso=cuenta&seccion=extintores');await page.getByLabel(/^Correo electrónico/).fill('seguridad@example.invalid');await page.getByLabel(/^Contraseña/).fill('Fictitious!47');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();await expect(page.getByRole('heading',{name:'Gestión de Extintores',exact:true})).toBeVisible();
}
for(const width of [1440,768,390])test(`nomenclaturas: administración compacta y cambios de sigla, tipo y disponibilidad (${width}px)`,async({page,context})=>{
 const {state,managed}=await prepare(context,true);await page.setViewportSize({width,height:1000});await openAdmin(page);await expect(page.getByRole('button',{name:'Gestionar nomenclaturas',exact:true})).toBeEnabled();expect(managed.adminReads).toBe(0);expect(state.requests.some(r=>r.path.endsWith('berry_emergency_equipment'))).toBe(false);
 await page.getByRole('button',{name:'Gestionar nomenclaturas',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Nomenclaturas y tipos',exact:true});await expect(dialog.getByRole('button',{name:'Editar HPF',exact:true})).toBeVisible();await expectAccessible(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:test.info().outputPath(`nomenclaturas-${width}.png`),fullPage:true});
 await dialog.getByRole('button',{name:'Añadir nomenclatura',exact:true}).click();await dialog.getByRole('textbox',{name:'Nomenclatura',exact:true}).fill('nue');await dialog.getByRole('textbox',{name:'Tipo',exact:true}).fill('Equipos de almacén');await dialog.getByRole('button',{name:'Guardar nomenclatura',exact:true}).click();await expect(dialog.getByRole('button',{name:'Editar NUE',exact:true})).toBeVisible();
 await dialog.getByRole('button',{name:'Editar HPF',exact:true}).click();await dialog.getByRole('textbox',{name:'Nomenclatura',exact:true}).fill('ALM');await dialog.getByRole('textbox',{name:'Tipo',exact:true}).fill('Almacenes');await expect(dialog.getByRole('status')).toContainText('1 equipo');await dialog.getByRole('button',{name:'Guardar nomenclatura',exact:true}).click();await expect(dialog.getByRole('status')).toContainText('1 código de equipo renombrado');expect(state.equipment[0].code).toBe('ALM-004');expect(state.equipment[0].id).toBe('ed000000-0000-4000-8000-000000000001');expect(managed.rows.find(row=>row.prefix==='ALM')?.description).toBe('Almacenes');
 await dialog.getByRole('button',{name:'Eliminar ALM',exact:true}).click();await dialog.getByRole('button',{name:'Eliminar del selector',exact:true}).click();await expect(dialog.getByRole('button',{name:'Restaurar ALM',exact:true})).toBeVisible();expect(state.equipment[0].enabled).toBe(true);await dialog.getByRole('button',{name:'Restaurar ALM',exact:true}).click();await expect(dialog.getByRole('button',{name:'Eliminar ALM',exact:true})).toBeVisible();
});
test('un conflicto mantiene el formulario y no anuncia un cambio exitoso',async({page,context})=>{
 const {managed,state}=await prepare(context,true);managed.conflict=true;await openAdmin(page);await page.getByRole('button',{name:'Gestionar nomenclaturas',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:'Editar HPF',exact:true}).click();await dialog.getByRole('textbox',{name:'Nomenclatura',exact:true}).fill('HPT');await dialog.getByRole('button',{name:'Guardar nomenclatura',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('No se aplicó ningún cambio');await expect(dialog.getByRole('textbox',{name:'Nomenclatura',exact:true})).toHaveValue('HPT');expect(state.equipment[0].code).toBe('HPF-004');
});
test('visitantes conservan la selección dentro del apartado y vuelven a HPF al salir',async({page,context})=>{
 const {managed}=await prepare(context);await page.setViewportSize({width:390,height:844});await openPublicReview(page);await expect(picker(page)).toHaveAttribute('data-value','HPF');await expect(number(page)).toHaveValue('');expect((await picker(page).boundingBox())!.height).toBeLessThanOrEqual(56);
 await selectValue(picker(page),'HPT');await number(page).fill('05');await page.getByRole('button',{name:'Lavaojos',exact:true}).click();await page.getByRole('button',{name:'Extintores',exact:true}).click();await expect(picker(page)).toHaveAttribute('data-value','HPT');await expect(number(page)).toHaveValue('');await page.getByRole('button',{name:'Volver a Yo Seguro',exact:true}).click();await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await expect(picker(page)).toHaveAttribute('data-value','HPF');expect(managed.gets).toBe(0);expect(managed.saves).toHaveLength(0);expect(await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('berry-emergency-selection')))).toHaveLength(0);
});
test('cuentas recuerdan solo la sigla y después una placa, también en otro navegador',async({page,context,browser})=>{
 const {managed}=await prepare(context);await enterSafety(page,false,'hub');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await selectValue(picker(page),'HPT');await number(page).fill('05');await expect.poll(()=>managed.saves.length).toBe(1);expect(managed.saves[0]).toMatchObject({p_actor:safetyActor,p_value:'HPT',p_is_plate:false});
 await page.getByRole('button',{name:'Volver a Yo Seguro',exact:true}).click();await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await expect(picker(page)).toHaveAttribute('data-value','HPT');await expect(number(page)).toHaveValue('');
 await picker(page).click();const search=page.getByRole('searchbox',{name:'Buscar opciones',exact:true});await expect(search).not.toBeFocused();await expect(page.getByRole('option',{name:/EUF-092/})).toHaveCount(0);await search.fill('euf');await page.getByRole('option',{name:/EUF-092/}).click();await expect(picker(page)).toHaveAttribute('data-value','plate:EUF-092');await expect.poll(()=>managed.saves.length).toBe(2);expect(managed.saves[1].p_value).toBe('EUF-092');
 const other=await browser.newContext();try{const {managed:remote}=await prepare(other);remote.choice=managed.choice;const remotePage=await other.newPage();await enterSafety(remotePage,false,'hub');await remotePage.getByRole('button',{name:/¡Yo Reviso!/}).click();await expect(picker(remotePage)).toHaveAttribute('data-value','plate:EUF-092');await expect(number(remotePage)).toHaveCount(0);}finally{await other.close();}
});
test('una preferencia remota tardía no reemplaza el número que ya se está escribiendo',async({page,context})=>{
 const {managed}=await prepare(context);managed.choice={value:'HPT',is_plate:false};managed.delay=1600;await enterSafety(page,false,'hub');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await expect(picker(page)).toHaveAttribute('data-value','HPF');await number(page).fill('004');await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toContainText('HPF-004');await page.waitForTimeout(1700);await expect(picker(page)).toHaveAttribute('data-value','HPF');await expect(number(page)).toHaveValue('004');
});
test('la gestión informa cuando falta el paso 35 y la búsqueda anterior sigue operativa',async({page,context})=>{
 await mockEmergency(context,true,true);await openAdmin(page);await page.getByRole('button',{name:'Gestionar nomenclaturas',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Nomenclaturas y tipos',exact:true});await expect(dialog.getByRole('alert')).toContainText('Falta activar el paso 35');await expect(dialog.getByRole('button',{name:'Añadir nomenclatura',exact:true})).toBeDisabled();
});
test('una preferencia tardía tampoco descarta una inspección iniciada con la placa recordada',async({page,context})=>{
 const {managed}=await prepare(context);managed.choice={value:'HPF',is_plate:false};managed.delay=2500;await enterSafety(page,false,'hub');await page.evaluate(id=>localStorage.setItem(`berry-emergency-selection-v1:${id}:extinguisher`,JSON.stringify({selection:{value:'EUF-092',is_plate:true},pending:false})),safetyActor);await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await expect(picker(page)).toHaveAttribute('data-value','plate:EUF-092');await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toBeVisible();await page.getByRole('button',{name:'Nueva inspección',exact:true}).click();const notes=page.getByRole('textbox',{name:'Observaciones',exact:true});await notes.fill('Revisión en curso');await page.waitForTimeout(2600);await expect(picker(page)).toHaveAttribute('data-value','plate:EUF-092');await expect(notes).toHaveValue('Revisión en curso');
});
test('la búsqueda reconoce una sigla anterior sin duplicarla en las opciones',async({page,context})=>{
 const {managed,state}=await prepare(context);managed.rows[0]={...managed.rows[0],prefix:'NUE',aliases:['HPF']};managed.rows.reverse();state.equipment[0].code='NUE-004';await openPublicReview(page);await expect(picker(page)).toHaveAttribute('data-value','NUE');await picker(page).click();const search=page.getByRole('searchbox',{name:'Buscar opciones',exact:true});await search.fill('HPF');await expect(page.getByRole('listbox').locator('[data-value="NUE"]')).toBeVisible();await expect(page.getByRole('listbox').locator('[data-value="HPF"]')).toHaveCount(0);await page.getByRole('listbox').locator('[data-value="NUE"]').click();await number(page).fill('004');await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toContainText('NUE-004');
});
