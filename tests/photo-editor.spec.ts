import { selectSecondResponsible } from './responsible-fixture';
import { selectValue } from './select-fixture';
import { selectLocation } from './location-fixture';
import { test, expect } from './test-fixture';
import type { Page } from '@playwright/test';
import ExcelJS from 'exceljs';
import { mockDirectory } from './directory-fixture';
import AxeBuilder from '@axe-core/playwright';

async function prepareEditor(page: Page, dimensions={width:600,height:400}, beforeOpen?: () => Promise<void>) {
  await mockDirectory(page); await page.goto(beforeOpen ? './?modo=prueba' : './');
  await selectLocation(page, 'Sede', 'Fundo'); await selectLocation(page, 'Zona de inspección', 'Armonía II');
  await page.getByLabel('Hora de inspección').fill('07:30'); await selectValue(page.getByLabel('AM o PM'), 'AM');
  await page.getByRole('radio', { name: 'Planeada', exact: true }).check();
  await page.getByRole('textbox', { name: 'Objetivo de la inspección interna', exact: true }).fill('Verificar seguridad.');
  await page.getByRole('combobox', { name: /Nombre completo/ }).first().fill('Ana');
  await page.getByRole('listbox').getByRole('option', { name: /Ana Torres/ }).click();
  await selectSecondResponsible(page);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'RESULTADO DE LA INSPECCIÓN', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Añadir observación', exact: true }).click();
  await page.getByRole('textbox', { name: 'Descripción', exact: true }).fill('Zona que requiere señalización.');
  await page.getByRole('textbox', { name: 'Acción a tomar', exact: true }).fill('Instalar la señalización.');
  await expect(page.getByRole('group', { name: /Nivel de riesgo/ })).toBeVisible();
  await page.getByLabel('Fecha de Cierre').fill('2026-11-15');
  const data = await page.evaluate(({width,height}) => {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#dfe8ef'; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#7b9c78'; ctx.fillRect(100, 100, 150, 150); ctx.fillStyle = '#6888a4'; ctx.fillRect(350, 80, 150, 200);
    return canvas.toDataURL('image/png').split(',')[1];
  }, dimensions);
  await page.getByLabel('Añadir fotos a observación 1').setInputFiles({ name: 'evidencia.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await expect(page.locator('.photo-thumb')).toHaveCount(1);
  await page.getByRole('button', { name: 'Ver foto 1 de observación 1', exact: true }).click();
  const editButton = (await page.getByRole('button', { name: 'Editar imagen', exact: true }).boundingBox())!;
  const stage = (await page.locator('.photo-viewer-stage').boundingBox())!;
  expect(editButton.y).toBeGreaterThanOrEqual(stage.y);
  expect(editButton.y + editButton.height).toBeLessThanOrEqual(stage.y + stage.height);
  expect(editButton.x + editButton.width).toBeLessThanOrEqual(stage.x + stage.width);
  await page.getByRole('dialog').screenshot({ path: 'test-results/photo-viewer-compact.png' });
  await beforeOpen?.();
  await page.getByRole('button', { name: 'Editar imagen', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Lienzo de edición', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Seleccionar', exact: true })).toBeFocused();
}
async function draw(page: Page, x1: number, y1: number, x2: number, y2: number) {
  await page.getByRole('img', { name: 'Lienzo de edición', exact: true }).scrollIntoViewIfNeeded();
  const b = (await page.getByRole('img', { name: 'Lienzo de edición', exact: true }).boundingBox())!;
  await page.mouse.move(b.x + b.width * x1, b.y + b.height * y1); await page.mouse.down();
  await page.mouse.move(b.x + b.width * x2, b.y + b.height * y2, { steps: 8 }); await page.mouse.up();
}
async function chooseEditorOption(page: Page, control: RegExp, label: string, touch = false) {
  const trigger = page.getByRole('button', { name: control });
  if (touch) await trigger.tap(); else await trigger.click();
  const option = page.getByRole('button', { name: label, exact: true });
  if (touch) await option.tap(); else await option.click();
}
async function storedPhoto(page: Page) {
  return page.evaluate(async () => {
    const req = indexedDB.open('berry-safety', 1); const db = await new Promise<IDBDatabase>(resolve => { req.onsuccess = () => resolve(req.result); });
    const result = await new Promise<any>(resolve => { const reqAll = db.transaction('inspections', 'readonly').objectStore('inspections').getAll(); reqAll.onsuccess = () => resolve(reqAll.result.find(d => d.observations[0]?.photos.length).observations[0].photos[0]); }); db.close(); return result;
  });
}
test('edición con color, grosor, tamaño, recorte, persistencia y exportación de la imagen final', async ({ page }) => {
  test.setTimeout(60000); const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await prepareEditor(page);
  await chooseEditorOption(page, /^Dibujo:/, 'Círculo'); await draw(page, .2, .2, .5, .55);
  const circle = page.locator('[data-shape-type=circle]'); await expect(circle).toHaveCount(1);
  await chooseEditorOption(page, /^Color de la marca:/, 'Verde');
  await chooseEditorOption(page, /^Grosor de la marca:/, 'Muy grueso');
  await expect(circle).toHaveAttribute('stroke', '#16a34a'); await expect(circle).toHaveAttribute('stroke-width', '16');
  const previousRadius = Number(await circle.getAttribute('rx'));
  await page.getByRole('button', { name: 'Ampliar figura', exact: true }).click();
  expect(Number(await circle.getAttribute('rx'))).toBeGreaterThan(previousRadius);
  await page.getByRole('button', { name: 'Reducir figura', exact: true }).click();
  const handle = (await page.locator('[data-handle=end]').boundingBox())!, canvas = (await page.getByRole('img', { name: 'Lienzo de edición' }).boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2); await page.mouse.down(); await page.mouse.move(canvas.x + canvas.width * .6, canvas.y + canvas.height * .65); await page.mouse.up();
  const afterHandle = Number(await circle.getAttribute('rx')); expect(afterHandle).toBeGreaterThan(previousRadius);
  await chooseEditorOption(page, /^Dibujo:/, 'Flecha'); await draw(page, .65, .25, .8, .5);
  await expect(page.locator('[data-shape-type=arrow]')).toHaveCount(1);
  await chooseEditorOption(page, /^Color de la marca:/, 'Rojo');
  await page.getByRole('button', { name: 'Recortar', exact: true }).click(); await draw(page, .1, .1, .9, .9);
  await page.getByRole('button', { name: 'Aplicar recorte', exact: true }).click();
  await page.getByRole('dialog').screenshot({ path: 'test-results/photo-editor-desktop.png' });
  await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Editar imagen', exact: true })).toBeVisible();
  const dimensions = await page.locator('.photo-full').evaluate((img: HTMLImageElement) => ({ width: img.naturalWidth, height: img.naturalHeight })); expect(dimensions).toEqual({ width: 480, height: 320 });
  await page.getByRole('button', { name: 'Cerrar ventana', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar', exact: true }).first().click();
  await expect(page.getByText('Guardado en este navegador', { exact: true })).toBeAttached();
  const saved = await storedPhoto(page);
  expect(saved.originalData).toBeTruthy(); expect(saved.editState.shapes).toHaveLength(2);
  expect(Math.round(saved.editState.crop.width)).toBeCloseTo(480, 0); expect(Math.round(saved.editState.crop.height)).toBeCloseTo(320, 0);
  expect(saved.data).not.toBe(saved.originalData);
  await page.reload();
  await page.getByRole('button', { name: 'Ver foto 1 de observación 1', exact: true }).click(); await page.getByRole('button', { name: 'Editar imagen', exact: true }).click();
  await expect(page.locator('[data-shape-type]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Restaurar original', exact: true }).click(); await expect(page.locator('[data-shape-type]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancelar edición', exact: true }).click(); expect((await storedPhoto(page)).data).toBe(saved.data);
  await page.getByRole('button', { name: 'Cerrar ventana', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click(); await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('textbox', { name: 'Conclusiones y Recomendaciones', exact: true }).fill('Reforzar la señalización.');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: 'Descargar Excel', exact: true }).click();
  const book = new ExcelJS.Workbook(); await book.xlsx.readFile((await (await event).path())!);
  const media = book.model.media!; expect(media).toHaveLength(2);
  const exported = Buffer.from(media.find(image => image.extension === 'jpeg')!.buffer!).toString('base64');
  const difference = await page.evaluate(async ({ exported, edited, original }) => {
    async function pixels(source: string) {
      const image = new Image(); image.src = source; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 0, 0, 64, 64);
      return ctx.getImageData(0, 0, 64, 64).data;
    }
    const [actual, final, raw] = await Promise.all([pixels(`data:image/jpeg;base64,${exported}`), pixels(edited), pixels(original)]);
    const distance = (other: Uint8ClampedArray) => actual.reduce((sum, value, i) => sum + Math.abs(value - other[i]), 0) / actual.length;
    return { edited: distance(final), original: distance(raw) };
  }, { exported, edited: saved.data, original: saved.originalData });
  expect(difference.edited).toBeLessThan(8);
  expect(difference.original).toBeGreaterThan(difference.edited + 2);
  expect(errors).toEqual([]);
});

test.describe('uso táctil', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('el gesto de dos dedos amplía sin dibujar ni añadir una acción al historial',async({page})=>{
    await prepareEditor(page,{width:1080,height:1920});
    await expect(page.getByRole('button',{name:'Acercar imagen'})).toBeHidden();
    await chooseEditorOption(page,/^Dibujo:/,'Lápiz',true);
    const canvas=page.getByRole('img',{name:'Lienzo de edición'}), bounds=(await canvas.boundingBox())!;
    const cdp=await page.context().newCDPSession(page);
    const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
    const first={x:x-30,y,id:1}, second={x:x+30,y,id:2};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[first]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[first,second]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...first,x:x-75},{...second,x:x+75}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect.poll(async()=>(await canvas.boundingBox())!.width).toBeGreaterThan(bounds.width*2);
    await expect(page.locator('[data-shape-type]')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Deshacer',exact:true})).toBeDisabled();
    await expect(page.getByRole('button',{name:'Dibujo: Lápiz'})).toHaveAttribute('data-active','true');
  });
  test('dibujar, deshacer y guardar con el dedo sin desbordamiento', async ({ page }) => {
    await prepareEditor(page);
    await chooseEditorOption(page, /^Dibujo:/, 'Círculo', true);
    const b = (await page.getByRole('img', { name: 'Lienzo de edición' }).boundingBox())!, cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width * .2, y: b.y + b.height * .2 }] });
    for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b.x + b.width * (.2 + i * .06), y: b.y + b.height * (.2 + i * .06) }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('[data-shape-type=circle]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Deshacer', exact: true }).tap(); await expect(page.locator('[data-shape-type]')).toHaveCount(0);
    await chooseEditorOption(page, /^Dibujo:/, 'Flecha', true); await draw(page, .2, .2, .75, .65);
    await expect(page.locator('[data-shape-type=arrow]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Ampliar figura', exact: true }).tap();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('dialog').screenshot({ path: 'test-results/photo-editor-mobile.png' });
    await page.getByRole('button', { name: 'Guardar cambios', exact: true }).tap();
    await page.getByRole('button', { name: 'Cerrar ventana', exact: true }).tap();
    await page.getByRole('button', { name: 'Guardar', exact: true }).first().tap();
    await expect(page.getByText('Guardado en este navegador', { exact: true })).toBeAttached();
    expect((await storedPhoto(page)).editState.shapes).toHaveLength(1);
  });
});

