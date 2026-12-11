import { formatFileSize } from './importUsuarios';

export const MAX_LICENCIA_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_OBSERVACIONES_LENGTH = 500;

export const ALLOWED_LICENCIA_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'] as const;
export const ALLOWED_LICENCIA_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
] as const;

export interface MotivoLicenciaOption {
  id: number;
  nombre: string;
  diasCorresp: number | null;
}

export interface DocenteDesignacionActiva {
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

export interface SolicitarLicenciaPayload {
  designacionId: number;
  motivoId: number;
  fechaInicio: string; // YYYY-MM-DD
  cantidadDias: number;
  observaciones?: string;
}

export interface ArchivoAdjuntoDTO {
  id?: number;
  nombre?: string;
  nombreOriginal?: string;
  tipoContenido?: string;
  tamanio?: number;
  url?: string;
}

export interface SolicitarLicenciaResponseDTO {
  id: number;
  estado: string;
  designacionId: number;
  motivoNombre: string;
  fechaInicio: string;
  fechaFinEstim: string;
  cantidadDias: number;
  observaciones?: string | null;
  archivos: Array<ArchivoAdjuntoDTO | string>;
  mensaje: string;
}

export type SolicitarLicenciaOutcome =
  | {
      kind: 'success';
      status: number;
      data: SolicitarLicenciaResponseDTO;
    }
  | {
      kind: 'conflict';
      status: 409;
      message: string;
    }
  | {
      kind: 'error';
      status: number;
      message: string;
    };

export const isEstadoActivo = (estado?: string | null): boolean => {
  if (!estado) return false;
  return estado.trim().toLowerCase() === 'activo';
};

/**
 * Calculates estimated end date as `fechaInicio + cantidadDias` calendar days.
 * Uses pure local calendar parts to avoid UTC timezone off-by-one shifts.
 */
export const calculateFechaFinEstim = (
  fechaInicio: string,
  cantidadDias: number
): string | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaInicio)) return null;
  if (!Number.isInteger(cantidadDias) || cantidadDias < 1) return null;

  const [yearStr, monthStr, dayStr] = fechaInicio.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const date = new Date(year, month - 1, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  date.setDate(date.getDate() + cantidadDias);

  const outYear = date.getFullYear();
  const outMonth = String(date.getMonth() + 1).padStart(2, '0');
  const outDay = String(date.getDate()).padStart(2, '0');
  return `${outYear}-${outMonth}-${outDay}`;
};

export const formatIsoDateDisplay = (isoDate?: string | null): string => {
  if (!isoDate) return '—';
  const clean = isoDate.split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
};

export const validateLicenciaFile = (file: File): string | null => {
  const lowerName = file.name.trim().toLowerCase();
  const hasValidExt = ALLOWED_LICENCIA_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const mime = (file.type || '').trim().toLowerCase();
  const hasValidMime =
    mime === '' ||
    ALLOWED_LICENCIA_MIME_TYPES.includes(mime as (typeof ALLOWED_LICENCIA_MIME_TYPES)[number]);

  if (!hasValidExt || !hasValidMime) {
    return `"${file.name}": formato no permitido. Solo se aceptan archivos PDF, JPG, JPEG o PNG.`;
  }

  if (file.size === 0) {
    return `"${file.name}": el archivo está vacío.`;
  }

  if (file.size > MAX_LICENCIA_FILE_SIZE_BYTES) {
    return `"${file.name}": supera el tamaño máximo de 10 MB (${formatFileSize(file.size)}).`;
  }

  return null;
};

const extractErrorMessage = async (
  response: Response,
  fallbackMessage: string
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
      if (
        text &&
        text.trim().length > 0 &&
        text.trim().length < 300 &&
        !text.trim().startsWith('<')
      ) {
        return text.trim();
      }
    }
  } catch {
    // Ignore parse failures and use fallback
  }
  return fallbackMessage;
};

const getApiBaseUrl = (): string => import.meta.env.VITE_API_URL || 'http://localhost:8081';

const getAuthHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const fetchMotivosLicencia = async (
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<MotivoLicenciaOption[]> => {
  const response = await fetch(`${getApiBaseUrl()}/api/motivos-licencias`, {
    headers: getAuthHeaders(),
    signal,
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new Error('Tu sesión ha expirado. Iniciá sesión nuevamente.');
  }

  if (!response.ok) {
    const msg = await extractErrorMessage(
      response,
      'No se pudieron cargar los motivos de licencia.'
    );
    throw new Error(msg);
  }

  const raw = await response.json();
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.content)
      ? raw.content
      : [];

  return list
    .map((item): MotivoLicenciaOption | null => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const rawId = rec.id ?? rec.motivoId;
      const id = Number(rawId);
      if (!Number.isFinite(id) || id <= 0) return null;

      const nombre = String(rec.nombre ?? rec.motivoNombre ?? `Motivo #${id}`).trim();
      const rawDias = rec.diasCorresp ?? rec.diasCorrespondientes ?? rec.dias ?? null;
      const parsedDias = rawDias !== null && rawDias !== '' ? Number(rawDias) : null;
      const diasCorresp =
        parsedDias !== null && Number.isFinite(parsedDias) ? parsedDias : null;

      return { id, nombre, diasCorresp };
    })
    .filter((item): item is MotivoLicenciaOption => item !== null)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
};

const parseDesignacionRecord = (raw: unknown): DocenteDesignacionActiva | null => {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const rawDesignacionId = rec.designacionId ?? rec.id ?? null;
  const designacionId = Number(rawDesignacionId);
  if (!Number.isFinite(designacionId) || designacionId <= 0) return null;

  const estado = String(rec.estado ?? '').trim();
  const cargoId = rec.cargoId != null && Number.isFinite(Number(rec.cargoId))
    ? Number(rec.cargoId)
    : undefined;
  const nroCargo = rec.nroCargo != null && Number.isFinite(Number(rec.nroCargo))
    ? Number(rec.nroCargo)
    : rec.numeroCargo != null && Number.isFinite(Number(rec.numeroCargo))
      ? Number(rec.numeroCargo)
      : undefined;

  return {
    designacionId,
    cargoId,
    nroCargo,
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
  };
};

export interface DocenteDesignacionesResult {
  activas: DocenteDesignacionActiva[];
  totalEncontradas: number;
}

export const fetchDocenteDesignacionesActivas = async (
  docenteId: number | null,
  signal?: AbortSignal,
  onUnauthorized?: () => void
): Promise<DocenteDesignacionesResult> => {
  if (docenteId === null || !Number.isFinite(docenteId) || docenteId <= 0) {
    throw new Error(
      'No se pudo identificar tu usuario docente desde la sesión actual. Cerrá sesión e iniciá nuevamente.'
    );
  }

  const apiUrl = getApiBaseUrl();
  const headers = getAuthHeaders();

  const docRes = await fetch(`${apiUrl}/api/docentes/${docenteId}`, {
    headers,
    signal,
  });

  if (docRes.status === 401) {
    onUnauthorized?.();
    throw new Error('Tu sesión ha expirado. Iniciá sesión nuevamente.');
  }

  if (!docRes.ok) {
    const msg = await extractErrorMessage(
      docRes,
      'No se pudieron cargar tus designaciones docentes.'
    );
    throw new Error(msg);
  }

  const docData = await docRes.json();
  const rawList: unknown[] = Array.isArray(docData?.designacionesYCargos)
    ? docData.designacionesYCargos
    : [];
  const parsedAll = rawList
    .map(parseDesignacionRecord)
    .filter((item): item is DocenteDesignacionActiva => item !== null);

  // Deduplicate by designacionId
  const uniqueMap = new Map<number, DocenteDesignacionActiva>();
  for (const item of parsedAll) {
    if (!uniqueMap.has(item.designacionId)) {
      uniqueMap.set(item.designacionId, item);
    }
  }

  const allUnique = Array.from(uniqueMap.values());
  const activas = allUnique.filter((d) => isEstadoActivo(d.estado));

  return {
    activas,
    totalEncontradas: allUnique.length,
  };
};

export const formatDesignacionLabel = (d: DocenteDesignacionActiva): string => {
  const parts: string[] = [];
  if (d.nroCargo != null) {
    parts.push(`Cargo #${d.nroCargo}`);
  } else {
    parts.push(`Designación #${d.designacionId}`);
  }

  const roleDetails = [d.categoria, d.dedicacion].filter(Boolean).join(' · ');
  if (roleDetails) {
    parts.push(roleDetails);
  }

  if (d.caracter) {
    parts.push(d.caracter);
  }

  if (d.nroResolucion != null && String(d.nroResolucion).trim() !== '') {
    parts.push(`Res. ${d.nroResolucion}`);
  }

  return parts.join(' — ');
};

