import { test, expect } from './test-fixture';
import { mockDirectory } from './directory-fixture';

test('el asistente conserva cinco pasos utilizables y firmantes legibles desde teléfono hasta escritorio', async ({ page }) => {
  test.setTimeout(90000);
  await mockDirectory(page); await page.goto('./');
  await page.evaluate(async () => {
    const { newInspection, newObservation, persistInspection } = await import('/src/model.ts');
    const { updateOwnProfile, addAccount } = await import('/src/accounts.ts');
    updateOwnProfile('demo-admin', 'Ana Inspectora', 'SIGMA', 'SUPERVISORA DE SEGURIDAD INDUSTRIAL');
    const account = addAccount('demo-admin', { name: 'José Inspector', email: 'jose@example.com', role: 'inspector' }).find(p => p.email === 'jose@example.com')!;
    updateOwnProfile(account.id, account.name, 'SIGMA', 'COORDINADOR SIGMA');
    const canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 100;
    const ctx = canvas.getContext('2d')!; ctx.strokeStyle = '#183f32'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, 65); ctx.lineTo(110, 15); ctx.lineTo(75, 80); ctx.lineTo(270, 55); ctx.stroke();
    const signature = { id: 'signature', name: 'firma.png', data: canvas.toDataURL() };
    const draft = newInspection({ accountId: 'demo-admin', name: 'Ana Inspectora', email: 'ana@example.com' });
    await persistInspection({ ...draft, facility: 'Fundo', area: 'Fundo – Armonía II – Oficina SIGMA', type: 'Planeada', date: '2026-11-29', inspectionTime: '09:30', inspectionPeriod: 'AM', objective: 'Verificar las condiciones de seguridad.', closingRemarks: 'Mantener los controles de seguridad.', responsibles: [
      { id: 'recipient-one', personId: 'test-ana', name: 'Ana Torres', email: 'ana.torres@example.com' },
      { id: 'recipient-two', personId: 'test-jose', name: 'José Rojas', email: 'jose.rojas@example.com' },
    ], observations: [{ ...newObservation('2026-12-01'), description: 'Falta señalización.', correctiveAction: 'Colocar la señalización.' }], registrationParticipants: [{ id: account.id, personId: account.id, name: account.name, email: account.email }], registrationDetails: {
      'demo-admin': { jobTitle: 'SUPERVISORA DE SEGURIDAD INDUSTRIAL', date: '2026-11-29', signature },
      [account.id]: { jobTitle: 'COORDINADOR SIGMA', date: '2026-11-29', signature },
    }, updatedAt: '2099-01-01T00:00:00Z' });
  });
  await page.reload();
  const nav = page.getByRole('navigation', { name: 'Pasos de la inspección' });
  for (const width of [320, 390, 600, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await nav.getByRole('button', { name: /Datos generales/ }).click();
    await page.evaluate(() => document.fonts.ready);
    const buttons = nav.getByRole('button'); await expect(buttons).toHaveCount(5);
    const bounds = await buttons.evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
    expect(Math.max(...bounds.map(b => b.width)) - Math.min(...bounds.map(b => b.width))).toBeLessThan(2);
    expect(bounds.every(b => b.width >= 44 && b.height >= 44)).toBe(true);
    expect(bounds.every(b => Math.abs(b.y - bounds[0].y) < 2)).toBe(true);
    if (width < 768) {
      await expect(nav.locator('.stepper-current')).toHaveText('Datos generalesPaso 1 de 5');
      const title = (await page.locator('.form-heading-title-row h2').boundingBox())!;
      const code = (await page.locator('.inspection-register').boundingBox())!;
      expect(Math.abs(title.x - code.x)).toBeLessThan(2);
      expect(code.y).toBeGreaterThan(title.y + title.height);
    }
    await expect(page.getByRole('button', { name: 'Información del número de registro' })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('.form-card-heading').screenshot({ path: test.info().outputPath(`header-${width}.png`) });
    await nav.screenshot({ path: test.info().outputPath(`steps-${width}.png`) });
    for (const name of ['Observaciones', 'Resumen', 'Cierre', 'Revisión y envío']) {
      const button = nav.getByRole('button', { name: new RegExp(name) });
      await button.focus(); await page.keyboard.press('Enter');
      await expect(button).toHaveAttribute('aria-current', 'step');
      if (width < 768) await expect(nav.locator('.stepper-current strong')).toHaveText(name);
    }
    const team = page.locator('.inspection-team'); await expect(team.locator('.inspector-signature')).toHaveCount(2);
    await expect(team).not.toContainText('@');
    await expect(team).toContainText('Supervisora de Seguridad Industrial');
    await expect(team).toContainText('Coordinador SIGMA');
    await expect(team.locator('time')).toHaveCount(2);
    await expect(team.locator('.registration-review-signature')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await team.screenshot({ path: test.info().outputPath(`signatures-${width}.png`) });
  }
});
