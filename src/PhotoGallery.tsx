import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Pencil } from 'lucide-react';
import type { Evidence } from './model';

type Swipe = { id: number; x: number; y: number; offset: number; horizontal: boolean };
type Transition = { from: Evidence; to: string; direction: number; offset: number };

export function PhotoGallery({ photo, photos, onPhotoChange, onEdit }: { photo: Evidence; photos?: Evidence[]; onPhotoChange?: (photo: Evidence) => void; onEdit?: () => void }) {
  const stage = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), layer = useRef<HTMLDivElement>(null), image = useRef<HTMLImageElement>(null);
  const touches = useRef(new Set<number>()), swipe = useRef<Swipe | null>(null), pending = useRef<Transition | null>(null);
  const preference = useRef<MediaQueryList | null>(null), disposeMotion = useRef<() => void>(() => {});
  const instructionsId = useId();
  const album = photos?.length && photos.some(item => item.id === photo.id) ? photos : [photo];
  const index = album.findIndex(item => item.id === photo.id), browsing = album.length > 1 && !!onPhotoChange;
  const stopMotion = () => {
    disposeMotion.current(); disposeMotion.current = () => {};
    if (layer.current) { layer.current.style.transform = ''; layer.current.style.opacity = ''; }
  };
  const move = (direction: number, offset = 0) => {
    const next = album[index + direction];
    if (!browsing || !next) return false;
    pending.current = { from: photo, to: next.id, direction, offset };
    onPhotoChange?.(next);
    return true;
  };

  useLayoutEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    preference.current = query;
    const changed = () => { if (query.matches) stopMotion(); };
    query.addEventListener('change', changed);
    return () => { query.removeEventListener('change', changed); stopMotion(); };
  }, []);

  useLayoutEffect(() => {
    stopMotion();
    const transition = pending.current; pending.current = null;
    const viewport = frame.current, current = layer.current, currentImage = image.current;
    if (!browsing || !transition || transition.to !== photo.id || transition.from.id === photo.id || !viewport || !current || !currentImage || preference.current?.matches || typeof current.animate !== 'function') return;
    const previous = new Image();
    previous.src = transition.from.data; previous.alt = ''; previous.draggable = false;
    previous.className = 'photo-gallery-previous'; previous.setAttribute('aria-hidden', 'true');
    previous.style.transform = `translate3d(${transition.offset}px,0,0)`;
    viewport.appendChild(previous);
    current.style.opacity = '0';
    let cancelled = false;
    const animations: Animation[] = [];
    const clear = () => {
      cancelled = true; animations.forEach(animation => animation.cancel()); previous.remove();
      current.style.transform = ''; current.style.opacity = '';
    };
    disposeMotion.current = clear;
    // Keep the previous image visible until the next one is decoded, including large evidence photos.
    const decoded = typeof currentImage.decode === 'function' ? currentImage.decode() : Promise.resolve();
    void decoded.catch(() => {}).then(() => {
      if (cancelled) return;
      const width = viewport.clientWidth, { direction, offset } = transition;
      const timing = { duration: 280, easing: 'cubic-bezier(.22,.75,.25,1)', fill: 'both' as const };
      current.style.transform = ''; current.style.opacity = '';
      animations.push(previous.animate([
        { transform: `translate3d(${offset}px,0,0) scale(1)`, opacity: 1 },
        { transform: `translate3d(${-direction * width}px,0,0) scale(.985)`, opacity: .65 },
      ], timing), current.animate([
        { transform: `translate3d(${direction * width + offset}px,0,0) scale(.985)`, opacity: .6 },
        { transform: 'translate3d(0,0,0) scale(1)', opacity: 1 },
      ], timing));
      void Promise.all(animations.map(animation => animation.finished)).then(() => { if (!cancelled) clear(); }).catch(() => {});
    }).catch(clear);
    return stopMotion;
  }, [photo.id, photo.data, browsing]);

  useEffect(() => {
    touches.current.clear(); swipe.current = null;
    if (!browsing) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== stage.current?.closest('[role="dialog"]') || (event.target as HTMLElement)?.closest('input,textarea,[contenteditable="true"]')) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1); }
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [browsing, index, photo, photos, onPhotoChange]);

  const resetDrag = () => {
    const current = layer.current;
    if (!current) return;
    const transform = current.style.transform; current.style.transform = '';
    if (!transform || preference.current?.matches || typeof current.animate !== 'function') return;
    const animation = current.animate([{ transform }, { transform: 'translate3d(0,0,0)' }], { duration: 200, easing: 'cubic-bezier(.22,1,.36,1)' });
    disposeMotion.current = () => animation.cancel();
  };
  const touchStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!browsing || event.pointerType !== 'touch') return;
    touches.current.add(event.pointerId);
    if (touches.current.size > 1) { stopMotion(); if (layer.current) layer.current.style.transform = ''; }
    swipe.current = touches.current.size === 1 && !(event.target as HTMLElement).closest('button') ? { id: event.pointerId, x: event.clientX, y: event.clientY, offset: 0, horizontal: false } : null;
  };
  const touchMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipe.current, current = layer.current;
    if (!start || start.id !== event.pointerId || touches.current.size !== 1 || !current || (window.visualViewport?.scale || 1) > 1.05 || preference.current?.matches) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (!start.horizontal && (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy) * 1.3)) return;
    if (!start.horizontal) { stopMotion(); start.horizontal = true; }
    const direction = dx < 0 ? 1 : -1, resistance = album[index + direction] ? .8 : .15;
    start.offset = Math.sign(dx) * Math.min((frame.current?.clientWidth || 300) * .3, Math.abs(dx) * resistance);
    current.style.transform = `translate3d(${start.offset}px,0,0)`;
  };
  const touchEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipe.current, single = touches.current.size === 1;
    touches.current.delete(event.pointerId); swipe.current = null;
    if (!start || start.id !== event.pointerId || !single || event.type === 'pointercancel' || (window.visualViewport?.scale || 1) > 1.05) { resetDrag(); return; }
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.3 && move(dx < 0 ? 1 : -1, start.offset)) return;
    resetDrag();
  };

  return <>
    <div ref={stage} className={`photo-viewer-stage${browsing ? ' is-gallery' : ''}`} role={browsing ? 'group' : undefined} aria-roledescription={browsing ? 'carrusel' : undefined} aria-label={browsing ? 'Galería de fotos' : undefined} aria-describedby={browsing ? instructionsId : undefined} onPointerDown={touchStart} onPointerMove={touchMove} onPointerUp={touchEnd} onPointerCancel={touchEnd}>
      {browsing ? <div ref={frame} className="photo-gallery-frame"><div ref={layer} className="photo-gallery-current"><img ref={image} className="photo-full" src={photo.data} alt={photo.name} draggable={false}/></div></div> : <img className="photo-full" src={photo.data} alt={photo.name} draggable={false}/>}
      {onEdit && <button type="button" className="icon-button photo-viewer-edit" aria-label="Editar imagen" title="Editar imagen" onClick={onEdit}><Pencil size={18}/></button>}
    </div>
    {browsing && <><p className="photo-gallery-position" role="status" aria-live="polite" aria-atomic="true">Foto {index + 1} de {album.length}</p><p id={instructionsId} className="sr-only">Desliza hacia la izquierda o la derecha o usa las teclas de dirección para cambiar de foto.</p></>}
    <p className="photo-caption">{photo.name}</p>
    {onEdit && <p className="photo-viewer-tip">Usa el lápiz sobre la foto para marcar o ajustar la evidencia.</p>}
  </>;
}
