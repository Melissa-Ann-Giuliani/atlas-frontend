import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { FiPrinter, FiX, FiZoomIn, FiZoomOut, FiInfo } from 'react-icons/fi';
import logoUnsjImg from '../assets/membrete/logo-unsj.png';
import logo50AniosImg from '../assets/membrete/logo-50-anios.png';
import logoFfhaImg from '../assets/membrete/logo-ffha.png';
import certUnsjImg from '../assets/membrete/cert-unsj.png';
import certFfhaImg from '../assets/membrete/cert-ffha.png';
import {
  formatDateShortEs,
  formatDateTimeEs,
  formatEstadoLicenciaLabel,
  type LicenciaDetailDTO,
} from '../utils/gestionLicencias';
import './LicenciaComprobanteModal.css';

export interface LicenciaComprobanteModalProps {
  detalle: LicenciaDetailDTO;
  nroResolucionOverride?: string | null;
  aprobadoPorNombre?: string | null;
  fechaEmision?: string | null;
  estadoAplicadoInmediatamente?: boolean;
  onClose: () => void;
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

export default function LicenciaComprobanteModal({
  detalle,
  nroResolucionOverride,
  aprobadoPorNombre,
  fechaEmision,
  estadoAplicadoInmediatamente,
  onClose,
}: LicenciaComprobanteModalProps) {
  const [membreteType, setMembreteType] = useState<'ffha' | 'certificados'>('ffha');
  const [zoomLevel, setZoomLevel] = useState<number>(100);

  const nroResolucion = nroResolucionOverride || detalle.nroResolucion || `LIC-${detalle.id}`;
  const docenteNombre = detalle.docenteNombreCompleto || 'Docente';
  const cargos = Array.isArray(detalle.cargosDetalle) ? detalle.cargosDetalle : [];
  const primaryCargo = cargos.length > 0 ? cargos[0] : null;
  const unidadNombre = detalle.unidadNombre || primaryCargo?.unidadNombre || 'Sin especificar';
  const motivoNombre = detalle.motivoNombre || 'Licencia docente';
  const fechaInicioFmt = formatDateShortEs(detalle.fechaInicio);
  const fechaFinFmt = formatDateShortEs(detalle.fechaFin || detalle.fechaFinEstim);
  const diasLabel =
    detalle.cantidadDias != null
      ? `${detalle.cantidadDias} ${detalle.cantidadDias === 1 ? 'día corrido' : 'días corridos'}`
      : '—';

  const handlePrint = useCallback(() => {
    const cleanRes = String(nroResolucion || 'SN').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const pdfTitle = `Resolucion_Licencia_${cleanRes}_ID_${detalle.id}`;
    const originalTitle = document.title;

    document.body.classList.add('printing-licencia-comprobante');
    document.title = pdfTitle;

    const cleanup = () => {
      document.body.classList.remove('printing-licencia-comprobante');
      document.title = originalTitle;
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
  }, [nroResolucion, detalle.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('printing-licencia-comprobante');
    };
  }, [onClose]);

  const modalContent = (
    <div
      className="licencia-print-portal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="licencia-comprobante-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="licencia-comprobante-dialog">
        {/* Top Bar (Hidden on print) */}
        <div className="licencia-comprobante-topbar">
          <div>
            <h2 id="licencia-comprobante-title" className="licencia-comprobante-heading">
              Documentación Oficial de Licencia — Res. {nroResolucion}
            </h2>
            <p className="licencia-comprobante-subheading">
              Solicitud #{detalle.id} · Estado: {formatEstadoLicenciaLabel(detalle.estado)}
              {fechaEmision ? ` · Emitido: ${formatDateTimeEs(fechaEmision)}` : ''}
            </p>
          </div>
          <button
            type="button"
            className="licencia-comprobante-close-btn"
            onClick={onClose}
            aria-label="Cerrar vista de impresión"
            title="Cerrar"
          >
            <FiX size={20} />
          </button>
        </div>

        {/* Deferred start info banner if applicable (Hidden on print) */}
        {estadoAplicadoInmediatamente === false && (
          <div className="licencia-comprobante-notice" role="status">
            <FiInfo size={18} aria-hidden="true" />
            <span>
              La licencia quedó <strong>aprobada</strong>. El estado del docente se actualizará
              automáticamente a <strong>&ldquo;Licencia&rdquo;</strong> al llegar la fecha de inicio (
              <strong>{fechaInicioFmt}</strong>).
            </span>
          </div>
        )}

        {/* Controls Bar (Hidden on print) */}
        <div className="licencia-comprobante-controls">
          <div className="licencia-comprobante-controls-left">
            <select
              className="licencia-comprobante-membrete-select"
              value={membreteType}
              onChange={(e) => setMembreteType(e.target.value as 'ffha' | 'certificados')}
              aria-label="Seleccionar tipo de membrete"
            >
              <option value="ffha">Membrete Oficial (FFHA)</option>
              <option value="certificados">Membrete Certificados (SEU)</option>
            </select>

            <div className="licencia-comprobante-zoom-group">
              <button
                type="button"
                className="licencia-comprobante-zoom-btn"
                onClick={() => setZoomLevel((z) => Math.min(130, z + 10))}
                title="Acercar documento"
                aria-label="Acercar documento"
              >
                <FiZoomIn size={17} />
              </button>
              <span className="licencia-comprobante-zoom-label">{zoomLevel}%</span>
              <button
                type="button"
                className="licencia-comprobante-zoom-btn"
                onClick={() => setZoomLevel((z) => Math.max(70, z - 10))}
                title="Alejar documento"
                aria-label="Alejar documento"
              >
                <FiZoomOut size={17} />
              </button>
            </div>
          </div>

          <div className="licencia-comprobante-controls-right">
            <button
              type="button"
              className="licencia-comprobante-btn-secondary"
              onClick={onClose}
            >
              Cerrar
            </button>
            <button
              type="button"
              className="licencia-comprobante-btn-print"
              onClick={handlePrint}
            >
              <FiPrinter size={17} />
              <span>Imprimir / Guardar PDF</span>
            </button>
          </div>
        </div>

        {/* Preview Viewport with A4 Sheet */}
        <div className="licencia-comprobante-viewport">
          <article
            className="licencia-a4-sheet"
            style={{ zoom: `${zoomLevel}%` }}
          >
            {/* Institutional Header */}
            <header className="licencia-a4-header">
              {membreteType === 'ffha' ? (
                <div className="licencia-a4-membrete-row">
                  <img
                    src={logoUnsjImg}
                    alt="Universidad Nacional de San Juan"
                    className="licencia-a4-logo-unsj"
                  />
                  <img
                    src={logo50AniosImg}
                    alt="1976-2026 50 Años Por la memoria, la verdad y la justicia. Nunca Más"
                    className="licencia-a4-logo-50"
                  />
                  <img
                    src={logoFfhaImg}
                    alt="Facultad de Filosofía, Humanidades y Artes"
                    className="licencia-a4-logo-ffha"
                  />
                </div>
              ) : (
                <div className="licencia-a4-membrete-cert">
                  <img
                    src={certUnsjImg}
                    alt="Universidad Nacional de San Juan"
                    className="licencia-a4-cert-logo"
                  />
                  <div className="licencia-a4-cert-text">
                    <div className="licencia-a4-cert-uni">Universidad Nacional de San Juan</div>
                    <div className="licencia-a4-cert-fac">
                      Facultad de Filosofía, Humanidades y Artes
                    </div>
                    <div className="licencia-a4-cert-sec">
                      Secretaría de Extensión Universitaria
                    </div>
                  </div>
                  <img
                    src={certFfhaImg}
                    alt="FFHA"
                    className="licencia-a4-cert-logo"
                  />
                </div>
              )}

              <div className="licencia-a4-date-row">
                <div className="licencia-a4-date-line">
                  <span>SAN JUAN, </span>
                  <span className="licencia-a4-stamp-date">{formatStampDate(fechaEmision)}</span>
                </div>
              </div>
            </header>

            {/* Resolution Body */}
            <div className="licencia-a4-body">
              <div className="licencia-a4-res-header">
                <strong>RESOLUCIÓN DE LICENCIA N° {nroResolucion}</strong>
              </div>

              <p className="licencia-a4-section-heading">VISTO:</p>
              <p className="licencia-a4-paragraph">
                La solicitud de licencia N° <strong>{detalle.id}</strong> presentada por el/la
                docente <strong>{docenteNombre}</strong>
                {detalle.docenteLegajo != null && (
                  <>
                    {' '}
                    (Legajo N° <strong>{detalle.docenteLegajo}</strong>
                    {detalle.docenteDni ? `, DNI ${detalle.docenteDni}` : ''})
                  </>
                )}
                {detalle.docenteLegajo == null && detalle.docenteDni && (
                  <>
                    {' '}
                    (DNI <strong>{detalle.docenteDni}</strong>)
                  </>
                )}
                , perteneciente a la Unidad Académica <strong>{unidadNombre}</strong>, por el motivo{' '}
                <strong>“{motivoNombre}”</strong>, con relación a la designación
                {detalle.designacionNroResolucion
                  ? ` dispuesta por Resolución N° ${detalle.designacionNroResolucion}`
                  : detalle.designacionId
                    ? ` N° ${detalle.designacionId}`
                    : ''}
                ; y
              </p>

              <p className="licencia-a4-section-heading">CONSIDERANDO:</p>
              <p className="licencia-a4-paragraph">
                Que se han verificado las condiciones reglamentarias vigentes en la Universidad
                Nacional de San Juan y la documentación respaldatoria presentada para el
                otorgamiento de la licencia solicitada;
              </p>
              <p className="licencia-a4-paragraph">
                Que el período de licencia comprende un total de <strong>{diasLabel}</strong>, con
                fecha de inicio el <strong>{fechaInicioFmt}</strong> y fecha de finalización{' '}
                {detalle.fechaFin ? 'efectiva' : 'estimada'} el <strong>{fechaFinFmt}</strong>
                {detalle.observaciones
                  ? `, registrándose las siguientes observaciones del solicitante: “${detalle.observaciones}”`
                  : ''}
                ;
              </p>

              <p className="licencia-a4-por-ello">POR ELLO,</p>
              <p className="licencia-a4-authority">
                LA DECANA DE LA FACULTAD DE FILOSOFÍA, HUMANIDADES Y ARTES
              </p>
              <p className="licencia-a4-resuelve">RESUELVE:</p>

              <p className="licencia-a4-paragraph">
                <strong>ARTÍCULO 1°.-</strong> Conceder licencia por motivo de{' '}
                <strong>{motivoNombre}</strong> a <strong>{docenteNombre}</strong>
                {detalle.docenteLegajo != null && (
                  <>
                    {' '}
                    (Legajo N° <strong>{detalle.docenteLegajo}</strong>)
                  </>
                )}
                , por el término de <strong>{diasLabel}</strong>, desde el{' '}
                <strong>{fechaInicioFmt}</strong> hasta el <strong>{fechaFinFmt}</strong>, bajo
                Resolución N° <strong>{nroResolucion}</strong>, en el ámbito de la Unidad Académica{' '}
                <strong>{unidadNombre}</strong>.
              </p>

              {cargos.length > 0 && (
                <>
                  <p className="licencia-a4-paragraph">
                    <strong>ARTÍCULO 2°.-</strong> Dejar constancia de que la presente licencia
                    alcanza a {cargos.length === 1 ? 'el siguiente cargo docente' : 'los siguientes cargos docentes'}:
                  </p>
                  <ul className="licencia-a4-cargos-list">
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

              <p className="licencia-a4-paragraph">
                <strong>ARTÍCULO {cargos.length > 0 ? '3°' : '2°'}.-</strong> Regístrese,
                comuníquese, notifíquese al/a la interesado/a, a Dirección de Personal y archívese.
              </p>

              <div className="licencia-a4-footer-meta">
                <div>
                  <span>N° Solicitud: #{detalle.id}</span>
                  {detalle.designacionNroResolucion && (
                    <span> · Designación Res. N° {detalle.designacionNroResolucion}</span>
                  )}
                </div>
                {aprobadoPorNombre && (
                  <div>
                    Aprobado por: <strong>{aprobadoPorNombre}</strong>
                    {fechaEmision ? ` el ${formatDateTimeEs(fechaEmision)}` : ''}
                  </div>
                )}
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
