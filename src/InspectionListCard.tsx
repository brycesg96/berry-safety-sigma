import { ArrowRight, CalendarDays, Trash2 } from 'lucide-react';
import { inspectionLocationLabel } from './inspection-location';
import { formatInspectionTime } from './inspection-time';
import { confirmedInspectionCode } from './inspection-code';
import { formatDate } from './model';
import type { Inspection } from './model';

type CardField = { label: string; value: string; className?: string };

export function InspectionListCard({ inspection, state, status, fields, action, onOpen, onDelete, disabled }: {
  inspection: Inspection;
  state: 'draft' | 'pending' | 'review' | 'closed';
  status: string;
  fields: CardField[];
  action: string;
  onOpen: () => void;
  onDelete?: () => void;
  disabled?: boolean;
}) {
  const title = inspectionLocationLabel(inspection) || inspection.facility || 'Inspección sin título';
  const code = confirmedInspectionCode(inspection);
  const time = formatInspectionTime(inspection.inspectionTime, inspection.inspectionPeriod) || 'Hora sin registrar';
  const count = inspection.observations.length;

  return <article className="inspection-list-row" data-inspection-state={state}>
    <div className="inspection-card-top">
      <span className={`list-status ${state === 'closed' || inspection.status === 'ready' ? 'status-ready' : ''}`}>{status}</span>
      <span className="registration-list-code">Número de registro: {code || 'pendiente de envío'}</span>
    </div>
    <div className="inspection-list-info">
      <h3 className="list-inspected-area">{title}</h3>
      <dl className="inspection-card-people">
        {fields.map(field => <div key={field.label}><dt>{field.label}</dt><dd className={field.className}>{field.value}</dd></div>)}
      </dl>
    </div>
    <div className="inspection-card-footer">
      <small><CalendarDays size={15} aria-hidden="true"/>{formatDate(inspection.date)} · {time} · {count} {count === 1 ? 'observación' : 'observaciones'}</small>
      <div className="inspection-card-actions">
        <button type="button" className="button button-outline" disabled={disabled} onClick={onOpen}>{action}<ArrowRight size={15} aria-hidden="true"/></button>
        {onDelete && <button type="button" className="icon-button delete-button" aria-label={`Eliminar inspección ${title}`} onClick={onDelete}><Trash2 size={17} aria-hidden="true"/></button>}
      </div>
    </div>
  </article>;
}
