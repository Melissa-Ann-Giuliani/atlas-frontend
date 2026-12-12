import { useState, useEffect, useMemo, useCallback, useId } from 'react';
import {
  FiAlertCircle,
  FiCalendar,
  FiCheckCircle,
  FiCheckSquare,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiEdit,
  FiFileText,
  FiInfo,
  FiPrinter,
  FiRefreshCw,
  FiTrash2,
  FiUserCheck,
  FiX,
  FiZoomIn,
  FiZoomOut,
} from 'react-icons/fi';
import { isGlobalAdmin, isUnitAdmin } from '../../../utils/auth';
import logoUnsjImg from '../../../assets/membrete/logo-unsj.png';
import logo50AniosImg from '../../../assets/membrete/logo-50-anios.png';
import logoFfhaImg from '../../../assets/membrete/logo-ffha.png';
import certUnsjImg from '../../../assets/membrete/cert-unsj.png';
import certFfhaImg from '../../../assets/membrete/cert-ffha.png';
import {
  aprobarSolicitudLicencia,
  downloadArchivoLicencia,
  fetchLicenciaDetalle,
  fetchSolicitudesLicencias,
  formatDateShortEs,
  formatDateTimeEs,
  formatDocenteCardHeading,
  MAX_MOTIVO_RECHAZO_LENGTH,
  MAX_NRO_RESOLUCION_LENGTH,
  rechazarSolicitudLicencia,
  splitNombreCompleto,
  type GestionLicenciaResponseDTO,
  type LicenciaArchivoAdjuntoDTO,
  type LicenciaDetailDTO,
  type LicenciaSolicitudListDTO,
} from '../../../utils/gestionLicencias';
import './GestionLicencias.css';

interface GestionLicenciasProps {
  onLogout?: () => void;
}

type LicenciaStep = 'listado' | 'detalle' | 'documento-generado';

const PAGE_SIZE = 10;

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

