import {test,expect} from './test-fixture';
import {mockEmergency,openPublicReview,equipment} from './emergency-fixture';
import {selectValue} from './select-fixture';
import {expectAccessible} from './accessibility-fixture';
import {safetyArea,safetyManagement} from './safety-fixture';

for(const width of [1440,768,390,320])test(`cartilla y formulario conservan el borrador, limitan observaciones y alinean dos campos (${width}px)`,async({page,context})=>{
 const state=await mockEmergency(context,false,true);await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});await openPublicReview(page);await selectValue(page.getByRole('combobox',{name:'Prefijo o placa del equipo',exact:true}),'EXT');await page.getByRole('textbox',{name:'Número del equipo',exact:true}).fill('001');await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toBeVisible();
 const card=page.getByRole('button',{name:'Cartilla de inspección',exact:true}),form=page.getByRole('button',{name:'Nueva inspección',exact:true});await expect(form).toBeVisible();await expect(card).toHaveCount(0);await expect(page.getByRole('textbox',{name:'Nombres y apellidos',exact:true})).toHaveCount(0);await form.click();
 const worker=page.getByRole('textbox',{name:'Nombres y apellidos',exact:true}),employee=page.getByRole('textbox',{name:'N° de legajo',exact:true}),notes=page.getByRole('textbox',{name:'Observaciones',exact:true});await worker.fill('Ana Trabajadora');await notes.fill('A'.repeat(300));await expect(notes).toHaveAttribute('maxlength','250');await expect(notes).toHaveValue('A'.repeat(250));await expect(page.locator('.er-user-assignment')).toHaveCount(0);
 const first=(await worker.boundingBox())!,second=(await employee.boundingBox())!;const date=page.locator('.er-record-value time');
 await expect(date).toBeVisible();await expect(page.getByRole('textbox',{name:'Fecha de inspección',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Firmar en pantalla',exact:true})).toHaveCount(0);
 await expect(page.getByText(/^Mes:/)).toHaveCount(0);
 expect(Math.abs(first.y-second.y)).toBeLessThan(3);expect(second.x).toBeGreaterThan(first.x+first.width);await card.click();await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toBeVisible();await form.click();await expect(worker).toHaveValue('Ana Trabajadora');await expect(notes).toHaveValue('A'.repeat(250));await expect(page.getByRole('textbox',{name:'Número del equipo',exact:true})).toHaveAttribute('readonly','');await expectAccessible(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:test.info().outputPath(`nueva-inspeccion-${width}.png`),fullPage:true});expect(state.begins).toBe(0);
});

test('las placas solo aparecen al buscarlas, conservan su código completo y no reemplazan HPC o HPT',async({page,context})=>{
 const state=await mockEmergency(context,false,true);state.equipment=[equipment({code:'HPF-100'}),equipment({id:'ed000000-0000-4000-8000-000000000002',code:'HPC-04',placement_kind:'Camion'}),equipment({id:'ed000000-0000-4000-8000-000000000003',code:'HPC-004',placement_kind:'Instalación'}),equipment({id:'ed000000-0000-4000-8000-000000000004',code:'HPT-05',placement_kind:'Tractor'}),...['CCX-123','CCX-456','CM-B663','T9J-834'].map((code,index)=>equipment({code,id:'ed000000-0000-4000-8000-'+String(index+5).padStart(12,'0'),placement_kind:'Camioneta'}))];
 await page.setViewportSize({width:390,height:1000});await openPublicReview(page);const control=page.getByRole('combobox',{name:'Prefijo o placa del equipo',exact:true});await control.click();const search=page.getByRole('searchbox',{name:'Buscar opciones',exact:true});await expect(search).not.toBeFocused();await expect(page.getByRole('option')).toHaveCount(3);await expect(page.getByRole('listbox')).toContainText('Camiones');await expect(page.getByRole('listbox')).toContainText('Tractores');expect(state.requests.filter(row=>row.path.endsWith('berry_emergency_vehicle_identifiers'))).toHaveLength(0);
 await search.fill('CCX');await expect(page.getByRole('listbox').locator('[data-value="plate:CCX-123"]')).toBeVisible();await expect(page.getByRole('listbox').locator('[data-value="plate:CCX-456"]')).toBeVisible();await search.fill('CMB663');await page.getByRole('listbox').locator('[data-value="plate:CM-B663"]').click();await expect(control).toHaveAttribute('data-value','plate:CM-B663');await expect(page.getByRole('textbox',{name:'Número del equipo',exact:true})).toHaveCount(0);await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toContainText('CM-B663');
 await control.click();await expect(page.getByRole('option')).toHaveCount(3);await expect(page.getByRole('searchbox',{name:'Buscar opciones',exact:true})).not.toBeFocused();await page.keyboard.press('Escape');await expectAccessible(page);await page.screenshot({path:test.info().outputPath('cartilla-placa-390.png'),fullPage:true});
});

test('un resultado tardío de placas no sustituye la búsqueda actual',async({page,context})=>{
 const state=await mockEmergency(context,false,true);state.equipment=[equipment({code:'T9J-834',placement_kind:'Camioneta'}),equipment({id:'ed000000-0000-4000-8000-000000000002',code:'CCX-123',placement_kind:'Camioneta'})];state.delays.set('plate:T9J',1000);await openPublicReview(page);await page.getByRole('combobox',{name:'Prefijo o placa del equipo',exact:true}).click();const search=page.getByRole('searchbox',{name:'Buscar opciones',exact:true});await search.fill('T9J');await expect.poll(()=>state.requests.some(row=>row.body?.p_query==='T9J')).toBe(true);await search.fill('CCX');await expect(page.getByRole('listbox').locator('[data-value="plate:CCX-123"]')).toBeVisible();await expect.poll(()=>state.vehicleSettled).toBe(2);await expect(page.getByRole('listbox').locator('[data-value="plate:T9J-834"]')).toHaveCount(0);await expect(page.getByRole('listbox').locator('[data-value="plate:CCX-123"]')).toBeVisible();
});

