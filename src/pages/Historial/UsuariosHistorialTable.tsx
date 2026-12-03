import { FiChevronDown, FiChevronUp, FiRefreshCw, FiUsers } from 'react-icons/fi';
import {
  type UsuarioHistorialDTO,
  type UsuarioSortColumn,
  type UsuarioSortConfig,
  formatFechaCreacion,
  formatOptionalText,
  formatUltimoAcceso,
  formatUsuarioNombre,
  getEstadoBadgeVariant,
} from './usuarioHistorial.types';

interface UsuariosHistorialTableProps {
  usuarios: UsuarioHistorialDTO[];
  isLoading: boolean;
  errorMessage: string | null;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onRetry: () => void;
  sortConfig: UsuarioSortConfig | null;
  onSort: (column: UsuarioSortColumn) => void;
  skeletonRows?: number;
}

export default function UsuariosHistorialTable({
  usuarios,
  isLoading,
  errorMessage,
  hasActiveFilters,
  onClearFilters,
  onRetry,
  sortConfig,
  onSort,
  skeletonRows = 6,
}: UsuariosHistorialTableProps) {
  const getAriaSort = (column: UsuarioSortColumn): 'ascending' | 'descending' | 'none' => {
    if (!sortConfig || sortConfig.column !== column) return 'none';
    return sortConfig.direction === 'asc' ? 'ascending' : 'descending';
  };

  const renderSortHeader = (column: UsuarioSortColumn, label: string) => {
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
      className="historial-table-container usuarios-historial-table-container"
      tabIndex={0}
      role="region"
      aria-label="Tabla cronológica de historial de usuarios"
      aria-busy={isLoading}
    >
      <table className="historial-table usuarios-historial-table">
        <colgroup>
          <col style={{ width: '18%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '13%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '13%' }} />
        </colgroup>
        <thead>
          <tr>
            {renderSortHeader('apellidoYNombre', 'Apellido y Nombre')}
            {renderSortHeader('estado', 'Estado')}
            {renderSortHeader('fechaCreacion', 'Fecha de Creación')}
            {renderSortHeader('rol', 'Rol')}
            {renderSortHeader('cargo', 'Cargo')}
            {renderSortHeader('unidad', 'Unidad')}
            {renderSortHeader('ultimoAcceso', 'Último Acceso')}
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <>
              <tr className="sr-only" aria-live="polite">
                <td colSpan={7}>Cargando historial de usuarios...</td>
              </tr>
              {Array.from({ length: skeletonRows }, (_, idx) => (
                <tr key={`skeleton-${idx}`} className="usuarios-skeleton-row" aria-hidden="true">
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--wide" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--badge" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--date" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--medium" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--medium" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--medium" /></td>
                  <td><span className="usuarios-skeleton-bar usuarios-skeleton-bar--date" /></td>
                </tr>
              ))}
            </>
          ) : errorMessage ? (
            <tr className="usuarios-state-row">
              <td colSpan={7}>
                <div className="usuarios-empty-state">
                  <p className="usuarios-empty-text">No se pudo cargar el historial de usuarios.</p>
                  <button
                    type="button"
                    className="usuarios-state-action-btn"
                    onClick={onRetry}
                  >
                    <FiRefreshCw size={14} aria-hidden="true" />
                    <span>Reintentar</span>
                  </button>
                </div>
              </td>
            </tr>
          ) : usuarios.length === 0 ? (
            <tr className="usuarios-state-row">
              <td colSpan={7}>
                <div className="usuarios-empty-state">
                  <FiUsers size={22} className="usuarios-empty-icon" aria-hidden="true" />
                  <p className="usuarios-empty-text">
                    {hasActiveFilters
                      ? 'No se encontraron usuarios con los filtros aplicados.'
                      : 'No hay usuarios registrados en el historial.'}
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
            usuarios.map((usuario) => {
              const nombreCompleto = formatUsuarioNombre(usuario);
              const fechaCreacion = formatFechaCreacion(usuario.fechaCreacion);
              const rolLabel = formatOptionalText(usuario.rol);
              const cargoLabel = formatOptionalText(usuario.cargo);
              const unidadLabel = formatOptionalText(usuario.unidad);
              const ultimoAcceso = formatUltimoAcceso(usuario.ultimoAcceso);
              const estadoLabel = formatOptionalText(usuario.estado);
              const estadoVariant = getEstadoBadgeVariant(usuario.estado);
              const isSinAcceso = !usuario.ultimoAcceso || !usuario.ultimoAcceso.trim();

              return (
                <tr key={usuario.id}>
                  <th
                    scope="row"
                    className="usuarios-row-header"
                    title={nombreCompleto}
                  >
                    {nombreCompleto}
                  </th>
                  <td className="usuarios-estado-cell">
                    <span className={`usuarios-estado-badge ${estadoVariant}`}>
                      <span className="usuarios-estado-dot" aria-hidden="true" />
                      {estadoLabel}
                    </span>
                  </td>
                  <td className="usuarios-date-cell" title={fechaCreacion}>
                    {fechaCreacion}
                  </td>
                  <td title={rolLabel}>{rolLabel}</td>
                  <td
                    className={cargoLabel === '-' ? 'usuarios-muted-cell' : undefined}
                    title={cargoLabel !== '-' ? cargoLabel : undefined}
                  >
                    {cargoLabel}
                  </td>
                  <td
                    className={unidadLabel === '-' ? 'usuarios-muted-cell' : undefined}
                    title={unidadLabel !== '-' ? unidadLabel : undefined}
                  >
                    {unidadLabel}
                  </td>
                  <td
                    className={`usuarios-date-cell${isSinAcceso ? ' usuarios-muted-cell' : ''}`}
                    title={ultimoAcceso}
                  >
                    {ultimoAcceso}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
