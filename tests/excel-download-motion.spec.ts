import {test,expect,type Page} from './test-fixture';
import AxeBuilder from '@axe-core/playwright';
import {mockDirectory} from './directory-fixture';
import {insertSummaryFixture} from './observation-summary-fixture';

async function prepare(page:Page){
 await mockDirectory(page);await page.goto('./');await insertSummaryFixture(page);
 await page.evaluate(async()=>{
  const {loadInspections,persistInspection}=await import('/src/model.ts');
  const draft=(await loadInspections()).find(item=>item.id==='summary-uniformity')!;
  await persistInspection({...draft,step:4,unfavorableCause:'Falta de señalización.',closingRemarks:'Renovar la señal y verificar el cierre.',observations:draft.observations.slice(0,1)});
 });
 await page.reload();await page.locator('.final-inspection-actions').scrollIntoViewIfNeeded();
}
function gate(){let release!:()=>void;const promise=new Promise<void>(resolve=>release=resolve);return{promise,release};}

for(const width of [1366,768,390])test(`Excel se encoge durante la generación real y confirma una sola descarga sin mover Enviar (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'no-preference'});await prepare(page);
 const held=gate();let requested=false,downloads=0;page.on('download',()=>downloads++);
 await page.route('**/templates/inspection.xlsx',async route=>{requested=true;await held.promise;await route.continue();});
 const button=page.locator('.excel-morph-button'),send=page.getByRole('button',{name:'Enviar inspección',exact:true});
 const before=(await button.boundingBox())!,neighbour=(await send.boundingBox())!;
 await expect(page.locator('.final-inspection-actions')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 await expect(page.locator('.final-inspection-actions')).toHaveCSS('border-top-width','0px');
 expect(before.height).toBeGreaterThanOrEqual(width>=1024?68:56);
 expect(Math.abs(before.height-neighbour.height)).toBeLessThan(1);
 try{
  await button.evaluate(element=>{(element as HTMLButtonElement).click();(element as HTMLButtonElement).click();});
  await expect.poll(()=>requested).toBe(true);await expect(button).toHaveAttribute('aria-busy','true');await expect(button).toBeDisabled();
  await expect.poll(async()=>(await button.boundingBox())!.width).toBeLessThan(before.width*.85);
  expect(downloads).toBe(0);await expect(button).toHaveAttribute('data-download-phase','pending');
  const during=(await send.boundingBox())!;expect(Math.abs(during.x-neighbour.x)).toBeLessThan(1);expect(Math.abs(during.y-neighbour.y)).toBeLessThan(1);
  await page.locator('.final-inspection-actions').screenshot({path:test.info().outputPath(`excel-preparando-${width}.png`)});
  const event=page.waitForEvent('download');held.release();const file=await event;expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  await expect(button).toHaveAttribute('data-download-phase','success');await expect(button).toHaveAttribute('aria-busy','false');
  await expect(button).toHaveCSS('background-color','rgb(36, 75, 56)');
  await expect(page.locator('.excel-download-slot [role=status]')).toHaveText('Descarga de Excel iniciada.');
  await page.locator('.final-inspection-actions').screenshot({path:test.info().outputPath(`excel-listo-${width}.png`)});
  await expect(button).toHaveAttribute('data-download-phase','idle');await expect(button).toBeEnabled();expect(downloads).toBe(1);
  const audit=await new AxeBuilder({page}).include('.final-inspection-actions').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(audit.violations.map(item=>item.id)).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }finally{held.release();}
});

test('un fallo no muestra check y permite reintentar también después de una descarga anterior',async({page})=>{
 await prepare(page);let downloads=0;page.on('download',()=>downloads++);
 await page.evaluate(()=>{const native=URL.createObjectURL.bind(URL);(window as any).rejectExcel=true;URL.createObjectURL=blob=>{if((window as any).rejectExcel&&blob instanceof Blob&&blob.type.includes('spreadsheetml'))throw new Error('Descarga interrumpida en la prueba');return native(blob);};});
 const button=page.locator('.excel-morph-button');
 for(let cycle=0;cycle<2;cycle++){
  await page.evaluate(()=>(window as any).rejectExcel=true);await button.click();
  await expect(page.locator('.excel-download-slot [role=status]')).toHaveText('No se completó la descarga de Excel.');
  await expect(button).toHaveAttribute('data-download-phase','idle');await expect(button).toBeEnabled();expect(downloads).toBe(cycle);
  await page.evaluate(()=>(window as any).rejectExcel=false);const event=page.waitForEvent('download');await button.click();await event;
  await expect(button).toHaveAttribute('data-download-phase','success');await expect(button).toHaveAttribute('data-download-phase','idle');
 }
 expect(downloads).toBe(2);
});

test('reducir movimiento conserva los estados reales y la descarga sin giros ni rebote',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await prepare(page);const held=gate();
 await page.route('**/templates/inspection.xlsx',async route=>{await held.promise;await route.continue();});
 const button=page.locator('.excel-morph-button');
 try{
  await button.click();await expect(button).toHaveAttribute('data-download-phase','pending');
  expect(await button.evaluate(node=>getComputedStyle(node).transitionProperty)).toBe('none');
  expect(await page.locator('.excel-morph-spinner').evaluate(node=>getComputedStyle(node).animationName)).toBe('none');
  const event=page.waitForEvent('download');held.release();await event;
  await expect(button).toHaveAttribute('data-download-phase','success');
  expect(await page.locator('.excel-morph-check path').evaluate(node=>getComputedStyle(node).animationName)).toBe('none');
 }finally{held.release();}
});

for(const width of [1366,390])test(`el avión crece y sale antes de abrir las opciones, sin enviar ningún informe (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'no-preference'});await prepare(page);
 await page.evaluate(()=>{
  (window as any).flightTrace={started:0,opened:0,frames:[]};
  const trace=(window as any).flightTrace;
  const observe=new MutationObserver(()=>{
   const flight=document.querySelector('.inspection-send-flight');
   if(flight&&!trace.started){trace.started=performance.now();const sample=()=>{if(!flight.isConnected)return;trace.frames.push({transform:getComputedStyle(flight).transform,opacity:getComputedStyle(flight).opacity});requestAnimationFrame(sample);};requestAnimationFrame(sample);}
   if(document.querySelector('.report-send-form')&&!trace.opened){trace.opened=performance.now();observe.disconnect();}
  });observe.observe(document.body,{childList:true,subtree:true});
 });
 let sends=0;page.on('request',request=>{if(request.method()==='POST'&&request.url().includes('/api/inspections/send')){try{if(request.postDataJSON().action==='inspection.send')sends++;}catch{/* Not an inspection payload. */}}});
 await page.locator('.inspection-send-button').evaluate(element=>{(element as HTMLButtonElement).click();(element as HTMLButtonElement).click();});
 await expect(page.getByRole('dialog',{name:'Enviar inspección',exact:true})).toBeVisible();
 const trace=await page.evaluate(()=>(window as any).flightTrace);
 expect(trace.started).toBeGreaterThan(0);expect(trace.opened-trace.started).toBeGreaterThan(300);
 expect(trace.frames.length).toBeGreaterThan(1);expect(new Set(trace.frames.map((frame:any)=>frame.transform)).size).toBeGreaterThan(1);
 await expect(page.locator('.inspection-send-flight')).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Enviar inspección',exact:true})).toHaveCount(1);expect(sends).toBe(0);
 await page.getByRole('button',{name:'Cerrar ventana',exact:true}).click();await expect(page.locator('.inspection-send-button')).toBeEnabled();await expect(page.locator('.inspection-send-button')).toBeFocused();await expect(page.locator('.excel-morph-button')).toBeEnabled();
 await expect(page.locator('.final-inspection-actions').getByText('Copia del borrador',{exact:true})).toHaveCount(0);
});

test('el avión respeta movimiento reducido y cancela la apertura si se cambia de paso',async({page})=>{
 await prepare(page);await page.clock.install();await page.emulateMedia({reducedMotion:'no-preference'});
 await page.evaluate(()=>{(document.querySelector('.inspection-send-button') as HTMLButtonElement).click();(document.querySelector('.stepper button') as HTMLButtonElement).click();});
 await expect(page.getByRole('heading',{name:'INFORMACIÓN GENERAL',exact:true})).toBeVisible();
 await page.clock.fastForward(1000);await expect(page.getByRole('dialog',{name:'Enviar inspección',exact:true})).toHaveCount(0);await expect(page.locator('.inspection-send-flight')).toHaveCount(0);
 await page.locator('.stepper>.step').last().click();await expect(page.locator('.excel-morph-button')).toBeEnabled();
 await page.emulateMedia({reducedMotion:'reduce'});await page.locator('.inspection-send-button').click();
 await expect(page.getByRole('dialog',{name:'Enviar inspección',exact:true})).toBeVisible();await expect(page.locator('.inspection-send-flight')).toHaveCount(0);
});
