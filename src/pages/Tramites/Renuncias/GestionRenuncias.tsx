import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import DatePicker, { registerLocale } from 'react-datepicker';
import { es } from 'date-fns/locale/es';
import 'react-datepicker/dist/react-datepicker.css';
import {
  FiAlertCircle,
  FiCalendar,
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiFileText,
  FiFilter,
  FiPlus,
  FiPrinter,
  FiRefreshCw,
  FiSearch,
  FiX,
} from 'react-icons/fi';
import RenunciaComprobanteModal from '../../../components/RenunciaComprobanteModal';
import { isAuditor, isGlobalAdmin, isUnitAdmin } from '../../../utils/auth';
import {
  fetchMotivosRenuncia,
  fetchRenunciaDetalle,
  fetchRenuncias,
  fetchUnidadesCatalog,
  formatDateShortEs,
  formatEstadoRenunciaLabel,
  formatLocalDateToIso,
  getEstadoRenunciaVariant,
  normalizeEstadoRenuncia,
  parseIsoToLocalDate,
  searchDocentesForRenuncia,
  type DocenteSearchOption,
  type MotivoRenuncia,
  type RenunciaDetailDTO,
  type RenunciaListDTO,
  type UnidadOption,
} from '../../../utils/gestionRenuncias';
import CargarResolucionModal, { type CargarResolucionTarget } from './CargarResolucionModal';
import NuevaRenunciaForm from './NuevaRenunciaForm';
import './GestionRenuncias.css';

registerLocale('es', es);

interface GestionRenunciasProps {
  onLogout?: () => void;
  initialEstado?: string;
}

const PAGE_SIZE = 10;

