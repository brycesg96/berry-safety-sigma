import { selectSecondResponsible } from './responsible-fixture';
import { selectValue } from './select-fixture';
import { saveAndOpenList } from './save-fixture';
import { selectLocation } from './location-fixture';
import { test, expect } from './test-fixture';
import ExcelJS from 'exceljs';
import { mockDirectory } from './directory-fixture';
import { currentInspectionDateTime, migrateInspectionTime, validInspectionTime } from '../src/inspection-time';
import { confirmedInspectionCode } from '../src/inspection-code';

test('hora de 12 horas y migración de borradores sin adivinar AM/PM nuevos', () => {
  expect(currentInspectionDateTime(new Date('2026-11-23T05:00:00Z'))).toEqual({date:'2026-11-23',inspectionTime:'12:00',inspectionPeriod:'AM'});
  expect(currentInspectionDateTime(new Date('2026-11-23T17:05:00Z'))).toEqual({date:'2026-11-23',inspectionTime:'12:05',inspectionPeriod:'PM'});
  expect(currentInspectionDateTime(new Date('2026-11-23T04:59:00Z'))).toEqual({date:'2026-11-22',inspectionTime:'11:59',inspectionPeriod:'PM'});
  expect(migrateInspectionTime('00:05')).toEqual({ inspectionTime: '12:05', inspectionPeriod: 'AM' });
  expect(migrateInspectionTime('12:00')).toEqual({ inspectionTime: '12:00', inspectionPeriod: 'PM' });
  expect(migrateInspectionTime('23:59')).toEqual({ inspectionTime: '11:59', inspectionPeriod: 'PM' });
  expect(migrateInspectionTime('07:30', '')).toEqual({ inspectionTime: '07:30', inspectionPeriod: '' });
  for (const time of ['00:30', '13:00', '12:60', '24:00', '7:3']) expect(validInspectionTime(time)).toBe(false);
  for (const time of ['12:00', '01:00', '7:30', '11:59']) expect(validInspectionTime(time)).toBe(true);
  expect(confirmedInspectionCode({ id: 'one', serverRegistration: { inspectionId: 'other', code: 'IH-2026-001', acceptedAt: '2026-11-04T13:00:00Z' } })).toBeNull();
  expect(confirmedInspectionCode({ id: 'one', serverRegistration: { inspectionId: 'one', code: 'IH-2026-008', acceptedAt: '2026-11-04T13:00:00Z' } })).toBe('IH-2026-008');
});

test('la hora automática de Lima permanece editable y un borrador guardado conserva la hora elegida', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-23T02:30:00Z')); await mockDirectory(page); await page.goto('./');
  await expect(page.getByLabel('Fecha de inspección')).toHaveValue('2026-11-22'); await expect(page.getByLabel('Hora de inspección')).toHaveValue('09:30');
  await expect(page.getByLabel('AM o PM')).toHaveAttribute('data-value', 'PM');
  await page.getByLabel('Hora de inspección').fill('08:15'); await selectValue(page.getByLabel('AM o PM'), 'AM'); await saveAndOpenList(page);
  await page.clock.setFixedTime(new Date('2026-11-23T17:45:00Z')); await page.reload();
  await expect(page.getByLabel('Hora de inspección')).toHaveValue('08:15'); await expect(page.getByLabel('AM o PM')).toHaveAttribute('data-value', 'AM');
});

test('ubicación en el ejemplo, AM/PM requerido y conservación en revisión, recarga y Excel', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-23T13:45:00Z'));await mockDirectory(page); await page.goto('./');
  await expect(page.getByText('Selecciona los datos de la inspección', { exact: false })).toHaveCount(0);
  await expect(page.getByLabel('Hora de inspección')).toHaveValue('08:45');
  await expect(page.getByLabel('AM o PM')).toHaveAttribute('data-value', 'AM');await page.getByLabel('Hora de inspección').fill('');await selectValue(page.getByLabel('AM o PM'),'');
  await expect(page.getByRole('textbox', { name: 'Número de registro', exact: true })).toHaveValue(/^IH-\d{4}-001$/);
  await expect(page.getByRole('tooltip')).toBeHidden();
  await selectLocation(page, 'Sede', 'Fundo'); await selectLocation(page, 'Zona de inspección', 'Armonía II');
  await page.getByRole('textbox', { name: 'Objetivo de la inspección interna', exact: true }).fill('Verificar las condiciones de maquinaria.');
  await page.getByRole('combobox', { name: /Nombre completo/ }).first().fill('Ana');
  await page.getByRole('listbox').getByRole('option', { name: /Ana Torres/ }).click();
  await selectSecondResponsible(page);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByText('Completa la hora de inspección.')).toBeVisible();
  await page.getByLabel('Hora de inspección').fill('07:30');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByText('Selecciona AM o PM.')).toBeVisible();
  await selectValue(page.getByLabel('AM o PM'), 'PM');
  await page.getByLabel('Hora de inspección').fill('13:00');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByText('Escribe una hora entre 01:00 y 12:59 (hh:mm).')).toBeVisible();
  await page.getByLabel('Hora de inspección').fill('07:30');
  await page.getByRole('radio', { name: 'Planeada', exact: true }).check();
  await saveAndOpenList(page);
  await page.reload();
  await expect(page.getByLabel('AM o PM')).toHaveAttribute('data-value', 'PM');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('button', { name: 'Añadir observación', exact: true }).click();
  await page.getByLabel('Descripción').fill('Falta señalización.');
  await page.getByLabel('Acción a tomar').fill('Instalar señalización.');
  await page.getByLabel('Fecha de Cierre').fill('2026-11-06');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('textbox', { name: 'Conclusiones y Recomendaciones', exact: true }).fill('Sin observaciones.');
  await page.getByRole('textbox', { name: 'Descripción de la Causa ante Resultados Desfavorables de la Inspección', exact: true }).fill('Mantener los controles.');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByText(/07:30 PM/)).toBeVisible();
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar Excel', exact: true }).click();
  const book = new ExcelJS.Workbook(); await book.xlsx.readFile((await (await event).path())!);
  expect(JSON.stringify(book.getWorksheet('V.01')!.getSheetValues())).toContain('07:30 PM');
});

