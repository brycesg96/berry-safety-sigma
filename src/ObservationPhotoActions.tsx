import { useId, useRef } from 'react';
import type { ChangeEvent } from 'react';
import { Images, LoaderCircle } from 'lucide-react';
import './observation-evidence.css';

export function ObservationCameraIcon() {
  return <span className="observation-camera-icon" aria-hidden="true">
    <span className="observation-camera-body"><span className="observation-camera-lens"/></span>
  </span>;
}

export function ObservationPhotoActions({ number, compact, disabled, busy, onFiles }: {
  number: number;
  compact: boolean;
  disabled: boolean;
  busy: boolean;
  onFiles: (files: FileList) => void;
}) {
  const helpId = useId();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const receiveFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (!disabled && input.files?.length) onFiles(input.files);
    input.value = '';
  };

  return <div className="observation-photo-actions" data-compact={compact} role="group" aria-label={`Fotos de observación ${number}`}>
    <input ref={camera} type="file" accept="image/*" capture="environment" hidden disabled={disabled} aria-label={`Captura para observación ${number}`} onChange={receiveFiles}/>
    <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden disabled={disabled} aria-label={`Añadir fotos a observación ${number}`} onChange={receiveFiles}/>
    {busy ? <div className="observation-photo-processing" role="status"><LoaderCircle className="spin" size={20} aria-hidden="true"/>Procesando fotos…</div> : <>
      <button type="button" className="observation-photo-action observation-photo-camera" disabled={disabled} aria-describedby={helpId} onClick={() => camera.current?.click()}>
        <ObservationCameraIcon/><span>Tomar foto</span>
      </button>
      <button type="button" className="observation-photo-action" disabled={disabled} aria-describedby={helpId} onClick={() => gallery.current?.click()}>
        <Images size={23} strokeWidth={1.7} aria-hidden="true"/><span>Adjuntar fotos</span>
      </button>
      <p id={helpId} className={compact ? 'sr-only' : 'observation-photo-help'}>JPG, PNG o WebP · hasta 15 MB por foto</p>
    </>}
  </div>;
}
