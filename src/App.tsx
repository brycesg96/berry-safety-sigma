import { ExcelDownloadButton } from './ExcelDownloadButton';
import { InspectionSendButton } from './InspectionSendButton';
import { inspectionLocationLabel } from './inspection-location';
import { DatePicker } from './components/ui/apple-calendar-picker';
import { Avatar } from './Avatar';
import SafetyDocuments from './SafetyDocuments';
import { WorkspacePageHeader, WorkspaceStateFilters } from './WorkspaceUI';
import { LoadingState } from './LoadingState';
import { AccessLoadingState } from './AccessTransition';
import { SendProgress } from './OperationCard';
import { SaveButton } from './SaveButton';
import { ContainerScroll } from './components/ui/container-scroll-animation';
import { KineticSidebar } from './components/ui/sterling-gate-kinetic-navigation';
import { LiquidGlassSurface } from './components/ui/liquid-glass';
import { OfflineStatus } from './OfflineStatus';
import { inboxPriorities, inboxPriorityHint, inboxWorkflowLabel, matchesPriority, limaToday } from './inspection-priority';
import type { InboxPriority } from './inspection-priority';
import { HortifrutLogo } from './HortifrutLogo';
import { ProfileOrganizationFields } from './OrganizationFields';
import { useOrganizationCatalog } from './useOrganizationCatalog';
import { organizationLabel } from './organization-label';
import { areaDisplayName, profileOrganizationErrors } from './organization';
import { Select } from './Select';
import { hasPendingChanges, inspectionEditKey, unsavedMessage, usePendingChanges } from './manual-save';
import { useNextRegistration } from './useNextRegistration';
import { patchInspectionField } from './model';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Building2, CalendarDays, CalendarX2, Camera, Clock3, Check, ChevronRight, CircleCheck, ClipboardCheck, ClipboardList, FileCheck2, FileText, HelpCircle, ImagePlus, Inbox, Info, LayoutGrid, Leaf, LoaderCircle, LockKeyhole, LogOut, Mail, Menu, MoreHorizontal, Pencil, Plus, Search, Send, ShieldCheck, Settings2, Sparkles, Trash2, X } from 'lucide-react';
import { Badge, Brand, Field, Modal, Stepper } from './components';
import { PhotoViewer } from './PhotoViewer';
import { ObservationSummary } from './ObservationSummary';
import type { Evidence, Inspection, Observation } from './model';
import { emailValid, formatDate, initials, hasInspectionContent, loadInspections, newInspection, newObservation, setObservationClosingDate, persistInspection, preparePhoto, removeInspection, stepNames, validateStep } from './model';
import { ReportSendForm } from './ReportSendForm';
import { exportExcel } from './report-export';
import { inspectionTextsFor, rememberInspectionTexts } from './inspection-texts';
import { GeneralSection } from './GeneralSection';
import { EMPLOYER } from './employer';
import { pendingCodeLabel, confirmedInspectionCode } from './inspection-code';
import { formatInspectionTime } from './inspection-time';
import { inspectionDateRange, inspectionListToday, matchesInspectionDate } from './inspection-list-filters';
import type { InspectionDateFilter } from './inspection-list-filters';
import './inspection-list.css';
import './inspection-editor.css';
import { InspectionCodeBadge } from './InspectionCodeBadge';
import { ClosingSection } from './ClosingSection';
import type { RegistrationDetails } from './registration';
import { closingRemarksOf, registrationPeople, registrationDate, completeInspectionCause, NO_UNFAVORABLE_RESULTS } from './registration';
import { FollowUp } from './FollowUp';
import { deliverInspection, inspectionClosed, isRecipient, needsReview, workflowLabel } from './follow-up';
import { Administration } from './Administration';
import { readAccounts, activeAccountId, selectTestAccount, updateOwnProfile, accountEmail } from './accounts';
import type { DemoAccount } from './accounts';
import type { ExitConfirmation } from './useExitConfirmation';
import { AccountDirectory } from './AccountDirectory';
import { discardCloudPending, loadCloudInspections, loadCloudInspection } from './cloud-store';
type InspectionStateFilter = 'all' | 'draft' | 'pending' | 'review' | 'closed';
const inspectionState = (item: Inspection): Exclude<InspectionStateFilter, 'all'> => !item.delivery ? 'draft' : inspectionClosed(item) ? 'closed' : needsReview(item) ? 'review' : 'pending';

type CloudConnection = { actorId: string; accounts: DemoAccount[]; initialInspections?:Promise<Inspection[]> };

const stepDescriptions = [
  ['El primer paso para un entorno más seguro.', 'Cuéntanos dónde se realizará la inspección y quiénes serán los responsables.'],
  ['Observa. Registra. Previene.', 'Documenta cada hallazgo con evidencias claras y una acción para resolverlo.'],
  ['Una mirada a tus hallazgos.', 'Revisa las observaciones antes de completar las conclusiones de la inspección.'],
  ['Convierte los hallazgos en mejoras.', 'Comparte tus conclusiones, recomendaciones y los datos de quien es responsable de este registro.'],
  ['Todo listo para el siguiente paso.', 'Verifica la información y descarga el informe para compartirlo con tu equipo.'],
];

const searchText = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
function responsibleAreas(inspection: Inspection, accounts: DemoAccount[]) {
  return [...new Set(inspection.responsibles.map(person => areaDisplayName(person.area?.trim() ? person : accounts.find(account => account.id === person.personId || accountEmail(account.email) === accountEmail(person.email)) || {})).filter(Boolean))].join(' / ');
}

export default function App({ exit, onCloudAccess, cloud }: { exit: ExitConfirmation; onCloudAccess: (section?: 'profile' | 'admin') => void; cloud?: CloudConnection }) {
  const [initial] = useState(() => {
    try { return { accounts: cloud?.accounts || readAccounts(), error: '' }; }
    catch (error) { return { accounts: [] as DemoAccount[], error: error instanceof Error ? error.message : 'Revisa la configuración de cuentas de prueba.' }; }
  });
  if (initial.error) return <main className="account-configuration-error"><Brand dark/><h1>Revisa las cuentas de prueba</h1><p role="alert">{initial.error}</p></main>;
  return <WorkspaceApp initialAccounts={cloud?.accounts || initial.accounts} exit={exit} onCloudAccess={onCloudAccess} cloud={cloud}/>;
}

