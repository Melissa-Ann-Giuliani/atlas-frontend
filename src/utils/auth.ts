/**
 * Helper utilities for checking user roles, JWT expiration, session cleanup,
 * and global 401 handling from JWT token in localStorage.
 */
export const AUTH_EXPIRED_EVENT = 'atlas:auth-expired';
export const ATLAS_NAVIGATE_EVENT = 'atlas:navigate';
export const PROFILE_UPDATED_EVENT = 'atlas:profile-updated';
export const MUST_CHANGE_PASSWORD_EVENT = 'atlas:must-change-password';
export const USER_PROFILE_CACHE_KEY = 'atlas_user_profile_summary';
export const USER_ROLE_STORAGE_KEY = 'atlas_user_role';
export const MUST_CHANGE_PASSWORD_STORAGE_KEY = 'atlas_debe_cambiar_contrasenia';
export const LOGIN_NOTICE_STORAGE_KEY = 'atlas_login_notice';

const SESSION_STORAGE_KEYS = [
  'atlas_selected_docente',
  'atlas_selected_cargo',
  'atlas_selected_licencia',
  'atlas_cargo_history',
  'atlas_listado_tab',
  'atlas_listado_initial_filters',
  'atlas_historial_initial_responsable',
  'atlas_new_user_initial_role',
  'atlas_new_user_return_page',
  'atlas_alta_cargo_return_page',
  'atlas_redesignacion_data',
  'atlas_tramites_tab',
  'atlas_selected_renuncia_id',
  USER_PROFILE_CACHE_KEY,
] as const;

