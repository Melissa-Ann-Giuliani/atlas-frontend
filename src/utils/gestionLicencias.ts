import type { SaldoLicenciaDTO, SaldoMotivoLicenciaDTO } from './saldoLicencias';

export type { SaldoLicenciaDTO, SaldoMotivoLicenciaDTO };

export type EstadoLicencia = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'FINALIZADA';
export type EstadoLicenciaFiltro = EstadoLicencia | 'TODAS';

export interface LicenciaListadoItemDTO {
  id: number;
  nroResolucion: string;
  motivoId?: number;
  motivoNombre: string;
  docenteId?: number;
  docenteNombreCompleto: string;
  fechaInicio: string;
  fechaFin: string;
  diasUsados: number;
  diasRestantes?: number | null;
  estado: string;
}

export const MAX_NRO_RESOLUCION_LENGTH = 20;
export const MAX_MOTIVO_RECHAZO_LENGTH = 500;

export interface LicenciaSolicitudListDTO {
  id: number;
  nroResolucion: string | null;
  docenteId: number;
  docenteLegajo: number | null;
  docenteNombreCompleto: string;
  unidadNombre: string | null;
  motivoId: number | null;
  motivoNombre: string;
  fechaInicio: string | null;
  fechaFinEstim: string | null;
  fechaFin: string | null;
  cantidadDias: number | null;
  estado: EstadoLicencia | string;
  tieneAdjuntos: boolean;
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

export interface LicenciaCargoDetalleDTO {
  id?: number;
  codigo?: number | string | null;
  origen?: string | null;
  categoria?: string | null;
  dedicacion?: string | null;
  caracter?: string | null;
  estado?: string | null;
  unidadNombre?: string | null;
}

export interface LicenciaArchivoAdjuntoDTO {
  id?: number;
  nombreOriginal?: string | null;
  nombreEncriptado?: string | null;
  fechaSubida?: string | null;
  tamano?: number | null;
  tipoContenido?: string | null;
}

export interface LicenciaDetailDTO {
  id: number;
  nroResolucion: string | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  fechaFinEstim: string | null;
  cantidadDias: number | null;
  estado: EstadoLicencia | string;
  motivoId?: number | null;
  motivoNombre?: string | null;
  motivoDiasCorresp?: number | null;
  docenteId?: number | null;
  docenteLegajo?: number | null;
  docenteNombreCompleto?: string | null;
  docenteDni?: string | number | null;
  docenteCuil?: string | number | null;
  docenteEmail?: string | null;
  docenteTelefonos?: string | string[] | null;
  designacionId?: number | null;
  designacionNroResolucion?: string | number | null;
  designacionFechaInicio?: string | null;
  designacionFechaFin?: string | null;
  designacionEstado?: string | null;
  unidadId?: number | null;
  unidadNombre?: string | null;
  observaciones?: string | null;
  motivoRechazo?: string | null;
  cargosDetalle?: LicenciaCargoDetalleDTO[] | null;
  documentacionAdjunta?: LicenciaArchivoAdjuntoDTO[] | null;
  diasRestantesPeriodo?: number | null;
  saldoLicenciaDocente?: SaldoLicenciaDTO | null;
}

export interface GestionLicenciaResponseDTO {
  id: number;
  estado: EstadoLicencia | string;
  nroResolucion: string | null;
  aprobadoPorNombre?: string | null;
  fechaEmision?: string | null;
  estadoAplicadoInmediatamente?: boolean;
  detalle: LicenciaDetailDTO;
  mensaje: string;
}

export interface SolicitudesLicenciasQuery {
  estado?: EstadoLicenciaFiltro;
  search?: string;
  motivoId?: string | number;
  fechaDesde?: string;
  fechaHasta?: string;
  unidadId?: string | number;
  page?: number;
  size?: number;
}

export interface UnidadOption {
  id: number;
  nombre: string;
}

export class ApiRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

const getApiBaseUrl = (): string => import.meta.env.VITE_API_URL || 'http://localhost:8081';

const getAuthHeaders = (extra?: Record<string, string>): Record<string, string> => {
  const token = localStorage.getItem('token');
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
};

const extractBackendErrorMessage = async (
  response: Response,
  fallback: string
): Promise<string> => {
  try {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = await response.json();
      const detail = body?.message || body?.mensaje || body?.error || body?.detail;
      if (typeof detail === 'string' && detail.trim()) {
        return detail.trim();
      }
    } else {
      const text = await response.text();
      if (text && text.trim().length > 0 && text.trim().length < 300 && !text.trim().startsWith('<')) {
        return text.trim();
      }
    }
  } catch {
    // fallback
  }
  return fallback;
};

