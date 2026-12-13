export interface SaldoMotivoLicenciaDTO {
  motivoId: number;
  motivoNombre: string;
  diasCorrespondientes: number;
  diasUtilizados: number;
  diasRestantes: number;
}

export interface SaldoLicenciaDTO {
  periodoInicio: string;
  periodoFin: string;
  periodoEtiqueta: string;
  diasAsignadosTotales: number;
  diasUtilizadosTotales: number;
  diasRestantesTotales: number;
  saldosPorMotivo: SaldoMotivoLicenciaDTO[];
}

export type SaldoNivelEstado = 'disponible' | 'bajo' | 'agotado';

const toFiniteNumber = (value: unknown, fallback = 0): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
};

const normalizeText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

export const normalizeSaldoLicencia = (raw: unknown): SaldoLicenciaDTO | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const rec = raw as Record<string, unknown>;
  const periodoInicio = typeof rec.periodoInicio === 'string' ? rec.periodoInicio : '';
  const periodoFin = typeof rec.periodoFin === 'string' ? rec.periodoFin : '';
  const periodoEtiqueta = typeof rec.periodoEtiqueta === 'string' ? rec.periodoEtiqueta : '';

  const hasValidTotals =
    rec.diasAsignadosTotales !== undefined ||
    rec.diasUtilizadosTotales !== undefined ||
    rec.diasRestantesTotales !== undefined ||
    Array.isArray(rec.saldosPorMotivo);

  if (!hasValidTotals) {
    return null;
  }

  const rawList = Array.isArray(rec.saldosPorMotivo) ? rec.saldosPorMotivo : [];
  const saldosPorMotivo: SaldoMotivoLicenciaDTO[] = rawList
    .map((item): SaldoMotivoLicenciaDTO | null => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const itemRec = item as Record<string, unknown>;
      const motivoId = toFiniteNumber(itemRec.motivoId, 0);
      const motivoNombre =
        typeof itemRec.motivoNombre === 'string' && itemRec.motivoNombre.trim()
          ? itemRec.motivoNombre.trim()
          : `Motivo #${motivoId}`;
      const diasCorrespondientes = Math.max(0, toFiniteNumber(itemRec.diasCorrespondientes, 0));
      const diasUtilizados = Math.max(0, toFiniteNumber(itemRec.diasUtilizados, 0));
      const diasRestantes = Math.max(
        0,
        toFiniteNumber(itemRec.diasRestantes, Math.max(0, diasCorrespondientes - diasUtilizados))
      );

      return {
        motivoId,
        motivoNombre,
        diasCorrespondientes,
        diasUtilizados,
        diasRestantes,
      };
    })
    .filter((entry): entry is SaldoMotivoLicenciaDTO => entry !== null);

  return {
    periodoInicio,
    periodoFin,
    periodoEtiqueta,
    diasAsignadosTotales: Math.max(0, toFiniteNumber(rec.diasAsignadosTotales, 0)),
    diasUtilizadosTotales: Math.max(0, toFiniteNumber(rec.diasUtilizadosTotales, 0)),
    diasRestantesTotales: Math.max(0, toFiniteNumber(rec.diasRestantesTotales, 0)),
    saldosPorMotivo,
  };
};

export const formatIsoDateShort = (isoDate?: string | null): string => {
  if (!isoDate) return '';
  const clean = isoDate.split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
  }
  return isoDate;
};

export const formatPeriodoRango = (
  periodoInicio?: string | null,
  periodoFin?: string | null
): string => {
  const inicio = formatIsoDateShort(periodoInicio);
  const fin = formatIsoDateShort(periodoFin);
  if (inicio && fin) return `${inicio} – ${fin}`;
  return inicio || fin || '';
};

export const formatDiasLabel = (dias?: number | null): string => {
  if (dias == null || !Number.isFinite(dias)) return '—';
  const rounded = Math.trunc(dias);
  return `${rounded} ${Math.abs(rounded) === 1 ? 'día' : 'días'}`;
};

export const formatDiasRestantesCell = (dias?: number | null): string => {
  if (dias == null || !Number.isFinite(dias)) return '-';
  return String(Math.trunc(dias));
};

export const getSaldoPorcentajeUso = (
  diasUtilizados: number,
  diasCorrespondientes: number
): number => {
  if (!Number.isFinite(diasCorrespondientes) || diasCorrespondientes <= 0) return 0;
  if (!Number.isFinite(diasUtilizados) || diasUtilizados <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((diasUtilizados / diasCorrespondientes) * 100)));
};

export const getSaldoNivelEstado = (
  diasRestantes: number,
  diasCorrespondientes: number
): SaldoNivelEstado => {
  if (!Number.isFinite(diasRestantes) || diasRestantes <= 0) {
    return 'agotado';
  }
  if (Number.isFinite(diasCorrespondientes) && diasCorrespondientes > 0) {
    if (diasRestantes / diasCorrespondientes <= 0.25) {
      return 'bajo';
    }
  }
  return 'disponible';
};

export const isMotivoHighlighted = (
  item: SaldoMotivoLicenciaDTO,
  highlightedMotivoId?: number | null,
  highlightedMotivoNombre?: string | null
): boolean => {
  if (highlightedMotivoId != null && Number.isFinite(highlightedMotivoId)) {
    return item.motivoId === highlightedMotivoId;
  }
  if (highlightedMotivoNombre && highlightedMotivoNombre.trim()) {
    return normalizeText(item.motivoNombre) === normalizeText(highlightedMotivoNombre);
  }
  return false;
};

const parseLocalDate = (raw?: string | null): Date | null => {
  if (!raw) return null;
  const parts = raw.split('T')[0].split('-');
  if (parts.length !== 3) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  const date = new Date(year, month, day);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Calculates how many calendar days of a licencia have elapsed from fechaInicio
 * up to today (or fechaFin if the licencia already ended), clamped to [0, maxTotal].
 */
export const calculateDiasCumplidos = (
  fechaInicio?: string | null,
  fechaFin?: string | null,
  maxTotal?: number | null
): number => {
  const startDate = parseLocalDate(fechaInicio);
  if (!startDate) return 0;

  const today = new Date();
  const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (todayDate.getTime() < startDate.getTime()) {
    return 0;
  }

  const endDate = parseLocalDate(fechaFin);
  const effectiveEndDate =
    endDate && todayDate.getTime() > endDate.getTime() ? endDate : todayDate;

  const diffMs = effectiveEndDate.getTime() - startDate.getTime();
  const elapsedDays = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
  const result = Math.max(0, elapsedDays);

  return maxTotal != null && Number.isFinite(maxTotal) && maxTotal > 0
    ? Math.min(result, Math.trunc(maxTotal))
    : result;
};
