import { useEffect, useId, useRef, useState } from 'react';
import type { InputHTMLAttributes, KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Modal } from '../../components';
import { Select } from '../../Select';
import './apple-calendar-picker.css';

const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const weekdays = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const weekdayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const fullDate = new Intl.DateTimeFormat('es-PE', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const limaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' });
function date(year: number, month: number, day: number) { const result = new Date(0); result.setUTCFullYear(year, month, day); return result; }
function iso(value: Date) { return `${String(value.getUTCFullYear()).padStart(4, '0')}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`; }
function parse(value: string) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null; const result = date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8))); return iso(result) === value && result.getUTCFullYear() > 0 ? result : null; }
type DatePickerProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> & { value: string; onChange: (value: string) => void; min?: string; max?: string; precision?: 'day' | 'month' };

/** A date-only calendar. The native date value and form validation stay intact. */
export function DatePicker({ value, onChange, min, max, readOnly, disabled, id, onClick, onPointerDown, onKeyDown, precision = 'day', ...props }: DatePickerProps) {
  const input = useRef<HTMLInputElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const show = () => { if (readOnly || disabled) return; trigger.current?.focus({ preventScroll: true }); setOpen(true); };
  const monthly = precision === 'month';
  return <div className="berry-date-control">
    <input {...props} ref={input} id={id} type={monthly ? 'month' : 'date'} value={value} min={min} max={max} readOnly={readOnly} disabled={disabled} inputMode="none" onChange={event => onChange(event.target.value)} onPointerDown={event => { onPointerDown?.(event); if (!event.defaultPrevented && !readOnly && !disabled) event.preventDefault(); }} onClick={event => { onClick?.(event); if (!event.defaultPrevented) { event.preventDefault(); show(); } }} onKeyDown={event => { onKeyDown?.(event); if (!event.defaultPrevented && (['Enter', ' ', 'F4'].includes(event.key) || event.key === 'ArrowDown' && event.altKey)) { event.preventDefault(); show(); } }}/>
    <button ref={trigger} type="button" className="berry-date-trigger" disabled={readOnly || disabled} aria-label={monthly ? 'Abrir calendario de mes' : 'Abrir calendario'} aria-describedby={[id ? `${id}-label` : '', props['aria-describedby']].filter(Boolean).join(' ') || undefined} aria-haspopup="dialog" aria-expanded={open} onClick={show}><CalendarDays size={18} aria-hidden="true"/></button>
    {open && !readOnly && !disabled && createPortal(<Calendar value={monthly && value ? value + '-01' : value} onChange={date => onChange(monthly ? date.slice(0, 7) : date)} min={monthly && min ? min + '-01' : min} max={monthly && max ? iso(date(Number(max.slice(0, 4)), Number(max.slice(5, 7)), 0)) : max} onClose={() => setOpen(false)} required={props.required || props['aria-required'] === true} monthly={monthly}/>, document.body)}
  </div>;
}

export function MonthPicker(props: Omit<DatePickerProps, 'precision'>) { return <DatePicker {...props} precision="month"/>; }

