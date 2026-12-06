import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FiUploadCloud,
  FiDownload,
  FiFile,
  FiX,
  FiCheckCircle,
  FiAlertTriangle,
  FiAlertCircle,
  FiLoader,
  FiShield,
  FiRefreshCw,
} from 'react-icons/fi';
import {
  downloadImportTemplate,
  importUsuariosExcel,
  validateImportFile,
  formatFileSize,
  type ImportTemplateFormat,
  type ImportUsuariosOutcome,
  type UsuarioImportResultDTO,
} from '../utils/importUsuarios';
import { canImportUsers, isUnitAdmin } from '../utils/auth';
import './ImportarUsuariosModal.css';

export interface ImportarUsuariosModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnauthorized?: () => void;
  onImportSuccess?: (result: UsuarioImportResultDTO) => void;
}

export default function ImportarUsuariosModal({
  isOpen,
  onClose,
  onUnauthorized,
  onImportSuccess,
}: ImportarUsuariosModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [downloadingFormat, setDownloadingFormat] = useState<ImportTemplateFormat | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [clientFileError, setClientFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [processingMode, setProcessingMode] = useState<'import' | 'validate' | null>(null);
  const [outcome, setOutcome] = useState<ImportUsuariosOutcome | null>(null);

  const userCanImport = canImportUsers();
  const userIsUnitAdmin = isUnitAdmin();
  const isProcessing = processingMode !== null;

  const resetState = useCallback(() => {
    setTemplateError(null);
    setSelectedFile(null);
    setClientFileError(null);
    setIsDragging(false);
    setOutcome(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && userCanImport) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
      resetState();
    }
  }, [isOpen, userCanImport, resetState]);

  const handleRequestClose = useCallback(() => {
    if (isProcessing) return;
    resetState();
    onClose();
  }, [isProcessing, resetState, onClose]);

  const handleDialogCancel = (event: React.SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    handleRequestClose();
  };

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      handleRequestClose();
    }
  };

  const handleDownloadTemplate = async (format: ImportTemplateFormat) => {
    if (downloadingFormat) return;
    setDownloadingFormat(format);
    setTemplateError(null);

    try {
      await downloadImportTemplate(format, onUnauthorized);
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo descargar la plantilla Excel.';
      setTemplateError(message);
    } finally {
      setDownloadingFormat(null);
    }
  };

  const applySelectedFile = (file: File | null) => {
    setOutcome(null);
    setClientFileError(null);

    if (!file) {
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    const validationError = validateImportFile(file);
    if (validationError) {
      setSelectedFile(null);
      setClientFileError(validationError);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    setSelectedFile(file);
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    applySelectedFile(file);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isProcessing) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isProcessing) return;

    const file = event.dataTransfer.files?.[0] ?? null;
    applySelectedFile(file);
  };

  const openFilePicker = () => {
    if (isProcessing) return;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleProcessFile = async (soloValidar: boolean) => {
    if (!selectedFile || isProcessing) return;

    setProcessingMode(soloValidar ? 'validate' : 'import');
    setOutcome(null);
    setClientFileError(null);

    try {
      const result = await importUsuariosExcel(selectedFile, soloValidar, onUnauthorized);
      setOutcome(result);

      if (result.kind === 'success' && result.status === 201 && !result.data.soloValidacion) {
        if (onImportSuccess) {
          onImportSuccess(result.data);
        }
      }
    } finally {
      setProcessingMode(null);
    }
  };

  if (!userCanImport) {
    return null;
  }

  const isCompletedImport =
    outcome?.kind === 'success' && !outcome.data.soloValidacion;
  const isValidationPreviewSuccess =
    outcome?.kind === 'success' && outcome.data.soloValidacion;

  const roleBreakdownEntries =
    outcome?.kind === 'success'
      ? Object.entries(outcome.data.creadosPorRol || {})
      : [];

  return (
    <dialog
      ref={dialogRef}
      className="import-modal-dialog"
      aria-labelledby="import-modal-title"
      aria-modal="true"
      onCancel={handleDialogCancel}
      onClick={handleBackdropClick}
    >
      <div className="import-modal-panel">
        {/* Header */}
        <div className="import-modal-header">
          <div className="import-modal-header-text">
            <h2 id="import-modal-title" className="import-modal-title">
              Importar Usuarios desde Excel
            </h2>
            <p className="import-modal-subtitle">
              {userIsUnitAdmin
                ? 'Como Administrador de Unidad, podés importar usuarios con rol Docente.'
                : 'Cargá múltiples usuarios de forma atómica utilizando la plantilla oficial.'}
            </p>
          </div>
          <button
            type="button"
            className="import-modal-close-btn"
            onClick={handleRequestClose}
            disabled={isProcessing}
            aria-label="Cerrar modal de importación"
          >
            <FiX size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="import-modal-body">
          {/* Paso 1: Descargar plantilla */}
          <section className="import-step-card" aria-labelledby="import-step-1-title">
            <div className="import-step-header">
              <span className="import-step-badge" aria-hidden="true">1</span>
              <div>
                <h3 id="import-step-1-title" className="import-step-title">
                  Descargar plantilla
                </h3>
                <p className="import-step-desc">
                  Descargá la plantilla Excel adaptada a tu rol y completá los datos requeridos.
                  {userIsUnitAdmin && ' Incluye las hojas Instrucciones y Docentes.'}
                </p>
              </div>
            </div>

            <div className="import-info-note">
              <FiShield size={16} className="import-info-note-icon" aria-hidden="true" />
              <span>
                El sistema genera contraseñas provisorias y envía correos de bienvenida
                automáticamente a cada usuario creado.
              </span>
            </div>

            <div className="import-template-actions">
              <button
                type="button"
                className="import-btn-secondary"
                onClick={() => handleDownloadTemplate('xlsx')}
                disabled={downloadingFormat !== null || isProcessing}
              >
                {downloadingFormat === 'xlsx' ? (
                  <>
                    <FiLoader className="import-spin-icon" size={16} aria-hidden="true" />
                    <span>Descargando .xlsx...</span>
                  </>
                ) : (
                  <>
                    <FiDownload size={16} aria-hidden="true" />
                    <span>Descargar plantilla (.xlsx)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                className="import-btn-link"
                onClick={() => handleDownloadTemplate('xls')}
                disabled={downloadingFormat !== null || isProcessing}
              >
                {downloadingFormat === 'xls' ? (
                  <>
                    <FiLoader className="import-spin-icon" size={14} aria-hidden="true" />
                    <span>Descargando .xls...</span>
                  </>
                ) : (
                  <span>Descargar formato .xls</span>
                )}
              </button>
            </div>

            {templateError && (
              <div className="import-alert import-alert-error" role="alert">
                <FiAlertCircle size={16} className="import-alert-icon" aria-hidden="true" />
                <span>{templateError}</span>
              </div>
            )}
          </section>

          {/* Paso 2: Subir archivo */}
          <section className="import-step-card" aria-labelledby="import-step-2-title">
            <div className="import-step-header">
              <span className="import-step-badge" aria-hidden="true">2</span>
              <div>
                <h3 id="import-step-2-title" className="import-step-title">
                  Subir archivo Excel
                </h3>
                <p className="import-step-desc">
                  Seleccioná o arrastrá tu archivo completado (formatos <strong>.xlsx</strong> o{' '}
                  <strong>.xls</strong>, máximo 10 MB).
                </p>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              className="import-file-input-hidden"
              onChange={handleFileInputChange}
              disabled={isProcessing}
              aria-label="Seleccionar archivo Excel de usuarios"
            />

            {!selectedFile ? (
              <div
                className={`import-dropzone ${isDragging ? 'dragging' : ''} ${
                  isProcessing ? 'disabled' : ''
                }`}
                role="button"
                tabIndex={isProcessing ? -1 : 0}
                onClick={openFilePicker}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openFilePicker();
                  }
                }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <FiUploadCloud size={32} className="import-dropzone-icon" aria-hidden="true" />
                <p className="import-dropzone-text">
                  <strong>Hacé clic para elegir un archivo</strong> o arrastralo aquí
                </p>
                <span className="import-dropzone-hint">Excel .xlsx o .xls · Hasta 10 MB</span>
              </div>
            ) : (
              <div
                className={`import-selected-file-card ${isDragging ? 'dragging' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <div className="import-file-meta">
                  <FiFile size={22} className="import-file-icon" aria-hidden="true" />
                  <div className="import-file-details">
                    <span className="import-file-name" title={selectedFile.name}>
                      {selectedFile.name}
                    </span>
                    <span className="import-file-size">{formatFileSize(selectedFile.size)}</span>
                  </div>
                </div>
                <div className="import-file-actions">
                  <button
                    type="button"
                    className="import-btn-ghost"
                    onClick={openFilePicker}
                    disabled={isProcessing}
                  >
                    Cambiar archivo
                  </button>
                  <button
                    type="button"
                    className="import-file-remove-btn"
                    onClick={() => applySelectedFile(null)}
                    disabled={isProcessing}
                    aria-label="Quitar archivo seleccionado"
                    title="Quitar archivo"
                  >
                    <FiX size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {clientFileError && (
              <div className="import-alert import-alert-error" role="alert">
                <FiAlertCircle size={16} className="import-alert-icon" aria-hidden="true" />
                <span>{clientFileError}</span>
              </div>
            )}
          </section>

          {/* Paso 3: Resultado del procesamiento */}
          {(isProcessing || outcome) && (
            <section className="import-step-card import-result-section" aria-live="polite">
              <div className="import-step-header">
                <span className="import-step-badge" aria-hidden="true">3</span>
                <div>
                  <h3 className="import-step-title">Resultado</h3>
                </div>
              </div>

              {isProcessing && (
                <div className="import-loading-box">
                  <FiLoader className="import-spin-icon" size={24} aria-hidden="true" />
                  <div>
                    <p className="import-loading-title">
                      {processingMode === 'validate'
                        ? 'Validando archivo Excel...'
                        : 'Importando usuarios...'}
                    </p>
                    <p className="import-loading-subtitle">
                      Los archivos grandes pueden demorar unos segundos. Por favor, no cierres esta
                      ventana.
                    </p>
                  </div>
                </div>
              )}

              {/* Resultado exitoso (201 Created o 200 OK soloValidar) */}
              {outcome?.kind === 'success' && (
                <div className="import-success-panel">
                  <div className="import-success-header">
                    <FiCheckCircle size={22} className="import-success-icon" aria-hidden="true" />
                    <div>
                      <h4 className="import-success-title">
                        {isValidationPreviewSuccess
                          ? 'Validación exitosa (sin cambios en el sistema)'
                          : 'Importación completada exitosamente'}
                      </h4>
                      <p className="import-success-message">
                        {outcome.data.mensaje ||
                          (isValidationPreviewSuccess
                            ? `Se validaron ${outcome.data.totalProcesados} registros sin errores.`
                            : `Se importaron ${outcome.data.totalCreados} usuarios.`)}
                      </p>
                    </div>
                  </div>

                  <div className="import-summary-stats">
                    <div className="import-stat-box">
                      <span className="import-stat-label">Registros procesados</span>
                      <span className="import-stat-value">{outcome.data.totalProcesados}</span>
                    </div>
                    {!isValidationPreviewSuccess && (
                      <div className="import-stat-box import-stat-box-highlight">
                        <span className="import-stat-label">Usuarios creados</span>
                        <span className="import-stat-value">{outcome.data.totalCreados}</span>
                      </div>
                    )}
                  </div>

                  {roleBreakdownEntries.length > 0 && (
                    <div className="import-role-breakdown">
                      <span className="import-breakdown-title">
                        {isValidationPreviewSuccess ? 'Desglose por rol a crear:' : 'Desglose por rol:'}
                      </span>
                      <div className="import-role-chips">
                        {roleBreakdownEntries.map(([rolName, count]) => (
                          <div key={rolName} className="import-role-chip">
                            <span className="import-role-chip-name">{rolName}</span>
                            <span className="import-role-chip-count">{count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {outcome.data.advertencias.length > 0 && (
                    <div className="import-warnings-box" role="status">
                      <div className="import-warnings-header">
                        <FiAlertTriangle size={17} aria-hidden="true" />
                        <span>
                          Advertencias ({outcome.data.advertencias.length})
                        </span>
                      </div>
                      <ul className="import-warnings-list">
                        {outcome.data.advertencias.map((adv, idx) => (
                          <li key={idx}>{adv}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {isValidationPreviewSuccess && (
                    <div className="import-preview-cta">
                      <button
                        type="button"
                        className="import-btn-primary"
                        onClick={() => handleProcessFile(false)}
                        disabled={isProcessing}
                      >
                        <FiUploadCloud size={16} aria-hidden="true" />
                        <span>Confirmar e importar ahora</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Errores de validación de datos (400 con errores[]) */}
              {outcome?.kind === 'validation_errors' && (
                <div className="import-validation-panel">
                  <div className="import-alert import-alert-error" role="alert">
                    <FiAlertCircle size={18} className="import-alert-icon" aria-hidden="true" />
                    <div className="import-alert-content">
                      <strong>No se importó ningún usuario.</strong>{' '}
                      <span>
                        {outcome.data.mensaje ||
                          `Se encontraron ${outcome.data.errores.length} errores de validación. Corregí el Excel y volvé a subirlo.`}
                      </span>
                    </div>
                  </div>

                  <div className="import-errors-meta">
                    <span>
                      Errores encontrados: <strong>{outcome.data.errores.length}</strong>
                    </span>
                    <button
                      type="button"
                      className="import-btn-ghost import-retry-file-btn"
                      onClick={openFilePicker}
                      disabled={isProcessing}
                    >
                      <FiRefreshCw size={14} aria-hidden="true" />
                      <span>Subir archivo corregido</span>
                    </button>
                  </div>

                  <div className="import-errors-table-wrapper">
                    <table className="import-errors-table">
                      <thead>
                        <tr>
                          <th>Hoja</th>
                          <th>Fila</th>
                          <th>Campo</th>
                          <th>Valor</th>
                          <th>Error</th>
                        </tr>
                      </thead>
                      <tbody>
                        {outcome.data.errores.map((errItem, idx) => (
                          <tr key={`${errItem.hoja}-${errItem.fila}-${errItem.campo}-${idx}`}>
                            <td>{errItem.hoja || '-'}</td>
                            <td className="import-col-fila">{errItem.fila ?? '-'}</td>
                            <td>{errItem.campo || '-'}</td>
                            <td className="import-col-valor">
                              {errItem.valor !== null &&
                              errItem.valor !== undefined &&
                              String(errItem.valor).trim() !== ''
                                ? String(errItem.valor)
                                : '-'}
                            </td>
                            <td className="import-col-mensaje">{errItem.mensaje}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Error a nivel archivo (400 {message}), 403 Forbidden u otro error */}
              {outcome?.kind === 'error' && (
                <div className="import-alert import-alert-error" role="alert">
                  <FiAlertCircle size={18} className="import-alert-icon" aria-hidden="true" />
                  <div className="import-alert-content">
                    <span>{outcome.message}</span>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Footer Actions */}
        <div className="import-modal-footer">
          <button
            type="button"
            className="import-btn-cancel"
            onClick={handleRequestClose}
            disabled={isProcessing}
          >
            {isCompletedImport ? 'Cerrar' : 'Cancelar'}
          </button>

          <div className="import-modal-footer-right">
            {isCompletedImport ? (
              <button
                type="button"
                className="import-btn-secondary"
                onClick={openFilePicker}
                disabled={isProcessing}
              >
                <FiUploadCloud size={16} aria-hidden="true" />
                <span>Importar otro archivo</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="import-btn-secondary"
                  onClick={() => handleProcessFile(true)}
                  disabled={!selectedFile || isProcessing}
                >
                  {processingMode === 'validate' ? (
                    <>
                      <FiLoader className="import-spin-icon" size={15} aria-hidden="true" />
                      <span>Validando...</span>
                    </>
                  ) : (
                    <span>Validar archivo</span>
                  )}
                </button>

                <button
                  type="button"
                  className="import-btn-primary"
                  onClick={() => handleProcessFile(false)}
                  disabled={!selectedFile || isProcessing}
                >
                  {processingMode === 'import' ? (
                    <>
                      <FiLoader className="import-spin-icon" size={15} aria-hidden="true" />
                      <span>Importando...</span>
                    </>
                  ) : (
                    <>
                      <FiUploadCloud size={16} aria-hidden="true" />
                      <span>Importar usuarios</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
