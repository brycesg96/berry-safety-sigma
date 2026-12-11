import { setAvatarSession } from './profile-photos';
import { LiquidGlassSurface } from './components/ui/liquid-glass';
import { organizationLabel } from './organization-label';
import { SignInBackdrop, SignInCard } from './components/ui/sign-in-card-2';
import { WorkspaceAdminNavigation } from './WorkspaceUI';
import { HortifrutLogo } from './HortifrutLogo';
import { SafetyWelcome } from './SafetyWelcome';
import { LoadingState } from './LoadingState';
import { AccessLoadingState } from './AccessTransition';
import type { YoSeguroModule } from './yo-seguro-functions';
import { clearOfflineCache } from './offline-store';
import { ProfileOrganizationFields } from './OrganizationFields';
import { organizationCatalogReady, profileOrganizationErrors } from './organization';
import { organizationCatalogState, resetOrganizationCatalog } from './organization-catalog';
import { refreshOrganizationCatalog } from './organization-api';
import { useOrganizationCatalog } from './useOrganizationCatalog';
import { refreshLocationCatalog, resetLocationCatalog } from './location-catalog';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, LoaderCircle, LockKeyhole, LogOut, Mail, ShieldCheck } from 'lucide-react';
import { Brand, Field, LockedEmailField, Modal } from './components';
import { changeCloudPassword, loadCloudProfile, markProfileSetup, saveCloudProfile } from './cloud-account';
import type { CloudProfile } from './cloud-account';
import { supabaseClient } from './supabase';
import type { ExitConfirmation } from './useExitConfirmation';
import './cloud-account.css';
import type { DashboardCache } from './dashboard';
import type { CloudAdministrationCache } from './CloudAdministration';
import { clearCloudRuntime } from './cloud-store';
import { AccountSupport } from './AccountSupport';
import { newPasswordError } from '../shared/account-rules.mjs';
const EmergencyAdministration = lazy(() => import('./EmergencyAdministration'));
import { supabaseFoundationStatus } from './supabase';

const ProfilePhotoPicker=lazy(()=>import('./ProfilePhotoPicker').then(module=>({default:module.ProfilePhotoPicker})));
const CloudOrganization=lazy(()=>import('./CloudOrganizationManager').then(module=>({default:module.CloudOrganization})));
const InspectionDashboard=lazy(()=>import('./InspectionDashboard').then(module=>({default:module.InspectionDashboard})));
const CloudAdministration=lazy(()=>import('./CloudAdministration').then(module=>({default:module.CloudAdministration})));
const CloudWorkspace=lazy(()=>import('./CloudWorkspace').then(module=>({default:module.CloudWorkspace})));

type ProfileForm = { full_name: string; area: string; job_title: string; management: string };
const rememberedKey = 'berry-remembered-email';
function rememberedEmail() { try { return localStorage.getItem(rememberedKey) || ''; } catch { return ''; } }
function rememberEmail(email: string) { try { if (email) localStorage.setItem(rememberedKey, email); else localStorage.removeItem(rememberedKey); } catch { /* Browser storage is optional. */ } }
const blank = (): ProfileForm => ({ full_name: '', area: '', job_title: '', management: '' });
const fieldsOf = (profile: CloudProfile): ProfileForm => ({ full_name: profile.full_name, area: profile.area, job_title: profile.job_title, management: profile.management || '' });

