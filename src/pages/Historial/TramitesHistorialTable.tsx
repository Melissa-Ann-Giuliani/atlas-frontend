import { useEffect, useRef, useState } from 'react';
import { FiChevronDown, FiChevronUp, FiFileText, FiRefreshCw, FiX } from 'react-icons/fi';
import {
  type TramiteResponseDTO,
  type TramiteSortColumn,
  type TramiteSortConfig,
  formatTramiteFechaHora,
  formatTramiteNullableText,
  formatTramiteResponsable,
  getEstadoTramiteBadgeVariant,
  getEstadoTramiteLabel,
  getTipoTramiteLabel,
} from './tramiteHistorial.types';

interface TramitesHistorialTableProps {
  tramites: TramiteResponseDTO[];
  isLoading: boolean;
  errorMessage: string | null;
  isDateRangeError?: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onRetry: () => void;
  sortConfig: TramiteSortConfig | null;
  onSort: (column: TramiteSortColumn) => void;
  skeletonRows?: number;
}

export default function TramitesHistorialTable({
  tramites,
  isLoading,
  errorMessage,
  isDateRangeError = false,
  hasActiveFilters,
  onClearFilters,
  onRetry,
  sortConfig,
  onSort,
  skeletonRows = 6,
}: TramitesHistorialTableProps) {
  const [selectedTramite, setSelectedTramite] = useState<TramiteResponseDTO | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedTramite) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [selectedTramite]);

  const closeDetailDialog = () => {
    setSelectedTramite(null);
  };

  const getAriaSort = (column: TramiteSortColumn): 'ascending' | 'descending' | 'none' => {
    if (!sortConfig || sortConfig.column !== column) return 'none';
    return sortConfig.direction === 'asc' ? 'ascending' : 'descending';
  };

  const renderSortHeader = (column: TramiteSortColumn, label: string) => {
    const isActive = sortConfig?.column === column;
    return (
      <th scope="col" aria-sort={getAriaSort(column)} className="historial-sortable-th">
        <button
          type="button"
          className={`historial-sort-btn ${isActive ? 'active' : ''}`}
          onClick={() => onSort(column)}
        >
          <span>{label}</span>
          <span className="historial-sort-icons" aria-hidden="true">
            <FiChevronUp
              className={`historial-sort-icon ${isActive && sortConfig.direction === 'asc' ? 'active' : ''}`}
            />
            <FiChevronDown
              className={`historial-sort-icon ${isActive && sortConfig.direction === 'desc' ? 'active' : ''}`}
            />
          </span>
        </button>
      </th>
    );
  };

  return (
    <div
      className="historial-table-container tramites-historial-table-container"
      tabIndex={0}
      role="region"
      aria-label="Tabla cronológica de historial de trámites"
      aria-busy={isLoading}
    >
      <table className="historial-table tramites-historial-table">
        <colgroup>
          <col style={{ width: '12%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '10%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '11%' }} />
          <col style={{ width: '25%' }} />
        </colgroup>
        <thead>
          <tr>
            {renderSortHeader('fechaHora', 'Fecha y Hora')}
            {renderSortHeader('tipoTramite', 'Tipo de Trámite')}
            {renderSortHeader('estado', 'Estado')}
            {renderSortHeader('docente', 'Docente')}
            {renderSortHeader('responsable', 'Responsable')}
            {renderSortHeader('nroResolucion', 'N° Resolución')}
            {renderSortHeader('descripcion', 'Descripción')}
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <>
              <tr className="sr-only" aria-live="polite">
                <td colSpan={7}>Cargando historial de trámites...</td>
              </tr>
              {Array.from({ length: skeletonRows }, (_, idx) => (
                <tr key={`tramite-skeleton-${idx}`} className="usuarios-skeleton-row" aria-hidden="true">
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--date" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--medium" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--badge" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--wide" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--medium" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--medium" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--wide" /></td>
                </tr>
              ))}
            </>
          ) : errorMessage ? (
            <tr className="usuarios-state-row">
              <td colSpan={7}>
                <div className="usuarios-empty-state">
                  <p className="usuarios-empty-text">
                    {isDateRangeError
                      ? 'Corrija el rango de fechas para consultar el historial de trámites.'
                      : 'No se pudo cargar el historial de trámites.'}
                  </p>
                  {!isDateRangeError && (
                    <button
                      type="button"
                      className="usuarios-state-action-btn"
                      onClick={onRetry}
                    >
                      <FiRefreshCw size={14} aria-hidden="true" />
                      <span>Reintentar</span>
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ) : tramites.length === 0 ? (
            <tr className="usuarios-state-row">
              <td colSpan={7}>
                <div className="usuarios-empty-state">
                  <FiFileText size={22} className="usuarios-empty-icon" aria-hidden="true" />
                  <p className="usuarios-empty-text">
                    {hasActiveFilters
                      ? 'No se encontraron trámites para los filtros seleccionados.'
                      : 'No hay trámites registrados en el historial.'}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="usuarios-state-action-btn"
                      onClick={onClearFilters}
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ) : (
            tramites.map((tramite) => {
              const fechaHora = formatTramiteFechaHora(tramite.fechaHora);
              const tipoLabel = getTipoTramiteLabel(tramite.tipoTramite);
              const estadoLabel = getEstadoTramiteLabel(tramite.estado);
              const estadoVariant = getEstadoTramiteBadgeVariant(tramite.estado);
              const docenteLabel = formatTramiteNullableText(tramite.docenteNombreCompleto);
              const responsableLabel = formatTramiteResponsable(tramite.usuarioResponsable);
              const nroResolucionLabel = formatTramiteNullableText(tramite.nroResolucion);
              const descripcionLabel = formatTramiteNullableText(tramite.descripcion);

              return (
                <tr key={tramite.id}>
                  <th
                    scope="row"
                    className="usuarios-row-header usuarios-date-cell"
                    title={fechaHora}
                  >
                    {fechaHora}
                  </th>
                  <td title={tipoLabel}>
                    <span className="tramite-tipo-badge">{tipoLabel}</span>
                  </td>
                  <td className="usuarios-estado-cell">
                    <span className={`usuarios-estado-badge ${estadoVariant}`}>
                      <span className="usuarios-estado-dot" aria-hidden="true" />
                      {estadoLabel}
                    </span>
                  </td>
                  <td
                    className={docenteLabel === '-' ? 'usuarios-muted-cell' : undefined}
                    title={docenteLabel !== '-' ? docenteLabel : undefined}
                  >
                    {docenteLabel}
                  </td>
                  <td
                    className={responsableLabel === '-' ? 'usuarios-muted-cell' : undefined}
                    title={responsableLabel !== '-' ? responsableLabel : undefined}
                  >
                    {responsableLabel}
                  </td>
                  <td
                    className={nroResolucionLabel === '-' ? 'usuarios-muted-cell' : undefined}
                    title={nroResolucionLabel !== '-' ? nroResolucionLabel : undefined}
                  >
                    {nroResolucionLabel}
                  </td>
                  <td
                    className={`tramite-descripcion-cell${descripcionLabel === '-' ? ' usuarios-muted-cell' : ''}`}
                    title={descripcionLabel !== '-' ? descripcionLabel : undefined}
                  >
                    {descripcionLabel === '-' ? (
                      '-'
                    ) : (
                      <button
                        type="button"
                        className="tramite-descripcion-btn"
                        onClick={() => setSelectedTramite(tramite)}
                        aria-label={`Ver descripción completa del trámite del ${fechaHora}`}
                      >
                        {descripcionLabel}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      <dialog
        ref={dialogRef}
        className="tramite-detail-dialog"
        aria-labelledby="tramite-detail-dialog-title"
        onClose={closeDetailDialog}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            closeDetailDialog();
          }
        }}
      >
        {selectedTramite && (
          <>
            <div className="tramite-detail-dialog-header">
              <h2 id="tramite-detail-dialog-title" className="tramite-detail-dialog-title">
                Detalle del Trámite
              </h2>
              <button
                type="button"
                className="tramite-detail-dialog-close"
                onClick={closeDetailDialog}
                aria-label="Cerrar detalle del trámite"
              >
                <FiX size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="tramite-detail-dialog-body">
              <dl className="tramite-detail-meta">
                <div className="tramite-detail-meta-item">
                  <dt>Fecha y Hora</dt>
                  <dd className="usuarios-date-cell">
                    {formatTramiteFechaHora(selectedTramite.fechaHora)}
                  </dd>
                </div>
                <div className="tramite-detail-meta-item">
                  <dt>Tipo de Trámite</dt>
                  <dd>
                    <span className="tramite-tipo-badge">
                      {getTipoTramiteLabel(selectedTramite.tipoTramite)}
                    </span>
                  </dd>
                </div>
                <div className="tramite-detail-meta-item">
                  <dt>Estado</dt>
                  <dd>
                    <span
                      className={`usuarios-estado-badge ${getEstadoTramiteBadgeVariant(selectedTramite.estado)}`}
                    >
                      <span className="usuarios-estado-dot" aria-hidden="true" />
                      {getEstadoTramiteLabel(selectedTramite.estado)}
                    </span>
                  </dd>
                </div>
                <div className="tramite-detail-meta-item">
                  <dt>Docente</dt>
                  <dd>{formatTramiteNullableText(selectedTramite.docenteNombreCompleto)}</dd>
                </div>
                <div className="tramite-detail-meta-item">
                  <dt>Responsable</dt>
                  <dd>{formatTramiteResponsable(selectedTramite.usuarioResponsable)}</dd>
                </div>
                <div className="tramite-detail-meta-item">
                  <dt>N° Resolución</dt>
                  <dd>{formatTramiteNullableText(selectedTramite.nroResolucion)}</dd>
                </div>
              </dl>

              <div className="tramite-detail-description-block">
                <span className="tramite-detail-description-label">Descripción</span>
                <p className="tramite-detail-description-text">
                  {formatTramiteNullableText(selectedTramite.descripcion)}
                </p>
              </div>
            </div>

            <div className="tramite-detail-dialog-footer">
              <button
                type="button"
                className="usuarios-state-action-btn"
                onClick={closeDetailDialog}
              >
                Cerrar
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
