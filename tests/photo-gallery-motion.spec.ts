import { test, expect } from './test-fixture';
import type { Page } from './test-fixture';
import { mockDirectory } from './directory-fixture';
import { insertSummaryFixture } from './observation-summary-fixture';

async function openGallery(page: Page) {
  await mockDirectory(page); await page.goto('./'); await insertSummaryFixture(page);
  await page.evaluate(async () => {
    const { loadInspections, persistInspection } = await import('/src/model.ts');
    const draft = (await loadInspections()).find(item => item.id === 'summary-uniformity')!;
    const portrait = document.createElement('canvas'); portrait.width = 240; portrait.height = 640;
    const context = portrait.getContext('2d')!; context.fillStyle = '#d4e0e9'; context.fillRect(0, 0, 240, 640);
    draft.observations[1].photos[7].data = portrait.toDataURL(); await persistInspection(draft);
  });
  await page.reload(); await page.getByRole('button', { name: 'Ver las 8 fotos de observación 2', exact: true }).click();
  await page.getByRole('button', { name: 'Ver foto 7 de observación 2', exact: true }).click();
  return page.getByRole('dialog', { name: 'Evidencia fotográfica', exact: true });
}

// Pause native playback so direction and cleanup can be checked without timing races on CI.
async function pauseGalleryMotion(page: Page) {
  await page.evaluate(() => {
    const original = Element.prototype.animate;
    (window as any).galleryMotion = [];
    Element.prototype.animate = function (...args: Parameters<Element['animate']>) {
      const animation = original.apply(this, args);
      if (this.closest('.photo-gallery-frame')) { animation.pause(); (window as any).galleryMotion.push(animation); }
      return animation;
    };
  });
}

test('la transición sigue el sentido del teclado, mantiene el encuadre y limpia las imágenes salientes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ reducedMotion: 'no-preference' });
  const viewer = await openGallery(page); await pauseGalleryMotion(page);
  const frame = viewer.locator('.photo-gallery-frame'), initial = (await frame.boundingBox())!;
  for (const direction of [1, -1]) {
    await page.evaluate(() => { (window as any).galleryMotion = []; });
    await page.keyboard.press(direction === 1 ? 'ArrowRight' : 'ArrowLeft');
    await expect.poll(() => page.evaluate(() => (window as any).galleryMotion.length)).toBe(2);
    const positions = await page.evaluate(() => {
      for (const animation of (window as any).galleryMotion as Animation[]) animation.currentTime = Number(animation.effect!.getTiming().duration) * .5;
      const current = document.querySelector('.photo-gallery-current')!, previous = document.querySelector('.photo-gallery-previous')!;
      return { current: new DOMMatrix(getComputedStyle(current).transform).m41, previous: new DOMMatrix(getComputedStyle(previous).transform).m41 };
    });
    expect(positions.current * direction).toBeGreaterThan(0); expect(positions.previous * direction).toBeLessThan(0);
    expect(Math.abs((await frame.boundingBox())!.height - initial.height)).toBeLessThan(1);
    await viewer.screenshot({ path: test.info().outputPath(`transicion-${direction === 1 ? 'siguiente' : 'anterior'}.png`) });
    await page.evaluate(() => { for (const animation of (window as any).galleryMotion as Animation[]) animation.finish(); });
    await expect(viewer.locator('.photo-gallery-previous')).toHaveCount(0);
    await expect(viewer.locator('.photo-gallery-current')).toHaveCSS('transform', 'none');
    await expect(viewer.getByRole('status')).toHaveText(direction === 1 ? 'Foto 8 de 8' : 'Foto 7 de 8');
  }
  // More key presses can replace an in-flight transition without losing the selected photo.
  for (let index = 0; index < 4; index++) await page.keyboard.press('ArrowLeft');
  await expect(viewer.getByRole('status')).toHaveText('Foto 3 de 8');
  await expect(viewer.locator('.photo-full')).toHaveAttribute('alt', 'evidencia-2-3.png');
  expect(await viewer.locator('.photo-gallery-previous').count()).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape'); await expect(viewer).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ver foto 7 de observación 2', exact: true })).toBeFocused();
});

test('reducir movimiento y la ausencia de animaciones nativas mantienen la navegación disponible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const viewer = await openGallery(page); await pauseGalleryMotion(page);
  await page.keyboard.press('ArrowRight'); await expect(viewer.getByRole('status')).toHaveText('Foto 8 de 8');
  expect(await page.evaluate(() => (window as any).galleryMotion.length)).toBe(0);
  await expect(viewer.locator('.photo-gallery-previous')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.keyboard.press('ArrowLeft');
  await expect.poll(() => page.evaluate(() => (window as any).galleryMotion.length)).toBe(2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(viewer.locator('.photo-gallery-previous')).toHaveCount(0);
  await expect(viewer.locator('.photo-gallery-current')).toHaveCSS('transform', 'none');
  await expect(viewer.locator('.photo-gallery-current')).toHaveCSS('opacity', '1');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => { Element.prototype.animate = undefined as any; });
  await page.keyboard.press('ArrowLeft'); await expect(viewer.getByRole('status')).toHaveText('Foto 6 de 8');
  await expect(viewer.locator('.photo-full')).toBeVisible(); await expect(viewer.locator('.photo-gallery-previous')).toHaveCount(0);
});