export const getParsedToken = (rawToken?: string | null): any | null => {
  try {
    const token = rawToken !== undefined ? rawToken : localStorage.getItem('token');
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const jsonPayload = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
};

export const getTokenExpirationMs = (rawToken?: string | null): number | null => {
  const parsed = getParsedToken(rawToken);
  if (!parsed || typeof parsed.exp !== 'number' || !Number.isFinite(parsed.exp)) {
    return null;
  }
  return parsed.exp * 1000;
};

export const isTokenExpired = (rawToken?: string | null): boolean => {
  const expMs = getTokenExpirationMs(rawToken);
  if (expMs === null) return true;
  return Date.now() >= expMs;
};

export const clearSession = (): void => {
  localStorage.removeItem('token');
  localStorage.removeItem(USER_ROLE_STORAGE_KEY);
  localStorage.removeItem(MUST_CHANGE_PASSWORD_STORAGE_KEY);
  SESSION_STORAGE_KEYS.forEach((key) => sessionStorage.removeItem(key));
};

export const setMustChangePassword = (mustChange: boolean): void => {
  try {
    if (mustChange) {
      localStorage.setItem(MUST_CHANGE_PASSWORD_STORAGE_KEY, 'true');
    } else {
      localStorage.removeItem(MUST_CHANGE_PASSWORD_STORAGE_KEY);
    }
    window.dispatchEvent(
      new CustomEvent(MUST_CHANGE_PASSWORD_EVENT, { detail: { mustChange } })
    );
  } catch {
    // ignore storage errors
  }
};

export const getMustChangePassword = (): boolean => {
  try {
    return localStorage.getItem(MUST_CHANGE_PASSWORD_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setLoginNotice = (message: string): void => {
  try {
    sessionStorage.setItem(LOGIN_NOTICE_STORAGE_KEY, message);
  } catch {
    // ignore storage errors
  }
};

export const consumeLoginNotice = (): string | null => {
  try {
    const message = sessionStorage.getItem(LOGIN_NOTICE_STORAGE_KEY);
    if (message) {
      sessionStorage.removeItem(LOGIN_NOTICE_STORAGE_KEY);
      return message;
    }
    return null;
  } catch {
    return null;
  }
};

export const saveUserRoleFromLogin = (role?: unknown): void => {
  const extracted = extractRoleString(role);
  if (extracted) {
    localStorage.setItem(USER_ROLE_STORAGE_KEY, extracted);
  } else {
    localStorage.removeItem(USER_ROLE_STORAGE_KEY);
  }
};

export const notifyUnauthorized = (): void => {
  clearSession();
  window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
};

let isFetchInterceptorInstalled = false;

export const installAuthFetchInterceptor = (): void => {
  if (isFetchInterceptorInstalled || typeof window === 'undefined') return;
  isFetchInterceptorInstalled = true;

  const originalFetch = window.fetch.bind(window);
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const response = await originalFetch(input, init);

    if (response.status === 401) {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      const isPublicAuthEndpoint =
        url.includes('/api/auth/login') ||
        url.includes('/api/auth/reset-password') ||
        url.includes('/api/auth/change-password');
      const isBackendRequest = url.startsWith(apiUrl) || url.includes('/api/');

      if (isBackendRequest && !isPublicAuthEndpoint) {
        notifyUnauthorized();
      }
    }

    return response;
  };
};

const extractRoleString = (value: unknown): string | null => {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = extractRoleString(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    return (
      extractRoleString(rec.authority) ??
      extractRoleString(rec.rol) ??
      extractRoleString(rec.role) ??
      extractRoleString(rec.nombre) ??
      extractRoleString(rec.name)
    );
  }
  return null;
};

export const getUserRole = (): string | null => {
  const parsed = getParsedToken();
  if (parsed) {
    const fromJwt =
      extractRoleString(parsed.rol) ??
      extractRoleString(parsed.role) ??
      extractRoleString(parsed.roles) ??
      extractRoleString(parsed.authorities);
    if (fromJwt) return fromJwt;
  }

  try {
    const stored = localStorage.getItem(USER_ROLE_STORAGE_KEY);
    if (stored && stored.trim()) return stored.trim();
  } catch {
    // ignore storage errors
  }

  return null;
};

export const isGlobalAdmin = (): boolean => {
  const role = getUserRole();
  if (!role) return false;
  const upper = role.toUpperCase().trim();
  return (
    upper === 'ADMIN_GLOBAL' ||
    upper === 'ROLE_ADMIN_GLOBAL' ||
    upper === 'ADMIN GLOBAL' ||
    upper === 'ADMINISTRADOR_GLOBAL' ||
    upper === 'ADMINISTRADOR GLOBAL' ||
    upper === 'ROLE_ADMINISTRADOR_GLOBAL'
  );
};

export const isUnitAdmin = (): boolean => {
  const role = getUserRole();
  if (!role) return false;
  const upper = role.toUpperCase().trim();
  return (
    upper === 'ADMIN_UNIDAD' ||
    upper === 'ROLE_ADMIN_UNIDAD' ||
    upper === 'ADMIN_DE_UNIDAD' ||
    upper === 'ROLE_ADMIN_DE_UNIDAD' ||
    upper === 'ADMIN DE UNIDAD' ||
    upper === 'ADMIN UNIDAD' ||
    upper === 'ADMINISTRADOR_DE_UNIDAD' ||
    upper === 'ROLE_ADMINISTRADOR_DE_UNIDAD' ||
    upper === 'ADMINISTRADOR DE UNIDAD' ||
    upper === 'ADMINISTRADOR UNIDAD' ||
    upper === 'ROLE_ADMINISTRADOR_UNIDAD'
  );
};

export const isAuditor = (): boolean => {
  const role = getUserRole();
  if (!role) return false;
  const upper = role.toUpperCase().trim();
  return upper === 'AUDITOR' || upper === 'ROLE_AUDITOR';
};

export const isDocente = (): boolean => {
  const role = getUserRole();
  if (!role) return false;
  const upper = role.toUpperCase().trim();
  return upper === 'DOCENTE' || upper === 'ROLE_DOCENTE';
};

export const canImportUsers = (): boolean => {
  return isGlobalAdmin() || isUnitAdmin();
};

export interface UserUnitInfo {
  unidadId: number | null;
  unidadNombre: string | null;
  tipoUnidadId: number | null;
  tipoUnidadNombre: string | null;
}

export const getUserUnitInfo = (): UserUnitInfo => {
  const parsed = getParsedToken();
  if (!parsed) {
    return { unidadId: null, unidadNombre: null, tipoUnidadId: null, tipoUnidadNombre: null };
  }
  const unidadId = parsed.unidadId ?? parsed.unidad_id ?? parsed.unitId ?? null;
  const unidadNombre = parsed.unidadNombre ?? parsed.unidad_nombre ?? null;
  const tipoUnidadId = parsed.tipoUnidadId ?? parsed.tipo_unidad_id ?? null;
  const tipoUnidadNombre = parsed.tipoUnidadNombre ?? parsed.tipo_unidad_nombre ?? null;

  return {
    unidadId: unidadId !== null ? Number(unidadId) : null,
    unidadNombre: unidadNombre ? String(unidadNombre) : null,
    tipoUnidadId: tipoUnidadId !== null ? Number(tipoUnidadId) : null,
    tipoUnidadNombre: tipoUnidadNombre ? String(tipoUnidadNombre) : null,
  };
};

export interface CurrentTokenUser {
  id: number | null;
  username: string | null;
  nombre: string | null;
  apellido: string | null;
  correo: string | null;
  cargo: string | null;
  fechaIngreso: string | null;
  rol: string | null;
  iatMs: number | null;
  expMs: number | null;
}

export const getCurrentUserFromToken = (): CurrentTokenUser => {
  const parsed = getParsedToken();
  if (!parsed) {
    return {
      id: null,
      username: null,
      nombre: null,
      apellido: null,
      correo: null,
      cargo: null,
      fechaIngreso: null,
      rol: null,
      iatMs: null,
      expMs: null,
    };
  }

  const rawId = parsed.usuarioId ?? parsed.userId ?? parsed.id ?? null;
  const parsedId = rawId !== null && !Number.isNaN(Number(rawId)) ? Number(rawId) : null;

  return {
    id: parsedId,
    username: parsed.username ? String(parsed.username) : parsed.sub ? String(parsed.sub) : null,
    nombre: parsed.nombre ? String(parsed.nombre) : parsed.firstName ? String(parsed.firstName) : null,
    apellido: parsed.apellido ? String(parsed.apellido) : parsed.lastName ? String(parsed.lastName) : null,
    correo: parsed.correo ? String(parsed.correo) : parsed.email ? String(parsed.email) : null,
    cargo:
      parsed.cargoNombre ?? parsed.cargo ?? parsed.cargoAdNombre ?? parsed.cargoAudNombre
        ? String(parsed.cargoNombre ?? parsed.cargo ?? parsed.cargoAdNombre ?? parsed.cargoAudNombre)
        : null,
    fechaIngreso:
      parsed.fechaIngreso ?? parsed.fechaCreacion
        ? String(parsed.fechaIngreso ?? parsed.fechaCreacion)
        : null,
    rol: getUserRole(),
    iatMs: typeof parsed.iat === 'number' && Number.isFinite(parsed.iat) ? parsed.iat * 1000 : null,
    expMs: typeof parsed.exp === 'number' && Number.isFinite(parsed.exp) ? parsed.exp * 1000 : null,
  };
};

export interface UserProfileSummary {
  nombre?: string | null;
  apellido?: string | null;
  username?: string | null;
}

export const setCachedUserProfileSummary = (summary: UserProfileSummary): void => {
  try {
    sessionStorage.setItem(USER_PROFILE_CACHE_KEY, JSON.stringify(summary));
    window.dispatchEvent(new CustomEvent(PROFILE_UPDATED_EVENT, { detail: summary }));
  } catch {
    // ignore storage errors
  }
};

export const getCachedUserInitial = (): string => {
  try {
    const raw = sessionStorage.getItem(USER_PROFILE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfileSummary;
      const source = parsed.nombre?.trim() || parsed.apellido?.trim() || parsed.username?.trim();
      if (source) return source.charAt(0).toUpperCase();
    }
  } catch {
    // ignore storage errors
  }

  const tokenUser = getCurrentUserFromToken();
  const source = tokenUser.nombre?.trim() || tokenUser.apellido?.trim() || tokenUser.username?.trim();
  return source ? source.charAt(0).toUpperCase() : 'U';
};

export const requestNavigation = (page: string, data?: unknown): void => {
  window.dispatchEvent(new CustomEvent(ATLAS_NAVIGATE_EVENT, { detail: { page, data } }));
};