function WorkspaceApp({ initialAccounts, exit, onCloudAccess, cloud }: { initialAccounts: DemoAccount[]; exit: ExitConfirmation; onCloudAccess: (section?: 'profile' | 'admin') => void; cloud?: CloudConnection }) {
  useOrganizationCatalog();
  const [accounts, setAccounts] = useState(initialAccounts);
  const [activeId, setActiveId] = useState(() => cloud?.actorId || activeAccountId(initialAccounts));
  const account = accounts.find(a => a.id === activeId && a.enabled) || accounts[0];
  const isAdmin = account.role === 'admin';
  const canCreate = !cloud || account.canCreateInspections !== false;
  const canReceive = !cloud || account.canReceiveInspections !== false;
  const profile = { name: account.name, email: account.email, area: account.area, management: account.management || '', jobTitle: account.jobTitle, accountId: account.id, ...(cloud ? { storage: 'cloud' as const } : {}) };
  const activeIdRef = useRef(account.id); activeIdRef.current = account.id;
  const [draft, setDraft] = useState<Inspection>(() => newInspection(profile));
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [received, setReceived] = useState<Inspection[]>([]);
  const [receivedFilter, setReceivedFilter] = useState<InboxPriority>('pending');
  const [receivedQuery, setReceivedQuery] = useState('');
  const [followUp, setFollowUp] = useState<Inspection | null>(null);
  const [followUpOrigin, setFollowUpOrigin] = useState<'list' | 'received'>('list');
  const startedDraftIds = useRef(new Set<string>());
  const savedKeys = useRef(new Map<string, string>());
  const saving = useRef(false);
  const allowUnsavedExit = useRef(false);
  const navigationDecision = useRef<((proceed: boolean) => void) | null>(null);
  const [navigationPending, setNavigationPending] = useState(false);
  const [navigationBusy, setNavigationBusy] = useState(false);
  const [navigationError, setNavigationError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<'editor' | 'list' | 'admin' | 'received' | 'followup' | 'documents'>(cloud ? !canCreate && !canReceive ? 'documents' : 'list' : 'editor');
  const registrationPreview = useNextRegistration(cloud?.actorId, canCreate && loaded && view === 'editor' && !confirmedInspectionCode(draft));
  const prospectiveCode = cloud ? registrationPreview.code || (registrationPreview.loading ? 'Consultando…' : 'Por confirmar') : pendingCodeLabel();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 899px)').matches);
  const [modal, setModal] = useState<'help' | 'profile' | 'send' | 'reload' | null>(null);
  const [profileForm, setProfileForm] = useState(profile);
  const [profileError, setProfileError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error' | 'empty'>('empty');
  const [storageError, setStorageError] = useState(false);
  const draftDirty = loaded && !draft.delivery && view === 'editor' && (draft.pendingManualSave === true || inspectionEditKey(draft) !== savedKeys.current.get(draft.id));
  usePendingChanges(draftDirty || saveState === 'saving');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendOpening, setSendOpening] = useState(false);
  const [opening, setOpening] = useState('');
  const openingRequest = useRef(false);
  const [localSendStage, setLocalSendStage] = useState<number | null>(null);
  const [photoBusy, setPhotoBusy] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<Evidence | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Inspection | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<InspectionStateFilter>('all');
  const [dateFilter, setDateFilter] = useState<InspectionDateFilter>('all');
  const [dateFrom, setDateFrom] = useState(''), [dateTo, setDateTo] = useState('');
  const contentRef = useRef<HTMLDivElement>(null);
  const pendingViewTop = useRef(false);
  const editorStartRef = useRef<HTMLDivElement>(null);
  const observationRefs = useRef(new Map<string, HTMLElement>());
  const addObservationRef = useRef<HTMLButtonElement>(null);
  const pendingEditorScroll = useRef<{ observationId?: string; addObservation?: boolean } | null>(null);

  // Wait for the destination step to render before choosing its scroll position.
  useLayoutEffect(() => {
    if (pendingViewTop.current) { pendingViewTop.current = false; window.scrollTo({ top: 0, behavior: 'instant' }); }
    const destination = pendingEditorScroll.current;
    if (!destination || view !== 'editor') return;
    pendingEditorScroll.current = null;
    const observation = destination.observationId ? observationRefs.current.get(destination.observationId) : null;
    const anchor = observation || (destination.addObservation ? addObservationRef.current : editorStartRef.current);
    if (!anchor) return;
    // Finish positioning before the next step can be clicked; overlapping smooth scrolls keep the old footer in view.
    anchor.scrollIntoView({ block: 'start', behavior: 'instant' });
    observation?.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true });
    if (destination.addObservation) addObservationRef.current?.focus({ preventScroll: true });
  });
  const sidebarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 899px)');
    const change = () => { setIsMobile(media.matches); if (!media.matches) setMenuOpen(false); };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    if (cloud) { setAccounts(cloud.accounts); return; }
    const refresh = () => {
      try { const next = readAccounts(); setAccounts(next); setActiveId(activeAccountId(next)); }
      catch { setToast('No se pudo leer la configuración de cuentas.'); }
    };
    window.addEventListener('berry-accounts-changed', refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener('berry-accounts-changed', refresh); window.removeEventListener('storage', refresh); };
  }, [cloud?.accounts]);

  useEffect(() => {
    let active = true;
    setLoaded(false); setView(cloud ? !canCreate && !canReceive ? 'documents' : 'list' : canCreate ? 'editor' : canReceive ? 'received' : 'list'); setErrors({}); setReceivedFilter('pending');
    setProfileForm({ name: account.name, email: account.email, area: account.area, management: account.management || '', jobTitle: account.jobTitle, accountId: account.id });
    (cloud?.initialInspections||loadInspections(cloud ? account.id : undefined)).then(items => {
      if (!active) return;
      const owned = items.filter(item => item.ownerId === account.id);
      owned.filter(item => hasInspectionContent(item) || item.pendingManualSave).forEach(item => startedDraftIds.current.add(item.id));
      const texts = inspectionTextsFor(account.id, owned);
      const existing = owned.find(i => !i.delivery), next = existing || newInspection(profile, texts);
      for (const item of owned) savedKeys.current.set(item.id, inspectionEditKey(item));
      savedKeys.current.set(next.id, inspectionEditKey(next));
      setInspections(owned); setReceived(items.filter(item => isRecipient(item, account.id))); setDraft(next); setFollowUp(null); setSaveState(next.pendingManualSave ? 'error' : existing ? 'saved' : 'empty'); setLoaded(true);
    }).catch(() => { if (active) { const next = newInspection(profile); savedKeys.current.set(next.id, inspectionEditKey(next)); setInspections([]); setDraft(next); setSaveState('empty'); setStorageError(true); setLoaded(true); } });
    return () => { active = false; };
  }, [account.id]);

  useEffect(() => {
    if (!loaded || !canCreate) return;
    setDraft(current => {
      if (current.ownerId !== account.id || current.delivery || (current.inspector === account.name && current.inspectorEmail === account.email)) return current;
      const updated = { ...current, inspector: account.name, inspectorEmail: account.email, updatedAt: new Date().toISOString() };
      if (inspectionEditKey(current) === savedKeys.current.get(current.id)) savedKeys.current.set(current.id, inspectionEditKey(updated));
      return updated;
    });
  }, [loaded, account.id, account.name, account.email, draft.id]);

  useEffect(() => {
    if (!loaded || !canCreate || draft.delivery) return;
    setDraft(d => {
      if (d.delivery || d.ownerId !== account.id) return d;
      const records = { ...d.registrationDetails }; let changed = false;
      for (const person of registrationPeople(d)) {
        if (!person.personId) continue;
        const previous = records[person.id];
        if (!previous && d.step < 3) continue;
        const accountPerson = accounts.find(a => a.id === person.id || accountEmail(a.email) === accountEmail(person.email));
        const jobTitle = accountPerson ? accountPerson.jobTitle : person.jobTitle || '';
        if (!previous || previous.jobTitle !== jobTitle || previous.initialJobTitle !== jobTitle || previous.date !== d.date) {
          records[person.id] = { ...previous, jobTitle, initialJobTitle: jobTitle, date: d.date }; changed = true;
        }
      }
      return changed ? { ...d, registrationDetails: records } : d;
    });
  }, [loaded, draft.id, draft.step, draft.date, draft.delivery, draft.additionalInspectors, draft.registrationParticipants, draft.registrationDetails, accounts, account.id]);
  const changeRegistrationDetails = (inspectionId: string, personId: string, data: RegistrationDetails) => {
    setDraft(d => d.id === inspectionId ? { ...d, registrationDetails: { ...d.registrationDetails, [personId]: { ...data, date: d.date } }, updatedAt: new Date().toISOString(), status: 'draft' } : d);
  };

  const save = useCallback(async (item: Inspection): Promise<Inspection | undefined> => {
    if (item.delivery) return item;
    if (!canCreate || saving.current) return;
    saving.current = true;
    if (item.step >= 3 && hasInspectionContent(item)) {
      item = completeInspectionCause(item);
      const inspectionId = item.id;
      setDraft(current => current.id === inspectionId && !current.unfavorableCause?.trim() ? { ...current, unfavorableCause: NO_UNFAVORABLE_RESULTS } : current);
    }
    const key = inspectionEditKey(item);
    const hasContent = hasInspectionContent(item);
    if (!hasContent && !startedDraftIds.current.has(item.id)) { savedKeys.current.set(item.id, key); setDraft(current => current.id === item.id ? { ...current } : current); setSaveState('empty'); saving.current = false; return item; }
    startedDraftIds.current.add(item.id);
    setSaveState('saving');
    try {
      const stored = await persistInspection(item);
      savedKeys.current.set(item.id, key);
      if (stored) setDraft(current => current.id === item.id ? { ...current, cloudRevision: stored.cloudRevision, pendingManualSave: false, pendingSync: stored.pendingSync } : current);
      item = stored || item;
      rememberInspectionTexts(item);
      if (item.ownerId === activeIdRef.current) setInspections(items => (hasContent ? [item, ...items.filter(i => i.id !== item.id)] : items.filter(i => i.id !== item.id)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      if (!hasContent) startedDraftIds.current.delete(item.id);
      setSaveState(hasContent ? 'saved' : 'empty'); setStorageError(false);
      return item;
    } catch { setSaveState('error'); setStorageError(true); return; }
    finally { saving.current = false; }
  }, [canCreate]);

  useEffect(() => {
    if (!canCreate && view === 'editor') setView(canReceive ? 'received' : 'list');
    if (!canReceive && view === 'received') setView('list');
  }, [canCreate, canReceive, view]);

  useEffect(() => exit.setBeforeLeave(async () => {
    if (busy || photoBusy || openingRequest.current) throw new Error('Espera a que termine el envío o el archivo antes de cerrar la sesión.');
    if (hasPendingChanges() && !allowUnsavedExit.current) throw new Error(unsavedMessage);
  }), [exit.setBeforeLeave, busy, photoBusy, view, save, draft]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sidebarRef.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    function keydown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
      if (e.key === 'Tab') {
        const controls = sidebarRef.current?.querySelectorAll<HTMLElement>('button');
        if (!controls?.length) return;
        const first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', keydown);
    return () => { document.removeEventListener('keydown', keydown); document.body.style.overflow = overflow; previous?.focus({ preventScroll: true }); };
  }, [menuOpen]);

  const patch = <K extends keyof Inspection>(key: K, value: Inspection[K]) => {
    setDraft(d => ({ ...patchInspectionField(d, key, value), status: 'draft', updatedAt: new Date().toISOString() }));
    setErrors(e => { const next = { ...e }; delete next[key]; if (key === 'responsibles') Object.keys(next).filter(k => k.startsWith('person-')).forEach(k => delete next[k]); if (key === 'additionalInspectors' || key === 'registrationParticipants') Object.keys(next).filter(k => k.startsWith(key === 'additionalInspectors' ? 'inspector-' : 'registrant-')).forEach(k => delete next[k]); return next; });
  };
  const changeObservation = (observationId: string, changes: Partial<Observation>) => {
    setDraft(d => ({ ...d, observations: d.observations.map(o => o.id === observationId ? { ...o, ...changes } : o), status: 'draft', updatedAt: new Date().toISOString() }));
    setErrors(e => Object.fromEntries(Object.entries(e).filter(([key]) => !key.endsWith(observationId))));
  };
  const changeClosingDate = (observationId: string, date: string) => {
    setDraft(d => ({ ...setObservationClosingDate(d, observationId, date), status: 'draft', updatedAt: new Date().toISOString() }));
    setErrors(e => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith('date-'))));
  };
  const top = () => { pendingViewTop.current = true; window.scrollTo({ top: 0, behavior: 'instant' }); };
  const goToStep = (target: number, observationId?: string, addObservation = false) => {
    const stepDraft = target > 3 ? completeInspectionCause(draft) : draft;
    if (target > draft.step) {
      for (let i = 0; i < target; i++) {
        const found = validateStep(stepDraft, i);
        if (Object.keys(found).length) {
          setDraft(d => ({ ...d, step: i })); setErrors(found);
          const previousFocus = document.activeElement;
          setTimeout(() => { if (document.activeElement === previousFocus) contentRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, 80);
          setToast('Revisa los campos señalados para continuar.'); return;
        }
      }
    }
    pendingEditorScroll.current = { observationId, addObservation };
    if (stepDraft !== draft) patch('unfavorableCause', stepDraft.unfavorableCause);
    setErrors({}); patch('step', target);
  };
  const canNavigate = async () => {
    if (saving.current || busy || photoBusy || openingRequest.current) { setToast('Espera a que termine la operación en curso.'); return false; }
    if (navigationDecision.current) return false;
    if (draftDirty) return new Promise<boolean>(resolve => {
      navigationDecision.current = resolve;
      setModal(null); setMenuOpen(false); setToast(''); setNavigationError(''); setNavigationPending(true);
    });
    if (hasPendingChanges()) { setToast(unsavedMessage); return false; }
    return true;
  };
  const finishNavigation = (proceed: boolean) => {
    const resolve = navigationDecision.current;
    navigationDecision.current = null;
    setNavigationPending(false); setNavigationError('');
    resolve?.(proceed);
  };
  const resolveNavigation = async (choice: 'save' | 'discard') => {
    if (navigationBusy || saving.current) return;
    setNavigationBusy(true); setNavigationError('');
    try {
      if (choice === 'save') {
        if (!await save(draft)) { setNavigationError('No se pudo confirmar el guardado. Tus cambios siguen aquí. Reintenta Guardar o elige Descartar cambios.'); return; }
      } else {
        // A recovered failed save has no confirmed baseline in this tab. Read the
        // server before discarding its recovery copy; never delete a saved draft.
        const items = draft.pendingManualSave && cloud ? await loadCloudInspections(account.id, { includePending: false }) : inspections;
        if (cloud) await discardCloudPending(draft.id, account.id);
        const stored = items.find(item => item.id === draft.id && !item.pendingManualSave);
        const next = stored || newInspection(profile, inspectionTextsFor(account.id, items.filter(item => item.id !== draft.id)));
        savedKeys.current.set(next.id, inspectionEditKey(next));
        if (!stored) startedDraftIds.current.delete(draft.id);
        setDraft(next); setInspections(items.filter(item => item.ownerId === account.id && (item.id !== draft.id || !!stored)));
        setSaveState(stored ? 'saved' : 'empty'); setStorageError(false); setErrors({});
      }
      finishNavigation(true);
    } catch { setNavigationError('No pudimos recuperar la versión guardada. Tus cambios siguen aquí; vuelve a intentarlo.'); }
    finally { setNavigationBusy(false); }
  };
  const startNew = async () => {
    if (!canCreate) return;
    if (!await canNavigate()) return;
    const next = newInspection(profile, inspectionTextsFor(account.id, inspections));
    savedKeys.current.set(next.id, inspectionEditKey(next));
    setDraft(next); setSaveState('empty'); setErrors({}); setView('editor'); setMenuOpen(false); top();
  };
  const refreshInspections = async () => {
    const items = await loadInspections(cloud ? account.id : undefined);
    setInspections(items.filter(i => i.ownerId === account.id));
    setReceived(items.filter(i => isRecipient(i, account.id)));
  };
  useEffect(() => {
    if (!cloud || !loaded || busy || !['list', 'received'].includes(view)) return;
    let active = true, running = false, failures = 0, nextAttempt = 0;
    const refresh = async () => {
      if (running || document.visibilityState === 'hidden' || Date.now() < nextAttempt) return;
      running = true;
      try {
        const items = await loadInspections(account.id);
        failures = 0; nextAttempt = 0;
        if (active) { setInspections(items.filter(i => i.ownerId === account.id)); setReceived(items.filter(i => isRecipient(i, account.id))); }
      } catch {
        nextAttempt = Date.now() + Math.min(300000, 60000 * 2 ** failures); failures++;
        if (active) setToast('El servicio de datos no pudo actualizar la lista. Conservamos la última consulta; vuelve a abrirla en unos momentos.');
      }
      finally { running = false; }
    };
    const timer = window.setInterval(() => void refresh(), 20000);
    window.addEventListener('focus', refresh);
    window.addEventListener('berry-cloud-inspections-changed', refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('berry-cloud-inspections-changed', refresh); };
  }, [cloud?.actorId, loaded, view, busy, account.id]);
  const beginOpening = (label: string) => {
    if (openingRequest.current) return false;
    openingRequest.current = true;
    setOpening(label); setBusy(true); setMenuOpen(false); top();
    return true;
  };
  const finishOpening = () => { openingRequest.current = false; setOpening(''); setBusy(false); };
  const showList = async () => {
    if (!await canNavigate()) return;
    if (!beginOpening('Consultando tus inspecciones…')) return;
    try { await refreshInspections(); setView('list'); setMenuOpen(false); top(); } catch { setToast('No pudimos consultar tus inspecciones. Revisa tu conexión.'); }
    finally { finishOpening(); }
  };
  const showReceived = async () => {
    if (!canReceive) return;
    if (!await canNavigate()) return;
    if (!beginOpening('Consultando tus inspecciones asignadas…')) return;
    try { await refreshInspections(); setView('received'); setMenuOpen(false); top(); } catch { setToast('No pudimos consultar tus inspecciones asignadas. Revisa tu conexión.'); }
    finally { finishOpening(); }
  };
  const openFollowUp = async (item: Inspection, origin: 'list' | 'received') => {
    if (!beginOpening('Abriendo la inspección…')) return;
    try { const report = cloud && item.evidenceDeferred ? await loadCloudInspection(item, account.id) : item; if (activeIdRef.current !== account.id) return; setFollowUp(report); setFollowUpOrigin(origin); setView('followup'); setMenuOpen(false); top(); }
    catch (problem) { setToast(problem instanceof Error ? problem.message : 'No pudimos abrir el informe.'); }
    finally { finishOpening(); }
  };
  const resumeDraft = async (item: Inspection) => {
    if (!beginOpening('Abriendo el borrador…')) return;
    try { const report = cloud && item.evidenceDeferred ? await loadCloudInspection(item, account.id) : item; if (activeIdRef.current !== account.id) return; savedKeys.current.set(report.id, inspectionEditKey(report)); setSaveState(report.pendingManualSave ? 'error' : 'saved'); setDraft(report); setView('editor'); setErrors({}); top(); }
    catch (problem) { setToast(problem instanceof Error ? problem.message : 'No pudimos abrir el borrador.'); }
    finally { finishOpening(); }
  };
  const updateFollowUp = (item: Inspection) => {
    setFollowUp(item);
    setInspections(items => items.map(i => i.id === item.id ? item : i));
    setReceived(items => items.map(i => i.id === item.id ? item : i));
    if (draft.id === item.id) setDraft(item);
  };
  const sendInspection = async () => {
    if (busy) return;
    setLocalSendStage(0); setBusy(true);
    try {
      const saved = await save(draft);
      if (!saved) throw new Error('No se pudo confirmar el guardado. La inspección no se ha enviado.');
      setLocalSendStage(1);
      const sent = await deliverInspection(saved, account.id);
      setLocalSendStage(2);
      rememberInspectionTexts(sent);
      setDraft(sent); setModal(null); await refreshInspections(); openFollowUp(sent, 'list');
      setToast('Inspección disponible en la cuenta destinataria de este navegador. No se envió correo.');
    } catch (error) { setToast(error instanceof Error ? error.message : 'No se pudo enviar la inspección.'); }
    finally { setBusy(false); setLocalSendStage(null); }
  };
  const addPhotos = async (o: Observation, files: FileList | null) => {
    if (!files?.length) return;
    if (o.photos.length + files.length > 8) { setToast('Puedes añadir hasta 8 fotos por observación.'); return; }
    setPhotoBusy(o.id);
    try {
      const photos = await Promise.all(Array.from(files).map(preparePhoto));
      // Se combina con el estado actual para conservar las ediciones hechas mientras se procesan las fotos.
      setDraft(d => ({ ...d, observations: d.observations.map(item => item.id === o.id ? { ...item, photos: [...item.photos, ...photos].slice(0, 8) } : item), updatedAt: new Date().toISOString(), status: 'draft' }));
    } catch (e) { setToast(e instanceof Error ? e.message : 'No se pudo cargar la foto.'); }
    finally { setPhotoBusy(null); }
  };
  const download = async () => {
    if (busy) return false;
    for (const step of [0, 1, 3]) {
      const found = validateStep(draft, step);
      if (Object.keys(found).length) { setErrors(found); patch('step', step); setModal(null); setToast('Completa los datos pendientes antes de generar el informe.'); top(); return false; }
    }
    setBusy(true);
    try {
      // Show download feedback before workbook generation, including cached modules.
      await new Promise<void>(resolve => {
        const fallback = setTimeout(resolve, 80);
        requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(fallback); resolve(); }));
      });
      await exportExcel(draft);
      const ready: Inspection = { ...draft, status: 'ready', updatedAt: new Date().toISOString() };
      setDraft(ready); setToast('Borrador descargado. El número de registro definitivo se asignará al registrar el envío.');
      return true;
    } catch { setToast('No pudimos generar el Excel. Inténtalo de nuevo; tus datos se conservan.'); return false; }
    finally { setBusy(false); }
  };
  const saveProfile = () => {
    try {
      const organization = profileForm.management !== (account.management || '') || profileForm.area !== account.area || profileForm.jobTitle !== account.jobTitle ? profileOrganizationErrors(profileForm.management, profileForm.area, profileForm.jobTitle) : {};
      if (Object.keys(organization).length) throw new Error(Object.values(organization)[0]);
      const next = updateOwnProfile(account.id, profileForm.name, profileForm.area, profileForm.jobTitle, profileForm.management);
      setAccounts(next); setModal(null); setProfileError('');
      if (!draft.area && !draft.observations.length) setDraft(d => ({ ...d, inspector: profileForm.name.trim(), inspectorEmail: account.email, updatedAt: new Date().toISOString() }));
      setToast('Perfil actualizado. El correo corresponde a tu cuenta.');
    } catch (error) { setProfileError(error instanceof Error ? error.message : 'No pudimos guardar el perfil.'); }
  };
  const switchAccount = async (id: string) => {
    if (id === account.id) return;
    if (busy || photoBusy) { setToast('Espera a que termine de procesarse el archivo antes de cambiar de cuenta.'); return; }
    if (!await canNavigate()) return;
    try { selectTestAccount(id); setLoaded(false); setActiveId(id); setView('editor'); setMenuOpen(false); setProfileError(''); }
    catch (error) { setToast(error instanceof Error ? error.message : 'No se pudo cambiar la cuenta.'); }
  };
  const showAdmin = async () => { if (!isAdmin || !await canNavigate()) return; if (cloud) { onCloudAccess('admin'); return; } setView('admin'); setMenuOpen(false); top(); };
  const openCloudAccess = async (section: 'profile' | 'admin' = 'profile') => { if (await canNavigate()) onCloudAccess(section); };
  const pendingReceivedCount = received.filter(item => !inspectionClosed(item)).length;
  const visibleReceived = received.filter(item => matchesPriority(item, receivedFilter, limaToday()) && searchText(`${confirmedInspectionCode(item)} ${item.area} ${item.facility} ${item.inspector} ${responsibleAreas(item, accounts)}`).includes(searchText(receivedQuery)));
  const reviewCount = inspections.filter(needsReview).length;
  const dateRange = inspectionDateRange(dateFilter, inspectionListToday(), dateFrom, dateTo);
  const invalidDateRange = !!dateRange.from && !!dateRange.to && dateRange.from > dateRange.to;
  const matchingInspections = inspections.filter(item => !invalidDateRange && matchesInspectionDate(item.date, dateRange) && searchText(`${item.facility} ${item.area} ${responsibleAreas(item, accounts)} ${item.responsibles.map(person => `${person.name} ${person.email}`).join(' ')}`).includes(searchText(query)));
  const visibleInspections = matchingInspections.filter(item => filter === 'all' ? inspectionState(item) !== 'closed' : inspectionState(item) === filter);
  const listCounts = { all: 0, draft: 0, pending: 0, review: 0, closed: 0 };
  for (const item of matchingInspections) listCounts[inspectionState(item)]++;
  listCounts.all = matchingInspections.length - listCounts.closed;
  const inboxIcons = { pending: Inbox, overdue: CalendarX2, soon: Clock3, review: Send, closed: FileCheck2 };
  const listStates = [
    { value: 'all', label: 'Inspecciones abiertas', icon: <ClipboardList size={22}/> },
    { value: 'draft', label: 'Borradores', icon: <Pencil size={22}/> },
    { value: 'pending', label: 'En espera de respuesta', icon: <ClipboardCheck size={22}/> },
    { value: 'review', label: 'Buzón de entrada', icon: <Inbox size={22}/> },
    { value: 'closed', label: 'Cerradas', icon: <FileCheck2 size={22}/> },
  ] as const;

  const counts = { alta: draft.observations.filter(o => o.severity === 'alta').length, media: draft.observations.filter(o => o.severity === 'media').length, baja: draft.observations.filter(o => o.severity === 'baja').length };
  const following = view === 'followup' && followUp;
  const breadcrumbSection = following ? followUpOrigin === 'received' ? inspectionClosed(following) ? 'Cerradas' : needsReview(following) ? 'Correcciones Enviadas' : 'Bandeja de Entrada' : inspectionClosed(following) ? 'Inspecciones cerradas' : needsReview(following) ? 'Buzón de entrada' : 'En espera de respuesta' : view === 'editor' ? 'Nueva inspección' : view === 'admin' ? 'Administración' : view === 'documents' ? 'Yo Seguro' : view === 'received' ? 'Buzón de Inspecciones' : 'Mis inspecciones';


  return <AccountDirectory.Provider value={cloud ? accounts : undefined}><div className="app-shell" spellCheck={false}>
    <a className="skip-link" href="#main-content">Ir al contenido</a>
    <KineticSidebar ref={sidebarRef} open={menuOpen} mobile={isMobile} onClose={() => setMenuOpen(false)}>
      <div className="sidebar-brand"><Brand /><button className="mobile-close icon-button" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)}><X size={20} /></button></div>
      <button className="user-card" onClick={() => { setProfileForm(profile); setProfileError(''); setModal('profile'); setMenuOpen(false); }} aria-label="Editar mi perfil"><Avatar className="avatar" name={profile.name} userId={account.id} path={account.avatarPath} revision={account.avatarRevision}/><span className="user-details"><strong title={profile.name}>{profile.name}</strong>{account.jobTitle && <span className="user-job-title" title={organizationLabel(account.jobTitle)}>{organizationLabel(account.jobTitle)}</span>}</span><MoreHorizontal size={18} /></button>
      <div className="sidebar-divider" />
      <div className="nav-caption">ESPACIO DE TRABAJO</div>
      <nav className="sidebar-nav">
        {canCreate && <button aria-current={view === 'editor' ? 'page' : undefined} className={view === 'editor' ? 'active' : ''} onClick={() => { if (view !== 'editor') void startNew(); else setMenuOpen(false); }}><ClipboardCheck size={19} /><span className="kinetic-link-label"><span>Nueva inspección</span></span><Plus size={15} /></button>}
        <button aria-label="Mis inspecciones" aria-current={view === 'list' || following && followUpOrigin === 'list' ? 'page' : undefined} className={view === 'list' || following && followUpOrigin === 'list' ? 'active' : ''} onClick={() => void showList()}><LayoutGrid size={19} /><span className="kinetic-link-label"><span>Mis inspecciones</span></span>{reviewCount > 0 && <span className="nav-count">{reviewCount}</span>}</button>
        {canReceive && <button aria-label="Buzón de Inspecciones" aria-current={view === 'received' || following && followUpOrigin === 'received' ? 'page' : undefined} className={view === 'received' || following && followUpOrigin === 'received' ? 'active' : ''} onClick={() => void showReceived()}><Mail size={19}/><span className="kinetic-link-label"><span>Buzón de Inspecciones</span></span>{pendingReceivedCount > 0 && <span className="nav-count">{pendingReceivedCount}</span>}</button>}
        {cloud && <button aria-current={view === 'documents' ? 'page' : undefined} className={view === 'documents' ? 'active' : ''} onClick={() => { if(view === 'documents'){setMenuOpen(false);return;} void (async()=>{if(await canNavigate()){setView('documents');setMenuOpen(false);top();}})(); }}><FileText size={19}/><span className="kinetic-link-label"><span>Yo Seguro</span></span></button>}
        {isAdmin && <button aria-current={view === 'admin' ? 'page' : undefined} className={view === 'admin' ? 'active' : ''} onClick={() => void showAdmin()}><Settings2 size={19}/><span className="kinetic-link-label"><span>Administración</span></span></button>}
      </nav>
      <div className="sidebar-bottom"><div className="prevention-card liquid-glass-card"><LiquidGlassSurface tone="forest"/><div className="prevention-art"><ShieldCheck size={32} strokeWidth={1.4} /><span /><span /></div><h3>La prevención<br />empieza contigo.</h3><p>Cada observación es una oportunidad para cuidar a tu equipo.</p><div className="small-line" /></div><button className="help-button" onClick={() => { setModal('help'); setMenuOpen(false); }}><HelpCircle size={18} /><span>¿Necesitas una mano?</span><ArrowUpRight size={15} /></button><div className="sidebar-footer"><span className="online-dot" />Tu espacio de seguridad<span>v0.1</span></div></div>
    </KineticSidebar>

    <div className="workspace">
      <header className="topbar"><div className="topbar-left"><button className="menu-toggle icon-button" aria-label="Abrir menú" aria-controls="berry-workspace-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}><Menu size={23} /></button><nav className="breadcrumbs" aria-label="Ruta de navegación"><ol><li className="breadcrumb-parent"><span>Espacio de trabajo</span><ChevronRight className="breadcrumb-separator" size={14} aria-hidden="true"/></li>{following && <li><button type="button" className="breadcrumb-link" aria-label={followUpOrigin === 'received' ? 'Volver a Buzón de Inspecciones' : 'Volver a Mis inspecciones'} onClick={() => void (followUpOrigin === 'received' ? showReceived() : showList())}>{followUpOrigin === 'received' ? 'Buzón de Inspecciones' : 'Mis inspecciones'}</button><ChevronRight className="breadcrumb-separator" size={14} aria-hidden="true"/></li>}<li><span className="breadcrumb-current" aria-current="page">{breadcrumbSection}</span></li></ol></nav></div><div className="topbar-right">{!cloud && <span className="demo-badge header-demo-badge">Modo de prueba</span>}<span data-save-phase={view === 'followup' || view === 'documents' ? 'idle' : saveState === 'saving' ? 'pending' : saveState === 'error' ? 'error' : saveState === 'saved' && !draftDirty ? 'success' : 'idle'} className={`save-status ${saveState === 'error' ? 'save-error' : ''}`} aria-live="polite">{view === 'documents' ? <LockKeyhole size={15}/> : view === 'followup' ? <Info size={15}/> : saveState === 'empty' ? <Pencil size={15}/> : saveState === 'saving' ? <LoaderCircle className="spin" size={15} /> : saveState === 'error' ? <Info size={15} /> : <CircleCheck size={16} />}<span>{view === 'documents' ? 'Archivos privados' : view === 'followup' ? 'Guarda cada avance' : draftDirty && saveState !== 'saving' ? 'Cambios sin guardar' : saveState === 'empty' ? 'Sin iniciar' : saveState === 'saving' ? 'Guardando…' : saveState === 'error' || draftDirty ? 'Cambios sin guardar' : cloud ? draft.pendingSync ? 'Guardado en este dispositivo' : 'Guardado en tu cuenta' : 'Guardado en este navegador'}</span></span>{cloud && <button type="button" className="text-button" onClick={exit.request}>Cerrar sesión</button>}<div className="topbar-separator" /><HortifrutLogo/></div></header>{cloud && <OfflineStatus actor={account.id}/>}

      <main id="main-content" className="main-content" ref={contentRef}>
        {storageError && view === 'editor' && <div className="notice notice-error" role="alert"><Info size={19} /><div><strong>No se pudo confirmar el guardado del borrador.</strong><p>{cloud ? 'Revisa tu conexión. Si lo editaste en otro dispositivo, abre la versión guardada antes de continuar.' : 'Comprueba el espacio y los permisos del navegador. Mantén esta pestaña abierta para conservar los datos.'}</p></div><button className="text-button" disabled={saveState === 'saving' || !!photoBusy} onClick={() => void save(draft)}>Guardar</button>{cloud && <button className="text-button" onClick={() => setModal('reload')}>Abrir versión guardada</button>}</div>}
        {!loaded && cloud ? <AccessLoadingState onCancel={exit.leave}/> : opening || !loaded && ['editor', 'list', 'received'].includes(view) ? <LoadingState label={opening || 'Consultando tus inspecciones…'} layout={opening.startsWith('Abriendo') || !opening && view === 'editor' ? 'editor' : 'inspections'}/> : view === 'documents' && cloud ? <SafetyDocuments key={account.id} actor={account.id} account={account} admin={isAdmin} onBusyChange={setBusy}/> : view === 'followup' && followUp ? <FollowUp inspection={followUp} actor={account} showCorrectionAuthor={followUpOrigin !== 'received'} onChange={updateFollowUp} onBusyChange={setBusy} onBack={() => void (followUpOrigin === 'received' ? showReceived() : showList())}/> : view === 'received' ? <>
          <WorkspacePageHeader title="Buzón de Inspecciones" stepsInDescription eyebrow="INSPECCIONES ASIGNADAS A TI" icon={<Mail/>} stepsLabel="Qué puedes hacer en tu buzón" steps={['Consulta tus informes','Registra acciones correctivas','Adjunta evidencias','Envía tus levantamientos']}/>
          {!cloud && <div className="notice"><Info size={18}/><p>Prueba local: los informes aparecen al cambiar entre cuentas en este navegador. El estado del correo se consulta en cada informe. La sincronización de levantamientos entre dispositivos sigue pendiente.</p></div>}
          <WorkspaceStateFilters className="received-filters" label="Estado de los informes a mi cargo" value={receivedFilter} onChange={setReceivedFilter} options={inboxPriorities.map(({value,label})=>{const Icon=inboxIcons[value];return {value,label,icon:<Icon aria-hidden="true"/>,count:received.filter(item=>matchesPriority(item,value)).length};})}/>
          <p className="inbox-filter-hint" role="status">{inboxPriorityHint[receivedFilter]}</p>
          <div className="list-card inspection-list liquid-glass-card workspace-collection"><LiquidGlassSurface/><div className="list-toolbar received-search-toolbar"><div className="search-box"><Search size={18} aria-hidden="true"/><input aria-label="Buscar en Buzón de Inspecciones" placeholder="Buscar por número de registro, área o inspector" value={receivedQuery} onChange={event => setReceivedQuery(event.target.value)}/></div><button type="button" className="text-button" disabled={!receivedQuery} onClick={() => setReceivedQuery('')}>Limpiar búsqueda</button></div>{visibleReceived.length === 0 ? <div className="empty-list"><ContainerScroll titleComponent={<><h3>{receivedQuery.trim() ? 'No encontramos inspecciones' : received.length === 0 ? 'No tienes informes a tu cargo' : receivedFilter === 'pending' ? 'Tu Bandeja de Entrada está al día' : receivedFilter === 'closed' ? 'No tienes inspecciones cerradas' : 'No hay inspecciones con esta prioridad'}</h3><p>{receivedQuery.trim() ? 'Prueba con otro número de registro, área o inspector.' : receivedFilter === 'closed' ? 'Las inspecciones con todos sus hallazgos ejecutados aparecerán aquí.' : 'Los informes pendientes asignados a tu cuenta aparecerán aquí.'}</p></>}> <Mail size={32}/></ContainerScroll></div> : visibleReceived.map(item => <div className="inspection-list-row" data-inspection-state={inspectionClosed(item)?'closed':needsReview(item)?'review':'pending'} key={item.id}><div className="list-building"><ClipboardCheck size={23}/></div><div className="inspection-list-info"><strong>{inspectionLocationLabel(item)}</strong><span>{item.inspector} · {formatDate(item.date)}</span><small>{item.observations.length} {item.observations.length===1?'observación':'observaciones'}</small><span className="registration-list-code">{confirmedInspectionCode(item)?`Número de registro: ${confirmedInspectionCode(item)}`:'Número de registro: pendiente de envío'}</span></div><span className="list-status">{inboxWorkflowLabel(item)}</span><button className="button button-outline" onClick={() => openFollowUp(item, 'received')}>Revisar inspección<ArrowRight size={15}/></button></div>)}</div>
        </> : view === 'editor' && !loaded ? <LoadingState label="Abriendo tus inspecciones…" layout="editor"/> : view === 'editor' ? <div className="inspection-editor">
          <div className="page-heading"><div><div className="eyebrow inspection-start" ref={editorStartRef}><span />SEGURIDAD INDUSTRIAL Y GESTIÓN MEDIO AMBIENTAL</div><div className="title-row"><h1>Nueva inspección</h1><span className="draft-badge"><span />Borrador</span></div><p>{stepDescriptions[draft.step][0]}</p></div><SaveButton className="button button-outline save-exit" phase={saveState === 'saving' ? 'pending' : saveState === 'error' ? 'error' : saveState === 'saved' && !draftDirty ? 'success' : 'idle'} disabled={!loaded || saveState === 'saving' || busy || !!photoBusy} onClick={() => void save(draft)}/></div>
          {draftDirty && <p className="inspection-unsaved-notice" role="status"><span><strong>Tienes cambios pendientes.</strong> Pulsa <strong>Guardar</strong> para conservarlos antes de salir.</span></p>}
          <Stepper step={draft.step} names={stepNames} onStep={goToStep} />
          <div className="content-layout"><div className="form-column">
            <div className="form-card liquid-glass-card" data-motion-key={draft.step}><LiquidGlassSurface/>
              <div className="form-card-heading"><div><span className="card-eyebrow">PASO {String(draft.step + 1).padStart(2, '0')} DE 05</span><div className="form-heading-title-row"><h2>{['INFORMACIÓN GENERAL', 'RESULTADO DE LA INSPECCIÓN', 'RESUMEN DE OBSERVACIONES', 'CIERRE DE LA INSPECCIÓN', 'REVISIÓN FINAL'][draft.step]}</h2>{draft.step === 0 && <InspectionCodeBadge draft={draft} preview={cloud ? registrationPreview : undefined}/>}</div><p>{stepDescriptions[draft.step][1]}</p></div>{draft.step !== 0 && <span className="heading-icon">{draft.step === 1 ? <Camera size={25} /> : draft.step === 4 ? <FileCheck2 size={25} /> : <FileText size={25} />}</span>}</div>

              {draft.step === 0 && <GeneralSection draft={draft} errors={errors} patch={patch} />}

              {draft.step === 1 && <div className="form-body observation-body">
                <div className="observation-intro"><span className="subtle-label">{draft.observations.length} {draft.observations.length === 1 ? 'observación registrada' : 'observaciones registradas'}</span></div>
                {draft.observations.map((o, i) => <section key={o.id} className="observation-card" ref={element => { if (element) observationRefs.current.set(o.id, element); else observationRefs.current.delete(o.id); }}><div className="observation-heading"><span className="observation-index">{String(i + 1).padStart(2, '0')}</span><h3>Observación {i + 1}</h3><Badge severity={o.severity} /><button className="icon-button delete-button" aria-label={`Eliminar observación ${i + 1}`} onClick={() => { patch('observations', draft.observations.filter(item => item.id !== o.id)); }}><Trash2 size={17} /></button></div>
                  <div className="observation-layout"><div className="observation-texts"><Field label="Descripción" required error={errors[`description-${o.id}`]}>{props => <textarea {...props} spellCheck lang="es-PE" rows={3} maxLength={5000} placeholder="Describe la condición o el acto identificado. Sé concreto: qué sucede y dónde." value={o.description} onChange={e => changeObservation(o.id, { description: e.target.value })} />}</Field>
                  <Field label="Acción a tomar" required error={errors[`action-${o.id}`]}>{props => <textarea {...props} spellCheck lang="es-PE" rows={2} maxLength={5000} placeholder="¿Qué acción se debe realizar para corregirlo?" value={o.correctiveAction} onChange={e => changeObservation(o.id, { correctiveAction: e.target.value })} />}</Field>
                  </div><div className="observation-details"><fieldset className="field"><legend>Nivel de riesgo<span className="required">*</span></legend><div className="severity-options">{(['baja', 'media', 'alta'] as const).map(s => <button type="button" key={s} aria-pressed={o.severity === s} className={`severity-choice severity-${s} ${o.severity === s ? 'chosen' : ''}`} onClick={() => changeObservation(o.id, { severity: s })}><span />{s === 'alta' ? 'Alta' : s === 'media' ? 'Media' : 'Baja'}{o.severity === s && <Check size={12} />}</button>)}</div></fieldset><Field label="Fecha de Cierre" required error={errors[`date-${o.id}`]}>{props => <DatePicker {...props} value={o.dueDate} onChange={date => changeClosingDate(o.id, date)} />}</Field>
                  <div className="evidence-label"><span>Evidencia fotográfica</span><span>{o.photos.length} / 8</span></div>
                  <div className="photos-grid">{o.photos.map((photo, pi) => <div className="photo-thumb" key={photo.id}><button className="photo-preview" aria-label={`Ver foto ${pi + 1} de observación ${i + 1}`} onClick={() => setPreviewPhoto(photo)}><img src={photo.data} alt={`Evidencia ${pi + 1}: ${photo.name}`} /></button><button className="photo-remove" aria-label={`Eliminar foto ${pi + 1} de observación ${i + 1}`} onClick={() => changeObservation(o.id, { photos: o.photos.filter(p => p.id !== photo.id) })}><X size={13} /></button></div>)}{o.photos.length < 8 && <label className={`upload-zone ${o.photos.length ? 'upload-small' : ''} ${photoBusy === o.id ? 'upload-busy' : ''}`}>{photoBusy === o.id ? <LoaderCircle className="spin" size={24} /> : <ImagePlus size={24} />}<strong>{photoBusy === o.id ? 'Procesando fotos…' : 'Añadir fotos'}</strong>{!o.photos.length && <span>Desde tu cámara o galería · JPG, PNG o WebP, hasta 15 MB</span>}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={photoBusy !== null} aria-label={`Añadir fotos a observación ${i + 1}`} onChange={e => { void addPhotos(o, e.target.files); e.target.value = ''; }} /></label>}</div>
                  </div></div>
                </section>)}
                {!draft.observations.length && <div className="empty-observations"><ContainerScroll titleComponent={<><h3>Cada detalle cuenta</h3><p>Añade tu primer hallazgo y acompáñalo con fotos.</p></>}><Camera size={30} strokeWidth={1.5}/></ContainerScroll></div>}
                <button ref={addObservationRef} className="add-observation" onClick={() => { const observation = newObservation(draft.defaultClosingDate); pendingEditorScroll.current = { observationId: observation.id }; patch('observations', [...draft.observations, observation]); }}><Plus size={18} />Añadir observación</button>
                {errors.observations && <div className="error-message" role="alert">{errors.observations}</div>}
              </div>}

              {draft.step === 2 && <div className="form-body summary-body"><div className="summary-stats"><div><strong>{draft.observations.length.toString().padStart(2, '0')}</strong><span>Observaciones</span></div>{(['alta', 'media', 'baja'] as const).map(s => <div key={s}><strong className={`count-${s}`}>{counts[s].toString().padStart(2, '0')}</strong><Badge severity={s} /></div>)}</div>
                {!draft.observations.length ? <div className="success-note"><CircleCheck size={22} /><div><strong>Sin observaciones registradas</strong><p>Añade una observación para continuar con el informe.</p></div></div> : <ObservationSummary observations={draft.observations} onEdit={id => goToStep(1, id)} onPreview={setPreviewPhoto}/>}
                <button className="button button-outline full-width" onClick={() => goToStep(1, undefined, true)}><Plus size={17} />{draft.observations.length ? 'Añadir o editar observaciones' : 'Añadir una observación'}</button>
              </div>}

              {draft.step === 3 && <ClosingSection draft={draft} errors={errors} patch={patch} onRegistrationChange={(id, data) => changeRegistrationDetails(draft.id, id, data)}/>}

              {draft.step === 4 && <div className="form-body final-body">
                <div className="final-section"><div className="final-section-heading"><h3><Building2 size={18} />Datos de la inspección</h3><button className="text-button" onClick={() => goToStep(0)}><Pencil size={14} />Editar</button></div><dl className="details-grid"><div><dt>Empresa</dt><dd>{EMPLOYER.name}</dd></div><div><dt>RUC</dt><dd>{EMPLOYER.ruc}</dd></div><div><dt>Número de registro</dt><dd>{confirmedInspectionCode(draft) || prospectiveCode} · {confirmedInspectionCode(draft) ? 'Registrado' : 'Tentativo'}</dd></div><div><dt>Área e instalación inspeccionada</dt><dd>{inspectionLocationLabel(draft)}</dd></div><div><dt>Tipo</dt><dd>{draft.type || 'Por definir'}{draft.type === 'Otro' ? `: ${draft.otherType}` : ''}</dd></div><div><dt>Fecha y hora</dt><dd>{formatDate(draft.date)} · {formatInspectionTime(draft.inspectionTime, draft.inspectionPeriod)}</dd></div><div className="detail-full"><dt>Objetivo</dt><dd>{draft.objective}</dd></div></dl></div>
                <div className="final-section"><div className="final-section-heading"><h3><ClipboardCheck size={18} />Observaciones registradas</h3><button className="text-button" onClick={() => goToStep(2)}>Ver detalle<ArrowRight size={14} /></button></div><div className="final-counts"><strong>{draft.observations.length} en total</strong>{(['alta', 'media', 'baja'] as const).map(s => <span key={s}><Badge severity={s} />{counts[s]}</span>)}</div></div>
                <div className="final-section"><div className="final-section-heading"><h3><FileText size={18} />Cierre</h3><button className="text-button" onClick={() => goToStep(3)}><Pencil size={14} />Editar</button></div><div className="closing-text"><span>Descripción de la Causa ante Resultados Desfavorables de la Inspección</span><p>{draft.unfavorableCause || 'Sin indicar'}</p><span>Conclusiones y Recomendaciones</span><p>{closingRemarksOf(draft)}</p><span>RESPONSABLE DEL REGISTRO</span></div><div className="inspection-team">{registrationPeople(draft).map(person => <div className="inspector-signature" key={person.id}><Avatar className="avatar avatar-small" name={person.name} userId={person.id} email={person.email}/><div><strong>{person.name}</strong><div className="registration-review-meta">{draft.registrationDetails?.[person.id]?.jobTitle && <span>{organizationLabel(draft.registrationDetails[person.id].jobTitle)}</span>}<time dateTime={registrationDate(draft, person.id)}>{formatDate(registrationDate(draft, person.id))}</time></div>{draft.registrationDetails?.[person.id]?.signature && <img className="registration-review-signature" src={draft.registrationDetails[person.id].signature!.data} alt={`Firma de ${person.name}`}/>}</div></div>)}</div></div>
                <div className="final-section"><div className="final-section-heading"><h3><Mail size={18} /><span>Responsables del Área Inspeccionada<span className="required" aria-hidden="true">*</span></span></h3><button className="text-button" onClick={() => goToStep(0)}><Pencil size={14} />Editar</button></div><div className="recipient-guidance"><p>El informe llegará a sus correos y al Buzón de Inspecciones.</p></div><div className="recipient-list">{draft.responsibles.map(r => <div key={r.id}><Avatar className="avatar avatar-small" name={r.name} userId={r.personId} email={r.email}/><span><strong>{r.name}</strong><small>{r.email}</small></span></div>)}</div></div>
                <div className="final-inspection-actions"><div className="final-inspection-buttons"><ExcelDownloadButton key={draft.id} disabled={busy || sendOpening} onDownload={download}/><InspectionSendButton key={`send-${draft.id}`} disabled={busy || saveState === 'saving' || !!photoBusy} onOpen={() => setModal('send')} onPendingChange={setSendOpening}/></div></div>{!cloud && <div className="inline-note"><Info size={15} /><span>Puedes enviar la inspección a las cuentas destinatarias de este navegador. El estado del correo se consulta en cada informe. La sincronización de levantamientos entre dispositivos sigue pendiente.</span></div>}
              </div>}

              <div className="form-footer"><span><span className="required">*</span> Campos obligatorios</span></div>
            </div>
            <div className={`wizard-actions${draft.step === 4 ? ' wizard-actions-final' : ''}`}><button className="button button-back" disabled={draft.step === 0} onClick={() => goToStep(draft.step - 1)}><ArrowLeft size={17} />Anterior</button><span className="step-counter">Paso {draft.step + 1} de 5</span>{draft.step < 4 ? <button className="button button-primary next-button" disabled={!!photoBusy || !loaded} onClick={() => goToStep(draft.step + 1)}>Continuar<ArrowRight size={17} /></button> : null}</div>
          </div>

          <aside className="context-column"><div className="context-card liquid-glass-card"><LiquidGlassSurface tone="forest" waterEffect/><div className="context-top"><span className="context-leaf"><Leaf size={21} strokeWidth={1.7} /></span><span>MENOS TRÁMITES, MÁS PREVENCIÓN</span></div><h3>Un espacio seguro<br />se construye<br /><span>paso a paso.</span></h3><p>Registra lo importante.<br />Nosotros te ayudamos a ordenarlo.</p><ContainerScroll variant="illustration"><div className="context-illustration" aria-hidden="true"><div className="illustration-orbit orbit-1" /><div className="illustration-orbit orbit-2" /><div className="illustration-paper"><span /><span /><span /><span /><div><Check size={20} /></div></div><div className="illustration-shield"><ShieldCheck size={37} strokeWidth={1.4} /></div><span className="illustration-star star-1">✦</span><span className="illustration-star star-2">✦</span></div></ContainerScroll></div>
            <div className="registration-card liquid-glass-card"><LiquidGlassSurface/><div className="registration-title"><h3>Tu inspección</h3><span className="live-dot" /></div><dl><div><dt>Área e instalación inspeccionada</dt><dd>{inspectionLocationLabel(draft) || 'Por definir'}</dd></div><div><dt>Tipo</dt><dd>{draft.type || 'Por definir'}{draft.type === 'Otro' ? `: ${draft.otherType}` : ''}</dd></div><div><dt>Responsables</dt><dd>{draft.responsibles.filter(r => r.name.trim() && emailValid(r.email)).length} asignados</dd></div><div><dt>Observaciones</dt><dd>{draft.observations.length} registradas</dd></div></dl><div className="registration-progress"><span>Progreso del registro<strong>{(draft.step + 1) * 20}%</strong></span><div><span style={{ width: `${(draft.step + 1) * 20}%` }} /></div></div></div>
            <div className="tip-card"><span className="tip-icon"><Sparkles size={18} /></span><div><h4>Un detalle que hace la diferencia</h4><p>{draft.step === 0 ? 'Un objetivo claro te ayudará a enfocar la inspección y obtener mejores resultados.' : draft.step === 1 ? 'Fotografía el contexto y el detalle del hallazgo. Una buena evidencia facilita la corrección.' : draft.step === 3 ? 'Las recomendaciones concretas ayudan a que cada hallazgo se convierta en una mejora.' : 'Revisa que las fechas y las medidas correctivas sean claras para los responsables.'}</p></div></div>
          </aside></div>
          <footer className="page-footer"><span>Hecho para cuidar a las personas.</span><span>Berry Safety Workspace<ShieldCheck size={13} /></span></footer>
        </div> : view === 'admin' ? <Administration actor={account} onCloudAccess={() => void openCloudAccess('admin')}/> : !loaded ? <LoadingState label="Consultando tus inspecciones…"/> : <>
          <WorkspacePageHeader title="Mis inspecciones" stepsInDescription eyebrow="INSPECCIONES CREADAS POR TI" icon={<ClipboardList/>} stepsLabel="Qué puedes hacer en tus inspecciones" steps={['Registra inspecciones','Consulta tus borradores','Revisa correcciones','Valida el cierre']} actions={canCreate&&<button className="button button-primary" onClick={()=>void startNew()}><Plus size={17}/>Nueva inspección</button>}/>
          <WorkspaceStateFilters className="list-stats inspection-list-stats" label="Filtrar inspecciones por estado" announceCounts value={filter} onChange={setFilter} options={listStates.map(state=>({...state,count:listCounts[state.value]}))}/>
          <div className="list-card liquid-glass-card workspace-collection"><LiquidGlassSurface/><div className="list-toolbar inspection-list-toolbar"><div className="search-box"><Search size={18} aria-hidden="true"/><input aria-label="Buscar inspecciones" placeholder="Buscar por instalación, por área, responsable" value={query} onChange={e => setQuery(e.target.value)} /></div><div className="inspection-date-filter"><CalendarDays size={18} aria-hidden="true"/><Select aria-label="Filtrar por fecha de inspección" value={dateFilter} onChange={value => setDateFilter(value as InspectionDateFilter)} options={[{value:'all',label:'Todas las fechas'},{value:'today',label:'Hoy'},{value:'week',label:'Esta semana'},{value:'month',label:'Este mes'},{value:'last30',label:'Últimos 30 días'},{value:'custom',label:'Rango de fechas'}]}/></div><button type="button" className="text-button clear-inspection-filters" disabled={!query && filter === 'all' && dateFilter === 'all'} onClick={() => { setFilter('all'); setDateFilter('all'); setDateFrom(''); setDateTo(''); setQuery(''); }}>Limpiar filtros</button></div>
          {dateFilter === 'custom' && <div className="inspection-date-range"><Field label="Desde">{props => <DatePicker {...props} value={dateFrom} onChange={date => setDateFrom(date)}/>}</Field><Field label="Hasta">{props => <DatePicker {...props} value={dateTo} onChange={date => setDateTo(date)}/>}</Field><p className={invalidDateRange ? 'error-message' : 'field-hint'} role={invalidDateRange ? 'alert' : undefined}>{invalidDateRange ? 'La fecha inicial debe ser anterior o igual a la fecha final.' : 'Se utiliza la fecha en que se realizó la inspección.'}</p></div>}

          <div className="inspection-list inspection-list--owned">{visibleInspections.map(item => {
            const state = inspectionState(item);
            const title = inspectionLocationLabel(item) || item.facility || 'Inspección sin título';
            const code = confirmedInspectionCode(item);
            return <article className="inspection-list-row" data-inspection-state={state} key={item.id}>
              <div className="inspection-card-top">
                <span className={`list-status ${state === 'closed' || item.status === 'ready' ? 'status-ready' : ''}`}>{workflowLabel(item)}</span>
                <span className="registration-list-code">{code ? `Número de registro: ${code}` : 'Número de registro: pendiente de envío'}</span>
              </div>
              <div className="inspection-list-info">
                <h3 className="list-inspected-area">{title}</h3>
                <dl className="inspection-card-people">
                  <div><dt>Responsables</dt><dd className="list-responsibles">{item.responsibles.map(person => person.name.trim()).filter(Boolean).join(', ') || 'Responsable sin asignar'}</dd></div>
                  <div><dt>Área del responsable</dt><dd className="list-responsible-areas">{responsibleAreas(item, accounts) || 'Área del responsable sin registrar'}</dd></div>
                </dl>
              </div>
              <div className="inspection-card-footer">
                <small><CalendarDays size={15} aria-hidden="true"/>{formatDate(item.date)} · {formatInspectionTime(item.inspectionTime, item.inspectionPeriod) || 'Hora sin registrar'} · {item.observations.length} {item.observations.length === 1 ? 'observación' : 'observaciones'}</small>
                <div className="inspection-card-actions">
                  <button className="button button-outline" disabled={!canCreate && !item.delivery} onClick={() => { if (item.delivery) { openFollowUp(item, 'list'); return; } void resumeDraft(item); }}>{item.delivery ? 'Revisar informe' : item.status === 'ready' ? 'Ver informe' : 'Continuar'}<ArrowRight size={15} aria-hidden="true"/></button>
                  {canCreate && !item.delivery && <button className="icon-button delete-button" aria-label={`Eliminar inspección ${title}`} onClick={() => setDeleteTarget(item)}><Trash2 size={17} aria-hidden="true"/></button>}
                </div>
              </div>
            </article>;
          })}</div>
          {visibleInspections.length === 0 && <div className="empty-list"><ContainerScroll titleComponent={<><h3>No encontramos inspecciones</h3><p>{canCreate ? 'Prueba con otra búsqueda o crea una nueva inspección.' : 'Prueba con otra búsqueda o consulta tus accesos con el administrador.'}</p></>}> <Search size={32} /></ContainerScroll></div>}</div>
        </>}
      </main>
    </div>

    {navigationPending && <Modal title="¿Qué quieres hacer con los cambios?" onClose={() => { if (!navigationBusy) finishNavigation(false); }}><p className="modal-description">Hay información sin guardar. Puedes guardarla y salir o descartar los cambios. Si los descartas, solo se conservará la información guardada anteriormente.</p><p className="modal-description">Una inspección nueva sin guardar no se conservará como borrador.</p>{navigationError && <p className="error-message" role="alert">{navigationError}</p>}<div className="modal-actions"><button type="button" className="button button-outline" disabled={navigationBusy} onClick={() => finishNavigation(false)}>Seguir editando</button><button type="button" className="button button-danger" disabled={navigationBusy} onClick={() => void resolveNavigation('discard')}>Descartar cambios</button><button type="button" className="button button-primary" disabled={navigationBusy} onClick={() => void resolveNavigation('save')}>{navigationBusy && <LoaderCircle className="spin" size={16}/>}Guardar y salir</button></div></Modal>}
    {toast && <div className="toast" role="status"><Info size={18} /><span>{toast}</span><button aria-label="Cerrar aviso" onClick={() => setToast('')}><X size={16} /></button></div>}
    {modal === 'reload' && cloud && <Modal title="¿Abrir la versión guardada?" onClose={() => !busy && setModal(null)}><p className="modal-description">Los cambios de esta pestaña que no se hayan sincronizado se sustituirán por la versión guardada en tu cuenta.</p><div className="modal-actions"><button className="button button-outline" disabled={busy} onClick={() => setModal(null)}>Seguir editando</button><button className="button button-primary" disabled={busy} onClick={async () => { setBusy(true); try { await discardCloudPending(draft.id, account.id); const items = await loadInspections(account.id); const item = items.find(i => i.id === draft.id); if (item) savedKeys.current.set(item.id, inspectionEditKey(item)); const next = item || newInspection(profile); savedKeys.current.set(next.id, inspectionEditKey(next)); setDraft(next); setSaveState(next.pendingManualSave ? 'error' : 'saved'); setInspections(items.filter(i => i.ownerId === account.id)); setStorageError(false); setModal(null); if (item?.delivery) openFollowUp(item, 'list'); } catch { setToast('No pudimos consultar la versión guardada. Conserva esta pestaña y revisa tu conexión.'); } finally { setBusy(false); } }}>Abrir versión guardada</button></div></Modal>}
    {modal === 'help' && <Modal title="Una inspección, paso a paso" onClose={() => setModal(null)}><p className="modal-description">Lo importante es lo que observas. Berry te ayuda a darle forma.</p><ol className="help-steps">{['Define la empresa, la instalación, el objetivo y los responsables.', 'Añade tus observaciones, fotos y medidas correctivas. Selecciona el nivel de riesgo y la Fecha de Cierre. La primera fecha se aplica a todas; después puedes ajustarlas por separado.', 'Revisa el resumen de los hallazgos.', 'Completa las conclusiones, recomendaciones y los datos del inspector.', 'Revisa los destinatarios y descarga el informe Excel.'].map((text, i) => <li key={text}><span>{i + 1}</span><div><strong>{stepNames[i]}</strong><p>{text}</p></div></li>)}</ol><div className="notice"><Info size={19} /><p>{cloud ? 'Pulsa Guardar para conservar el borrador y las evidencias en tu cuenta. Al enviar se asigna un número de registro y se conserva el Excel en el archivo del mes de inspección.' : 'Pulsa Guardar para conservar el borrador en este navegador. El Excel utiliza la plantilla de inspecciones internas. La recepción del correo se confirma en el buzón destinatario.'}</p></div><button className="button button-primary full-width" onClick={() => setModal(null)}>Entendido<Check size={16} /></button></Modal>}
    {modal === 'profile' && !cloud && <Modal title="Mi perfil" onClose={() => setModal(null)}><div className="profile-modal-avatar">{initials(profileForm.name)}</div><Field label="Cuenta de prueba" hint="Cambia entre las cuentas locales de prueba.">{props => <Select {...props} value={account.id} disabled={!loaded || busy || photoBusy !== null} onChange={id => void switchAccount(id)} options={accounts.filter(a => a.enabled).map(a => ({value:a.id,label:`${a.name} — ${a.email} (${a.role === 'admin' ? 'Administrador' : 'Inspecciones'})`}))}/>}</Field><form onSubmit={e => { e.preventDefault(); saveProfile(); }}><Field label="Nombres y apellidos" required>{props => <input {...props} autoComplete="name" placeholder="Nombres y apellidos completos" value={profileForm.name} maxLength={250} onChange={e => setProfileForm(p => ({ ...p, name: e.target.value }))}/>}</Field><ProfileOrganizationFields management={profileForm.management} area={profileForm.area} jobTitle={profileForm.jobTitle} onChange={value => setProfileForm(previous => ({ ...previous, ...value }))}/><Field label="Correo de tu cuenta">{props => <input {...props} type="email" value={profileForm.email} readOnly/>}</Field>{profileError && <p className="error-message" role="alert">{profileError}</p>}<button type="submit" className="button button-primary full-width">Guardar perfil<Check size={16}/></button></form><div className="cloud-access-entry"><button type="button" className="button button-outline full-width" disabled={busy || photoBusy !== null} onClick={() => void openCloudAccess()}><LockKeyhole size={16}/>Iniciar sesión con correo</button><button type="button" className="button button-outline full-width profile-logout" disabled={busy || photoBusy !== null} onClick={() => { setModal(null); exit.request(); }}><LogOut size={16}/>Cerrar sesión</button></div></Modal>}
    {modal === 'profile' && cloud && <Modal title="Mi perfil" className="profile-summary-modal" onClose={() => setModal(null)}>
      <div className="profile-summary-identity">
        <Avatar className="profile-modal-avatar" name={profile.name} userId={account.id} path={account.avatarPath} revision={account.avatarRevision}/>
        <div><strong>{profile.name}</strong>{profile.jobTitle?.trim() && <p>{organizationLabel(profile.jobTitle)}</p>}</div>
      </div>
      <div className="profile-summary-email"><Mail size={17} aria-hidden="true"/><span>{profile.email}</span></div>
      {(profile.management?.trim() || profile.area?.trim()) && <dl className="profile-summary-organization">
        {profile.management?.trim() && <div><dt>Gerencia</dt><dd>{organizationLabel(profile.management)}</dd></div>}
        {profile.area?.trim() && <div><dt>Área</dt><dd>{areaDisplayName(profile)}</dd></div>}
      </dl>}
      <div className="profile-summary-actions">
        <button type="button" className="button button-primary full-width" disabled={busy || photoBusy !== null} onClick={() => void openCloudAccess()}><span>Ir a mi perfil</span><ArrowUpRight size={18} aria-hidden="true"/></button>
        <button type="button" className="button button-outline full-width profile-logout" disabled={busy || photoBusy !== null} onClick={() => { setModal(null); exit.request(); }}><LogOut size={17} aria-hidden="true"/>Cerrar sesión</button>
      </div>
    </Modal>}
    {modal === 'send' && <Modal title="Enviar inspección" className="report-send-dialog" onClose={() => !busy && setModal(null)}>{localSendStage !== null ? <SendProgress stage={localSendStage}/> : <ReportSendForm inspection={draft} actorId={account.id} onBusyChange={setBusy} onSave={async () => { const saved = await save(draft); if (!saved) throw new Error('No se pudo confirmar el guardado. La inspección no se ha enviado.'); return saved; }} onPrepare={() => deliverInspection(completeInspectionCause(draft), account.id)} onChange={sent => { if (activeIdRef.current !== sent.ownerId) return; setDraft(sent); setModal(null); void refreshInspections().catch(() => {}); openFollowUp(sent, 'list'); setToast(sent.emailDelivery?.state === 'accepted' ? cloud ? 'Informe guardado y envío aceptado por el servicio de correo.' : 'Make aceptó el informe y el Excel. Confirma Outlook en el historial de Make.' : 'Informe guardado. El envío por correo no está confirmado.'); }}/>}{!cloud && !busy && <details className="local-delivery-option"><summary>Compartir solo en este navegador</summary><p>Disponible en las cuentas destinatarias de este navegador. Esta opción no envía correo.</p><button className="button button-outline full-width" disabled={busy} onClick={() => void sendInspection()}>{busy ? <LoaderCircle className="spin" size={16}/> : <Send size={16}/>}Enviar a destinatarios de prueba</button><p className="send-status"><Info size={14}/>No se ha enviado ningún correo.</p></details>}</Modal>}
    {previewPhoto && <PhotoViewer photo={previewPhoto} photos={draft.observations.find(observation => observation.photos.some(item => item.id === previewPhoto.id))?.photos} onPhotoChange={setPreviewPhoto} onClose={() => setPreviewPhoto(null)} onSave={!draft.delivery && draft.observations.some(o => o.photos.some(p => p.id === previewPhoto.id)) ? async photo => {
      const updated = { ...draft, observations: draft.observations.map(o => ({ ...o, photos: o.photos.map(p => p.id === photo.id ? photo : p) })), updatedAt: new Date().toISOString(), status: 'draft' as const };
      setDraft(updated); setPreviewPhoto(photo);
    } : undefined}/>}
    {deleteTarget && <Modal title="Eliminar inspección" onClose={() => setDeleteTarget(null)}><p className="modal-description">Se eliminará «{inspectionLocationLabel(deleteTarget) || deleteTarget.facility || 'Inspección sin título'}»{cloud ? ' de tus borradores' : ' y sus fotografías de este navegador'}. Esta acción no se puede deshacer.</p><div className="modal-actions"><button className="button button-outline" onClick={() => setDeleteTarget(null)}>Conservar inspección</button><button className="button button-danger" onClick={async () => { try { await removeInspection(deleteTarget.id, cloud ? account.id : undefined, deleteTarget.cloudRevision || 0); setInspections(items => items.filter(i => i.id !== deleteTarget.id)); if (draft.id === deleteTarget.id) setDraft(newInspection(profile)); setDeleteTarget(null); setToast('Inspección eliminada.'); } catch { setToast('No pudimos eliminar la inspección. Inténtalo de nuevo.'); } }}><Trash2 size={16} />Eliminar</button></div></Modal>}
    {exit.requested && <Modal title="¿Estás seguro de salir?" onClose={exit.cancel}><p className="modal-description">{busy || photoBusy ? 'Espera a que termine el envío o el archivo antes de cerrar la sesión.' : hasPendingChanges() ? 'Hay cambios sin guardar. Si eliges Salir sin guardar, los cambios que no guardaste se perderán; los datos previamente guardados se conservan.' : 'Se cerrará la sesión y volverás al inicio de sesión.'}</p>{exit.error && <p className="error-message" role="alert">{exit.error}</p>}<div className="modal-actions"><button type="button" className="button button-outline" disabled={exit.leaving} onClick={exit.cancel}>Seguir en la aplicación</button>{hasPendingChanges() ? <button type="button" className="button button-danger" disabled={exit.leaving || busy || photoBusy !== null || saveState === 'saving'} onClick={async () => { allowUnsavedExit.current = true; try { await exit.leave(); } finally { allowUnsavedExit.current = false; } }}>Salir sin guardar</button> : <button type="button" className="button button-danger" disabled={exit.leaving || busy || photoBusy !== null || saveState === 'saving'} onClick={() => void exit.leave()}>{exit.leaving ? 'Cerrando sesión…' : 'Salir'}</button>}</div></Modal>}
  </div></AccountDirectory.Provider>;
}
