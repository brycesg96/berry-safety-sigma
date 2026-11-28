import { clearOfflineCache, getOfflineCache, putOfflineCache } from './offline-store';
import { supabaseClient } from './supabase';
import { mailEndpoint } from './mail-api';

const columns = '*';
export type CloudProfile = {
  id: string; email: string; full_name: string; area: string; job_title: string; management?: string;
  role: 'admin' | 'inspector'; enabled: boolean;
  must_change_password?: boolean;
  supervisor_emails?: string[];
  can_create_inspections?: boolean;
  can_receive_inspections?: boolean;
  access_revision?: number;
  history_access_from?: string | null;
  min_token_iat?: number;
  deleted_at?: string | null;
  /** UI onboarding only; never used to grant access or permissions. */
  profile_setup_required?: boolean;
  person_id?: string;
  avatar_path?: string | null;
  avatar_revision?: number;
  yo_seguro_management_id?: string | null;
  yo_seguro_scope_set?: boolean;
};

function profileSetupCompleted(metadata: Record<string, unknown>) {
  return typeof metadata.berry_profile_setup_completed_at === 'string' && Number.isFinite(Date.parse(metadata.berry_profile_setup_completed_at));
}
function requiresProfileSetup(profile: CloudProfile, metadata: Record<string, unknown>) {
  if (metadata.berry_profile_setup_required === true) return true;
  if (profileSetupCompleted(metadata)) return false;
  // Existing complete profiles continue straight to their workspace.
  return !profile.area.trim() || !profile.job_title.trim();
}

export async function markProfileSetup(userId: string, state: 'required' | 'completed', isCurrent: () => boolean) {
  const client = supabaseClient();
  const { data: identity, error } = await client.auth.getUser();
  if (!isCurrent() || error || identity.user?.id !== userId) throw new Error('Tu sesión cambió. Vuelve a iniciar sesión antes de continuar.');
  if (state === 'required' && profileSetupCompleted(identity.user.user_metadata)) return;
  const data = state === 'completed' ? { berry_profile_setup_required: false, berry_profile_setup_completed_at: new Date().toISOString() } : { berry_profile_setup_required: true };
  const result = await client.auth.updateUser({ data });
  const metadata = result.data.user?.user_metadata || {};
  const confirmed = state === 'completed' ? profileSetupCompleted(metadata) && metadata.berry_profile_setup_required === false : metadata.berry_profile_setup_required === true;
  if (!isCurrent() || result.error || result.data.user?.id !== userId || !confirmed) throw new Error('No pudimos confirmar la configuración de tu perfil. Vuelve a intentarlo; tus datos se conservan.');
}

function profileRow(value: unknown, userId: string): CloudProfile {
  const row = value as CloudProfile | null;
  if (!row || typeof row.id !== 'string' || !row.id || row.id !== userId || typeof row.email !== 'string' ||
      !['full_name', 'area', 'job_title'].every(key => typeof (row as unknown as Record<string, unknown>)[key] === 'string') ||
      row.management !== undefined && typeof row.management !== 'string' ||
      !['admin', 'inspector'].includes(row.role) || typeof row.enabled !== 'boolean' || row.must_change_password !== undefined && typeof row.must_change_password !== 'boolean' ||
      ['can_create_inspections','can_receive_inspections'].some(key => (row as unknown as Record<string, unknown>)[key] !== undefined && typeof (row as unknown as Record<string, unknown>)[key] !== 'boolean')) {
    throw new Error('No pudimos consultar tu perfil. Comprueba que tu cuenta esté habilitada.');
  }
  return { ...row, must_change_password: row.must_change_password === true };
}

