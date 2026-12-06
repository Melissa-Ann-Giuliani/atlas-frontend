import { extractFilenameFromHeader } from './exportFile';

export type ImportTemplateFormat = 'xlsx' | 'xls';

export const MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_IMPORT_EXTENSIONS = ['.xlsx', '.xls'] as const;

const TEMPLATE_MIME_TYPES: Record<ImportTemplateFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
};

export interface UsuarioImportErrorItem {
  hoja: string;
  fila: number;
  campo: string;
  valor: string | number | boolean | null;
  mensaje: string;
}

export interface UsuarioImportResultDTO {
  exitoso: boolean;
  soloValidacion: boolean;
  mensaje: string;
  totalProcesados: number;
  totalCreados: number;
  creadosPorRol: Record<string, number>;
  errores: UsuarioImportErrorItem[];
  advertencias: string[];
}

export type ImportUsuariosOutcome =
  | {
      kind: 'success';
      status: number;
      data: UsuarioImportResultDTO;
    }
  | {
      kind: 'validation_errors';
      data: UsuarioImportResultDTO;
    }
  | {
      kind: 'error';
      status: number;
      message: string;
    };

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const validateImportFile = (file: File): string | null => {
  const lowerName = file.name.trim().toLowerCase();
  const hasValidExt = ALLOWED_IMPORT_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

  if (!hasValidExt) {
    return 'Formato de archivo no válido. Solo se permiten archivos Excel (.xlsx o .xls).';
  }

  if (file.size === 0) {
    return 'El archivo seleccionado está vacío.';
  }

  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    return `El archivo supera el tamaño máximo permitido de 10 MB (tamaño actual: ${formatFileSize(file.size)}).`;
  }

  return null;
};

const extractSimpleErrorMessage = async (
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
      if (text && text.trim().length > 0 && text.trim().length < 280 && !text.trim().startsWith('<')) {
        return text.trim();
      }
    }
  } catch {
    // Ignore parse failures and fall back to default message
  }

  return fallbackMessage;
};

const triggerBrowserDownload = (blob: Blob, filename: string): void => {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
};

const normalizeImportResult = (
  raw: unknown,
  soloValidar: boolean
): UsuarioImportResultDTO => {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawCreadosPorRol = data.creadosPorRol;
  const creadosPorRol: Record<string, number> = {};

  if (rawCreadosPorRol && typeof rawCreadosPorRol === 'object' && !Array.isArray(rawCreadosPorRol)) {
    for (const [key, value] of Object.entries(rawCreadosPorRol as Record<string, unknown>)) {
      if (typeof value === 'number') {
        creadosPorRol[key] = value;
      }
    }
  }

  return {
    exitoso: Boolean(data.exitoso),
    soloValidacion: typeof data.soloValidacion === 'boolean' ? data.soloValidacion : soloValidar,
    mensaje: typeof data.mensaje === 'string' ? data.mensaje : '',
    totalProcesados: typeof data.totalProcesados === 'number' ? data.totalProcesados : 0,
    totalCreados: typeof data.totalCreados === 'number' ? data.totalCreados : 0,
    creadosPorRol,
    errores: Array.isArray(data.errores) ? (data.errores as UsuarioImportErrorItem[]) : [],
    advertencias: Array.isArray(data.advertencias)
      ? data.advertencias.map((item) => String(item))
      : [],
  };
};

/**
 * Downloads the Excel import template adapted to the authenticated user's role.
 */
export const downloadImportTemplate = async (
  format: ImportTemplateFormat = 'xlsx',
  onUnauthorized?: () => void
): Promise<void> => {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
  const token = localStorage.getItem('token');
  const headers: HeadersInit = {
    Accept: TEMPLATE_MIME_TYPES[format],
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const url = `${apiUrl}/api/usuarios/importar/plantilla?formato=${encodeURIComponent(format)}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers,
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor para descargar la plantilla.');
  }

  if (response.status === 401) {
    if (onUnauthorized) onUnauthorized();
    throw new Error('Tu sesión expiró. Por favor, iniciá sesión nuevamente.');
  }

  if (response.status === 403) {
    const message = await extractSimpleErrorMessage(
      response,
      'No tenés permisos para descargar la plantilla de importación.'
    );
    throw new Error(message);
  }

  if (!response.ok) {
    const message = await extractSimpleErrorMessage(
      response,
      `No se pudo descargar la plantilla (error ${response.status}).`
    );
    throw new Error(message);
  }

  const rawBlob = await response.blob();
  const blob =
    rawBlob.type && rawBlob.type !== 'application/octet-stream'
      ? rawBlob
      : new Blob([rawBlob], { type: TEMPLATE_MIME_TYPES[format] });

  const contentDisposition = response.headers.get('Content-Disposition');
  const fallbackFilename = `plantilla_importacion_usuarios.${format}`;
  const filename = extractFilenameFromHeader(contentDisposition, fallbackFilename);

  triggerBrowserDownload(blob, filename);
};

/**
 * Uploads an Excel file (.xlsx or .xls) to validate or atomically import users.
 * Note: Content-Type header is intentionally omitted so the browser sets the multipart boundary.
 */
export const importUsuariosExcel = async (
  file: File,
  soloValidar = false,
  onUnauthorized?: () => void
): Promise<ImportUsuariosOutcome> => {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
  const token = localStorage.getItem('token');
  const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

  const formData = new FormData();
  formData.append('file', file);

  const url = `${apiUrl}/api/usuarios/importar?soloValidar=${soloValidar ? 'true' : 'false'}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: formData,
    });
  } catch {
    return {
      kind: 'error',
      status: 0,
      message: 'No se pudo conectar con el servidor para procesar el archivo.',
    };
  }

  if (response.status === 401) {
    if (onUnauthorized) onUnauthorized();
    return {
      kind: 'error',
      status: 401,
      message: 'Tu sesión expiró. Por favor, iniciá sesión nuevamente.',
    };
  }

  if (response.status === 201 || response.status === 200) {
    try {
      const body = await response.json();
      return {
        kind: 'success',
        status: response.status,
        data: normalizeImportResult(body, soloValidar),
      };
    } catch {
      return {
        kind: 'error',
        status: response.status,
        message: 'La importación finalizó pero la respuesta del servidor no pudo leerse.',
      };
    }
  }

  if (response.status === 400) {
    try {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = await response.json();
        if (Array.isArray(body?.errores) && (body.errores.length > 0 || body?.exitoso === false)) {
          return {
            kind: 'validation_errors',
            data: normalizeImportResult(body, soloValidar),
          };
        }
        const message =
          (typeof body?.message === 'string' && body.message.trim()) ||
          (typeof body?.mensaje === 'string' && body.mensaje.trim()) ||
          (typeof body?.error === 'string' && body.error.trim()) ||
          'El archivo no pudo ser procesado. Verificá que sea un Excel válido.';
        return {
          kind: 'error',
          status: 400,
          message,
        };
      }
    } catch {
      // Fall through to generic 400 message
    }

    return {
      kind: 'error',
      status: 400,
      message: 'El archivo no cumple con el formato requerido.',
    };
  }

  if (response.status === 403) {
    const message = await extractSimpleErrorMessage(
      response,
      'No tenés permisos para importar los usuarios incluidos en este archivo.'
    );
    return {
      kind: 'error',
      status: 403,
      message,
    };
  }

  const fallbackMessage = await extractSimpleErrorMessage(
    response,
    `Ocurrió un error al procesar el archivo (error ${response.status}).`
  );
  return {
    kind: 'error',
    status: response.status,
    message: fallbackMessage,
  };
};
