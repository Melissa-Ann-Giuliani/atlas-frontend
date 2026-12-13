import { useState, useEffect, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import {
  FiAlertCircle,
  FiCheckCircle,
  FiDownload,
  FiFileText,
  FiInfo,
  FiPaperclip,
  FiPrinter,
  FiRefreshCw,
  FiX,
  FiXCircle,
} from 'react-icons/fi';
import LicenciaComprobanteModal from '../../../components/LicenciaComprobanteModal';
import SaldoLicenciaCard from '../../../components/SaldoLicenciaCard';
import {
  aprobarSolicitudLicencia,
  downloadArchivoLicencia,
  fetchLicenciaDetalle,
  formatBytesDisplay,
  formatDateShortEs,
  formatEstadoLicenciaLabel,
  isLicenciaImprimible,
  MAX_MOTIVO_RECHAZO_LENGTH,
  MAX_NRO_RESOLUCION_LENGTH,
  normalizeEstadoLicencia,
  rechazarSolicitudLicencia,
  type GestionLicenciaResponseDTO,
  type LicenciaArchivoAdjuntoDTO,
  type LicenciaDetailDTO,
} from '../../../utils/gestionLicencias';
import { normalizeSaldoLicencia } from '../../../utils/saldoLicencias';
import './RevisarLicenciaModal.css';

interface RevisarLicenciaModalProps {
  licenciaId: number;
  canManage: boolean;
  onClose: () => void;
  onUpdated?: (result: GestionLicenciaResponseDTO) => void;
  onLogout?: () => void;
}

type ActionMode = 'none' | 'aprobar' | 'rechazar';

export default function RevisarLicenciaModal({
  licenciaId,
  canManage,
  onClose,
  onUpdated,
  onLogout,
}: RevisarLicenciaModalProps) {
  const headingId = useId();
  const nroResFieldId = useId();
  const motivoRechazoFieldId = useId();

  const [detalle, setDetalle] = useState<LicenciaDetailDTO | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [actionMode, setActionMode] = useState<ActionMode>('none');
  const [nroResolucionInput, setNroResolucionInput] = useState<string>('');
  const [motivoRechazoInput, setMotivoRechazoInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [gestionResult, setGestionResult] = useState<GestionLicenciaResponseDTO | null>(null);

  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);

  useEffect(() => {
    const controller = new AbortController();

    const loadDetail = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await fetchLicenciaDetalle(licenciaId, controller.signal, onLogout);
        if (!controller.signal.aborted) {
          setDetalle(data);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el detalle de la solicitud de licencia.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    loadDetail();
    return () => controller.abort();
  }, [licenciaId, reloadTick, onLogout]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showPrintModal && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, showPrintModal, isSubmitting]);

  const handleDownloadArchivo = useCallback(
    async (archivo: LicenciaArchivoAdjuntoDTO) => {
      if (!archivo.nombreEncriptado) return;
      const key = archivo.nombreEncriptado;
      setDownloadingKey(key);
      setDownloadError(null);
      try {
        await downloadArchivoLicencia(archivo.nombreEncriptado, archivo.nombreOriginal, onLogout);
      } catch (err) {
        setDownloadError(
          err instanceof Error ? err.message : 'No se pudo descargar el archivo adjunto.'
        );
      } finally {
        setDownloadingKey(null);
      }
    },
    [onLogout]
  );

  const handleConfirmAprobar = async () => {
    if (!detalle) return;
    const trimmed = nroResolucionInput.trim();
    if (trimmed.length > MAX_NRO_RESOLUCION_LENGTH) {
      setActionError(
        `El número de resolución no puede superar los ${MAX_NRO_RESOLUCION_LENGTH} caracteres.`
      );
      return;
    }

    setIsSubmitting(true);
    setActionError(null);
    try {
      const result = await aprobarSolicitudLicencia(detalle.id, trimmed || undefined, onLogout);
      setGestionResult(result);
      if (result.detalle) {
        setDetalle(result.detalle);
      } else {
        setDetalle((prev) =>
          prev
            ? {
                ...prev,
                estado: result.estado || 'APROBADA',
                nroResolucion: result.nroResolucion ?? prev.nroResolucion,
              }
            : prev
        );
      }
      setActionMode('none');
      onUpdated?.(result);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo aprobar la solicitud de licencia.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmRechazar = async () => {
    if (!detalle) return;
    const trimmed = motivoRechazoInput.trim();
    if (trimmed.length > MAX_MOTIVO_RECHAZO_LENGTH) {
      setActionError(
        `El motivo de rechazo no puede superar los ${MAX_MOTIVO_RECHAZO_LENGTH} caracteres.`
      );
      return;
    }

    setIsSubmitting(true);
    setActionError(null);
    try {
      const result = await rechazarSolicitudLicencia(detalle.id, trimmed || undefined, onLogout);
      setGestionResult(result);
      if (result.detalle) {
        setDetalle(result.detalle);
      } else {
        setDetalle((prev) =>
          prev
            ? {
                ...prev,
                estado: result.estado || 'RECHAZADA',
                motivoRechazo: trimmed || prev.motivoRechazo,
              }
            : prev
        );
      }
      setActionMode('none');
      onUpdated?.(result);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo rechazar la solicitud de licencia.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const normalizedEstado = normalizeEstadoLicencia(detalle?.estado);
  const isPendiente = normalizedEstado === 'PENDIENTE';
  const canPrint = detalle ? isLicenciaImprimible(detalle.estado) : false;
  const cargos = Array.isArray(detalle?.cargosDetalle) ? detalle.cargosDetalle : [];
  const adjuntos = Array.isArray(detalle?.documentacionAdjunta)
    ? detalle.documentacionAdjunta
    : [];
  const currentYear = new Date().getFullYear();

  const telefonosDisplay = Array.isArray(detalle?.docenteTelefonos)
    ? detalle.docenteTelefonos.filter(Boolean).join(', ')
    : detalle?.docenteTelefonos || '—';
  const saldoLicenciaDocente = normalizeSaldoLicencia(detalle?.saldoLicenciaDocente);

  const modalNode = (
    <div
      className="revisar-licencia-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="revisar-licencia-modal">
        {/* Header */}
        <header className="revisar-licencia-header">
          <div className="revisar-licencia-header-left">
            <h2 id={headingId} className="revisar-licencia-title">
              Solicitud de Licencia #{licenciaId}
            </h2>
            {detalle && (
              <div className="revisar-licencia-header-meta">
                <span className={`gl-status-badge gl-status--${normalizedEstado.toLowerCase()}`}>
                  {formatEstadoLicenciaLabel(detalle.estado)}
                </span>
                <span className="revisar-licencia-res-pill">
                  Resolución: <strong>{detalle.nroResolucion || 'Sin asignar'}</strong>
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="revisar-licencia-close"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Cerrar ventana"
          >
            <FiX size={20} />
          </button>
        </header>

        {/* Body */}
        <div className="revisar-licencia-body">
          {isLoading && (
            <div className="revisar-licencia-state" aria-live="polite">
              <div className="gl-spinner" aria-hidden="true" />
              <p>Cargando información completa de la solicitud...</p>
            </div>
          )}

          {!isLoading && loadError && (
            <div className="revisar-licencia-state revisar-licencia-state--error" role="alert">
              <FiAlertCircle size={28} aria-hidden="true" />
              <p>{loadError}</p>
              <button
                type="button"
                className="gl-btn gl-btn-secondary"
                onClick={() => setReloadTick((t) => t + 1)}
              >
                <FiRefreshCw size={15} />
                <span>Reintentar</span>
              </button>
            </div>
          )}

          {!isLoading && !loadError && detalle && (
            <>
              {/* Confirmation Banner after Approve / Reject */}
              {gestionResult && (
                <div
                  className={`revisar-banner ${
                    normalizeEstadoLicencia(gestionResult.estado) === 'APROBADA'
                      ? 'revisar-banner--success'
                      : 'revisar-banner--rejected'
                  }`}
                  role="status"
                >
                  <div className="revisar-banner-main">
                    {normalizeEstadoLicencia(gestionResult.estado) === 'APROBADA' ? (
                      <FiCheckCircle size={20} aria-hidden="true" />
                    ) : (
                      <FiXCircle size={20} aria-hidden="true" />
                    )}
                    <div>
                      <strong>{gestionResult.mensaje}</strong>
                      {gestionResult.nroResolucion && (
                        <p className="revisar-banner-sub">
                          Número de resolución definitivo:{' '}
                          <strong>{gestionResult.nroResolucion}</strong>
                        </p>
                      )}
                      {normalizeEstadoLicencia(gestionResult.estado) === 'APROBADA' &&
                        gestionResult.estadoAplicadoInmediatamente === false && (
                          <p className="revisar-banner-info">
                            <FiInfo size={15} aria-hidden="true" />
                            <span>
                              La licencia quedó aprobada. El estado del docente se actualizará
                              automáticamente a <strong>&ldquo;Licencia&rdquo;</strong> al llegar la
                              fecha de inicio ({formatDateShortEs(detalle.fechaInicio)}).
                            </span>
                          </p>
                        )}
                    </div>
                  </div>
                  {canPrint && (
                    <button
                      type="button"
                      className="gl-btn gl-btn-print"
                      onClick={() => setShowPrintModal(true)}
                    >
                      <FiPrinter size={16} />
                      <span>Imprimir documentación</span>
                    </button>
                  )}
                </div>
              )}

              {/* Action Error Banner */}
              {actionError && (
                <div className="revisar-banner revisar-banner--error" role="alert">
                  <div className="revisar-banner-main">
                    <FiAlertCircle size={19} aria-hidden="true" />
                    <span>{actionError}</span>
                  </div>
                </div>
              )}

              {/* Grid: Datos del Docente & Datos de la Licencia */}
              <div className="revisar-sections-grid">
                <section className="revisar-section-card">
                  <h3 className="revisar-section-title">Datos del Docente</h3>
                  <dl className="revisar-dl">
                    <div className="revisar-dl-item">
                      <dt>Docente</dt>
                      <dd>{detalle.docenteNombreCompleto || '—'}</dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>Legajo</dt>
                      <dd>{detalle.docenteLegajo != null ? detalle.docenteLegajo : '—'}</dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>Unidad Académica</dt>
                      <dd>{detalle.unidadNombre || '—'}</dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>DNI / CUIL</dt>
                      <dd>
                        {[detalle.docenteDni, detalle.docenteCuil].filter(Boolean).join(' / ') ||
                          '—'}
                      </dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>Email</dt>
                      <dd>{detalle.docenteEmail || '—'}</dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>Teléfono</dt>
                      <dd>{telefonosDisplay}</dd>
                    </div>
                  </dl>
                </section>

                <section className="revisar-section-card">
                  <h3 className="revisar-section-title">Datos de la Licencia</h3>
                  <dl className="revisar-dl">
                    <div className="revisar-dl-item">
                      <dt>Motivo</dt>
                      <dd>
                        {detalle.motivoNombre || '—'}
                        {detalle.motivoDiasCorresp != null && detalle.motivoDiasCorresp > 0
                          ? ` (máx. ${detalle.motivoDiasCorresp} días)`
                          : ''}
                      </dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>N° Resolución</dt>
                      <dd>{detalle.nroResolucion || 'Sin asignar'}</dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>Fecha de Inicio</dt>
                      <dd>{formatDateShortEs(detalle.fechaInicio)}</dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>Cantidad de Días</dt>
                      <dd>
                        {detalle.cantidadDias != null
                          ? `${detalle.cantidadDias} ${detalle.cantidadDias === 1 ? 'día' : 'días'}`
                          : '—'}
                      </dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>Fecha Fin Estimada</dt>
                      <dd>{formatDateShortEs(detalle.fechaFinEstim)}</dd>
                    </div>
                    <div className="revisar-dl-item">
                      <dt>Fecha Fin Efectiva</dt>
                      <dd>{detalle.fechaFin ? formatDateShortEs(detalle.fechaFin) : 'Pendiente'}</dd>
                    </div>
                  </dl>
                </section>
              </div>

              {/* Saldo de Licencias del Docente (RF-14) */}
              {saldoLicenciaDocente && (
                <section className="revisar-section-card">
                  <h3 className="revisar-section-title">Saldo de Licencias del Docente</h3>
                  <SaldoLicenciaCard
                    saldoLicencia={saldoLicenciaDocente}
                    highlightedMotivoId={detalle.motivoId ?? null}
                    highlightedMotivoNombre={detalle.motivoNombre ?? null}
                    variant="compact"
                  />
                </section>
              )}

              {/* Designación y Cargos Asociados */}
              <section className="revisar-section-card">
                <div className="revisar-section-head-row">
                  <h3 className="revisar-section-title">Designación y Cargos Asociados</h3>
                  {detalle.designacionNroResolucion && (
                    <span className="revisar-desig-meta">
                      Designación Res. N° <strong>{detalle.designacionNroResolucion}</strong>
                      {detalle.designacionEstado ? ` · ${detalle.designacionEstado}` : ''}
                    </span>
                  )}
                </div>

                {cargos.length > 0 ? (
                  <div className="revisar-cargos-table-wrap">
                    <table className="revisar-cargos-table">
                      <thead>
                        <tr>
                          <th>Código</th>
                          <th>Categoría</th>
                          <th>Dedicación</th>
                          <th>Carácter</th>
                          <th>Unidad</th>
                          <th>Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cargos.map((cargo, idx) => (
                          <tr key={cargo.id ?? idx}>
                            <td>{cargo.codigo ?? cargo.id ?? '—'}</td>
                            <td>{cargo.categoria || '—'}</td>
                            <td>{cargo.dedicacion || '—'}</td>
                            <td>{cargo.caracter || '—'}</td>
                            <td>{cargo.unidadNombre || detalle.unidadNombre || '—'}</td>
                            <td>{cargo.estado || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="revisar-empty-text">
                    No se registran cargos detallados para esta designación.
                  </p>
                )}
              </section>

              {/* Observaciones del Docente & Motivo de Rechazo */}
              <div className="revisar-notes-grid">
                <section className="revisar-section-card">
                  <h3 className="revisar-section-title">Observaciones del Docente</h3>
                  <p className="revisar-note-text">
                    {detalle.observaciones && detalle.observaciones.trim()
                      ? detalle.observaciones
                      : 'El docente no registró observaciones adicionales.'}
                  </p>
                </section>

                {(detalle.motivoRechazo || normalizedEstado === 'RECHAZADA') && (
                  <section className="revisar-section-card revisar-section-card--rejected">
                    <h3 className="revisar-section-title">Motivo de Rechazo Administrativo</h3>
                    <p className="revisar-note-text">
                      {detalle.motivoRechazo && detalle.motivoRechazo.trim()
                        ? detalle.motivoRechazo
                        : 'Rechazada sin motivo detallado.'}
                    </p>
                  </section>
                )}
              </div>

              {/* Documentación Adjunta */}
              <section className="revisar-section-card">
                <h3 className="revisar-section-title">
                  <FiPaperclip size={16} aria-hidden="true" />
                  <span>Documentación Adjunta ({adjuntos.length})</span>
                </h3>

                {downloadError && (
                  <div className="revisar-inline-error" role="alert">
                    <FiAlertCircle size={15} />
                    <span>{downloadError}</span>
                  </div>
                )}

                {adjuntos.length > 0 ? (
                  <ul className="revisar-files-list">
                    {adjuntos.map((archivo, idx) => {
                      const key = archivo.nombreEncriptado || String(archivo.id ?? idx);
                      const isDownloading = downloadingKey === archivo.nombreEncriptado;
                      return (
                        <li key={key} className="revisar-file-item">
                          <div className="revisar-file-info">
                            <FiFileText size={18} className="revisar-file-icon" aria-hidden="true" />
                            <div>
                              <span className="revisar-file-name">
                                {archivo.nombreOriginal || `Archivo #${idx + 1}`}
                              </span>
                              <span className="revisar-file-meta">
                                {[
                                  formatBytesDisplay(archivo.tamano),
                                  archivo.fechaSubida
                                    ? formatDateShortEs(archivo.fechaSubida)
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </div>
                          </div>

                          {archivo.nombreEncriptado && (
                            <button
                              type="button"
                              className="gl-btn gl-btn-secondary gl-btn-sm"
                              onClick={() => handleDownloadArchivo(archivo)}
                              disabled={isDownloading}
                            >
                              <FiDownload size={15} />
                              <span>{isDownloading ? 'Descargando...' : 'Descargar'}</span>
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="revisar-empty-text">
                    Esta solicitud no posee archivos adjuntos.
                  </p>
                )}
              </section>

              {/* Inline Approval Form */}
              {canManage && isPendiente && actionMode === 'aprobar' && (
                <section className="revisar-decision-panel revisar-decision-panel--approve">
                  <h3 className="revisar-decision-title">Confirmar aprobación de solicitud</h3>
                  <div className="revisar-field">
                    <label htmlFor={nroResFieldId} className="revisar-field-label">
                      Número de resolución (opcional)
                    </label>
                    <input
                      id={nroResFieldId}
                      type="text"
                      className="revisar-input"
                      value={nroResolucionInput}
                      maxLength={MAX_NRO_RESOLUCION_LENGTH}
                      placeholder={`Ej: RES-LIC-${currentYear}/01`}
                      disabled={isSubmitting}
                      onChange={(e) => {
                        setNroResolucionInput(e.target.value);
                        if (actionError) setActionError(null);
                      }}
                    />
                    <div className="revisar-field-footer">
                      <span className="revisar-field-hint">
                        Si queda vacío, el sistema autogenerará{' '}
                        <strong>
                          LIC-{detalle.id}/{currentYear}
                        </strong>
                        .
                      </span>
                      <span className="revisar-char-count">
                        {nroResolucionInput.length}/{MAX_NRO_RESOLUCION_LENGTH}
                      </span>
                    </div>
                  </div>

                  <div className="revisar-decision-actions">
                    <button
                      type="button"
                      className="gl-btn gl-btn-secondary"
                      onClick={() => {
                        setActionMode('none');
                        setActionError(null);
                      }}
                      disabled={isSubmitting}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="gl-btn gl-btn-approve"
                      onClick={handleConfirmAprobar}
                      disabled={isSubmitting}
                    >
                      <FiCheckCircle size={16} />
                      <span>{isSubmitting ? 'Aprobando...' : 'Confirmar aprobación'}</span>
                    </button>
                  </div>
                </section>
              )}

              {/* Inline Rejection Form */}
              {canManage && isPendiente && actionMode === 'rechazar' && (
                <section className="revisar-decision-panel revisar-decision-panel--reject">
                  <h3 className="revisar-decision-title">Confirmar rechazo de solicitud</h3>
                  <p className="revisar-decision-desc">
                    Esta acción marcará la solicitud como <strong>Rechazada</strong> y conservará
                    las observaciones originales del docente.
                  </p>
                  <div className="revisar-field">
                    <label htmlFor={motivoRechazoFieldId} className="revisar-field-label">
                      Motivo de rechazo (opcional)
                    </label>
                    <textarea
                      id={motivoRechazoFieldId}
                      className="revisar-textarea"
                      rows={3}
                      value={motivoRechazoInput}
                      maxLength={MAX_MOTIVO_RECHAZO_LENGTH}
                      placeholder="Ej: Falta certificado médico firmado o documentación respaldatoria..."
                      disabled={isSubmitting}
                      onChange={(e) => {
                        setMotivoRechazoInput(e.target.value);
                        if (actionError) setActionError(null);
                      }}
                    />
                    <div className="revisar-field-footer">
                      <span className="revisar-field-hint">
                        Opcional. Será visible en el detalle de la solicitud.
                      </span>
                      <span className="revisar-char-count">
                        {motivoRechazoInput.length}/{MAX_MOTIVO_RECHAZO_LENGTH}
                      </span>
                    </div>
                  </div>

                  <div className="revisar-decision-actions">
                    <button
                      type="button"
                      className="gl-btn gl-btn-secondary"
                      onClick={() => {
                        setActionMode('none');
                        setActionError(null);
                      }}
                      disabled={isSubmitting}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="gl-btn gl-btn-reject"
                      onClick={handleConfirmRechazar}
                      disabled={isSubmitting}
                    >
                      <FiXCircle size={16} />
                      <span>{isSubmitting ? 'Rechazando...' : 'Confirmar rechazo'}</span>
                    </button>
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <footer className="revisar-licencia-footer">
          <button
            type="button"
            className="gl-btn gl-btn-secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cerrar
          </button>

          <div className="revisar-licencia-footer-right">
            {canPrint && (
              <button
                type="button"
                className="gl-btn gl-btn-print"
                onClick={() => setShowPrintModal(true)}
              >
                <FiPrinter size={16} />
                <span>Imprimir documentación</span>
              </button>
            )}

            {canManage && isPendiente && actionMode === 'none' && (
              <>
                <button
                  type="button"
                  className="gl-btn gl-btn-reject"
                  onClick={() => {
                    setActionError(null);
                    setActionMode('rechazar');
                  }}
                >
                  <FiXCircle size={16} />
                  <span>Rechazar</span>
                </button>
                <button
                  type="button"
                  className="gl-btn gl-btn-approve"
                  onClick={() => {
                    setActionError(null);
                    setActionMode('aprobar');
                  }}
                >
                  <FiCheckCircle size={16} />
                  <span>Aprobar</span>
                </button>
              </>
            )}
          </div>
        </footer>
      </div>

      {showPrintModal && detalle && (
        <LicenciaComprobanteModal
          detalle={detalle}
          nroResolucionOverride={gestionResult?.nroResolucion}
          aprobadoPorNombre={gestionResult?.aprobadoPorNombre}
          fechaEmision={gestionResult?.fechaEmision}
          estadoAplicadoInmediatamente={gestionResult?.estadoAplicadoInmediatamente}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );

  return createPortal(modalNode, document.body);
}
