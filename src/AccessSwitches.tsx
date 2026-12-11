import { useId } from 'react';
import type { AccountPermissions } from './cloud-account';

export function AccessSwitches({ value, onChange, disabled = false }: { value: AccountPermissions; onChange: (value: AccountPermissions) => void; disabled?: boolean }) {
  const hintId = useId();
  const administrator = value.role === 'admin';
  const inspections = administrator || value.can_create_inspections && value.can_receive_inspections;
  const partial = !administrator && value.can_create_inspections !== value.can_receive_inspections;
  const options = [
    { label: 'Administrador', description: 'Gestionar cuentas, permisos e inspecciones.', active: administrator, locked: false, state: administrator ? 'Activado' : 'Desactivado', change: () => onChange({ ...value, role: administrator ? 'inspector' : 'admin', can_create_inspections: true, can_receive_inspections: true }) },
    { label: 'Inspecciones', description: administrator ? 'Incluido en Administrador: realizar y recibir inspecciones.' : 'Realizar y recibir inspecciones.', active: inspections, locked: administrator, state: partial ? value.can_create_inspections ? 'Actualmente solo puede realizar inspecciones.' : 'Actualmente solo puede recibir inspecciones.' : inspections ? 'Activado' : 'Desactivado', change: () => onChange({ ...value, can_create_inspections: !inspections, can_receive_inspections: !inspections }) },
  ];
  const filterId = `${hintId}-liquid`;
  return (
    <fieldset className="access-switches">
      <legend>Permisos</legend>
      <svg className="access-toggle-filter" width="0" height="0" aria-hidden="true">
        <defs>
          <filter id={filterId}>
            <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="blur"/>
            <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7" result="liquid"/>
            <feComposite in="SourceGraphic" in2="liquid" operator="atop"/>
          </filter>
        </defs>
      </svg>
      <div className="access-switch-grid">
        {options.map((option, index) => (
          <div className="access-control" key={option.label}>
            <span>{option.label}</span>
            <button type="button" role="switch" aria-label={option.label} aria-describedby={`${hintId}-${index}`}
              aria-checked={option.active} disabled={disabled || option.locked} className="access-toggle" onClick={option.change}>
              <svg className="access-toggle-thumb" viewBox="0 0 48 28" aria-hidden="true">
                <g filter={`url(#${filterId})`}>
                  <circle cx="14" cy="14" r="11"/>
                  <circle cx="34" cy="14" r="11"/>
                </g>
              </svg>
            </button>
            <small id={`${hintId}-${index}`}>{option.description}</small>
            <small>{option.state}</small>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
