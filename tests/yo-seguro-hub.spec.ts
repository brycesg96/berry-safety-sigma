import {test,expect} from './test-fixture';
import {mockEmergency} from './emergency-fixture';
import {enterSafety} from './safety-fixture';
import {expectAccessible} from './accessibility-fixture';
for(const width of [1440,768,390])test(`Yo Seguro reúne documentos y equipos sin cargar datos hasta elegir (${width}px)`,async({page,context})=>{
 const state=await mockEmergency(context);await page.setViewportSize({width,height:1000});await page.goto('./?acceso=sin-cuenta');
 await expect(page.getByRole('heading',{name:'Yo Seguro',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Enviar documentos de seguridad',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'¡Yo Reviso! Inspección de Equipos de Emergencia',exact:true})).toBeVisible();
 expect(state.requests.filter(item=>/berry_emergency_lookup|berry_emergency_inspections|berry_yo_seguro_catalog/.test(item.path))).toHaveLength(0);
 await expectAccessible(page);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:test.info().outputPath(`yo-seguro-principal-${width}.png`),fullPage:true});
 await page.getByRole('button',{name:'Enviar documentos de seguridad',exact:true}).click();
 await page.getByRole('textbox',{name:'Nombres y apellidos',exact:true}).fill('ana ruiz');
 await page.getByRole('button',{name:'Yo Seguro',exact:true}).click();
 await page.getByRole('button',{name:'¡Yo Reviso! Inspección de Equipos de Emergencia',exact:true}).click();
 await expect(page.getByRole('heading',{name:'¡Yo Reviso!',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Volver a Yo Seguro',exact:true}).click();
 await page.getByRole('button',{name:'Enviar documentos de seguridad',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'Nombres y apellidos',exact:true})).toHaveValue('Ana Ruiz');
});
test('la cuenta accede al mismo espacio y vuelve desde cada función',async({page,context})=>{
 await mockEmergency(context);await enterSafety(page,false,'hub');
 await page.getByRole('button',{name:'Consultar documentos de seguridad',exact:true}).click();await expect(page.getByRole('heading',{name:'Consulta de Documentos',exact:true})).toBeVisible();
 await page.locator('.yo-module-header').getByRole('button',{name:'Yo Seguro',exact:true}).click();await page.getByRole('button',{name:'¡Yo Reviso! Inspección de Equipos de Emergencia',exact:true}).click();
 await expect(page.getByRole('heading',{name:'¡Yo Reviso!',exact:true})).toBeVisible();await page.getByRole('button',{name:'Volver a Yo Seguro',exact:true}).click();await expect(page.getByRole('heading',{name:'Yo Seguro',exact:true})).toBeVisible();
});
