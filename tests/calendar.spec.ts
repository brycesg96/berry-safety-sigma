import { test, expect } from './test-fixture';
import { selectValue } from './select-fixture';
import { mockEmergency, openPublicReview } from './emergency-fixture';
import { expectAccessible } from './accessibility-fixture';
import { enterSafety } from './safety-fixture';

test('el calendario selecciona mes y año sin confundir el día elegido entre meses ni añadir una hora', async ({ page }) => {
  await page.goto('./');
  const field = page.getByRole('textbox', { name: 'Fecha de inspección', exact: true });
  await field.fill('2032-02-29'); await field.click();
  const calendar = page.getByRole('dialog', { name: 'Selecciona una fecha', exact: true });
  await expect(calendar.getByRole('gridcell', { selected: true })).toHaveText('29');
  await expect(calendar.locator('input[type=time],input[type=datetime-local]')).toHaveCount(0);
  await selectValue(calendar.getByRole('combobox', { name: 'Mes del calendario', exact: true }), '2');
  await expect(calendar.getByRole('gridcell', { selected: true })).toHaveCount(0);
  await calendar.locator('[data-date="2032-03-07"]').click();
  await expect(field).toHaveValue('2032-03-07'); await expect(calendar).toHaveCount(0);
  await expect(field.locator('..').getByRole('button')).toBeFocused();
  await field.click(); const year = calendar.getByRole('combobox', { name: 'Año del calendario', exact: true }); await year.click();
  await expect(calendar.getByRole('searchbox', { name: 'Buscar año', exact: true })).not.toBeFocused();
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await expect(calendar).toHaveCount(0); await expect(field).toHaveValue('2032-03-07');
});

test('el teclado cruza diciembre sin cambiar el valor hasta confirmar y Hoy sigue la fecha de Perú', async ({ page }) => {
  await page.goto('./'); await page.clock.setFixedTime(new Date('2026-12-01T03:00:00Z'));
  const field = page.getByRole('textbox', { name: 'Fecha de inspección', exact: true }); await field.fill('2026-12-31'); await field.click();
  const calendar = page.getByRole('dialog', { name: 'Selecciona una fecha', exact: true });
  await expect(calendar.locator('[data-date="2026-12-31"]')).toBeFocused(); await page.keyboard.press('ArrowRight');
  await expect(calendar.locator('[data-date="2027-01-01"]')).toBeFocused(); await expect(field).toHaveValue('2026-12-31');
  await page.keyboard.press('Enter'); await expect(field).toHaveValue('2027-01-01');
  await field.fill(''); await field.click(); await expect(calendar.locator('[aria-current=date]')).toHaveText('30');
  await calendar.getByRole('button', { name: 'Hoy', exact: true }).click(); await expect(field).toHaveValue('2026-11-30');
});

test('las inspecciones de equipos bloquean las fechas futuras en el calendario y conservan la fecha del formulario', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-11-29T15:00:00Z')); await mockEmergency(context, false, true); await openPublicReview(page);
  await selectValue(page.getByRole('combobox', { name: 'Prefijo o placa del equipo', exact: true }), 'EXT');
  await page.getByRole('textbox', { name: 'Número del equipo', exact: true }).fill('001');
  await page.getByRole('button', { name: 'Nueva inspección', exact: true }).click();
  const field = page.getByRole('textbox', { name: 'Fecha de inspección', exact: true }); await field.click();
  const calendar = page.getByRole('dialog', { name: 'Selecciona una fecha', exact: true });
  await expect(calendar.locator('[data-date="2026-11-30"]')).toBeDisabled(); await expect(calendar.getByRole('button', { name: 'Mes siguiente', exact: true })).toBeDisabled();
  await calendar.locator('[data-date="2026-11-28"]').click(); await expect(field).toHaveValue('2026-11-28');
  await field.click(); await expect(calendar.getByRole('gridcell', { selected: true })).toHaveText('28'); await expectAccessible(page);
});

test('el vencimiento conserva solo mes y año y cierra el calendario sin cerrar la ficha del equipo', async ({ page, context }) => {
  await mockEmergency(context, true, true); await enterSafety(page, true, 'hub'); await page.getByRole('button', { name: /¡Yo Reviso!/ }).click();
  await page.getByRole('button', { name: 'Registrar equipo', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Registrar extintor', exact: true }), field = editor.getByLabel('Vencimiento (mes y año)');
  await field.fill('2027-11'); await field.click();
  const calendar = page.getByRole('dialog', { name: 'Selecciona un mes', exact: true });
  await selectValue(calendar.getByRole('combobox', { name: 'Año del calendario', exact: true }), '2030');
  await calendar.getByRole('button', { name: 'Abril de 2030', exact: true }).click();
  await expect(field).toHaveValue('2030-04'); await expect(calendar).toHaveCount(0); await expect(editor).toBeVisible();
});

test.describe('calendario táctil', () => {
  test.use({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true });
  test('abre una sola ventana, permite elegir una fecha y no desborda el teléfono', async ({ page }) => {
    await page.goto('./'); const field = page.getByRole('textbox', { name: 'Fecha de inspección', exact: true }); await field.fill('2026-11-15'); await field.tap();
    const calendar = page.getByRole('dialog', { name: 'Selecciona una fecha', exact: true });
    await expect(calendar).toBeVisible(); await expect(calendar.locator('[data-date="2026-11-15"]')).toBeFocused();
    const box = (await calendar.boundingBox())!; expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath('calendario-320.png'), fullPage: true });
    await calendar.locator('[data-date="2026-11-18"]').tap(); await expect(field).toHaveValue('2026-11-18'); await expect(calendar).toHaveCount(0);
  });
});