export async function loadCloudProfile(expectedUserId: string, isCurrent: () => boolean): Promise<CloudProfile> {
  if (!navigator.onLine) {
    const cached = await getOfflineCache<CloudProfile>(expectedUserId, 'profile');
    if (!isCurrent() || !cached?.enabled || cached.deleted_at || cached.must_change_password || cached.profile_setup_required) throw new Error('Necesitas conexión para verificar esta cuenta por primera vez.');
    return cached;
  }
  const client = supabaseClient();
  // Validate the session with Auth. Neither the local test account selector nor
  // editable user metadata supplies identity, role or access to this profile.
  const { data: identity, error: identityError } = await client.auth.getUser();
  if (!isCurrent() || identityError || identity.user?.id !== expectedUserId) throw new Error('No pudimos verificar tu sesión. Vuelve a iniciar sesión.');
  const { data, error, status } = await client.from('berry_profiles').select(columns).eq('id', identity.user.id).retry(false).abortSignal(AbortSignal.timeout(12000)).maybeSingle();
  if (error) {
    if (status === 401) throw new Error('Tu sesión ya no es válida. Cierra sesión y vuelve a entrar.');
    if (status === 403 || error.code === '42501') throw new Error('El servidor no autorizó la consulta de tu perfil. Cierra sesión y vuelve a entrar; si continúa, contacta a un administrador.');
    if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error('Este dispositivo está sin conexión. Reconéctate y pulsa Reintentar.');
    throw new Error('El servicio de datos no pudo responder al consultar tu perfil. Tu sesión sigue iniciada. Espera un momento y pulsa Reintentar.');
  }
  const profile = profileRow(data, identity.user.id);
  const verified = { ...profile, profile_setup_required: requiresProfileSetup(profile, identity.user.user_metadata) };
  const previous = await getOfflineCache<CloudProfile>(expectedUserId, 'profile').catch(() => null);
  if (previous && [previous.access_revision !== verified.access_revision, previous.history_access_from !== verified.history_access_from, previous.person_id !== verified.person_id, previous.enabled !== verified.enabled].some(Boolean)) await clearOfflineCache(expectedUserId).catch(() => {});
  await putOfflineCache(expectedUserId, 'profile', verified).catch(() => {});
  return verified;
}

export async function saveCloudProfile(userId: string, values: { full_name: string; area: string; job_title: string; management?: string }, isCurrent: () => boolean): Promise<CloudProfile> {
  const update = { full_name: values.full_name.trim(), area: values.area.trim(), job_title: values.job_title.trim(), ...(values.management !== undefined ? { management: values.management.trim() } : {}) };
  if (!update.full_name || !update.area) throw new Error('Completa tus nombres y apellidos y tu área.');
  if (Object.values(update).some(value => value.length > 250)) throw new Error('Cada campo admite hasta 250 caracteres.');
  const client = supabaseClient();
  const { data: identity, error: identityError } = await client.auth.getUser();
  if (!isCurrent() || identityError || identity.user?.id !== userId) throw new Error('Tu sesión cambió. Vuelve a iniciar sesión antes de guardar.');
  // This allowlist deliberately excludes email, enabled and role. PostgreSQL
  // also enforces column grants, own-row RLS and enabled status on this update.
  const { data, error } = await client.from('berry_profiles').update(update).eq('id', userId).select(columns).maybeSingle();
  if (error || !data) throw new Error('No se guardó el perfil. Revisa tu conexión y que tu cuenta siga habilitada.');
  const result = profileRow(data, userId);
  if (!result.enabled) throw new Error('Tu cuenta está pendiente de habilitación.');
  return result;
}