export function CloudAccess({ exit, onReturn, onGuestAccess, onSessionChange, initialSection = 'workspace' }: { exit: ExitConfirmation; onReturn?: () => void; onGuestAccess?: (module?: YoSeguroModule) => void; onSessionChange?: (authenticated: boolean) => void; initialSection?: 'profile' | 'admin' | 'dashboard' | 'organization' | 'emergency' | 'workspace' }) {
  const catalogState = useOrganizationCatalog();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<CloudProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [retry, setRetry] = useState(0);
  const [email, setEmail] = useState(rememberedEmail);
  const [rememberAccount, setRememberAccount] = useState(() => !!rememberedEmail());
  const sessionChange = useRef(onSessionChange); sessionChange.current = onSessionChange;
  const [password, setPassword] = useState('');
  const loginPasswordInput = useRef<HTMLInputElement>(null);
  const [passwordScroll, setPasswordScroll] = useState(0);
  const [fallingPasswordDots, setFallingPasswordDots] = useState<{ count: number; scroll: number } | null>(null);
  useEffect(() => {
    if (!fallingPasswordDots) return;
    const timer = window.setTimeout(() => setFallingPasswordDots(null), 850);
    return () => window.clearTimeout(timer);
  }, [fallingPasswordDots]);
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState(() => new URLSearchParams(location.hash.slice(1)).has('error') ? 'El enlace de recuperación venció o no es válido. Solicita uno nuevo.' : '');
  const [recoveryRequest, setRecoveryRequest] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(() => new URL(location.href).searchParams.get('recuperar') === '1');
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const [form, setForm] = useState<ProfileForm>(blank);
  const [formError, setFormError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState<'login' | 'save' | 'logout' | 'password' | 'recovery' | null>(null);
  const [section, setSection] = useState<'profile' | 'admin' | 'dashboard' | 'organization' | 'emergency' | 'workspace'>(initialSection);
  const [workspaceReady, setWorkspaceReady] = useState(false), [workspaceChecked, setWorkspaceChecked] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [identityReady, setIdentityReady] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [loginNotice, setLoginNotice] = useState('');
  const [confirmLeave, setConfirmLeave] = useState<'return' | 'logout' | null>(null);
  const dashboardCache = useRef<DashboardCache | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const reportWorking = useRef(false); reportWorking.current = reportBusy;
  useEffect(() => {
    if (section !== 'dashboard' && section !== 'organization' && section !== 'emergency' && section !== 'profile') return;
    return exit.setBeforeLeave(async () => { if (reportWorking.current) throw new Error('Termina la operación o guarda o cancela la edición antes de cerrar sesión.'); });
  }, [section, exit.setBeforeLeave]);
  const administrationCache = useRef<CloudAdministrationCache | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const generation = useRef(0);
  const foundationRequest=useRef<ReturnType<typeof supabaseFoundationStatus>|null>(null);
  const userId = session?.user.id;
  const ownProfile = profile?.id === userId ? profile : null;
  const completingProfile = !!ownProfile?.enabled && !ownProfile.must_change_password && !passwordRecovery && ownProfile.profile_setup_required === true;
  const organizationPending = completingProfile && (ownProfile?.management === undefined || catalogState.loading || !!catalogState.error || !organizationCatalogReady());
  const dirty = !!ownProfile && JSON.stringify(form) !== JSON.stringify(fieldsOf(ownProfile));
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = section === 'workspace' && userId ? 'Berry Safety · Espacio de trabajo' : 'Tu cuenta · Berry Safety';
    return () => { document.title = 'Berry Safety · Espacio de trabajo'; };
  }, [section, userId]);

  useEffect(() => {
    let active = true;
    let authEvent = false;
    resetOrganizationCatalog(); resetLocationCatalog();
    const accept = (next: Session | null) => {
      if (!active) return;
      if (next?.user.id !== sessionRef.current?.user.id) {
        generation.current++; administrationCache.current = null; dashboardCache.current = null; clearCloudRuntime(); resetOrganizationCatalog(); resetLocationCatalog(); setIdentityReady(false);
        setProfile(null); setProfileError(''); setForm(blank()); setFormError(''); setSaved(false); setPassword('');
        setShowPassword(false);
        setNewPassword(''); setRepeatPassword(''); setPasswordError('');
        const target = new URL(location.href).searchParams.get('seccion');
        setSection(next ? target === 'usuarios' ? 'admin' : target === 'panel' ? 'dashboard' : target === 'areas' ? 'organization' : target === 'extintores' ? 'emergency' : target === 'perfil' ? 'profile' : 'workspace' : 'workspace');
        if (!next) { setEmail(rememberedEmail()); setRecoveryRequest(false); }
      }
      sessionRef.current = next;
      sessionChange.current?.(!!next);
      setAvatarSession(next?.user.id || ''); setSession(next); setReady(true);
    };
    // Keep Auth callbacks synchronous: querying from them can block the SDK's
    // session lock. Profile requests run in the separate effect below.
    const { data: { subscription } } = supabaseClient().auth.onAuthStateChange((event, next) => {
      authEvent = true;
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (event === 'SIGNED_OUT') {
        const previous = sessionRef.current?.user.id;
        if (previous) void clearOfflineCache(previous).catch(() => {});
        setPasswordRecovery(false); setRecoveryRequest(false);
        const url = new URL(location.href); url.searchParams.delete('recuperar'); url.searchParams.delete('seccion'); url.hash = ''; history.replaceState(history.state, '', url);
      }
      accept(next);
    });
    void supabaseClient().auth.getSession().then(({ data, error }) => {
      if (!active || authEvent) return;
      if (error) setLoginError('No pudimos recuperar tu sesión. Vuelve a iniciar sesión.');
      accept(data.session);
    }).catch(() => { if (active) { setLoginError('No pudimos recuperar tu sesión. Vuelve a intentarlo.'); accept(null); } });
    return () => { active = false; generation.current++; subscription.unsubscribe(); setAvatarSession(''); resetOrganizationCatalog('preview'); resetLocationCatalog('preview'); };
  }, []);

  useEffect(() => {
    if (!userId) { setProfile(null); setProfileLoading(false); return; }
    let active = true;
    const requestGeneration = generation.current;
    setProfileLoading(true); setProfileError(''); setProfile(null); setSaved(false);
    foundationRequest.current=supabaseFoundationStatus();
    void foundationRequest.current.catch(()=>{});
    void loadCloudProfile(userId, () => active && generation.current === requestGeneration).then(next => {
      if (!active || generation.current !== requestGeneration) return;
      if (!next.enabled || next.deleted_at) clearCloudRuntime();
      if (!next.enabled || next.deleted_at || next.role !== 'admin') { administrationCache.current = null; dashboardCache.current = null; }
      setProfile(next); setForm(fieldsOf(next)); setFormError('');
    }).catch(error => {
      if (active && generation.current === requestGeneration) setProfileError(error instanceof Error ? error.message : 'No pudimos consultar tu perfil.');
    }).finally(() => { if (active) setProfileLoading(false); });
    return () => { active = false; };
  }, [userId, retry]);

  useEffect(() => { if (ready) heading.current?.focus({ preventScroll: true }); }, [ready, userId, ownProfile?.enabled]);
  useEffect(() => {
    let active = true;
    setWorkspaceChecked(false); setWorkspaceError('');
    let locationsEnabled = false;
    const refreshLocations = () => { if (locationsEnabled) void refreshLocationCatalog(() => active && sessionRef.current?.user.id === ownProfile?.id).catch(() => {}); };
    if (!ownProfile?.enabled || ownProfile.must_change_password) { setWorkspaceReady(false); return; }
    void (foundationRequest.current||supabaseFoundationStatus()).then(status => {
      if (!active) return;
      setWorkspaceReady(status.sync_ready); setWorkspaceChecked(true);
      setIdentityReady(!!status.account_identity_version);
      if (status.organization_catalog_version) void refreshOrganizationCatalog(() => active && sessionRef.current?.user.id === ownProfile.id).catch(() => {});
      else resetOrganizationCatalog();
      locationsEnabled = !!status.location_catalog_version;
      if (locationsEnabled) refreshLocations();
      else resetLocationCatalog();
    }).catch(() => { if (active) { setWorkspaceReady(false); setWorkspaceChecked(true); setWorkspaceError('No pudimos abrir tu espacio de trabajo. Revisa tu conexión y vuelve a intentarlo.'); } });
    window.addEventListener('focus', refreshLocations); window.addEventListener('online', refreshLocations);
    return () => { active = false; window.removeEventListener('focus', refreshLocations); window.removeEventListener('online', refreshLocations); };
  }, [ownProfile?.id, ownProfile?.enabled, ownProfile?.must_change_password]);

  useEffect(() => {
    if (!ownProfile?.enabled || ownProfile.must_change_password) return;
    const refresh = () => { if (organizationCatalogState().mode === 'cloud') void refreshOrganizationCatalog(() => sessionRef.current?.user.id === ownProfile.id).catch(() => {}); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [ownProfile?.id, ownProfile?.enabled, ownProfile?.must_change_password]);

  useEffect(() => {
    if (!ownProfile?.enabled || ownProfile.must_change_password || passwordRecovery) return;
    const url = new URL(location.href);
    if (section === 'workspace') url.searchParams.delete('seccion');
    else url.searchParams.set('seccion', section === 'admin' ? 'usuarios' : section === 'dashboard' ? 'panel' : section === 'organization' ? 'areas' : section === 'emergency' ? 'extintores' : 'perfil');
    history.replaceState(history.state, '', url);
  }, [section, ownProfile?.id, ownProfile?.enabled, ownProfile?.must_change_password, passwordRecovery]);

  const login = async () => {
    if (busy) return;
    setLoginError(''); setLoginNotice(''); setFallingPasswordDots(null); setBusy('login');
    void import('./CloudWorkspace').catch(()=>{});
    try {
      const { error } = await supabaseClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) {
        if (error.code === 'invalid_credentials' || error.status === 400 && error.message === 'Invalid login credentials') {
          if (!showPassword && password.length <= 128) {
            setFallingPasswordDots({ count: password.length, scroll: loginPasswordInput.current?.scrollLeft ?? 0 });
          }
          throw new Error('El correo o la contraseña no son correctos.');
        }
        if (error.code === 'email_not_confirmed' || error.message === 'Email not confirmed') throw new Error('Confirma el correo de tu cuenta antes de iniciar sesión.');
        if (error.status === 429) throw new Error('Hubo varios intentos seguidos. Espera un momento y vuelve a intentarlo.');
        throw new Error('No pudimos iniciar sesión. Revisa tu conexión y vuelve a intentarlo.');
      }
      rememberEmail(rememberAccount ? email.trim().toLowerCase() : '');
    } catch (error) { setLoginError(error instanceof Error ? error.message : 'No pudimos iniciar sesión.'); }
    finally { setPassword(''); setPasswordScroll(0); setBusy(null); }
  };
  const requestRecovery = async () => {
    if (busy) return;
    setBusy('recovery'); setLoginError(''); setRecoveryNotice('');
    try {
      const target = new URL(location.href);
      target.search = '?acceso=cuenta&recuperar=1'; target.hash = '';
      const { error } = await supabaseClient().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: target.href });
      if (error) throw new Error(error.status === 429 ? 'Se alcanzó el límite temporal de correos de recuperación. Si usas el correo integrado de Supabase, permite hasta 2 envíos por hora; vuelve a intentarlo cuando se libere el límite.' : 'No pudimos solicitar el enlace. Revisa tu conexión y vuelve a intentarlo.');
      setRecoveryNotice('Si el correo corresponde a una cuenta, recibirás un enlace para elegir una nueva contraseña. Ábrelo en este navegador.');
    } catch (error) { setLoginError(error instanceof Error ? error.message : 'No pudimos solicitar el enlace.'); }
    finally { setBusy(null); }
  };
  const save = async () => {
    if (!userId || !ownProfile?.enabled || busy) return;
    if (organizationPending) { setFormError('La lista de gerencias, áreas y puestos está pendiente de configuración. Contacta a un administrador para completar tu perfil.'); return; }
    const organization = ownProfile.management !== undefined && (completingProfile || form.management !== ownProfile.management || form.area !== ownProfile.area || form.job_title !== ownProfile.job_title) ? profileOrganizationErrors(form.management, form.area, form.job_title, completingProfile) : {};
    if (Object.keys(organization).length) { setFormError(Object.values(organization)[0]); return; }
    const requestGeneration = generation.current;
    setBusy('save'); setFormError(''); setSaved(false);
    try {
      const next = await saveCloudProfile(userId, { ...form, management: ownProfile.management !== undefined ? form.management : undefined }, () => generation.current === requestGeneration && sessionRef.current?.user.id === userId);
      if (completingProfile) await markProfileSetup(userId, 'completed', () => generation.current === requestGeneration && sessionRef.current?.user.id === userId);
      if (generation.current === requestGeneration) { setProfile({ ...next, profile_setup_required: false }); setForm(fieldsOf(next)); setSaved(true); if (completingProfile) setSection('workspace'); }
    } catch (error) { if (generation.current === requestGeneration) setFormError(error instanceof Error ? error.message : 'No se guardó el perfil.'); }
    finally { setBusy(null); }
  };
  const logout = async () => {
    if (busy || reportWorking.current) return;
    setBusy('logout'); setFormError(''); setProfileError('');
    try {
      const { error } = await supabaseClient().auth.signOut({ scope: 'local' });
      if (error) throw error;
      setEmail(rememberedEmail());
    } catch { setFormError('No pudimos cerrar la sesión. Revisa tu conexión y vuelve a intentarlo.'); }
    finally { setBusy(null); }
  };
  const updatePassword = async () => {
    if (!userId || busy) return;
    const invalid = newPasswordError(newPassword);
    if (invalid || newPassword !== repeatPassword) { setPasswordError(invalid || 'Las contraseñas no coinciden.'); return; }
    const requestGeneration = generation.current;
    setPasswordError(''); setBusy('password');
    try {
      if (ownProfile?.must_change_password) await markProfileSetup(userId, 'required', () => generation.current === requestGeneration && sessionRef.current?.user.id === userId);
      await changeCloudPassword(newPassword);
      if (generation.current !== requestGeneration) return;
      setNewPassword(''); setRepeatPassword('');
      const url = new URL(location.href); url.searchParams.delete('recuperar'); url.hash = ''; history.replaceState(history.state, '', url);
      const { error } = await supabaseClient().auth.signOut({ scope: 'local' });
      if (error) throw new Error('La contraseña se actualizó. Cierra la sesión y entra con tu nueva contraseña.');
      // JWT issue times use whole seconds. A fresh sign-in must fall after
      // the database's credential cutoff, including with instant autofill.
      await new Promise(resolve => window.setTimeout(resolve, 1100));
      setLoginNotice('Contraseña actualizada. Inicia sesión con tu nueva contraseña.');
    } catch (error) { if (generation.current === requestGeneration) setPasswordError(error instanceof Error ? error.message : 'No pudimos actualizar la contraseña.'); }
    finally { setBusy(null); }
  };
  const changeField = (key: keyof ProfileForm, value: string) => { setForm(current => ({ ...current, [key]: value })); setFormError(''); setSaved(false); };

  // Every enabled worker can use private safety documents; inspection permissions remain separate.
  const hasModules = !!ownProfile;
  const showAdmin = !!ownProfile?.enabled && !ownProfile.must_change_password && !passwordRecovery && !completingProfile && ownProfile.role === 'admin' && section === 'admin';
  const showDashboard = !!ownProfile?.enabled && !ownProfile.must_change_password && !passwordRecovery && !completingProfile && ownProfile.role === 'admin' && section === 'dashboard';
  const showOrganization = !!ownProfile?.enabled && !ownProfile.must_change_password && !passwordRecovery && !completingProfile && ownProfile.role === 'admin' && section === 'organization';
  const showEmergency = !!ownProfile?.enabled && !ownProfile.must_change_password && !passwordRecovery && !completingProfile && ownProfile.role === 'admin' && section === 'emergency';
  if (section === 'workspace' && workspaceReady && hasModules && ownProfile?.enabled && !ownProfile.must_change_password && !passwordRecovery && !completingProfile) return <CloudWorkspace profile={ownProfile} exit={exit} onAccount={target => { setSection(target || 'profile'); setRetry(value => value + 1); }}/>;
  const profileView = !!ownProfile?.enabled && !ownProfile.must_change_password && !passwordRecovery && !completingProfile && section === 'profile';
  const welcome = ready && !session && !recoveryRequest && !passwordRecovery;
  const signInView = !session;
  const checkingProfile = !!session && (profileLoading || !ownProfile && !profileError);
  const openingWorkspace = !!ownProfile?.enabled && !ownProfile.must_change_password && !passwordRecovery && !completingProfile && section === 'workspace' && !workspaceChecked;
  const accessLoading = !ready || checkingProfile || openingWorkspace;
  return <div className={`cloud-account-page${welcome || !ready ? ' treasury-access-page' : ''}${signInView ? ' berry-sign-in-page' : ''}`} spellCheck={false}>
    {signInView && <SignInBackdrop/>}
    <header className="cloud-account-header"><Brand/><div className="cloud-header-actions">{onReturn && !ownProfile?.must_change_password && !passwordRecovery && <button type="button" className="cloud-return" disabled={!!busy || reportBusy} onClick={() => dirty ? setConfirmLeave('return') : onReturn()}><ArrowLeft size={17}/>Espacio de pruebas</button>}<HortifrutLogo onDark/></div></header>
    <main className={`cloud-account-main ${accessLoading ? 'berry-loading-main' : welcome ? 'treasury-access-main' : showDashboard ? 'cloud-account-dashboard-main' : showAdmin || showOrganization || showEmergency ? 'cloud-account-admin-main' : profileView ? 'cloud-account-profile-main' : ''}`}>
      {accessLoading ? <><h1 ref={heading} tabIndex={-1} className="berry-loading-screen-heading">Tu cuenta</h1><AccessLoadingState onCancel={session&&!busy&&!reportBusy?logout:undefined}/>{session && <button type="button" className="cloud-logout berry-loading-leave" disabled={!!busy || reportBusy} onClick={() => dirty ? setConfirmLeave('logout') : void logout()}><LogOut size={17}/>Cerrar sesión en este dispositivo</button>}</> : <>
      {welcome && <SafetyWelcome onGuestAccess={onGuestAccess} disabled={!!busy}/>}
      {(section !== 'workspace' || workspaceChecked && !workspaceReady && !workspaceError) && ownProfile?.enabled && !ownProfile.must_change_password && !passwordRecovery && ownProfile.role === 'admin' && !completingProfile && <WorkspaceAdminNavigation value={section} busy={!!busy||reportBusy} dirty={dirty} onChange={setSection}/>}
      {showEmergency ? <><Suspense fallback={<LoadingState label="Abriendo el inventario…"/>}><EmergencyAdministration key={ownProfile!.id} actor={ownProfile!} isCurrent={() => sessionRef.current?.user.id === ownProfile!.id} onBusyChange={setReportBusy}/></Suspense><button type="button" className="cloud-logout" disabled={!!busy || reportBusy} onClick={() => void logout()}><LogOut size={17}/>Cerrar sesión en este dispositivo</button></> : showOrganization ? <><CloudOrganization key={ownProfile!.id} isCurrent={() => sessionRef.current?.user.id === ownProfile!.id} onBusyChange={setReportBusy}/><button type="button" className="cloud-logout" disabled={!!busy || reportBusy} onClick={() => void logout()}><LogOut size={17}/>Cerrar sesión en este dispositivo</button></> : showDashboard ? <><InspectionDashboard actor={ownProfile!} cache={dashboardCache} isCurrent={() => sessionRef.current?.user.id === ownProfile!.id} onBusyChange={setReportBusy}/><button type="button" className="cloud-logout" disabled={!!busy || reportBusy} onClick={() => void logout()}><LogOut size={17}/>Cerrar sesión en este dispositivo</button></> : showAdmin ? <><CloudAdministration key={ownProfile!.id} actor={ownProfile!} identityReady={identityReady} cache={administrationCache} onBusyChange={setReportBusy} isCurrent={() => sessionRef.current?.user.id === ownProfile!.id} onSelfChange={next => { setProfile(next); setForm(fieldsOf(next)); if (next.role !== 'admin') { administrationCache.current = null; dashboardCache.current = null; setSection('profile'); } }}/><button type="button" className="cloud-logout" disabled={!!busy || reportBusy} onClick={() => void logout()}><LogOut size={17}/>Cerrar sesión en este dispositivo</button>{formError && <p role="alert" className="error-message cloud-message">{formError}</p>}</> : <SignInCard active={signInView} busy={!ready || profileLoading || !!busy}>
        {!profileView && <div className="cloud-account-icon"><ShieldCheck size={27}/></div>}
        {!ready ? <><h1 ref={heading} tabIndex={-1}>Tu cuenta</h1><p className="cloud-loading" role="status"><LoaderCircle size={18} className="spin"/>Comprobando tu sesión…</p></> : !session && recoveryRequest ? <>
          <h1 ref={heading} tabIndex={-1}>Recupera tu contraseña</h1><p className="cloud-account-intro">Recibe un enlace en el correo de tu cuenta.</p>
          <form onSubmit={event => { event.preventDefault(); void requestRecovery(); }}><Field label="Correo electrónico" required>{props => <input {...props} type="email" autoComplete="username" autoCapitalize="none" required maxLength={254} disabled={!!busy} value={email} onChange={event => setEmail(event.target.value)}/>}</Field>{loginError && <p role="alert" className="error-message cloud-message">{loginError}</p>}{recoveryNotice && <p role="status" className="cloud-saved">{recoveryNotice}</p>}<button type="submit" className="button button-primary full-width" disabled={!!busy}>{busy === 'recovery' ? <LoaderCircle size={17} className="spin"/> : <LockKeyhole size={17}/>}Enviar enlace de recuperación</button></form>
          <button type="button" className="cloud-logout" disabled={!!busy||reportBusy} onClick={() => { setRecoveryRequest(false); setLoginError(''); }}>Volver a iniciar sesión</button>
        </> : !session ? <>
          <div className="eyebrow">TU ESPACIO DE SEGURIDAD</div>
          <h1 id="inicio-sesion" ref={heading} tabIndex={-1}>Inicia sesión</h1>
          <p className="cloud-account-intro">Accede con tu cuenta de Berry Safety.</p>
          <form onSubmit={event => { event.preventDefault(); void login(); }}>
            <Field label="Correo electrónico" required>{props => <div className="sign-in-input"><Mail size={18} aria-hidden="true"/><input {...props} type="email" autoComplete="username" autoCapitalize="none" required maxLength={254} value={email} disabled={!!busy} onChange={event => { setEmail(event.target.value); setLoginError(''); }}/></div>}</Field>
            <Field label="Contraseña" required>{props => <div className="cloud-password">
              <LockKeyhole size={18} aria-hidden="true"/>
              <input {...props} ref={loginPasswordInput} type={showPassword ? 'text' : 'password'} autoComplete="current-password"
                data-animated-mask={!showPassword && password.length > 0 && password.length <= 128}
                required value={password} disabled={!!busy}
                onScroll={event => setPasswordScroll(event.currentTarget.scrollLeft)}
                onChange={event => {
                  setPassword(event.target.value); setPasswordScroll(event.target.scrollLeft);
                  setFallingPasswordDots(null); setLoginError('');
                }}/>
              {!showPassword && password.length <= 128 && (password || fallingPasswordDots) && (
                <span className="sign-in-password-mask" aria-hidden="true" data-falling={!!fallingPasswordDots}>
                  <span style={{ transform: `translateX(-${fallingPasswordDots?.scroll ?? passwordScroll}px)` }}>
                    {Array.from({ length: fallingPasswordDots?.count ?? password.length }, (_, index) => (
                      <span key={index} style={{ '--dot-delay': `${Math.min(12, Math.floor(index / 2)) * 14}ms` } as CSSProperties}>•</span>
                    ))}
                  </span>
                </span>
              )}
              <button type="button" className="icon-button" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword} disabled={!!busy}
                onClick={() => { setFallingPasswordDots(null); setShowPassword(value => !value); }}>
                {showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}
              </button>
            </div>}</Field>
            <label className="cloud-remember"><input type="checkbox" checked={rememberAccount} disabled={!!busy} onChange={event => { setRememberAccount(event.target.checked); if (!event.target.checked) rememberEmail(''); }}/>Recordar mi cuenta en este dispositivo</label>
            {loginError && <p role="alert" className="error-message cloud-message">{loginError}</p>}
            {loginNotice && <p role="status" className="cloud-saved">{loginNotice}</p>}
            <button type="submit" className="button button-primary full-width" disabled={!!busy}><span>{busy === 'login' ? 'Iniciando sesión…' : 'Iniciar sesión'}</span>{busy === 'login' ? <LoaderCircle className="spin" size={17} aria-hidden="true"/> : <ArrowRight size={17} aria-hidden="true"/>}</button>
          </form>
          <button type="button" className="cloud-logout" disabled={!!busy||reportBusy} onClick={() => { setRecoveryRequest(true); setPassword(''); setLoginError(''); setRecoveryNotice(''); }}>Olvidé mi contraseña</button>
        </> : profileLoading || !ownProfile && !profileError ? <>
          <h1 ref={heading} tabIndex={-1}>Tu cuenta</h1><p className="cloud-loading" role="status"><LoaderCircle size={18} className="spin"/>Consultando tu perfil…</p>
        </> : ownProfile && !ownProfile.enabled ? <>
          <h1 ref={heading} tabIndex={-1}>{ownProfile.deleted_at ? 'Cuenta eliminada' : 'Cuenta inhabilitada'}</h1>
          <p className="cloud-account-intro">{ownProfile.deleted_at ? 'Esta cuenta fue retirada y ya no puede acceder a la aplicación.' : 'Tu cuenta se encuentra inhabilitada. Contacta a un administrador para solicitar su reactivación.'}</p>
          <p className="cloud-account-email">{ownProfile.email}</p>
          <>{!ownProfile.deleted_at && <><AccountSupport key={ownProfile.id} accountId={ownProfile.id}/><button type="button" className="button button-primary full-width" disabled={!!busy} onClick={() => setRetry(value => value + 1)}>Comprobar acceso</button></>}</>
        </> : ownProfile?.must_change_password || passwordRecovery && ownProfile?.enabled ? <>
          <h1 ref={heading} tabIndex={-1}>{passwordRecovery ? 'Crea una nueva contraseña' : 'Actualiza tu contraseña'}</h1>
          <p className="cloud-account-intro">{passwordRecovery ? 'Elige una contraseña personal para volver a entrar a tu cuenta.' : 'Estás usando una contraseña temporal. Crea una contraseña personal para continuar.'}</p>
          <p className="cloud-account-email">{ownProfile.email}</p>
          <form onSubmit={event => { event.preventDefault(); void updatePassword(); }}>
            <Field label="Nueva contraseña" required hint="Al menos 10 caracteres, distinta de la temporal.">{props => <div className="cloud-password"><input {...props} required type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={10} value={newPassword} disabled={!!busy} onChange={event => { setNewPassword(event.target.value); setPasswordError(''); }}/><button type="button" className="icon-button" aria-label={showPassword ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>}</Field>
            <Field label="Repite la nueva contraseña" required>{props => <input {...props} required type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={10} value={repeatPassword} disabled={!!busy} onChange={event => { setRepeatPassword(event.target.value); setPasswordError(''); }}/>}</Field>
            {passwordError && <p role="alert" className="error-message cloud-message">{passwordError}</p>}
            <button type="submit" className="button button-primary full-width" disabled={!!busy}>{busy === 'password' ? <LoaderCircle size={17} className="spin"/> : <LockKeyhole size={17}/>} {busy === 'password' ? 'Actualizando…' : 'Actualizar contraseña'}</button>
          </form>
        </> : section === 'workspace' && hasModules && !completingProfile && !workspaceChecked ? <><h1>Tu espacio de trabajo</h1><p className="cloud-loading" role="status"><LoaderCircle size={18} className="spin"/>Abriendo tus inspecciones…</p></> : section === 'workspace' && hasModules && !completingProfile && workspaceError ? <><h1>Tu espacio de trabajo</h1><p className="error-message cloud-message" role="alert">{workspaceError}</p><button type="button" className="button button-primary full-width" onClick={() => setRetry(value => value + 1)}>Reintentar</button></> : ownProfile ? <>
          {profileView ? <section className="profile-identity-hero"><LiquidGlassSurface tone="forest"/><div className="profile-identity-heading"><h1 ref={heading} tabIndex={-1}>Mi perfil</h1><span className="account-enabled">{ownProfile.role === 'admin' ? 'Administrador' : 'Usuario'}</span></div><ProfilePhotoPicker key={ownProfile.id} profile={ownProfile} disabled={!!busy} isCurrent={()=>sessionRef.current?.user.id===ownProfile.id} onBusyChange={setReportBusy} onChange={next=>setProfile(previous=>previous?.id===next.id?{...previous,avatar_path:next.avatar_path,avatar_revision:next.avatar_revision}:previous)}/><div className="profile-identity-details"><strong>{ownProfile.full_name}</strong><span>{ownProfile.email}</span><small>{[organizationLabel(ownProfile.job_title),organizationLabel(ownProfile.area),organizationLabel(ownProfile.management)].filter(Boolean).join(' · ')}</small></div></section> : <div className="cloud-profile-heading"><h1 ref={heading} tabIndex={-1}>Mi perfil</h1><span className="account-enabled">{ownProfile.role === 'admin' ? 'Administrador' : 'Usuario'}</span></div>}
          <p className="cloud-account-intro">{completingProfile ? 'Selecciona tu gerencia, área y puesto para comenzar. Este paso es obligatorio y se solicita una sola vez; al guardar entrarás a tu espacio de trabajo.' : 'Estos datos identificarán tu participación en las inspecciones.'}</p>
          <form className={profileView ? "profile-details-panel" : undefined} onSubmit={event => { event.preventDefault(); if(!reportBusy)void save(); }}>
            {profileView&&<h2>Datos personales</h2>}<div className={profileView?"profile-personal-fields":undefined}>
            <LockedEmailField label="Correo de tu cuenta" value={ownProfile.email}/>
            <Field label="Nombres y apellidos" required>{props => <input {...props} autoComplete="name" autoCapitalize="words" required maxLength={250} disabled={!!busy||reportBusy} value={form.full_name} onChange={event => changeField('full_name', event.target.value)}/>}</Field>
            </div>{profileView&&<h3 className="profile-work-heading">Información laboral</h3>}
            <ProfileOrganizationFields management={form.management} area={form.area} jobTitle={form.job_title} supported={ownProfile.management !== undefined} required={completingProfile} disabled={!!busy||reportBusy} onChange={value => { setForm(previous => ({ ...previous, management: value.management, area: value.area, job_title: value.jobTitle })); setSaved(false); setFormError(''); }}/>
            {organizationPending && <p role={catalogState.error ? "alert" : "status"} className="cloud-account-hint">{catalogState.loading ? "Consultando las gerencias, áreas y puestos…" : catalogState.error || "La lista de gerencias, áreas y puestos está pendiente de configuración. Contacta a un administrador para completar tu perfil."}</p>}{catalogState.error && <button type="button" className="text-button" disabled={catalogState.loading} onClick={() => void refreshOrganizationCatalog(() => sessionRef.current?.user.id === userId).catch(() => {})}>Reintentar catálogo</button>}
            {formError && <p role="alert" className="error-message cloud-message">{formError}</p>}
            {saved && <p role="status" className="cloud-saved"><Check size={16}/>Perfil guardado en tu cuenta.</p>}
            <button type="submit" className="button button-primary full-width" disabled={!!busy || reportBusy || organizationPending || !dirty && !completingProfile}>{busy === 'save' ? <LoaderCircle className="spin" size={17}/> : <Check size={17}/>} {busy === 'save' ? 'Guardando…' : completingProfile ? 'Guardar y continuar' : 'Guardar perfil'}</button>
          </form>
          {workspaceReady && hasModules && !completingProfile && <button type="button" className="button button-outline full-width cloud-enter-workspace" disabled={!!busy || reportBusy || dirty || !form.full_name.trim() || !form.area.trim()} onClick={() => setSection('workspace')}>Entrar al espacio de trabajo</button>}
        </> : <>
          <h1 ref={heading} tabIndex={-1}>No pudimos abrir tu perfil</h1>
          <p role="alert" className="error-message cloud-message">{profileError}</p>
          <button type="button" className="button button-primary full-width" disabled={!!busy} onClick={() => setRetry(value => value + 1)}>Reintentar</button>
        </>}
        {session && <><button type="button" className="cloud-logout" disabled={!!busy||reportBusy} onClick={() => dirty ? setConfirmLeave('logout') : void logout()}>{busy === 'logout' ? <LoaderCircle className="spin" size={17}/> : <LogOut size={17}/>}Cerrar sesión en este dispositivo</button>{formError && !ownProfile?.enabled && <p role="alert" className="error-message cloud-message">{formError}</p>}</>}
      </SignInCard>}
      </>}
    </main>
    {confirmLeave && <Modal title={confirmLeave === 'return' ? '¿Volver al espacio de pruebas?' : '¿Cerrar sesión?'} onClose={() => setConfirmLeave(null)}><p className="modal-description">Tienes cambios sin guardar en tu perfil.</p><div className="modal-actions"><button className="button button-outline" onClick={() => setConfirmLeave(null)}>Seguir editando</button><button className="button button-primary" onClick={() => { const target = confirmLeave; setConfirmLeave(null); if (target === 'return') onReturn?.(); else void logout(); }}>{confirmLeave === 'return' ? 'Volver sin guardar' : 'Cerrar sesión sin guardar'}</button></div></Modal>}
    {exit.requested && <Modal title="¿Estás seguro de salir?" onClose={exit.cancel}><p className="modal-description">{dirty ? 'Tienes cambios sin guardar en tu perfil.' : 'Se cerrará tu sesión en este dispositivo y volverás al inicio de sesión.'}</p>{exit.error && <p className="error-message" role="alert">{exit.error}</p>}<div className="modal-actions"><button className="button button-outline" disabled={exit.leaving} onClick={exit.cancel}>Seguir en la aplicación</button><button className="button button-primary" disabled={exit.leaving || !!busy} onClick={() => void exit.leave()}>{exit.leaving ? 'Cerrando sesión…' : 'Salir'}</button></div></Modal>}
  </div>;
}
