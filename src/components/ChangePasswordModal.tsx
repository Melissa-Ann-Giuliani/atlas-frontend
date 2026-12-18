import React, { useEffect, useId, useRef, useState } from 'react';
import { FiAlertTriangle, FiCheck, FiEye, FiEyeOff, FiX } from 'react-icons/fi';
import { isDocente, isTokenExpired, setMustChangePassword } from '../utils/auth';
import './ChangePasswordModal.css';

interface ChangePasswordModalProps {
  open: boolean;
  mandatory?: boolean;
  onClose?: () => void;
  onLogout?: () => void;
  onSuccess?: () => void;
}

export default function ChangePasswordModal({
  open,
  mandatory = false,
  onClose,
  onLogout,
  onSuccess,
}: ChangePasswordModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const currentPwdId = useId();
  const newPwdId = useId();
  const newPwdHintId = useId();
  const confirmPwdId = useId();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  const docenteTheme = isDocente();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setFeedback(null);
      setIsCompleted(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    if (mandatory && !isCompleted) {
      return;
    }
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    if (isCompleted) {
      onSuccess?.();
    } else {
      onClose?.();
    }
  };

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (mandatory && !isCompleted) {
      e.preventDefault();
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setFeedback({
        type: 'error',
        message: 'Por favor complete todos los campos.',
      });
      return;
    }

    if (newPassword.length < 8) {
      setFeedback({
        type: 'error',
        message: 'La nueva contraseña debe tener al menos 8 caracteres.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setFeedback({
        type: 'error',
        message: 'La confirmación no coincide con la nueva contraseña.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
      const token = localStorage.getItem('token');
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const res = await fetch(`${apiUrl}/api/auth/change-password`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      if (res.ok) {
        const okData = await res.json().catch(() => null);
        setMustChangePassword(false);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setFeedback({
          type: 'success',
          message: okData?.message || 'Contraseña actualizada con éxito.',
        });
        if (mandatory) {
          setIsCompleted(true);
        }
        return;
      }

      const errData = await res.json().catch(() => null);

      if (res.status === 401 && (!token || isTokenExpired(token))) {
        onLogout?.();
        return;
      }

      setFeedback({
        type: 'error',
        message:
          errData?.message ||
          'No se pudo actualizar la contraseña. Verifique su contraseña actual o intente más tarde.',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Error de conexión con el servidor.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className={`change-pwd-dialog${docenteTheme ? ' change-pwd-dialog--docente' : ''}`}
      aria-labelledby={titleId}
      onClose={handleClose}
      onCancel={handleCancel}
      {...({ closedby: mandatory && !isCompleted ? 'none' : 'closerequest' } as Record<
        string,
        string
      >)}
    >
      <div className="change-pwd-dialog-header">
        <h1 id={titleId} className="change-pwd-dialog-title">
          {mandatory ? 'Cambio de contraseña obligatorio' : 'Cambiar contraseña'}
        </h1>
        {!mandatory && (
          <button
            type="button"
            className="change-pwd-dialog-close"
            onClick={() => dialogRef.current?.close()}
            aria-label="Cerrar ventana"
          >
            <FiX size={20} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="change-pwd-dialog-body">
        {mandatory && !isCompleted && (
          <div className="change-pwd-notice" role="status">
            <FiAlertTriangle size={18} className="change-pwd-notice-icon" aria-hidden="true" />
            <span>
              Ingresaste con una contraseña provisoria (con validez de 24 hs). Por seguridad,
              debés cambiarla antes de continuar usando la aplicación.
            </span>
          </div>
        )}

        {isCompleted ? (
          <div className="change-pwd-form">
            {feedback && (
              <div role="status" className="change-pwd-feedback change-pwd-feedback--success">
                <FiCheck aria-hidden="true" />
                <span>{feedback.message}</span>
              </div>
            )}
            <div className="change-pwd-actions">
              <button
                type="button"
                className="change-pwd-btn-primary"
                onClick={() => {
                  dialogRef.current?.close();
                  onSuccess?.();
                }}
              >
                Continuar
              </button>
            </div>
          </div>
        ) : (
          <form className="change-pwd-form" onSubmit={handleSubmit} noValidate>
            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`change-pwd-feedback change-pwd-feedback--${feedback.type}`}
              >
                {feedback.type === 'success' && <FiCheck aria-hidden="true" />}
                <span>{feedback.message}</span>
              </div>
            )}

            <div className="change-pwd-field">
              <label htmlFor={currentPwdId}>
                {mandatory ? 'Contraseña actual (provisoria) *' : 'Contraseña actual *'}
              </label>
              <div className="change-pwd-input-wrap">
                <input
                  id={currentPwdId}
                  type={showCurrent ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  autoFocus
                />
                <button
                  type="button"
                  className="change-pwd-toggle"
                  onClick={() => setShowCurrent((prev) => !prev)}
                  aria-label={showCurrent ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'}
                >
                  {showCurrent ? <FiEyeOff size={16} aria-hidden="true" /> : <FiEye size={16} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className="change-pwd-field">
              <label htmlFor={newPwdId}>Nueva contraseña *</label>
              <span id={newPwdHintId} className="change-pwd-hint">
                Debe contener al menos 8 caracteres.
              </span>
              <div className="change-pwd-input-wrap">
                <input
                  id={newPwdId}
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  aria-describedby={newPwdHintId}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="change-pwd-toggle"
                  onClick={() => setShowNew((prev) => !prev)}
                  aria-label={showNew ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
                >
                  {showNew ? <FiEyeOff size={16} aria-hidden="true" /> : <FiEye size={16} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className="change-pwd-field">
              <label htmlFor={confirmPwdId}>Confirmar nueva contraseña *</label>
              <div className="change-pwd-input-wrap">
                <input
                  id={confirmPwdId}
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="change-pwd-toggle"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={
                    showConfirm
                      ? 'Ocultar confirmación de contraseña'
                      : 'Mostrar confirmación de contraseña'
                  }
                >
                  {showConfirm ? <FiEyeOff size={16} aria-hidden="true" /> : <FiEye size={16} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className="change-pwd-actions">
              {mandatory ? (
                <button
                  type="button"
                  className="change-pwd-btn-secondary"
                  onClick={() => onLogout?.()}
                >
                  Cerrar sesión
                </button>
              ) : (
                <button
                  type="button"
                  className="change-pwd-btn-secondary"
                  onClick={() => dialogRef.current?.close()}
                >
                  Cancelar
                </button>
              )}
              <button type="submit" className="change-pwd-btn-primary" disabled={isSaving}>
                {isSaving ? 'Actualizando...' : 'Actualizar contraseña'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
