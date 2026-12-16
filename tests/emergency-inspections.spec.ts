import { splitEmergencyCode } from '../src/emergency-codes';
import {test,expect} from './test-fixture';
import type {Page} from '@playwright/test';
import {chooseEmergencyKind,mockEmergency,openPublicReview,equipment} from './emergency-fixture';
import {enterSafety,safetyArea,safetyActor} from './safety-fixture';
import {selectValue} from './select-fixture';
import {expectAccessible} from './accessibility-fixture';
const historyAction='Historial del equipo',downloadTitle='Descarga la inspección de este extintor';
const png={name:'evidencia.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')};
async function loadEquipment(page:Page,code='EXT-001'){const parts=splitEmergencyCode(code)!;await selectValue(page.getByRole('combobox',{name:/^Prefijo(?: o placa)? del equipo$/}),parts.prefix);await page.getByRole('textbox',{name:'Número del equipo',exact:true}).fill(parts.number);await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toContainText(code);}
async function newReview(page:Page){
 const heading=page.getByRole('heading',{name:'Nueva inspección',exact:true});
 if(!await heading.isVisible())await page.getByRole('button',{name:'Nueva inspección',exact:true}).click();
 await expect(heading).toBeVisible();
}
async function fillReview(page:Page,name='Ana Trabajadora',withPhotos=true){
 await newReview(page);
 const worker=page.getByRole('textbox',{name:'Nombres y apellidos',exact:true});
 if(await worker.count()){
  await worker.fill(name);
  await page.getByRole('textbox',{name:'N° de legajo',exact:true}).fill('1234');
 }
 await selectValue(page.getByRole('combobox',{name:'Estado del equipo',exact:true}),'attention');
 await page.getByRole('textbox',{name:'Observaciones',exact:true}).fill('Manómetro con lectura fuera del rango indicado.');
 if(withPhotos){await page.getByLabel('Foto del extintor completo',{exact:true}).setInputFiles(png);await page.getByLabel('Foto de la cartilla del extintor',{exact:true}).setInputFiles({...png,name:'cartilla.png'});await expect(page.locator('.er-required-photo-preview img')).toHaveCount(2);await expect(page.getByRole('button',{name:'Registrar inspección',exact:true})).toBeEnabled();}
}
for(const width of [1440,768,390])test(`un trabajador sin cuenta inspecciona un extintor por código y conserva la privacidad (${width}px)`,async({page,context})=>{
 const state=await mockEmergency(context);await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});await openPublicReview(page);await loadEquipment(page);
 await expect(page.getByRole('region',{name:'Ficha del equipo'})).toContainText('SERIE-001');await expect(page.getByRole('region',{name:'Ficha del equipo'})).toContainText('6 kg');await newReview(page);await expect(page.getByRole('combobox',{name:'Estado del equipo',exact:true})).toHaveAttribute('data-value','');
 await expect(page.getByRole('button',{name:historyAction,exact:true})).toHaveCount(0);await expect(page.getByRole('region',{name:downloadTitle,exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Registrar equipo',exact:true})).toHaveCount(0);
 await expectAccessible(page);await fillReview(page);await expectAccessible(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:test.info().outputPath(`yo-reviso-formulario-${width}.png`),fullPage:true});
 await page.getByRole('button',{name:'Registrar inspección',exact:true}).click();await expect(page.getByRole('region',{name:'Inspección registrada',exact:true})).toBeVisible();expect(state.inspections).toHaveLength(1);expect(state.inspections[0]).toMatchObject({worker_name:'Ana Trabajadora',inspector_id:null,submission_source:'guest',employee_code:'1234',state:'attention'});expect(state.files.size).toBe(2);expect(state.inspections[0].photos.map(photo=>photo.name)).toEqual(['Extintor completo','Cartilla del extintor']);
 expect(state.requests.filter(request=>request.path.includes('berry_emergency_inspections'))).toHaveLength(0);expect(state.requests.every(request=>!request.authorization.includes('.fixture'))).toBe(true);expect(state.safety.requests.filter(path=>path.startsWith('/auth/'))).toEqual([]);await expectAccessible(page);
});
test('respuesta de recepción perdida y subida parcial reintentan el mismo envío sin duplicar revisiones',async({page,context})=>{
 const state=await mockEmergency(context);state.failReceipt=true;await openPublicReview(page);await loadEquipment(page);
 const cartilla=page.locator('.er-review-turn');
 await cartilla.evaluate(node=>{
  node.addEventListener('animationstart',event=>{
   if(event.animationName==='er-review-flip'&&event.target instanceof HTMLElement){
    const style=getComputedStyle(event.target);
    node.dataset.lastTurn=style.animationDirection;
    node.dataset.turnDuration=style.animationDuration;
    node.dataset.visibleFaces=String([...node.querySelectorAll('.er-review-face')].filter(face=>getComputedStyle(face).display!=='none').length);
   }
  });
 });
 await fillReview(page);
 await expect(cartilla).toHaveAttribute('data-last-turn','normal');await expect(cartilla).toHaveAttribute('data-turn-duration','0.72s');await expect(cartilla).toHaveAttribute('data-visible-faces','2');
 await page.getByRole('button',{name:'Registrar inspección',exact:true}).click();await expect(page.getByRole('alert')).toContainText('confirmar');expect(state.inspections).toHaveLength(1);expect(state.uploads).toBe(2);await expect(page.getByRole('textbox',{name:'Número del equipo',exact:true})).toHaveAttribute('readonly','');await page.getByRole('button',{name:'Reintentar inspección',exact:true}).click();await expect(page.getByRole('heading',{name:'Inspección registrada',exact:true})).toBeFocused();expect(state.inspections).toHaveLength(1);expect(state.uploads).toBe(2);expect(state.begins).toBe(2);
 await expect(cartilla).toHaveAttribute('data-last-turn','reverse');
 await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toBeVisible();
});
test('una subida interrumpida conserva las fotos y un cambio de ficha exige preparar un envío nuevo',async({page,context})=>{
 const state=await mockEmergency(context);state.failUploadAt=2;await openPublicReview(page);await loadEquipment(page);await fillReview(page);await page.getByRole('button',{name:'Registrar inspección',exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();expect(state.inspections).toHaveLength(0);expect(state.files.size).toBe(1);
 state.equipment[0].revision=2;state.equipment[0].serial_number='SERIE-NUEVA';await page.getByRole('button',{name:'Reintentar inspección',exact:true}).click();await expect(page.getByRole('alert')).toContainText('ficha');expect(state.inspections).toHaveLength(0);
 await page.getByRole('button',{name:'Actualizar ficha y preparar nuevo envío',exact:true}).click();await page.getByRole('button',{name:'Cartilla de inspección',exact:true}).click();await expect(page.getByRole('region',{name:'Ficha del equipo'})).toContainText('SERIE-NUEVA');await newReview(page);await expect(page.getByRole('textbox',{name:'Observaciones',exact:true})).toHaveValue('Manómetro con lectura fuera del rango indicado.');await expect(page.locator('.er-required-photo-preview img')).toHaveCount(2);await expect(page.getByRole('button',{name:'Registrar inspección',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Registrar inspección',exact:true}).click();await expect(page.getByRole('heading',{name:'Inspección registrada',exact:true})).toBeVisible();expect(state.inspections).toHaveLength(1);expect(state.inspections[0].equipment_snapshot.serial_number).toBe('SERIE-NUEVA');
});
test('no confunde respuestas de códigos distintos y protege los datos al cambiar de equipo',async({page,context})=>{
 const state=await mockEmergency(context);state.equipment.push(equipment({id:'ed000000-0000-4000-8000-000000000002',code:'EXT-002',serial_number:'SEGUNDO'}));state.delays.set('EXT-001',1100);await openPublicReview(page);const search=page.getByRole('textbox',{name:'Número del equipo',exact:true});await selectValue(page.getByRole('combobox',{name:/^Prefijo(?: o placa)? del equipo$/}),'EXT');await search.fill('001');await expect.poll(()=>state.requests.some(request=>request.body?.p_code==='EXT-001')).toBe(true);await search.fill('002');await expect(page.getByRole('region',{name:'Ficha del equipo'})).toContainText('SEGUNDO');await expect.poll(()=>state.settled).toBe(2);await expect(page.getByRole('region',{name:'Ficha del equipo'})).toContainText('EXT-002');
 await newReview(page);await page.getByRole('textbox',{name:'Nombres y apellidos',exact:true}).fill('Ana');await chooseEmergencyKind(page,'eyewash');await expect(page.getByRole('dialog',{name:'Tienes una inspección en curso',exact:true})).toBeVisible();await page.getByRole('button',{name:'Seguir revisando',exact:true}).click();await expect(page.getByRole('textbox',{name:'Nombres y apellidos',exact:true})).toHaveValue('Ana');await page.getByRole('button',{name:'Cambiar equipo',exact:true}).click();await page.getByRole('button',{name:'Descartar y continuar',exact:true}).click();await expect(search).toHaveValue('');
});
test('la búsqueda desplaza la vista durante la consulta y el historial lleva directamente a los meses',async({page,context})=>{
 const state=await mockEmergency(context,true,true);
 const response=Promise.withResolvers<void>();
 await context.route('**/rest/v1/rpc/berry_emergency_cartilla',async route=>{
  await response.promise;
  await route.fallback();
 });
 await page.setViewportSize({width:390,height:740});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await enterSafety(page,true,'hub');
 await page.getByRole('button',{name:/¡Yo Reviso!/}).click();
 await selectValue(page.getByRole('combobox',{name:'Prefijo o placa del equipo',exact:true}),'EXT');
 await page.evaluate(()=>{
  const original=Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView=function(options){
   if(this.matches('.er-lookup-results,.er-history-sections')&&typeof options==='object'){
    this.setAttribute('data-scroll-behavior',options.behavior||'');
   }
   original.call(this,options);
  };
 });
 const results=page.locator('.er-lookup-results');
 const input=page.getByRole('textbox',{name:'Número del equipo',exact:true});
 try{
  await input.fill('001');
  await expect(results).toHaveAttribute('data-scroll-behavior','smooth');
  await expect(results.getByRole('status')).toHaveText('Buscando equipo…');
  await expect.poll(()=>results.evaluate(section=>section.getBoundingClientRect().top)).toBeLessThan(100);
  expect(state.settled).toBe(0);
  await expect(input).toBeFocused();
 }finally{response.resolve();}
 await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toBeVisible();
 const historyButton=page.getByRole('button',{name:historyAction,exact:true}),editButton=page.getByRole('button',{name:'Editar cartilla',exact:true});
 const editBox=(await editButton.boundingBox())!,historyBox=(await historyButton.boundingBox())!;
 expect(Math.abs(editBox.y-historyBox.y)).toBeLessThan(2);
 expect(editBox.x+editBox.width).toBeLessThan(historyBox.x);
 await historyButton.click();
 const monthly=page.getByRole('region',{name:'Historial mensual de inspecciones',exact:true});
 await expect(monthly.getByRole('heading')).toBeFocused();
 await expect(monthly.locator('dt')).toHaveCount(12);
 await expect(page.locator('.er-history-sections')).toHaveAttribute('data-scroll-behavior','smooth');
 await expect(monthly.getByRole('heading')).toBeInViewport();
 await expect(monthly.locator('details')).toHaveCount(0);
 await page.emulateMedia({reducedMotion:'reduce'});
 await historyButton.click();
 await expect(page.locator('.er-history-sections')).toHaveAttribute('data-scroll-behavior','instant');
 await expect(monthly.getByRole('heading')).toBeInViewport();
});
test('el selector empieza contraído y distingue los formatos pendientes',async({page,context})=>{
 const state=await mockEmergency(context);
 await openPublicReview(page);
 const control=page.getByRole('combobox',{name:/^Equipo a inspeccionar/});
 await expect(control).toHaveAttribute('aria-expanded','false');await expect(control).toContainText('Extintores');
 await expect(control.locator('.er-agent-emblem')).toHaveCSS('background-image',/extinguisher-agent-icons/);
 await expect(page.getByText('Registra tu revisión',{exact:true})).toHaveCount(0);
 const menu=page.locator('.er-kind-selector .location-select-reveal');
 await control.press('Enter');await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(2);
 await expect.poll(async()=>(await menu.boundingBox())?.height).toBeGreaterThan(90);
 await control.press('Escape');await expect(control).toHaveAttribute('aria-expanded','false');
 await expect.poll(async()=>(await menu.boundingBox())?.height).toBe(0);
 for(const [kind,name] of [['eyewash','Lavaojos'],['shower','Duchas lavaojos']] as const){
  await chooseEmergencyKind(page,kind);
  await expect(control).toHaveAttribute('aria-expanded','false');await expect(control).toContainText(name);
  await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
  await expect(page.getByRole('textbox',{name:'Número del equipo',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Registrar inspección',exact:true})).toHaveCount(0);
 }
 await chooseEmergencyKind(page,'extinguisher');
 await expect(control).toContainText('Extintores');await expect(control).toHaveAttribute('aria-expanded','false');
 expect(state.begins).toBe(0);await expectAccessible(page);
});
test('solo la cuenta recuerda el tipo seleccionado al volver a Yo Reviso',async({page,context})=>{
 await mockEmergency(context);
 await enterSafety(page,false,'hub');
 const entry=page.getByRole('button',{name:/¡Yo Reviso!/});
 await entry.click();await chooseEmergencyKind(page,'eyewash');
 const control=page.getByRole('combobox',{name:/^Equipo a inspeccionar/});
 await page.getByRole('button',{name:'Volver a Yo Seguro',exact:true}).click();await entry.click();
 await expect(control).toContainText('Lavaojos');await expect(control).toHaveAttribute('aria-expanded','false');
 await openPublicReview(page);
 await expect(control).toContainText('Extintores');await expect(control).toHaveAttribute('aria-expanded','false');
});
test('Administración registra la ficha real y una cuenta revisa evidencias enviadas sin cuenta',async({page,context})=>{
 const state=await mockEmergency(context,true);state.equipment=[];await enterSafety(page,true,'hub');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await expect(page.getByRole('button',{name:'Registrar equipo',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Registrar equipo',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Registrar extintor',exact:true});await dialog.getByRole('textbox',{name:'Código',exact:true}).fill('EXT-100');await selectValue(dialog.getByRole('combobox',{name:'Área del equipo',exact:true}),safetyArea);await dialog.getByRole('textbox',{name:'Ubicación (edificio, piso o área)',exact:true}).fill('Taller principal · Piso 1');await dialog.getByRole('textbox',{name:'N° de serie',exact:true}).fill('REAL-100');await dialog.getByRole('button',{name:'Guardar ficha',exact:true}).click();await expect(page.getByRole('region',{name:'Ficha del equipo'})).toContainText('REAL-100');
 const session=await page.evaluate(()=>localStorage.getItem('berry-supabase-auth-v1'));const worker=await context.newPage();await openPublicReview(worker);await loadEquipment(worker,'EXT-100');await fillReview(worker);await worker.getByRole('button',{name:'Registrar inspección',exact:true}).click();await expect(worker.getByRole('heading',{name:'Inspección registrada',exact:true})).toBeVisible();expect(await worker.evaluate(()=>localStorage.getItem('berry-supabase-auth-v1'))).toBe(session);const guestRequests=state.requests.filter(request=>request.path.endsWith('berry_begin_emergency_inspection'));expect(guestRequests[0].authorization).not.toContain('.fixture');
 await page.getByRole('button',{name:'Cambiar equipo',exact:true}).click();await loadEquipment(page,'EXT-100');await page.getByRole('button',{name:historyAction,exact:true}).click();await expect(page.getByRole('region',{name:downloadTitle,exact:true})).toContainText('Ana Trabajadora');await page.getByRole('button',{name:/Ver inspección de Ana Trabajadora/}).click();const detail=page.getByRole('dialog',{name:'Inspección · EXT-100',exact:true});await expect(detail).toContainText('1234');await expect(detail).toContainText('Manómetro');await expect(detail.locator('figcaption')).toContainText(['Extintor completo','Cartilla del extintor']);await expect(detail.locator('.er-detail-images img')).toHaveCount(2);await expectAccessible(page);await page.screenshot({path:test.info().outputPath('yo-reviso-detalle-privado.png'),fullPage:true});await worker.close();
});

test('una cuenta registra con su identidad y no muestra controles de catálogo para personal normal',async({page,context})=>{
 const state=await mockEmergency(context);await enterSafety(page,false,'hub');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await loadEquipment(page);
 await newReview(page);await expect(page.locator('.er-inspector-name')).toContainText('Trabajador de Campo');await expect(page.getByRole('textbox',{name:'Nombres y apellidos',exact:true})).toHaveCount(0);await expect(page.getByRole('textbox',{name:'N° de legajo',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Registrar equipo',exact:true})).toHaveCount(0);
 await fillReview(page);await expectAccessible(page);await page.getByRole('button',{name:'Registrar inspección',exact:true}).click();await expect(page.getByRole('heading',{name:'Inspección registrada',exact:true})).toBeVisible();expect(state.inspections[0]).toMatchObject({submission_source:'account',inspector_id:safetyActor,worker_name:'Trabajador de Campo',employee_code:'',signature_path:null});expect(state.requests.find(request=>request.path.endsWith('berry_begin_emergency_inspection'))?.authorization).toContain('.fixture');
});
test('una cuenta de otra gerencia solo obtiene la ficha pública del código, sin personas, firmas ni historial privado',async({page,context})=>{
 const state=await mockEmergency(context),other=state.safety.catalog[1];state.equipment[0]=equipment({management_id:other.id,area_id:other.areas[0].id,area_name:'Servicios',management_name:'Administración'});
 await enterSafety(page,false,'hub');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await loadEquipment(page);await expect(page.getByRole('region',{name:'Ficha del equipo'})).toContainText('Servicios');await expect(page.getByRole('region',{name:downloadTitle,exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:historyAction,exact:true})).toHaveCount(0);expect(state.requests.filter(request=>request.path.endsWith('berry_emergency_inspections'))).toHaveLength(0);
});

function importedFixture(state:Awaited<ReturnType<typeof mockEmergency>>,assigned=false){
 const owner=state.safety.catalog[1],user=state.safety.catalog[0];
 state.equipment[0]=equipment({code:'LGC-100',serial_number:'000637',area_id:assigned?user.areas[0].id:null,management_id:assigned?user.id:null,area_name:assigned?user.areas[0].name:undefined,management_name:assigned?user.name:undefined,owner_management_id:owner.id,owner_name:owner.name,owner_management_name:owner.name,manufacture_year:2017,last_hydro_date:null,next_hydro_date:null,last_hydro_year:2022,next_hydro_year:2027,legacy_available:true,classification:'FUNDO',placement_kind:'Instalación'});
 state.legacy.push({id:'ee000000-0000-4000-8000-000000000001',equipment_id:state.equipment[0].id,source_row:100,official_date:'2026-10-06',previous_date:'2026-09-10',state_original:'OPERATIVO',notes:'Observación privada de la base anterior.',inspector_code:'INSPECTOR-ANTERIOR',months:{Enero:'12 enero 2025',Octubre:'17 octubre 2026',Noviembre:'2026-10-06'},original:{'FECHA DE INSPECCIÓN':'2026-10-06','Noviembre':'2026-10-06','AÑO DE FABRICACIÓN':'2017'},imported_at:new Date().toISOString()});
 return {owner,user};
}

for(const width of [1440,768,390])test(`la ficha importada usa H y permite levantar la gerencia usuaria sin cambiar la responsable (${width}px)`,async({page,context})=>{
 const state=await mockEmergency(context,false,true),{owner,user}=importedFixture(state);await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
 await openPublicReview(page);await loadEquipment(page,'LGC-100');
 const facts=page.getByRole('region',{name:'Ficha del equipo',exact:true});await expect(facts).toContainText('LGC-100');await expect(facts).toContainText('000637');
 await expect(facts.getByText('Sin registrar',{exact:true})).toBeVisible();
 await expect(facts.locator('dl>div').filter({hasText:'Última prueba hidrostática'}).locator('dd')).toHaveText('2022');
 await expect(page.locator('.er-last-date')).toHaveText('06 oct. 2026');
 await expect(page.getByRole('region',{name:'Historial mensual de inspecciones'})).toHaveCount(0);
 await expect(page.getByText('INSPECTOR-ANTERIOR')).toHaveCount(0);
 await newReview(page);const areaPicker=page.getByRole('combobox',{name:'Área usuaria',exact:true});await areaPicker.click();
 await expect(page.getByRole('searchbox',{name:'Buscar opciones',exact:true})).not.toBeFocused();await page.keyboard.press('Escape');
 await selectValue(areaPicker,user.areas[0].id);await expect(areaPicker.locator(".location-select-value small")).toHaveText(user.name,{ignoreCase:true});
 await fillReview(page);await expectAccessible(page);expect(state.equipment[0].area_id).toBeNull();
 await page.screenshot({path:test.info().outputPath(`inventario-campo-${width}.png`),fullPage:true});
 await page.getByRole('button',{name:'Registrar inspección',exact:true}).click();await expect(page.getByRole('heading',{name:'Inspección registrada',exact:true})).toBeVisible();
 expect(state.equipment[0].area_id).toBe(user.areas[0].id);expect(state.equipment[0].management_id).toBe(user.id);expect(state.equipment[0].owner_management_id).toBe(owner.id);
 expect(state.inspections[0].equipment_snapshot.last_hydro_year).toBe(2022);expect(state.inspections[0].equipment_snapshot.last_hydro_date).toBeNull();expect(state.inspections[0].employee_code).toBe('1234');
 expect(state.legacy[0].inspector_code).toBe('INSPECTOR-ANTERIOR');expect(state.requests.filter(request=>request.path.endsWith('berry_emergency_legacy_records'))).toHaveLength(0);
 await expect(facts).toContainText('Mantenimiento');await newReview(page);await expect(page.getByRole('region',{name:'Ubicación usuaria del equipo'})).toHaveCount(0);
});

test('la ficha importada conserva la asignación ante una respuesta perdida y no repite evidencias ni inspecciones',async({page,context})=>{
 const state=await mockEmergency(context,false,true),{user}=importedFixture(state);state.failReceipt=true;await openPublicReview(page);await loadEquipment(page,'LGC-100');
 await newReview(page);await selectValue(page.getByRole('combobox',{name:'Área usuaria',exact:true}),user.areas[0].id);await fillReview(page);
 await page.getByRole('button',{name:'Registrar inspección',exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();expect(state.inspections).toHaveLength(1);expect(state.equipment[0].revision).toBe(2);
 await page.getByRole('button',{name:'Reintentar inspección',exact:true}).click();await expect(page.getByRole('heading',{name:'Inspección registrada',exact:true})).toBeVisible();expect(state.inspections).toHaveLength(1);expect(state.uploads).toBe(2);expect(state.equipment[0].revision).toBe(2);
});

test('Administración consulta el antecedente H y edita años sin inventar fechas ni mezclar gerencias',async({page,context})=>{
 const state=await mockEmergency(context,true,true),{owner,user}=importedFixture(state);
 Object.assign(state.equipment[0],{agent:'Pqs',capacity:'06 Kg'});
 await page.setViewportSize({width:390,height:1000});await enterSafety(page,true,'hub');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await loadEquipment(page,'LGC-100');
 await page.clock.setFixedTime(new Date('2026-12-11T16:00:00Z'));
 const history=page.getByRole('region',{name:'Historial mensual de inspecciones',exact:true});await expect(history).toHaveCount(0);
 await page.getByRole('button',{name:historyAction,exact:true}).click();await expect(history.locator('details')).toHaveCount(0);
 await expect(history.locator('dt')).toHaveText(['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Setiembre','Octubre','Noviembre','Diciembre']);
 await expect(history).not.toContainText('INSPECTOR-ANTERIOR');await expect(history).not.toContainText('Observación privada');
 await expect(history.locator('.er-history-months>div').filter({hasText:'Octubre'}).locator('time')).toHaveText(['06 oct. 2026','17 oct. 2026']);
 await expect(history.locator('.er-history-months>div').filter({hasText:'Diciembre'})).toHaveAttribute('data-empty','true');
 await expect(history.locator('.er-history-months>div').filter({hasText:'Enero'}).locator('dd')).toHaveText('Sin información');await expectAccessible(page);
 await page.getByRole('button',{name:'Editar cartilla',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Editar ficha del extintor',exact:true});
 await expect(dialog.getByRole('combobox',{name:'Última prueba hidrostática (año)',exact:true})).toHaveAttribute('data-value','2022');await expect(dialog.getByRole('combobox',{name:'Próxima prueba hidrostática (año)',exact:true})).toHaveAttribute('data-value','2027');
 const brand=dialog.getByRole('combobox',{name:'Marca',exact:true});await brand.click();
 const search=dialog.getByRole('searchbox',{name:'Buscar opciones',exact:true});await expect(search).not.toBeFocused();
 await search.fill('CHINO');await dialog.getByRole('option',{name:'CHINO',exact:true}).click();
 const agent=dialog.getByRole('combobox',{name:'Tipo / agente extintor',exact:true});
 await expect(agent).toHaveAttribute('data-value','PQS');
 await agent.click();
 const agentMenu=dialog.getByRole('listbox');
 await expect(agentMenu.getByRole('option')).toHaveText(['Sin información','PQS','CO₂','H₂O','Clase K']);
 await expect(agentMenu.locator('.er-agent-emblem')).toHaveCount(4);
 await expect(agentMenu.locator('.er-agent-emblem').first()).toHaveCSS('background-image',/extinguisher-agent-icons/);
 await agentMenu.screenshot({path:test.info().outputPath('agentes-extintores-390.png')});
 await agentMenu.getByRole('option',{name:'CO₂',exact:true}).click();
 await expect(agent).toHaveAttribute('aria-expanded','false');await expect(agent).toContainText('CO₂');
 const capacity=dialog.getByRole('combobox',{name:'Capacidad',exact:true});
 await expect(capacity).toHaveAttribute('data-value','6 kg');
 await capacity.click();
 const capacityMenu=dialog.getByRole('listbox');
 for(const name of ['2 kg','4 kg','5 kg','5 L','5 lb','6 kg'])await expect(capacityMenu.getByRole('option',{name,exact:true})).toHaveCount(1);
 await expect(capacityMenu.getByRole('option')).toHaveCount(8);
 await capacityMenu.getByRole('option',{name:'12 kg',exact:true}).click();
 await selectValue(dialog.getByRole('combobox',{name:'Año de fabricación',exact:true}),'2018');
 await selectValue(dialog.getByRole('combobox',{name:'Próxima prueba hidrostática (año)',exact:true}),'');
 await selectValue(dialog.getByRole('combobox',{name:'Área usuaria',exact:true}),user.areas[0].id);await dialog.getByRole('button',{name:'Guardar ficha',exact:true}).click();
 await expect(dialog).toHaveCount(0);expect(state.equipment[0].owner_management_id).toBe(owner.id);expect(state.equipment[0].management_id).toBe(user.id);expect(state.equipment[0].last_hydro_date).toBeNull();expect(state.equipment[0].last_hydro_year).toBe(2022);
 expect(state.equipment[0]).toMatchObject({brand:'CHINO',agent:'CO2',capacity:'12 kg',manufacture_year:2018,next_hydro_year:null});
 await expect(page.getByRole('region',{name:'Ficha del equipo'}).locator('dl>div').filter({hasText:'Próxima prueba hidrostática'})).toContainText('Sin información');
 await page.screenshot({path:test.info().outputPath('inventario-antecedentes-privados-390.png'),fullPage:true});
});

test('otra gerencia consulta solo la ficha pública importada sin descargar antecedentes ni identidades',async({page,context})=>{
 const state=await mockEmergency(context,false,true);importedFixture(state,true);const other=state.safety.catalog[1];Object.assign(state.equipment[0],{management_id:other.id,area_id:other.areas[0].id,area_name:other.areas[0].name,management_name:other.name});
 await enterSafety(page,false,'hub');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await loadEquipment(page,'LGC-100');await expect(page.getByRole('region',{name:'Historial mensual de inspecciones'})).toHaveCount(0);await expect(page.getByText('INSPECTOR-ANTERIOR')).toHaveCount(0);expect(state.requests.filter(request=>request.path.endsWith('berry_emergency_legacy_records'))).toHaveLength(0);
});

test('el historial carga antecedentes al abrirlo y trae la ficha completa y las imágenes solo al consultar una revisión',async({page,context})=>{
 const state=await mockEmergency(context,true,true);importedFixture(state,true);await page.clock.setFixedTime(new Date('2026-12-11T16:00:00Z'));
 const item=state.equipment[0],id='eb000000-0000-4000-8000-000000000099';
 state.inspections.push({id,equipment_id:item.id,management_id:item.management_id!,area_id:item.area_id!,inspector_id:null,worker_name:'Camila Revisora',employee_code:'0007',submission_source:'guest',inspection_date:'2026-11-25',state:'operational',notes:'Revisión de prueba',equipment_snapshot:item,signature_path:'guest/firma.png',photos:[],created_at:'2026-11-25T15:00:00Z'});
 await enterSafety(page,true,'hub');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await loadEquipment(page,'LGC-100');
 const history=page.getByRole('button',{name:historyAction,exact:true});
 await expect(history).toHaveAttribute('aria-expanded','false');
 expect(state.requests.some(r=>/\/berry_emergency_(inspections|legacy_records)$/.test(r.path))).toBe(false);
 await history.click();
 const download=page.getByRole('region',{name:downloadTitle,exact:true});
 await expect(download).toContainText('Camila Revisora');
 await expect(download).toContainText('Formato Excel oficial pendiente.');
 const lists=state.requests.filter(r=>r.path.endsWith('berry_emergency_inspections'));expect(lists.length).toBeGreaterThan(0);expect(lists.every(row=>!new URLSearchParams(row.query).get('select')?.includes('equipment_snapshot')&&!new URLSearchParams(row.query).get('select')?.includes('signature_path'))).toBe(true);
 expect(state.requests.some(r=>r.path.includes('/storage/'))).toBe(false);
 const legacy=page.getByRole('region',{name:'Historial mensual de inspecciones'});
 await expect(legacy).toContainText('25 nov. 2026');
 await history.click();
 await expect(legacy).toBeVisible();
 expect(state.requests.filter(r=>r.path.endsWith('berry_emergency_legacy_records'))).toHaveLength(1);
 await page.getByRole('button',{name:/Ver inspección de Camila Revisora/}).click();await expect(page.getByRole('dialog',{name:'Inspección · LGC-100',exact:true})).toContainText('0007');
 expect(state.requests.some(r=>r.path.endsWith('berry_emergency_inspections')&&new URLSearchParams(r.query).get('id')==='eq.'+id)).toBe(true);
 await expect(page.getByRole('dialog').locator('.er-detail-images img')).toHaveCount(1);
});


test('requiere ambas vistas, bloquea al quitar una y conserva cada foto al reemplazar o rechazar un archivo',async({page,context})=>{
 const state=await mockEmergency(context);await page.setViewportSize({width:390,height:1000});await openPublicReview(page);await loadEquipment(page);await fillReview(page,'Ana Trabajadora',false);
 const submit=page.getByRole('button',{name:'Registrar inspección',exact:true}),complete=page.getByLabel('Foto del extintor completo',{exact:true}),card=page.getByLabel('Foto de la cartilla del extintor',{exact:true});
 await expect(page.getByText('El envío se confirma al registrar todos sus archivos.',{exact:true})).toHaveCount(0);
 const capture=async(label:string,name:string)=>{
  const [chooser]=await Promise.all([
   page.waitForEvent('filechooser'),
   page.getByRole('button',{name:label,exact:true}).click(),
  ]);
  expect(await chooser.element().getAttribute('capture')).toBe('environment');
  await chooser.setFiles({...png,name});
 };
 await expect(submit).toBeDisabled();
 await page.locator('.er-inspection-form').dispatchEvent('submit');expect(state.begins).toBe(0);
 await capture('Tomar foto del extintor completo','extintor.png');await expect(page.getByAltText('Foto del extintor completo',{exact:true})).toBeVisible();await expect(submit).toBeDisabled();
 await complete.setInputFiles({...png,name:'otra-vista.png'});await expect(page.locator('.er-required-photo-preview img')).toHaveCount(1);await expect(submit).toBeDisabled();
 await capture('Tomar foto de la cartilla del extintor','cartilla.png');await expect(submit).toBeEnabled();
 await page.getByRole('button',{name:'Quitar foto del extintor completo',exact:true}).click();await expect(submit).toBeDisabled();await expect(page.getByAltText('Foto de la cartilla del extintor',{exact:true})).toBeVisible();
 await complete.setInputFiles(png);await expect(submit).toBeEnabled();
 await card.setInputFiles({name:'invalida.png',mimeType:'image/png',buffer:Buffer.from('No es una imagen')});await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByAltText('Foto de la cartilla del extintor',{exact:true})).toBeVisible();await expect(submit).toBeEnabled();
 await submit.click();await expect(page.getByRole('heading',{name:'Inspección registrada',exact:true})).toBeVisible();expect(state.inspections).toHaveLength(1);expect(state.inspections[0].photos.map(photo=>photo.name)).toEqual(['Extintor completo','Cartilla del extintor']);expect(state.files.size).toBe(2);
});
