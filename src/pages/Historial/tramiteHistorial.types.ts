export type TipoTramite =
  | 'DESIGNACION'
  | 'REDESIGNACION'
  | 'LICENCIA'
  | 'SUBROGACION'
  | 'RENUNCIA'
  | 'MODIFICACION_DATOS'
  | 'ALTA_DOCENTE'
  | 'BAJA_DOCENTE'
  | 'ASIGNACION_FUNCIONES';

export type EstadoTramite = 'REGISTRADO' | 'VIGENTE' | 'FINALIZADO' | 'ANULADO';

export interface TramiteUsuarioResumen {
  id: number;
  username: string;
  nombre?: string | null;
  apellido?: string | null;
}

export interface TramiteResponseDTO {
  id: number;
  tipoTramite: TipoTramite | string;
  fechaHora: string;
  estado: EstadoTramite | string;
  usuarioResponsable?: TramiteUsuarioResumen | null;
  docenteId?: number | null;
  docenteNombreCompleto?: string | null;
  unidadId?: number | null;
  nroResolucion?: string | null;
  descripcion?: string | null;
}

export type TramiteSortColumn =
  | 'fechaHora'
  | 'tipoTramite'
  | 'estado'
  | 'docente'
  | 'responsable'
  | 'nroResolucion'
  | 'descripcion';

export type TramiteSortDirection = 'asc' | 'desc';

export interface TramiteSortConfig {
  column: TramiteSortColumn;
  direction: TramiteSortDirection;
}

export interface TramiteSelectOption<T extends string = string> {
  value: T;
  label: string;
}

export const TIPO_TRAMITE_OPTIONS: TramiteSelectOption<TipoTramite>[] = [
  { value: 'DESIGNACION', label: 'Designación' },
  { value: 'REDESIGNACION', label: 'Redesignación' },
  { value: 'LICENCIA', label: 'Licencia' },
  { value: 'SUBROGACION', label: 'Subrogación' },
  { value: 'RENUNCIA', label: 'Renuncia' },
  { value: 'MODIFICACION_DATOS', label: 'Modificación de datos' },
  { value: 'ALTA_DOCENTE', label: 'Alta de docente' },
  { value: 'BAJA_DOCENTE', label: 'Baja de docente' },
  { value: 'ASIGNACION_FUNCIONES', label: 'Asignación de funciones' },
];

export const ESTADO_TRAMITE_OPTIONS: TramiteSelectOption<EstadoTramite>[] = [
  { value: 'REGISTRADO', label: 'Registrado' },
  { value: 'VIGENTE', label: 'Vigente' },
  { value: 'FINALIZADO', label: 'Finalizado' },
  { value: 'ANULADO', label: 'Anulado' },
];

const TIPO_TRAMITE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  TIPO_TRAMITE_OPTIONS.map((opt) => [opt.value, opt.label])
);

const ESTADO_TRAMITE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  ESTADO_TRAMITE_OPTIONS.map((opt) => [opt.value, opt.label])
);

export const getTipoTramiteLabel = (tipo?: string | null): string => {
  if (!tipo || !tipo.trim()) return '-';
  const upper = tipo.trim().toUpperCase();
  return TIPO_TRAMITE_LABEL_MAP[upper] || tipo;
};

export const getEstadoTramiteLabel = (estado?: string | null): string => {
  if (!estado || !estado.trim()) return '-';
  const upper = estado.trim().toUpperCase();
  return ESTADO_TRAMITE_LABEL_MAP[upper] || estado;
};

export const getEstadoTramiteBadgeVariant = (estado?: string | null): string => {
  const upper = (estado || '').trim().toUpperCase();
  if (upper === 'VIGENTE') return 'tramite-estado-vigente';
  if (upper === 'REGISTRADO') return 'tramite-estado-registrado';
  if (upper === 'FINALIZADO') return 'tramite-estado-finalizado';
  if (upper === 'ANULADO') return 'tramite-estado-anulado';
  return 'tramite-estado-default';
};

/**
 * Formats an ISO LocalDateTime string ("YYYY-MM-DDTHH:mm:ss") to "dd/MM/yyyy HH:mm"
 * without unintended timezone shifts for local timestamps.
 */
export const formatTramiteFechaHora = (dateTimeStr?: string | null): string => {
  if (!dateTimeStr || !dateTimeStr.trim()) return '-';
  const trimmed = dateTimeStr.trim();

  const hasExplicitTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  if (!hasExplicitTimezone) {
    const localMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (localMatch) {
      const [, year, month, day, hours, minutes] = localMatch;
      return `${day}/${month}/${year} ${hours}:${minutes}`;
    }
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;

  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  const hours = String(parsed.getHours()).padStart(2, '0');
  const minutes = String(parsed.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

export const formatTramiteResponsable = (
  responsable?: TramiteUsuarioResumen | null
): string => {
  if (!responsable) return '-';
  const apellido = responsable.apellido?.trim() || '';
  const nombre = responsable.nombre?.trim() || '';
  if (apellido && nombre) return `${apellido}, ${nombre}`;
  if (apellido) return apellido;
  if (nombre) return nombre;
  return responsable.username?.trim() || '-';
};

export const formatTramiteNullableText = (value?: string | null): string => {
  if (!value || !value.trim()) return '-';
  return value.trim();
};
