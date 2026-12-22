import {
  ApiRequestError,
  fetchUnidadesCatalog,
  formatBytesDisplay,
  formatDateShortEs,
  formatDateTimeEs,
  type PageResponse,
  type UnidadOption,
} from './gestionLicencias';

export {
  ApiRequestError,
  fetchUnidadesCatalog,
  formatBytesDisplay,
  formatDateShortEs,
  formatDateTimeEs,
  type PageResponse,
  type UnidadOption,
};

export const MAX_NRO_RESOLUCION_RENUNCIA = 20;
export const MAX_OBSERVACIONES_RENUNCIA = 500;

export type EstadoRenuncia = 'PARTE_NOVEDADES' | 'RESUELTA' | 'EFECTIVA';

export interface MotivoRenuncia {
  id: number;
  nombre: string;
}

export interface RenunciaCreateRequest {
  docenteId: number;
  designacionId: number;
  motivoId: number;
  fechaEfectiva: string;
  nroResolucion: string;
  esParteNovedades?: boolean;
  observaciones?: string;
}

export interface RenunciaResolucionRequest {
  nroResolucion: string;
  fechaEfectiva?: string;
}

export interface RenunciaListDTO {
  renunciaId: number;
  nroResolucion: string;
  estado: EstadoRenuncia | string;
  fecha: string;
  fechaEfectiva: string;
  motivoId: number;
  motivoNombre: string;
  docenteId: number;
  docenteLegajo: number | null;
  docenteNombreCompleto: string;
  designacionId: number;
  unidadId: number | null;
  unidadNombre: string | null;
}

export interface RenunciaCargoDetalleDTO {
  id?: number;
  codigo?: number | string | null;
  categoria?: string | null;
  dedicacion?: string | null;
  caracter?: string | null;
  estado?: string | null;
  unidadNombre?: string | null;
}

export interface RenunciaArchivoAdjuntoDTO {
  id?: number;
  nombreOriginal?: string | null;
  nombreEncriptado?: string | null;
  fechaSubida?: string | null;
  tamano?: number | null;
  tipoContenido?: string | null;
}

export interface RenunciaDetailDTO {
  renunciaId: number;
  nroResolucion: string;
  estado: EstadoRenuncia | string;
  fecha: string;
  fechaEfectiva: string;
  observaciones?: string | null;
  motivoId: number;
  motivoNombre: string;
  docenteId: number;
  docenteLegajo?: number | null;
  docenteNombreCompleto: string;
  docenteDni?: number | string | null;
  docenteCuil?: number | string | null;
  docenteEmail?: string | null;
  designacionId: number;
  designacionNroResolucion?: string | number | null;
  designacionFechaInicio?: string | null;
  designacionFechaFin?: string | null;
  designacionEstado?: string | null;
  unidadId?: number | null;
  unidadNombre?: string | null;
  cargosDetalle?: RenunciaCargoDetalleDTO[] | null;
  registradoPorNombre?: string | null;
  fechaEmision?: string | null;
  documentacionAdjunta?: RenunciaArchivoAdjuntoDTO[] | null;
}

export interface RenunciasQueryParams {
  docenteId?: number | string;
  motivoId?: number | string;
  unidadId?: number | string;
  estado?: EstadoRenuncia | string;
  fechaDesde?: string;
  fechaHasta?: string;
  page?: number;
  size?: number;
}

export interface DocenteSearchOption {
  id: number;
  legajo: number | null;
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  dni: number | string | null;
  estado: string;
  unidadNombre: string | null;
}

