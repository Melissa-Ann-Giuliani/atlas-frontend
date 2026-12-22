import { useEffect, useId, useRef, useState } from 'react';
import DatePicker, { registerLocale } from 'react-datepicker';
import { es } from 'date-fns/locale/es';
import 'react-datepicker/dist/react-datepicker.css';
import {
  FiAlertCircle,
  FiCalendar,
  FiCheckCircle,
  FiChevronDown,
  FiChevronLeft,
  FiFileText,
  FiPrinter,
  FiSearch,
  FiTrash2,
  FiUpload,
  FiUser,
  FiX,
} from 'react-icons/fi';
import {
  crearRenuncia,
  fetchDesignacionesActivasDocente,
  formatBytesDisplay,
  formatDateShortEs,
  formatEstadoRenunciaLabel,
  formatLocalDateToIso,
  getEstadoRenunciaVariant,
  MAX_NRO_RESOLUCION_RENUNCIA,
  MAX_OBSERVACIONES_RENUNCIA,
  parseIsoToLocalDate,
  searchDocentesForRenuncia,
  type DocenteDesignacionOption,
  type DocenteSearchOption,
  type MotivoRenuncia,
  type RenunciaDetailDTO,
} from '../../../utils/gestionRenuncias';
import './NuevaRenunciaForm.css';

registerLocale('es', es);

interface NuevaRenunciaFormProps {
  motivos: MotivoRenuncia[];
  onBack: () => void;
  onCreated: (detalle: RenunciaDetailDTO) => void;
  onVerComprobante: (detalle: RenunciaDetailDTO) => void;
  onLogout?: () => void;
}

