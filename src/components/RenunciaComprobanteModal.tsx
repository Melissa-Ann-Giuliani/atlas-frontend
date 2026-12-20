import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  FiDownload,
  FiFileText,
  FiInfo,
  FiPaperclip,
  FiPrinter,
  FiX,
  FiZoomIn,
  FiZoomOut,
} from 'react-icons/fi';
import logoUnsjImg from '../assets/membrete/logo-unsj.png';
import logo50AniosImg from '../assets/membrete/logo-50-anios.png';
import logoFfhaImg from '../assets/membrete/logo-ffha.png';
import certUnsjImg from '../assets/membrete/cert-unsj.png';
import certFfhaImg from '../assets/membrete/cert-ffha.png';
import {
  downloadArchivoRenuncia,
  formatBytesDisplay,
  formatDateShortEs,
  formatDateTimeEs,
  formatEstadoRenunciaLabel,
  getEstadoRenunciaVariant,
  normalizeEstadoRenuncia,
  type RenunciaArchivoAdjuntoDTO,
  type RenunciaDetailDTO,
} from '../utils/gestionRenuncias';
import './RenunciaComprobanteModal.css';

export interface RenunciaComprobanteModalProps {
  detalle: RenunciaDetailDTO;
  canManage?: boolean;
  onCargarResolucion?: (detalle: RenunciaDetailDTO) => void;
  onClose: () => void;
  onLogout?: () => void;
}