test('cuadrado, dibujo libre y giro permanecen editables al reabrir',async({page})=>{
 await prepareEditor(page);
 await chooseEditorOption(page, /^Dibujo:/, 'Cuadrado');await draw(page,.15,.2,.5,.6);
 await expect(page.locator('[data-shape-type="rectangle"]')).toHaveCount(1);
 await chooseEditorOption(page, /^Dibujo:/, 'Lápiz');await draw(page,.2,.15,.6,.55);
 await expect(page.locator('[data-shape-type="pen"]')).toHaveCount(1);
 await page.getByRole('button',{name:'Deshacer',exact:true}).click();await expect(page.locator('[data-shape-type="pen"]')).toHaveCount(0);
 await page.getByRole('button',{name:'Rehacer',exact:true}).click();await expect(page.locator('[data-shape-type="pen"]')).toHaveCount(1);
 await page.getByRole('button',{name:'Recortar',exact:true}).click();
 await page.getByRole('button',{name:'Girar imagen 90 grados',exact:true}).click();
 await page.getByRole('button',{name:'Cancelar recorte',exact:true}).click();
 await expect(page.getByRole('img',{name:'Lienzo de edición'})).toHaveAttribute('viewBox','0 0 600 400');
 await page.getByRole('button',{name:'Recortar',exact:true}).click();
 await page.getByRole('button',{name:'Girar imagen 90 grados',exact:true}).click();
 await page.getByRole('button',{name:'Aplicar recorte',exact:true}).click();
 await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
 const dimension=await page.locator('.photo-full').evaluate(async(element:HTMLImageElement)=>{await element.decode();return[element.naturalWidth,element.naturalHeight];});expect(dimension).toEqual([400,600]);
 await page.getByRole('button',{name:'Editar imagen',exact:true}).click();await expect(page.locator('[data-shape-type]')).toHaveCount(2);await expect(page.getByRole('img',{name:'Lienzo de edición',exact:true})).toHaveAttribute('viewBox','0 0 400 600');
 await expect(page.getByRole('button',{name:'Guardar cambios',exact:true})).toBeInViewport();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.getByRole('dialog').screenshot({path:test.info().outputPath('editor-herramientas.png')});
});

