import { getOfflineCache, putOfflineCache } from './offline-store';
import { useEffect, useRef, useState } from 'react';
import { AccessLoadingState } from './AccessTransition';
import { loadCloudInspections } from './cloud-store';
import type { Inspection } from './model';
import App from './App';
import type { CloudProfile } from './cloud-account';
import type { DemoAccount } from './accounts';
import { supabaseClient } from './supabase';
import type { ExitConfirmation } from './useExitConfirmation';
import { Modal } from './components';

export function CloudWorkspace({ profile, exit, onAccount }: { profile: CloudProfile; exit: ExitConfirmation; onAccount: (section?: 'profile' | 'admin') => void }) {
  const [accounts, setAccounts] = useState<DemoAccount[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const initialInspections=useRef<Promise<Inspection[]>|null>(null);
  useEffect(() => {
    let active = true;
    initialInspections.current=profile.can_create_inspections===false&&profile.can_receive_inspections===false?Promise.resolve([]):loadCloudInspections(profile.id);
    void initialInspections.current.catch(()=>{});
    const refresh = async () => {
      if (!navigator.onLine) { const cached = await getOfflineCache<DemoAccount[]>(profile.id, 'directory'); if (active && cached?.some(p => p.id === profile.id && p.enabled)) { setAccounts(cached); setError(''); } else if (active) setError('Abre el espacio de trabajo con conexión al menos una vez en este dispositivo.'); return; }
      const { data, error } = await supabaseClient().from('berry_profiles').select('*').eq('enabled', true).retry(false).abortSignal(AbortSignal.timeout(12000));
      if (!active) return;
      const directory = data?.filter(row => !row.deleted_at);
      if (error || !directory?.some(row => row.id === profile.id)) { setError('No pudimos abrir tu espacio de trabajo. Revisa tu conexión y tu acceso.'); return; }
      setAccounts(directory.map(row => ({ id: row.id, avatarPath: row.avatar_path, avatarRevision: row.avatar_revision, personId: row.person_id, email: row.email, name: row.full_name || row.email, area: row.area, management: row.management, jobTitle: row.job_title, role: row.role, enabled: row.enabled, supervisorEmails: row.supervisor_emails || [], canCreateInspections: row.can_create_inspections, canReceiveInspections: row.can_receive_inspections })));
      void putOfflineCache(profile.id, 'directory', directory.map(row => ({ id: row.id, avatarPath: row.avatar_path, avatarRevision: row.avatar_revision, personId: row.person_id, email: row.email, name: row.full_name || row.email, area: row.area, management: row.management, jobTitle: row.job_title, role: row.role, enabled: row.enabled, supervisorEmails: row.supervisor_emails || [], canCreateInspections: row.can_create_inspections, canReceiveInspections: row.can_receive_inspections }))).catch(() => {});
      setError('');
    };
    void refresh();
    window.addEventListener('focus', refresh); window.addEventListener('online', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); };
  }, [profile.id, retry]);
  if (error || !accounts) return <div className="cloud-account-page"><main className={`cloud-account-main${!error ? ' berry-loading-main' : ''}`}>{error ? <><h1>Tu espacio de trabajo</h1><p className="error-message cloud-message" role="alert">{error}</p><button type="button" className="button button-primary" onClick={() => setRetry(value => value + 1)}>Reintentar</button><button type="button" className="button button-outline" onClick={() => onAccount('profile')}>Volver a tu cuenta</button></> : <AccessLoadingState onCancel={exit.leave}/>}</main>{exit.requested && <Modal title="¿Estás seguro de salir?" onClose={exit.cancel}><p className="modal-description">Se cerrará tu sesión en este dispositivo y volverás al inicio de sesión.</p><p className="error-message" role="alert">{exit.error}</p><div className="modal-actions"><button className="button button-outline" disabled={exit.leaving} onClick={exit.cancel}>Seguir en la aplicación</button><button className="button button-primary" disabled={exit.leaving} onClick={() => void exit.leave()}>{exit.leaving ? 'Cerrando sesión…' : 'Salir'}</button></div></Modal>}</div>;
  return <App key={profile.id} exit={exit} onCloudAccess={onAccount} cloud={{ actorId: profile.id, accounts, initialInspections:initialInspections.current||undefined }}/>;
}
