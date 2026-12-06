import { useId } from 'react';
import { CalendarDays, ChevronDown, MapPin } from 'lucide-react';
import { Avatar } from './Avatar';
import { ExcelIcon } from './ExcelIcon';
import { confirmedInspectionCode } from './inspection-code';
import { locationDisplayText } from './inspection-location';
import { formatDate } from './model';
import type { Inspection } from './model';
import './report-send.css';

export function ReportSendSummary({ inspection, copies }: { inspection: Inspection; copies: string[] }) {
  const headingId = useId(), code = confirmedInspectionCode(inspection);
  const area = inspection.areaLocation ? locationDisplayText(inspection.areaLocation) : inspection.area;
  const count = inspection.observations.length;
  return <div className="report-send-summary">
    <section className="report-send-document" aria-label="Informe adjunto">
      <span className="report-send-document-icon"><ExcelIcon/></span>
      <div className="report-send-document-title"><strong>{code ? `Informe ${code}` : 'Informe de inspección'}</strong><span>{inspection.type || 'Inspección interna'}</span></div>
      <span className="report-send-format">XLSX</span>
      <div className="report-send-document-details"><p><MapPin size={15} aria-hidden="true"/><span>{area || 'Área por definir'}</span></p><p><CalendarDays size={15} aria-hidden="true"/><span>{formatDate(inspection.date)}<span className="report-send-meta-separator" aria-hidden="true">·</span>{count} {count === 1 ? 'observación' : 'observaciones'}</span></p></div>
    </section>
    <section className="report-send-responsibles" aria-labelledby={headingId}>
      <div className="report-send-section-heading"><h3 id={headingId}>Responsables</h3><span>{inspection.responsibles.length}</span></div>
      {inspection.responsibles.length ? <ul className="report-send-people" aria-label="Responsables del informe">{inspection.responsibles.map(person => <li key={person.id}><Avatar name={person.name} userId={person.personId} email={person.email} size={36}/><div><strong>{person.name}</strong><span>{person.email}</span></div></li>)}</ul> : <p className="report-send-empty">Sin responsables seleccionados.</p>}
    </section>
    {copies.length > 0 && <details className="report-send-copies"><summary><span>Copias (CC)</span><span className="report-send-copy-count">{copies.length}</span><ChevronDown size={17} aria-hidden="true"/></summary><ul aria-label="Copias del informe">{copies.map(email => <li key={email}>{email}</li>)}</ul></details>}
  </div>;
}
