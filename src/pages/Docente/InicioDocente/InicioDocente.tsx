import { useState, useEffect, useMemo } from 'react';
import {
  FiAlertTriangle,
  FiArrowRight,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiEye,
  FiPrinter,
  FiRefreshCw,
} from 'react-icons/fi';
import Sidebar, { type SidebarItem } from '../../../components/Sidebar';
import Topbar from '../../../components/Topbar';
import LicenciaComprobanteModal from '../../../components/LicenciaComprobanteModal';
import RenunciaComprobanteModal from '../../../components/RenunciaComprobanteModal';
import NotificarErrorModal from '../../../components/NotificarErrorModal';
import RevisarLicenciaModal from '../../Tramites/Licencias/RevisarLicenciaModal';
import { getCurrentUserFromToken } from '../../../utils/auth';
import {
  fetchLicenciaDetalle,
  formatEstadoLicenciaLabel,
  isLicenciaImprimible,
  normalizeEstadoLicencia,
  type LicenciaDetailDTO,
} from '../../../utils/gestionLicencias';
import {
  fetchRenunciaDetalle,
  formatEstadoRenunciaLabel,
  type RenunciaDetailDTO,
} from '../../../utils/gestionRenuncias';
import './InicioDocente.css';

type InicioDocenteTargetPage = SidebarItem | 'perfil';

interface InicioDocenteProps {
  onLogout?: () => void;
  onNavigate?: (page: InicioDocenteTargetPage, data?: unknown) => void;
}

interface DocenteDesignacionItem {
  designacionId?: number;
  cargoId?: number;
  nroCargo?: number;
  nroResolucion?: string | number;
  fechaInicio?: string;
  fechaFin?: string;
  fechaCreacion?: string | null;
  horasOcupadas?: number | null;
  categoria?: string;
  dedicacion?: string;
  caracter?: string;
  origen?: string;
  estado?: string;
}

interface DocenteActividadItem {
  funcionId?: number;
  funcionNombre?: string;
  funcionHoras?: number;
  cargoId?: number;
  materiaId?: number;
  materiaNombre?: string;
  plan?: number | null;
}

interface DocenteLicenciaItem {
  id?: number;
  nroResolucion?: string | number | null;
  fechaInicio?: string;
  fechaFin?: string;
  fechaFinEstim?: string;
  motivo?: string;
  motivoNombre?: string;
  cantidadDias?: number;
  estado?: string;
}

interface DocenteRenunciaItem {
  renunciaId?: number;
  id?: number;
  nroResolucion?: string | null;
  fecha?: string;
  fechaEfectiva?: string;
  motivoNombre?: string;
  motivo?: string;
  estado?: string;
}

interface DocenteDetailsResponse {
  legajo?: number;
  datosPersonales?: {
    dni?: number;
    legajo?: number;
    emailInstitucional?: string;
    nombre?: string;
    apellido?: string;
    estado?: string;
    unidadNombre?: string;
    tipoUnidadNombre?: string;
  };
  designacionesYCargos?: DocenteDesignacionItem[];
  actividadesActuales?: DocenteActividadItem[];
  licenciasActuales?: DocenteLicenciaItem[];
  renunciasActuales?: DocenteRenunciaItem[];
  renuncias?: DocenteRenunciaItem[];
}

