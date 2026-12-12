import { useState, useEffect, useMemo, useId } from 'react';
import {
  FiAlertCircle,
  FiChevronLeft,
  FiChevronRight,
  FiEye,
  FiFilter,
  FiPaperclip,
  FiRefreshCw,
  FiSearch,
  FiX,
} from 'react-icons/fi';
import { isGlobalAdmin, isUnitAdmin } from '../../../utils/auth';
import {
  fetchMotivosLicencia,
  type MotivoLicenciaOption,
} from '../../../utils/solicitarLicencia';
import {
  fetchSolicitudesLicencias,
  fetchUnidadesCatalog,
  formatDateShortEs,
  formatEstadoLicenciaLabel,
  normalizeEstadoLicencia,
  type EstadoLicenciaFiltro,
  type LicenciaSolicitudListDTO,
  type UnidadOption,
} from '../../../utils/gestionLicencias';
import RevisarLicenciaModal from './RevisarLicenciaModal';
import './GestionLicencias.css';

interface GestionLicenciasProps {
  onLogout?: () => void;
}

const ESTADO_OPTIONS: Array<{ value: EstadoLicenciaFiltro; label: string }> = [
  { value: 'PENDIENTE', label: 'Pendientes' },
  { value: 'APROBADA', label: 'Aprobadas' },
  { value: 'RECHAZADA', label: 'Rechazadas' },
  { value: 'FINALIZADA', label: 'Finalizadas' },
  { value: 'TODAS', label: 'Todas' },
];

const PAGE_SIZE = 10;

