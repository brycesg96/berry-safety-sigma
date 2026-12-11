import { test, expect } from './test-fixture';
import { mockDirectory } from './directory-fixture';
import { expectAccessible } from './accessibility-fixture';
import { insertSummaryFixture, summaryDescription, summaryAction } from './observation-summary-fixture';

for (const width of [1440, 768, 390, 320]) test(`el resumen mantiene altura, texto completo y ocho fotos accesibles (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockDirectory(page); await page.goto('./'); const original = await insertSummaryFixture(page); await page.reload();
  const cards = page.locator('.uniform-review'); await expect(cards).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  const positions = await cards.evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect(), photo = node.querySelector('.review-photos')!.getBoundingClientRect(), date = node.querySelector('.review-card-date')!.getBoundingClientRect();
    return { height: box.height, photoTop: photo.top - box.top, dateTop: date.top - box.top };
  }));
  for (const property of ['height', 'photoTop', 'dateTop'] as const) expect(Math.max(...positions.map(box => box[property])) - Math.min(...positions.map(box => box[property]))).toBeLessThan(2);
  await expect(cards.nth(0).getByRole('button', { name: /Ver completo/ })).toHaveCount(0);
  const full = cards.nth(1).getByRole('button', { name: 'Ver completo de observación 2', exact: true }); await expect(full).toBeVisible();
  await expect(cards.nth(1).locator('.review-photos button')).toHaveCount(3);
  await expect(cards.nth(1).locator('.review-photo-more')).toHaveText('+5');
  for (const button of await cards.nth(1).locator('.review-photos button').all()) { const bounds = (await button.boundingBox())!; expect(bounds.width).toBeGreaterThanOrEqual(44); expect(bounds.height).toBeGreaterThanOrEqual(44); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expectAccessible(page); await page.locator('.review-observations-grid').screenshot({ path: test.info().outputPath(`resumen-${width}.png`) });
  await full.focus(); await page.keyboard.press('Enter');
  const detail = page.getByRole('dialog', { name: 'Observación 2', exact: true }); await expect(detail).toBeVisible();
  await expect(detail.locator('.summary-detail-description')).toHaveText(summaryDescription); await expect(detail.locator('.summary-detail-action')).toHaveText(summaryAction);
  await expect(detail.locator('.summary-detail-gallery button')).toHaveCount(8); await expectAccessible(page);
  await detail.getByRole('button', { name: 'Ver foto 8 de observación 2', exact: true }).click();
  const viewer = page.getByRole('dialog', { name: 'Evidencia fotográfica', exact: true }); await expect(viewer.locator('.photo-full')).toHaveAttribute('alt', 'evidencia-2-8.png');
  await page.keyboard.press('Escape'); await expect(viewer).toHaveCount(0); await expect(detail).toBeVisible();
  await page.keyboard.press('Escape'); await expect(detail).toHaveCount(0); await expect(full).toBeFocused();
  const galleryTrigger = cards.nth(1).getByRole('button', { name: 'Ver las 8 fotos de observación 2', exact: true });
  await galleryTrigger.click();
  await expect(detail.getByRole('heading', { name: /Evidencia fotográfica/ })).toBeFocused();
  await detail.getByRole('button', { name: 'Volver al resumen', exact: true }).click();
  await expect(galleryTrigger).toBeFocused();
  for (const zoom of ['150%', '200%']) { await page.evaluate(value => document.documentElement.style.zoom = value, zoom); await expect.poll(() => page.evaluate(() => {
    const fits = document.documentElement.scrollWidth <= innerWidth;
    return fits ? { fits } : { fits, viewport: innerWidth, scroll: document.documentElement.scrollWidth, offenders: [...document.querySelectorAll('body *')].filter(node => node.getBoundingClientRect().right > innerWidth + 1).slice(-8).map(node => ({ tag: node.tagName, class: node.getAttribute('class'), right: node.getBoundingClientRect().right })) };
  }), { message: `El resumen debe caber a ${width}px con zoom ${zoom}` }).toMatchObject({ fits: true }); }
  await page.evaluate(() => document.documentElement.style.zoom = '100%');
  const stored = await page.evaluate(async () => { const { loadInspections } = await import('/src/model.ts'); return (await loadInspections()).find(draft => draft.id === 'summary-uniformity'); });
  expect(stored!.observations).toEqual(original.observations);
  await cards.nth(1).getByRole('button', { name: 'Editar observación 2', exact: true }).click();
  await expect(page.locator('.observation-card').nth(1).getByRole('textbox', { name: 'Descripción', exact: true })).toBeFocused();
  await expect(page.locator('.observation-card').nth(1).getByRole('textbox', { name: 'Descripción', exact: true })).toHaveValue(summaryDescription);
});

test('la galería permite editar la octava foto y conserva el texto y las demás evidencias', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 1000 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockDirectory(page); await page.goto('./'); const original = await insertSummaryFixture(page); await page.reload();
  await page.getByRole('button', { name: 'Ver las 8 fotos de observación 2', exact: true }).click();
  const detail = page.getByRole('dialog', { name: 'Observación 2', exact: true });
  await detail.getByRole('button', { name: 'Ver foto 8 de observación 2', exact: true }).click();
  await page.getByRole('button', { name: 'Editar imagen', exact: true }).click();
  const canvas = page.getByRole('img', { name: 'Lienzo de edición', exact: true }); await expect(canvas).toBeVisible();
  await page.getByRole('combobox', { name: /^Figuras:/ }).click();
  await page.getByRole('option', { name: 'Flecha', exact: true }).click();
  const bounds = (await canvas.boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width * .2, bounds.y + bounds.height * .2); await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * .7, bounds.y + bounds.height * .65, { steps: 5 }); await page.mouse.up();
  await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Editar imagen', exact: true })).toBeVisible();
  const viewer = page.getByRole('dialog', { name: 'Evidencia fotográfica', exact: true });
  const edited = await viewer.locator('.photo-full').getAttribute('src');
  await page.keyboard.press('ArrowLeft'); await expect(viewer.getByRole('status')).toHaveText('Foto 7 de 8');
  await page.keyboard.press('ArrowRight'); await expect(viewer.getByRole('status')).toHaveText('Foto 8 de 8');
  await expect(viewer.locator('.photo-full')).toHaveAttribute('src', edited!);
  await page.keyboard.press('Escape');
  await expect(detail.locator('.summary-detail-gallery button')).toHaveCount(8);
  await expect(detail.locator('.summary-detail-gallery img').first()).toHaveAttribute('src', original.observations[1].photos[0].data);
  await expect(detail.locator('.summary-detail-gallery img').last()).not.toHaveAttribute('src', original.observations[1].photos[7].data);
  await expect(detail.locator('.summary-detail-description')).toHaveText(summaryDescription);
  await detail.getByRole('button', { name: 'Volver al resumen', exact: true }).click();
  await page.getByRole('button', { name: 'Guardar', exact: true }).first().click();
  await expect(page.getByText('Guardado en este navegador', { exact: true })).toBeAttached();
  const saved = await page.evaluate(async () => { const { loadInspections } = await import('/src/model.ts'); return (await loadInspections()).find(draft => draft.id === 'summary-uniformity')!; });
  expect(saved.observations[1].description).toBe(summaryDescription); expect(saved.observations[1].correctiveAction).toBe(summaryAction);
  expect(saved.observations[1].photos.slice(0, 7)).toEqual(original.observations[1].photos.slice(0, 7));
  expect(saved.observations[1].photos[7].data).not.toBe(original.observations[1].photos[7].data);
});

test('el estado de guardado y el logotipo permanecen dentro de la barra con texto ampliado', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await mockDirectory(page); await page.goto('./');
  await insertSummaryFixture(page); await page.reload();
  await page.getByRole('button', { name: 'Guardar', exact: true }).first().click();
  await expect(page.locator('.topbar .save-status')).toContainText('Guardado en este navegador');
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const zoom of ['150%', '200%']) {
      await page.evaluate(value => document.documentElement.style.zoom = value, zoom);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const logo = (await page.locator('.topbar .hortifrut-logo').boundingBox())!;
      expect(logo.x + logo.width).toBeLessThanOrEqual(width + 1);
    }
    await page.evaluate(() => document.documentElement.style.zoom = '100%');
  }
});
