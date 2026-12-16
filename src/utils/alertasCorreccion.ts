export type CampoDocente =
  | 'NOMBRE'
  | 'APELLIDO'
  | 'TIPO_DNI'
  | 'DNI'
  | 'CUIL'
  | 'LEGAJO'
  | 'EMAIL_INSTITUCIONAL'
  | 'CORREO'
  | 'FECHA_INGRESO'
  | 'DOMICILIO'
  | 'ANTIG_PREVIA'
  | 'TELEFONOS'
  | 'ESTADO'
  | 'DESIGNACION'
  | 'CARGO'
  | 'FUNCION'
  | 'LICENCIA'
  | 'DOCUMENTACION';

export type EstadoAlertaCorreccion = 'PENDIENTE' | 'RESUELTA' | 'DESCARTADA';

export type EstadoAlertaFiltro = EstadoAlertaCorreccion | 'TODAS';

export const MAX_DESCRIPCION_ALERTA_LENGTH = 500;

export interface CampoDocenteOption {
  code: CampoDocente;
  label: string;
  isMultiItem?: boolean;
}

export const CAMPOS_DOCENTE: readonly CampoDocenteOption[] = [
  { code: 'NOMBRE', label: 'Nombre' },
  { code: 'APELLIDO', label: 'Apellido' },
  { code: 'TIPO_DNI', label: 'Tipo de DNI' },
  { code: 'DNI', label: 'DNI' },
  { code: 'CUIL', label: 'CUIL' },
  { code: 'LEGAJO', label: 'Legajo' },
  { code: 'EMAIL_INSTITUCIONAL', label: 'Email Institucional' },
  { code: 'CORREO', label: 'Correo Personal' },
  { code: 'FECHA_INGRESO', label: 'Fecha de Ingreso' },
  { code: 'DOMICILIO', label: 'Domicilio' },
  { code: 'ANTIG_PREVIA', label: 'Antigüedad Previa' },
  { code: 'TELEFONOS', label: 'Teléfonos' },
  { code: 'ESTADO', label: 'Estado' },
  { code: 'DESIGNACION', label: 'Designación', isMultiItem: true },
  { code: 'CARGO', label: 'Cargo', isMultiItem: true },
  { code: 'FUNCION', label: 'Función', isMultiItem: true },
  { code: 'LICENCIA', label: 'Licencia', isMultiItem: true },
  { code: 'DOCUMENTACION', label: 'Documentación Adjunta', isMultiItem: true },
] as const;

export const CAMPO_DOCENTE_LABEL_MAP: Record<CampoDocente, string> = CAMPOS_DOCENTE.reduce(
  (acc, item) => {
    acc[item.code] = item.label;
    return acc;
  },
  {} as Record<CampoDocente, string>
);

export const getCampoDocenteLabel = (campo?: string | null): string => {
  if (!campo) return '-';
  const key = campo.toUpperCase().trim() as CampoDocente;
  return CAMPO_DOCENTE_LABEL_MAP[key] || campo;
};

export interface AlertaUsuarioResumenDTO {
  id: number;
  username: string;
  nombre: string | null;
  apellido: string | null;
  rol: string | null;
}

export interface AlertaCorreccionResponseDTO {
  id: number;
  docenteId: number;
  docenteNombreCompleto: string;
  campo: CampoDocente | string;
  campoEtiqueta: string;
  referenciaId: number | null;
  valorActual: string | null;
  descripcion: string | null;
  estado: EstadoAlertaCorreccion;
  fechaCreacion: string;
  reportadoPor: AlertaUsuarioResumenDTO | null;
  resueltoPor: AlertaUsuarioResumenDTO | null;
  fechaResolucion: string | null;
  destinatariosNotificados: number | null;
}

export interface NotificarErrorRequestDTO {
  campo: CampoDocente;
  descripcion?: string | null;
  referenciaId?: number | null;
}

export interface ActualizarEstadoAlertaRequestDTO {
  estado: 'RESUELTA' | 'DESCARTADA';
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first?: boolean;
  last?: boolean;
}

export interface ListarAlertasParams {
  estado?: EstadoAlertaCorreccion | null;
  docenteId?: number | null;
  unidadId?: number | null;
  page?: number;
  size?: number;
  sort?: string;
}

export class AlertaApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AlertaApiError';
    this.status = status;
  }
}

const getApiBaseUrl = (): string => import.meta.env.VITE_API_URL || 'http://localhost:8081';

const buildAuthHeaders = (withJson = false): Record<string, string> => {
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = {};
  if (withJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
};

const extractErrorMessage = async (res: Response, fallback: string): Promise<string> => {
  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as { message?: string; error?: string };
      if (data?.message && typeof data.message === 'string' && data.message.trim()) {
        return data.message.trim();
      }
      if (data?.error && typeof data.error === 'string' && data.error.trim()) {
        return data.error.trim();
      }
    } else {
      const text = (await res.text()).trim();
      if (text) return text;
    }
  } catch {
    // ignore parse errors
  }
  return fallback;
};

