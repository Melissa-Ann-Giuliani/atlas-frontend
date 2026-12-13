import { FiCalendar } from 'react-icons/fi';
import {
  formatDiasLabel,
  formatPeriodoRango,
  getSaldoNivelEstado,
  isMotivoHighlighted,
  type SaldoLicenciaDTO,
} from '../utils/saldoLicencias';
import './SaldoLicenciaCard.css';

export interface SaldoLicenciaCardProps {
  saldoLicencia?: SaldoLicenciaDTO | null;
  highlightedMotivoId?: number | null;
  highlightedMotivoNombre?: string | null;
  variant?: 'admin' | 'docente' | 'compact';
  showTitle?: boolean;
  title?: string;
}

export default function SaldoLicenciaCard({
  saldoLicencia,
  highlightedMotivoId = null,
  highlightedMotivoNombre = null,
  variant = 'admin',
  showTitle = false,
  title = 'Saldo de Licencias',
}: SaldoLicenciaCardProps) {
  if (!saldoLicencia) {
    return (
      <div className={`saldo-lic-wrapper saldo-lic--${variant}`}>
        {showTitle && <h3 className="saldo-lic-title">{title}</h3>}
        <div className="saldo-lic-empty">
          <FiCalendar size={18} aria-hidden="true" />
          <span>No hay información de saldo de licencias disponible para el ciclo lectivo vigente.</span>
        </div>
      </div>
    );
  }

  const periodoRango = formatPeriodoRango(
    saldoLicencia.periodoInicio,
    saldoLicencia.periodoFin
  );
  const motivos = Array.isArray(saldoLicencia.saldosPorMotivo)
    ? saldoLicencia.saldosPorMotivo
    : [];
  const totalNivel = getSaldoNivelEstado(
    saldoLicencia.diasRestantesTotales,
    saldoLicencia.diasAsignadosTotales
  );

  return (
    <div className={`saldo-lic-wrapper saldo-lic--${variant}`}>
      {/* Header / Ciclo lectivo */}
      <div className="saldo-lic-meta-bar">
        {showTitle && <h3 className="saldo-lic-title">{title}</h3>}
        <div className="saldo-lic-cycle-badge" title="Ciclo lectivo vigente (1 de abril al 31 de marzo)">
          <FiCalendar size={14} aria-hidden="true" />
          <span>
            Ciclo lectivo <strong>{saldoLicencia.periodoEtiqueta || 'Vigente'}</strong>
          </span>
          {periodoRango && <span className="saldo-lic-cycle-range">({periodoRango})</span>}
        </div>
      </div>

      {/* Totales */}
      <div className="saldo-lic-summary-grid" role="group" aria-label="Resumen total de saldo de licencias">
        <div className="saldo-lic-kpi">
          <span className="saldo-lic-kpi-label">Cupo asignado</span>
          <span className="saldo-lic-kpi-value">{formatDiasLabel(saldoLicencia.diasAsignadosTotales)}</span>
        </div>
        <div className="saldo-lic-kpi">
          <span className="saldo-lic-kpi-label">Días utilizados</span>
          <span className="saldo-lic-kpi-value">{formatDiasLabel(saldoLicencia.diasUtilizadosTotales)}</span>
        </div>
        <div className={`saldo-lic-kpi saldo-lic-kpi--restantes saldo-lic-kpi--${totalNivel}`}>
          <span className="saldo-lic-kpi-label">Días restantes</span>
          <span className="saldo-lic-kpi-value">{formatDiasLabel(saldoLicencia.diasRestantesTotales)}</span>
        </div>
      </div>

      {/* Desglose por motivo */}
      {motivos.length > 0 ? (
        <div className="saldo-lic-table-wrap">
          <table className="saldo-lic-table">
            <thead>
              <tr>
                <th scope="col">Motivo</th>
                <th scope="col" className="saldo-lic-col-num">Correspondientes</th>
                <th scope="col" className="saldo-lic-col-num">Utilizados</th>
                <th scope="col" className="saldo-lic-col-num">Restantes</th>
              </tr>
            </thead>
            <tbody>
              {motivos.map((item) => {
                const isHighlighted = isMotivoHighlighted(
                  item,
                  highlightedMotivoId,
                  highlightedMotivoNombre
                );
                const nivel = getSaldoNivelEstado(item.diasRestantes, item.diasCorrespondientes);

                return (
                  <tr
                    key={item.motivoId || item.motivoNombre}
                    className={isHighlighted ? 'saldo-lic-row--highlighted' : undefined}
                  >
                    <td>
                      <div className="saldo-lic-motivo-cell">
                        <span className="saldo-lic-motivo-name">{item.motivoNombre}</span>
                        {isHighlighted && (
                          <span className="saldo-lic-motivo-tag">Motivo actual</span>
                        )}
                      </div>
                    </td>
                    <td className="saldo-lic-col-num">{item.diasCorrespondientes}</td>
                    <td className="saldo-lic-col-num">{item.diasUtilizados}</td>
                    <td className="saldo-lic-col-num">
                      <span className={`saldo-lic-pill saldo-lic-pill--${nivel}`}>
                        {item.diasRestantes}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="saldo-lic-empty">
          <span>No hay motivos de licencia configurados para el ciclo lectivo vigente.</span>
        </div>
      )}
    </div>
  );
}
