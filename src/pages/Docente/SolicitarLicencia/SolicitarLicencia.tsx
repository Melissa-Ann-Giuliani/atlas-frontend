import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import DatePicker, { registerLocale } from 'react-datepicker';
import { es } from 'date-fns/locale/es';
import 'react-datepicker/dist/react-datepicker.css';
import {
  FiAlertCircle,
  FiAlertTriangle,
  FiCalendar,
  FiCheckCircle,
  FiFileText,
  FiImage,
  FiInfo,
  FiRefreshCw,
  FiSend,
  FiTrash2,
  FiUploadCloud,
} from 'react-icons/fi';
import Sidebar from '../../../components/Sidebar';
import Topbar from '../../../components/Topbar';
import { getCurrentUserFromToken } from '../../../utils/auth';
import { formatFileSize } from '../../../utils/importUsuarios';
import {
  calculateFechaFinEstim,
  fetchDocenteDesignacionesActivas,
  fetchMotivosLicencia,
  formatDesignacionLabel,
  formatIsoDateDisplay,
  MAX_OBSERVACIONES_LENGTH,
  submitSolicitudLicencia,
  validateLicenciaFile,
  type DocenteDesignacionActiva,
  type MotivoLicenciaOption,
  type SolicitarLicenciaResponseDTO,
} from '../../../utils/solicitarLicencia';
import './SolicitarLicencia.css';

registerLocale('es', es);

type SolicitarLicenciaTargetPage =
  | 'inicio'
  | 'listado'
  | 'tramites'
  | 'gestion'
  | 'historial'
  | 'perfil'
  | 'solicitar_licencia';

interface SolicitarLicenciaProps {
  onLogout?: () => void;
  onNavigate?: (page: SolicitarLicenciaTargetPage, data?: unknown) => void;
}

type FieldKey = 'designacionId' | 'motivoId' | 'fechaInicio' | 'cantidadDias' | 'observaciones';

type FieldErrors = Partial<Record<FieldKey, string>>;
type TouchedFields = Partial<Record<FieldKey, boolean>>;

const getTodayIso = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const parseIsoToLocalDate = (iso: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return null;
  }
  return date;
};

