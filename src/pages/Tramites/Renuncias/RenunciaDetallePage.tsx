import { useEffect, useMemo, useState } from 'react';
import { FiAlertCircle, FiChevronLeft, FiRefreshCw } from 'react-icons/fi';
import Sidebar, { type SidebarItem } from '../../../components/Sidebar';
import Topbar from '../../../components/Topbar';
import RenunciaComprobanteModal from '../../../components/RenunciaComprobanteModal';
import { isDocente, isGlobalAdmin, isUnitAdmin } from '../../../utils/auth';
import {
  fetchRenunciaDetalle,
  type RenunciaDetailDTO,
} from '../../../utils/gestionRenuncias';
import CargarResolucionModal, { type CargarResolucionTarget } from './CargarResolucionModal';

interface RenunciaDetallePageProps {
  renunciaId: number;
  onBack: () => void;
  onLogout?: () => void;
  onNavigate?: (page: SidebarItem | 'perfil', data?: unknown) => void;
}

export default function RenunciaDetallePage({
  renunciaId,
  onBack,
  onLogout,
  onNavigate,
}: RenunciaDetallePageProps) {
  const userIsDocente = useMemo(() => isDocente(), []);
  const canManage = useMemo(() => isGlobalAdmin() || isUnitAdmin(), []);

  const [detalle, setDetalle] = useState<RenunciaDetailDTO | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [resolucionTarget, setResolucionTarget] = useState<CargarResolucionTarget | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const loadDetalle = async () => {
      try {
        const data = await fetchRenunciaDetalle(renunciaId, controller.signal, onLogout);
        if (!controller.signal.aborted) {
          setDetalle(data);
          setError(null);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la constancia de renuncia solicitada.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void loadDetalle();

    return () => controller.abort();
  }, [renunciaId, reloadTick, onLogout]);

  return (
    <div className="dashboard-layout">
      <Topbar
        onLogout={onLogout}
        onNavigate={onNavigate}
        theme={userIsDocente ? 'docente' : undefined}
      />
      <div className="dashboard-body">
        <Sidebar
          activeItem={userIsDocente ? 'inicio' : 'tramites'}
          onNavigate={onNavigate}
          mode={userIsDocente ? 'docente' : 'admin'}
        />
        <main className="main-content">
          <div className="content-area" style={{ padding: '24px 32px' }}>
            <button
              type="button"
              onClick={onBack}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'none',
                border: 'none',
                color: '#1f3b2c',
                fontWeight: 600,
                fontSize: '14px',
                cursor: 'pointer',
                marginBottom: '16px',
              }}
            >
              <FiChevronLeft size={18} aria-hidden="true" />
              <span>Volver</span>
            </button>

            {isLoading && (
              <div
                style={{
                  background: '#faf7f2',
                  border: '1px solid #d5cab6',
                  borderRadius: '10px',
                  padding: '36px',
                  textAlign: 'center',
                  color: '#344436',
                }}
              >
                Cargando constancia de renuncia #{renunciaId}...
              </div>
            )}

            {!isLoading && error && (
              <div
                role="alert"
                style={{
                  background: '#fef2f2',
                  border: '1px solid #f5b5b5',
                  borderRadius: '10px',
                  padding: '24px',
                  color: '#991b1b',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                  <FiAlertCircle size={18} aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsLoading(true);
                    setError(null);
                    setReloadTick((t) => t + 1);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '6px',
                    border: '1px solid #991b1b',
                    background: '#ffffff',
                    color: '#991b1b',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <FiRefreshCw size={14} aria-hidden="true" />
                  <span>Reintentar</span>
                </button>
              </div>
            )}
          </div>
        </main>
      </div>

      {detalle && (
        <RenunciaComprobanteModal
          detalle={detalle}
          canManage={canManage}
          onCargarResolucion={(detail) =>
            setResolucionTarget({
              renunciaId: detail.renunciaId,
              docenteNombreCompleto: detail.docenteNombreCompleto,
              motivoNombre: detail.motivoNombre,
              nroParteActual: detail.nroResolucion,
              fechaEfectivaActual: detail.fechaEfectiva,
            })
          }
          onClose={onBack}
          onLogout={onLogout}
        />
      )}

      {resolucionTarget && (
        <CargarResolucionModal
          target={resolucionTarget}
          onClose={() => setResolucionTarget(null)}
          onSuccess={(updated) => {
            setResolucionTarget(null);
            setDetalle(updated);
          }}
          onLogout={onLogout}
        />
      )}
    </div>
  );
}
