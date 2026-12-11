import { test, expect } from './test-fixture';
import { mockSafety } from './safety-fixture';
import { expectAccessible } from './accessibility-fixture';

for (const width of [1440, 390]) test(`el arranque muestra la identidad de Berry antes de recibir JavaScript (${width}px)`, async ({ page, context }) => {
  await mockSafety(context); await page.setViewportSize({ width, height: 900 });
  let release!: () => void;
  const entry = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/src/main.tsx*', async route => { await entry; await route.continue(); });
  try {
    await page.goto('./?acceso=cuenta', { waitUntil: 'commit' });
    const startup = page.locator('.berry-bootstrap');
    await expect(startup.getByRole('status')).toHaveText('Preparando tu espacio de trabajo…');
    await expect(startup.locator('.berry-skeleton-chrome')).toBeVisible();
    await expect(startup.locator('input,button,a')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expectAccessible(page);
    await page.screenshot({ path: test.info().outputPath(`arranque-${width}.png`), fullPage: true });
    release();
    await expect(page.getByRole('heading', { name: 'Inicia sesión', exact: true })).toBeVisible();
    await expect(startup).toHaveCount(0);
  } finally { release(); }
});

for (const width of [320, 390, 768, 1440]) test(`las siluetas esperan la consulta real y respetan movimiento reducido (${width}px)`, async ({ page, context }) => {
  const state = await mockSafety(context);
  await page.setViewportSize({ width, height: 900 });
  let release!: () => void;
  const profile = new Promise<void>(resolve => { release = resolve; });
  await context.route('**/rest/v1/berry_profiles?*', async route => { await profile; await route.fallback(); });
  try {
    await page.goto('./?acceso=cuenta');
    await page.getByLabel(/^Correo electrónico/).fill('seguridad@example.invalid');
    await page.getByLabel(/^Contraseña/).fill('Fictitious!47');
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    const loading = page.locator('.berry-loading-state');
    await expect(loading.getByRole('status')).toHaveText('Preparando tu espacio de trabajo…');
    await expect(loading.locator('.berry-skeleton-chrome')).toBeVisible();
    await expect(loading.locator('.berry-skeleton-frame').locator('button,input,textarea,a,[tabindex]')).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(() => loading.locator('.berry-skeleton-frame').evaluate(el => getComputedStyle(el, '::after').animationName)).toBe('berry-skeleton-shimmer');
    await expectAccessible(page);
    await expect.poll(() => loading.locator('.berry-skeleton-frame').evaluate(el => getComputedStyle(el, '::after').animationName)).toBe('none');
    if (width < 851) await expect(loading.locator('.berry-skeleton-sidebar')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => document.documentElement.style.zoom = '150%');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => document.documentElement.style.zoom = '100%');
    await page.screenshot({ path: test.info().outputPath(`consulta-${width}.png`), fullPage: true });
    // No animation or elapsed time may complete the pending request.
    await expect(loading.getByRole('status')).toHaveText('Preparando tu espacio de trabajo…');
    release();
    await expect(page.getByRole('heading', { name: 'Yo Seguro', exact: true })).toBeVisible();
    await expect(loading).toHaveCount(0);
    expect(state.submits).toBe(0); expect(state.uploads).toBe(0);
  } finally { release(); }
});