for(const width of [320,390,768,1440])test(`la foto vertical aprovecha el espacio y permite editar con zoom (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:width<=390?844:1000});await prepareEditor(page,{width:1080,height:1920});
 const canvas=page.getByRole('img',{name:'Lienzo de edición',exact:true}),stage=page.locator('.photo-editor-stage');
 await expect.poll(async()=>{const picture=(await canvas.boundingBox())!,frame=(await stage.boundingBox())!;return Math.abs(picture.height-Math.min(frame.height-2,(frame.width-2)*16/9));}).toBeLessThan(5);
 const initial=(await canvas.boundingBox())!;if(width<=390)expect(initial.height).toBeGreaterThan(390);else expect(initial.height).toBeGreaterThan(550);
 await expect(page.getByRole('button',{name:'Guardar cambios',exact:true})).toBeInViewport();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('dialog').screenshot({path:test.info().outputPath(`editor-vertical-${width}.png`)});
 if(width===390){
  const audit=await new AxeBuilder({page}).include('.photo-editor-dialog').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(audit.violations.map(item=>({id:item.id,nodes:item.nodes.map(node=>node.target)}))).toEqual([]);
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'Acercar imagen',exact:true}).click();await expect.poll(async()=>(await canvas.boundingBox())!.width).toBeGreaterThan(initial.width*1.7);
  await page.getByRole('button',{name:'Mover imagen',exact:true}).click();const frame=(await stage.boundingBox())!,before=await stage.evaluate(node=>node.scrollLeft);
  await page.mouse.move(frame.x+frame.width*.65,frame.y+frame.height*.45);await page.mouse.down();await page.mouse.move(frame.x+frame.width*.4,frame.y+frame.height*.45,{steps:5});await page.mouse.up();expect(await stage.evaluate(node=>node.scrollLeft)).toBeGreaterThan(before+20);
  await chooseEditorOption(page, /^Dibujo:/, 'Flecha');const start={x:frame.x+frame.width*.35,y:frame.y+frame.height*.35},end={x:frame.x+frame.width*.65,y:frame.y+frame.height*.6};
  const expected=await canvas.evaluate((node,{start,end})=>{const matrix=node.querySelector('g')!.getScreenCTM()!.inverse();return [start,end].map(p=>{const v=new DOMPoint(p.x,p.y).matrixTransform(matrix);return{x:v.x,y:v.y};});},{start,end});
  await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:7});await page.mouse.up();const shaft=page.locator('[data-shape-type=arrow] line').first();
  expect(Number(await shaft.getAttribute('x1'))).toBeCloseTo(expected[0].x,0);expect(Number(await shaft.getAttribute('y1'))).toBeCloseTo(expected[0].y,0);expect(Number(await shaft.getAttribute('x2'))).toBeCloseTo(expected[1].x,0);expect(Number(await shaft.getAttribute('y2'))).toBeCloseTo(expected[1].y,0);
  await page.getByRole('button',{name:'Ajustar imagen',exact:true}).click();await expect.poll(async()=>(await canvas.boundingBox())!.width).toBeLessThan(initial.width+2);await expect(page.locator('[data-shape-type=arrow]')).toHaveCount(1);
 }
});

test('la flecha exportada termina en punta sin extender una mancha más allá del extremo',async({page})=>{
 await page.goto('./');const result=await page.evaluate(async()=>{
  const {renderEditedPhoto,fullPhotoEdit}=await import('/src/photo-editing.ts');const source=document.createElement('canvas');source.width=source.height=100;const paint=source.getContext('2d')!;paint.fillStyle='#fff';paint.fillRect(0,0,100,100);const image=new Image();image.src=source.toDataURL();await image.decode();const edit=fullPhotoEdit(100,100);edit.shapes=[{id:'tip',type:'arrow',x1:15,y1:50,x2:70,y2:50,stroke:12,color:'#ef4444'}];const exported=new Image();exported.src=renderEditedPhoto(image,edit);await exported.decode();paint.drawImage(exported,0,0);const pixels=paint.getImageData(0,0,100,100).data;let beyond=0,inside=0;for(let x=20;x<80;x++)for(let y=48;y<=52;y++){const at=(y*100+x)*4;if(pixels[at]>150&&pixels[at+1]<140&&pixels[at+2]<140){if(x>=73)beyond++;else if(x<=65)inside++;}}return{beyond,inside};
 });expect(result.inside).toBeGreaterThan(30);expect(result.beyond).toBe(0);
});

for(const width of [568,844])test(`el editor horizontal mantiene recorte y guardado accesibles (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:390});await prepareEditor(page,{width:1080,height:1920});
 const canvas=page.getByRole('img',{name:'Lienzo de edición',exact:true});
 await expect(page.getByRole('button',{name:'Guardar cambios',exact:true})).toBeInViewport();
 await page.getByRole('button',{name:'Recortar',exact:true}).click();
 await draw(page,.1,.25,.9,.75);
 await expect(page.getByRole('button',{name:'Aplicar recorte',exact:true})).toBeInViewport();
 await page.getByRole('button',{name:'Aplicar recorte',exact:true}).click();
 await expect(canvas).not.toHaveAttribute('viewBox','0 0 900 1600');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('dialog').screenshot({path:test.info().outputPath(`editor-horizontal-${width}.png`)});
 await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
 const size=await page.locator('.photo-full').evaluate(async(node:HTMLImageElement)=>{await node.decode();return [node.naturalWidth,node.naturalHeight];});
 expect(Math.abs(size[0]-720)).toBeLessThan(12);expect(Math.abs(size[1]-800)).toBeLessThan(12);
});