export default function NuevaRenunciaForm({
  motivos,
  onBack,
  onCreated,
  onVerComprobante,
  onLogout,
}: NuevaRenunciaFormProps) {
  const searchInputId = useId();
  const motivoSelectId = useId();
  const parteSwitchId = useId();
  const nroResolucionId = useId();
  const fechaEfectivaId = useId();
  const observacionesId = useId();
  const archivosInputId = useId();
  const docenteSectionId = useId();
  const designacionSectionId = useId();
  const datosSectionId = useId();

  // Docente search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [suggestions, setSuggestions] = useState<DocenteSearchOption[]>([]);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [isSearchingDocentes, setIsSearchingDocentes] = useState<boolean>(false);
  const [selectedDocente, setSelectedDocente] = useState<DocenteSearchOption | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Active designaciones of selected docente
  const [designaciones, setDesignaciones] = useState<DocenteDesignacionOption[]>([]);
  const [isLoadingDesignaciones, setIsLoadingDesignaciones] = useState<boolean>(false);
  const [designacionesError, setDesignacionesError] = useState<string | null>(null);
  const [selectedDesignacionId, setSelectedDesignacionId] = useState<number | null>(null);

  // Form fields
  const [motivoId, setMotivoId] = useState<string>('');
  const [esParteNovedades, setEsParteNovedades] = useState<boolean>(false);
  const [nroResolucion, setNroResolucion] = useState<string>('');
  const [fechaEfectiva, setFechaEfectiva] = useState<string>('');
  const [observaciones, setObservaciones] = useState<string>('');
  const [archivos, setArchivos] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Submit & confirmation state
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdRenuncia, setCreatedRenuncia] = useState<RenunciaDetailDTO | null>(null);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounced search for active docentes
  useEffect(() => {
    if (selectedDocente) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingDocentes(true);
      try {
        const results = await searchDocentesForRenuncia(
          trimmed,
          true,
          controller.signal,
          onLogout
        );
        if (!controller.signal.aborted) {
          setSuggestions(results);
          setShowSuggestions(true);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingDocentes(false);
        }
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, selectedDocente, onLogout]);

  const selectedDocenteId = selectedDocente?.id ?? null;

  // Fetch active designaciones when docente is selected
  useEffect(() => {
    if (selectedDocenteId === null) {
      return;
    }

    const controller = new AbortController();

    const loadDesignaciones = async () => {
      try {
        const res = await fetchDesignacionesActivasDocente(
          selectedDocenteId,
          controller.signal,
          onLogout
        );
        if (controller.signal.aborted) return;

        setSelectedDocente((prev) => {
          if (!prev || prev.id !== selectedDocenteId) return prev;
          return {
            ...prev,
            legajo: prev.legajo ?? res.legajo,
            dni: prev.dni ?? res.dni,
            unidadNombre: prev.unidadNombre ?? res.unidadNombre,
            estado: res.estadoDocente ?? prev.estado,
          };
        });

        setDesignaciones(res.designacionesActivas);
        if (res.designacionesActivas.length === 1) {
          setSelectedDesignacionId(res.designacionesActivas[0].designacionId);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setDesignacionesError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las designaciones activas del docente.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingDesignaciones(false);
        }
      }
    };

    void loadDesignaciones();

    return () => controller.abort();
  }, [selectedDocenteId, onLogout]);

  const handleSelectDocente = (doc: DocenteSearchOption) => {
    setSelectedDocente(doc);
    setSearchQuery('');
    setSuggestions([]);
    setShowSuggestions(false);
    setDesignaciones([]);
    setSelectedDesignacionId(null);
    setDesignacionesError(null);
    setIsLoadingDesignaciones(true);
    setSubmitError(null);
  };

  const handleClearDocente = () => {
    setSelectedDocente(null);
    setDesignaciones([]);
    setSelectedDesignacionId(null);
    setDesignacionesError(null);
    setSubmitError(null);
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = e.target.files ? Array.from(e.target.files) : [];
    if (incoming.length === 0) return;
    setArchivos((prev) => {
      const existingKeys = new Set(prev.map((f) => `${f.name}-${f.size}-${f.lastModified}`));
      const uniqueNew = incoming.filter(
        (f) => !existingKeys.has(`${f.name}-${f.size}-${f.lastModified}`)
      );
      return [...prev, ...uniqueNew];
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveFile = (index: number) => {
    setArchivos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleResetForm = () => {
    setSelectedDocente(null);
    setSearchQuery('');
    setSuggestions([]);
    setDesignaciones([]);
    setSelectedDesignacionId(null);
    setDesignacionesError(null);
    setMotivoId('');
    setEsParteNovedades(false);
    setNroResolucion('');
    setFechaEfectiva('');
    setObservaciones('');
    setArchivos([]);
    setSubmitError(null);
    setCreatedRenuncia(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!selectedDocente) {
      setSubmitError('Debés buscar y seleccionar un docente en estado Activo.');
      return;
    }
    if (!selectedDesignacionId) {
      setSubmitError('Debés seleccionar una designación activa para renunciar.');
      return;
    }
    if (!motivoId) {
      setSubmitError('Debés seleccionar un motivo de renuncia.');
      return;
    }
    const trimmedNro = nroResolucion.trim();
    if (!trimmedNro) {
      setSubmitError(
        esParteNovedades
          ? 'El N° de Parte de Novedades es obligatorio.'
          : 'El N° de Resolución es obligatorio.'
      );
      return;
    }
    if (trimmedNro.length > MAX_NRO_RESOLUCION_RENUNCIA) {
      setSubmitError(
        `El número ingresado no puede superar los ${MAX_NRO_RESOLUCION_RENUNCIA} caracteres.`
      );
      return;
    }
    if (!fechaEfectiva) {
      setSubmitError('La fecha efectiva de renuncia es obligatoria.');
      return;
    }
    if (observaciones.length > MAX_OBSERVACIONES_RENUNCIA) {
      setSubmitError(
        `Las observaciones no pueden superar los ${MAX_OBSERVACIONES_RENUNCIA} caracteres.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await crearRenuncia(
        {
          docenteId: selectedDocente.id,
          designacionId: selectedDesignacionId,
          motivoId: Number(motivoId),
          fechaEfectiva,
          nroResolucion: trimmedNro,
          esParteNovedades,
          observaciones: observaciones.trim() || undefined,
        },
        archivos,
        onLogout
      );
      setCreatedRenuncia(created);
      onCreated(created);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'No se pudo registrar la renuncia.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Confirmation view after 201 Created
  if (createdRenuncia) {
    const estadoVariant = getEstadoRenunciaVariant(createdRenuncia.estado);
    return (
      <div className="nr-container">
        <div className="nr-top-nav">
          <button type="button" className="nr-back-btn" onClick={onBack}>
            <FiChevronLeft size={18} aria-hidden="true" />
            <span>Volver al listado de renuncias</span>
          </button>
        </div>

        <section className="nr-card nr-success-card" role="status" aria-live="polite">
          <div className="nr-success-header">
            <FiCheckCircle size={32} className="nr-success-icon" aria-hidden="true" />
            <div>
              <h2 className="nr-success-title">Renuncia registrada correctamente</h2>
              <p className="nr-success-subtitle">
                Trámite #{createdRenuncia.renunciaId} ·{' '}
                {createdRenuncia.estado === 'PARTE_NOVEDADES'
                  ? `Parte de Novedades N° ${createdRenuncia.nroResolucion}`
                  : `Resolución N° ${createdRenuncia.nroResolucion}`}
              </p>
            </div>
            <span className={`nr-estado-badge nr-estado-badge--${estadoVariant}`}>
              {formatEstadoRenunciaLabel(createdRenuncia.estado)}
            </span>
          </div>

          <div className="nr-success-summary">
            <div>
              <span className="nr-summary-label">Docente</span>
              <strong>{createdRenuncia.docenteNombreCompleto}</strong>
              {createdRenuncia.docenteLegajo != null && (
                <span className="nr-summary-sub">Legajo {createdRenuncia.docenteLegajo}</span>
              )}
            </div>
            <div>
              <span className="nr-summary-label">Motivo</span>
              <strong>{createdRenuncia.motivoNombre}</strong>
            </div>
            <div>
              <span className="nr-summary-label">Fecha Efectiva</span>
              <strong>{formatDateShortEs(createdRenuncia.fechaEfectiva)}</strong>
            </div>
            <div>
              <span className="nr-summary-label">Unidad Académica</span>
              <strong>{createdRenuncia.unidadNombre || 'Sin especificar'}</strong>
            </div>
          </div>

          <div className="nr-success-actions">
            <button
              type="button"
              className="nr-btn-primary"
              onClick={() => onVerComprobante(createdRenuncia)}
            >
              <FiPrinter size={16} aria-hidden="true" />
              <span>Ver / Imprimir documentación</span>
            </button>
            <button
              type="button"
              className="nr-btn-secondary"
              onClick={handleResetForm}
            >
              Registrar otra renuncia
            </button>
            <button type="button" className="nr-btn-ghost" onClick={onBack}>
              Volver al listado
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="nr-container">
      <div className="nr-top-nav">
        <button type="button" className="nr-back-btn" onClick={onBack}>
          <FiChevronLeft size={18} aria-hidden="true" />
          <span>Volver al listado de renuncias</span>
        </button>
      </div>

      <section className="nr-card">
        <header className="nr-header">
          <div>
            <h1 className="nr-title">Registrar Nueva Renuncia Docente</h1>
            <p className="nr-subtitle">
              Seleccioná un docente activo, la designación a renunciar y completá la documentación
              administrativa correspondiente.
            </p>
          </div>
        </header>

        {submitError && (
          <div className="nr-alert nr-alert--error" role="alert">
            <FiAlertCircle size={18} aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <form className="nr-form" onSubmit={handleSubmit} noValidate>
          <div className={`nr-top-sections ${selectedDocente ? 'nr-top-sections--split' : ''}`}>
            {/* 1. Docente selector */}
            <section className="nr-section nr-section--top" aria-labelledby={docenteSectionId}>
            <h2 id={docenteSectionId} className="nr-section-title">
              1. Docente en estado Activo
            </h2>

            {!selectedDocente ? (
              <div className="nr-search-wrapper" ref={searchBoxRef}>
                <label htmlFor={searchInputId} className="nr-label">
                  Buscar docente por apellido, nombre, legajo o DNI{' '}
                  <span className="nr-req">*</span>
                </label>
                <div className="nr-search-input-box">
                  <FiSearch className="nr-search-icon" size={16} aria-hidden="true" />
                  <input
                    id={searchInputId}
                    type="text"
                    className="nr-input nr-input--search"
                    value={searchQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      if (val.trim().length < 2) {
                        setSuggestions([]);
                        setShowSuggestions(false);
                      }
                    }}
                    onFocus={() => {
                      if (suggestions.length > 0) setShowSuggestions(true);
                    }}
                    placeholder="Escribí al menos 2 caracteres..."
                    autoComplete="off"
                    disabled={isSubmitting}
                  />
                  {isSearchingDocentes && (
                    <span className="nr-search-status">Buscando...</span>
                  )}
                </div>

                {showSuggestions && (
                  <div className="nr-suggestions-dropdown" role="listbox">
                    {suggestions.length > 0 ? (
                      suggestions.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          className="nr-suggestion-item"
                          onClick={() => handleSelectDocente(doc)}
                        >
                          <div className="nr-suggestion-main">
                            <strong>{doc.nombreCompleto}</strong>
                            <span className="nr-suggestion-estado">{doc.estado}</span>
                          </div>
                          <div className="nr-suggestion-meta">
                            {doc.legajo != null && <span>Legajo: {doc.legajo}</span>}
                            {doc.dni != null && <span>DNI: {doc.dni}</span>}
                            {doc.unidadNombre && <span>{doc.unidadNombre}</span>}
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="nr-suggestion-empty">
                        No se encontraron docentes activos que coincidan con “{searchQuery}”.
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="nr-selected-docente">
                <div className="nr-selected-docente-info">
                  <div className="nr-selected-docente-avatar" aria-hidden="true">
                    <FiUser size={18} />
                  </div>
                  <div>
                    <div className="nr-selected-docente-name">
                      <strong>{selectedDocente.nombreCompleto}</strong>
                      <span className="nr-docente-estado-pill">{selectedDocente.estado}</span>
                    </div>
                    <div className="nr-selected-docente-meta">
                      {selectedDocente.legajo != null && (
                        <span>Legajo: {selectedDocente.legajo}</span>
                      )}
                      {selectedDocente.dni != null && <span>DNI: {selectedDocente.dni}</span>}
                      {selectedDocente.unidadNombre && (
                        <span>Unidad: {selectedDocente.unidadNombre}</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="nr-btn-change-docente"
                  onClick={handleClearDocente}
                  disabled={isSubmitting}
                >
                  <FiX size={15} aria-hidden="true" />
                  <span>Cambiar docente</span>
                </button>
              </div>
            )}
          </section>

          {/* 2. Designaciones activas */}
          {selectedDocente && (
            <section className="nr-section nr-section--top" aria-labelledby={designacionSectionId}>
              <h2 id={designacionSectionId} className="nr-section-title">
                2. Designación activa a renunciar
              </h2>

              {isLoadingDesignaciones && (
                <p className="nr-loading-text">Cargando designaciones activas del docente...</p>
              )}

              {!isLoadingDesignaciones && designacionesError && (
                <div className="nr-alert nr-alert--error" role="alert">
                  <FiAlertCircle size={17} aria-hidden="true" />
                  <span>{designacionesError}</span>
                </div>
              )}

              {!isLoadingDesignaciones && !designacionesError && designaciones.length === 0 && (
                <div className="nr-alert nr-alert--warn" role="status">
                  <FiAlertCircle size={17} aria-hidden="true" />
                  <span>
                    El docente seleccionado no posee designaciones activas disponibles para
                    renunciar.
                  </span>
                </div>
              )}

              {!isLoadingDesignaciones && designaciones.length > 0 && (
                <div className="nr-designaciones-grid" role="radiogroup" aria-label="Designaciones activas">
                  {designaciones.map((des) => {
                    const isSelected = selectedDesignacionId === des.designacionId;
                    return (
                      <label
                        key={des.designacionId}
                        className={`nr-designacion-option ${isSelected ? 'selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name="designacionId"
                          value={des.designacionId}
                          checked={isSelected}
                          onChange={() => setSelectedDesignacionId(des.designacionId)}
                          disabled={isSubmitting}
                        />
                        <div className="nr-designacion-option-body">
                          <div className="nr-designacion-option-top">
                            <strong>
                              {des.nroCargo != null
                                ? `Cargo #${des.nroCargo}`
                                : `Designación #${des.designacionId}`}
                            </strong>
                            {des.nroResolucion != null && (
                              <span className="nr-designacion-res">
                                Res. {des.nroResolucion}
                              </span>
                            )}
                          </div>
                          <div className="nr-designacion-option-details">
                            {[des.categoria, des.dedicacion, des.caracter]
                              .filter(Boolean)
                              .join(' · ') || 'Cargo docente'}
                          </div>
                          {(des.fechaInicio || des.fechaFin) && (
                            <div className="nr-designacion-option-dates">
                              Vigencia: {formatDateShortEs(des.fechaInicio)} al{' '}
                              {formatDateShortEs(des.fechaFin)}
                            </div>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          </div>

          {/* 3. Datos de la renuncia */}
          <section className="nr-section" aria-labelledby={datosSectionId}>
            <h2 id={datosSectionId} className="nr-section-title">
              3. Datos de la Renuncia
            </h2>

            <div className="nr-switch-card">
              <label htmlFor={parteSwitchId} className="nr-switch-label">
                <input
                  id={parteSwitchId}
                  type="checkbox"
                  className="nr-switch-checkbox"
                  checked={esParteNovedades}
                  onChange={(e) => setEsParteNovedades(e.target.checked)}
                  disabled={isSubmitting}
                />
                <span className="nr-switch-track" aria-hidden="true">
                  <span className="nr-switch-thumb" />
                </span>
                <span className="nr-switch-text">
                  <strong>Registrar como Parte de Novedades</strong>
                  <small>
                    Registra el trámite en estado pendiente de resolución sin aplicar la baja hasta
                    cargar el N° de Resolución definitivo.
                  </small>
                </span>
              </label>
            </div>

            <div className="nr-grid-3">
              <div className="nr-field">
                <label htmlFor={motivoSelectId} className="nr-label">
                  Motivo <span className="nr-req">*</span>
                </label>
                <div className="nr-select-wrapper">
                  <select
                    id={motivoSelectId}
                    className="nr-select"
                    value={motivoId}
                    onChange={(e) => setMotivoId(e.target.value)}
                    disabled={isSubmitting}
                    required
                  >
                    <option value="">Seleccione</option>
                    {motivos.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre}
                      </option>
                    ))}
                  </select>
                  <FiChevronDown className="nr-select-caret" size={16} aria-hidden="true" />
                </div>
              </div>

              <div className="nr-field">
                <div className="nr-label-row">
                  <label htmlFor={nroResolucionId} className="nr-label">
                    {esParteNovedades ? 'N° Parte de Novedades' : 'N° Resolución'}{' '}
                    <span className="nr-req">*</span>
                  </label>
                  <span className="nr-counter">
                    {nroResolucion.length}/{MAX_NRO_RESOLUCION_RENUNCIA}
                  </span>
                </div>
                <input
                  id={nroResolucionId}
                  type="text"
                  className="nr-input"
                  value={nroResolucion}
                  maxLength={MAX_NRO_RESOLUCION_RENUNCIA}
                  onChange={(e) => setNroResolucion(e.target.value)}
                  placeholder={esParteNovedades ? 'Ej: PN-042/2026' : 'Ingrese valor'}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="nr-field">
                <label htmlFor={fechaEfectivaId} className="nr-label">
                  Fecha de Renuncia <span className="nr-req">*</span>
                </label>
                <div className="nr-datepicker-wrap">
                  <DatePicker
                    id={fechaEfectivaId}
                    selected={parseIsoToLocalDate(fechaEfectiva)}
                    onChange={(date: Date | null) => setFechaEfectiva(formatLocalDateToIso(date))}
                    dateFormat="dd/MM/yyyy"
                    locale="es"
                    placeholderText="dd/mm/aaaa"
                    autoComplete="off"
                    className="nr-input nr-input--date"
                    wrapperClassName="nr-datepicker-fullwidth"
                    disabled={isSubmitting}
                    required
                  />
                  <FiCalendar className="nr-datepicker-icon" size={16} aria-hidden="true" />
                </div>
              </div>
            </div>

            <div className="nr-bottom-fields">
              <div className="nr-field">
                <div className="nr-label-row">
                  <label htmlFor={observacionesId} className="nr-label">
                    Observaciones o Comentarios
                  </label>
                  <span className="nr-counter">
                    {observaciones.length}/{MAX_OBSERVACIONES_RENUNCIA}
                  </span>
                </div>
                <textarea
                  id={observacionesId}
                  className="nr-textarea"
                  rows={4}
                  maxLength={MAX_OBSERVACIONES_RENUNCIA}
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Detalle adicional o aclaraciones administrativas (opcional, máx. 500 caracteres)..."
                  disabled={isSubmitting}
                />
              </div>

              {/* Archivos adjuntos */}
              <div className="nr-field">
                <div className="nr-label-row">
                  <label htmlFor={archivosInputId} className="nr-label">
                    Adjuntar Archivos
                  </label>
                  <button
                    type="button"
                    className="nr-upload-trigger"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSubmitting}
                  >
                    <FiUpload size={14} aria-hidden="true" />
                    <span>Agregar archivos</span>
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  id={archivosInputId}
                  type="file"
                  multiple
                  className="nr-file-input-hidden"
                  onChange={handleFilesSelected}
                  disabled={isSubmitting}
                />
                <div className="nr-files-box">
                  {archivos.length > 0 ? (
                    <ul className="nr-files-list">
                      {archivos.map((file, idx) => (
                        <li key={`${file.name}-${file.size}-${idx}`} className="nr-file-item">
                          <div className="nr-file-info">
                            <FiFileText size={15} className="nr-file-icon" aria-hidden="true" />
                            <span className="nr-file-name">{file.name}</span>
                            <span className="nr-file-size">({formatBytesDisplay(file.size)})</span>
                          </div>
                          <button
                            type="button"
                            className="nr-file-remove"
                            onClick={() => handleRemoveFile(idx)}
                            disabled={isSubmitting}
                            aria-label={`Quitar ${file.name}`}
                          >
                            <FiTrash2 size={14} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <button
                      type="button"
                      className="nr-files-empty-btn"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isSubmitting}
                    >
                      <FiUpload size={16} aria-hidden="true" />
                      <span>
                        Hacé clic para adjuntar nota de renuncia firmada, resolución escaneada o
                        respaldos (opcional).
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          <footer className="nr-footer">
            <div className="nr-footer-left">
              <button
                type="button"
                className="nr-btn-danger"
                onClick={handleResetForm}
                disabled={
                  isSubmitting ||
                  (!selectedDocente &&
                    !motivoId &&
                    !nroResolucion &&
                    !fechaEfectiva &&
                    !observaciones &&
                    archivos.length === 0)
                }
              >
                <FiTrash2 size={15} aria-hidden="true" />
                <span>Limpiar</span>
              </button>
              <button
                type="button"
                className="nr-btn-secondary"
                onClick={onBack}
                disabled={isSubmitting}
              >
                Cancelar
              </button>
            </div>
            <button
              type="submit"
              className="nr-btn-primary"
              disabled={
                isSubmitting ||
                !selectedDocente ||
                !selectedDesignacionId ||
                !motivoId ||
                !nroResolucion.trim() ||
                !fechaEfectiva
              }
            >
              <FiFileText size={16} aria-hidden="true" />
              <span>
                {isSubmitting
                  ? 'Registrando...'
                  : esParteNovedades
                    ? 'Registrar Parte de Novedades'
                    : 'Registrar Renuncia'}
              </span>
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