export const normalizeEstadoLicencia = (estado?: string | null): string => {
  if (!estado) return 'PENDIENTE';
  const upper = estado.trim().toUpperCase();
  if (upper === 'ACTIVA' || upper === 'ACTIVO') return 'APROBADA';
  if (upper === 'FINALIZADO') return 'FINALIZADA';
  return upper;
};

export const isLicenciaImprimible = (estado?: string | null): boolean => {
  const norm = normalizeEstadoLicencia(estado);
  return norm === 'APROBADA' || norm === 'FINALIZADA';
};

export const formatEstadoLicenciaLabel = (estado?: string | null): string => {
  const norm = normalizeEstadoLicencia(estado);
  switch (norm) {
    case 'PENDIENTE':
      return 'Pendiente';
    case 'APROBADA':
      return 'Aprobada';
    case 'RECHAZADA':
      return 'Rechazada';
    case 'FINALIZADA':
      return 'Finalizada';
    default:
      return estado || 'Pendiente';
  }
};

export const formatDateShortEs = (isoDate?: string | null): string => {
  if (!isoDate) return '—';
  const clean = isoDate.split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
};

export const formatDateTimeEs = (isoDateTime?: string | null): string => {
  if (!isoDateTime) return '—';
  const [datePart, timePart] = isoDateTime.split('T');
  const formattedDate = formatDateShortEs(datePart);
  if (!timePart) return formattedDate;
  const hhmm = timePart.slice(0, 5);
  return `${formattedDate} ${hhmm} hs`;
};

