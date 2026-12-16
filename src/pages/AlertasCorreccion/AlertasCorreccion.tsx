import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  FiAlertCircle,
  FiCheck,
  FiCheckCircle,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiEdit3,
  FiRefreshCw,
  FiSearch,
  FiShieldOff,
  FiSlash,
  FiUser,
  FiX,
} from 'react-icons/fi';
import Sidebar, { type SidebarItem } from '../../components/Sidebar';
import Topbar from '../../components/Topbar';
import { isGlobalAdmin, isUnitAdmin } from '../../utils/auth';
import {
  actualizarEstadoAlerta,
  AlertaApiError,
  fetchAlertasCorreccion,
  formatAlertaDateTime,
  formatEstadoAlertaLabel,
  formatRolAlertaLabel,
  formatUsuarioResumen,
  type AlertaCorreccionResponseDTO,
  type EstadoAlertaCorreccion,
  type EstadoAlertaFiltro,
} from '../../utils/alertasCorreccion';
import './AlertasCorreccion.css';

type AlertasTargetPage = SidebarItem | 'docente_detalle' | 'modificar_docente';

interface AlertasCorreccionProps {
  onLogout?: () => void;
  onNavigate?: (page: AlertasTargetPage, data?: unknown) => void;
  onBack?: () => void;
}

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as LooseRecord)
    : null;

interface UnidadOption {
  unidadId: number;
  nombre: string;
}

interface DocenteFilterOption {
  id: number;
  label: string;
  dni?: string;
}

const PAGE_SIZE = 20;

const ESTADO_TABS: { value: EstadoAlertaFiltro; label: string }[] = [
  { value: 'PENDIENTE', label: 'Pendientes' },
  { value: 'RESUELTA', label: 'Resueltas' },
  { value: 'DESCARTADA', label: 'Descartadas' },
  { value: 'TODAS', label: 'Todas' },
];