/**
 * Submits a teacher leave request via POST /api/licencias/solicitar (multipart/form-data).
 */
export const submitSolicitudLicencia = async (
  payload: SolicitarLicenciaPayload,
  archivos: File[],
  onUnauthorized?: () => void
): Promise<SolicitarLicenciaOutcome> => {
  const apiUrl = getApiBaseUrl();
  const token = localStorage.getItem('token');

  const formData = new FormData();
  const cleanPayload: Record<string, unknown> = {
    designacionId: payload.designacionId,
    motivoId: payload.motivoId,
    fechaInicio: payload.fechaInicio,
    cantidadDias: payload.cantidadDias,
  };

  const trimmedObs = payload.observaciones?.trim() ?? '';
  if (trimmedObs.length > 0) {
    cleanPayload.observaciones = trimmedObs;
  }

  formData.append(
    'solicitud',
    new Blob([JSON.stringify(cleanPayload)], { type: 'application/json' })
  );

  for (const file of archivos) {
    formData.append('archivos', file);
  }

  const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

  let response: Response;
  try {
    response = await fetch(`${apiUrl}/api/licencias/solicitar`, {
      method: 'POST',
      headers,
      body: formData,
    });
  } catch {
    return {
      kind: 'error',
      status: 0,
      message: 'No se pudo conectar con el servidor. Verificá tu conexión e intentá nuevamente.',
    };
  }

  if (response.status === 401) {
    onUnauthorized?.();
    return {
      kind: 'error',
      status: 401,
      message: 'Tu sesión ha expirado. Iniciá sesión nuevamente.',
    };
  }

  if (response.status === 201 || response.ok) {
    const raw = (await response.json().catch(() => ({}))) as Partial<SolicitarLicenciaResponseDTO>;
    const data: SolicitarLicenciaResponseDTO = {
      id: typeof raw.id === 'number' ? raw.id : 0,
      estado: typeof raw.estado === 'string' ? raw.estado : 'PENDIENTE',
      designacionId:
        typeof raw.designacionId === 'number' ? raw.designacionId : payload.designacionId,
      motivoNombre: typeof raw.motivoNombre === 'string' ? raw.motivoNombre : '',
      fechaInicio: typeof raw.fechaInicio === 'string' ? raw.fechaInicio : payload.fechaInicio,
      fechaFinEstim:
        typeof raw.fechaFinEstim === 'string'
          ? raw.fechaFinEstim
          : calculateFechaFinEstim(payload.fechaInicio, payload.cantidadDias) || '',
      cantidadDias:
        typeof raw.cantidadDias === 'number' ? raw.cantidadDias : payload.cantidadDias,
      observaciones: raw.observaciones ?? (trimmedObs || null),
      archivos: Array.isArray(raw.archivos) ? raw.archivos : [],
      mensaje:
        typeof raw.mensaje === 'string' && raw.mensaje.trim()
          ? raw.mensaje.trim()
          : 'La solicitud ha sido enviada a administración, y será notificado ante su aprobación o rechazo.',
    };

    return {
      kind: 'success',
      status: response.status,
      data,
    };
  }

  if (response.status === 409) {
    const message = await extractErrorMessage(
      response,
      'Ya poseés una licencia activa o una solicitud pendiente de aprobación.'
    );
    return {
      kind: 'conflict',
      status: 409,
      message,
    };
  }

  if (response.status === 403) {
    const message = await extractErrorMessage(
      response,
      'No tenés permisos para solicitar una licencia sobre esta designación.'
    );
    return {
      kind: 'error',
      status: 403,
      message,
    };
  }

  if (response.status === 404) {
    const message = await extractErrorMessage(
      response,
      'La designación o el motivo de licencia seleccionado no existe.'
    );
    return {
      kind: 'error',
      status: 404,
      message,
    };
  }

  if (response.status === 400) {
    const message = await extractErrorMessage(
      response,
      'Los datos ingresados no son válidos. Revisá el formulario e intentá nuevamente.'
    );
    return {
      kind: 'error',
      status: 400,
      message,
    };
  }

  const fallback = await extractErrorMessage(
    response,
    `No se pudo enviar la solicitud de licencia (error ${response.status}).`
  );
  return {
    kind: 'error',
    status: response.status,
    message: fallback,
  };
};
