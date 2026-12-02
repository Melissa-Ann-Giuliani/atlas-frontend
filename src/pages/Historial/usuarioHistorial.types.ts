export type UsuarioHistorialEstado = 'Activo' | 'De licencia' | 'Dado de baja';

export type UsuarioSortColumn =
  | 'apellidoYNombre'
  | 'estado'
  | 'fechaCreacion'
  | 'rol'
  | 'cargo'
  | 'unidad'
  | 'ultimoAcceso';

export type UsuarioSortDirection = 'asc' | 'desc';

export interface UsuarioSortConfig {
  column: UsuarioSortColumn;
  direction: UsuarioSortDirection;
}

export type UsuarioHistorialRolCode =
  | 'ADMIN_GLOBAL'
  | 'ADMIN_UNIDAD'
  | 'AUDITOR'
  | 'DOCENTE';

export interface UsuarioHistorialDTO {
  id: number;
  apellido: string;
  nombre: string;
  apellidoYNombre: string;
  estado: UsuarioHistorialEstado;
  fechaCreacion: string | null;
  rol: string;
  cargo: string | null;
  ultimoAcceso: string | null;
  unidad: string | null;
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

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

export const USUARIO_HISTORIAL_ESTADO_OPTIONS: SelectOption<UsuarioHistorialEstado>[] = [
  { value: 'Activo', label: 'Activo' },
  { value: 'De licencia', label: 'De licencia' },
  { value: 'Dado de baja', label: 'Dado de baja' },
];

export const USUARIO_HISTORIAL_ROL_OPTIONS: SelectOption<UsuarioHistorialRolCode>[] = [
  { value: 'ADMIN_GLOBAL', label: 'Administrador Global' },
  { value: 'ADMIN_UNIDAD', label: 'Administrador de Unidad' },
  { value: 'AUDITOR', label: 'Auditor' },
  { value: 'DOCENTE', label: 'Docente' },
];

export const getRolFilterLabel = (rolCode: string): string => {
  const match = USUARIO_HISTORIAL_ROL_OPTIONS.find((opt) => opt.value === rolCode);
  return match ? match.label : rolCode;
};

/**
 * Formats an ISO date string ("YYYY-MM-DD" or ISO timestamp) to "dd/MM/yyyy"
 * without timezone-shift bugs on date-only strings.
 */
export const formatFechaCreacion = (dateStr?: string | null): string => {
  if (!dateStr || !dateStr.trim()) return '-';
  const trimmed = dateStr.trim();

  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch;
    return `${day}/${month}/${year}`;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;

  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
};

/**
 * Formats an ISO LocalDateTime string ("YYYY-MM-DDTHH:mm:ss") to "dd/MM/yyyy HH:mm".
 * Returns "Sin registro" when null or empty.
 */
export const formatUltimoAcceso = (dateTimeStr?: string | null): string => {
  if (!dateTimeStr || !dateTimeStr.trim()) return 'Sin registro';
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

export const formatOptionalText = (value?: string | null): string => {
  if (!value || !value.trim()) return '-';
  return value.trim();
};

export const formatUsuarioNombre = (usuario: UsuarioHistorialDTO): string => {
  if (usuario.apellidoYNombre?.trim()) return usuario.apellidoYNombre.trim();
  const apellido = usuario.apellido?.trim() || '';
  const nombre = usuario.nombre?.trim() || '';
  if (apellido && nombre) return `${apellido}, ${nombre}`;
  return apellido || nombre || '-';
};

export const getEstadoBadgeVariant = (estado?: string | null): string => {
  const normalized = (estado || '').trim().toLowerCase();
  if (normalized === 'activo') return 'estado-activo';
  if (normalized === 'de licencia' || normalized === 'licencia') return 'estado-licencia';
  if (normalized === 'dado de baja' || normalized === 'baja' || normalized === 'inactivo') {
    return 'estado-baja';
  }
  return 'estado-default';
};