export default function GestionRenuncias({ onLogout, initialEstado = '' }: GestionRenunciasProps) {
  const docenteFilterId = useId();
  const estadoFilterId = useId();
  const motivoFilterId = useId();
  const unidadFilterId = useId();
  const fechaDesdeId = useId();
  const fechaHastaId = useId();

  const userIsGlobalAdmin = useMemo(() => isGlobalAdmin(), []);
  const userIsUnitAdmin = useMemo(() => isUnitAdmin(), []);
  const userIsAuditor = useMemo(() => isAuditor(), []);
  const canViewList = userIsGlobalAdmin || userIsUnitAdmin || userIsAuditor;
  const canManage = userIsGlobalAdmin || userIsUnitAdmin;
  const canFilterUnidad = userIsGlobalAdmin || userIsAuditor;

  // View mode: 'listado' | 'nueva'
  const [viewMode, setViewMode] = useState<'listado' | 'nueva'>('listado');

  // Catalogs
  const [motivos, setMotivos] = useState<MotivoRenuncia[]>([]);
  const [unidades, setUnidades] = useState<UnidadOption[]>([]);

  // Filters
  const [docenteSearchTerm, setDocenteSearchTerm] = useState<string>('');
  const [docenteSuggestions, setDocenteSuggestions] = useState<DocenteSearchOption[]>([]);
  const [showDocenteSuggestions, setShowDocenteSuggestions] = useState<boolean>(false);
  const [selectedFilterDocente, setSelectedFilterDocente] =
    useState<DocenteSearchOption | null>(null);
  const docenteFilterRef = useRef<HTMLDivElement>(null);

  const [estado, setEstado] = useState<string>(initialEstado);
  const [motivoId, setMotivoId] = useState<string>('');
  const [unidadId, setUnidadId] = useState<string>('');
  const [fechaDesde, setFechaDesde] = useState<string>('');
  const [fechaHasta, setFechaHasta] = useState<string>('');

  useEffect(() => {
    setEstado(initialEstado);
    setPage(0);
  }, [initialEstado]);

  // List & Pagination
  const [items, setItems] = useState<RenunciaListDTO[]>([]);
  const [page, setPage] = useState<number>(0);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // Action feedback & modals
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<number | null>(null);
  const [comprobanteDetalle, setComprobanteDetalle] = useState<RenunciaDetailDTO | null>(null);
  const [resolucionTarget, setResolucionTarget] = useState<CargarResolucionTarget | null>(null);

  const isDateRangeInvalid = Boolean(fechaDesde && fechaHasta && fechaDesde > fechaHasta);

  // Load motivos and unidades catalogs
  useEffect(() => {
    if (!canViewList) return;
    const controller = new AbortController();

    fetchMotivosRenuncia(controller.signal, onLogout)
      .then((list) => {
        if (!controller.signal.aborted) setMotivos(list);
      })
      .catch(() => {
        // handled silently; selects stay empty
      });

    if (canFilterUnidad) {
      fetchUnidadesCatalog(controller.signal, onLogout)
        .then((list) => {
          if (!controller.signal.aborted) setUnidades(list);
        })
        .catch(() => {
          // ignore
        });
    }

    return () => controller.abort();
  }, [canViewList, canFilterUnidad, onLogout]);

  // Close docente filter dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (docenteFilterRef.current && !docenteFilterRef.current.contains(e.target as Node)) {
        setShowDocenteSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced docente search for filter
  useEffect(() => {
    if (selectedFilterDocente) return;
    const trimmed = docenteSearchTerm.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await searchDocentesForRenuncia(trimmed, false, controller.signal, onLogout);
        if (!controller.signal.aborted) {
          setDocenteSuggestions(res);
          setShowDocenteSuggestions(true);
        }
      } catch {
        if (!controller.signal.aborted) {
          setDocenteSuggestions([]);
        }
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [docenteSearchTerm, selectedFilterDocente, onLogout]);

  const selectedFilterDocenteId = selectedFilterDocente?.id;

  // Fetch renuncias list
  useEffect(() => {
    if (!canViewList || viewMode !== 'listado' || isDateRangeInvalid) return;

    const controller = new AbortController();

    const loadRenuncias = async () => {
      setIsLoading(true);
      setListError(null);
      try {
        const res = await fetchRenuncias(
          {
            docenteId: selectedFilterDocenteId,
            estado: estado || undefined,
            motivoId: motivoId || undefined,
            unidadId: canFilterUnidad && unidadId ? unidadId : undefined,
            fechaDesde: fechaDesde || undefined,
            fechaHasta: fechaHasta || undefined,
            page,
            size: PAGE_SIZE,
          },
          controller.signal,
          onLogout
        );
        if (controller.signal.aborted) return;
        setItems(res.content);
        setTotalElements(res.totalElements);
        setTotalPages(res.totalPages);
      } catch (err) {
        if (controller.signal.aborted) return;
        setListError(
          err instanceof Error ? err.message : 'No se pudieron cargar las renuncias.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void loadRenuncias();

    return () => controller.abort();
  }, [
    canViewList,
    viewMode,
    selectedFilterDocenteId,
    estado,
    motivoId,
    unidadId,
    canFilterUnidad,
    fechaDesde,
    fechaHasta,
    isDateRangeInvalid,
    page,
    reloadTick,
    onLogout,
  ]);

  const effectiveListError = isDateRangeInvalid
    ? 'La fecha "Desde" no puede ser posterior a la fecha "Hasta".'
    : listError;

  const hasActiveFilters = Boolean(
    selectedFilterDocente || estado || motivoId || (canFilterUnidad && unidadId) || fechaDesde || fechaHasta
  );

  const handleClearFilters = () => {
    setSelectedFilterDocente(null);
    setDocenteSearchTerm('');
    setDocenteSuggestions([]);
    setShowDocenteSuggestions(false);
    setEstado('');
    setMotivoId('');
    setUnidadId('');
    setFechaDesde('');
    setFechaHasta('');
    setPage(0);
  };

  const handleOpenComprobante = useCallback(
    async (renunciaId: number) => {
      setLoadingDetailId(renunciaId);
      setFeedbackBanner(null);
      try {
        const detail = await fetchRenunciaDetalle(renunciaId, undefined, onLogout);
        setComprobanteDetalle(detail);
      } catch (err) {
        setFeedbackBanner({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la constancia de la renuncia.',
        });
      } finally {
        setLoadingDetailId(null);
      }
    },
    [onLogout]
  );

  const handleOpenResolucionFromRow = (row: RenunciaListDTO) => {
    setFeedbackBanner(null);
    setResolucionTarget({
      renunciaId: row.renunciaId,
      docenteNombreCompleto: row.docenteNombreCompleto,
      motivoNombre: row.motivoNombre,
      nroParteActual: row.nroResolucion,
      fechaEfectivaActual: row.fechaEfectiva,
    });
  };

  const handleOpenResolucionFromModal = (detail: RenunciaDetailDTO) => {
    setResolucionTarget({
      renunciaId: detail.renunciaId,
      docenteNombreCompleto: detail.docenteNombreCompleto,
      motivoNombre: detail.motivoNombre,
      nroParteActual: detail.nroResolucion,
      fechaEfectivaActual: detail.fechaEfectiva,
    });
  };

  const handleResolucionUpdated = (updated: RenunciaDetailDTO) => {
    setResolucionTarget(null);
    // Update current list row immediately and refresh from backend
    setItems((prev) =>
      prev.map((item) =>
        item.renunciaId === updated.renunciaId
          ? {
              ...item,
              nroResolucion: updated.nroResolucion,
              estado: updated.estado,
              fechaEfectiva: updated.fechaEfectiva,
            }
          : item
      )
    );
    setComprobanteDetalle(updated);
    setFeedbackBanner({
      type: 'success',
      message: `Resolución N° ${updated.nroResolucion} cargada correctamente. Estado actual: ${formatEstadoRenunciaLabel(updated.estado)}.`,
    });
    setReloadTick((t) => t + 1);
  };

  if (!canViewList) {
    return (
      <div className="gr-container">
        <div className="gr-empty-card" role="alert">
          <FiAlertCircle size={24} aria-hidden="true" />
          <p>No tenés permisos para consultar el módulo de Renuncias.</p>
        </div>
      </div>
    );
  }

  if (comprobanteDetalle) {
    return (
      <>
        <RenunciaComprobanteModal
          mode="page"
          detalle={comprobanteDetalle}
          canManage={canManage}
          onCargarResolucion={handleOpenResolucionFromModal}
          onClose={() => setComprobanteDetalle(null)}
          onLogout={onLogout}
        />

        {resolucionTarget && (
          <CargarResolucionModal
            target={resolucionTarget}
            onClose={() => setResolucionTarget(null)}
            onSuccess={handleResolucionUpdated}
            onLogout={onLogout}
          />
        )}
      </>
    );
  }

  if (viewMode === 'nueva' && canManage) {
    return (
      <>
        <NuevaRenunciaForm
          motivos={motivos}
          onBack={() => {
            setViewMode('listado');
            setReloadTick((t) => t + 1);
          }}
          onCreated={() => {
            setReloadTick((t) => t + 1);
          }}
          onVerComprobante={(detail) => setComprobanteDetalle(detail)}
          onLogout={onLogout}
        />

        {resolucionTarget && (
          <CargarResolucionModal
            target={resolucionTarget}
            onClose={() => setResolucionTarget(null)}
            onSuccess={handleResolucionUpdated}
            onLogout={onLogout}
          />
        )}
      </>
    );
  }

  const startIndex = totalElements === 0 ? 0 : page * PAGE_SIZE + 1;
  const endIndex = Math.min((page + 1) * PAGE_SIZE, totalElements);

  return (
    <div className="gr-container">
      {/* Header Bar */}
      <div className="gr-header-row">
        <div>
          <h1 className="gr-title">Gestión de Renuncias Docentes</h1>
          <p className="gr-subtitle">
            Consultá renuncias registradas, actualizá Partes de Novedades a Resolución e imprimí
            constancias institucionales.
          </p>
        </div>

        <div className="gr-header-actions">
          <button
            type="button"
            className="gr-btn-refresh"
            onClick={() => setReloadTick((t) => t + 1)}
            disabled={isLoading}
            title="Actualizar listado"
          >
            <FiRefreshCw size={15} className={isLoading ? 'gr-spin' : ''} aria-hidden="true" />
            <span>Actualizar</span>
          </button>

          {canManage && (
            <button
              type="button"
              className="gr-btn-new"
              onClick={() => {
                setFeedbackBanner(null);
                setViewMode('nueva');
              }}
            >
              <FiPlus size={17} aria-hidden="true" />
              <span>Nueva Renuncia</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback banner */}
      {feedbackBanner && (
        <div
          className={`gr-banner gr-banner--${feedbackBanner.type}`}
          role={feedbackBanner.type === 'error' ? 'alert' : 'status'}
        >
          <div className="gr-banner-content">
            {feedbackBanner.type === 'success' ? (
              <FiCheckCircle size={17} aria-hidden="true" />
            ) : (
              <FiAlertCircle size={17} aria-hidden="true" />
            )}
            <span>{feedbackBanner.message}</span>
          </div>
          <button
            type="button"
            className="gr-banner-close"
            onClick={() => setFeedbackBanner(null)}
            aria-label="Descartar aviso"
          >
            <FiX size={15} />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <section className="gr-filters-card" aria-label="Filtros de renuncias">
        <div className="gr-filters-header">
          <div className="gr-filters-title">
            <FiFilter size={15} aria-hidden="true" />
            <span>Filtros</span>
          </div>
          {hasActiveFilters && (
            <button type="button" className="gr-btn-clear" onClick={handleClearFilters}>
              <FiX size={14} aria-hidden="true" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>

        <div className="gr-filters-grid">
          {/* Docente filter */}
          <div className="gr-filter-field gr-filter-docente" ref={docenteFilterRef}>
            <label htmlFor={docenteFilterId} className="gr-filter-label">
              Docente
            </label>
            {selectedFilterDocente ? (
              <div className="gr-selected-chip">
                <span className="gr-selected-chip-text">
                  {selectedFilterDocente.nombreCompleto}
                  {selectedFilterDocente.legajo != null
                    ? ` (Leg. ${selectedFilterDocente.legajo})`
                    : ''}
                </span>
                <button
                  type="button"
                  className="gr-selected-chip-clear"
                  onClick={() => {
                    setSelectedFilterDocente(null);
                    setDocenteSearchTerm('');
                    setPage(0);
                  }}
                  aria-label="Quitar filtro de docente"
                >
                  <FiX size={14} />
                </button>
              </div>
            ) : (
              <div className="gr-docente-input-wrap">
                <FiSearch size={14} className="gr-docente-search-icon" aria-hidden="true" />
                <input
                  id={docenteFilterId}
                  type="text"
                  className="gr-filter-input gr-filter-input--icon"
                  value={docenteSearchTerm}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDocenteSearchTerm(val);
                    if (val.trim().length < 2) {
                      setDocenteSuggestions([]);
                      setShowDocenteSuggestions(false);
                    }
                  }}
                  onFocus={() => {
                    if (docenteSuggestions.length > 0) setShowDocenteSuggestions(true);
                  }}
                  placeholder="Buscar docente..."
                  autoComplete="off"
                />
                {showDocenteSuggestions && (
                  <div className="gr-docente-dropdown" role="listbox">
                    {docenteSuggestions.length > 0 ? (
                      docenteSuggestions.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          className="gr-docente-option"
                          onClick={() => {
                            setSelectedFilterDocente(doc);
                            setDocenteSearchTerm('');
                            setShowDocenteSuggestions(false);
                            setPage(0);
                          }}
                        >
                          <strong>{doc.nombreCompleto}</strong>
                          <span>
                            {doc.legajo != null ? `Legajo ${doc.legajo}` : ''}
                            {doc.unidadNombre ? ` · ${doc.unidadNombre}` : ''}
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="gr-docente-empty">Sin resultados</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Estado filter */}
          <div className="gr-filter-field">
            <label htmlFor={estadoFilterId} className="gr-filter-label">
              Estado
            </label>
            <select
              id={estadoFilterId}
              className="gr-filter-input"
              value={estado}
              onChange={(e) => {
                setEstado(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Todos los estados</option>
              <option value="PARTE_NOVEDADES">Parte de Novedades</option>
              <option value="RESUELTA">Resuelta</option>
              <option value="EFECTIVA">Efectiva</option>
            </select>
          </div>

          {/* Motivo filter */}
          <div className="gr-filter-field">
            <label htmlFor={motivoFilterId} className="gr-filter-label">
              Motivo
            </label>
            <select
              id={motivoFilterId}
              className="gr-filter-input"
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

          {/* Unidad filter (ADMIN_GLOBAL & AUDITOR only) */}
          {canFilterUnidad && (
            <div className="gr-filter-field">
              <label htmlFor={unidadFilterId} className="gr-filter-label">
                Unidad Académica
              </label>
              <select
                id={unidadFilterId}
                className="gr-filter-input"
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

          {/* Fecha Desde */}
          <div className="gr-filter-field">
            <label htmlFor={fechaDesdeId} className="gr-filter-label">
              Desde
            </label>
            <div className="gr-datepicker-wrap">
              <DatePicker
                id={fechaDesdeId}
                selected={parseIsoToLocalDate(fechaDesde)}
                onChange={(date: Date | null) => {
                  setFechaDesde(formatLocalDateToIso(date));
                  setPage(0);
                }}
                dateFormat="dd/MM/yyyy"
                locale="es"
                placeholderText="dd/mm/aaaa"
                autoComplete="off"
                className="gr-filter-input gr-filter-input--date"
                wrapperClassName="gr-datepicker-fullwidth"
              />
              <FiCalendar className="gr-datepicker-icon" size={15} aria-hidden="true" />
            </div>
          </div>

          {/* Fecha Hasta */}
          <div className="gr-filter-field">
            <label htmlFor={fechaHastaId} className="gr-filter-label">
              Hasta
            </label>
            <div className="gr-datepicker-wrap">
              <DatePicker
                id={fechaHastaId}
                selected={parseIsoToLocalDate(fechaHasta)}
                onChange={(date: Date | null) => {
                  setFechaHasta(formatLocalDateToIso(date));
                  setPage(0);
                }}
                dateFormat="dd/MM/yyyy"
                locale="es"
                placeholderText="dd/mm/aaaa"
                autoComplete="off"
                className="gr-filter-input gr-filter-input--date"
                wrapperClassName="gr-datepicker-fullwidth"
              />
              <FiCalendar className="gr-datepicker-icon" size={15} aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      {/* Table Card */}
      <section className="gr-table-card" aria-label="Listado de renuncias">
        {effectiveListError && (
          <div className="gr-error-state" role="alert">
            <FiAlertCircle size={20} aria-hidden="true" />
            <span>{effectiveListError}</span>
          </div>
        )}

        {!effectiveListError && (
          <div className="gr-table-scroll">
            <table className="gr-table">
              <thead>
                <tr>
                  <th scope="col">N° Parte / Res.</th>
                  <th scope="col">Docente</th>
                  <th scope="col">Motivo</th>
                  <th scope="col">Unidad</th>
                  <th scope="col">Registro</th>
                  <th scope="col">Fecha Efectiva</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="gr-col-actions">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="gr-table-message">
                      Cargando renuncias...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="gr-table-message">
                      {hasActiveFilters
                        ? 'No se encontraron renuncias que coincidan con los filtros aplicados.'
                        : 'Aún no hay renuncias registradas.'}
                    </td>
                  </tr>
                ) : (
                  items.map((row) => {
                    const estadoNorm = normalizeEstadoRenuncia(row.estado);
                    const estadoVariant = getEstadoRenunciaVariant(row.estado);
                    const isParteNovedades = estadoNorm === 'PARTE_NOVEDADES';
                    const isLoadingRow = loadingDetailId === row.renunciaId;

                    return (
                      <tr key={row.renunciaId}>
                        <td className="gr-cell-nro">
                          <strong>{row.nroResolucion || `#${row.renunciaId}`}</strong>
                        </td>
                        <td>
                          <div className="gr-cell-docente">
                            <strong>{row.docenteNombreCompleto}</strong>
                            {row.docenteLegajo != null && (
                              <span className="gr-cell-legajo">Leg. {row.docenteLegajo}</span>
                            )}
                          </div>
                        </td>
                        <td>{row.motivoNombre}</td>
                        <td>{row.unidadNombre || '—'}</td>
                        <td>{formatDateShortEs(row.fecha)}</td>
                        <td>{formatDateShortEs(row.fechaEfectiva)}</td>
                        <td>
                          <span className={`gr-badge gr-badge--${estadoVariant}`}>
                            {formatEstadoRenunciaLabel(row.estado)}
                          </span>
                        </td>
                        <td className="gr-col-actions">
                          <div className="gr-row-actions">
                            <button
                              type="button"
                              className="gr-action-btn gr-action-btn--print"
                              disabled={isLoadingRow}
                              onClick={() => handleOpenComprobante(row.renunciaId)}
                              title="Ver / Imprimir constancia"
                            >
                              <FiPrinter size={14} aria-hidden="true" />
                              <span>{isLoadingRow ? 'Cargando...' : 'Ver / Imprimir'}</span>
                            </button>

                            {isParteNovedades && canManage && (
                              <button
                                type="button"
                                className="gr-action-btn gr-action-btn--resolucion"
                                onClick={() => handleOpenResolucionFromRow(row)}
                                title="Cargar N° de Resolución definitivo"
                              >
                                <FiFileText size={14} aria-hidden="true" />
                                <span>Cargar Resolución</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {!effectiveListError && totalElements > 0 && (
          <footer className="gr-pagination">
            <span className="gr-pagination-info">
              Mostrando {startIndex}–{endIndex} de {totalElements}{' '}
              {totalElements === 1 ? 'renuncia' : 'renuncias'}
            </span>
            <div className="gr-pagination-controls">
              <button
                type="button"
                className="gr-page-btn"
                disabled={page <= 0 || isLoading}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                aria-label="Página anterior"
              >
                <FiChevronLeft size={16} />
                <span>Anterior</span>
              </button>
              <span className="gr-page-indicator">
                Página {page + 1} de {Math.max(1, totalPages)}
              </span>
              <button
                type="button"
                className="gr-page-btn"
                disabled={page + 1 >= totalPages || isLoading}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Página siguiente"
              >
                <span>Siguiente</span>
                <FiChevronRight size={16} />
              </button>
            </div>
          </footer>
        )}
      </section>

      {/* Modals */}
      {resolucionTarget && (
        <CargarResolucionModal
          target={resolucionTarget}
          onClose={() => setResolucionTarget(null)}
          onSuccess={handleResolucionUpdated}
          onLogout={onLogout}
        />
      )}
    </div>
  );
}
