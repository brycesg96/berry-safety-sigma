import {test,expect} from './test-fixture';
import {mockEmergency,openPublicReview,equipment} from './emergency-fixture';
import {enterSafety} from './safety-fixture';
import {selectValue} from './select-fixture';
import {expectAccessible} from './accessibility-fixture';

for(const width of [1440,768,390])test(`prefijos del inventario sin teclado automático y sin exponer el detalle (${width}px)`,async({page,context})=>{
 const state=await mockEmergency(context,false,true);state.equipment=['HPF-100','HPE-021-1','T9J-834','F8Z-732','CM-B663','PRUEBA'].map((code,index)=>equipment({code,id:`ed000000-0000-4000-8000-${String(index+1).padStart(12,'0')}`}));
 await page.setViewportSize({width,height:1000});await openPublicReview(page);
 const prefix=page.getByRole('combobox',{name:/^Prefijo(?: o placa)? del equipo$/}),number=page.getByRole('textbox',{name:'Número del equipo',exact:true});
 await expect(number).toBeEnabled();await expect(prefix).toHaveAttribute('data-value','HPF');await prefix.click();await expect(prefix).toBeFocused();const search=page.getByRole('searchbox',{name:'Buscar opciones',exact:true});await expect(search).not.toBeFocused();await expect(number).not.toBeFocused();
 await expect(page.getByRole('option')).toHaveCount(5);await expect(page.getByRole('option',{name:'PRUEBA',exact:true})).toHaveCount(0);
 await search.click();await expect(search).toBeFocused();await search.fill('hpf');await page.getByRole('listbox').locator('[role=option][data-value=HPF]').click();await expect(prefix).toBeFocused();await expect(number).not.toBeFocused();
 expect(state.requests.filter(r=>r.path.endsWith('berry_emergency_lookup'))).toHaveLength(0);
 await number.fill('100');await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toContainText('HPF-100');await expectAccessible(page);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(state.requests.filter(r=>r.path.endsWith('berry_emergency_equipment'))).toHaveLength(0);expect(state.requests.every(r=>!r.authorization.includes('.fixture'))).toBe(true);
 await page.screenshot({path:test.info().outputPath(`prefijos-${width}.png`),fullPage:true});
});

test('conserva ceros y distingue los equipos HPC-04 y HPC-004',async({page,context})=>{
 const state=await mockEmergency(context,false,true);state.equipment=[equipment({code:'HPC-04',serial_number:'CUATRO-CORTO'}),equipment({id:'ed000000-0000-4000-8000-000000000002',code:'HPC-004',serial_number:'CUATRO-LARGO'})];await openPublicReview(page);await selectValue(page.getByRole('combobox',{name:/^Prefijo(?: o placa)? del equipo$/}),'HPC');const number=page.getByRole('textbox',{name:'Número del equipo',exact:true}),facts=page.getByRole('region',{name:'Ficha del equipo',exact:true});
 await number.fill('04');await expect(facts).toContainText('CUATRO-CORTO');await number.fill('004');await expect(facts).toContainText('CUATRO-LARGO');await expect(number).toHaveValue('004');await number.fill('4');await expect(page.getByRole('heading',{name:'No encontramos ese código',exact:true})).toBeVisible();await expect(facts).toHaveCount(0);
});

test('admite siglas con números, CM-B y el número 021-1 sin cambiar el código guardado',async({page,context})=>{
 const state=await mockEmergency(context,false,true);state.equipment=['T9J-834','F8Z-732','CM-B663','HPE-021-1'].map((code,index)=>equipment({code,id:`ed000000-0000-4000-8000-${String(index+1).padStart(12,'0')}`}));await openPublicReview(page);
 const prefix=page.getByRole('combobox',{name:/^Prefijo(?: o placa)? del equipo$/}),number=page.getByRole('textbox',{name:'Número del equipo',exact:true}),facts=page.getByRole('region',{name:'Ficha del equipo',exact:true});
 for(const [sigla,digits,code] of [['T9J','834','T9J-834'],['F8Z','732','F8Z-732'],['CM-B','663','CM-B663']]){await selectValue(prefix,sigla);await expect(number).toHaveValue('');await expect(facts).toHaveCount(0);await number.fill(digits);await expect(facts).toContainText(code);}
 await selectValue(prefix,'HPE');await number.fill('021');await page.getByRole('button',{name:'Añadir guion al número',exact:true}).click();await expect(number).toHaveValue('021-');const requests=state.requests.filter(r=>r.path.endsWith('berry_emergency_lookup')).length;await page.waitForTimeout(550);expect(state.requests.filter(r=>r.path.endsWith('berry_emergency_lookup')).length).toBe(requests);await number.fill('021-1');await expect(facts).toContainText('HPE-021-1');await number.fill('021-A');await expect(number).toHaveValue('021-1');await expect(page.getByText('Escribe solo números y, si corresponde, un guion.',{exact:true})).toBeVisible();
});

test('una instalación sin el paso 33 mantiene disponible la búsqueda original',async({page,context})=>{
 const state=await mockEmergency(context);state.codePrefixes=false;await page.goto('./?acceso=sin-cuenta');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();const code=page.getByRole('textbox',{name:'Código del equipo',exact:true});await expect(code).toBeEnabled();await code.fill('EXT-001');await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toContainText('EXT-001');expect(state.begins).toBe(0);
});

test('recupera el selector cuando falla la consulta de prefijos',async({page,context})=>{
 const state=await mockEmergency(context);state.failPrefixes=true;await page.goto('./?acceso=sin-cuenta');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await expect(page.getByRole('button',{name:'Reintentar prefijos',exact:true})).toBeVisible();state.failPrefixes=false;await page.getByRole('button',{name:'Reintentar prefijos',exact:true}).click();await expect(page.getByRole('combobox',{name:/^Prefijo(?: o placa)? del equipo$/})).toBeEnabled();await expect(page.getByRole('textbox',{name:'Código del equipo',exact:true})).toHaveCount(0);
});

test('un prefijo nuevo registrado por Administración aparece sin recargar la aplicación',async({page,context})=>{
 const state=await mockEmergency(context,true,true);await enterSafety(page,true,'hub');await page.getByRole('button',{name:/¡Yo Reviso!/}).click();await page.getByRole('button',{name:'Registrar equipo',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Registrar extintor',exact:true});await expect(dialog.getByRole('textbox',{name:'Código',exact:true})).toHaveValue('');await dialog.getByRole('textbox',{name:'Código',exact:true}).fill('NEW-0007');await dialog.getByRole('textbox',{name:'Ubicación (edificio, piso o área)',exact:true}).fill('Nuevo taller');await dialog.getByRole('button',{name:'Guardar ficha',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(page.getByRole('region',{name:'Ficha del equipo',exact:true})).toContainText('NEW-0007');await expect(page.getByRole('combobox',{name:/^Prefijo(?: o placa)? del equipo$/})).toHaveAttribute('data-value','NEW');await expect(page.getByRole('textbox',{name:'Número del equipo',exact:true})).toHaveValue('0007');expect(state.equipment.some(row=>row.code==='NEW-0007')).toBe(true);
});