export default function AlertasCorreccion({ onLogout, onNavigate, onBack }: AlertasCorreccionProps) {
  const userIsGlobalAdmin = useMemo(() => isGlobalAdmin(), []);
  const userIsUnitAdmin = useMemo(() => isUnitAdmin(), []);
  const canAccess = userIsGlobalAdmin || userIsUnitAdmin;

  const unidadSelectId = useId();
  const docenteSearchId = useId();

  // Filters & pagination
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoAlertaFiltro>('PENDIENTE');
  const [selectedUnidadId, setSelectedUnidadId] = useState<string>('');
  const [unidadesList, setUnidadesList] = useState<UnidadOption[]>([]);

  // Docente search filter (resolves docenteId)
  const [docenteQuery, setDocenteQuery] = useState<string>('');
  const [docenteSuggestions, setDocenteSuggestions] = useState<DocenteFilterOption[]>([]);
  const [showDocenteSuggestions, setShowDocenteSuggestions] = useState<boolean>(false);
  const [selectedDocenteFilter, setSelectedDocenteFilter] = useState<DocenteFilterOption | null>(null);
  const docenteFilterRef = useRef<HTMLDivElement>(null);

  const [page, setPage] = useState<number>(0);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // List state
  const [alertas, setAlertas] = useState<AlertaCorreccionResponseDTO[]>([]);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(() => canAccess);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Action feedback
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Load unidades for ADMIN_GLOBAL filter
  useEffect(() => {
    if (!userIsGlobalAdmin) return;

    const controller = new AbortController();
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
    const token = localStorage.getItem('token');
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    fetch(`${apiUrl}/api/unidades`, { headers, signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        if (!data || controller.signal.aborted) return;
        const dataRec = asRecord(data);
        const rawList: unknown[] = Array.isArray(data)
          ? data
          : Array.isArray(dataRec?.content)
            ? (dataRec.content as unknown[])
            : [];
        const mapped: UnidadOption[] = rawList
          .map((item) => {
            const u = asRecord(item) || {};
            const unidadId = Number(u.unidadId ?? u.id);
            const nombre = String(u.unidadNombre ?? u.nombre ?? `Unidad ${u.unidadId ?? u.id}`);
            return { unidadId, nombre };
          })
          .filter((u) => Number.isFinite(u.unidadId))
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
        setUnidadesList(mapped);
      })
      .catch(() => {
        // ignore unidad load error
      });

    return () => controller.abort();
  }, [userIsGlobalAdmin]);

  // Close docente autocomplete dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (docenteFilterRef.current && !docenteFilterRef.current.contains(e.target as Node)) {
        setShowDocenteSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounced docente search for docenteId filter
  useEffect(() => {
    if (!canAccess) return;
    const trimmed = docenteQuery.trim();
    if (trimmed.length < 2 || selectedDocenteFilter) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
        const token = localStorage.getItem('token');
        const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(
          `${apiUrl}/api/docentes?search=${encodeURIComponent(trimmed)}&page=0&size=8`,
          { headers, signal: controller.signal }
        );
        if (!res.ok || controller.signal.aborted) return;
        const data: unknown = await res.json();
        const dataRec = asRecord(data);
        const list: unknown[] = Array.isArray(dataRec?.content)
          ? (dataRec.content as unknown[])
          : Array.isArray(data)
            ? data
            : [];
        const options: DocenteFilterOption[] = list
          .map((item) => {
            const d = asRecord(item) || {};
            const dp = asRecord(d.datosPersonales) || {};
            const id = Number(d.usuarioId ?? d.id);
            const apellido = String(d.apellido ?? dp.apellido ?? '').trim();
            const nombre = String(d.nombre ?? dp.nombre ?? '').trim();
            const label =
              apellido && nombre ? `${apellido}, ${nombre}` : nombre || apellido || `Docente #${id}`;
            const dni = d.dni ?? dp.dni;
            return {
              id,
              label,
              dni: dni != null ? String(dni) : undefined,
            };
          })
          .filter((opt) => Number.isFinite(opt.id));
        setDocenteSuggestions(options);
        setShowDocenteSuggestions(true);
      } catch {
        if (!controller.signal.aborted) {
          setDocenteSuggestions([]);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [canAccess, docenteQuery, selectedDocenteFilter]);

  // Fetch paginated correction alerts
  useEffect(() => {
    if (!canAccess) return;

    const controller = new AbortController();
    const estadoParam: EstadoAlertaCorreccion | null =
      estadoFiltro === 'TODAS' ? null : estadoFiltro;
    const unidadParam =
      userIsGlobalAdmin && selectedUnidadId ? Number(selectedUnidadId) : null;
    const docenteIdParam = selectedDocenteFilter ? selectedDocenteFilter.id : null;

    const loadAlertas = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetchAlertasCorreccion(
          {
            estado: estadoParam,
            docenteId: docenteIdParam,
            unidadId: unidadParam,
            page,
            size: PAGE_SIZE,
            sort: 'fechaCreacion,desc',
          },
          controller.signal,
          onLogout
        );
        if (controller.signal.aborted) return;
        setAlertas(res.content);
        setTotalElements(res.totalElements);
        setTotalPages(res.totalPages);
      } catch (err) {
        if (controller.signal.aborted) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las alertas de corrección.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void loadAlertas();

    return () => controller.abort();
  }, [
    canAccess,
    estadoFiltro,
    selectedUnidadId,
    selectedDocenteFilter,
    userIsGlobalAdmin,
    page,
    reloadTick,
    onLogout,
  ]);

  const handleEstadoTabChange = (nextEstado: EstadoAlertaFiltro) => {
    setEstadoFiltro(nextEstado);
    setPage(0);
    setActionBanner(null);
  };

  const handleUnidadChange = (nextUnidadId: string) => {
    setSelectedUnidadId(nextUnidadId);
    setPage(0);
  };

  const handleSelectDocenteFilter = (opt: DocenteFilterOption) => {
    setSelectedDocenteFilter(opt);
    setDocenteQuery(opt.label);
    setShowDocenteSuggestions(false);
    setPage(0);
  };

  const handleClearDocenteFilter = () => {
    setSelectedDocenteFilter(null);
    setDocenteQuery('');
    setDocenteSuggestions([]);
    setShowDocenteSuggestions(false);
    setPage(0);
  };

  const handleDocenteKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = docenteQuery.trim();
      if (docenteSuggestions.length > 0) {
        handleSelectDocenteFilter(docenteSuggestions[0]);
      } else if (/^\d+$/.test(trimmed)) {
        const numericId = Number(trimmed);
        handleSelectDocenteFilter({ id: numericId, label: `Docente #${numericId}` });
      }
    }
  };

  const handleUpdateEstado = useCallback(
    async (alerta: AlertaCorreccionResponseDTO, nuevoEstado: 'RESUELTA' | 'DESCARTADA') => {
      if (updatingId !== null || alerta.estado !== 'PENDIENTE') return;

      setUpdatingId(alerta.id);
      setActionBanner(null);

      try {
        const updated = await actualizarEstadoAlerta(alerta.id, nuevoEstado, onLogout);
        if (estadoFiltro === 'PENDIENTE') {
          setAlertas((prev) => prev.filter((item) => item.id !== alerta.id));
          setTotalElements((prev) => Math.max(0, prev - 1));
        } else {
          setAlertas((prev) =>
            prev.map((item) => (item.id === alerta.id ? updated : item))
          );
        }
        setActionBanner({
          type: 'success',
          message:
            nuevoEstado === 'RESUELTA'
              ? `Alerta de ${alerta.docenteNombreCompleto} (${alerta.campoEtiqueta}) marcada como resuelta.`
              : `Alerta de ${alerta.docenteNombreCompleto} (${alerta.campoEtiqueta}) descartada.`,
        });
      } catch (err) {
        const msg =
          err instanceof AlertaApiError
            ? err.message
            : 'No se pudo actualizar el estado de la alerta.';
        setActionBanner({ type: 'error', message: msg });
        if (err instanceof AlertaApiError && err.status === 409) {
          setReloadTick((t) => t + 1);
        }
      } finally {
        setUpdatingId(null);
      }
    },
    [updatingId, estadoFiltro, onLogout]
  );

  const handleOpenDocenteEdit = (alerta: AlertaCorreccionResponseDTO) => {
    onNavigate?.('modificar_docente', {
      usuarioId: alerta.docenteId,
      nombre: alerta.docenteNombreCompleto,
      rol: 'DOCENTE',
      alertaCorreccion: alerta,
    });
  };

  const handleOpenDocenteDetail = (alerta: AlertaCorreccionResponseDTO) => {
    onNavigate?.('docente_detalle', {
      usuarioId: alerta.docenteId,
      nombre: alerta.docenteNombreCompleto,
    });
  };

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      onNavigate?.('gestion');
    }
  };

  const hasActiveFilters = Boolean(selectedDocenteFilter || (userIsGlobalAdmin && selectedUnidadId));

  return (
    <div className="dashboard-layout">
      <Topbar onLogout={onLogout} onNavigate={onNavigate} />

      <div className="dashboard-body">
        <Sidebar activeItem="gestion" onNavigate={onNavigate} />

        <main className="main-content">
          <div className="content-area alertas-content-area">
            <div className="alertas-top-nav">
              <button type="button" className="alertas-back-btn" onClick={handleBack}>
                <FiChevronLeft className="alertas-back-icon" aria-hidden="true" />
                <span>Retroceder</span>
              </button>
            </div>
            {!canAccess ? (
              <section className="alertas-container-card alertas-forbidden" role="alert">
                <FiShieldOff size={40} aria-hidden="true" />
                <h1>Acceso restringido</h1>
                <p>
                  La bandeja de alertas de corrección está disponible únicamente para
                  administradores.
                </p>
              </section>
            ) : (
              <section className="alertas-container-card">
                <header className="alertas-header">
                  <div className="alertas-header-left">
                    <h1 className="alertas-title">Alertas de Corrección</h1>
                    <p className="alertas-subtitle">
                      Revisá y gestioná los reportes de errores en datos docentes enviados por
                      docentes y auditores.
                    </p>
                  </div>
                  <div className="alertas-header-right">
                    <span className="alertas-total-chip">
                      {totalElements} {totalElements === 1 ? 'alerta' : 'alertas'}
                    </span>
                    <button
                      type="button"
                      className="alertas-refresh-btn"
                      onClick={() => setReloadTick((t) => t + 1)}
                      disabled={isLoading}
                      title="Actualizar bandeja"
                    >
                      <FiRefreshCw className={isLoading ? 'alertas-spin' : ''} aria-hidden="true" />
                      <span>Actualizar</span>
                    </button>
                  </div>
                </header>

                {/* Filter bar */}
                <div className="alertas-toolbar">
                  <div className="alertas-status-tabs" role="tablist" aria-label="Filtrar por estado">
                    {ESTADO_TABS.map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        role="tab"
                        aria-selected={estadoFiltro === tab.value}
                        className={`alertas-status-tab ${estadoFiltro === tab.value ? 'active' : ''}`}
                        onClick={() => handleEstadoTabChange(tab.value)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="alertas-filters-right">
                    {/* Docente search / docenteId filter */}
                    <div className="alertas-docente-filter" ref={docenteFilterRef}>
                      <label htmlFor={docenteSearchId} className="sr-only">
                        Filtrar por docente
                      </label>
                      <div className="alertas-search-input-wrap">
                        <FiSearch className="alertas-search-icon" aria-hidden="true" />
                        <input
                          id={docenteSearchId}
                          type="text"
                          className="alertas-search-input"
                          value={docenteQuery}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setDocenteQuery(nextVal);
                            if (nextVal.trim().length < 2) {
                              setDocenteSuggestions([]);
                              setShowDocenteSuggestions(false);
                            }
                            if (selectedDocenteFilter) {
                              setSelectedDocenteFilter(null);
                              setPage(0);
                            }
                          }}
                          onFocus={() => {
                            if (docenteSuggestions.length > 0 && !selectedDocenteFilter) {
                              setShowDocenteSuggestions(true);
                            }
                          }}
                          onKeyDown={handleDocenteKeyDown}
                          placeholder="Filtrar por docente o ID..."
                          autoComplete="off"
                        />
                        {(docenteQuery || selectedDocenteFilter) && (
                          <button
                            type="button"
                            className="alertas-clear-input-btn"
                            onClick={handleClearDocenteFilter}
                            aria-label="Limpiar filtro de docente"
                          >
                            <FiX size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {showDocenteSuggestions && docenteSuggestions.length > 0 && (
                        <ul className="alertas-suggestions-list" role="listbox">
                          {docenteSuggestions.map((opt) => (
                            <li key={opt.id}>
                              <button
                                type="button"
                                className="alertas-suggestion-item"
                                onClick={() => handleSelectDocenteFilter(opt)}
                              >
                                <FiUser size={14} aria-hidden="true" />
                                <span className="alertas-suggestion-name">{opt.label}</span>
                                {opt.dni && (
                                  <span className="alertas-suggestion-meta">DNI {opt.dni}</span>
                                )}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Unidad filter (ADMIN_GLOBAL only) */}
                    {userIsGlobalAdmin && (
                      <div className="alertas-unidad-filter">
                        <label htmlFor={unidadSelectId} className="sr-only">
                          Filtrar por unidad
                        </label>
                        <select
                          id={unidadSelectId}
                          className="alertas-select"
                          value={selectedUnidadId}
                          onChange={(e) => handleUnidadChange(e.target.value)}
                          aria-label="Filtrar por unidad"
                        >
                          <option value="">Todas las unidades</option>
                          {unidadesList.map((u) => (
                            <option key={u.unidadId} value={String(u.unidadId)}>
                              {u.nombre}
                            </option>
                          ))}
                        </select>
                        <FiChevronDown className="alertas-select-caret" aria-hidden="true" />
                      </div>
                    )}

                    {hasActiveFilters && (
                      <button
                        type="button"
                        className="alertas-clear-all-btn"
                        onClick={() => {
                          handleClearDocenteFilter();
                          setSelectedUnidadId('');
                          setPage(0);
                        }}
                      >
                        Limpiar filtros
                      </button>
                    )}
                  </div>
                </div>

                {/* Action feedback banner */}
                {actionBanner && (
                  <div
                    className={`alertas-banner alertas-banner--${actionBanner.type}`}
                    role={actionBanner.type === 'error' ? 'alert' : 'status'}
                  >
                    <div className="alertas-banner-content">
                      {actionBanner.type === 'success' ? (
                        <FiCheckCircle size={16} aria-hidden="true" />
                      ) : (
                        <FiAlertCircle size={16} aria-hidden="true" />
                      )}
                      <span>{actionBanner.message}</span>
                    </div>
                    <button
                      type="button"
                      className="alertas-banner-close"
                      onClick={() => setActionBanner(null)}
                      aria-label="Cerrar mensaje"
                    >
                      <FiX size={15} aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Error state */}
                {errorMessage && (
                  <div className="alertas-banner alertas-banner--error" role="alert">
                    <div className="alertas-banner-content">
                      <FiAlertCircle size={16} aria-hidden="true" />
                      <span>{errorMessage}</span>
                    </div>
                    <button
                      type="button"
                      className="alertas-retry-link"
                      onClick={() => setReloadTick((t) => t + 1)}
                    >
                      Reintentar
                    </button>
                  </div>
                )}

                {/* Table */}
                <div className="alertas-table-wrapper">
                  {isLoading ? (
                    <div className="alertas-empty-state" aria-live="polite">
                      <div className="alertas-spinner" aria-hidden="true" />
                      <p>Cargando alertas de corrección...</p>
                    </div>
                  ) : alertas.length === 0 ? (
                    <div className="alertas-empty-state">
                      <FiCheckCircle size={36} className="alertas-empty-icon" aria-hidden="true" />
                      <h3>No hay alertas para mostrar</h3>
                      <p>
                        {estadoFiltro === 'PENDIENTE'
                          ? 'No hay alertas de corrección pendientes en este momento.'
                          : 'No se encontraron alertas con los filtros seleccionados.'}
                      </p>
                    </div>
                  ) : (
                    <table className="alertas-table">
                      <thead>
                        <tr>
                          <th>Docente</th>
                          <th>Campo</th>
                          <th>Valor actual</th>
                          <th>Descripción</th>
                          <th>Reportado por</th>
                          <th>Fecha</th>
                          <th>Estado</th>
                          <th>Resolución</th>
                          <th className="alertas-actions-col">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {alertas.map((alerta) => {
                          const isPending = alerta.estado === 'PENDIENTE';
                          const isBusy = updatingId === alerta.id;

                          return (
                            <tr key={alerta.id}>
                              <td>
                                <button
                                  type="button"
                                  className="alertas-docente-link"
                                  onClick={() => handleOpenDocenteDetail(alerta)}
                                  title="Ver detalle del docente"
                                >
                                  {alerta.docenteNombreCompleto}
                                </button>
                              </td>
                              <td>
                                <div className="alertas-campo-cell">
                                  <span className="alertas-campo-label">
                                    {alerta.campoEtiqueta || alerta.campo}
                                  </span>
                                  {alerta.referenciaId != null && (
                                    <span className="alertas-ref-badge">
                                      Ref. #{alerta.referenciaId}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>
                                <span className="alertas-valor-actual">
                                  {alerta.valorActual || '—'}
                                </span>
                              </td>
                              <td>
                                <p className="alertas-descripcion">
                                  {alerta.descripcion || (
                                    <span className="alertas-muted">Sin descripción</span>
                                  )}
                                </p>
                              </td>
                              <td>
                                <div className="alertas-user-cell">
                                  <span>{formatUsuarioResumen(alerta.reportadoPor)}</span>
                                  {alerta.reportadoPor?.rol && (
                                    <span className="alertas-role-tag">
                                      {formatRolAlertaLabel(alerta.reportadoPor.rol)}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="alertas-date-cell">
                                {formatAlertaDateTime(alerta.fechaCreacion)}
                              </td>
                              <td>
                                <span
                                  className={`alertas-estado-badge alertas-estado-badge--${alerta.estado.toLowerCase()}`}
                                >
                                  {formatEstadoAlertaLabel(alerta.estado)}
                                </span>
                              </td>
                              <td>
                                {alerta.resueltoPor || alerta.fechaResolucion ? (
                                  <div className="alertas-user-cell">
                                    <span>{formatUsuarioResumen(alerta.resueltoPor)}</span>
                                    <span className="alertas-res-date">
                                      {formatAlertaDateTime(alerta.fechaResolucion)}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="alertas-muted">—</span>
                                )}
                              </td>
                              <td className="alertas-actions-col">
                                {isPending ? (
                                  <div className="alertas-row-actions">
                                    <button
                                      type="button"
                                      className="alertas-act-btn alertas-act-btn--edit"
                                      onClick={() => handleOpenDocenteEdit(alerta)}
                                      disabled={isBusy}
                                      title="Ir a editar datos del docente"
                                    >
                                      <FiEdit3 size={14} aria-hidden="true" />
                                      <span>Editar</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="alertas-act-btn alertas-act-btn--resolve"
                                      onClick={() => handleUpdateEstado(alerta, 'RESUELTA')}
                                      disabled={isBusy}
                                      title="Marcar como resuelta"
                                    >
                                      <FiCheck size={14} aria-hidden="true" />
                                      <span>{isBusy ? '...' : 'Resolver'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="alertas-act-btn alertas-act-btn--discard"
                                      onClick={() => handleUpdateEstado(alerta, 'DESCARTADA')}
                                      disabled={isBusy}
                                      title="Descartar alerta"
                                    >
                                      <FiSlash size={14} aria-hidden="true" />
                                      <span>Descartar</span>
                                    </button>
                                  </div>
                                ) : (
                                  <span className="alertas-closed-label">Cerrada</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <footer className="alertas-pagination">
                    <span className="alertas-pagination-info">
                      Página <strong>{page + 1}</strong> de <strong>{totalPages}</strong> (
                      {totalElements} resultados)
                    </span>
                    <div className="alertas-pagination-controls">
                      <button
                        type="button"
                        className="alertas-page-btn"
                        disabled={page <= 0 || isLoading}
                        onClick={() => setPage((p) => Math.max(0, p - 1))}
                      >
                        <FiChevronLeft size={16} aria-hidden="true" />
                        <span>Anterior</span>
                      </button>
                      <button
                        type="button"
                        className="alertas-page-btn"
                        disabled={page + 1 >= totalPages || isLoading}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        <span>Siguiente</span>
                        <FiChevronRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </footer>
                )}
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
