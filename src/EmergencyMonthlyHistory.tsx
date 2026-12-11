import { useEffect, useState } from 'react';
import { ChevronDown, History, LoaderCircle } from 'lucide-react';
import { formatDate } from './model';
import { inspectionListToday } from './inspection-list-filters';
import { emergencyInspectionDates } from './emergency-equipment';

const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function EmergencyMonthlyHistory({ equipmentId, hasArchive, revision }: { equipmentId: string; hasArchive: boolean; revision: number }) {
 const year = inspectionListToday().slice(0, 4);
 const [requested, setRequested] = useState(false), [retry, setRetry] = useState(0);
 const [dates, setDates] = useState<string[] | null>(null), [error, setError] = useState('');
 useEffect(() => {
  if (!requested) return;
  let active = true;
  setDates(null);
  setError('');
  void emergencyInspectionDates(equipmentId, year, hasArchive).then(result => {
   if (active) setDates(result);
  }).catch(problem => {
   if (active) setError(problem instanceof Error ? problem.message : 'No pudimos consultar las fechas de inspección.');
  });
  return () => { active = false; };
 }, [equipmentId, year, hasArchive, revision, requested, retry]);
 return <section className="er-card er-monthly-history" aria-label="Historial mensual de inspecciones">
  <details onToggle={event => { if (event.currentTarget.open) setRequested(true); }}>
   <summary><History size={19} aria-hidden="true"/><strong>Historial de Inspecciones</strong><span>{year}</span><ChevronDown size={17} aria-hidden="true"/></summary>
   {error ? <div className="er-monthly-content"><p className="error-message" role="alert">{error}</p><button type="button" className="text-button" onClick={() => setRetry(value => value + 1)}>Reintentar consulta</button></div>
    : dates === null ? <p className="er-monthly-content er-muted" role="status"><LoaderCircle size={16} className="spin"/> Consultando fechas…</p>
    : <dl className="er-history-months">{months.map((month, index) => {
     const prefix = `${year}-${String(index + 1).padStart(2, '0')}-`;
     const monthDates = dates.filter(date => date.startsWith(prefix));
     return <div key={month} data-empty={!monthDates.length}>
      <dt>{month}</dt>
      <dd>{monthDates.length ? monthDates.map(date => <time key={date} dateTime={date}>{formatDate(date)}</time>) : 'Sin información'}</dd>
     </div>;
    })}</dl>}
  </details>
 </section>;
}
