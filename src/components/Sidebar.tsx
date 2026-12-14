import { useState } from 'react';
import { FiHome, FiList, FiFileText, FiBookOpen, FiClock, FiHelpCircle, FiChevronsLeft, FiChevronsRight, FiAlertCircle } from "react-icons/fi";
import { isDocente, isGlobalAdmin, isUnitAdmin } from '../utils/auth';
import './Sidebar.css';

// SVG Icons
const HomeIcon = () => (
  <FiHome size={24} />
);

const ListIcon = () => (
  <FiList size={24} />
);

const DocsIcon = () => (
  <FiFileText size={24} />
);

const SettingsIcon = () => (
  <FiBookOpen size={24} />
);

const HistoryIcon = () => (
  <FiClock size={24} />
);

const AlertsIcon = () => (
  <FiAlertCircle size={24} />
);

const HelpIcon = () => (
  <FiHelpCircle size={28} />
);

const CollapseIcon = ({ isCollapsed }: { isCollapsed: boolean }) => (
  isCollapsed ?
    <FiChevronsRight size={32} /> :
    <FiChevronsLeft size={32} />
);

export type SidebarItem = 'inicio' | 'listado' | 'tramites' | 'gestion' | 'historial' | 'alertas' | 'perfil' | 'solicitar_licencia';
export type SidebarMode = 'admin' | 'docente';

interface SidebarProps {
  activeItem?: SidebarItem | null;
  onNavigate?: (item: SidebarItem) => void;
  mode?: SidebarMode;
}

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'atlas_sidebar_collapsed';

export default function Sidebar({ activeItem, onNavigate, mode = 'admin' }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleNavClick = (e: React.MouseEvent, item: SidebarItem) => {
    e.preventDefault();
    if (onNavigate) {
      onNavigate(item);
    }
  };

  const handleInactiveDocenteClick = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const userIsDocente = isDocente();
  const effectiveMode: SidebarMode = userIsDocente ? 'docente' : mode;

  return (
    <aside className={`sidebar ${effectiveMode === 'docente' ? 'sidebar--docente' : ''} ${isCollapsed ? 'collapsed' : ''}`}>

      <nav className="sidebar-nav">
        {effectiveMode === 'docente' ? (
          userIsDocente ? (
            <>
              <a
                href="/inicio"
                className={`nav-item ${activeItem === 'inicio' ? 'active' : ''}`}
                title={isCollapsed ? 'Inicio' : undefined}
                aria-label="Inicio"
                aria-current={activeItem === 'inicio' ? 'page' : undefined}
                onClick={(e) => handleNavClick(e, 'inicio')}
              >
                <HomeIcon />
                <span>Inicio</span>
              </a>
              <a
                href="/licencias/solicitar"
                className={`nav-item ${activeItem === 'solicitar_licencia' ? 'active' : ''}`}
                title={isCollapsed ? 'Licencias' : undefined}
                aria-label="Licencias"
                aria-current={activeItem === 'solicitar_licencia' ? 'page' : undefined}
                onClick={(e) => handleNavClick(e, 'solicitar_licencia')}
              >
                <DocsIcon />
                <span>Licencias</span>
              </a>
              <a
                href="#docente-historial"
                className="nav-item"
                title={isCollapsed ? 'Historial' : undefined}
                aria-label="Historial"
                onClick={handleInactiveDocenteClick}
              >
                <HistoryIcon />
                <span>Historial</span>
              </a>
            </>
          ) : (
            <>
              <a href="#docente-inicio" className="nav-item" title={isCollapsed ? 'Inicio' : undefined} aria-label="Inicio" onClick={handleInactiveDocenteClick}>
                <HomeIcon />
                <span>Inicio</span>
              </a>
              <a href="#docente-licencias" className="nav-item" title={isCollapsed ? 'Licencias' : undefined} aria-label="Licencias" onClick={handleInactiveDocenteClick}>
                <DocsIcon />
                <span>Licencias</span>
              </a>
              <a href="#docente-historial" className="nav-item" title={isCollapsed ? 'Historial' : undefined} aria-label="Historial" onClick={handleInactiveDocenteClick}>
                <HistoryIcon />
                <span>Historial</span>
              </a>
            </>
          )
        ) : (
          <>
            <a href="/inicio" className={`nav-item ${activeItem === 'inicio' ? 'active' : ''}`} title={isCollapsed ? 'Inicio' : undefined} aria-label="Inicio" onClick={(e) => handleNavClick(e, 'inicio')}>
              <HomeIcon />
              <span>Inicio</span>
            </a>
            <a href="/listado" className={`nav-item ${activeItem === 'listado' ? 'active' : ''}`} title={isCollapsed ? 'Listado' : undefined} aria-label="Listado" onClick={(e) => handleNavClick(e, 'listado')}>
              <ListIcon />
              <span>Listado</span>
            </a>
            <a href="/tramites" className={`nav-item ${activeItem === 'tramites' ? 'active' : ''}`} title={isCollapsed ? 'Trámites' : undefined} aria-label="Trámites" onClick={(e) => handleNavClick(e, 'tramites')}>
              <DocsIcon />
              <span>Trámites</span>
            </a>
            <a href="/gestion" className={`nav-item ${activeItem === 'gestion' ? 'active' : ''}`} title={isCollapsed ? 'Gestión' : undefined} aria-label="Gestión" onClick={(e) => handleNavClick(e, 'gestion')}>
              <SettingsIcon />
              <span>Gestión</span>
            </a>
            {!isDocente() && (
              <a href="/historial" className={`nav-item ${activeItem === 'historial' ? 'active' : ''}`} title={isCollapsed ? 'Historial' : undefined} aria-label="Historial" onClick={(e) => handleNavClick(e, 'historial')}>
                <HistoryIcon />
                <span>Historial</span>
              </a>
            )}
            {(isGlobalAdmin() || isUnitAdmin()) && (
              <a href="/alertas" className={`nav-item ${activeItem === 'alertas' ? 'active' : ''}`} title={isCollapsed ? 'Alertas' : undefined} aria-label="Alertas" onClick={(e) => handleNavClick(e, 'alertas')}>
                <AlertsIcon />
                <span>Alertas</span>
              </a>
            )}
          </>
        )}
      </nav>

      <div className="sidebar-collapse">
        <button
          type="button"
          className="collapse-btn"
          onClick={handleToggleCollapse}
          title={isCollapsed ? 'Expandir menú' : 'Contraer menú'}
          aria-label={isCollapsed ? 'Expandir menú' : 'Contraer menú'}
        >
          <CollapseIcon isCollapsed={isCollapsed} />
        </button>
      </div>

      <div className="sidebar-footer">
        <button type="button" className="help-btn" title={isCollapsed ? 'Ayuda' : undefined} aria-label="Ayuda">
          <HelpIcon />
          <span>Ayuda</span>
        </button>
      </div>
    </aside>
  );
}
