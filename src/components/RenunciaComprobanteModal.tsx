import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  FiCheckSquare,
  FiChevronLeft,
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
  mode?: 'modal' | 'page';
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
  mode = 'modal',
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
    const printBodyClass =
      mode === 'page' ? 'printing-renuncia-page' : 'printing-renuncia-comprobante';

    document.body.classList.add(printBodyClass);
    document.title = pdfTitle;

    const cleanup = () => {
      document.body.classList.remove(printBodyClass);
      document.title = originalTitle;
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
  }, [nroResolucion, isParteNovedades, detalle.renunciaId, mode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mode === 'modal') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('printing-renuncia-comprobante');
      document.body.classList.remove('printing-renuncia-page');
    };
  }, [onClose, mode]);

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

  const a4SheetElement = (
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

      {/* Resolution Body — matches Designación & Licencia A4 format */}
      <div className="renuncia-a4-body">
        <div className="renuncia-a4-res-header">
          <strong>
            {isParteNovedades
              ? `PARTE DE NOVEDADES DE RENUNCIA N° ${nroResolucion}`
              : `RESOLUCIÓN DE RENUNCIA N° ${nroResolucion}`}
          </strong>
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
          Que se han verificado las condiciones reglamentarias vigentes en la Universidad Nacional
          de San Juan y la documentación administrativa presentada para dar curso al trámite de
          renuncia;
        </p>
        <p className="renuncia-a4-paragraph">
          Que la presente renuncia ha sido registrada el día{' '}
          <strong>{fechaRegistroFmt}</strong> bajo {nroDocLabel} N°{' '}
          <strong>{nroResolucion}</strong>, estableciéndose como fecha efectiva de cese el día{' '}
          <strong>{fechaEfectivaFmt}</strong>
          {(detalle.designacionFechaInicio || detalle.designacionFechaFin) && (
            <>
              , correspondiente a la designación vigente del{' '}
              <strong>{formatDateShortEs(detalle.designacionFechaInicio)}</strong> al{' '}
              <strong>{formatDateShortEs(detalle.designacionFechaFin)}</strong>
            </>
          )}
          {detalle.observaciones
            ? `, dejándose constancia de las siguientes observaciones: “${detalle.observaciones}”`
            : ''}
          {adjuntos.length > 0
            ? `, obrando documentación respaldatoria adjunta (${adjuntos
                .map((a) => a.nombreOriginal || a.nombreEncriptado || 'Archivo')
                .join(', ')})`
            : ''}
          ;
        </p>

        <p className="renuncia-a4-por-ello">POR ELLO,</p>
        <p className="renuncia-a4-authority">
          LA DECANA DE LA FACULTAD DE FILOSOFÍA, HUMANIDADES Y ARTES
        </p>
        <p className="renuncia-a4-resuelve">RESUELVE:</p>

        <p className="renuncia-a4-paragraph">
          <strong>ARTÍCULO 1°.-</strong>{' '}
          {isParteNovedades
            ? 'Registrar con carácter provisorio el Parte de Novedades de renuncia por motivo de '
            : 'Aceptar y registrar la renuncia por motivo de '}
          <strong>{motivoNombre}</strong> presentada por <strong>{docenteNombre}</strong>
          {detalle.docenteLegajo != null && (
            <>
              {' '}
              (Legajo N° <strong>{detalle.docenteLegajo}</strong>)
            </>
          )}
          , con fecha efectiva de cese a partir del <strong>{fechaEfectivaFmt}</strong>, bajo{' '}
          {nroDocLabel} N° <strong>{nroResolucion}</strong>, en el ámbito de la Unidad Académica{' '}
          <strong>{unidadNombre}</strong>, respecto de la designación{' '}
          <strong>
            {detalle.designacionNroResolucion
              ? `Resolución N° ${detalle.designacionNroResolucion}`
              : `N° ${detalle.designacionId}`}
          </strong>
          .
        </p>

        {cargos.length > 0 && (
          <>
            <p className="renuncia-a4-paragraph">
              <strong>ARTÍCULO 2°.-</strong> Dejar constancia de que la presente renuncia alcanza a{' '}
              {cargos.length === 1
                ? 'el siguiente cargo docente'
                : 'los siguientes cargos docentes'}
              :
            </p>
            <ul className="renuncia-a4-cargos-list">
              {cargos.map((cargo, idx) => (
                <li key={cargo.id ?? idx}>
                  <strong>Cargo N° {cargo.codigo ?? cargo.id ?? 'S/N'}:</strong>{' '}
                  {cargo.categoria || 'Sin categoría'} — <em>Dedicación:</em>{' '}
                  {cargo.dedicacion || 'Sin especificar'} — <em>Carácter:</em>{' '}
                  {cargo.caracter || 'Sin especificar'}
                  {cargo.unidadNombre ? ` — Unidad: ${cargo.unidadNombre}` : ''}.
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="renuncia-a4-paragraph">
          <strong>ARTÍCULO {cargos.length > 0 ? '3°' : '2°'}.-</strong>{' '}
          {isParteNovedades
            ? 'Dejar constancia de que el presente documento reviste carácter provisorio hasta la emisión y carga de la resolución administrativa definitiva. Regístrese, comuníquese y archívese.'
            : 'Regístrese, comuníquese, notifíquese al/a la interesado/a, a Dirección de Personal y archívese.'}
        </p>

        <div className="renuncia-a4-footer-meta">
          <div>
            <span>Trámite Renuncia #{detalle.renunciaId}</span>
            {detalle.designacionNroResolucion && (
              <span> · Designación Res. N° {detalle.designacionNroResolucion}</span>
            )}
            <span> · Estado: {formatEstadoRenunciaLabel(detalle.estado)}</span>
          </div>
          <div>
            {detalle.registradoPorNombre && (
              <span>
                Registrado por: <strong>{detalle.registradoPorNombre}</strong>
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
  );

  if (mode === 'page') {
    return (
      <div className="renuncia-page-container">
        <div className="renuncia-page-top-nav">
          <button type="button" className="renuncia-page-back-btn" onClick={onClose}>
            <FiChevronLeft className="renuncia-page-back-icon" aria-hidden="true" />
            <span>Retroceder</span>
          </button>
        </div>

        <div className="renuncia-page-card">
          <div className="renuncia-generada-banner">
            <h1 className="renuncia-generada-banner-title">Renuncia Generada</h1>
            <div className="renuncia-generada-banner-meta">
              <span className={`renuncia-estado-pill renuncia-estado-pill--${estadoVariant}`}>
                {formatEstadoRenunciaLabel(detalle.estado)}
              </span>
              <span className="renuncia-generada-banner-sub">
                Trámite #{detalle.renunciaId} · {nroDocLabel} N° {nroResolucion}
              </span>
            </div>
          </div>

          {isParteNovedades && (
            <div
              className="renuncia-comprobante-notice renuncia-comprobante-notice--parte renuncia-page-notice"
              role="status"
            >
              <div className="renuncia-comprobante-notice-text">
                <FiInfo size={17} aria-hidden="true" />
                <span>
                  Esta renuncia se encuentra en estado <strong>Parte de Novedades</strong>. La baja
                  docente no se aplicará hasta que se cargue el N° de Resolución definitivo.
                </span>
              </div>
            </div>
          )}

          {isResuelta && (
            <div
              className="renuncia-comprobante-notice renuncia-comprobante-notice--resuelta renuncia-page-notice"
              role="status"
            >
              <div className="renuncia-comprobante-notice-text">
                <FiInfo size={17} aria-hidden="true" />
                <span>
                  Resolución cargada correctamente. La baja se hará efectiva automáticamente el{' '}
                  <strong>{fechaEfectivaFmt}</strong>.
                </span>
              </div>
            </div>
          )}

          <div className="renuncia-documento-view">
            {/* Left Column: Document Preview */}
            <div className="renuncia-preview-main">
              <div className="renuncia-preview-header">
                <h2 className="renuncia-preview-title">Vista previa de documento</h2>
                <div className="renuncia-preview-controls">
                  <select
                    className="renuncia-page-membrete-select"
                    value={membreteType}
                    onChange={(e) => setMembreteType(e.target.value as 'ffha' | 'certificados')}
                    aria-label="Seleccionar tipo de membrete"
                    title="Seleccionar tipo de membrete"
                  >
                    <option value="ffha">Membrete Oficial (FFHA)</option>
                    <option value="certificados">Membrete Certificados (SEU)</option>
                  </select>
                  <div className="renuncia-page-zoom-controls">
                    <button
                      type="button"
                      className="renuncia-page-zoom-btn"
                      onClick={() => setZoomLevel((z) => Math.min(140, z + 10))}
                      title="Acercar documento"
                      aria-label="Acercar documento"
                    >
                      <FiZoomIn size={18} />
                    </button>
                    <button
                      type="button"
                      className="renuncia-page-zoom-btn"
                      onClick={() => setZoomLevel((z) => Math.max(70, z - 10))}
                      title="Alejar documento"
                      aria-label="Alejar documento"
                    >
                      <FiZoomOut size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="renuncia-preview-viewport">{a4SheetElement}</div>
            </div>

            {/* Right Column: Acciones Sidebar */}
            <aside className="renuncia-preview-sidebar">
              <div className="renuncia-acciones-card">
                <h3 className="renuncia-acciones-title">Acciones</h3>
                <div className="renuncia-acciones-list">
                  {isParteNovedades && canManage && onCargarResolucion && (
                    <button
                      type="button"
                      className="renuncia-accion-btn confirmar"
                      onClick={() => onCargarResolucion(detalle)}
                    >
                      <FiCheckSquare size={18} aria-hidden="true" />
                      <span>Cargar Resolución</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="renuncia-accion-btn imprimir"
                    onClick={handlePrint}
                  >
                    <FiPrinter size={18} aria-hidden="true" />
                    <span>Imprimir</span>
                  </button>
                </div>
              </div>

              {adjuntos.length > 0 && (
                <div className="renuncia-acciones-card renuncia-adjuntos-sidebar-card">
                  <h3 className="renuncia-acciones-title">
                    <FiPaperclip size={15} aria-hidden="true" />
                    <span>Adjuntos ({adjuntos.length})</span>
                  </h3>
                  {downloadError && (
                    <p className="renuncia-comprobante-download-error" role="alert">
                      {downloadError}
                    </p>
                  )}
                  <div className="renuncia-adjuntos-sidebar-list">
                    {adjuntos.map((arch, idx) => {
                      const key = arch.nombreEncriptado || `adj-${idx}`;
                      const isDownloading = downloadingKey === key;
                      return (
                        <button
                          key={arch.id ?? key}
                          type="button"
                          className="renuncia-adjunto-sidebar-btn"
                          disabled={!arch.nombreEncriptado || isDownloading}
                          onClick={() => handleDownloadArchivo(arch)}
                          title={`Descargar ${arch.nombreOriginal || 'archivo'}`}
                        >
                          <FiDownload size={14} aria-hidden="true" />
                          <span className="renuncia-adjunto-sidebar-name">
                            {arch.nombreOriginal || arch.nombreEncriptado || 'Archivo adjunto'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="renuncia-volver-card">
                <button
                  type="button"
                  className="renuncia-accion-btn volver"
                  onClick={onClose}
                >
                  <FiChevronLeft size={18} aria-hidden="true" />
                  <span>Volver al listado</span>
                </button>
              </div>
            </aside>
          </div>
        </div>
      </div>
    );
  }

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
        <div className="renuncia-comprobante-viewport">{a4SheetElement}</div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