const formatStampDate = (rawDate?: string | null): string => {
  const dateObj = rawDate ? new Date(rawDate) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  return validDate
    .toLocaleDateString('es-AR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    .toUpperCase()
    .replace('.', '');
};

export default function RenunciaComprobanteModal({
  detalle,
  canManage = false,
  onCargarResolucion,
  onClose,
  onLogout,
}: RenunciaComprobanteModalProps) {
  const [membreteType, setMembreteType] = useState<'ffha' | 'certificados'>('ffha');
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const estadoNorm = normalizeEstadoRenuncia(detalle.estado);
  const estadoVariant = getEstadoRenunciaVariant(detalle.estado);
  const isParteNovedades = estadoNorm === 'PARTE_NOVEDADES';
  const isResuelta = estadoNorm === 'RESUELTA';

  const nroDocLabel = isParteNovedades ? 'Parte de Novedades' : 'Resolución';
  const nroResolucion = detalle.nroResolucion || `REN-${detalle.renunciaId}`;
  const docenteNombre = detalle.docenteNombreCompleto || 'Docente';
  const cargos = Array.isArray(detalle.cargosDetalle) ? detalle.cargosDetalle : [];
  const adjuntos = Array.isArray(detalle.documentacionAdjunta)
    ? detalle.documentacionAdjunta
    : [];
  const primaryCargo = cargos.length > 0 ? cargos[0] : null;
  const unidadNombre = detalle.unidadNombre || primaryCargo?.unidadNombre || 'Sin especificar';
  const motivoNombre = detalle.motivoNombre || 'Renuncia docente';
  const fechaRegistroFmt = formatDateShortEs(detalle.fecha);
  const fechaEfectivaFmt = formatDateShortEs(detalle.fechaEfectiva);

  const handlePrint = useCallback(() => {
    const cleanRes = String(nroResolucion || 'SN').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const prefix = isParteNovedades ? 'Parte_Novedades_Renuncia' : 'Resolucion_Renuncia';
    const pdfTitle = `${prefix}_${cleanRes}_ID_${detalle.renunciaId}`;
    const originalTitle = document.title;

    document.body.classList.add('printing-renuncia-comprobante');
    document.title = pdfTitle;

    const cleanup = () => {
      document.body.classList.remove('printing-renuncia-comprobante');
      document.title = originalTitle;
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
  }, [nroResolucion, isParteNovedades, detalle.renunciaId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('printing-renuncia-comprobante');
    };
  }, [onClose]);

  const handleDownloadArchivo = async (archivo: RenunciaArchivoAdjuntoDTO) => {
    if (!archivo.nombreEncriptado) return;
    const key = archivo.nombreEncriptado;
    setDownloadingKey(key);
    setDownloadError(null);
    try {
      await downloadArchivoRenuncia(
        archivo.nombreEncriptado,
        archivo.nombreOriginal,
        onLogout
      );
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'No se pudo descargar el archivo adjunto.'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const modalContent = (
    <div
      className="renuncia-print-portal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="renuncia-comprobante-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="renuncia-comprobante-dialog">
        {/* Top Bar (Hidden on print) */}
        <div className="renuncia-comprobante-topbar">
          <div>
            <h2 id="renuncia-comprobante-title" className="renuncia-comprobante-heading">
              {isParteNovedades
                ? `Constancia de Parte de Novedades — ${nroResolucion}`
                : `Constancia Oficial de Renuncia — Res. ${nroResolucion}`}
            </h2>
            <div className="renuncia-comprobante-subheading-row">
              <span className={`renuncia-estado-pill renuncia-estado-pill--${estadoVariant}`}>
                {formatEstadoRenunciaLabel(detalle.estado)}
              </span>
              <span className="renuncia-comprobante-subheading">
                Trámite #{detalle.renunciaId}
                {detalle.fechaEmision ? ` · Emitido: ${formatDateTimeEs(detalle.fechaEmision)}` : ''}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="renuncia-comprobante-close-btn"
            onClick={onClose}
            aria-label="Cerrar vista de constancia"
            title="Cerrar"
          >
            <FiX size={20} />
          </button>
        </div>

        {/* Status notice banner (Hidden on print) */}
        {isParteNovedades && (
          <div className="renuncia-comprobante-notice renuncia-comprobante-notice--parte" role="status">
            <div className="renuncia-comprobante-notice-text">
              <FiInfo size={18} aria-hidden="true" />
              <span>
                Esta renuncia se encuentra en estado <strong>Parte de Novedades</strong>. La baja
                docente no se aplicará hasta que se cargue el N° de Resolución definitivo.
              </span>
            </div>
            {canManage && onCargarResolucion && (
              <button
                type="button"
                className="renuncia-comprobante-btn-resolucion"
                onClick={() => onCargarResolucion(detalle)}
              >
                <FiFileText size={15} aria-hidden="true" />
                <span>Cargar Resolución</span>
              </button>
            )}
          </div>
        )}

        {isResuelta && (
          <div className="renuncia-comprobante-notice renuncia-comprobante-notice--resuelta" role="status">
            <div className="renuncia-comprobante-notice-text">
              <FiInfo size={18} aria-hidden="true" />
              <span>
                Resolución cargada correctamente. La baja se hará efectiva automáticamente el{' '}
                <strong>{fechaEfectivaFmt}</strong>.
              </span>
            </div>
          </div>
        )}

        {/* Controls Bar (Hidden on print) */}
        <div className="renuncia-comprobante-controls">
          <div className="renuncia-comprobante-controls-left">
            <select
              className="renuncia-comprobante-membrete-select"
              value={membreteType}
              onChange={(e) => setMembreteType(e.target.value as 'ffha' | 'certificados')}
              aria-label="Seleccionar tipo de membrete"
            >
              <option value="ffha">Membrete Oficial (FFHA)</option>
              <option value="certificados">Membrete Certificados (SEU)</option>
            </select>

            <div className="renuncia-comprobante-zoom-group">
              <button
                type="button"
                className="renuncia-comprobante-zoom-btn"
                onClick={() => setZoomLevel((z) => Math.min(130, z + 10))}
                title="Acercar documento"
                aria-label="Acercar documento"
              >
                <FiZoomIn size={17} />
              </button>
              <span className="renuncia-comprobante-zoom-label">{zoomLevel}%</span>
              <button
                type="button"
                className="renuncia-comprobante-zoom-btn"
                onClick={() => setZoomLevel((z) => Math.max(70, z - 10))}
                title="Alejar documento"
                aria-label="Alejar documento"
              >
                <FiZoomOut size={17} />
              </button>
            </div>
          </div>

          <div className="renuncia-comprobante-controls-right">
            <button
              type="button"
              className="renuncia-comprobante-btn-secondary"
              onClick={onClose}
            >
              Cerrar
            </button>
            <button
              type="button"
              className="renuncia-comprobante-btn-print"
              onClick={handlePrint}
            >
              <FiPrinter size={17} />
              <span>Imprimir / Guardar PDF</span>
            </button>
          </div>
        </div>

        {/* Interactive Attachments Bar (Hidden on print) */}
        {adjuntos.length > 0 && (
          <div className="renuncia-comprobante-attachments">
            <div className="renuncia-comprobante-attachments-header">
              <FiPaperclip size={15} aria-hidden="true" />
              <span>Documentación adjunta ({adjuntos.length})</span>
            </div>
            {downloadError && (
              <p className="renuncia-comprobante-download-error" role="alert">
                {downloadError}
              </p>
            )}
            <div className="renuncia-comprobante-attachments-list">
              {adjuntos.map((arch, idx) => {
                const key = arch.nombreEncriptado || `adj-${idx}`;
                const isDownloading = downloadingKey === key;
                return (
                  <button
                    key={arch.id ?? key}
                    type="button"
                    className="renuncia-attachment-chip"
                    disabled={!arch.nombreEncriptado || isDownloading}
                    onClick={() => handleDownloadArchivo(arch)}
                    title={`Descargar ${arch.nombreOriginal || 'archivo'}`}
                  >
                    <FiDownload size={14} aria-hidden="true" />
                    <span className="renuncia-attachment-name">
                      {arch.nombreOriginal || arch.nombreEncriptado || 'Archivo adjunto'}
                    </span>
                    {arch.tamano != null && (
                      <span className="renuncia-attachment-size">
                        ({formatBytesDisplay(arch.tamano)})
                      </span>
                    )}
                    {isDownloading && <span className="renuncia-attachment-loading">...</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Preview Viewport with A4 Sheet */}
        <div className="renuncia-comprobante-viewport">
          <article
            className="renuncia-a4-sheet"
            style={{ zoom: `${zoomLevel}%` }}
          >
            {/* Institutional Header */}
            <header className="renuncia-a4-header">
              {membreteType === 'ffha' ? (
                <div className="renuncia-a4-membrete-row">
                  <img
                    src={logoUnsjImg}
                    alt="Universidad Nacional de San Juan"
                    className="renuncia-a4-logo-unsj"
                  />
                  <img
                    src={logo50AniosImg}
                    alt="1976-2026 50 Años Por la memoria, la verdad y la justicia. Nunca Más"
                    className="renuncia-a4-logo-50"
                  />
                  <img
                    src={logoFfhaImg}
                    alt="Facultad de Filosofía, Humanidades y Artes"
                    className="renuncia-a4-logo-ffha"
                  />
                </div>
              ) : (
                <div className="renuncia-a4-membrete-cert">
                  <img
                    src={certUnsjImg}
                    alt="Universidad Nacional de San Juan"
                    className="renuncia-a4-cert-logo"
                  />
                  <div className="renuncia-a4-cert-text">
                    <div className="renuncia-a4-cert-uni">Universidad Nacional de San Juan</div>
                    <div className="renuncia-a4-cert-fac">
                      Facultad de Filosofía, Humanidades y Artes
                    </div>
                    <div className="renuncia-a4-cert-sec">
                      Secretaría de Extensión Universitaria
                    </div>
                  </div>
                  <img
                    src={certFfhaImg}
                    alt="FFHA"
                    className="renuncia-a4-cert-logo"
                  />
                </div>
              )}

              <div className="renuncia-a4-date-row">
                <div className="renuncia-a4-date-line">
                  <span>SAN JUAN, </span>
                  <span className="renuncia-a4-stamp-date">
                    {formatStampDate(detalle.fechaEmision || detalle.fecha)}
                  </span>
                </div>
              </div>
            </header>

            {/* Body */}
            <div className="renuncia-a4-body">
              <div className="renuncia-a4-res-header">
                <strong>
                  {isParteNovedades
                    ? `PARTE DE NOVEDADES DE RENUNCIA DOCENTE N° ${nroResolucion}`
                    : `CONSTANCIA DE RENUNCIA DOCENTE — RESOLUCIÓN N° ${nroResolucion}`}
                </strong>
                <div className="renuncia-a4-res-sub">
                  Estado actual del trámite: {formatEstadoRenunciaLabel(detalle.estado)}
                </div>
              </div>

              <p className="renuncia-a4-section-heading">VISTO:</p>
              <p className="renuncia-a4-paragraph">
                El trámite de renuncia N° <strong>{detalle.renunciaId}</strong> correspondiente
                al/a la docente <strong>{docenteNombre}</strong>
                {detalle.docenteLegajo != null && (
                  <>
                    {' '}
                    (Legajo N° <strong>{detalle.docenteLegajo}</strong>
                    {detalle.docenteDni ? `, DNI ${detalle.docenteDni}` : ''}
                    {detalle.docenteCuil ? `, CUIL ${detalle.docenteCuil}` : ''})
                  </>
                )}
                {detalle.docenteLegajo == null && (detalle.docenteDni || detalle.docenteCuil) && (
                  <>
                    {' '}
                    (
                    {[
                      detalle.docenteDni ? `DNI ${detalle.docenteDni}` : null,
                      detalle.docenteCuil ? `CUIL ${detalle.docenteCuil}` : null,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    )
                  </>
                )}
                , perteneciente a la Unidad Académica <strong>{unidadNombre}</strong>, por el motivo{' '}
                <strong>“{motivoNombre}”</strong>, respecto de la designación
                {detalle.designacionNroResolucion
                  ? ` dispuesta por Resolución N° ${detalle.designacionNroResolucion}`
                  : ` N° ${detalle.designacionId}`}
                ; y
              </p>

              <p className="renuncia-a4-section-heading">CONSIDERANDO:</p>
              <p className="renuncia-a4-paragraph">
                Que la presente renuncia ha sido registrada en el sistema ATLAS el día{' '}
                <strong>{fechaRegistroFmt}</strong> bajo {nroDocLabel} N°{' '}
                <strong>{nroResolucion}</strong>, estableciéndose como fecha efectiva de cese el día{' '}
                <strong>{fechaEfectivaFmt}</strong>
                {detalle.observaciones
                  ? `, dejándose constancia de las siguientes observaciones: “${detalle.observaciones}”`
                  : ''}
                ;
              </p>

              {/* Structured Summary Table */}
              <div className="renuncia-a4-info-grid">
                <div className="renuncia-a4-info-box">
                  <div className="renuncia-a4-info-box-title">Datos del Docente</div>
                  <div className="renuncia-a4-info-line">
                    <span>Nombre completo:</span> <strong>{docenteNombre}</strong>
                  </div>
                  {detalle.docenteLegajo != null && (
                    <div className="renuncia-a4-info-line">
                      <span>Legajo:</span> <strong>{detalle.docenteLegajo}</strong>
                    </div>
                  )}
                  {detalle.docenteDni != null && (
                    <div className="renuncia-a4-info-line">
                      <span>DNI:</span> <strong>{detalle.docenteDni}</strong>
                    </div>
                  )}
                  {detalle.docenteCuil != null && (
                    <div className="renuncia-a4-info-line">
                      <span>CUIL:</span> <strong>{detalle.docenteCuil}</strong>
                    </div>
                  )}
                  {detalle.docenteEmail && (
                    <div className="renuncia-a4-info-line">
                      <span>Correo:</span> <strong>{detalle.docenteEmail}</strong>
                    </div>
                  )}
                  <div className="renuncia-a4-info-line">
                    <span>Unidad Académica:</span> <strong>{unidadNombre}</strong>
                  </div>
                </div>

                <div className="renuncia-a4-info-box">
                  <div className="renuncia-a4-info-box-title">Datos del Trámite y Designación</div>
                  <div className="renuncia-a4-info-line">
                    <span>Motivo:</span> <strong>{motivoNombre}</strong>
                  </div>
                  <div className="renuncia-a4-info-line">
                    <span>N° {nroDocLabel}:</span> <strong>{nroResolucion}</strong>
                  </div>
                  <div className="renuncia-a4-info-line">
                    <span>Fecha de registro:</span> <strong>{fechaRegistroFmt}</strong>
                  </div>
                  <div className="renuncia-a4-info-line">
                    <span>Fecha efectiva:</span> <strong>{fechaEfectivaFmt}</strong>
                  </div>
                  <div className="renuncia-a4-info-line">
                    <span>Designación:</span>{' '}
                    <strong>
                      {detalle.designacionNroResolucion
                        ? `Res. ${detalle.designacionNroResolucion}`
                        : `#${detalle.designacionId}`}
                      {detalle.designacionEstado ? ` (${detalle.designacionEstado})` : ''}
                    </strong>
                  </div>
                  {(detalle.designacionFechaInicio || detalle.designacionFechaFin) && (
                    <div className="renuncia-a4-info-line">
                      <span>Vigencia designación:</span>{' '}
                      <strong>
                        {formatDateShortEs(detalle.designacionFechaInicio)} al{' '}
                        {formatDateShortEs(detalle.designacionFechaFin)}
                      </strong>
                    </div>
                  )}
                </div>
              </div>

              {cargos.length > 0 && (
                <div className="renuncia-a4-cargos-section">
                  <p className="renuncia-a4-sub-heading">
                    {cargos.length === 1 ? 'CARGO DOCENTE AFECTADO:' : 'CARGOS DOCENTES AFECTADOS:'}
                  </p>
                  <table className="renuncia-a4-table">
                    <thead>
                      <tr>
                        <th scope="col">Código</th>
                        <th scope="col">Categoría</th>
                        <th scope="col">Dedicación</th>
                        <th scope="col">Carácter</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Unidad</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cargos.map((cargo, idx) => (
                        <tr key={cargo.id ?? idx}>
                          <td>{cargo.codigo ?? cargo.id ?? 'S/N'}</td>
                          <td>{cargo.categoria || '—'}</td>
                          <td>{cargo.dedicacion || '—'}</td>
                          <td>{cargo.caracter || '—'}</td>
                          <td>{cargo.estado || '—'}</td>
                          <td>{cargo.unidadNombre || unidadNombre}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {detalle.observaciones && (
                <div className="renuncia-a4-obs-block">
                  <strong>Observaciones:</strong> {detalle.observaciones}
                </div>
              )}

              {adjuntos.length > 0 && (
                <div className="renuncia-a4-adjuntos-print">
                  <strong>Documentación respaldatoria adjunta:</strong>{' '}
                  {adjuntos
                    .map((a) => a.nombreOriginal || a.nombreEncriptado || 'Archivo')
                    .join(', ')}
                  .
                </div>
              )}

              <p className="renuncia-a4-paragraph" style={{ marginTop: '8px' }}>
                {isParteNovedades
                  ? 'Se extiende la presente constancia provisoria de Parte de Novedades de Renuncia, sujeta a la emisión y carga de la resolución administrativa definitiva.'
                  : 'Regístrese, comuníquese, notifíquese al/a la interesado/a, a Dirección de Personal y archívese.'}
              </p>

              <div className="renuncia-a4-footer-meta">
                <div>
                  <span>Trámite Renuncia #{detalle.renunciaId}</span>
                  <span> · Estado: {formatEstadoRenunciaLabel(detalle.estado)}</span>
                </div>
                <div>
                  {detalle.registradoPorNombre && (
                    <span>
                      Emitido por: <strong>{detalle.registradoPorNombre}</strong>
                    </span>
                  )}
                  {detalle.fechaEmision && (
                    <span>
                      {detalle.registradoPorNombre ? ' · ' : ''}
                      {formatDateTimeEs(detalle.fechaEmision)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