export const notificarErrorDocente = async (
  docenteId: number,
  payload: NotificarErrorRequestDTO,
  onLogout?: () => void
): Promise<AlertaCorreccionResponseDTO> => {
  const res = await fetch(`${getApiBaseUrl()}/api/docentes/${docenteId}/notificar-error`, {
    method: 'POST',
    headers: buildAuthHeaders(true),
    body: JSON.stringify({
      campo: payload.campo,
      ...(payload.descripcion?.trim() ? { descripcion: payload.descripcion.trim() } : {}),
      ...(payload.referenciaId != null ? { referenciaId: payload.referenciaId } : {}),
    }),
  });

  if (res.status === 401) {
    onLogout?.();
    throw new AlertaApiError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!res.ok) {
    const defaultMsg =
      res.status === 409
        ? 'Ya existe una alerta pendiente para este docente y campo.'
        : res.status === 403
          ? 'No tenés permisos para notificar errores en este docente.'
          : res.status === 404
            ? 'No se encontró el docente indicado.'
            : 'No se pudo registrar la notificación de error.';
    const message = await extractErrorMessage(res, defaultMsg);
    throw new AlertaApiError(message, res.status);
  }

  return (await res.json()) as AlertaCorreccionResponseDTO;
};

export const fetchAlertasCorreccion = async (
  params: ListarAlertasParams = {},
  signal?: AbortSignal,
  onLogout?: () => void
): Promise<PageResponse<AlertaCorreccionResponseDTO>> => {
  const query = new URLSearchParams();
  if (params.estado) {
    query.set('estado', params.estado);
  }
  if (params.docenteId != null && Number.isFinite(params.docenteId)) {
    query.set('docenteId', String(params.docenteId));
  }
  if (params.unidadId != null && Number.isFinite(params.unidadId)) {
    query.set('unidadId', String(params.unidadId));
  }
  query.set('page', String(params.page ?? 0));
  query.set('size', String(params.size ?? 20));
  query.set('sort', params.sort || 'fechaCreacion,desc');

  const res = await fetch(`${getApiBaseUrl()}/api/alertas-correccion?${query.toString()}`, {
    headers: buildAuthHeaders(false),
    signal,
  });

  if (res.status === 401) {
    onLogout?.();
    throw new AlertaApiError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!res.ok) {
    const defaultMsg =
      res.status === 403
        ? 'No tenés permisos para consultar las alertas de corrección.'
        : 'No se pudieron cargar las alertas de corrección.';
    const message = await extractErrorMessage(res, defaultMsg);
    throw new AlertaApiError(message, res.status);
  }

  const data = (await res.json()) as Partial<PageResponse<AlertaCorreccionResponseDTO>>;
  return {
    content: Array.isArray(data.content) ? data.content : [],
    totalElements: typeof data.totalElements === 'number' ? data.totalElements : 0,
    totalPages: typeof data.totalPages === 'number' ? data.totalPages : 0,
    number: typeof data.number === 'number' ? data.number : (params.page ?? 0),
    size: typeof data.size === 'number' ? data.size : (params.size ?? 20),
    first: data.first,
    last: data.last,
  };
};

export const actualizarEstadoAlerta = async (
  alertaId: number,
  estado: 'RESUELTA' | 'DESCARTADA',
  onLogout?: () => void
): Promise<AlertaCorreccionResponseDTO> => {
  const body: ActualizarEstadoAlertaRequestDTO = { estado };
  const res = await fetch(`${getApiBaseUrl()}/api/alertas-correccion/${alertaId}/estado`, {
    method: 'PATCH',
    headers: buildAuthHeaders(true),
    body: JSON.stringify(body),
  });

  if (res.status === 401) {
    onLogout?.();
    throw new AlertaApiError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!res.ok) {
    const defaultMsg =
      res.status === 409
        ? 'Esta alerta ya fue resuelta o descartada y no puede modificarse.'
        : res.status === 403
          ? 'No tenés permisos para actualizar esta alerta.'
          : res.status === 404
            ? 'No se encontró la alerta indicada.'
            : 'No se pudo actualizar el estado de la alerta.';
    const message = await extractErrorMessage(res, defaultMsg);
    throw new AlertaApiError(message, res.status);
  }

  return (await res.json()) as AlertaCorreccionResponseDTO;
};

export const formatAlertaDateTime = (raw?: string | null): string => {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

export const formatUsuarioResumen = (user?: AlertaUsuarioResumenDTO | null): string => {
  if (!user) return '—';
  const apellido = user.apellido?.trim() || '';
  const nombre = user.nombre?.trim() || '';
  if (apellido && nombre) return `${apellido}, ${nombre}`;
  if (nombre || apellido) return nombre || apellido;
  return user.username || '—';
};

export const formatRolAlertaLabel = (rol?: string | null): string => {
  if (!rol) return '';
  const upper = rol.toUpperCase().replace(/^ROLE_/, '').trim();
  const map: Record<string, string> = {
    DOCENTE: 'Docente',
    AUDITOR: 'Auditor',
    ADMIN_GLOBAL: 'Admin Global',
    ADMINISTRADOR_GLOBAL: 'Admin Global',
    ADMIN_UNIDAD: 'Admin de Unidad',
    ADMIN_DE_UNIDAD: 'Admin de Unidad',
    ADMINISTRADOR_DE_UNIDAD: 'Admin de Unidad',
  };
  return map[upper] || rol;
};

export const formatEstadoAlertaLabel = (estado?: EstadoAlertaCorreccion | string | null): string => {
  if (!estado) return '—';
  const upper = estado.toUpperCase().trim();
  if (upper === 'PENDIENTE') return 'Pendiente';
  if (upper === 'RESUELTA') return 'Resuelta';
  if (upper === 'DESCARTADA') return 'Descartada';
  return estado;
};
