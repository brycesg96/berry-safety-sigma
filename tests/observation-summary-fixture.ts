import type { Page } from '@playwright/test';

export const summaryDescription = 'Las herramientas se almacenan junto a la zona de tránsito y requieren una ubicación señalizada. '.repeat(9) + 'Este es el cierre de la descripción completa.';
export const summaryAction = 'Delimitar el lugar, ordenar las herramientas y comprobar que las rutas permanezcan despejadas. '.repeat(7) + 'Verificar el resultado con el equipo.';

/** Fictitious local data; the same fixture works against dev and compiled previews. */
export async function insertSummaryFixture(page: Page) {
  return page.evaluate(async ({ description, action }) => {
    const photo = (observation: number, index: number) => {
      const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 240;
      const ctx = canvas.getContext('2d')!; ctx.fillStyle = ['#dae6ca', '#f0ddb8', '#d4e0e9'][index % 3]; ctx.fillRect(0, 0, 320, 240); ctx.fillStyle = '#183f32'; ctx.font = '28px sans-serif'; ctx.fillText(`Evidencia ${index + 1}`, 32, 125);
      return { id: `summary-photo-${observation}-${index}`, name: `evidencia-${observation}-${index + 1}.png`, data: canvas.toDataURL() };
    };
    const draft = { id: 'summary-uniformity', ownerId: 'demo-admin', company: 'Empresa de Prueba', ruc: '20600000000', facility: 'Fundo', area: 'Fundo – Armonía II – Oficina SIGMA', type: 'Planeada', otherType: '', registrationNumber: '', date: '2026-12-03', inspectionTime: '09:30', inspectionPeriod: 'AM', objective: 'Comprobar las condiciones de seguridad.', unfavorableCause: '', closingRemarks: '', conclusions: '', recommendations: '', defaultClosingDate: '2026-12-31', additionalInspectors: [], registrationParticipants: [], registrationDetails: {}, responsibles: [
      { id: 'recipient-one', personId: 'test-ana', name: 'Ana Torres', email: 'ana@example.invalid' }, { id: 'recipient-two', personId: 'test-jose', name: 'José Rojas', email: 'jose@example.invalid' },
    ], inspector: 'Ana Inspectora', inspectorEmail: 'inspector@example.invalid', status: 'draft', step: 2, updatedAt: '2099-01-01T00:00:00Z', observations: [
      { id: 'short', description: 'Se encontró una señal deteriorada.', correctiveAction: 'Renovar la señal.', severity: 'baja', dueDate: '2026-12-31', photos: [photo(1, 0)] },
      { id: 'long', description, correctiveAction: action, severity: 'media', dueDate: '2026-12-31', photos: Array.from({ length: 8 }, (_, index) => photo(2, index)) },
      { id: 'empty-gallery', description: 'Revisar el pasillo.', correctiveAction: 'Retirar los obstáculos.', severity: 'alta', dueDate: '2026-12-31', photos: [] },
      { id: 'three', description: 'Mejorar el almacenamiento de materiales.', correctiveAction: action, severity: 'baja', dueDate: '2026-12-31', photos: Array.from({ length: 3 }, (_, index) => photo(4, index)) },
    ] };
    const request = indexedDB.open('berry-safety', 1);
    request.onupgradeneeded=()=>request.result.createObjectStore('inspections',{keyPath:'id'});
    const db = await new Promise<IDBDatabase>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = reject; });
    const tx = db.transaction('inspections', 'readwrite'); tx.objectStore('inspections').put(draft);
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = reject; }); db.close();
    return draft;
  }, { description: summaryDescription, action: summaryAction });
}
