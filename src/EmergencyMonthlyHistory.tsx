import { useEffect, useState } from 'react';
import { History, LoaderCircle } from 'lucide-react';
import { formatDate } from './model';
import { inspectionListToday } from './inspection-list-filters';
import { emergencyInspectionDates } from './emergency-equipment';

const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function EmergencyMonthlyHistory({ equipmentId, hasArchive, revision, active }: { equipmentId: string; hasArchive: boolean; revision: number; active: boolean }) {
 const year = inspectionListToday().slice(0, 4);
 const [retry, setRetry] = useState(0);
 const [dates, setDates] = useState<string[] | null>(null), [error, setError] = useState('');
 useEffect(() => {
  if (!active) return;
  let current = true;
  setDates(null);
  setError('');
  void emergencyInspectionDates(equipmentId, year, hasArchive).then(result => {
   if (current) setDates(result);
  }).catch(problem => {
   if (current) setError(problem instanceof Error ? problem.message : 'No pudimos consultar las fechas de inspección.');
  });
  return () => { current = false; };
 }, [equipmentId, year, hasArchive, revision, retry, active]);
 if (!active) return null;
 return <section className="er-card er-monthly-history" aria-label="Historial mensual de inspecciones">
  <header className="er-history-heading">
   <span className="er-action-icon"><History size={19} aria-hidden="true"/></span>
   <h2 tabIndex={-1}>Historial de inspecciones</h2>
   <time className="er-history-year" dateTime={year}>{year}</time>
  </header>
  {error ? <div className="er-monthly-content"><p className="error-message" role="alert">{error}</p><button type="button" className="text-button" onClick={() => setRetry(value => value + 1)}>Reintentar consulta</button></div> : <>
   {dates===null&&<p className="er-loading" role="status"><LoaderCircle size={16} className="spin" aria-hidden="true"/>Consultando fechas…</p>}
   <dl className="er-history-months" aria-busy={dates===null}>{months.map((month, index) => {
     const prefix = `${year}-${String(index + 1).padStart(2, '0')}-`;
     const monthDates = dates?.filter(date => date.startsWith(prefix));
     return <div key={month} data-empty={monthDates?.length===0}>
      <dt>{month}</dt>
      <dd>{monthDates===undefined?<span className="er-month-placeholder" aria-hidden="true"/>:monthDates.length?monthDates.map(date => <time key={date} dateTime={date}>{formatDate(date)}</time>):'Sin información'}</dd>
     </div>;
   })}</dl>
  </>}
 </section>;
}
