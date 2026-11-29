import { useId } from 'react';
import type { RegistrationPreview } from './useNextRegistration';
import type { Inspection } from './model';
import { confirmedInspectionCode, pendingCodeLabel } from './inspection-code';

export function InspectionCodeBadge({ draft, preview }: { draft: Inspection; preview?: RegistrationPreview }) {
  const codeId = useId();
  const confirmed = confirmedInspectionCode(draft);
  return <div className="inspection-register"><label htmlFor={codeId}>N° REGISTRO:</label><div className="inspection-code-badge">
    <input id={codeId} aria-label="Número de registro" value={confirmed || (preview ? preview.code || (preview.loading ? 'Consultando…' : 'Por confirmar') : pendingCodeLabel())} aria-busy={!confirmed && preview?.loading || undefined} readOnly/>
  </div></div>;
}
