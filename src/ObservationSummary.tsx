import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { CalendarDays, Camera, ChevronRight, Pencil } from 'lucide-react';
import { Badge, Modal } from './components';
import { formatDate } from './model';
import type { Evidence, Observation } from './model';
import './observation-summary.css';

type SummaryProps = { observations: Observation[]; onEdit: (id: string) => void; onPreview: (photo: Evidence) => void };

function SummaryCard({ observation, index, onEdit, onPreview, onDetail }: { observation: Observation; index: number; onEdit: () => void; onPreview: (photo: Evidence) => void; onDetail: (gallery: boolean) => void }) {
  const description = useRef<HTMLHeadingElement>(null), action = useRef<HTMLParagraphElement>(null), photos = useRef<HTMLDivElement>(null);
  const [truncated, setTruncated] = useState(false), [photoLimit, setPhotoLimit] = useState(3);
  useLayoutEffect(() => {
    let active = true;
    const measure = () => {
      if (!active) return;
      setTruncated([description.current, action.current].some(node => !!node && node.scrollHeight > node.clientHeight + 1));
      const width = photos.current?.clientWidth || 0;
      setPhotoLimit(width < 96 ? 1 : width < 148 ? 2 : 3);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const node of [description.current, action.current, photos.current]) if (node) observer.observe(node);
    void document.fonts.ready.then(measure);
    return () => { active = false; observer.disconnect(); };
  }, [observation.description, observation.correctiveAction]);
  const remaining = observation.photos.length - photoLimit;
  return <article className="review-observation uniform-review" aria-label={`Observación ${index + 1}`}>
    <div className="review-observation-top"><span className="observation-index">{String(index + 1).padStart(2, '0')}</span><Badge severity={observation.severity}/><button type="button" className="text-button" aria-label={`Editar observación ${index + 1}`} onClick={onEdit}><Pencil size={15} aria-hidden="true"/>Editar</button></div>
    <h3 ref={description} className="review-description">{observation.description}</h3>
    <div className="review-correction"><span className="review-correction-label">Acción a tomar</span><p ref={action} className="review-correction-text">{observation.correctiveAction}</p></div>
    <div className="review-card-footer">
      <div className="review-card-date"><CalendarDays size={16} aria-hidden="true"/><span>Fecha de Cierre: <time dateTime={observation.dueDate}>{formatDate(observation.dueDate)}</time></span></div>
      <div className="review-footer-actions"><span className="review-photo-count"><Camera size={16} aria-hidden="true"/>{observation.photos.length} {observation.photos.length === 1 ? 'foto' : 'fotos'}</span>{truncated && <button type="button" className="text-button review-read-more" aria-label={`Ver completo de observación ${index + 1}`} aria-haspopup="dialog" onClick={() => onDetail(false)}>Ver completo<ChevronRight size={14} aria-hidden="true"/></button>}</div>
    </div>
    <div ref={photos} className="review-photos review-photos-compact" style={{ '--review-thumbnails': photoLimit } as CSSProperties} aria-hidden={observation.photos.length ? undefined : true}>{observation.photos.slice(0, photoLimit).map((photo, photoIndex) => {
      const more = remaining > 0 && photoIndex === photoLimit - 1;
      return <button type="button" key={photo.id} aria-haspopup="dialog" aria-label={more ? `Ver las ${observation.photos.length} fotos de observación ${index + 1}` : `Ver evidencia ${photo.name}`} onClick={() => more ? onDetail(true) : onPreview(photo)}><img src={photo.data} alt="" loading="lazy" decoding="async"/>{more && <span className="review-photo-more" aria-hidden="true">+{remaining}</span>}</button>;
    })}</div>
  </article>;
}

export function ObservationSummary({ observations, onEdit, onPreview }: SummaryProps) {
  const [detail, setDetail] = useState<{ id: string; gallery: boolean } | null>(null);
  const galleryHeading = useRef<HTMLHeadingElement>(null);
  const selectedIndex = detail ? observations.findIndex(observation => observation.id === detail.id) : -1;
  const selected = observations[selectedIndex];
  useEffect(() => {
    if (!detail?.gallery) return;
    const frame = requestAnimationFrame(() => { galleryHeading.current?.scrollIntoView({ block: 'nearest' }); galleryHeading.current?.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(frame);
  }, [detail?.id, detail?.gallery]);
  return <>
    <div className="review-observations-grid">{observations.map((observation, index) => <SummaryCard key={observation.id} observation={observation} index={index} onEdit={() => onEdit(observation.id)} onPreview={onPreview} onDetail={gallery => setDetail({ id: observation.id, gallery })}/>)}</div>
    {selected && <Modal title={`Observación ${selectedIndex + 1}`} wide className="observation-summary-detail" onClose={() => setDetail(null)}>
      <div className="summary-detail-meta"><Badge severity={selected.severity}/><span><CalendarDays size={16} aria-hidden="true"/>Fecha de Cierre: <time dateTime={selected.dueDate}>{formatDate(selected.dueDate)}</time></span></div>
      <section className="summary-detail-section"><h3>Descripción</h3><p className="summary-detail-description">{selected.description}</p></section>
      <section className="summary-detail-section"><h3>Acción a tomar</h3><p className="summary-detail-action">{selected.correctiveAction}</p></section>
      {selected.photos.length > 0 && <section className="summary-detail-section"><h3 ref={galleryHeading} tabIndex={-1} className="summary-gallery-heading">Evidencia fotográfica <span>{selected.photos.length} {selected.photos.length === 1 ? 'foto' : 'fotos'}</span></h3><div className="summary-detail-gallery">{selected.photos.map((photo, photoIndex) => <button type="button" key={photo.id} aria-label={`Ver foto ${photoIndex + 1} de observación ${selectedIndex + 1}`} onClick={() => onPreview(photo)}><img src={photo.data} alt="" loading="lazy" decoding="async"/><span>Foto {photoIndex + 1}</span></button>)}</div></section>}
      <div className="summary-detail-actions"><button type="button" className="button button-outline" onClick={() => { setDetail(null); onEdit(selected.id); }}><Pencil size={16} aria-hidden="true"/>Editar observación</button><button type="button" className="button button-primary" onClick={() => setDetail(null)}>Volver al resumen</button></div>
    </Modal>}
  </>;
}