export const formatBytesDisplay = (bytes?: number | null): string => {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const splitNombreCompleto = (
  nombreCompleto?: string | null
): { apellido: string; nombre: string } => {
  const clean = (nombreCompleto || '').trim();
  if (!clean) return { apellido: '', nombre: '' };
  if (clean.includes(',')) {
    const [ap, ...rest] = clean.split(',');
    return { apellido: ap.trim(), nombre: rest.join(',').trim() };
  }
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return { apellido: parts[0], nombre: '' };
  return {
    apellido: parts[0],
    nombre: parts.slice(1).join(' '),
  };
};

export const formatDocenteCardHeading = (nombreCompleto?: string | null): string => {
  const { apellido, nombre } = splitNombreCompleto(nombreCompleto);
  if (apellido && nombre) return `${apellido.toUpperCase()}, ${nombre}`;
  return (nombreCompleto || 'Sin docente').trim();
};

export const fetchSolicitudesLicencias = async (
  params: SolicitudesLicenciasQuery,
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<PageResponse<LicenciaSolicitudListDTO>> => {
  const qs = new URLSearchParams();
  if (params.estado) qs.set('estado', params.estado);
  if (params.search && params.search.trim()) qs.set('search', params.search.trim());
  if (params.motivoId !== undefined && params.motivoId !== '') {
    qs.set('motivoId', String(params.motivoId));
  }
  if (params.fechaDesde) qs.set('fechaDesde', params.fechaDesde);
  if (params.fechaHasta) qs.set('fechaHasta', params.fechaHasta);
  if (params.unidadId !== undefined && params.unidadId !== '') {
    qs.set('unidadId', String(params.unidadId));
  }
  qs.set('page', String(params.page ?? 0));
  qs.set('size', String(params.size ?? 10));

  const response = await fetch(`${getApiBaseUrl()}/api/licencias/solicitudes?${qs.toString()}`, {
    headers: getAuthHeaders(),
    signal,
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new ApiRequestError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!response.ok) {
    const defaultMsg =
      response.status === 403
        ? 'No tenés permisos para consultar las solicitudes de licencia.'
        : `No se pudieron cargar las solicitudes de licencia (error ${response.status}).`;
    const msg = await extractBackendErrorMessage(response, defaultMsg);
    throw new ApiRequestError(msg, response.status);
  }

  const data = await response.json();
  return {
    content: Array.isArray(data?.content) ? data.content : [],
    totalElements: typeof data?.totalElements === 'number' ? data.totalElements : 0,
    totalPages: typeof data?.totalPages === 'number' ? data.totalPages : 0,
    number: typeof data?.number === 'number' ? data.number : (params.page ?? 0),
    size: typeof data?.size === 'number' ? data.size : (params.size ?? 10),
    first: data?.first,
    last: data?.last,
  };
};

export const fetchLicenciaDetalle = async (
  id: number,
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<LicenciaDetailDTO> => {
  const response = await fetch(`${getApiBaseUrl()}/api/licencias/${id}`, {
    headers: getAuthHeaders(),
    signal,
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new ApiRequestError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!response.ok) {
    const defaultMsg =
      response.status === 403
        ? 'No tenés permisos para ver esta solicitud de licencia.'
        : response.status === 404
          ? 'La solicitud de licencia no fue encontrada.'
          : `No se pudo cargar el detalle de la licencia (error ${response.status}).`;
    const msg = await extractBackendErrorMessage(response, defaultMsg);
    throw new ApiRequestError(msg, response.status);
  }

  return (await response.json()) as LicenciaDetailDTO;
};

export const aprobarSolicitudLicencia = async (
  id: number,
  nroResolucion?: string,
  onUnauthorized?: () => void
): Promise<GestionLicenciaResponseDTO> => {
  const trimmed = nroResolucion?.trim() || '';
  const body = trimmed ? { nroResolucion: trimmed } : {};

  const response = await fetch(`${getApiBaseUrl()}/api/licencias/${id}/aprobar`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new ApiRequestError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!response.ok) {
    const defaultMsg =
      response.status === 400
        ? 'No se cumplen las condiciones o validaciones para aprobar la solicitud.'
        : response.status === 403
          ? 'No tenés permisos para aprobar esta solicitud de licencia.'
          : response.status === 404
            ? 'La solicitud de licencia no fue encontrada.'
            : response.status === 409
              ? 'La solicitud ya no está pendiente o se superpone con otra licencia aprobada.'
              : `No se pudo aprobar la solicitud (error ${response.status}).`;
    const msg = await extractBackendErrorMessage(response, defaultMsg);
    throw new ApiRequestError(msg, response.status);
  }

  return (await response.json()) as GestionLicenciaResponseDTO;
};

export const rechazarSolicitudLicencia = async (
  id: number,
  motivoRechazo?: string,
  onUnauthorized?: () => void
): Promise<GestionLicenciaResponseDTO> => {
  const trimmed = motivoRechazo?.trim() || '';
  const body = trimmed ? { motivoRechazo: trimmed } : {};

  const response = await fetch(`${getApiBaseUrl()}/api/licencias/${id}/rechazar`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new ApiRequestError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!response.ok) {
    const defaultMsg =
      response.status === 400
        ? 'Los datos ingresados para el rechazo no son válidos.'
        : response.status === 403
          ? 'No tenés permisos para rechazar esta solicitud de licencia.'
          : response.status === 404
            ? 'La solicitud de licencia no fue encontrada.'
            : response.status === 409
              ? 'La solicitud ya no se encuentra en estado pendiente.'
              : `No se pudo rechazar la solicitud (error ${response.status}).`;
    const msg = await extractBackendErrorMessage(response, defaultMsg);
    throw new ApiRequestError(msg, response.status);
  }

  return (await response.json()) as GestionLicenciaResponseDTO;
};

export const downloadArchivoLicencia = async (
  nombreEncriptado: string,
  nombreOriginal?: string | null,
  onUnauthorized?: () => void
): Promise<void> => {
  const response = await fetch(
    `${getApiBaseUrl()}/api/archivos/descargar/${encodeURIComponent(nombreEncriptado)}`,
    {
      headers: getAuthHeaders(),
    }
  );

  if (response.status === 401) {
    onUnauthorized?.();
    throw new ApiRequestError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!response.ok) {
    const msg = await extractBackendErrorMessage(
      response,
      `No se pudo descargar el archivo adjunto (error ${response.status}).`
    );
    throw new ApiRequestError(msg, response.status);
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = nombreOriginal?.trim() || nombreEncriptado;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
};

export const fetchUnidadesCatalog = async (
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<UnidadOption[]> => {
  const response = await fetch(`${getApiBaseUrl()}/api/unidades`, {
    headers: getAuthHeaders(),
    signal,
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new ApiRequestError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!response.ok) {
    return [];
  }

  const raw = await response.json();
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.content)
      ? raw.content
      : [];

  return list
    .map((u): UnidadOption | null => {
      if (!u || typeof u !== 'object') return null;
      const rec = u as Record<string, unknown>;
      const id = Number(rec.unidadId ?? rec.id);
      if (!Number.isFinite(id) || id <= 0) return null;
      const nombre = String(rec.unidadNombre ?? rec.nombre ?? `Unidad #${id}`).trim();
      return { id, nombre };
    })
    .filter((u): u is UnidadOption => u !== null)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
};