export default function GestionLicencias({ onLogout }: GestionLicenciasProps) {
  const searchFieldId = useId();
  const estadoFieldId = useId();
  const motivoFieldId = useId();
  const unidadFieldId = useId();
  const fechaDesdeFieldId = useId();
  const fechaHastaFieldId = useId();

  const userIsGlobalAdmin = useMemo(() => isGlobalAdmin(), []);
  const userIsUnitAdmin = useMemo(() => isUnitAdmin(), []);
  const canManage = userIsGlobalAdmin || userIsUnitAdmin;

  // Catalogs
  const [motivos, setMotivos] = useState<MotivoLicenciaOption[]>([]);
  const [unidades, setUnidades] = useState<UnidadOption[]>([]);

  // Filters
  const [estado, setEstado] = useState<EstadoLicenciaFiltro>('PENDIENTE');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [motivoId, setMotivoId] = useState<string>('');
  const [unidadId, setUnidadId] = useState<string>('');
  const [fechaDesde, setFechaDesde] = useState<string>('');
  const [fechaHasta, setFechaHasta] = useState<string>('');
  const [page, setPage] = useState<number>(0);

  // Data
  const [items, setItems] = useState<LicenciaSolicitudListDTO[]>([]);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // Review Modal
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load catalogs
  useEffect(() => {
    if (!canManage) return;
    const controller = new AbortController();

    fetchMotivosLicencia(controller.signal, onLogout)
      .then((list) => {
        if (!controller.signal.aborted) setMotivos(list);
      })
      .catch(() => {
        // Non-blocking catalog failure
      });

    if (userIsGlobalAdmin) {
      fetchUnidadesCatalog(controller.signal, onLogout)
        .then((list) => {
          if (!controller.signal.aborted) setUnidades(list);
        })
        .catch(() => {
          // Non-blocking catalog failure
        });
    }

    return () => controller.abort();
  }, [canManage, userIsGlobalAdmin, onLogout]);

  // Fetch solicitudes
  useEffect(() => {
    if (!canManage) {
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setErrorMsg(null);

    fetchSolicitudesLicencias(
      {
        estado,
        search: debouncedSearch || undefined,
        motivoId: motivoId || undefined,
        fechaDesde: fechaDesde || undefined,
        fechaHasta: fechaHasta || undefined,
        unidadId: userIsGlobalAdmin && unidadId ? unidadId : undefined,
        page,
        size: PAGE_SIZE,
      },
      controller.signal,
      onLogout
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        setItems(res.content);
        setTotalElements(res.totalElements);
        setTotalPages(res.totalPages);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las solicitudes de licencia.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [
    canManage,
    estado,
    debouncedSearch,
    motivoId,
    fechaDesde,
    fechaHasta,
    unidadId,
    userIsGlobalAdmin,
    page,
    reloadTick,
    onLogout,
  ]);

  const hasActiveFilters =
    estado !== 'PENDIENTE' ||
    searchInput.trim() !== '' ||
    motivoId !== '' ||
    unidadId !== '' ||
    fechaDesde !== '' ||
    fechaHasta !== '';

  const handleResetFilters = () => {
    setEstado('PENDIENTE');
    setSearchInput('');
    setDebouncedSearch('');
    setMotivoId('');
    setUnidadId('');
    setFechaDesde('');
    setFechaHasta('');
    setPage(0);
  };

  if (!canManage) {
    return (
      <div className="gl-permission-box" role="alert">
        <FiAlertCircle size={24} aria-hidden="true" />
        <div>
          <h2>Acceso restringido</h2>
          <p>
            Solo los usuarios con rol Administrador Global o Administrador de Unidad pueden
            gestionar solicitudes de licencia.
          </p>
        </div>
      </div>
    );
  }

  const startIndex = totalElements === 0 ? 0 : page * PAGE_SIZE + 1;
  const endIndex = Math.min((page + 1) * PAGE_SIZE, totalElements);

  return (
    <div className="gl-container">
      {/* Header */}
      <div className="gl-header">
        <div>
          <h1 className="gl-title">Gestión de Solicitudes de Licencia</h1>
          <p className="gl-subtitle">
            Revisá, aprobá o rechazá las licencias solicitadas por los docentes y emití la
            documentación oficial.
          </p>
        </div>

        <div className="gl-header-summary">
          <span className="gl-count-badge">
            {totalElements} {totalElements === 1 ? 'solicitud' : 'solicitudes'}
          </span>
          <button
            type="button"
            className="gl-btn gl-btn-secondary gl-btn-sm"
            onClick={() => setReloadTick((t) => t + 1)}
            disabled={isLoading}
            title="Actualizar listado"
          >
            <FiRefreshCw size={15} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      <section className="gl-filters-panel" aria-label="Filtros de solicitudes de licencia">
        <div className="gl-filters-row">
          <div className="gl-filter-group gl-filter-search">
            <label htmlFor={searchFieldId} className="gl-filter-label">
              Buscar
            </label>
            <div className="gl-search-wrap">
              <FiSearch className="gl-search-icon" aria-hidden="true" />
              <input
                id={searchFieldId}
                type="search"
                className="gl-input gl-input-search"
                placeholder="Docente, legajo, resolución o motivo..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
          </div>

          <div className="gl-filter-group">
            <label htmlFor={estadoFieldId} className="gl-filter-label">
              Estado
            </label>
            <select
              id={estadoFieldId}
              className="gl-select"
              value={estado}
              onChange={(e) => {
                setEstado(e.target.value as EstadoLicenciaFiltro);
                setPage(0);
              }}
            >
              {ESTADO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="gl-filter-group">
            <label htmlFor={motivoFieldId} className="gl-filter-label">
              Motivo
            </label>
            <select
              id={motivoFieldId}
              className="gl-select"
              value={motivoId}
              onChange={(e) => {
                setMotivoId(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Todos los motivos</option>
              {motivos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>

          {userIsGlobalAdmin && (
            <div className="gl-filter-group">
              <label htmlFor={unidadFieldId} className="gl-filter-label">
                Unidad Académica
              </label>
              <select
                id={unidadFieldId}
                className="gl-select"
                value={unidadId}
                onChange={(e) => {
                  setUnidadId(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">Todas las unidades</option>
                {unidades.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="gl-filters-row gl-filters-row--secondary">
          <div className="gl-filter-group">
            <label htmlFor={fechaDesdeFieldId} className="gl-filter-label">
              Fecha inicio desde
            </label>
            <input
              id={fechaDesdeFieldId}
              type="date"
              className="gl-input"
              value={fechaDesde}
              onChange={(e) => {
                setFechaDesde(e.target.value);
                setPage(0);
              }}
            />
          </div>

          <div className="gl-filter-group">
            <label htmlFor={fechaHastaFieldId} className="gl-filter-label">
              Fecha inicio hasta
            </label>
            <input
              id={fechaHastaFieldId}
              type="date"
              className="gl-input"
              value={fechaHasta}
              onChange={(e) => {
                setFechaHasta(e.target.value);
                setPage(0);
              }}
            />
          </div>

          <div className="gl-filter-actions">
            {hasActiveFilters && (
              <button
                type="button"
                className="gl-btn gl-btn-ghost gl-btn-sm"
                onClick={handleResetFilters}
              >
                <FiX size={15} />
                <span>Restablecer filtros</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Error State */}
      {errorMsg && (
        <div className="gl-error-banner" role="alert">
          <div className="gl-error-banner-left">
            <FiAlertCircle size={18} aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            className="gl-btn gl-btn-secondary gl-btn-sm"
            onClick={() => setReloadTick((t) => t + 1)}
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Table */}
      <div className="gl-table-card">
        {isLoading ? (
          <div className="gl-state-box" aria-live="polite">
            <div className="gl-spinner" aria-hidden="true" />
            <p>Cargando solicitudes de licencia...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="gl-state-box">
            <FiFilter size={26} aria-hidden="true" />
            <p className="gl-empty-title">No se encontraron solicitudes de licencia</p>
            <p className="gl-empty-desc">
              {estado === 'PENDIENTE'
                ? 'No hay solicitudes pendientes que coincidan con los filtros seleccionados.'
                : 'Probá modificando o restableciendo los filtros de búsqueda.'}
            </p>
          </div>
        ) : (
          <div className="gl-table-scroll">
            <table className="gl-table">
              <thead>
                <tr>
                  <th>Legajo</th>
                  <th>Docente</th>
                  <th>Unidad</th>
                  <th>Motivo</th>
                  <th>Período</th>
                  <th>Días</th>
                  <th>Resolución</th>
                  <th>Estado</th>
                  <th className="gl-col-center">Adjuntos</th>
                  <th className="gl-col-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const normEstado = normalizeEstadoLicencia(item.estado);
                  return (
                    <tr key={item.id}>
                      <td className="gl-mono">
                        {item.docenteLegajo != null ? item.docenteLegajo : '—'}
                      </td>
                      <td className="gl-docente-cell">
                        <strong>{item.docenteNombreCompleto}</strong>
                      </td>
                      <td>{item.unidadNombre || '—'}</td>
                      <td>{item.motivoNombre || '—'}</td>
                      <td className="gl-nowrap">
                        {formatDateShortEs(item.fechaInicio)} —{' '}
                        {formatDateShortEs(item.fechaFin || item.fechaFinEstim)}
                      </td>
                      <td className="gl-nowrap">
                        {item.cantidadDias != null ? `${item.cantidadDias} d` : '—'}
                      </td>
                      <td className="gl-nowrap">
                        {item.nroResolucion ? (
                          <span className="gl-res-code">{item.nroResolucion}</span>
                        ) : (
                          <span className="gl-muted">Sin asignar</span>
                        )}
                      </td>
                      <td>
                        <span className={`gl-status-badge gl-status--${normEstado.toLowerCase()}`}>
                          {formatEstadoLicenciaLabel(item.estado)}
                        </span>
                      </td>
                      <td className="gl-col-center">
                        {item.tieneAdjuntos ? (
                          <span
                            className="gl-adjuntos-pill"
                            title="Posee documentación adjunta"
                            aria-label="Posee documentación adjunta"
                          >
                            <FiPaperclip size={14} aria-hidden="true" />
                            <span>Sí</span>
                          </span>
                        ) : (
                          <span className="gl-muted">No</span>
                        )}
                      </td>
                      <td className="gl-col-right">
                        <button
                          type="button"
                          className="gl-btn gl-btn-primary gl-btn-sm"
                          onClick={() => setReviewingId(item.id)}
                        >
                          <FiEye size={15} aria-hidden="true" />
                          <span>Revisar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!isLoading && totalElements > 0 && (
          <div className="gl-pagination">
            <span className="gl-pagination-info">
              Mostrando <strong>{startIndex}</strong>–<strong>{endIndex}</strong> de{' '}
              <strong>{totalElements}</strong> solicitudes
            </span>
            <div className="gl-pagination-controls">
              <button
                type="button"
                className="gl-btn gl-btn-secondary gl-btn-sm"
                disabled={page <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <FiChevronLeft size={15} />
                <span>Anterior</span>
              </button>
              <span className="gl-page-indicator">
                Página {page + 1} de {Math.max(1, totalPages)}
              </span>
              <button
                type="button"
                className="gl-btn gl-btn-secondary gl-btn-sm"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <span>Siguiente</span>
                <FiChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {reviewingId !== null && (
        <RevisarLicenciaModal
          licenciaId={reviewingId}
          canManage={canManage}
          onClose={() => setReviewingId(null)}
          onUpdated={() => setReloadTick((t) => t + 1)}
          onLogout={onLogout}
        />
      )}
    </div>
  );
}
