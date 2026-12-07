import { test, expect } from './test-fixture';
import { mockDirectory } from './directory-fixture';
import { insertSummaryFixture } from './observation-summary-fixture';

for (const width of [1366, 768, 390, 320]) test(`descarga secundaria y envío principal comparten espacio (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 }); await mockDirectory(page); await page.goto('./');
  await insertSummaryFixture(page);
  await page.evaluate(async () => {
    const { loadInspections, persistInspection } = await import('/src/model.ts');
    const draft = (await loadInspections()).find(item => item.id === 'summary-uniformity')!;
    await persistInspection({ ...draft, step: 4 });
  });
  await page.reload();
  const actions = page.locator('.final-inspection-actions'); await actions.scrollIntoViewIfNeeded();
  const download = actions.getByRole('button', { name: 'Descargar Excel', exact: true });
  const send = page.getByRole('button', { name: 'Enviar inspección', exact: true });
  await expect(download).toHaveText(''); await expect(download.locator('svg')).toHaveCount(2);
  await expect(send).toHaveCount(1); await expect(send).toHaveClass(/button-primary/);
  await expect(actions.getByText('Copia del borrador',{exact:true})).toHaveCount(0); await expect(actions.locator('strong,p')).toHaveCount(0);
  const first = (await download.boundingBox())!, second = (await send.boundingBox())!;
  expect(Math.abs(first.y - second.y)).toBeLessThan(1); expect(first.x + first.width).toBeLessThan(second.x);
  for (const box of [first, second]) { expect(box.height).toBeGreaterThanOrEqual(44); expect(box.x + box.width).toBeLessThanOrEqual(width); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await actions.screenshot({ path: test.info().outputPath(`descarga-envio-${width}.png`) });
  await send.click(); await expect(page.getByRole('dialog', { name: 'Enviar inspección', exact: true })).toBeVisible();
});

test('Mis inspecciones y Buzón muestran cuatro acciones debajo del título', async ({ page }) => {
  await mockDirectory(page); await page.goto('./');
  await page.getByRole('button', { name: 'Mis inspecciones', exact: true }).click();
  const header = page.locator('.workspace-page-heading');
  await expect(header.locator('.workspace-heading-copy>ul>li')).toHaveCount(4);
  await expect(header.locator('p')).toHaveCount(0); await expect(header.locator(':scope>ul')).toHaveCount(0);
  await page.getByRole('button', { name: /Buzón De Inspecciones/i }).click();
  await expect(header.locator('.workspace-heading-copy>ul>li')).toHaveCount(4); await expect(header.locator('p')).toHaveCount(0);
  await page.getByRole('button', { name: 'Nueva inspección', exact: true }).first().click();
  await expect(page.locator('.form-guidance')).toHaveText('Los campos con * son obligatorios');
});