test('Mis inspecciones distingue un número de registro tentativo de un recibo definitivo', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('textbox', { name: 'Objetivo de la inspección interna', exact: true }).fill('Registro confirmado de prueba');
  await selectLocation(page, 'Sede', 'Fundo'); await selectLocation(page, 'Zona de inspección', 'Armonía II');
  await saveAndOpenList(page);
  await expect(page.getByText('Número de registro: pendiente de envío')).toBeVisible();
  await page.evaluate(async () => {
    const request = indexedDB.open('berry-safety', 1);
    const db = await new Promise<IDBDatabase>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = reject; });
    const tx = db.transaction('inspections', 'readwrite'); const store = tx.objectStore('inspections');
    const requestAll = store.getAll(); requestAll.onsuccess = () => {
      const draft = requestAll.result.find(d => d.objective === 'Registro confirmado de prueba');
      store.put({ ...draft, serverRegistration: { inspectionId: draft.id, code: 'IH-2026-008', acceptedAt: '2026-11-04T13:00:00Z' } });
    };
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = reject; tx.onabort = reject; }); db.close();
  });
  await page.reload(); await saveAndOpenList(page);
  await expect(page.getByText('Número de registro: IH-2026-008')).toBeVisible();
});


test('hora con separador automático permite escribir, borrar y pegar; AM/PM permanece en una línea y alineado', async ({ page }) => {
 await mockDirectory(page);await page.goto('./');const time=page.getByLabel('Hora de inspección'),period=page.getByRole('combobox',{name:'AM o PM',exact:true});
 await expect(time).toHaveAttribute('inputmode','numeric');await time.fill('');await time.pressSequentially('07');await expect(time).toHaveValue('07:');await time.pressSequentially('30');await expect(time).toHaveValue('07:30');
 for(let n=0;n<3;n++)await time.press('Backspace');await expect(time).toHaveValue('0');await time.press('Backspace');await expect(time).toHaveValue('');
 await time.fill('0930');await expect(time).toHaveValue('09:30');await time.fill('7:30');await expect(time).toHaveValue('7:30');await time.fill('13:00');await expect(time).toHaveValue('13:00');
 for(const width of [1366,390,320]){
  await page.setViewportSize({width,height:900});await time.scrollIntoViewIfNeeded();const inputBox=(await time.boundingBox())!,periodBox=(await period.boundingBox())!;
  expect(Math.abs(inputBox.height-periodBox.height)).toBeLessThanOrEqual(2);
  const date=page.getByLabel('Fecha de inspección'),dateBox=(await date.boundingBox())!;
  if(width>=390){expect(Math.abs(dateBox.y-inputBox.y)).toBeLessThanOrEqual(2);expect(dateBox.x+dateBox.width).toBeLessThan(inputBox.x);}
  expect(await date.evaluate((input: HTMLInputElement) => {
    const style = getComputedStyle(input), context = document.createElement('canvas').getContext('2d')!;
    context.font = `${style.fontSize} ${style.fontFamily}`;
    const available = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return available >= context.measureText('00/00/0000').width;
  })).toBe(true);
  expect(await period.locator('.location-select-value').evaluate(element=>({fits:element.scrollWidth<=element.clientWidth,oneLine:element.getBoundingClientRect().height<=parseFloat(getComputedStyle(element).lineHeight)+1}))).toEqual({fits:true,oneLine:true});
  await selectValue(period, 'PM'); await period.click();
  const positions = await page.getByRole('listbox').getByRole('option').locator('span').evaluateAll(labels => labels.map(label => {
    const span = label.getBoundingClientRect(), style = getComputedStyle(label);
    return { left: span.left, oneLine: span.height <= parseFloat(style.lineHeight) + 1, fits: label.scrollWidth <= label.clientWidth };
  }));
  expect(positions).toHaveLength(3);
  expect(positions.every(label => label.oneLine && label.fits && label.left === positions[0].left)).toBe(true);
  await period.press('Escape');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('.inspection-date-time-grid').screenshot({path:test.info().outputPath(`hora-${width}.png`)});
 }
 await selectValue(period,'PM');await expect(period).toHaveText('PM');
});