export default function GestionLicencias({ onLogout }: GestionLicenciasProps) {
  const legajoFieldId = useId();
  const nroResFieldId = useId();
  const apellidoFieldId = useId();
  const nombreFieldId = useId();
  const fechaInicioFieldId = useId();
  const diasFieldId = useId();
  const fechaFinFieldId = useId();
  const obsFieldId = useId();
  const motivoRechazoFieldId = useId();

  const userIsGlobalAdmin = useMemo(() => isGlobalAdmin(), []);
  const userIsUnitAdmin = useMemo(() => isUnitAdmin(), []);
  const canManage = userIsGlobalAdmin || userIsUnitAdmin;

  // Step state: 3.2.0 (listado) -> 3.2.1 (detalle) -> 3.2.2 (documento-generado)
  const [step, setStep] = useState<LicenciaStep>('listado');

  // List state (Step 1)
  const [items, setItems] = useState<LicenciaSolicitudListDTO[]>([]);
  const [detailsMap, setDetailsMap] = useState<Record<number, LicenciaDetailDTO>>({});
  const [page, setPage] = useState<number>(0);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // Selected licencia state (Step 2 & Step 3)
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<LicenciaDetailDTO | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [nroResolucionInput, setNroResolucionInput] = useState<string>('');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Document preview & actions state (Step 3)
  const [membreteType, setMembreteType] = useState<'ffha' | 'certificados'>('ffha');
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [gestionResult, setGestionResult] = useState<GestionLicenciaResponseDTO | null>(null);

  // Reject / Eliminar modal state
  const [showRejectModal, setShowRejectModal] = useState<boolean>(false);
  const [motivoRechazoInput, setMotivoRechazoInput] = useState<string>('');

  // Fetch pending licencias (Step 1)
  useEffect(() => {
    if (!canManage) {
      setIsLoadingList(false);
      return;
    }

    const controller = new AbortController();
    setIsLoadingList(true);
    setListError(null);

    fetchSolicitudesLicencias(
      {
        estado: 'PENDIENTE',
        page,
        size: PAGE_SIZE,
      },
      controller.signal,
      onLogout
    )
      .then(async (res) => {
        if (controller.signal.aborted) return;
        setItems(res.content);
        setTotalElements(res.totalElements);
        setTotalPages(res.totalPages);
        setIsLoadingList(false);

        // Enrich cards with cargo metadata (Origen, Categoría, Dedicación, Carácter)
        if (res.content.length > 0) {
          const settled = await Promise.allSettled(
            res.content.map((item) =>
              fetchLicenciaDetalle(item.id, controller.signal, onLogout)
            )
          );
          if (controller.signal.aborted) return;
          setDetailsMap((prev) => {
            const next = { ...prev };
            settled.forEach((entry) => {
              if (entry.status === 'fulfilled' && entry.value) {
                next[entry.value.id] = entry.value;
              }
            });
            return next;
          });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setListError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las solicitudes de licencia pendientes.'
        );
        setIsLoadingList(false);
      });

    return () => controller.abort();
  }, [canManage, page, reloadTick, onLogout]);

  // Open Step 2 (Datos de Licencia) for a selected pending licencia
  const handleSelectLicencia = useCallback(
    async (item: LicenciaSolicitudListDTO) => {
      setSelectedId(item.id);
      setDetailError(null);
      setDownloadError(null);
      setActionError(null);
      setGestionResult(null);
      setShowRejectModal(false);
      setMotivoRechazoInput('');
      setStep('detalle');

      const cached = detailsMap[item.id];
      if (cached) {
        setDetalle(cached);
        setNroResolucionInput(cached.nroResolucion || '');
        setIsLoadingDetail(false);
        return;
      }

      setDetalle(null);
      setNroResolucionInput(item.nroResolucion || '');
      setIsLoadingDetail(true);
      try {
        const data = await fetchLicenciaDetalle(item.id, undefined, onLogout);
        setDetalle(data);
        setNroResolucionInput(data.nroResolucion || '');
        setDetailsMap((prev) => ({ ...prev, [data.id]: data }));
      } catch (err) {
        setDetailError(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el detalle de la licencia seleccionada.'
        );
      } finally {
        setIsLoadingDetail(false);
      }
    },
    [detailsMap, onLogout]
  );

  const handleRetryDetail = useCallback(async () => {
    if (selectedId == null) return;
    setDetailError(null);
    setIsLoadingDetail(true);
    try {
      const data = await fetchLicenciaDetalle(selectedId, undefined, onLogout);
      setDetalle(data);
      setNroResolucionInput(data.nroResolucion || '');
      setDetailsMap((prev) => ({ ...prev, [data.id]: data }));
    } catch (err) {
      setDetailError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el detalle de la licencia seleccionada.'
      );
    } finally {
      setIsLoadingDetail(false);
    }
  }, [selectedId, onLogout]);

  const handleBackToList = useCallback(() => {
    const shouldReload = Boolean(gestionResult);
    setStep('listado');
    setSelectedId(null);
    setDetalle(null);
    setDetailError(null);
    setActionError(null);
    setDownloadError(null);
    setGestionResult(null);
    setShowRejectModal(false);
    if (shouldReload) {
      setReloadTick((t) => t + 1);
    }
  }, [gestionResult]);

  const handleGenerarDocumento = () => {
    if (!detalle) return;
    const trimmed = nroResolucionInput.trim();
    if (trimmed.length > MAX_NRO_RESOLUCION_LENGTH) {
      setActionError(
        `El número de resolución no puede superar los ${MAX_NRO_RESOLUCION_LENGTH} caracteres.`
      );
      return;
    }
    setActionError(null);
    setZoomLevel(100);
    setStep('documento-generado');
  };

  const handleDownloadArchivo = useCallback(
    async (archivo: LicenciaArchivoAdjuntoDTO) => {
      if (!archivo.nombreEncriptado) return;
      setDownloadingKey(archivo.nombreEncriptado);
      setDownloadError(null);
      try {
        await downloadArchivoLicencia(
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
    },
    [onLogout]
  );

  const handleConfirmarLicencia = async () => {
    if (!detalle || isSubmitting || gestionResult) return;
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
      const result = await aprobarSolicitudLicencia(
        detalle.id,
        trimmed || undefined,
        onLogout
      );
      setGestionResult(result);
      if (result.detalle) {
        setDetalle(result.detalle);
      } else {
        setDetalle((prev) =>
          prev
            ? {
                ...prev,
                estado: result.estado || 'APROBADA',
                nroResolucion: result.nroResolucion ?? (trimmed || prev.nroResolucion),
              }
            : prev
        );
      }
      if (result.nroResolucion) {
        setNroResolucionInput(result.nroResolucion);
      }
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo confirmar la aprobación de la licencia.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmarEliminar = async () => {
    if (!detalle || isSubmitting) return;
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
      await rechazarSolicitudLicencia(detalle.id, trimmed || undefined, onLogout);
      setShowRejectModal(false);
      setStep('listado');
      setSelectedId(null);
      setDetalle(null);
      setGestionResult(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo rechazar/eliminar la solicitud de licencia.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImprimirDocumento = () => {
    if (!detalle) return;
    const resNum =
      gestionResult?.nroResolucion ||
      nroResolucionInput.trim() ||
      detalle.nroResolucion ||
      `LIC-${detalle.id}`;
    const cleanRes = String(resNum).replace(/[^a-zA-Z0-9_-]+/g, '_');
    const originalTitle = document.title;
    document.title = `Resolucion_Licencia_${cleanRes}_ID_${detalle.id}`;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 600);
  };

  if (!canManage) {
    return (
      <div className="designacion-card">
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
      </div>
    );
  }

  // Derived data for Step 2 & Step 3
  const { apellido: docenteApellido, nombre: docenteNombre } = splitNombreCompleto(
    detalle?.docenteNombreCompleto
  );
  const cargos = Array.isArray(detalle?.cargosDetalle) ? detalle.cargosDetalle : [];
  const primaryCargo = cargos.length > 0 ? cargos[0] : null;
  const adjuntos = Array.isArray(detalle?.documentacionAdjunta)
    ? detalle.documentacionAdjunta
    : [];
  const unidadDisplay =
    detalle?.unidadNombre || primaryCargo?.unidadNombre || 'Sin especificar';
  const categoriaDisplay = primaryCargo?.categoria || 'Sin especificar';
  const dedicacionDisplay = primaryCargo?.dedicacion || 'Sin especificar';
  const caracterDisplay = primaryCargo?.caracter || 'Sin especificar';
  const motivoDisplay = detalle?.motivoNombre || 'Sin especificar';
  const fechaInicioFmt = formatDateShortEs(detalle?.fechaInicio);
  const fechaFinFmt = formatDateShortEs(detalle?.fechaFin || detalle?.fechaFinEstim);
  const diasLabel =
    detalle?.cantidadDias != null
      ? `${detalle.cantidadDias} ${detalle.cantidadDias === 1 ? 'día corrido' : 'días corridos'}`
      : '—';
  const currentYear = new Date().getFullYear();
  const nroResolucionPreview =
    gestionResult?.nroResolucion ||
    nroResolucionInput.trim() ||
    detalle?.nroResolucion ||
    (detalle ? `LIC-${detalle.id}/${currentYear}` : 'S/N');

  /* =========================================================================
     PASO 1 (Adm.G 3.2.0): LISTADO DE LICENCIAS PENDIENTES
     ========================================================================= */
  if (step === 'listado') {
    const startIndex = totalElements === 0 ? 0 : page * PAGE_SIZE + 1;
    const endIndex = Math.min((page + 1) * PAGE_SIZE, totalElements);

    return (
      <div className="designacion-card gl-list-card-shell">
        <div className="designacion-card-scrollable">
          {listError && (
            <div className="gl-error-banner" role="alert">
              <div className="gl-error-banner-left">
                <FiAlertCircle size={18} aria-hidden="true" />
                <span>{listError}</span>
              </div>
              <button
                type="button"
                className="gl-btn gl-btn-secondary gl-btn-sm"
                onClick={() => setReloadTick((t) => t + 1)}
              >
                <FiRefreshCw size={14} />
                <span>Reintentar</span>
              </button>
            </div>
          )}

          {isLoadingList ? (
            <div className="gl-state-box" aria-live="polite">
              <div className="gl-spinner" aria-hidden="true" />
              <p>Cargando licencias pendientes...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="gl-state-box">
              <FiCheckCircle size={28} aria-hidden="true" />
              <p className="gl-empty-title">No hay licencias pendientes</p>
              <p className="gl-empty-desc">
                Todas las solicitudes de licencia han sido revisadas.
              </p>
              <button
                type="button"
                className="gl-btn gl-btn-secondary gl-btn-sm"
                onClick={() => setReloadTick((t) => t + 1)}
              >
                <FiRefreshCw size={14} />
                <span>Actualizar</span>
              </button>
            </div>
          ) : (
            <div className="gl-cards-list" role="list" aria-label="Solicitudes de licencia pendientes">
              {items.map((item) => {
                const detail = detailsMap[item.id];
                const cargo =
                  detail?.cargosDetalle && detail.cargosDetalle.length > 0
                    ? detail.cargosDetalle[0]
                    : null;
                const depto = item.unidadNombre || cargo?.unidadNombre || 'Sin especificar';
                const origen = cargo?.origen || 'De Planta';
                const categoria = cargo?.categoria || '—';
                const dedicacion = cargo?.dedicacion || '—';
                const caracter = cargo?.caracter || '—';
                const estadoDocenteBadge =
                  detail?.designacionEstado || cargo?.estado || 'Activo';

                return (
                  <article key={item.id} className="gl-licencia-card" role="listitem">
                    <div className="gl-licencia-card-info">
                      <div className="gl-licencia-card-top">
                        <div className="gl-licencia-card-heading">
                          <span className="gl-licencia-docente">
                            {formatDocenteCardHeading(item.docenteNombreCompleto)}
                          </span>
                          <span className="gl-licencia-depto">
                            <strong>Departamento:</strong> {depto}
                          </span>
                        </div>
                        <span className="gl-activo-pill">
                          <FiCheckCircle size={14} aria-hidden="true" />
                          <span>{estadoDocenteBadge}</span>
                        </span>
                      </div>

                      <div className="gl-licencia-card-meta">
                        <span>
                          <strong>Origen:</strong> {origen}
                        </span>
                        <span>
                          <strong>Categoría:</strong> {categoria}
                        </span>
                        <span>
                          <strong>Dedicación:</strong> {dedicacion}
                        </span>
                        <span>
                          <strong>Caracter:</strong> {caracter}
                        </span>
                      </div>

                      <div className="gl-licencia-card-meta">
                        <span>
                          <strong>N° Resolución:</strong> {item.nroResolucion || 'Pendiente'}
                        </span>
                        <span>
                          <strong>Fecha Inicio:</strong> {formatDateShortEs(item.fechaInicio)}
                        </span>
                        <span>
                          <strong>Fecha Fin:</strong>{' '}
                          {formatDateShortEs(item.fechaFin || item.fechaFinEstim)}
                        </span>
                      </div>
                    </div>

                    <div className="gl-licencia-card-actions">
                      <button
                        type="button"
                        className="gl-btn-revisar"
                        onClick={() => handleSelectLicencia(item)}
                      >
                        <FiUserCheck size={17} aria-hidden="true" />
                        <span>Revisar</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {!isLoadingList && totalPages > 1 && (
            <div className="gl-pagination gl-pagination--cards">
              <span className="gl-pagination-info">
                Mostrando <strong>{startIndex}</strong>–<strong>{endIndex}</strong> de{' '}
                <strong>{totalElements}</strong> solicitudes pendientes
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
                  Página {page + 1} de {totalPages}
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
      </div>
    );
  }

  /* =========================================================================
     PASO 2 (Adm.G 3.2.1): DATOS DE LICENCIA (POR GENERAR)
     ========================================================================= */
  if (step === 'detalle') {
    return (
      <>
        <div className="gl-top-bar">
          <button
            type="button"
            className="designacion-back-btn"
            onClick={handleBackToList}
          >
            <FiChevronLeft className="designacion-back-icon" />
            <span>Retroceder</span>
          </button>

          <button
            type="button"
            className="designacion-btn-generar-documento"
            onClick={handleGenerarDocumento}
            disabled={isLoadingDetail || !detalle}
          >
            <FiFileText size={17} aria-hidden="true" />
            <span>Generar Documento</span>
          </button>
        </div>

        <div className="designacion-card">
          <div className="designacion-card-scrollable">
            {isLoadingDetail ? (
              <div className="gl-state-box" aria-live="polite">
                <div className="gl-spinner" aria-hidden="true" />
                <p>Cargando datos de la licencia...</p>
              </div>
            ) : detailError || !detalle ? (
              <div className="gl-state-box">
                <FiAlertCircle size={28} aria-hidden="true" />
                <p className="gl-empty-title">No se pudo cargar la licencia</p>
                <p className="gl-empty-desc">
                  {detailError || 'Ocurrió un error inesperado al consultar el detalle.'}
                </p>
                <button
                  type="button"
                  className="gl-btn gl-btn-secondary gl-btn-sm"
                  onClick={handleRetryDetail}
                >
                  <FiRefreshCw size={14} />
                  <span>Reintentar</span>
                </button>
              </div>
            ) : (
              <div className="gl-datos-form">
                <h1 className="gl-datos-title">Datos de Licencia</h1>

                {actionError && (
                  <div className="gl-error-banner" role="alert">
                    <div className="gl-error-banner-left">
                      <FiAlertCircle size={18} aria-hidden="true" />
                      <span>{actionError}</span>
                    </div>
                  </div>
                )}

                {/* Fila 1: N° Legajo, N° Resolución, Apellido/s, Nombre/s */}
                <div className="gl-datos-row gl-datos-row--identity">
                  <div className="gl-field">
                    <label htmlFor={legajoFieldId} className="gl-field-label">
                      N° Legajo
                    </label>
                    <input
                      id={legajoFieldId}
                      type="text"
                      className="gl-field-input"
                      value={detalle.docenteLegajo != null ? String(detalle.docenteLegajo) : ''}
                      placeholder="Ingrese valor"
                      readOnly
                    />
                  </div>

                  <div className="gl-field">
                    <label htmlFor={nroResFieldId} className="gl-field-label">
                      N° Resolución
                    </label>
                    <input
                      id={nroResFieldId}
                      type="text"
                      className="gl-field-input gl-field-input--editable"
                      value={nroResolucionInput}
                      maxLength={MAX_NRO_RESOLUCION_LENGTH}
                      placeholder="Ingrese valor"
                      onChange={(e) => {
                        setNroResolucionInput(e.target.value);
                        if (actionError) setActionError(null);
                      }}
                    />
                  </div>

                  <div className="gl-field">
                    <label htmlFor={apellidoFieldId} className="gl-field-label">
                      Apellido/s
                    </label>
                    <input
                      id={apellidoFieldId}
                      type="text"
                      className="gl-field-input"
                      value={docenteApellido}
                      placeholder="Sin especificar"
                      readOnly
                    />
                  </div>

                  <div className="gl-field">
                    <label htmlFor={nombreFieldId} className="gl-field-label">
                      Nombre/s
                    </label>
                    <input
                      id={nombreFieldId}
                      type="text"
                      className="gl-field-input"
                      value={docenteNombre}
                      placeholder="Sin especificar"
                      readOnly
                    />
                  </div>
                </div>

                {/* Fila 2: Departamento, Categoría, Dedicación, Carácter */}
                <div className="gl-datos-row gl-datos-row--cargo">
                  <div className="gl-field">
                    <span className="gl-field-label">Departamento</span>
                    <div className="gl-beige-select" aria-label={`Departamento: ${unidadDisplay}`}>
                      <span>{unidadDisplay}</span>
                      <FiChevronDown size={15} aria-hidden="true" />
                    </div>
                  </div>

                  <div className="gl-field">
                    <span className="gl-field-label">Categoria</span>
                    <div className="gl-beige-select" aria-label={`Categoría: ${categoriaDisplay}`}>
                      <span>{categoriaDisplay}</span>
                      <FiChevronDown size={15} aria-hidden="true" />
                    </div>
                  </div>

                  <div className="gl-field">
                    <span className="gl-field-label">Dedicación</span>
                    <div className="gl-beige-select" aria-label={`Dedicación: ${dedicacionDisplay}`}>
                      <span>{dedicacionDisplay}</span>
                      <FiChevronDown size={15} aria-hidden="true" />
                    </div>
                  </div>

                  <div className="gl-field">
                    <span className="gl-field-label">Caracter</span>
                    <div className="gl-beige-select" aria-label={`Carácter: ${caracterDisplay}`}>
                      <span>{caracterDisplay}</span>
                      <FiChevronDown size={15} aria-hidden="true" />
                    </div>
                  </div>
                </div>

                {/* Fila 3: Motivo, Fecha de Comienzo, Cantidad de días, Fecha Finalización */}
                <div className="gl-datos-row gl-datos-row--periodo">
                  <div className="gl-field">
                    <span className="gl-field-label">Motivo</span>
                    <div className="gl-beige-select" aria-label={`Motivo: ${motivoDisplay}`}>
                      <span>{motivoDisplay}</span>
                      <FiChevronDown size={15} aria-hidden="true" />
                    </div>
                  </div>

                  <div className="gl-field">
                    <label htmlFor={fechaInicioFieldId} className="gl-field-label">
                      Fecha de Comienzo
                    </label>
                    <div className="gl-date-input-wrap">
                      <input
                        id={fechaInicioFieldId}
                        type="text"
                        className="gl-field-input gl-field-input--date"
                        value={fechaInicioFmt}
                        readOnly
                      />
                      <FiCalendar className="gl-date-icon" size={16} aria-hidden="true" />
                    </div>
                  </div>

                  <div className="gl-field">
                    <label htmlFor={diasFieldId} className="gl-field-label">
                      Cantidad de días
                    </label>
                    <input
                      id={diasFieldId}
                      type="text"
                      className="gl-field-input"
                      value={detalle.cantidadDias != null ? String(detalle.cantidadDias) : ''}
                      placeholder="—"
                      readOnly
                    />
                  </div>

                  <div className="gl-field">
                    <label htmlFor={fechaFinFieldId} className="gl-field-label">
                      Fecha Finalización
                    </label>
                    <div className="gl-date-input-wrap">
                      <input
                        id={fechaFinFieldId}
                        type="text"
                        className="gl-field-input gl-field-input--date"
                        value={fechaFinFmt}
                        readOnly
                      />
                      <FiCalendar className="gl-date-icon" size={16} aria-hidden="true" />
                    </div>
                  </div>
                </div>

                {/* Observaciones o Comentarios */}
                <div className="gl-datos-wide">
                  <label htmlFor={obsFieldId} className="gl-field-label">
                    Observaciones o Comentarios
                  </label>
                  <textarea
                    id={obsFieldId}
                    className="gl-field-textarea"
                    rows={3}
                    value={detalle.observaciones || ''}
                    placeholder="El docente no registró observaciones adicionales."
                    readOnly
                  />
                </div>

                {/* Archivos Adjuntos */}
                <div className="gl-datos-wide">
                  <span className="gl-field-label">Archivos Adjuntos</span>
                  {downloadError && (
                    <div className="gl-inline-error" role="alert">
                      <FiAlertCircle size={15} aria-hidden="true" />
                      <span>{downloadError}</span>
                    </div>
                  )}
                  <div className="gl-adjuntos-box">
                    {adjuntos.length > 0 ? (
                      <ul className="gl-adjuntos-list">
                        {adjuntos.map((archivo, idx) => {
                          const key = archivo.nombreEncriptado || String(archivo.id ?? idx);
                          const isDownloading = downloadingKey === archivo.nombreEncriptado;
                          return (
                            <li key={key} className="gl-adjunto-row">
                              <button
                                type="button"
                                className="gl-adjunto-btn"
                                onClick={() => handleDownloadArchivo(archivo)}
                                disabled={!archivo.nombreEncriptado || isDownloading}
                                title="Descargar archivo adjunto"
                              >
                                <FiFileText size={16} aria-hidden="true" />
                                <span>
                                  {archivo.nombreOriginal || `Archivo #${idx + 1}`}
                                  {isDownloading ? ' (descargando...)' : ''}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <span className="gl-adjuntos-empty">
                        Esta solicitud no posee archivos adjuntos.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </>
    );
  }

  /* =========================================================================
     PASO 3 (Adm.G 3.2.2): LICENCIA GENERADA - VISTA PREVIA DE DOCUMENTO
     ========================================================================= */
  return (
    <>
      <div className="gl-top-bar">
        <button
          type="button"
          className="designacion-back-btn"
          onClick={() => {
            if (gestionResult) {
              handleBackToList();
            } else {
              setActionError(null);
              setStep('detalle');
            }
          }}
        >
          <FiChevronLeft className="designacion-back-icon" />
          <span>Retroceder</span>
        </button>
      </div>

      <div className="designacion-card designacion-card-generada">
        <div className="designacion-generada-banner">
          <h1 className="designacion-generada-banner-title">Licencia Generada</h1>
        </div>

        <div className="designacion-card-scrollable">
          {actionError && (
            <div className="gl-error-banner gl-preview-banner" role="alert">
              <div className="gl-error-banner-left">
                <FiAlertCircle size={18} aria-hidden="true" />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                className="gl-banner-close"
                onClick={() => setActionError(null)}
                aria-label="Cerrar aviso"
              >
                <FiX size={16} />
              </button>
            </div>
          )}

          {gestionResult && (
            <div className="gl-success-banner gl-preview-banner" role="status">
              <div className="gl-success-banner-main">
                <FiCheckCircle size={20} aria-hidden="true" />
                <div>
                  <strong>{gestionResult.mensaje || 'Licencia confirmada con éxito.'}</strong>
                  {gestionResult.nroResolucion && (
                    <span className="gl-success-banner-meta">
                      {' '}
                      · Resolución N° <strong>{gestionResult.nroResolucion}</strong>
                    </span>
                  )}
                  {gestionResult.estadoAplicadoInmediatamente === false && (
                    <p className="gl-success-banner-sub">
                      <FiInfo size={14} aria-hidden="true" />
                      <span>
                        El estado del docente se actualizará automáticamente a “Licencia” al llegar
                        la fecha de inicio ({fechaInicioFmt}).
                      </span>
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="gl-btn gl-btn-secondary gl-btn-sm"
                onClick={handleBackToList}
              >
                Volver a pendientes
              </button>
            </div>
          )}

          <div className="designacion-documento-view">
            {/* Columna izquierda: Vista previa A4 */}
            <div className="designacion-preview-main">
              <div className="designacion-preview-header">
                <h2 className="designacion-preview-title gl-preview-title-underline">
                  Vista previa de documento
                </h2>
                <div className="designacion-preview-controls">
                  <select
                    className="designacion-membrete-select"
                    value={membreteType}
                    onChange={(e) => setMembreteType(e.target.value as 'ffha' | 'certificados')}
                    aria-label="Seleccionar tipo de membrete"
                    title="Seleccionar tipo de membrete"
                  >
                    <option value="ffha">Membrete Oficial (FFHA)</option>
                    <option value="certificados">Membrete Certificados (SEU)</option>
                  </select>
                  <div className="designacion-zoom-controls">
                    <button
                      type="button"
                      className="designacion-zoom-btn"
                      onClick={() => setZoomLevel((z) => Math.min(140, z + 10))}
                      title="Acercar documento"
                      aria-label="Acercar documento"
                    >
                      <FiZoomIn size={18} />
                    </button>
                    <button
                      type="button"
                      className="designacion-zoom-btn"
                      onClick={() => setZoomLevel((z) => Math.max(70, z - 10))}
                      title="Alejar documento"
                      aria-label="Alejar documento"
                    >
                      <FiZoomOut size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="designacion-preview-viewport">
                <article
                  className="designacion-a4-sheet"
                  style={{ zoom: `${zoomLevel}%` }}
                >
                  {/* Membrete institucional */}
                  <div className="designacion-a4-header">
                    {membreteType === 'ffha' ? (
                      <div className="designacion-a4-membrete-row">
                        <img
                          src={logoUnsjImg}
                          alt="Universidad Nacional de San Juan"
                          className="designacion-a4-logo-unsj"
                        />
                        <img
                          src={logo50AniosImg}
                          alt="1976-2026 50 Años Por la memoria, la verdad y la justicia. Nunca Más"
                          className="designacion-a4-logo-50"
                        />
                        <img
                          src={logoFfhaImg}
                          alt="Facultad de Filosofía, Humanidades y Artes"
                          className="designacion-a4-logo-ffha"
                        />
                      </div>
                    ) : (
                      <div className="designacion-a4-membrete-cert">
                        <img
                          src={certUnsjImg}
                          alt="Universidad Nacional de San Juan"
                          className="designacion-a4-cert-logo"
                        />
                        <div className="designacion-a4-cert-text">
                          <div className="designacion-a4-cert-uni">
                            Universidad Nacional de San Juan
                          </div>
                          <div className="designacion-a4-cert-fac">
                            Facultad de Filosofía, Humanidades y Artes
                          </div>
                          <div className="designacion-a4-cert-sec">
                            Secretaría de Extensión Universitaria
                          </div>
                        </div>
                        <img
                          src={certFfhaImg}
                          alt="FFHA"
                          className="designacion-a4-cert-logo"
                        />
                      </div>
                    )}
                    <div className="designacion-a4-date-row">
                      <div className="designacion-a4-date-line">
                        <span>SAN JUAN, </span>
                        <span className="designacion-a4-stamp-date">
                          {formatStampDate(gestionResult?.fechaEmision)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Cuerpo de Resolución de Licencia */}
                  {detalle && (
                    <div className="designacion-a4-body">
                      <div className="gl-a4-res-header">
                        <strong>RESOLUCIÓN DE LICENCIA N° {nroResolucionPreview}</strong>
                      </div>

                      <p className="designacion-a4-section-heading">VISTO:</p>
                      <p className="designacion-a4-paragraph">
                        La solicitud de licencia N° <strong>{detalle.id}</strong> presentada por
                        el/la docente{' '}
                        <strong>{detalle.docenteNombreCompleto || 'Docente'}</strong>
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
                        , perteneciente a la Unidad Académica <strong>{unidadDisplay}</strong>, por
                        el motivo <strong>“{motivoDisplay}”</strong>
                        {detalle.designacionNroResolucion
                          ? `, con relación a la designación dispuesta por Resolución N° ${detalle.designacionNroResolucion}`
                          : detalle.designacionId
                            ? `, con relación a la designación N° ${detalle.designacionId}`
                            : ''}
                        ; y
                      </p>

                      <p className="designacion-a4-section-heading">CONSIDERANDO:</p>
                      <p className="designacion-a4-paragraph">
                        Que se han verificado las condiciones reglamentarias vigentes en la
                        Universidad Nacional de San Juan y la documentación respaldatoria presentada
                        para el otorgamiento de la licencia solicitada;
                      </p>
                      <p className="designacion-a4-paragraph">
                        Que el período de licencia comprende un total de <strong>{diasLabel}</strong>
                        , con fecha de inicio el <strong>{fechaInicioFmt}</strong> y fecha de
                        finalización {detalle.fechaFin ? 'efectiva' : 'estimada'} el{' '}
                        <strong>{fechaFinFmt}</strong>
                        {detalle.observaciones
                          ? `, registrándose las siguientes observaciones del solicitante: “${detalle.observaciones}”`
                          : ''}
                        ;
                      </p>

                      <p className="designacion-a4-por-ello">POR ELLO,</p>
                      <p className="designacion-a4-authority">
                        LA DECANA DE LA FACULTAD DE FILOSOFÍA, HUMANIDADES Y ARTES
                      </p>
                      <p className="designacion-a4-resuelve">RESUELVE:</p>

                      <p className="designacion-a4-paragraph">
                        <strong>ARTÍCULO 1°.-</strong> Conceder licencia por motivo de{' '}
                        <strong>{motivoDisplay}</strong> a{' '}
                        <strong>{detalle.docenteNombreCompleto || 'Docente'}</strong>
                        {detalle.docenteLegajo != null && (
                          <>
                            {' '}
                            (Legajo N° <strong>{detalle.docenteLegajo}</strong>)
                          </>
                        )}
                        , por el término de <strong>{diasLabel}</strong>, desde el{' '}
                        <strong>{fechaInicioFmt}</strong> hasta el <strong>{fechaFinFmt}</strong>,
                        bajo Resolución N° <strong>{nroResolucionPreview}</strong>, en el ámbito de
                        la Unidad Académica <strong>{unidadDisplay}</strong>.
                      </p>

                      {cargos.length > 0 && (
                        <>
                          <p className="designacion-a4-paragraph">
                            <strong>ARTÍCULO 2°.-</strong> Dejar constancia de que la presente
                            licencia alcanza a{' '}
                            {cargos.length === 1
                              ? 'el siguiente cargo docente'
                              : 'los siguientes cargos docentes'}
                            :
                          </p>
                          <ul className="designacion-a4-funciones-list">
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

                      <p className="designacion-a4-paragraph">
                        <strong>ARTÍCULO {cargos.length > 0 ? '3°' : '2°'}.-</strong> Regístrese,
                        comuníquese, notifíquese al/a la interesado/a, a Dirección de Personal y
                        archívese.
                      </p>

                      {gestionResult?.aprobadoPorNombre && (
                        <div className="gl-a4-footer-meta">
                          Aprobado por: <strong>{gestionResult.aprobadoPorNombre}</strong>
                          {gestionResult.fechaEmision
                            ? ` el ${formatDateTimeEs(gestionResult.fechaEmision)}`
                            : ''}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              </div>
            </div>

            {/* Columna derecha: Acciones & Eliminar */}
            <aside className="designacion-preview-sidebar">
              <div className="designacion-acciones-card">
                <h3 className="designacion-acciones-title">Acciones</h3>
                <div className="designacion-acciones-list">
                  <button
                    type="button"
                    className="designacion-accion-btn confirmar"
                    onClick={handleConfirmarLicencia}
                    disabled={isSubmitting || Boolean(gestionResult)}
                  >
                    <FiCheckSquare size={18} aria-hidden="true" />
                    <span>
                      {isSubmitting
                        ? 'Confirmando...'
                        : gestionResult
                          ? 'Confirmado'
                          : 'Confirmar'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="designacion-accion-btn modificar"
                    onClick={() => {
                      setActionError(null);
                      setStep('detalle');
                    }}
                    disabled={isSubmitting || Boolean(gestionResult)}
                  >
                    <FiEdit size={18} aria-hidden="true" />
                    <span>Modificar</span>
                  </button>

                  <button
                    type="button"
                    className="designacion-accion-btn imprimir"
                    onClick={handleImprimirDocumento}
                  >
                    <FiPrinter size={18} aria-hidden="true" />
                    <span>Imprimir</span>
                  </button>
                </div>
              </div>

              <div className="designacion-eliminar-card">
                <button
                  type="button"
                  className="designacion-accion-btn eliminar"
                  onClick={() => {
                    setActionError(null);
                    setShowRejectModal(true);
                  }}
                  disabled={isSubmitting || Boolean(gestionResult)}
                >
                  <FiTrash2 size={18} aria-hidden="true" />
                  <span>Eliminar</span>
                </button>
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* Modal de confirmación para Eliminar / Rechazar solicitud */}
      {showRejectModal && detalle && (
        <div
          className="gl-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gl-reject-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setShowRejectModal(false);
          }}
        >
          <div className="gl-modal-card">
            <div className="gl-modal-header">
              <h3 id="gl-reject-modal-title" className="gl-modal-title">
                Rechazar solicitud de licencia
              </h3>
              <button
                type="button"
                className="gl-modal-close"
                onClick={() => setShowRejectModal(false)}
                disabled={isSubmitting}
                aria-label="Cerrar"
              >
                <FiX size={18} />
              </button>
            </div>
            <div className="gl-modal-body">
              <p className="gl-modal-desc">
                La solicitud de <strong>{detalle.docenteNombreCompleto}</strong> pasará a estado{' '}
                <strong>Rechazada</strong> y dejará de figurar en el listado de licencias
                pendientes.
              </p>
              <label htmlFor={motivoRechazoFieldId} className="gl-field-label">
                Motivo de rechazo (opcional)
              </label>
              <textarea
                id={motivoRechazoFieldId}
                className="gl-field-textarea"
                rows={3}
                maxLength={MAX_MOTIVO_RECHAZO_LENGTH}
                placeholder="Ej: Falta certificado médico firmado o documentación respaldatoria..."
                value={motivoRechazoInput}
                disabled={isSubmitting}
                onChange={(e) => setMotivoRechazoInput(e.target.value)}
              />
              <span className="gl-char-count">
                {motivoRechazoInput.length}/{MAX_MOTIVO_RECHAZO_LENGTH}
              </span>
            </div>
            <div className="gl-modal-footer">
              <button
                type="button"
                className="gl-btn gl-btn-secondary"
                onClick={() => setShowRejectModal(false)}
                disabled={isSubmitting}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="gl-btn gl-btn-reject"
                onClick={handleConfirmarEliminar}
                disabled={isSubmitting}
              >
                <FiTrash2 size={15} aria-hidden="true" />
                <span>{isSubmitting ? 'Procesando...' : 'Confirmar rechazo'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
