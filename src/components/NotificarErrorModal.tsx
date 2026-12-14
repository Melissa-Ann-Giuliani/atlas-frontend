import React, { useEffect, useId, useRef, useState } from 'react';
import { FiAlertTriangle, FiCheckCircle, FiInfo, FiSend, FiX } from 'react-icons/fi';
import {
  AlertaApiError,
  CAMPOS_DOCENTE,
  MAX_DESCRIPCION_ALERTA_LENGTH,
  notificarErrorDocente,
  type AlertaCorreccionResponseDTO,
  type CampoDocente,
} from '../utils/alertasCorreccion';
import './NotificarErrorModal.css';

export interface NotificarErrorModalProps {
  open: boolean;
  onClose: () => void;
  docenteId: number;
  docenteNombre?: string;
  initialCampo?: CampoDocente;
  referenciaId?: number | null;
  referenciaLabel?: string | null;
  theme?: 'admin' | 'docente';
  onLogout?: () => void;
  onSuccess?: (alerta: AlertaCorreccionResponseDTO) => void;
}

export default function NotificarErrorModal({
  open,
  onClose,
  docenteId,
  docenteNombre,
  initialCampo,
  referenciaId = null,
  referenciaLabel = null,
  theme = 'admin',
  onLogout,
  onSuccess,
}: NotificarErrorModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  const titleId = useId();
  const campoId = useId();
  const descId = useId();
  const descHintId = useId();

  const [campo, setCampo] = useState<CampoDocente | ''>(initialCampo || '');
  const [descripcion, setDescripcion] = useState('');
  const [activeReferenciaId, setActiveReferenciaId] = useState<number | null>(referenciaId);
  const [activeReferenciaLabel, setActiveReferenciaLabel] = useState<string | null>(referenciaLabel);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConflictError, setIsConflictError] = useState(false);
  const [createdAlerta, setCreatedAlerta] = useState<AlertaCorreccionResponseDTO | null>(null);

  // Reset form state during render when opening or when initial target changes
  const openKey = open ? `${docenteId}|${initialCampo || ''}|${referenciaId ?? ''}|${referenciaLabel ?? ''}` : 'closed';
  const [lastOpenKey, setLastOpenKey] = useState<string>(openKey);
  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    if (open) {
      setCampo(initialCampo || '');
      setDescripcion('');
      setActiveReferenciaId(referenciaId ?? null);
      setActiveReferenciaLabel(referenciaLabel ?? null);
      setErrorMsg(null);
      setIsConflictError(false);
      setCreatedAlerta(null);
      setIsSubmitting(false);
    }
  }

  // Sync dialog open/close state with native showModal()/close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    onClose();
  };

  const handleCampoChange = (nextVal: CampoDocente | '') => {
    setCampo(nextVal);
    setErrorMsg(null);
    setIsConflictError(false);

    // Keep referenciaId only while the originally triggered field remains selected
    if (initialCampo && nextVal === initialCampo) {
      setActiveReferenciaId(referenciaId ?? null);
      setActiveReferenciaLabel(referenciaLabel ?? null);
    } else {
      setActiveReferenciaId(null);
      setActiveReferenciaLabel(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!campo) {
      setErrorMsg('Seleccioná el campo donde detectaste el error.');
      setIsConflictError(false);
      selectRef.current?.focus();
      return;
    }

    if (descripcion.length > MAX_DESCRIPCION_ALERTA_LENGTH) {
      setErrorMsg(`La descripción no puede superar los ${MAX_DESCRIPCION_ALERTA_LENGTH} caracteres.`);
      setIsConflictError(false);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setIsConflictError(false);

    try {
      const result = await notificarErrorDocente(
        docenteId,
        {
          campo,
          descripcion: descripcion.trim() || undefined,
          referenciaId: activeReferenciaId,
        },
        onLogout
      );
      setCreatedAlerta(result);
      onSuccess?.(result);
    } catch (err) {
      if (err instanceof AlertaApiError) {
        setErrorMsg(err.message);
        setIsConflictError(err.status === 409);
      } else {
        setErrorMsg('Error de conexión al enviar la notificación. Intentá nuevamente.');
        setIsConflictError(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const remainingChars = MAX_DESCRIPCION_ALERTA_LENGTH - descripcion.length;

  return (
    <dialog
      ref={dialogRef}
      className={`nem-dialog ${theme === 'docente' ? 'nem-dialog--docente' : ''}`}
      aria-labelledby={titleId}
      onClose={handleDialogClose}
      {...({ closedby: 'closerequest' } as Record<string, string>)}
    >
      <div className="nem-header">
        <div className="nem-header-title-wrap">
          <span className="nem-header-icon" aria-hidden="true">
            <FiAlertTriangle size={20} />
          </span>
          <div>
            <h1 id={titleId} className="nem-title">
              Notificar error en datos
            </h1>
            {docenteNombre && <p className="nem-subtitle">Docente: {docenteNombre}</p>}
          </div>
        </div>
        <button
          type="button"
          className="nem-close-btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar ventana"
        >
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="nem-body">
        {createdAlerta ? (
          <div className="nem-success-view" role="status">
            <div className="nem-success-icon" aria-hidden="true">
              <FiCheckCircle size={36} />
            </div>
            <h2 className="nem-success-heading">Notificación enviada</h2>
            <p className="nem-success-text">
              Se registró la alerta de corrección para el campo{' '}
              <strong>{createdAlerta.campoEtiqueta}</strong>.
              {typeof createdAlerta.destinatariosNotificados === 'number' &&
                createdAlerta.destinatariosNotificados > 0 && (
                  <>
                    {' '}
                    Se notificó a{' '}
                    <strong>
                      {createdAlerta.destinatariosNotificados}{' '}
                      {createdAlerta.destinatariosNotificados === 1
                        ? 'administrador'
                        : 'administradores'}
                    </strong>
                    .
                  </>
                )}
            </p>
            {createdAlerta.valorActual && (
              <div className="nem-captured-box">
                <span className="nem-captured-label">Valor registrado actualmente</span>
                <span className="nem-captured-value">{createdAlerta.valorActual}</span>
              </div>
            )}
            <div className="nem-actions">
              <button
                type="button"
                className="nem-btn nem-btn-primary"
                autoFocus
                onClick={() => dialogRef.current?.close()}
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <form className="nem-form" onSubmit={handleSubmit} noValidate>
            <p className="nem-intro">
              Indicá qué dato presenta un error para que el equipo administrativo pueda revisarlo y
              corregirlo.
            </p>

            {activeReferenciaId != null && (
              <div className="nem-ref-pill">
                <FiInfo size={15} aria-hidden="true" />
                <span>
                  {activeReferenciaLabel
                    ? `Referencia seleccionada: ${activeReferenciaLabel} (ID #${activeReferenciaId})`
                    : `Registro de referencia: #${activeReferenciaId}`}
                </span>
              </div>
            )}

            <div className="nem-field">
              <label htmlFor={campoId} className="nem-label">
                Campo con error <span className="nem-required" aria-hidden="true">*</span>
              </label>
              <select
                ref={selectRef}
                id={campoId}
                className="nem-select"
                value={campo}
                onChange={(e) => handleCampoChange(e.target.value as CampoDocente | '')}
                required
                autoFocus
                disabled={isSubmitting}
              >
                <option value="">Seleccioná un campo...</option>
                {CAMPOS_DOCENTE.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="nem-field">
              <div className="nem-label-row">
                <label htmlFor={descId} className="nem-label">
                  Descripción o valor sugerido <span className="nem-optional">(opcional)</span>
                </label>
                <span
                  id={descHintId}
                  className={`nem-char-counter ${remainingChars < 50 ? 'nem-char-counter--warn' : ''}`}
                >
                  {descripcion.length} / {MAX_DESCRIPCION_ALERTA_LENGTH}
                </span>
              </div>
              <textarea
                id={descId}
                className="nem-textarea"
                rows={4}
                maxLength={MAX_DESCRIPCION_ALERTA_LENGTH}
                value={descripcion}
                onChange={(e) => {
                  setDescripcion(e.target.value);
                  if (errorMsg) {
                    setErrorMsg(null);
                    setIsConflictError(false);
                  }
                }}
                placeholder="Ej.: El dígito verificador del CUIL es incorrecto; debería ser 20-12345678-4."
                aria-describedby={descHintId}
                disabled={isSubmitting}
              />
            </div>

            {errorMsg && (
              <div
                className={`nem-alert ${isConflictError ? 'nem-alert--warning' : 'nem-alert--error'}`}
                role="alert"
              >
                <FiAlertTriangle size={16} aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="nem-actions">
              <button
                type="button"
                className="nem-btn nem-btn-secondary"
                onClick={() => dialogRef.current?.close()}
                disabled={isSubmitting}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="nem-btn nem-btn-primary"
                disabled={isSubmitting}
              >
                <FiSend size={15} aria-hidden="true" />
                <span>{isSubmitting ? 'Enviando...' : 'Notificar error'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