test('sin cuenta se ven solo las dos fotos de la última inspección y el visor mantiene la firma y los datos personales privados',async({page,context})=>{
 const state=await mockEmergency(context,false,true),id='ee000000-0000-4000-8000-000000000001',photos=[{path:`published/${id}/ee100000-0000-4000-8000-000000000001.jpg`,name:'Extintor completo',mime:'image/jpeg'},{path:`published/${id}/ee100000-0000-4000-8000-000000000002.jpg`,name:'Cartilla del extintor',mime:'image/jpeg'}];state.inspections.push({id,equipment_id:state.equipment[0].id,management_id:safetyManagement,area_id:safetyArea,inspector_id:null,worker_name:'Persona Confidencial',employee_code:'LEGAJO-PRIVADO',submission_source:'guest',inspection_date:'2026-11-25',state:'operational',notes:'Nota privada',equipment_snapshot:state.equipment[0],signature_path:`public/${id}/secreto/firma.png`,photos,created_at:'2026-11-25T15:00:00Z'});await page.setViewportSize({width:390,height:1000});await openPublicReview(page);await selectValue(page.getByRole('combobox',{name:'Prefijo o placa del equipo',exact:true}),'EXT');await page.getByRole('textbox',{name:'Número del equipo',exact:true}).fill('001');
 const latest=page.getByRole('complementary',{name:'Última inspección',exact:true});
 await expect(latest.locator('.er-latest-photo-grid img')).toHaveCount(2);
 await expect(page.getByRole('main')).not.toContainText('Persona Confidencial');
 await expect(page.getByRole('main')).not.toContainText('LEGAJO-PRIVADO');
 for(const photo of photos){
  const thumbnail=latest.getByRole('button',{name:`Ver ${photo.name.toLowerCase()} de la última inspección`,exact:true});
  await thumbnail.click();
  const viewer=page.getByRole('dialog',{name:'Evidencia fotográfica',exact:true});
  await expect(viewer.locator('.photo-full')).toHaveAttribute('alt',photo.name);
  await expect(viewer.getByRole('button',{name:'Editar imagen',exact:true})).toHaveCount(0);
  await viewer.getByRole('button',{name:'Cerrar ventana',exact:true}).click();
  await expect(viewer).toHaveCount(0);
  await expect(thumbnail).toBeFocused();
 }
 await expectAccessible(page);expect(state.requests.filter(row=>row.path.endsWith('berry_emergency_inspections'))).toHaveLength(0);expect(state.requests.some(row=>row.path.includes('firma.png'))).toBe(false);expect(state.requests.filter(row=>row.path.includes('/storage/')).every(row=>!row.authorization.includes('.fixture'))).toBe(true);await page.screenshot({path:test.info().outputPath('cartilla-dos-fotos-390.png'),fullPage:true});
});

test('reintentar fotos vuelve a consultar la última inspección si otro trabajador ya registró una más reciente',async({page,context})=>{
 const state=await mockEmergency(context,false,true),oldId='ee400000-0000-4000-8000-000000000001',newId='ee400000-0000-4000-8000-000000000002';
 const row=(id:string,date:string)=>({id,equipment_id:state.equipment[0].id,management_id:safetyManagement,area_id:safetyArea,inspector_id:null,worker_name:'Persona Confidencial',employee_code:'PRIVADO',submission_source:'guest' as const,inspection_date:date,state:'operational' as const,notes:'',equipment_snapshot:state.equipment[0],signature_path:`public/${id}/secreto/firma.png`,photos:[{path:`published/${id}/ee500000-0000-4000-8000-000000000001.jpg`,name:'Extintor completo',mime:'image/jpeg'},{path:`published/${id}/ee500000-0000-4000-8000-000000000002.jpg`,name:'Cartilla del extintor',mime:'image/jpeg'}],created_at:date+'T15:00:00Z'});
 state.inspections.push(row(oldId,'2026-11-25'));await context.route('**/storage/v1/object/**',route=>route.request().url().includes(oldId)?route.fulfill({status:403,json:{message:'La foto ya no es la última'}}):route.fallback());
 await openPublicReview(page);await selectValue(page.getByRole('combobox',{name:'Prefijo o placa del equipo',exact:true}),'EXT');await page.getByRole('textbox',{name:'Número del equipo',exact:true}).fill('001');await expect(page.getByRole('button',{name:'Reintentar fotografías',exact:true})).toBeVisible();state.inspections.unshift(row(newId,'2026-11-26'));await page.getByRole('button',{name:'Reintentar fotografías',exact:true}).click();await expect(page.locator('.er-last-date')).toHaveText('26 nov. 2026');await expect(page.locator('.er-latest-photo-grid img')).toHaveCount(2);await expect(page.getByRole('button',{name:'Reintentar fotografías',exact:true})).toHaveCount(0);expect(state.requests.filter(request=>request.path.endsWith('berry_emergency_cartilla')).length).toBeGreaterThanOrEqual(2);
});