test('los menús flotan sobre la barra y recuerdan la figura y el grosor',async({page})=>{
 await page.setViewportSize({width:320,height:844});await prepareEditor(page,{width:1080,height:1920});
 const figures=page.getByRole('button',{name:'Dibujo: Flecha',exact:true});
 const toolbar=page.getByRole('group',{name:'Herramientas de imagen',exact:true});
 expect(await toolbar.evaluate(node=>Array.from(node.children).map(child=>child.getBoundingClientRect().top).every(top=>Math.abs(top-node.children[0].getBoundingClientRect().top)<=1))).toBe(true);
 await figures.focus();await figures.press('Enter');
 const list=page.getByRole('group',{name:'Dibujo: Flecha',exact:true});await expect(list.getByRole('button')).toHaveCount(4);
 await expect(list).toHaveText('');
 await expect.poll(async()=>{
  const bounds=(await list.boundingBox())!,trigger=(await figures.boundingBox())!;
  return bounds.y+bounds.height-trigger.y;
 }).toBeLessThan(-4);
 await list.getByRole('button',{name:'Círculo'}).press('Enter');
 await expect(page.getByRole('status').filter({hasText:'Círculo'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Dibujo: Círculo',exact:true})).toBeFocused();
 const palette=toolbar.getByRole('button',{name:/^Color de la marca:/});
 await palette.click();
 const swatches=toolbar.getByRole('group',{name:/^Color de la marca:/});
 await expect(swatches.getByRole('button')).toHaveCount(7);
 await expect(swatches).toHaveText('');
 await swatches.getByRole('button',{name:'Azul',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'Azul'})).toBeVisible();
 await chooseEditorOption(page,/^Grosor de la marca:/,'Grueso');
 await expect(page.getByRole('button',{name:'Grosor de la marca: Grueso',exact:true})).toBeFocused();
 await draw(page,.2,.2,.7,.65);
 await expect(page.getByRole('button',{name:'Dibujo: Círculo',exact:true})).toBeVisible();
 await expect(page.getByRole('slider',{name:'Brillo',exact:true})).toHaveCount(0);
 await expect(toolbar.getByRole('button',{name:/^(Texto|Resaltador)$/})).toHaveCount(0);
 await page.getByRole('button',{name:'Dibujo: Círculo',exact:true}).click();
 await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Dibujo: Círculo',exact:true})).toHaveAttribute('aria-expanded','false');
 await expect(page.getByRole('button',{name:'Guardar cambios',exact:true})).toBeVisible();
});

test.describe('barra táctil del editor',()=>{
 test.use({viewport:{width:390,height:844},hasTouch:true});
 test('deslizar la barra de herramientas no activa una herramienta por accidente',async({page})=>{
  await prepareEditor(page);const toolbar=page.getByRole('group',{name:'Herramientas de imagen',exact:true}),bounds=(await toolbar.boundingBox())!,cdp=await page.context().newCDPSession(page);
  const y=bounds.y+bounds.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bounds.x+bounds.width*.75,y}]});
  for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:bounds.x+bounds.width*(.75-i*.08),y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(toolbar.locator('[aria-expanded=true]')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Seleccionar',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'Recortar',exact:true}).tap();
  await page.getByRole('button',{name:'Girar imagen 90 grados',exact:true}).tap();
  await expect(page.getByRole('img',{name:'Lienzo de edición',exact:true})).toHaveAttribute('viewBox','0 0 400 600');
 });
});

