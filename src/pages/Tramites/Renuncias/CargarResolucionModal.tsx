import { useEffect, useId, useRef, useState } from 'react';
import DatePicker, { registerLocale } from 'react-datepicker';
import { es } from 'date-fns/locale/es';
import 'react-datepicker/dist/react-datepicker.css';
import { FiAlertCircle, FiCalendar, FiCheckCircle, FiFileText, FiX } from 'react-icons/fi';
import {
  actualizarResolucionRenuncia,
  formatDateShortEs,
  formatLocalDateToIso,
  MAX_NRO_RESOLUCION_RENUNCIA,
  parseIsoToLocalDate,
  type RenunciaDetailDTO,
} from '../../../utils/gestionRenuncias';
import './CargarResolucionModal.css';

registerLocale('es', es);

export interface CargarResolucionTarget {
  renunciaId: number;
  docenteNombreCompleto: string;
  motivoNombre: string;
  nroParteActual: string;
  fechaEfectivaActual: string;
}

interface CargarResolucionModalProps {
  target: CargarResolucionTarget;
  onClose: () => void;
  onSuccess: (updated: RenunciaDetailDTO) => void;
  onLogout?: () => void;
}

export default function CargarResolucionModal({
  target,
  onClose,
  onSuccess,
  onLogout,
}: CargarResolucionModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nroResolucionId = useId();
  const fechaEfectivaId = useId();
  const titleId = useId();

  const [nroResolucion, setNroResolucion] = useState<string>('');
  const [fechaEfectiva, setFechaEfectiva] = useState<string>(
    target.fechaEfectivaActual ? target.fechaEfectivaActual.split('T')[0] : ''
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog?.open) {
        dialog.close();
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNro = nroResolucion.trim();
    if (!trimmedNro) {
      setErrorMessage('El N° de Resolución es obligatorio.');
      return;
    }
    if (trimmedNro.length > MAX_NRO_RESOLUCION_RENUNCIA) {
      setErrorMessage(
        `El N° de Resolución no puede superar los ${MAX_NRO_RESOLUCION_RENUNCIA} caracteres.`
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const updated = await actualizarResolucionRenuncia(
        target.renunciaId,
        {
          nroResolucion: trimmedNro,
          fechaEfectiva: fechaEfectiva.trim() || undefined,
        },
        onLogout
      );
      onSuccess(updated);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la resolución para esta renuncia.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="cargar-resolucion-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (isSubmitting) {
          e.preventDefault();
          return;
        }
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="cargar-resolucion-shell">
        <header className="cargar-resolucion-header">
          <div className="cargar-resolucion-header-title">
            <FiFileText size={20} aria-hidden="true" />
            <div>
              <h2 id={titleId} className="cargar-resolucion-heading">
                Cargar Resolución Definitiva
              </h2>
              <p className="cargar-resolucion-sub">
                Trámite #{target.renunciaId} · Parte de Novedades N° {target.nroParteActual}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="cargar-resolucion-close"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Cerrar modal"
          >
            <FiX size={19} />
          </button>
        </header>

        <form className="cargar-resolucion-form" onSubmit={handleSubmit} noValidate>
          <div className="cargar-resolucion-summary">
            <div>
              <span className="cargar-resolucion-summary-label">Docente</span>
              <strong>{target.docenteNombreCompleto}</strong>
            </div>
            <div>
              <span className="cargar-resolucion-summary-label">Motivo</span>
              <strong>{target.motivoNombre}</strong>
            </div>
            <div>
              <span className="cargar-resolucion-summary-label">Fecha efectiva actual</span>
              <strong>{formatDateShortEs(target.fechaEfectivaActual)}</strong>
            </div>
          </div>

          {errorMessage && (
            <div className="cargar-resolucion-error" role="alert">
              <FiAlertCircle size={17} aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="cargar-resolucion-field">
            <div className="cargar-resolucion-label-row">
              <label htmlFor={nroResolucionId} className="cargar-resolucion-label">
                N° de Resolución <span className="cargar-resolucion-req">*</span>
              </label>
              <span className="cargar-resolucion-counter">
                {nroResolucion.length}/{MAX_NRO_RESOLUCION_RENUNCIA}
              </span>
            </div>
            <input
              id={nroResolucionId}
              type="text"
              className="cargar-resolucion-input"
              value={nroResolucion}
              maxLength={MAX_NRO_RESOLUCION_RENUNCIA}
              onChange={(e) => setNroResolucion(e.target.value)}
              placeholder="Ej: RES-450/2026"
              disabled={isSubmitting}
              required
              autoFocus
            />
          </div>

          <div className="cargar-resolucion-field">
            <label htmlFor={fechaEfectivaId} className="cargar-resolucion-label">
              Fecha efectiva (opcional — ajustar si difiere en la resolución)
            </label>
            <div className="cargar-resolucion-datepicker-wrap">
              <DatePicker
                id={fechaEfectivaId}
                selected={parseIsoToLocalDate(fechaEfectiva)}
                onChange={(date: Date | null) => setFechaEfectiva(formatLocalDateToIso(date))}
                dateFormat="dd/MM/yyyy"
                locale="es"
                placeholderText="dd/mm/aaaa"
                autoComplete="off"
                className="cargar-resolucion-input cargar-resolucion-input--date"
                wrapperClassName="cargar-resolucion-datepicker-fullwidth"
                disabled={isSubmitting}
              />
              <FiCalendar className="cargar-resolucion-datepicker-icon" size={16} aria-hidden="true" />
            </div>
            <span className="cargar-resolucion-hint">
              Si la fecha efectiva es hoy o anterior, la renuncia pasará inmediatamente a estado{' '}
              <strong>Efectiva</strong>. Si es futura, quedará en estado <strong>Resuelta</strong>.
            </span>
          </div>

          <footer className="cargar-resolucion-footer">
            <button
              type="button"
              className="cargar-resolucion-btn-cancel"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="cargar-resolucion-btn-submit"
              disabled={isSubmitting || !nroResolucion.trim()}
            >
              <FiCheckCircle size={16} aria-hidden="true" />
              <span>{isSubmitting ? 'Guardando...' : 'Confirmar Resolución'}</span>
            </button>
          </footer>
        </form>
      </div>
    </dialog>
  );
}