async function accountRequest(path: string, options: { method?: string; body?: unknown; requestId?: string } = {}) {
  const endpoint = mailEndpoint(path);
  if (!endpoint) throw new Error('La gestión de usuarios aún no está configurada.');
  const { data: { session } } = await supabaseClient().auth.getSession();
  if (!session) throw new Error('Vuelve a iniciar sesión para continuar.');
  let response: Response;
  try {
    response = await fetch(endpoint, { method: options.method || 'GET', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json', ...(options.requestId ? { 'Idempotency-Key': options.requestId } : {}) }, ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }), signal: AbortSignal.timeout(55000), cache: 'no-store', redirect: 'error' });
  } catch { throw new Error('No pudimos confirmar la operación. Conserva los datos y vuelve a intentarlo.'); }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) {
    if (response.status === 404) throw new Error('Falta actualizar el servidor de gestión de usuarios.');
    throw new Error(result?.message || 'No pudimos completar la operación.');
  }
  return result;
}
export async function cloudAccounts(): Promise<CloudProfile[]> {
  const result = await accountRequest('/api/accounts');
  if (!Array.isArray(result.accounts)) throw new Error('No pudimos consultar las cuentas.');
  return result.accounts.map((row: CloudProfile) => profileRow(row, row.id));
}
export async function createCloudAccount(input: { full_name: string; email: string; area: string; job_title: string; management?: string; role: string; supervisor_emails: string[]; can_create_inspections?: boolean; can_receive_inspections?: boolean }, requestId: string): Promise<CloudProfile> {
  const result = await accountRequest('/api/accounts', { method: 'POST', body: input, requestId });
  return profileRow(result.account, result.account?.id);
}
export type NewCloudAccount = Parameters<typeof createCloudAccount>[0];
export type AccountResolutionMode = 'rehire' | 'new_person' | 'restore';
export type AccountMatch = { id: string; person_id: string; email: string; full_name: string; management: string; area: string; job_title: string; deleted_at: string | null; enabled: boolean; access_revision: number; same_email: boolean; owns_email: boolean; can_restore: boolean; can_rehire: boolean; restore_until: string | null; pending?: { mode: AccountResolutionMode; input: NewCloudAccount } | null };
export async function cloudAccountMatches(email: string, full_name: string): Promise<AccountMatch[]> {
  const result = await accountRequest('/api/accounts/matches', { method: 'POST', body: { email, full_name } });
  if (!Array.isArray(result.matches) || result.matches.some((item: AccountMatch) => !item || typeof item.id !== 'string' || typeof item.email !== 'string' || typeof item.full_name !== 'string' || !Number.isSafeInteger(item.access_revision))) throw new Error('No pudimos comprobar las coincidencias. Vuelve a intentarlo.');
  return result.matches;
}
export async function resolveCloudAccount(account: NewCloudAccount, match: AccountMatch, mode: AccountResolutionMode, requestId: string): Promise<CloudProfile> {
  const result = await accountRequest('/api/accounts/resolve', { method: 'POST', body: { account, previousId: match.id, expectedRevision: match.access_revision, mode }, requestId });
  return profileRow(result.account, result.account?.id);
}
export type AccountPermissions = { enabled: boolean; role: 'admin' | 'inspector'; can_create_inspections: boolean; can_receive_inspections: boolean };
export async function manageCloudAccount(account: CloudProfile, permissions: AccountPermissions & { supervisor_emails?: string[] }, action: 'update' | 'delete' = 'update'): Promise<CloudProfile> {
  const result=await accountRequest('/api/accounts/manage',{body:{id:account.id,expectedRevision:account.access_revision,action,permissions},method:'POST'});
  return profileRow(result.account,account.id);
}
export type AdminInspection = { id:string; author_id:string; author:string; email:string; area:string; facility:string; date:string; workflow:string; code:string|null; revision:number; observation_count:number };
export async function cloudAdminInspections(): Promise<AdminInspection[]> {
  const result=await accountRequest('/api/accounts/inspections');
  if(!Array.isArray(result.inspections)) throw new Error('No pudimos consultar las inspecciones.');
  return result.inspections;
}
export async function deleteCloudAdminInspection(inspection: Pick<AdminInspection, 'id' | 'revision'>) {
  await accountRequest('/api/accounts/inspections/delete',{method:'POST',body:{id:inspection.id,expectedRevision:inspection.revision}});
}
export async function changeCloudAccountEmail(account: CloudProfile, email: string, requestId: string): Promise<CloudProfile> {
  const value = email.trim().toLowerCase();
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error('Escribe un correo electrónico válido.');
  const result = await accountRequest('/api/accounts/email', { method: 'POST', body: { id: account.id, expectedRevision: account.access_revision, email: value }, requestId });
  return profileRow(result.account, account.id);
}
export async function changeCloudPassword(password: string) {
  await accountRequest('/api/accounts/password', { method: 'POST', body: { password } });
}

export type AccountAdministrator = { id: string; full_name: string; email: string };
export async function cloudAccountAdministrators(): Promise<AccountAdministrator[]> {
  const { data, error } = await supabaseClient().rpc('berry_account_administrators');
  if (error || !Array.isArray(data) || data.some(row => !row || typeof row.id !== 'string' || typeof row.full_name !== 'string' || typeof row.email !== 'string')) throw new Error('No pudimos consultar los contactos. Vuelve a intentarlo.');
  return data.map(row => ({ id: row.id, full_name: row.full_name, email: row.email }));
}
