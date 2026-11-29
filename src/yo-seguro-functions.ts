/** Public functions shared by Inicio and Yo Seguro. Add only working flows here. */
export const YO_SEGURO_FUNCTIONS = [
  {
    id: 'documents', slug: 'documentos', category: 'Documentos de seguridad',
    title: 'Envía tus documentos', description: 'Adjunta tus ATS, PETAR o checklists y deja constancia de su envío.',
    action: 'Enviar documentos', accessibleName: 'Enviar documentos de seguridad',
    accountTitle: 'Documentos de Seguridad', accountDescription: 'Consulta los ATS, PETAR y checklists enviados por el equipo.',
    accountAction: 'Consultar documentos', accountAccessibleName: 'Consultar documentos de seguridad',
  },
  {
    id: 'review', slug: 'equipos', category: 'Equipos de emergencia',
    title: '¡Yo Reviso!', description: 'Busca el código, revisa el equipo y registra lo que encontraste.',
    action: 'Revisar un equipo', accessibleName: '¡Yo Reviso! Inspección de Equipos de Emergencia',
    accountTitle: '¡Yo Reviso!', accountDescription: 'Inspección de Equipos de Emergencia. Busca el código, revisa el equipo y registra lo que encontraste.',
    accountAction: 'Revisar un equipo', accountAccessibleName: '¡Yo Reviso! Inspección de Equipos de Emergencia',
  },
] as const;

export type YoSeguroModule = typeof YO_SEGURO_FUNCTIONS[number]['id'];
export function yoSeguroModuleFromSlug(slug: string | null): YoSeguroModule | 'hub' {
  return YO_SEGURO_FUNCTIONS.find(module => module.slug === slug)?.id || 'hub';
}
export function yoSeguroModuleSlug(id: YoSeguroModule): string {
  return YO_SEGURO_FUNCTIONS.find(module => module.id === id)!.slug;
}