export interface DocenteDesignacionOption {
  designacionId: number;
  cargoId?: number;
  nroCargo?: number;
  nroResolucion?: string | number;
  categoria?: string;
  dedicacion?: string;
  caracter?: string;
  origen?: string;
  estado: string;
  fechaInicio?: string;
  fechaFin?: string;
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

export const normalizeEstadoRenuncia = (estado?: string | null): string => {
  if (!estado) return 'EFECTIVA';
  return estado.trim().toUpperCase();
};

export const formatEstadoRenunciaLabel = (estado?: string | null): string => {
  const norm = normalizeEstadoRenuncia(estado);
  switch (norm) {
    case 'PARTE_NOVEDADES':
      return 'Parte de Novedades';
    case 'RESUELTA':
      return 'Resuelta';
    case 'EFECTIVA':
      return 'Efectiva';
    default:
      return estado || 'Sin estado';
  }
};

export const getEstadoRenunciaVariant = (
  estado?: string | null
): 'parte' | 'resuelta' | 'efectiva' => {
  const norm = normalizeEstadoRenuncia(estado);
  if (norm === 'PARTE_NOVEDADES') return 'parte';
  if (norm === 'RESUELTA') return 'resuelta';
  return 'efectiva';
};

export const parseIsoToLocalDate = (iso?: string | null): Date | null => {
  if (!iso) return null;
  const clean = iso.trim().split('T')[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const [y, m, d] = clean.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return null;
  }
  return date;
};

export const formatLocalDateToIso = (date: Date | null): string => {
  if (!date || Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const formatMotivoRenunciaLabel = (nombre?: string | null): string => {
  const trimmed = (nombre ?? '').trim();
  if (!trimmed) return '';
  if (/^cese de actividad en caso de baja por sanci[oó]n$/i.test(trimmed)) {
    return 'Cese de actividad';
  }
  return trimmed;
};

const normalizeRenunciaListItem = (item: RenunciaListDTO): RenunciaListDTO => ({
  ...item,
  motivoNombre: formatMotivoRenunciaLabel(item.motivoNombre),
});

const normalizeRenunciaDetail = (detail: RenunciaDetailDTO): RenunciaDetailDTO => ({
  ...detail,
  motivoNombre: formatMotivoRenunciaLabel(detail.motivoNombre),
});

/**
 * GET /api/motivos-renuncia
 */
export const fetchMotivosRenuncia = async (
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<MotivoRenuncia[]> => {
  const response = await fetch(`${getApiBaseUrl()}/api/motivos-renuncia`, {
    headers: getAuthHeaders(),
    signal,
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new ApiRequestError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!response.ok) {
    const msg = await extractBackendErrorMessage(
      response,
      `No se pudieron cargar los motivos de renuncia (error ${response.status}).`
    );
    throw new ApiRequestError(msg, response.status);
  }

  const raw = await response.json();
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.content)
      ? raw.content
      : [];

  return list
    .map((item): MotivoRenuncia | null => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const id = Number(rec.id ?? rec.motivoId);
      if (!Number.isFinite(id) || id <= 0) return null;
      const nombre = formatMotivoRenunciaLabel(
        String(rec.nombre ?? rec.motivoNombre ?? `Motivo #${id}`)
      );
      return { id, nombre };
    })
    .filter((item): item is MotivoRenuncia => item !== null)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
};

/**
 * GET /api/renuncias
 */
export const fetchRenuncias = async (
  params: RenunciasQueryParams,
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<PageResponse<RenunciaListDTO>> => {
  const qs = new URLSearchParams();
  if (params.docenteId !== undefined && params.docenteId !== '') {
    qs.set('docenteId', String(params.docenteId));
  }
  if (params.motivoId !== undefined && params.motivoId !== '') {
    qs.set('motivoId', String(params.motivoId));
  }
  if (params.unidadId !== undefined && params.unidadId !== '') {
    qs.set('unidadId', String(params.unidadId));
  }
  if (params.estado !== undefined && params.estado !== '') {
    qs.set('estado', String(params.estado));
  }
  if (params.fechaDesde) {
    qs.set('fechaDesde', params.fechaDesde);
  }
  if (params.fechaHasta) {
    qs.set('fechaHasta', params.fechaHasta);
  }
  qs.set('page', String(params.page ?? 0));
  qs.set('size', String(params.size ?? 10));

  const response = await fetch(`${getApiBaseUrl()}/api/renuncias?${qs.toString()}`, {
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
        ? 'No tenés permisos para consultar las renuncias.'
        : response.status === 400
          ? 'Los parámetros de filtro ingresados no son válidos.'
          : `No se pudieron cargar las renuncias (error ${response.status}).`;
    const msg = await extractBackendErrorMessage(response, defaultMsg);
    throw new ApiRequestError(msg, response.status);
  }

  const data = await response.json();
  return {
    content: Array.isArray(data?.content)
      ? (data.content as RenunciaListDTO[]).map(normalizeRenunciaListItem)
      : [],
    totalElements: typeof data?.totalElements === 'number' ? data.totalElements : 0,
    totalPages: typeof data?.totalPages === 'number' ? data.totalPages : 0,
    number: typeof data?.number === 'number' ? data.number : (params.page ?? 0),
    size: typeof data?.size === 'number' ? data.size : (params.size ?? 10),
    first: data?.first,
    last: data?.last,
  };
};

/**
 * GET /api/renuncias/{id}
 */
export const fetchRenunciaDetalle = async (
  id: number,
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<RenunciaDetailDTO> => {
  const response = await fetch(`${getApiBaseUrl()}/api/renuncias/${id}`, {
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
        ? 'No tenés permisos para visualizar esta renuncia.'
        : response.status === 404
          ? 'La renuncia solicitada no fue encontrada.'
          : `No se pudo cargar el detalle de la renuncia (error ${response.status}).`;
    const msg = await extractBackendErrorMessage(response, defaultMsg);
    throw new ApiRequestError(msg, response.status);
  }

  return normalizeRenunciaDetail((await response.json()) as RenunciaDetailDTO);
};

/**
 * POST /api/renuncias
 * Uses multipart/form-data when archivos are present, or application/json otherwise.
 */
export const crearRenuncia = async (
  payload: RenunciaCreateRequest,
  archivos: File[] = [],
  onUnauthorized?: () => void
): Promise<RenunciaDetailDTO> => {
  const cleanPayload: RenunciaCreateRequest = {
    docenteId: payload.docenteId,
    designacionId: payload.designacionId,
    motivoId: payload.motivoId,
    fechaEfectiva: payload.fechaEfectiva,
    nroResolucion: payload.nroResolucion.trim(),
    esParteNovedades: Boolean(payload.esParteNovedades),
    ...(payload.observaciones && payload.observaciones.trim()
      ? { observaciones: payload.observaciones.trim() }
      : {}),
  };

  let response: Response;

  if (archivos.length > 0) {
    const formData = new FormData();
    const jsonBlob = new Blob([JSON.stringify(cleanPayload)], {
      type: 'application/json',
    });
    formData.append('renuncia', jsonBlob);
    archivos.forEach((file) => {
      formData.append('archivos', file);
    });

    response = await fetch(`${getApiBaseUrl()}/api/renuncias`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: formData,
    });
  } else {
    response = await fetch(`${getApiBaseUrl()}/api/renuncias`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(cleanPayload),
    });
  }

  if (response.status === 401) {
    onUnauthorized?.();
    throw new ApiRequestError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!response.ok) {
    const defaultMsg =
      response.status === 400
        ? 'Revisá los datos ingresados para registrar la renuncia.'
        : response.status === 403
          ? 'No tenés permisos para registrar esta renuncia.'
          : response.status === 404
            ? 'No se encontró el docente, la designación o el motivo seleccionado.'
            : response.status === 409
              ? 'La designación seleccionada ya posee una renuncia registrada.'
              : `No se pudo registrar la renuncia (error ${response.status}).`;
    const msg = await extractBackendErrorMessage(response, defaultMsg);
    throw new ApiRequestError(msg, response.status);
  }

  return normalizeRenunciaDetail((await response.json()) as RenunciaDetailDTO);
};

/**
 * PATCH /api/renuncias/{id}/resolucion
 */
export const actualizarResolucionRenuncia = async (
  id: number,
  payload: RenunciaResolucionRequest,
  onUnauthorized?: () => void
): Promise<RenunciaDetailDTO> => {
  const body: RenunciaResolucionRequest = {
    nroResolucion: payload.nroResolucion.trim(),
    ...(payload.fechaEfectiva && payload.fechaEfectiva.trim()
      ? { fechaEfectiva: payload.fechaEfectiva.trim() }
      : {}),
  };

  const response = await fetch(`${getApiBaseUrl()}/api/renuncias/${id}/resolucion`, {
    method: 'PATCH',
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
        ? 'Los datos de la resolución no son válidos o la renuncia no está en estado Parte de Novedades.'
        : response.status === 403
          ? 'No tenés permisos para actualizar la resolución de esta renuncia.'
          : response.status === 404
            ? 'La renuncia solicitada no fue encontrada.'
            : response.status === 409
              ? 'No es posible actualizar la resolución debido a un conflicto de estado.'
              : `No se pudo actualizar la resolución (error ${response.status}).`;
    const msg = await extractBackendErrorMessage(response, defaultMsg);
    throw new ApiRequestError(msg, response.status);
  }

  return normalizeRenunciaDetail((await response.json()) as RenunciaDetailDTO);
};

/**
 * GET /api/archivos/descargar/{nombreEncriptado}
 */
export const downloadArchivoRenuncia = async (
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

/**
 * Search docentes (optionally filtering only "Activo" docentes for registration)
 */
export const searchDocentesForRenuncia = async (
  term: string,
  onlyActivos: boolean,
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<DocenteSearchOption[]> => {
  const trimmed = term.trim();
  if (!trimmed) return [];

  const qs = new URLSearchParams();
  qs.set('search', trimmed);
  if (onlyActivos) {
    qs.set('estado', 'Activo');
  }
  qs.set('size', '20');

  const response = await fetch(`${getApiBaseUrl()}/api/docentes?${qs.toString()}`, {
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

  const data = await response.json();
  const rawList: unknown[] = Array.isArray(data?.content)
    ? data.content
    : Array.isArray(data)
      ? data
      : [];

  const dedup = new Map<number, DocenteSearchOption>();

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = Number(rec.usuarioId ?? rec.docenteId ?? rec.id);
    if (!Number.isFinite(id) || id <= 0) continue;

    const rawEstado = String(
      rec.estado ?? rec.docenteEstado ?? rec.estadoDocente ?? ''
    ).trim();

    if (onlyActivos && rawEstado && rawEstado.toLowerCase() !== 'activo') {
      continue;
    }

    const apellido = String(rec.apellido ?? '').trim();
    const nombre = String(rec.nombre ?? '').trim();
    let nombreCompleto: string;
    if (apellido && nombre) {
      nombreCompleto = `${apellido}, ${nombre}`;
    } else if (typeof rec.nombreCompleto === 'string' && rec.nombreCompleto.trim()) {
      nombreCompleto = rec.nombreCompleto.trim();
    } else {
      nombreCompleto = [apellido, nombre].filter(Boolean).join(' ') || `Docente #${id}`;
    }

    const rawLegajo = rec.legajo ?? rec.nroLegajo ?? null;
    const legajo =
      rawLegajo !== null && rawLegajo !== '' && Number.isFinite(Number(rawLegajo))
        ? Number(rawLegajo)
        : null;

    const dni =
      typeof rec.dni === 'number' || typeof rec.dni === 'string' ? rec.dni : null;

    const unidadNombre =
      typeof rec.unidadNombre === 'string'
        ? rec.unidadNombre
        : typeof rec.unidad === 'string'
          ? rec.unidad
          : null;

    if (!dedup.has(id)) {
      dedup.set(id, {
        id,
        legajo,
        nombre,
        apellido,
        nombreCompleto,
        dni,
        estado: rawEstado || 'Activo',
        unidadNombre,
      });
    }
  }

  return Array.from(dedup.values()).slice(0, 10);
};

/**
 * Fetch active designaciones for a given docente via GET /api/docentes/{id}
 */
export const fetchDesignacionesActivasDocente = async (
  docenteId: number,
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<{
  estadoDocente: string | null;
  unidadNombre: string | null;
  legajo: number | null;
  dni: number | string | null;
  designacionesActivas: DocenteDesignacionOption[];
}> => {
  const response = await fetch(`${getApiBaseUrl()}/api/docentes/${docenteId}`, {
    headers: getAuthHeaders(),
    signal,
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new ApiRequestError('Tu sesión ha expirado. Iniciá sesión nuevamente.', 401);
  }

  if (!response.ok) {
    const msg = await extractBackendErrorMessage(
      response,
      `No se pudieron cargar las designaciones del docente (error ${response.status}).`
    );
    throw new ApiRequestError(msg, response.status);
  }

  const data = await response.json();
  const rawList: unknown[] = Array.isArray(data?.designacionesYCargos)
    ? data.designacionesYCargos
    : [];

  const uniqueMap = new Map<number, DocenteDesignacionOption>();

  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const designacionId = Number(rec.designacionId ?? rec.id);
    if (!Number.isFinite(designacionId) || designacionId <= 0) continue;

    const estado = String(rec.estado ?? '').trim();
    const isActiva =
      estado.toLowerCase() === 'activa' ||
      estado.toLowerCase() === 'activo' ||
      estado.toLowerCase() === 'vigente';

    if (!isActiva) continue;

    if (!uniqueMap.has(designacionId)) {
      uniqueMap.set(designacionId, {
        designacionId,
        cargoId:
          rec.cargoId != null && Number.isFinite(Number(rec.cargoId))
            ? Number(rec.cargoId)
            : undefined,
        nroCargo:
          rec.nroCargo != null && Number.isFinite(Number(rec.nroCargo))
            ? Number(rec.nroCargo)
            : rec.numeroCargo != null && Number.isFinite(Number(rec.numeroCargo))
              ? Number(rec.numeroCargo)
              : undefined,
        nroResolucion:
          typeof rec.nroResolucion === 'string' || typeof rec.nroResolucion === 'number'
            ? rec.nroResolucion
            : undefined,
        categoria: typeof rec.categoria === 'string' ? rec.categoria : undefined,
        dedicacion: typeof rec.dedicacion === 'string' ? rec.dedicacion : undefined,
        caracter: typeof rec.caracter === 'string' ? rec.caracter : undefined,
        origen: typeof rec.origen === 'string' ? rec.origen : undefined,
        estado,
        fechaInicio: typeof rec.fechaInicio === 'string' ? rec.fechaInicio : undefined,
        fechaFin: typeof rec.fechaFin === 'string' ? rec.fechaFin : undefined,
      });
    }
  }

  const rawLegajo = data?.legajo ?? data?.datosPersonales?.legajo ?? null;
  const legajo =
    rawLegajo !== null && rawLegajo !== '' && Number.isFinite(Number(rawLegajo))
      ? Number(rawLegajo)
      : null;

  return {
    estadoDocente: data?.datosPersonales?.estado ? String(data.datosPersonales.estado) : null,
    unidadNombre: data?.datosPersonales?.unidadNombre
      ? String(data.datosPersonales.unidadNombre)
      : null,
    legajo,
    dni: data?.datosPersonales?.dni ?? null,
    designacionesActivas: Array.from(uniqueMap.values()),
  };
};