test.describe('editor con caché de producción', () => {
  test.use({ serviceWorkers: 'allow' });

  test('abre por primera vez sin conexión y conserva el giro al recargar', async ({ page, context }) => {
    test.skip(!process.env.PLAYWRIGHT_OFFLINE_BUILD, 'Requiere una compilación de producción en modo demo.');
    await prepareEditor(page, undefined, async () => {
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
      await context.setOffline(true);
    });

    await page.getByRole('button', { name: 'Recortar', exact: true }).click();
    await page.getByRole('button', { name: 'Girar imagen 90 grados', exact: true }).click();
    await page.getByRole('button', { name: 'Aplicar recorte', exact: true }).click();
    await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
    await expect(page.getByRole('img', { name: 'evidencia.png', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar ventana', exact: true }).click();
    await page.getByRole('button', { name: 'Guardar', exact: true }).first().click();
    await expect(page.getByText('Guardado en este navegador', { exact: true })).toBeAttached();
    const saved = await storedPhoto(page);
    expect(saved.editState.rotation).toBe(90);
    expect(saved.data).not.toBe(saved.originalData);

    await page.reload();
    await page.getByRole('button', { name: 'Ver foto 1 de observación 1', exact: true }).click();
    await page.getByRole('button', { name: 'Editar imagen', exact: true }).click();
    await expect(page.getByRole('img', { name: 'Lienzo de edición' })).toHaveAttribute('viewBox', '0 0 400 600');
  });
});
