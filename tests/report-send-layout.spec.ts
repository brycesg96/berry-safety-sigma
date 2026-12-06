import { test, expect } from './test-fixture';
import type { Page } from './test-fixture';
import { mockDirectory } from './directory-fixture';
import { insertSummaryFixture } from './observation-summary-fixture';
import { expectAccessible } from './accessibility-fixture';

async function prepareSend(page: Page, many = false) {
  await mockDirectory(page); await page.goto('./'); await insertSummaryFixture(page);
  await page.evaluate(async many => {
    const { addAccount } = await import('/src/accounts.ts');
    addAccount('demo-admin', { name: 'Ana Torres', email: 'ana@example.invalid', role: 'inspector', supervisorEmails: ['supervision@example.invalid', 'equipo@example.invalid'] });
    const { loadInspections, persistInspection } = await import('/src/model.ts');
    const draft = (await loadInspections()).find(item => item.id === 'summary-uniformity')!;
    await persistInspection({ ...draft, step: 4, ...(many ? { responsibles: Array.from({ length: 30 }, (_, index) => ({ id: `responsible-${index}`, name: `Responsable de prueba con nombres y apellidos completos ${index + 1}`, email: `responsable.de.prueba.con.apellidos.${index + 1}@example.invalid` })) } : {}) });
  }, many);
  await page.reload(); await page.getByRole('button', { name: 'Enviar inspección', exact: true }).click();
  return page.getByRole('dialog', { name: 'Enviar inspección', exact: true });
}

for (const width of [1366, 768, 320]) test(`el envío agrupa informe y responsables con copias plegables (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 }); const dialog = await prepareSend(page);
  await expect(dialog.getByRole('region', { name: 'Informe adjunto', exact: true })).toContainText('XLSX');
  await expect(dialog.getByRole('list', { name: 'Responsables del informe', exact: true }).getByRole('listitem')).toHaveCount(2);
  await expect(dialog).not.toContainText('Las personas indicadas recibirán la inspección');
  await expect(dialog).not.toContainText('El correo también se enviará');
  await expect(dialog.locator('.send-illustration,.send-recipients')).toHaveCount(0);
  const copies = dialog.locator('.report-send-copies'); await expect(copies).not.toHaveAttribute('open');
  await copies.getByText('Copias (CC)', { exact: true }).click();
  await expect(copies.getByRole('listitem')).toHaveText(['supervision@example.invalid', 'equipo@example.invalid']);
  await expect(copies.getByRole('listitem').first()).toBeVisible();
  const action = dialog.getByRole('button', { name: 'Enviar informe por correo', exact: true }); await action.scrollIntoViewIfNeeded();
  expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expectAccessible(page); await dialog.screenshot({ path: test.info().outputPath(`enviar-inspeccion-${width}.png`) });
  if (width === 1366) {
    await dialog.getByRole('button', { name: 'Cerrar ventana', exact: true }).focus();
    await page.keyboard.press('Shift+Tab'); await expect(dialog.locator('.local-delivery-option>summary')).toBeFocused();
    await page.keyboard.press('Tab'); await expect(dialog.getByRole('button', { name: 'Cerrar ventana', exact: true })).toBeFocused();
  }
  await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enviar inspección', exact: true })).toBeFocused();
});

test('una lista extensa conserva todos los responsables y permite alcanzar el envío en teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 }); const dialog = await prepareSend(page, true);
  const list = dialog.getByRole('list', { name: 'Responsables del informe', exact: true });
  await expect(list.getByRole('listitem')).toHaveCount(30);
  expect(await list.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  await list.getByRole('listitem').last().scrollIntoViewIfNeeded(); await expect(list.getByRole('listitem').last()).toBeVisible();
  const action = dialog.getByRole('button', { name: 'Enviar informe por correo', exact: true }); await action.scrollIntoViewIfNeeded(); await expect(action).toBeInViewport();
  await expect(dialog.locator('.report-send-copies')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