function Calendar({ value, onChange, min, max, onClose, required, monthly }: { value: string; onChange: (value: string) => void; min?: string; max?: string; onClose: () => void; required?: boolean; monthly: boolean }) {
  const today = limaDate.format(new Date()), selected = parse(value), minimum = min && parse(min) ? min : '', maximum = max && parse(max) ? max : '';
  const allowed = (day: string) => !!parse(day) && (!minimum || day >= minimum) && (!maximum || day <= maximum);
  const start = selected && allowed(value) ? selected : parse(maximum && today > maximum ? maximum : minimum && today < minimum ? minimum : today)!;
  const [month, setMonth] = useState(() => ({ year: start.getUTCFullYear(), month: start.getUTCMonth() }));
  const [focusDate, setFocusDate] = useState(iso(monthly ? date(start.getUTCFullYear(), start.getUTCMonth(), 1) : start));
  const root = useRef<HTMLDivElement>(null), focusPending = useRef(true), heading = useId();
  const first = date(month.year, month.month, 1), offset = (first.getUTCDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, index) => date(month.year, month.month, index - offset + 1));
  const canVisit = (year: number, next: number) => { const firstDay = date(year, next, 1), lastDay = date(year, next + 1, 0); return firstDay.getUTCFullYear() > 0 && lastDay.getUTCFullYear() <= 9999 && (!minimum || iso(lastDay) >= minimum) && (!maximum || iso(firstDay) <= maximum); };
  useEffect(() => {
    if (!focusPending.current) return;
    const frame = requestAnimationFrame(() => { root.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDate}"]`)?.focus({ preventScroll: true }); focusPending.current = false; });
    return () => cancelAnimationFrame(frame);
  }, [focusDate, month]);
  const visit = (year: number, next: number) => {
    if (!canVisit(year, next)) return;
    const target = date(year, next, 1), day = date(target.getUTCFullYear(), target.getUTCMonth(), Math.min(Number(focusDate.slice(8)), date(year, next + 1, 0).getUTCDate()));
    let candidate = iso(day); if (minimum && candidate < minimum) candidate = minimum; if (maximum && candidate > maximum) candidate = maximum;
    setMonth({ year: target.getUTCFullYear(), month: target.getUTCMonth() }); setFocusDate(candidate);
  };
  const choose = (day: string) => { if (allowed(day)) { onChange(day); onClose(); } };
  const yearMonth = (year: number) => minimum && year === Number(minimum.slice(0, 4)) && month.month < Number(minimum.slice(5, 7)) - 1 ? Number(minimum.slice(5, 7)) - 1 : maximum && year === Number(maximum.slice(0, 4)) && month.month > Number(maximum.slice(5, 7)) - 1 ? Number(maximum.slice(5, 7)) - 1 : month.month;
  const keydown = (event: KeyboardEvent<HTMLButtonElement>, current: Date) => {
    const shifts: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let next: Date | undefined;
    if (event.key in shifts) next = date(current.getUTCFullYear(), current.getUTCMonth(), current.getUTCDate() + shifts[event.key]);
    if (event.key === 'Home' || event.key === 'End') { const index = (current.getUTCDay() + 6) % 7; next = date(current.getUTCFullYear(), current.getUTCMonth(), current.getUTCDate() + (event.key === 'Home' ? -index : 6 - index)); }
    if (event.key === 'PageUp' || event.key === 'PageDown') { event.preventDefault(); const year = month.year + (event.shiftKey ? event.key === 'PageUp' ? -1 : 1 : 0), next = month.month + (event.shiftKey ? 0 : event.key === 'PageUp' ? -1 : 1); if (canVisit(year, next)) { focusPending.current = true; visit(year, next); } return; }
    if (next) { event.preventDefault(); const nextISO = iso(next); if (!allowed(nextISO)) return; focusPending.current = true; setMonth({ year: next.getUTCFullYear(), month: next.getUTCMonth() }); setFocusDate(nextISO); }
  };
  const years = Array.from({ length: Math.min(9999, Math.max(2100, month.year + 50)) - Math.max(1, Math.min(1900, month.year - 100)) + 1 }, (_, index) => Math.max(1, Math.min(1900, month.year - 100)) + index).filter(year => (!minimum || year >= Number(minimum.slice(0, 4))) && (!maximum || year <= Number(maximum.slice(0, 4))));
  return <Modal title={monthly ? 'Selecciona un mes' : 'Selecciona una fecha'} className="berry-calendar-modal" onClose={onClose}><div ref={root}>
    <div className="berry-calendar-heading"><div className="berry-calendar-period">{!monthly && <Select aria-label="Mes del calendario" value={String(month.month)} onChange={next => visit(month.year, Number(next))} options={months.map((label, index) => ({ value: String(index), label })).filter(option => canVisit(month.year, Number(option.value)))}/>}<Select aria-label="Año del calendario" searchable searchLabel="Buscar año" value={String(month.year)} onChange={next => { const year = Number(next); visit(year, yearMonth(year)); }} options={years.map(year => ({ value: String(year), label: String(year) }))}/></div><div className="berry-calendar-arrows"><button type="button" aria-label={monthly ? 'Año anterior' : 'Mes anterior'} disabled={!canVisit(monthly ? month.year - 1 : month.year, monthly ? yearMonth(month.year - 1) : month.month - 1)} onClick={() => visit(monthly ? month.year - 1 : month.year, monthly ? yearMonth(month.year - 1) : month.month - 1)}><ChevronLeft size={18}/></button><button type="button" aria-label={monthly ? 'Año siguiente' : 'Mes siguiente'} disabled={!canVisit(monthly ? month.year + 1 : month.year, monthly ? yearMonth(month.year + 1) : month.month + 1)} onClick={() => visit(monthly ? month.year + 1 : month.year, monthly ? yearMonth(month.year + 1) : month.month + 1)}><ChevronRight size={18}/></button></div></div>
    <p id={heading} className="berry-calendar-announcement" aria-live="polite">{months[month.month]} de {month.year}</p>
    {monthly ? <div className="berry-calendar-months" role="group" aria-label="Meses del año">{months.map((label, index) => { const key = iso(date(month.year, index, 1)); return <button type="button" key={index} data-date={key} aria-label={`${label} de ${month.year}`} aria-pressed={value.slice(0, 7) === key.slice(0, 7)} disabled={!canVisit(month.year, index)} onClick={() => choose(key)}>{label.slice(0, 3)}</button>; })}</div> : <div className="berry-calendar-grid" role="grid" aria-labelledby={heading}><div className="berry-calendar-weekdays" role="row">{weekdays.map((day, index) => <span role="columnheader" key={index} aria-label={weekdayNames[index]}>{day}</span>)}</div>{Array.from({ length: 6 }, (_, week) => <div className="berry-calendar-week" role="row" key={week}>{days.slice(week * 7, week * 7 + 7).map(day => { const key = iso(day), inMonth = day.getUTCMonth() === month.month; return inMonth ? <button type="button" role="gridcell" key={key} data-date={key} tabIndex={key === focusDate ? 0 : -1} aria-label={fullDate.format(day)} aria-selected={key === value} aria-current={key === today ? 'date' : undefined} disabled={!allowed(key)} className={key === value ? 'is-selected' : key === today ? 'is-today' : ''} onFocus={() => setFocusDate(key)} onClick={() => choose(key)} onKeyDown={event => keydown(event, day)}>{day.getUTCDate()}</button> : <span role="gridcell" key={key}/>; })}</div>)}</div>}
    <div className="berry-calendar-footer"><button type="button" disabled={!allowed(monthly ? today.slice(0, 7) + '-01' : today)} onClick={() => choose(monthly ? today.slice(0, 7) + '-01' : today)}>{monthly ? 'Este mes' : 'Hoy'}</button>{!required && <button type="button" onClick={() => { onChange(''); onClose(); }}>Borrar fecha</button>}</div>
  </div></Modal>;
}