const SHORT_MONTHS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const formatShortDateEs = (raw?: string | null): string => {
  if (!raw) return 'No registrada';
  const clean = raw.split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    const year = Number(parts[0]);
    const monthIdx = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    if (year > 1900 && monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${day} ${SHORT_MONTHS_ES[monthIdx]} ${year}`;
    }
  }
  return raw;
};

const formatUnidadDisplay = (tipo?: string | null, nombre?: string | null): string => {
  const cleanTipo = (tipo || '').trim();
  const cleanNombre = (nombre || '').trim();
  if (cleanTipo && cleanNombre) {
    const lowerTipo = cleanTipo.toLowerCase();
    const lowerNombre = cleanNombre.toLowerCase();
    if (lowerNombre.startsWith(lowerTipo)) {
      return cleanNombre;
    }
    return `${cleanTipo} de ${cleanNombre}`;
  }
  return cleanNombre || cleanTipo || 'Facultad de Filosofía, Humanidades y Artes';
};

const formatDedicacionDisplay = (dedicacion?: string | null, horas?: number | null): string => {
  if (horas != null && Number.isFinite(Number(horas)) && Number(horas) > 0) {
    return `${horas} hrs semanales`;
  }
  const clean = (dedicacion || '').trim();
  if (!clean) return 'No especificada';
  const lower = clean.toLowerCase();
  if (lower.includes('exclusiv')) return '40 hrs semanales (Exclusiva)';
  if (lower.includes('semi')) return '20 hrs semanales (Semiexclusiva)';
  if (lower.includes('simple')) return '10 hrs semanales (Simple)';
  return clean;
};

export default function InicioDocente({ onLogout, onNavigate }: InicioDocenteProps) {
  const tokenUser = useMemo(() => getCurrentUserFromToken(), []);
  const [detalle, setDetalle] = useState<DocenteDetailsResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [isReportErrorOpen, setIsReportErrorOpen] = useState<boolean>(false);
  const [selectedLicenciaId, setSelectedLicenciaId] = useState<number | null>(null);
  const [printingDetalle, setPrintingDetalle] = useState<LicenciaDetailDTO | null>(null);
  const [loadingPrintId, setLoadingPrintId] = useState<number | null>(null);
  const [printingRenunciaDetalle, setPrintingRenunciaDetalle] = useState<RenunciaDetailDTO | null>(null);
  const [loadingRenunciaPrintId, setLoadingRenunciaPrintId] = useState<number | null>(null);
  const [licenciaActionError, setLicenciaActionError] = useState<string | null>(null);

  const handleOpenRenunciaComprobante = async (renunciaId: number) => {
    setLoadingRenunciaPrintId(renunciaId);
    setLicenciaActionError(null);
    try {
      const detail = await fetchRenunciaDetalle(renunciaId, undefined, onLogout);
      setPrintingRenunciaDetalle(detail);
    } catch (err) {
      setLicenciaActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la constancia de renuncia.'
      );
    } finally {
      setLoadingRenunciaPrintId(null);
    }
  };

  const handleOpenComprobante = async (licenciaId: number) => {
    setLoadingPrintId(licenciaId);
    setLicenciaActionError(null);
    try {
      const detail = await fetchLicenciaDetalle(licenciaId, undefined, onLogout);
      setPrintingDetalle(detail);
    } catch (err) {
      setLicenciaActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el comprobante de la licencia.'
      );
    } finally {
      setLoadingPrintId(null);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    const loadDocenteHome = async () => {
      if (tokenUser.id === null) {
        setIsLoading(false);
        setError('No se pudo identificar tu usuario docente desde la sesión actual.');
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
        const token = localStorage.getItem('token');
        const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

        const response = await fetch(`${apiUrl}/api/docentes/${tokenUser.id}`, {
          headers,
          signal: controller.signal,
        });

        if (response.status === 401) {
          onLogout?.();
          return;
        }

        if (!response.ok) {
          throw new Error(`No se pudieron cargar tus datos docentes (error ${response.status}).`);
        }

        const data = (await response.json()) as DocenteDetailsResponse;
        if (!controller.signal.aborted) {
          setDetalle(data);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudo cargar la información de inicio docente.';
        setError(msg);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    loadDocenteHome();
    return () => controller.abort();
  }, [tokenUser.id, onLogout, reloadTick]);

  const designaciones = useMemo(
    () => (Array.isArray(detalle?.designacionesYCargos) ? detalle.designacionesYCargos : []),
    [detalle]
  );

  const cargoActual = useMemo(() => {
    if (designaciones.length === 0) return null;
    const activa = designaciones.find(
      (d) => (d.estado || '').trim().toLowerCase() === 'activo'
    );
    return activa || designaciones[0];
  }, [designaciones]);

  const actividades = useMemo(
    () => (Array.isArray(detalle?.actividadesActuales) ? detalle.actividadesActuales : []),
    [detalle]
  );

  const licencias = useMemo(
    () => (Array.isArray(detalle?.licenciasActuales) ? detalle.licenciasActuales : []),
    [detalle]
  );

  const renuncias = useMemo(() => {
    if (Array.isArray(detalle?.renunciasActuales)) return detalle.renunciasActuales;
    if (Array.isArray(detalle?.renuncias)) return detalle.renuncias;
    return [];
  }, [detalle]);

  const cargoTitulo = useMemo(() => {
    if (!cargoActual) return 'Sin cargo asignado';
    const parts = [cargoActual.categoria, cargoActual.dedicacion].filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
    return cargoActual.nroCargo != null ? `Cargo #${cargoActual.nroCargo}` : 'Cargo Docente';
  }, [cargoActual]);

  const unidadSubtitulo = useMemo(
    () =>
      formatUnidadDisplay(
        detalle?.datosPersonales?.tipoUnidadNombre,
        detalle?.datosPersonales?.unidadNombre
      ),
    [detalle]
  );

  const estadoCargo = cargoActual?.estado || detalle?.datosPersonales?.estado || 'Activo';
  const isCargoActivo = estadoCargo.trim().toLowerCase() === 'activo';

  return (
    <div className="dashboard-layout inicio-docente-theme">
      <Topbar onLogout={onLogout} onNavigate={onNavigate} theme="docente" />

      <div className="dashboard-body">
        <Sidebar activeItem="inicio" onNavigate={onNavigate} mode="docente" />

        <main className="main-content">
          <div className="content-area idoc-content">
            <div className="idoc-container">
              <header className="idoc-page-header">
                <h1 className="idoc-title">Bienvenido Docente</h1>
              </header>

              {isLoading && (
                <section className="idoc-card idoc-loading-card" aria-live="polite">
                  <div className="idoc-spinner" aria-hidden="true" />
                  <p>Cargando tu información docente...</p>
                </section>
              )}

              {!isLoading && error && (
                <section className="idoc-card idoc-error-card" role="alert">
                  <p>{error}</p>
                  <button
                    type="button"
                    className="idoc-btn-retry"
                    onClick={() => setReloadTick((t) => t + 1)}
                  >
                    <FiRefreshCw aria-hidden="true" />
                    <span>Reintentar</span>
                  </button>
                </section>
              )}

              {!isLoading && !error && (
                <>
                  {/* Mi Cargo Actual */}
                  <section className="idoc-card idoc-cargo-card" aria-labelledby="idoc-cargo-heading">
                    <div className="idoc-card-banner idoc-card-banner--bright">
                      <h2 id="idoc-cargo-heading" className="idoc-banner-title">
                        Mi Cargo Actual
                      </h2>
                      <span
                        className={`idoc-status-pill ${
                          isCargoActivo ? 'idoc-status-pill--activo' : 'idoc-status-pill--other'
                        }`}
                      >
                        <FiCheckCircle size={15} aria-hidden="true" />
                        <span>{estadoCargo}</span>
                      </span>
                    </div>

                    <div className="idoc-cargo-body">
                      <div className="idoc-cargo-top">
                        <div className="idoc-cargo-main">
                          <h3 className="idoc-cargo-name">{cargoTitulo}</h3>
                          <p className="idoc-cargo-unit">{unidadSubtitulo}</p>
                        </div>

                        <div className="idoc-fecha-box">
                          <span className="idoc-fecha-label">FECHA DE ALTA</span>
                          <div className="idoc-fecha-value">
                            <FiCalendar size={16} aria-hidden="true" />
                            <span>
                              {formatShortDateEs(
                                cargoActual?.fechaInicio || cargoActual?.fechaCreacion
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="idoc-divider" />

                      <dl className="idoc-cargo-details">
                        <div className="idoc-detail-col">
                          <dt>Dedicación</dt>
                          <dd>
                            {formatDedicacionDisplay(
                              cargoActual?.dedicacion,
                              cargoActual?.horasOcupadas
                            )}
                          </dd>
                        </div>
                        <div className="idoc-detail-col">
                          <dt>Categoría</dt>
                          <dd>{cargoActual?.categoria || 'No especificada'}</dd>
                        </div>
                        {cargoActual?.caracter && (
                          <div className="idoc-detail-col">
                            <dt>Carácter</dt>
                            <dd>{cargoActual.caracter}</dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  </section>

                  {/* Lower 2-column grid */}
                  <div className="idoc-lower-grid">
                    {/* Materias y Responsabilidades */}
                    <section
                      className="idoc-card idoc-materias-card"
                      aria-labelledby="idoc-materias-heading"
                    >
                      <h2 id="idoc-materias-heading" className="idoc-plain-title">
                        Materias y Responsabilidades
                      </h2>

                      {actividades.length > 0 ? (
                        <ul className="idoc-materias-list">
                          {actividades.map((act, idx) => (
                            <li
                              key={`${act.cargoId ?? 'c'}-${act.materiaId ?? idx}-${act.funcionId ?? idx}`}
                              className="idoc-materia-item"
                            >
                              <span className="idoc-materia-name">
                                {act.materiaNombre || 'Actividad académica'}
                              </span>
                              <span className="idoc-materia-meta">
                                {[
                                  act.funcionNombre,
                                  act.funcionHoras ? `${act.funcionHoras} hs` : null,
                                  act.plan ? `Plan ${act.plan}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' • ') || 'Actividad asignada'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="idoc-empty-text">
                          No se registran materias ni responsabilidades activas actualmente.
                        </p>
                      )}
                    </section>

                    {/* Estado de Trámites */}
                    <section
                      className="idoc-card idoc-tramites-card"
                      aria-labelledby="idoc-tramites-heading"
                    >
                      <div className="idoc-card-banner idoc-card-banner--dark">
                        <h2 id="idoc-tramites-heading" className="idoc-banner-title">
                          Estado de Trámites
                        </h2>
                      </div>

                      <div className="idoc-tramites-body">
                        {licenciaActionError && (
                          <p className="idoc-tramite-error" role="alert">
                            {licenciaActionError}
                          </p>
                        )}
                        {licencias.length > 0 || renuncias.length > 0 ? (
                          <div className="idoc-tramites-list">
                            {renuncias.map((ren, idx) => {
                              const renId = ren.renunciaId ?? ren.id;
                              const motivoLabel =
                                ren.motivoNombre || ren.motivo || 'Renuncia docente';
                              const estadoLabel = formatEstadoRenunciaLabel(ren.estado);
                              return (
                                <div
                                  key={`ren-${renId ?? idx}`}
                                  className="idoc-tramite-highlight"
                                >
                                  <div className="idoc-tramite-highlight-top">
                                    <span className="idoc-tramite-highlight-title">
                                      Renuncia — {motivoLabel}
                                    </span>
                                    <FiClock
                                      className="idoc-tramite-icon"
                                      size={18}
                                      aria-hidden="true"
                                    />
                                  </div>
                                  <p className="idoc-tramite-highlight-sub">
                                    {ren.nroResolucion
                                      ? `N° ${ren.nroResolucion}`
                                      : 'Constancia de renuncia'}
                                    {ren.fechaEfectiva
                                      ? ` · Efectiva: ${formatShortDateEs(ren.fechaEfectiva)}`
                                      : ''}
                                  </p>
                                  <div className="idoc-tramite-bottom-row">
                                    <span className="idoc-tramite-status">
                                      <span className="idoc-status-dot" aria-hidden="true" />
                                      {estadoLabel}
                                    </span>
                                    {renId != null && (
                                      <div className="idoc-tramite-actions">
                                        <button
                                          type="button"
                                          className="idoc-tramite-btn idoc-tramite-btn--print"
                                          disabled={loadingRenunciaPrintId === renId}
                                          onClick={() => handleOpenRenunciaComprobante(renId)}
                                        >
                                          <FiPrinter size={14} aria-hidden="true" />
                                          <span>
                                            {loadingRenunciaPrintId === renId
                                              ? 'Cargando...'
                                              : 'Constancia'}
                                          </span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                            {licencias.map((lic, idx) => {
                              const motivoLabel =
                                lic.motivoNombre || lic.motivo || 'Licencia docente';
                              const normEstado = normalizeEstadoLicencia(lic.estado);
                              const estadoLabel = formatEstadoLicenciaLabel(lic.estado);
                              const canPrint = lic.id != null && isLicenciaImprimible(lic.estado);
                              return (
                                <div
                                  key={lic.id ?? `${motivoLabel}-${idx}`}
                                  className={`idoc-tramite-highlight idoc-tramite-highlight--${normEstado.toLowerCase()}`}
                                >
                                  <div className="idoc-tramite-highlight-top">
                                    <span className="idoc-tramite-highlight-title">
                                      Solicitud de Licencia — {motivoLabel}
                                    </span>
                                    <FiClock
                                      className="idoc-tramite-icon"
                                      size={18}
                                      aria-hidden="true"
                                    />
                                  </div>
                                  <p className="idoc-tramite-highlight-sub">
                                    {lic.nroResolucion
                                      ? `Resolución N° ${lic.nroResolucion}`
                                      : `Desde ${formatShortDateEs(lic.fechaInicio)}`}
                                    {lic.cantidadDias
                                      ? ` · ${lic.cantidadDias} ${
                                          lic.cantidadDias === 1 ? 'día' : 'días'
                                        }`
                                      : ''}
                                  </p>
                                  <div className="idoc-tramite-bottom-row">
                                    <span className={`idoc-tramite-status idoc-tramite-status--${normEstado.toLowerCase()}`}>
                                      <span className="idoc-status-dot" aria-hidden="true" />
                                      {estadoLabel}
                                    </span>

                                    {lic.id != null && (
                                      <div className="idoc-tramite-actions">
                                        <button
                                          type="button"
                                          className="idoc-tramite-btn"
                                          onClick={() => {
                                            setLicenciaActionError(null);
                                            setSelectedLicenciaId(lic.id!);
                                          }}
                                        >
                                          <FiEye size={14} aria-hidden="true" />
                                          <span>Ver detalle</span>
                                        </button>
                                        {canPrint && (
                                          <button
                                            type="button"
                                            className="idoc-tramite-btn idoc-tramite-btn--print"
                                            disabled={loadingPrintId === lic.id}
                                            onClick={() => handleOpenComprobante(lic.id!)}
                                          >
                                            <FiPrinter size={14} aria-hidden="true" />
                                            <span>
                                              {loadingPrintId === lic.id
                                                ? 'Cargando...'
                                                : 'Comprobante'}
                                            </span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="idoc-tramite-empty">
                            <p>No tenés trámites de licencia en curso actualmente.</p>
                          </div>
                        )}

                        <button
                          type="button"
                          className="idoc-tramites-cta"
                          onClick={() => onNavigate?.('solicitar_licencia')}
                        >
                          <span>Solicitar Licencia</span>
                          <FiArrowRight aria-hidden="true" />
                        </button>
                      </div>
                    </section>
                  </div>

                  {/* Bottom action */}
                  {tokenUser.id !== null && (
                    <div className="idoc-footer-actions">
                      <button
                        type="button"
                        className="idoc-btn-aviso"
                        onClick={() => setIsReportErrorOpen(true)}
                      >
                        <FiAlertTriangle size={16} aria-hidden="true" />
                        <span>Notificar error en mis datos</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </main>
      </div>

      {selectedLicenciaId !== null && (
        <RevisarLicenciaModal
          licenciaId={selectedLicenciaId}
          canManage={false}
          onClose={() => setSelectedLicenciaId(null)}
          onLogout={onLogout}
        />
      )}

      {printingDetalle && (
        <LicenciaComprobanteModal
          detalle={printingDetalle}
          onClose={() => setPrintingDetalle(null)}
        />
      )}

      {printingRenunciaDetalle && (
        <RenunciaComprobanteModal
          detalle={printingRenunciaDetalle}
          canManage={false}
          onClose={() => setPrintingRenunciaDetalle(null)}
          onLogout={onLogout}
        />
      )}

      {tokenUser.id !== null && (
        <NotificarErrorModal
          open={isReportErrorOpen}
          onClose={() => setIsReportErrorOpen(false)}
          docenteId={tokenUser.id}
          docenteNombre={
            detalle?.datosPersonales?.apellido && detalle?.datosPersonales?.nombre
              ? `${detalle.datosPersonales.apellido}, ${detalle.datosPersonales.nombre}`
              : undefined
          }
          theme="docente"
          onLogout={onLogout}
        />
      )}
    </div>
  );
}
