import { test, expect, type Page } from './test-fixture';
import { mockDirectory } from './directory-fixture';
import { insertSummaryFixture } from './observation-summary-fixture';
import { selectInspectionFilter } from './list-filter-fixture';
import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';

async function openClosedInspection(page: Page) {
  await mockDirectory(page); await page.goto('./'); await insertSummaryFixture(page);
  await page.evaluate(async () => {
    const { loadInspections, persistInspection } = await import('/src/model.ts');
    const { blankCorrection } = await import('/src/follow-up.ts');
    const draft = (await loadInspections()).find(item => item.id === 'summary-uniformity')!;
    const report = { ...draft, observations: draft.observations.slice(0, 1), status: 'ready' as const,
      delivery: { sentAt: new Date().toISOString(), recipientIds: ['test-ana'], revision: 1, corrections: {} as NonNullable<typeof draft.delivery>['corrections'] } };
    const observation = report.observations[0];
    report.delivery.corrections[observation.id] = { ...blankCorrection(report, observation.id), action: 'Se renovó la señal.', state: 'Ejecutado', proposedState: 'Ejecutado', decision: 'approved' };
    await persistInspection(report);
  });
  await page.reload();
  const menu = page.getByRole('button', { name: 'Abrir menú', exact: true, includeHidden: true });
  await menu.waitFor({ state: 'attached' }); if (await menu.isVisible()) await menu.click();
  await page.locator('.sidebar-nav').getByRole('button', { name: 'Mis inspecciones', exact: true }).click();
  await selectInspectionFilter(page, 'closed');
  await page.getByRole('button', { name: 'Revisar informe', exact: true }).click();
  await page.getByRole('button', { name: 'Descargar PDF', exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
}

for (const width of [1366, 768, 390]) test(`PDF cuadrado con icono, flecha y animación naranja ligada a la descarga real (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 960 });
  await page.emulateMedia({ reducedMotion: width === 768 ? 'reduce' : 'no-preference' });
  await openClosedInspection(page);
  const slot = page.locator('[data-download-format=pdf]'), button = slot.locator('button');
  const excel = page.locator('[data-download-format=excel] button');
  const bounds = (await button.boundingBox())!, badge = (await button.locator('.excel-download-glyph').boundingBox())!;
  expect(bounds.width).toBe(104); expect(bounds.height).toBe(104);
  expect(badge.x).toBeGreaterThan(bounds.x + bounds.width / 2); expect(badge.y).toBeGreaterThan(bounds.y + bounds.height / 2);
  const icon = button.locator('.excel-morph-content > svg');
  const excelIcon = excel.locator('.excel-morph-content > svg');
  await expect(icon).toHaveAttribute('viewBox', '0 0 32 32');
  const [pdfBox, excelBox] = await Promise.all([icon.boundingBox(), excelIcon.boundingBox()]);
  expect(pdfBox?.width).toBe(54);
  expect(pdfBox?.height).toBe(excelBox?.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.followup-heading').screenshot({ path: test.info().outputPath(`pdf-excel-${width}.png`) });
  const top = await page.locator('.followup-context').evaluate(node => (node as HTMLElement).offsetTop);
  let release!: () => void; const gate = new Promise<void>(resolve => release = resolve);
  let requested = false, downloads = 0; page.on('download', () => downloads++);
  await page.route('**/fonts/report/*.ttf', async route => { requested = true; await gate; await route.continue(); });
  try {
    await button.evaluate(node => { (node as HTMLButtonElement).click(); (node as HTMLButtonElement).click(); });
    await expect.poll(() => requested).toBe(true);
    await expect(button).toHaveAttribute('data-download-phase', 'pending'); await expect(button).toBeDisabled();
    await expect(button).toHaveCSS('background-color', 'rgb(180, 83, 9)');
    await expect.poll(async () => (await button.boundingBox())!.width).toBeLessThan(70);
    expect(downloads).toBe(0); await expect(excel).toBeDisabled();
    expect(await page.locator('.followup-context').evaluate(node => (node as HTMLElement).offsetTop)).toBe(top);
    if (width === 768) {
      await expect(button).toHaveCSS('transition-property', 'none');
      await expect(button.locator('.excel-morph-spinner')).toHaveCSS('animation-name', 'none');
    }
    await slot.screenshot({ path: test.info().outputPath(`pdf-generando-${width}.png`) });
    const event = page.waitForEvent('download'); release(); const file = await event;
    expect(file.suggestedFilename()).toMatch(/\.pdf$/);
    expect((await readFile((await file.path())!)).subarray(0, 5).toString()).toBe('%PDF-');
    await expect(button).toHaveAttribute('data-download-phase', 'success');
    await expect(button).toHaveCSS('background-color', 'rgb(180, 83, 9)');
    await expect(slot.locator('[role=status]')).toHaveText('Descarga de PDF iniciada.');
    await expect(excel).toHaveAttribute('data-download-phase', 'idle');
    await slot.screenshot({ path: test.info().outputPath(`pdf-descargado-${width}.png`) });
    await expect(button).toHaveAttribute('data-download-phase', 'idle'); await expect(button).toBeEnabled();
    expect(downloads).toBe(1);
    const audit = await new AxeBuilder({ page }).include('.followup-downloads').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(audit.violations.map(violation => violation.id)).toEqual([]);
  } finally { release(); }
});

test('PDF permite reintentar después de un fallo sin confirmar una descarga inexistente', async ({ page }) => {
  await openClosedInspection(page);
  await page.evaluate(() => {
    const original = URL.createObjectURL.bind(URL); (window as any).failPdf = true;
    URL.createObjectURL = blob => { if ((window as any).failPdf && blob instanceof Blob && blob.type === 'application/pdf') throw new Error('Fallo de prueba'); return original(blob); };
  });
  const slot = page.locator('[data-download-format=pdf]'), button = slot.locator('button');
  await button.click();
  await expect(slot.locator('[role=status]')).toHaveText('No se completó la descarga de PDF.');
  await expect(button).toHaveAttribute('data-download-phase', 'idle'); await expect(button).toBeEnabled();
  await page.evaluate(() => (window as any).failPdf = false);
  const download = page.waitForEvent('download'); await button.click(); await download;
  await expect(button).toHaveAttribute('data-download-phase', 'success');
});
