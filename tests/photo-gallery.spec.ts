import { test, expect } from './test-fixture';
import { mockDirectory } from './directory-fixture';
import { insertSummaryFixture } from './observation-summary-fixture';
import { expectAccessible } from './accessibility-fixture';

test('el teclado recorre solo la observación abierta sin botones de flecha y conserva el foco', async ({ page }) => {
  await mockDirectory(page); await page.goto('./'); await insertSummaryFixture(page); await page.reload();
  await page.getByRole('button', { name: 'Ver las 8 fotos de observación 2', exact: true }).click();
  const detail = page.getByRole('dialog', { name: 'Observación 2', exact: true });
  const trigger = detail.getByRole('button', { name: 'Ver foto 7 de observación 2', exact: true });
  await trigger.click();
  const viewer = page.getByRole('dialog', { name: 'Evidencia fotográfica', exact: true });
  await expect(viewer.getByRole('button', { name: /^Foto (anterior|siguiente)$/ })).toHaveCount(0);
  await expect(viewer.getByRole('status')).toHaveText('Foto 7 de 8');
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('.photo-full')).toHaveAttribute('alt', 'evidencia-2-8.png');
  await expect(viewer).toBeFocused();
  await page.keyboard.press('ArrowRight'); await expect(viewer.getByRole('status')).toHaveText('Foto 8 de 8');
  await page.keyboard.press('ArrowLeft'); await expect(viewer.getByRole('status')).toHaveText('Foto 7 de 8');
  for (let index = 0; index < 7; index++) await page.keyboard.press('ArrowLeft');
  await expect(viewer.getByRole('status')).toHaveText('Foto 1 de 8'); await expect(viewer).toBeFocused();
  await expect.poll(() => viewer.locator('.photo-gallery-previous').count()).toBe(0);
  await expectAccessible(page);
  await page.keyboard.press('Escape'); await expect(trigger).toBeFocused();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ver evidencia evidencia-1-1.png', exact: true }).click();
  await expect(viewer.getByRole('status')).toHaveCount(0);
  await page.keyboard.press('ArrowRight'); await expect(viewer.locator('.photo-full')).toHaveAttribute('alt', 'evidencia-1-1.png');
});

test.describe('galería táctil', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const width of [390, 768]) test(`desliza horizontalmente y conserva desplazamiento vertical y gestos cancelados (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await mockDirectory(page); await page.goto('./'); await insertSummaryFixture(page); await page.reload();
    await page.getByRole('button', { name: 'Ver las 8 fotos de observación 2', exact: true }).tap();
    await page.getByRole('button', { name: 'Ver foto 2 de observación 2', exact: true }).tap();
    const viewer = page.getByRole('dialog', { name: 'Evidencia fotográfica', exact: true });
    const stage = viewer.locator('.photo-viewer-stage');
    const bounds = (await stage.boundingBox())!, x = bounds.x + bounds.width * .8, y = bounds.y + bounds.height / 2;
    const cdp = await page.context().newCDPSession(page);
    for (const direction of [-1, 1]) {
      const start = direction === -1 ? x : x - 160;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start, y }] });
      for (let index = 1; index <= 5; index++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start + direction * index * 32, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(viewer.getByRole('status')).toHaveText(direction === -1 ? 'Foto 3 de 8' : 'Foto 2 de 8');
    }
    await expect.poll(() => stage.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
    await stage.dispatchEvent('pointerdown', { pointerId: 20, pointerType: 'touch', clientX: x, clientY: y });
    await stage.dispatchEvent('pointermove', { pointerId: 20, pointerType: 'touch', clientX: x - 30, clientY: y });
    expect(await viewer.locator('.photo-gallery-current').evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m41)).toBeLessThan(0);
    await stage.dispatchEvent('pointerup', { pointerId: 20, pointerType: 'touch', clientX: x - 30, clientY: y });
    await expect.poll(() => stage.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
    await expect(viewer.locator('.photo-gallery-current')).toHaveCSS('transform', 'none');
    await expect(viewer.getByRole('status')).toHaveText('Foto 2 de 8');
    for (const gesture of ['vertical', 'cancel', 'multitouch']) {
      await stage.dispatchEvent('pointerdown', { pointerId: 10, pointerType: 'touch', clientX: x, clientY: y });
      if (gesture === 'multitouch') await stage.dispatchEvent('pointerdown', { pointerId: 11, pointerType: 'touch', clientX: x - 10, clientY: y });
      await stage.dispatchEvent(gesture === 'cancel' ? 'pointercancel' : 'pointerup', { pointerId: 10, pointerType: 'touch', clientX: gesture === 'vertical' ? x : x - 160, clientY: gesture === 'vertical' ? y + 160 : y });
      if (gesture === 'multitouch') await stage.dispatchEvent('pointerup', { pointerId: 11, pointerType: 'touch', clientX: x - 170, clientY: y });
      await expect(viewer.getByRole('status')).toHaveText('Foto 2 de 8');
    }
    await expect(viewer.getByRole('button', { name: /^Foto (anterior|siguiente)$/ })).toHaveCount(0);
    await expect.poll(() => viewer.locator('.photo-gallery-previous').count()).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await viewer.screenshot({ path: test.info().outputPath(`galeria-tactil-${width}.png`) });
  });
});
