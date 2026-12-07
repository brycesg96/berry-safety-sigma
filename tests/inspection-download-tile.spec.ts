import { test, expect, type Page } from './test-fixture';
import { mockDirectory } from './directory-fixture';
import { insertSummaryFixture } from './observation-summary-fixture';
import ExcelJS from 'exceljs';

async function openInspection(page: Page, structured = false) {
  await mockDirectory(page); await page.goto('./'); await insertSummaryFixture(page);
  await page.evaluate(async structured => {
    const { loadInspections, persistInspection } = await import('/src/model.ts');
    const draft = (await loadInspections()).find(item => item.id === 'summary-uniformity')!;
    await persistInspection({ ...draft, area: 'Fundo – Armonía I – SIGMA – Oficina',
      ...(structured ? { areaLocation: { site: 'Fundo', zone: 'Armonía I', department: 'SIGMA', detail: 'Oficina', textOrder: 'site-zone-area' as const } } : {}),
      status: 'ready', observations: draft.observations.slice(0, 1),
      delivery: { sentAt: new Date().toISOString(), recipientIds: ['test-ana', 'test-jose'], revision: 1, corrections: {} },
    });
  }, structured);
  await page.reload();
  const menu = page.getByRole('button', { name: 'Abrir menú', exact: true, includeHidden: true });
  await menu.waitFor({ state: 'attached' }); if (await menu.isVisible()) await menu.click();
  await page.locator('.sidebar-nav').getByRole('button', { name: 'Mis inspecciones', exact: true }).click();
  await expect(page.locator('.list-inspected-area')).toHaveText('Armonía I – SIGMA – Oficina');
  await page.getByRole('button', { name: 'Revisar informe', exact: true }).click();
  await expect(page.locator('.followup-heading h1')).toHaveText('Armonía I – SIGMA – Oficina');
  await page.evaluate(() => document.fonts.ready);
}

test('las ubicaciones conservan la zona y los datos originales al ocultar solo la sede', async ({ page }) => {
  await page.goto('./');
  const result = await page.evaluate(async () => {
    const { inspectionLocationLabel, locationText } = await import('/src/inspection-location.ts');
    const structured = { site: 'Fundo', zone: 'Armonía I', detail: 'Oficina', department: 'SIGMA' };
    const before = JSON.stringify(structured);
    return {
      labels: [
        inspectionLocationLabel({ area: locationText(structured), areaLocation: structured }),
        inspectionLocationLabel({ area: 'Fundo – Armonía I – SIGMA – Oficina' }),
        inspectionLocationLabel({ area: 'Fundo - Armonía I - SIGMA - Oficina' }),
        inspectionLocationLabel({ area: 'Packing Chao – Packing Chao – Taller' }),
        inspectionLocationLabel({ area: 'Armonía I – SIGMA – Oficina' }),
        inspectionLocationLabel({ area: 'Área especial – Oficina' }),
        inspectionLocationLabel({ area: 'Fundo' }),
      ], unchanged: before === JSON.stringify(structured), full: locationText(structured),
    };
  });
  expect(result.labels).toEqual(['Armonía I – SIGMA – Oficina', 'Armonía I – SIGMA – Oficina', 'Armonía I – SIGMA – Oficina', 'Packing Chao – Taller', 'Armonía I – SIGMA – Oficina', 'Área especial – Oficina', 'Fundo']);
  expect(result.unchanged).toBe(true); expect(result.full).toContain('Fundo');
});

for (const width of [320, 768, 1366]) test(`Excel cuadrado con descarga en la esquina y animación real en seguimiento (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 960 });
  await page.emulateMedia({ reducedMotion: width === 768 ? 'reduce' : 'no-preference' });
  await openInspection(page, width === 768);
  const button = page.getByRole('button', { name: 'Descargar Excel', exact: true });
  const initial = (await button.boundingBox())!, badge = (await button.locator('.excel-download-glyph').boundingBox())!;
  expect(initial.width).toBe(104); expect(initial.height).toBe(initial.width);
  expect(badge.x).toBeGreaterThan(initial.x + initial.width / 2); expect(badge.y).toBeGreaterThan(initial.y + initial.height / 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.followup-heading').screenshot({ path: test.info().outputPath(`excel-cuadrado-${width}.png`) });
  let release!: () => void; const gate = new Promise<void>(resolve => release = resolve);
  await page.route('**/templates/inspection.xlsx', async route => { await gate; await route.continue(); });
  let downloads = 0; page.on('download', () => downloads++);
  // Layout coordinates exclude the page's independent entrance animation.
  const tile = page.locator('.excel-download-tile'), contextTop = await page.locator('.followup-context').evaluate(node => (node as HTMLElement).offsetTop);
  try {
    await button.evaluate(element => { (element as HTMLButtonElement).click(); (element as HTMLButtonElement).click(); });
    const pending = tile.locator('button');
    await expect(pending).toHaveAttribute('data-download-phase', 'pending');
    await expect.poll(async () => (await pending.boundingBox())!.width).toBeLessThan(70);
    expect(await page.locator('.followup-context').evaluate(node => (node as HTMLElement).offsetTop)).toBe(contextTop);
    await expect(tile).toHaveCSS('height', '104px');
    if (width === 768) await expect(pending).toHaveCSS('transition-property', 'none');
    const event = page.waitForEvent('download'); release(); const file = await event;
    const workbook = new ExcelJS.Workbook(); await workbook.xlsx.readFile((await file.path())!);
    expect(workbook.getWorksheet('V.01')!.getCell('A11').text).toContain('Fundo – Armonía I');
    await expect(pending).toHaveAttribute('data-download-phase', 'success');
    await expect(pending).toHaveCSS('background-color', 'rgb(36, 75, 56)');
    await expect(pending).toHaveAttribute('data-download-phase', 'idle');
    await expect(pending).toBeEnabled(); expect(downloads).toBe(1);
  } finally { release(); }
});

test('un fallo de descarga en seguimiento permite reintentar sin mostrar éxito', async ({ page }) => {
  await openInspection(page);
  await page.evaluate(() => {
    const original = URL.createObjectURL.bind(URL);
    (window as any).failExcel = true;
    URL.createObjectURL = blob => { if ((window as any).failExcel && blob instanceof Blob && blob.type.includes('spreadsheetml')) throw new Error('Fallo simulado'); return original(blob); };
  });
  const button = page.locator('.excel-download-tile button'); await button.click();
  await expect(page.locator('.excel-download-tile [role=status]')).toHaveText('No se completó la descarga de Excel.');
  await expect(button).toHaveAttribute('data-download-phase', 'idle'); await expect(button).toBeEnabled();
  await page.evaluate(() => (window as any).failExcel = false);
  const download = page.waitForEvent('download'); await button.click(); await download;
  await expect(button).toHaveAttribute('data-download-phase', 'success');
});