const formatLocalDateToIso = (date: Date | null): string => {
  if (!date || Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export default function SolicitarLicencia({ onLogout, onNavigate }: SolicitarLicenciaProps) {
  const formHeadingId = useId();
  const designacionFieldId = useId();
  const motivoFieldId = useId();
  const fechaInicioFieldId = useId();
  const cantidadDiasFieldId = useId();
  const fechaFinFieldId = useId();
  const observacionesFieldId = useId();
  const archivosFieldId = useId();

  const tokenUser = useMemo(() => getCurrentUserFromToken(), []);

  // Catalogs
  const [designaciones, setDesignaciones] = useState<DocenteDesignacionActiva[]>([]);
  const [totalDesignacionesEncontradas, setTotalDesignacionesEncontradas] = useState<number>(0);
  const [motivos, setMotivos] = useState<MotivoLicenciaOption[]>([]);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // Form state
  const [designacionId, setDesignacionId] = useState<string>('');
  const [motivoId, setMotivoId] = useState<string>('');
  const [fechaInicio, setFechaInicio] = useState<string>(getTodayIso);
  const [cantidadDias, setCantidadDias] = useState<string>('1');
  const [observaciones, setObservaciones] = useState<string>('');
  const [archivos, setArchivos] = useState<File[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState<boolean>(false);

  // Validation & submission state
  const [touched, setTouched] = useState<TouchedFields>({});
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [createdResponse, setCreatedResponse] = useState<SolicitarLicenciaResponseDTO | null>(null);

  // Refs for focus management on invalid submit
  const designacionRef = useRef<HTMLSelectElement | HTMLInputElement | null>(null);
  const motivoRef = useRef<HTMLSelectElement | null>(null);
  const fechaInicioRef = useRef<DatePicker | null>(null);
  const cantidadDiasRef = useRef<HTMLInputElement | null>(null);
  const observacionesRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const loadInitialData = async () => {
      setIsLoadingData(true);
      setLoadError(null);

      try {
        const [desigResult, motivosList] = await Promise.all([
          fetchDocenteDesignacionesActivas(tokenUser.id, controller.signal, onLogout),
          fetchMotivosLicencia(controller.signal, onLogout),
        ]);

        if (controller.signal.aborted) return;

        setDesignaciones(desigResult.activas);
        setTotalDesignacionesEncontradas(desigResult.totalEncontradas);
        setMotivos(motivosList);

        if (desigResult.activas.length === 1) {
          setDesignacionId(String(desigResult.activas[0].designacionId));
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar tus designaciones y motivos de licencia.';
        setLoadError(msg);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingData(false);
        }
      }
    };

    loadInitialData();
    return () => controller.abort();
  }, [tokenUser.id, onLogout, reloadTick]);

  const selectedMotivo = useMemo(
    () => motivos.find((m) => String(m.id) === motivoId) || null,
    [motivos, motivoId]
  );

  const parsedDias = useMemo(() => {
    if (!cantidadDias.trim()) return NaN;
    const num = Number(cantidadDias);
    return Number.isInteger(num) ? num : NaN;
  }, [cantidadDias]);

  const fechaFinEstim = useMemo(() => {
    if (!fechaInicio || !Number.isInteger(parsedDias) || parsedDias < 1) return null;
    return calculateFechaFinEstim(fechaInicio, parsedDias);
  }, [fechaInicio, parsedDias]);

  const computeErrors = (): FieldErrors => {
    const errors: FieldErrors = {};

    const parsedDesigId = Number(designacionId);
    const hasValidDesig =
      designacionId.trim() !== '' &&
      designaciones.some((d) => d.designacionId === parsedDesigId);
    if (!hasValidDesig) {
      errors.designacionId = 'Seleccioná una designación activa para solicitar la licencia.';
    }

    if (!motivoId.trim() || !selectedMotivo) {
      errors.motivoId = 'Seleccioná un motivo de licencia.';
    }

    if (!fechaInicio.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(fechaInicio)) {
      errors.fechaInicio = 'Ingresá una fecha de inicio válida (AAAA-MM-DD).';
    }

    if (!cantidadDias.trim() || !Number.isInteger(parsedDias) || parsedDias < 1) {
      errors.cantidadDias = 'Ingresá un número entero de días mayor o igual a 1.';
    } else if (
      selectedMotivo &&
      selectedMotivo.diasCorresp !== null &&
      selectedMotivo.diasCorresp > 0 &&
      parsedDias > selectedMotivo.diasCorresp
    ) {
      errors.cantidadDias = `La cantidad de días no puede superar el máximo permitido de ${selectedMotivo.diasCorresp} días para "${selectedMotivo.nombre}".`;
    }

    if (observaciones.length > MAX_OBSERVACIONES_LENGTH) {
      errors.observaciones = `Las observaciones no pueden superar los ${MAX_OBSERVACIONES_LENGTH} caracteres.`;
    }

    return errors;
  };

  const allErrors = computeErrors();

  const getVisibleError = (field: FieldKey): string | undefined => {
    if (hasSubmitted || touched[field]) {
      return allErrors[field];
    }
    return undefined;
  };

  const markTouched = (field: FieldKey) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const handleFilesSelected = (incomingFiles: FileList | File[] | null) => {
    if (!incomingFiles || incomingFiles.length === 0) return;

    const nextValid: File[] = [];
    const nextErrors: string[] = [];

    const existingKeys = new Set(
      archivos.map((f) => `${f.name}::${f.size}::${f.lastModified}`)
    );

    Array.from(incomingFiles).forEach((file) => {
      const error = validateLicenciaFile(file);
      if (error) {
        nextErrors.push(error);
        return;
      }
      const key = `${file.name}::${file.size}::${file.lastModified}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        nextValid.push(file);
      }
    });

    if (nextValid.length > 0) {
      setArchivos((prev) => [...prev, ...nextValid]);
    }
    setFileErrors(nextErrors);
  };

  const handleRemoveFile = (indexToRemove: number) => {
    setArchivos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    setFileErrors([]);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingFiles) setIsDraggingFiles(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
    handleFilesSelected(e.dataTransfer.files);
  };

  const focusFirstInvalidField = (errors: FieldErrors) => {
    if (errors.designacionId) {
      designacionRef.current?.focus();
    } else if (errors.motivoId) {
      motivoRef.current?.focus();
    } else if (errors.fechaInicio) {
      fechaInicioRef.current?.setFocus();
    } else if (errors.cantidadDias) {
      cantidadDiasRef.current?.focus();
    } else if (errors.observaciones) {
      observacionesRef.current?.focus();
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setHasSubmitted(true);
    setSubmitError(null);

    if (conflictMessage) {
      return;
    }

    const errors = computeErrors();
    if (Object.keys(errors).length > 0) {
      focusFirstInvalidField(errors);
      return;
    }

    // Re-validate all attached files before sending
    const invalidFileMsgs = archivos
      .map((f) => validateLicenciaFile(f))
      .filter((msg): msg is string => msg !== null);
    if (invalidFileMsgs.length > 0) {
      setFileErrors(invalidFileMsgs);
      return;
    }

    setIsSubmitting(true);
    setFileErrors([]);

    const outcome = await submitSolicitudLicencia(
      {
        designacionId: Number(designacionId),
        motivoId: Number(motivoId),
        fechaInicio,
        cantidadDias: parsedDias,
        observaciones: observaciones.trim() || undefined,
      },
      archivos,
      onLogout
    );

    setIsSubmitting(false);

    if (outcome.kind === 'success') {
      setCreatedResponse(outcome.data);
      setSubmitError(null);
      setConflictMessage(null);
      return;
    }

    if (outcome.kind === 'conflict') {
      setConflictMessage(outcome.message);
      setSubmitError(null);
      return;
    }

    setSubmitError(outcome.message);
  };

  const useRadioCardsForDesignaciones = designaciones.length >= 1 && designaciones.length <= 4;
  const maxDiasForMotivo =
    selectedMotivo && selectedMotivo.diasCorresp !== null && selectedMotivo.diasCorresp > 0
      ? selectedMotivo.diasCorresp
      : undefined;

  const isFormBlocked = Boolean(conflictMessage) || designaciones.length === 0;

  return (
    <div className="dashboard-layout solicitar-licencia-theme">
      <Topbar onLogout={onLogout} onNavigate={onNavigate} theme="docente" />

      <div className="dashboard-body">
        <Sidebar
          activeItem="solicitar_licencia"
          onNavigate={onNavigate}
          mode="docente"
        />

        <main className="main-content">
          <div className="content-area solicitar-licencia-content">
            <div className="solicitar-licencia-container">
              <div className="sl-shell-card">
                {/* Unified Banner Header */}
                <header className="sl-card-banner">
                  <h1 id={formHeadingId} className="sl-banner-title">
                    Solicitud de Licencia
                  </h1>
                </header>

                <div className="sl-card-body">
                  {/* Loading state */}
                  {isLoadingData && (
                    <section className="sl-state-card" aria-live="polite">
                      <div className="sl-spinner" aria-hidden="true" />
                      <p className="sl-state-text">
                        Cargando tus designaciones activas y motivos de licencia...
                      </p>
                    </section>
                  )}

                  {/* Load error state */}
                  {!isLoadingData && loadError && (
                    <section className="sl-state-card sl-state-card--error" role="alert">
                      <FiAlertCircle className="sl-state-icon" aria-hidden="true" />
                      <div className="sl-state-body">
                        <h2 className="sl-state-title">No se pudieron cargar los datos necesarios</h2>
                        <p className="sl-state-text">{loadError}</p>
                      </div>
                      <button
                        type="button"
                        className="sl-btn sl-btn-primary"
                        onClick={() => setReloadTick((t) => t + 1)}
                      >
                        <FiRefreshCw aria-hidden="true" />
                        <span>Reintentar</span>
                      </button>
                    </section>
                  )}

                  {/* Success Confirmation View (201 Created) */}
                  {!isLoadingData && !loadError && createdResponse && (
                    <section
                      className="sl-success-view"
                      role="status"
                      aria-live="polite"
                    >
                      <div className="sl-success-header">
                        <div className="sl-success-icon-wrap" aria-hidden="true">
                          <FiCheckCircle size={32} />
                        </div>
                        <div>
                          <div className="sl-success-badges">
                            <span className="sl-badge sl-badge--pendiente">
                              Estado: {createdResponse.estado}
                            </span>
                            {createdResponse.id > 0 && (
                              <span className="sl-badge sl-badge--id">
                                Solicitud #{createdResponse.id}
                              </span>
                            )}
                          </div>
                          <h2 className="sl-success-title">Solicitud enviada correctamente</h2>
                          <p className="sl-success-message">{createdResponse.mensaje}</p>
                        </div>
                      </div>

                      <dl className="sl-summary-grid">
                        <div className="sl-summary-item">
                          <dt>Motivo</dt>
                          <dd>{createdResponse.motivoNombre || selectedMotivo?.nombre || '—'}</dd>
                        </div>
                        <div className="sl-summary-item">
                          <dt>Cantidad de días</dt>
                          <dd>
                            {createdResponse.cantidadDias}{' '}
                            {createdResponse.cantidadDias === 1 ? 'día corrido' : 'días corridos'}
                          </dd>
                        </div>
                        <div className="sl-summary-item">
                          <dt>Fecha de inicio</dt>
                          <dd>{formatIsoDateDisplay(createdResponse.fechaInicio)}</dd>
                        </div>
                        <div className="sl-summary-item">
                          <dt>Fecha de fin estimada</dt>
                          <dd>{formatIsoDateDisplay(createdResponse.fechaFinEstim)}</dd>
                        </div>
                        <div className="sl-summary-item">
                          <dt>Archivos adjuntos</dt>
                          <dd>
                            {createdResponse.archivos.length > 0
                              ? `${createdResponse.archivos.length} ${
                                  createdResponse.archivos.length === 1 ? 'archivo' : 'archivos'
                                }`
                              : archivos.length > 0
                                ? `${archivos.length} ${archivos.length === 1 ? 'archivo' : 'archivos'}`
                                : 'Sin adjuntos'}
                          </dd>
                        </div>
                        {createdResponse.observaciones && (
                          <div className="sl-summary-item sl-summary-item--full">
                            <dt>Observaciones</dt>
                            <dd>{createdResponse.observaciones}</dd>
                          </div>
                        )}
                      </dl>

                      <div className="sl-actions-row">
                        <button
                          type="button"
                          className="sl-btn sl-btn-primary"
                          onClick={() => onNavigate?.('inicio')}
                        >
                          Volver a Inicio
                        </button>
                      </div>
                    </section>
                  )}

                  {/* Form View */}
                  {!isLoadingData && !loadError && !createdResponse && (
                    <>
                      {/* 409 Conflict Banner */}
                      {conflictMessage && (
                        <div className="sl-banner sl-banner--conflict" role="alert">
                          <FiAlertTriangle className="sl-banner-icon" aria-hidden="true" />
                          <div className="sl-banner-content">
                            <strong>Solicitud bloqueada por conflicto</strong>
                            <p>{conflictMessage}</p>
                          </div>
                        </div>
                      )}

                      {/* Generic Submit Error Banner (400 / 403 / 404 / Network) */}
                      {submitError && (
                        <div className="sl-banner sl-banner--error" role="alert">
                          <FiAlertCircle className="sl-banner-icon" aria-hidden="true" />
                          <div className="sl-banner-content">
                            <strong>No se pudo registrar la solicitud</strong>
                            <p>{submitError}</p>
                          </div>
                        </div>
                      )}

                      {/* No Active Designaciones Banner */}
                      {designaciones.length === 0 && (
                        <div className="sl-banner sl-banner--warning" role="status">
                          <FiInfo className="sl-banner-icon" aria-hidden="true" />
                          <div className="sl-banner-content">
                            <strong>No tenés designaciones activas disponibles</strong>
                            <p>
                              {totalDesignacionesEncontradas > 0
                                ? 'Solo se pueden solicitar licencias sobre designaciones en estado Activo. Actualmente ninguna de tus designaciones se encuentra activa.'
                                : 'No se encontraron designaciones activas asociadas a tu cuenta docente. Si creés que es un error, comunicate con administración.'}
                            </p>
                          </div>
                        </div>
                      )}

                      <form
                        className="sl-form"
                        onSubmit={handleSubmit}
                        noValidate
                        aria-labelledby={formHeadingId}
                      >
                        {/* Section 1: Datos de Licencia */}
                        <section className="sl-form-section">
                          <div className="sl-section-header">
                            <h2 className="sl-section-title">Datos de Licencia</h2>
                            {designaciones.length === 1 && (
                              <span className="sl-active-desig-chip">
                                {formatDesignacionLabel(designaciones[0])}
                              </span>
                            )}
                          </div>

                          {/* 4-column primary row matching mockup */}
                          <div className="sl-row-4">
                            {/* Motivo */}
                            <div className="sl-field">
                              <label htmlFor={motivoFieldId} className="sl-label">
                                Motivo
                              </label>
                              <select
                                ref={motivoRef}
                                id={motivoFieldId}
                                name="motivoId"
                                value={motivoId}
                                required
                                disabled={isFormBlocked || isSubmitting}
                                aria-invalid={Boolean(getVisibleError('motivoId'))}
                                aria-describedby={
                                  [
                                    maxDiasForMotivo ? `${motivoFieldId}-limit` : '',
                                    getVisibleError('motivoId') ? `${motivoFieldId}-error` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' ') || undefined
                                }
                                className={`sl-select-motivo ${
                                  getVisibleError('motivoId') ? 'sl-input-invalid' : ''
                                }`}
                                onChange={(e) => {
                                  setMotivoId(e.target.value);
                                  markTouched('motivoId');
                                }}
                                onBlur={() => markTouched('motivoId')}
                              >
                                <option value="">Seleccionar...</option>
                                {motivos.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.nombre}
                                  </option>
                                ))}
                              </select>
                              {getVisibleError('motivoId') && (
                                <p id={`${motivoFieldId}-error`} className="sl-error-msg">
                                  <FiAlertCircle aria-hidden="true" />
                                  <span>{getVisibleError('motivoId')}</span>
                                </p>
                              )}
                            </div>

                            {/* Fecha de Comienzo */}
                            <div className="sl-field">
                              <label htmlFor={fechaInicioFieldId} className="sl-label">
                                Fecha de Comienzo
                              </label>
                              <div className="sl-datepicker-wrap">
                                <DatePicker
                                  ref={fechaInicioRef}
                                  id={fechaInicioFieldId}
                                  name="fechaInicio"
                                  selected={parseIsoToLocalDate(fechaInicio)}
                                  onChange={(date: Date | null) => {
                                    setFechaInicio(formatLocalDateToIso(date));
                                    markTouched('fechaInicio');
                                  }}
                                  onBlur={() => markTouched('fechaInicio')}
                                  dateFormat="dd/MM/yyyy"
                                  locale="es"
                                  placeholderText="dd/mm/aaaa"
                                  autoComplete="off"
                                  disabled={isFormBlocked || isSubmitting}
                                  required
                                  ariaInvalid={getVisibleError('fechaInicio') ? 'true' : 'false'}
                                  ariaDescribedBy={
                                    getVisibleError('fechaInicio')
                                      ? `${fechaInicioFieldId}-error`
                                      : undefined
                                  }
                                  className={`sl-datepicker-input ${
                                    getVisibleError('fechaInicio') ? 'sl-input-invalid' : ''
                                  }`}
                                  wrapperClassName="sl-datepicker-fullwidth"
                                />
                                <FiCalendar className="sl-datepicker-icon" aria-hidden="true" />
                              </div>
                              {getVisibleError('fechaInicio') && (
                                <p id={`${fechaInicioFieldId}-error`} className="sl-error-msg">
                                  <FiAlertCircle aria-hidden="true" />
                                  <span>{getVisibleError('fechaInicio')}</span>
                                </p>
                              )}
                            </div>

                            {/* Cantidad de días */}
                            <div className="sl-field">
                              <label htmlFor={cantidadDiasFieldId} className="sl-label">
                                Cantidad de días
                              </label>
                              <input
                                ref={cantidadDiasRef}
                                id={cantidadDiasFieldId}
                                name="cantidadDias"
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={maxDiasForMotivo}
                                step={1}
                                value={cantidadDias}
                                required
                                disabled={isFormBlocked || isSubmitting}
                                aria-invalid={Boolean(getVisibleError('cantidadDias'))}
                                aria-describedby={
                                  getVisibleError('cantidadDias')
                                    ? `${cantidadDiasFieldId}-error`
                                    : undefined
                                }
                                className={getVisibleError('cantidadDias') ? 'sl-input-invalid' : ''}
                                onChange={(e) => setCantidadDias(e.target.value)}
                                onBlur={() => markTouched('cantidadDias')}
                              />
                              {getVisibleError('cantidadDias') && (
                                <p id={`${cantidadDiasFieldId}-error`} className="sl-error-msg">
                                  <FiAlertCircle aria-hidden="true" />
                                  <span>{getVisibleError('cantidadDias')}</span>
                                </p>
                              )}
                            </div>

                            {/* Fecha Finalización */}
                            <div className="sl-field">
                              <label htmlFor={fechaFinFieldId} className="sl-label">
                                Fecha Finalización
                              </label>
                              <div className="sl-readonly-input-wrap">
                                <input
                                  id={fechaFinFieldId}
                                  name="fechaFinEstim"
                                  type="text"
                                  readOnly
                                  aria-readonly="true"
                                  value={fechaFinEstim ? formatIsoDateDisplay(fechaFinEstim) : '—'}
                                  className="sl-readonly-input"
                                />
                                <FiCalendar className="sl-readonly-icon" aria-hidden="true" />
                              </div>
                            </div>
                          </div>

                          {maxDiasForMotivo && (
                            <span id={`${motivoFieldId}-limit`} className="sl-motivo-limit">
                              <FiInfo aria-hidden="true" />
                              <span>
                                Máximo permitido para este motivo:{' '}
                                <strong>{maxDiasForMotivo} días corridos</strong>.
                              </span>
                            </span>
                          )}

                          {/* Designación activa selector (only shown when docente has multiple active designaciones) */}
                          {designaciones.length > 1 && (
                            <div className="sl-desig-block">
                              {useRadioCardsForDesignaciones ? (
                                <fieldset
                                  className="sl-fieldset"
                                  disabled={isSubmitting || Boolean(conflictMessage)}
                                  aria-describedby={
                                    getVisibleError('designacionId')
                                      ? `${designacionFieldId}-error`
                                      : `${designacionFieldId}-hint`
                                  }
                                >
                                  <legend className="sl-label">
                                    Designación activa <span aria-hidden="true">*</span>
                                  </legend>
                                  <p id={`${designacionFieldId}-hint`} className="sl-hint">
                                    Seleccioná sobre cuál de tus designaciones activas aplicará la
                                    licencia.
                                  </p>

                                  <div className="sl-desig-grid">
                                    {designaciones.map((desig, idx) => {
                                      const valueStr = String(desig.designacionId);
                                      const isSelected = designacionId === valueStr;
                                      const radioId = `${designacionFieldId}-opt-${desig.designacionId}`;
                                      return (
                                        <label
                                          key={desig.designacionId}
                                          htmlFor={radioId}
                                          className={`sl-desig-option ${isSelected ? 'selected' : ''}`}
                                        >
                                          <input
                                            ref={
                                              idx === 0
                                                ? (el) => {
                                                    designacionRef.current = el;
                                                  }
                                                : undefined
                                            }
                                            id={radioId}
                                            type="radio"
                                            name="designacionId"
                                            value={valueStr}
                                            checked={isSelected}
                                            required
                                            aria-invalid={Boolean(getVisibleError('designacionId'))}
                                            onChange={(e) => {
                                              setDesignacionId(e.target.value);
                                              markTouched('designacionId');
                                            }}
                                          />
                                          <div className="sl-desig-option-body">
                                            <div className="sl-desig-option-top">
                                              <span className="sl-desig-title">
                                                {desig.nroCargo != null
                                                  ? `Cargo #${desig.nroCargo}`
                                                  : `Designación #${desig.designacionId}`}
                                              </span>
                                              <span className="sl-badge sl-badge--activo">
                                                {desig.estado}
                                              </span>
                                            </div>
                                            <span className="sl-desig-meta">
                                              {[desig.categoria, desig.dedicacion, desig.caracter]
                                                .filter(Boolean)
                                                .join(' · ') || 'Designación docente'}
                                            </span>
                                            <span className="sl-desig-submeta">
                                              {desig.nroResolucion
                                                ? `Resolución ${desig.nroResolucion}`
                                                : `ID #${desig.designacionId}`}
                                              {desig.fechaInicio &&
                                                ` · Vigencia: ${formatIsoDateDisplay(desig.fechaInicio)}${
                                                  desig.fechaFin
                                                    ? ` al ${formatIsoDateDisplay(desig.fechaFin)}`
                                                    : ''
                                                }`}
                                            </span>
                                          </div>
                                        </label>
                                      );
                                    })}
                                  </div>

                                  {getVisibleError('designacionId') && (
                                    <p id={`${designacionFieldId}-error`} className="sl-error-msg">
                                      <FiAlertCircle aria-hidden="true" />
                                      <span>{getVisibleError('designacionId')}</span>
                                    </p>
                                  )}
                                </fieldset>
                              ) : (
                                <div className="sl-field sl-field--constrained">
                                  <label htmlFor={designacionFieldId} className="sl-label">
                                    Designación activa <span aria-hidden="true">*</span>
                                  </label>
                                  <select
                                    ref={(el) => {
                                      designacionRef.current = el;
                                    }}
                                    id={designacionFieldId}
                                    name="designacionId"
                                    value={designacionId}
                                    required
                                    disabled={isFormBlocked || isSubmitting}
                                    aria-invalid={Boolean(getVisibleError('designacionId'))}
                                    aria-describedby={
                                      getVisibleError('designacionId')
                                        ? `${designacionFieldId}-error`
                                        : undefined
                                    }
                                    className={
                                      getVisibleError('designacionId') ? 'sl-input-invalid' : ''
                                    }
                                    onChange={(e) => {
                                      setDesignacionId(e.target.value);
                                      markTouched('designacionId');
                                    }}
                                    onBlur={() => markTouched('designacionId')}
                                  >
                                    <option value="">Seleccioná una designación...</option>
                                    {designaciones.map((d) => (
                                      <option key={d.designacionId} value={d.designacionId}>
                                        {formatDesignacionLabel(d)}
                                      </option>
                                    ))}
                                  </select>
                                  {getVisibleError('designacionId') && (
                                    <p id={`${designacionFieldId}-error`} className="sl-error-msg">
                                      <FiAlertCircle aria-hidden="true" />
                                      <span>{getVisibleError('designacionId')}</span>
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </section>

                        <hr className="sl-section-divider" />

                        {/* Section 2: Detalles Adicionales */}
                        <section className="sl-form-section">
                          <h2 className="sl-section-title">Detalles Adicionales</h2>

                          <div className="sl-field sl-field--constrained">
                            <div className="sl-label-row">
                              <label htmlFor={observacionesFieldId} className="sl-label">
                                Observaciones o Comentarios
                              </label>
                              <span
                                className={`sl-char-count ${
                                  observaciones.length > MAX_OBSERVACIONES_LENGTH
                                    ? 'over-limit'
                                    : ''
                                }`}
                              >
                                {observaciones.length} / {MAX_OBSERVACIONES_LENGTH}
                              </span>
                            </div>
                            <textarea
                              ref={observacionesRef}
                              id={observacionesFieldId}
                              name="observaciones"
                              rows={3}
                              maxLength={MAX_OBSERVACIONES_LENGTH}
                              placeholder="Ingrese posible comentario detallando la solicitud si es necesario..."
                              value={observaciones}
                              disabled={isFormBlocked || isSubmitting}
                              aria-invalid={Boolean(getVisibleError('observaciones'))}
                              aria-describedby={
                                getVisibleError('observaciones')
                                  ? `${observacionesFieldId}-error`
                                  : undefined
                              }
                              className={
                                getVisibleError('observaciones') ? 'sl-input-invalid' : ''
                              }
                              onChange={(e) => setObservaciones(e.target.value)}
                              onBlur={() => markTouched('observaciones')}
                            />
                            {getVisibleError('observaciones') && (
                              <p id={`${observacionesFieldId}-error`} className="sl-error-msg">
                                <FiAlertCircle aria-hidden="true" />
                                <span>{getVisibleError('observaciones')}</span>
                              </p>
                            )}
                          </div>
                        </section>

                        <hr className="sl-section-divider" />

                        {/* Section 3: Documentación */}
                        <section className="sl-form-section">
                          <h2 className="sl-section-title">Documentación</h2>

                          <div className="sl-field sl-field--constrained">
                            <label htmlFor={archivosFieldId} className="sl-label">
                              Archivos Adjuntos
                            </label>

                            <div
                              className={`sl-dropzone ${isDraggingFiles ? 'dragging' : ''} ${
                                isFormBlocked || isSubmitting ? 'disabled' : ''
                              }`}
                              onDragOver={handleDragOver}
                              onDragLeave={handleDragLeave}
                              onDrop={handleDrop}
                            >
                              <input
                                ref={fileInputRef}
                                id={archivosFieldId}
                                name="archivos"
                                type="file"
                                multiple
                                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                className="sl-visually-hidden"
                                disabled={isFormBlocked || isSubmitting}
                                aria-describedby={`${archivosFieldId}-hint`}
                                onChange={(e) => {
                                  handleFilesSelected(e.target.files);
                                  e.target.value = '';
                                }}
                              />
                              <FiUploadCloud className="sl-dropzone-icon" aria-hidden="true" />
                              <p className="sl-dropzone-text">
                                <button
                                  type="button"
                                  className="sl-dropzone-trigger"
                                  disabled={isFormBlocked || isSubmitting}
                                  onClick={() => fileInputRef.current?.click()}
                                >
                                  Subir un archivo
                                </button>{' '}
                                o arrastrar y soltar
                              </p>
                              <p id={`${archivosFieldId}-hint`} className="sl-dropzone-subtext">
                                PDF, JPG, PNG hasta 10MB
                              </p>
                            </div>

                            {fileErrors.length > 0 && (
                              <div className="sl-file-errors" role="alert">
                                {fileErrors.map((err, idx) => (
                                  <p key={idx} className="sl-error-msg">
                                    <FiAlertCircle aria-hidden="true" />
                                    <span>{err}</span>
                                  </p>
                                ))}
                              </div>
                            )}

                            {archivos.length > 0 && (
                              <ul className="sl-file-list" aria-label="Archivos seleccionados">
                                {archivos.map((file, idx) => {
                                  const isPdf =
                                    file.type === 'application/pdf' ||
                                    file.name.toLowerCase().endsWith('.pdf');
                                  return (
                                    <li
                                      key={`${file.name}-${file.size}-${file.lastModified}`}
                                      className="sl-file-item"
                                    >
                                      <span className="sl-file-icon" aria-hidden="true">
                                        {isPdf ? <FiFileText size={18} /> : <FiImage size={18} />}
                                      </span>
                                      <div className="sl-file-meta">
                                        <span className="sl-file-name">{file.name}</span>
                                        <span className="sl-file-size">
                                          {formatFileSize(file.size)}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        className="sl-file-remove"
                                        disabled={isSubmitting}
                                        aria-label={`Quitar archivo ${file.name}`}
                                        onClick={() => handleRemoveFile(idx)}
                                      >
                                        <FiTrash2 size={16} aria-hidden="true" />
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        </section>

                        {/* Actions */}
                        <div className="sl-actions-row">
                          <button
                            type="button"
                            className="sl-btn sl-btn-secondary"
                            disabled={isSubmitting}
                            onClick={() => onNavigate?.('inicio')}
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            className="sl-btn sl-btn-primary"
                            disabled={isSubmitting || isFormBlocked}
                          >
                            <FiSend aria-hidden="true" />
                            <span>
                              {isSubmitting
                                ? 'Enviando solicitud...'
                                : 'Enviar solicitud de licencia'}
                            </span>
                          </button>
                        </div>
                      </form>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
