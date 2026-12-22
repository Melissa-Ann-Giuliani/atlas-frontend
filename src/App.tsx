import { useState, useEffect, useCallback, useRef } from 'react'
import Login from './pages/Login/Login'
import Inicio from './pages/Inicio/Inicio'
import Listado from './pages/Listado/Listado'
import DocenteDetalle from './pages/Listado/DocenteDetalle/DocenteDetalle'
import CargoDetalle from './pages/Listado/CargoDetalle/CargoDetalle.tsx'
import LicenciaDetalle from './pages/Listado/LicenciaDetalle/LicenciaDetalle'
import Gestion from './pages/Gestion/Gestion'
import AltaUsuario from './pages/Gestion/AltaUsuario/AltaUsuario'
import AltaCargo from './pages/Gestion/AltaCargo/AltaCargo'
import ModificarCargo from './pages/Gestion/ModificarCargo/ModificarCargo'
import BajaCargo from './pages/Gestion/BajaCargo/BajaCargo'
import AltaMateria from './pages/Gestion/AltaMateria/AltaMateria'
import ModificarMateria from './pages/Gestion/ModificarMateria/ModificarMateria'
import BajaMateria from './pages/Gestion/BajaMateria/BajaMateria'
import ModificarUsuario from './pages/Gestion/ModificarUsuario/ModificarUsuario'
import BajaUsuario from './pages/Gestion/BajaUsuario/BajaUsuario'
import AltaCatedra from './pages/Gestion/AltaCatedra/AltaCatedra'
import ModificarCatedra from './pages/Gestion/ModificarCatedra/ModificarCatedra'
import BajaCatedra from './pages/Gestion/BajaCatedra/BajaCatedra'
import Vencimientos from './pages/Gestion/Vencimientos/Vencimientos'
import Designacion, { type TramiteTab } from './pages/Tramites/Designacion/Designacion'
import RenunciaDetallePage from './pages/Tramites/Renuncias/RenunciaDetallePage'
import Historial, { type HistorialTab } from './pages/Historial/Historial'
import AlertasCorreccion from './pages/AlertasCorreccion/AlertasCorreccion'
import Perfil from './pages/Perfil/Perfil'
import InicioDocente from './pages/Docente/InicioDocente/InicioDocente'
import SolicitarLicencia from './pages/Docente/SolicitarLicencia/SolicitarLicencia'

type Page = 'inicio' | 'listado' | 'tramites' | 'designacion' | 'renuncia_detalle' | 'gestion' | 'vencimientos' | 'historial' | 'alertas' | 'perfil' | 'solicitar_licencia' | 'docente_detalle' | 'cargo_detalle' | 'licencia_detalle' | 'modificar_docente' | 'modificar_usuario' | 'baja_usuario' | 'nuevo_usuario' | 'alta_cargo' | 'modificar_cargo' | 'baja_cargo' | 'alta_materia' | 'modificar_materia' | 'baja_materia' | 'alta_catedra' | 'modificar_catedra' | 'baja_catedra';

const DOCENTE_ALLOWED_PAGES: ReadonlySet<Page> = new Set<Page>(['inicio', 'perfil', 'solicitar_licencia', 'renuncia_detalle']);

const extractRenunciaIdFromPath = (path: string): number | null => {
  const clean = path.split('?')[0].replace(/^\/+|\/+$/g, '');
  const match = clean.match(/^(?:tramites\/)?renuncias\/(\d+)$/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const getPathFromPage = (page: Page): string => {
  if (page === 'docente_detalle') return 'listado/docente_detalle';
  if (page === 'cargo_detalle') return 'listado/cargo_detalle';
  if (page === 'licencia_detalle') return 'listado/licencia_detalle';
  if (page === 'tramites' || page === 'designacion') return 'tramites';
  if (page === 'vencimientos') return 'gestion/vencimientos';
  if (page === 'alertas') return 'gestion/alertas';
  if (page === 'modificar_docente' || page === 'modificar_usuario') return 'gestion/modificar_usuario';
  if (page === 'baja_usuario') return 'gestion/baja_usuario';
  if (page === 'nuevo_usuario') return 'gestion/nuevo_usuario';
  if (page === 'alta_cargo') return 'gestion/alta_cargo';
  if (page === 'modificar_cargo') return 'gestion/modificar_cargo';
  if (page === 'baja_cargo') return 'gestion/baja_cargo';
  if (page === 'alta_materia') return 'gestion/alta_materia';
  if (page === 'modificar_materia') return 'gestion/modificar_materia';
  if (page === 'baja_materia') return 'gestion/baja_materia';
  if (page === 'alta_catedra') return 'gestion/alta_catedra';
  if (page === 'modificar_catedra') return 'gestion/modificar_catedra';
  if (page === 'baja_catedra') return 'gestion/baja_catedra';
  if (page === 'solicitar_licencia') return 'licencias/solicitar';
  return page;
};

const getPageFromPath = (path: string): Page => {
  const cleanPath = path.split('?')[0].replace(/^\/+|\/+$/g, '');

  if (isDocente()) {
    if (extractRenunciaIdFromPath(cleanPath) !== null) {
      return 'renuncia_detalle';
    }
    if (
      cleanPath === 'licencias/solicitar' ||
      cleanPath === 'solicitar-licencia' ||
      cleanPath === 'solicitar_licencia' ||
      cleanPath === 'licencias'
    ) {
      return 'solicitar_licencia';
    }
    if (cleanPath === 'perfil') {
      return 'perfil';
    }
    return 'inicio';
  }

  if (cleanPath === 'listado/docente_detalle' || cleanPath === 'listado/docente_listado') return 'docente_detalle';
  if (cleanPath === 'listado/cargo_detalle') return 'cargo_detalle';
  if (cleanPath === 'listado/licencia_detalle') return 'licencia_detalle';
  if (cleanPath === 'gestion/modificar_docente' || cleanPath === 'gestion/modificar_usuario') return 'modificar_usuario';
  if (cleanPath === 'gestion/baja_usuario') return 'baja_usuario';
  if (cleanPath === 'gestion/nuevo_usuario' || cleanPath === 'gestion/alta_usuario') return 'nuevo_usuario';
  if (extractRenunciaIdFromPath(cleanPath) !== null) return 'renuncia_detalle';
  if (cleanPath === 'tramites' || cleanPath === 'tramites/designacion' || cleanPath === 'tramites/licencias' || cleanPath === 'tramites/renuncias' || cleanPath === 'designacion') return 'tramites';
  if (cleanPath === 'gestion/alta_cargo') return 'alta_cargo';
  if (cleanPath === 'gestion/modificar_cargo') return 'modificar_cargo';
  if (cleanPath === 'gestion/alta_materia') return 'alta_materia';
  if (cleanPath === 'gestion/modificar_materia') return 'modificar_materia';
  if (cleanPath === 'gestion/baja_materia') return 'baja_materia';
  if (cleanPath === 'gestion/alta_catedra') return 'alta_catedra';
  if (cleanPath === 'gestion/modificar_catedra') return 'modificar_catedra';
  if (cleanPath === 'gestion/baja_catedra') return 'baja_catedra';
  if (cleanPath === 'gestion/vencimientos' || cleanPath === 'vencimientos') return 'vencimientos';
  if (cleanPath === 'alertas' || cleanPath === 'alertas-correccion' || cleanPath === 'gestion/alertas') {
    return (isGlobalAdmin() || isUnitAdmin()) ? 'alertas' : 'inicio';
  }
  if (cleanPath === 'gestion/baja_cargo') {
    return isGlobalAdmin() ? 'baja_cargo' : 'gestion';
  }

  if (
    cleanPath === 'licencias/solicitar' ||
    cleanPath === 'solicitar-licencia' ||
    cleanPath === 'solicitar_licencia'
  ) {
    return isDocente() ? 'solicitar_licencia' : 'inicio';
  }

  if (
    cleanPath === 'historial' ||
    cleanPath === 'historial/usuarios' ||
    cleanPath === 'historial/cambios' ||
    cleanPath === 'historial/tramites'
  ) {
    return isDocente() ? 'perfil' : 'historial';
  }

  const validPages: Page[] = ['inicio', 'listado', 'tramites', 'designacion', 'gestion', 'vencimientos', 'historial', 'alertas', 'perfil', 'solicitar_licencia', 'docente_detalle', 'cargo_detalle', 'licencia_detalle', 'modificar_docente', 'modificar_usuario', 'baja_usuario', 'nuevo_usuario', 'alta_cargo', 'modificar_cargo', 'baja_cargo', 'alta_materia', 'modificar_materia', 'baja_materia', 'alta_catedra', 'modificar_catedra', 'baja_catedra'];
  const resolved = validPages.includes(cleanPath as Page) ? (cleanPath as Page) : (isDocente() ? 'perfil' : 'inicio');
  if (resolved === 'alertas' && !(isGlobalAdmin() || isUnitAdmin())) {
    return 'inicio';
  }
  if (resolved === 'baja_cargo' && !isGlobalAdmin()) {
    return 'gestion';
  }
  if (resolved === 'solicitar_licencia' && !isDocente()) {
    return 'inicio';
  }
  if (resolved === 'historial' && isDocente()) {
    return 'perfil';
  }
  if (resolved === 'inicio' && isDocente()) {
    return 'perfil';
  }
  return resolved;
};

import IdleTimeoutModal from './components/IdleTimeoutModal.tsx';
import ChangePasswordModal from './components/ChangePasswordModal.tsx';
import {
  ATLAS_NAVIGATE_EVENT,
  AUTH_EXPIRED_EVENT,
  MUST_CHANGE_PASSWORD_EVENT,
  clearSession,
  getMustChangePassword,
  isDocente,
  isGlobalAdmin,
  isUnitAdmin,
  isTokenExpired,
} from './utils/auth';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const token = localStorage.getItem('token');
    if (!token || isTokenExpired(token)) {
      clearSession();
      if (window.location.pathname !== '/') {
        window.history.replaceState(null, '', '/');
      }
      return false;
    }
    return true;
  });

  const [mustChangePassword, setMustChangePasswordState] = useState<boolean>(() =>
    getMustChangePassword()
  );

  const [activePage, setActivePage] = useState<Page>(() => {
    if (!isAuthenticated) return 'inicio';
    return getPageFromPath(window.location.pathname.substring(1));
  });
  const [selectedCatedra, setSelectedCatedra] = useState<any>(null);
  const [selectedDocente, setSelectedDocente] = useState<any>(() => {
    try {
      const saved = sessionStorage.getItem('atlas_selected_docente');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [selectedCargo, setSelectedCargo] = useState<any>(() => {
    try {
      const saved = sessionStorage.getItem('atlas_selected_cargo');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [selectedLicencia, setSelectedLicencia] = useState<any>(() => {
    try {
      const saved = sessionStorage.getItem('atlas_selected_licencia');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [selectedRenunciaId, setSelectedRenunciaId] = useState<number | null>(() => {
    const fromPath = extractRenunciaIdFromPath(window.location.pathname.substring(1));
    if (fromPath !== null) return fromPath;
    const saved = sessionStorage.getItem('atlas_selected_renuncia_id');
    const parsed = saved ? Number(saved) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  });

  const [newUserInitialRole, setNewUserInitialRole] = useState<string | null>(() => {
    return sessionStorage.getItem('atlas_new_user_initial_role');
  });

  const [newUserReturnPage, setNewUserReturnPage] = useState<Page | null>(() => {
    return (sessionStorage.getItem('atlas_new_user_return_page') as Page) || null;
  });

  const [altaCargoReturnPage, setAltaCargoReturnPage] = useState<Page | null>(() => {
    return (sessionStorage.getItem('atlas_alta_cargo_return_page') as Page) || null;
  });

  const [redesignacionData, setRedesignacionData] = useState<any>(() => {
    try {
      const saved = sessionStorage.getItem('atlas_redesignacion_data');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [cargoHistory, setCargoHistory] = useState<any[]>(() => {
    try {
      const saved = sessionStorage.getItem('atlas_cargo_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [listadoTab, setListadoTab] = useState<'docentes' | 'cargos' | 'licencias'>(() => {
    const saved = sessionStorage.getItem('atlas_listado_tab');
    if (saved === 'cargos' || saved === 'licencias' || saved === 'docentes') {
      return saved;
    }
    return 'docentes';
  });

  const [listadoInitialFilters, setListadoInitialFilters] = useState<string[] | null>(() => {
    try {
      const saved = sessionStorage.getItem('atlas_listado_initial_filters');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [historialInitialResponsable, setHistorialInitialResponsable] = useState<{ id: string; label: string } | null>(() => {
    try {
      const saved = sessionStorage.getItem('atlas_historial_initial_responsable');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [historialInitialTab, setHistorialInitialTab] = useState<HistorialTab>(() => {
    const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, '');
    if (cleanPath === 'historial/usuarios') return 'usuarios';
    if (cleanPath === 'historial/tramites') return 'tramites';
    return 'cambios';
  });

  const [tramitesTab, setTramitesTab] = useState<TramiteTab>(() => {
    const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, '');
    if (cleanPath === 'tramites/licencias') return 'licencias';
    if (cleanPath === 'tramites/renuncias') return 'renuncias';
    const saved = sessionStorage.getItem('atlas_tramites_tab');
    if (saved === 'licencias' || saved === 'designaciones' || saved === 'renuncias') {
      return saved;
    }
    return 'designaciones';
  });
  const [renunciasInitialEstado, setRenunciasInitialEstado] = useState<string>('');

  const updateTramitesTab = (tab: TramiteTab) => {
    setTramitesTab(tab);
    sessionStorage.setItem('atlas_tramites_tab', tab);
    if (activePage === 'tramites' || activePage === 'designacion') {
      const targetUrl =
        tab === 'licencias'
          ? '/tramites/licencias'
          : tab === 'renuncias'
            ? '/tramites/renuncias'
            : '/tramites';
      window.history.replaceState({ page: 'tramites', tramitesTab: tab }, '', targetUrl);
    }
  };

  const updateListadoTab = (tab: 'docentes' | 'cargos' | 'licencias') => {
    setListadoTab(tab);
    sessionStorage.setItem('atlas_listado_tab', tab);
    if (activePage === 'listado') {
      window.history.replaceState({ page: 'listado', tab }, '', window.location.href);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    const currentPath = window.location.pathname.substring(1);
    const targetPath =
      activePage === 'renuncia_detalle' && selectedRenunciaId !== null
        ? `renuncias/${selectedRenunciaId}`
        : (activePage === 'tramites' || activePage === 'designacion') && tramitesTab === 'licencias'
          ? 'tramites/licencias'
          : (activePage === 'tramites' || activePage === 'designacion') && tramitesTab === 'renuncias'
            ? 'tramites/renuncias'
            : getPathFromPage(activePage);
    if (currentPath !== targetPath) {
      window.history.pushState({ page: activePage, tab: listadoTab, tramitesTab, cargo: selectedCargo, docente: selectedDocente, licencia: selectedLicencia, cargoHistory }, '', `/${targetPath}`);
    }
  }, [isAuthenticated, activePage, listadoTab, tramitesTab]);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const page = getPageFromPath(window.location.pathname.substring(1));
      setActivePage(page);
      if (event.state?.cargo) {
        setSelectedCargo(event.state.cargo);
        sessionStorage.setItem('atlas_selected_cargo', JSON.stringify(event.state.cargo));
      }
      if (event.state?.docente) {
        setSelectedDocente(event.state.docente);
        sessionStorage.setItem('atlas_selected_docente', JSON.stringify(event.state.docente));
      }
      if (event.state?.licencia) {
        setSelectedLicencia(event.state.licencia);
        sessionStorage.setItem('atlas_selected_licencia', JSON.stringify(event.state.licencia));
      }
      if (event.state?.tab) {
        setListadoTab(event.state.tab);
        sessionStorage.setItem('atlas_listado_tab', event.state.tab);
      }
      if (event.state?.cargoHistory !== undefined) {
        setCargoHistory(event.state.cargoHistory);
        sessionStorage.setItem('atlas_cargo_history', JSON.stringify(event.state.cargoHistory));
      } else if (page === 'listado') {
        setCargoHistory([]);
        sessionStorage.setItem('atlas_cargo_history', JSON.stringify([]));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleLogin = () => {
    setMustChangePasswordState(getMustChangePassword());
    setActivePage('inicio');
    setIsAuthenticated(true);
  };

  const handleLogout = useCallback(() => {
    clearSession();
    setSelectedDocente(null);
    setSelectedCargo(null);
    setSelectedLicencia(null);
    setSelectedCatedra(null);
    setCargoHistory([]);
    setListadoTab('docentes');
    setListadoInitialFilters(null);
    sessionStorage.removeItem('atlas_listado_initial_filters');
    setHistorialInitialResponsable(null);
    sessionStorage.removeItem('atlas_historial_initial_responsable');
    setHistorialInitialTab('cambios');
    setNewUserInitialRole(null);
    setNewUserReturnPage(null);
    setAltaCargoReturnPage(null);
    setRedesignacionData(null);
    setRenunciasInitialEstado('');
    setActivePage('inicio');
    setMustChangePasswordState(false);
    setIsAuthenticated(false);
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      handleLogout();
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleUnauthorized);
  }, [handleLogout]);

  useEffect(() => {
    const handleMustChangePassword = (event: Event) => {
      const customEvent = event as CustomEvent<{ mustChange?: boolean }>;
      if (customEvent.detail?.mustChange === true) {
        setMustChangePasswordState(true);
      }
    };
    window.addEventListener(MUST_CHANGE_PASSWORD_EVENT, handleMustChangePassword);
    return () => window.removeEventListener(MUST_CHANGE_PASSWORD_EVENT, handleMustChangePassword);
  }, []);

  const handleBackCargo = () => {
    if (cargoHistory.length > 0) {
      const nextHistory = [...cargoHistory];
      const prevCargo = nextHistory.pop();
      setCargoHistory(nextHistory);
      sessionStorage.setItem('atlas_cargo_history', JSON.stringify(nextHistory));
      if (prevCargo) {
        setSelectedCargo(prevCargo);
        sessionStorage.setItem('atlas_selected_cargo', JSON.stringify(prevCargo));
      }
      try {
        window.history.back();
      } catch {
        // Fallback si no hay historial disponible en el navegador
      }
    } else {
      handleNavigate('listado', { tab: 'cargos' });
    }
  };

  const handleNavigate = (page: Page, data?: any) => {
    if (activePage === 'inicio' && page === 'listado' && !data?.tab) {
      updateListadoTab('docentes');
    }

    if (page !== 'cargo_detalle') {
      setCargoHistory([]);
      sessionStorage.removeItem('atlas_cargo_history');
    }

    if (isDocente() && !DOCENTE_ALLOWED_PAGES.has(page)) {
      setActivePage('inicio');
      return;
    }

    if (page === 'baja_cargo' && !isGlobalAdmin()) {
      setActivePage('gestion');
      return;
    }

    if (page === 'alertas' && !(isGlobalAdmin() || isUnitAdmin())) {
      setActivePage('inicio');
      return;
    }

    if (page === 'solicitar_licencia' && !isDocente()) {
      setActivePage('inicio');
      return;
    }

    setActivePage(page);

    if (page === 'docente_detalle' && data) {
      setSelectedDocente(data);
      sessionStorage.setItem('atlas_selected_docente', JSON.stringify(data));
      updateListadoTab('docentes');
    }

    if (page === 'cargo_detalle' && data) {
      if (activePage === 'cargo_detalle' && selectedCargo && (selectedCargo.id === data.id || selectedCargo.numero === data.numero)) {
        return;
      }

      let nextHistory = cargoHistory;
      if (activePage === 'cargo_detalle' && selectedCargo) {
        if (
          cargoHistory.length > 0 &&
          (cargoHistory[cargoHistory.length - 1].numero === data.numero ||
            cargoHistory[cargoHistory.length - 1].id === data.id)
        ) {
          nextHistory = cargoHistory.slice(0, -1);
        } else {
          nextHistory = [...cargoHistory, selectedCargo];
        }
        setCargoHistory(nextHistory);
        sessionStorage.setItem('atlas_cargo_history', JSON.stringify(nextHistory));
      } else {
        nextHistory = [];
        setCargoHistory([]);
        sessionStorage.setItem('atlas_cargo_history', JSON.stringify([]));
      }

      setSelectedCargo(data);
      sessionStorage.setItem('atlas_selected_cargo', JSON.stringify(data));
      updateListadoTab('cargos');

      if (activePage === 'cargo_detalle') {
        window.history.pushState(
          { page: 'cargo_detalle', tab: 'cargos', cargo: data, cargoHistory: nextHistory },
          '',
          '/listado/cargo_detalle'
        );
      }
    }

    if (page === 'modificar_cargo') {
      setSelectedCargo(data || null);
    }

    if (page === 'modificar_catedra' || page === 'baja_catedra') {
      setSelectedCatedra(data || null);
    }

    if (page === 'modificar_usuario' || page === 'modificar_docente') {
      setSelectedDocente(data || null);
    }

    if (page === 'nuevo_usuario') {
      const role = typeof data === 'string' ? data : data?.initialRol || data?.rol || null;
      const returnPage = data?.returnPage || null;
      setNewUserInitialRole(role);
      setNewUserReturnPage(returnPage);
      if (role) {
        sessionStorage.setItem('atlas_new_user_initial_role', role);
      } else {
        sessionStorage.removeItem('atlas_new_user_initial_role');
      }
      if (returnPage) {
        sessionStorage.setItem('atlas_new_user_return_page', returnPage);
      } else {
        sessionStorage.removeItem('atlas_new_user_return_page');
      }
    }

    if (page === 'alta_cargo') {
      const returnPage = data?.returnPage || null;
      setAltaCargoReturnPage(returnPage);
      if (returnPage) {
        sessionStorage.setItem('atlas_alta_cargo_return_page', returnPage);
      } else {
        sessionStorage.removeItem('atlas_alta_cargo_return_page');
      }
    }

    if (page === 'tramites' || page === 'designacion') {
      if (data?.redesignacion) {
        setRedesignacionData(data);
        sessionStorage.setItem('atlas_redesignacion_data', JSON.stringify(data));
        setTramitesTab('designaciones');
        sessionStorage.setItem('atlas_tramites_tab', 'designaciones');
        setRenunciasInitialEstado('');
      } else {
        setRedesignacionData(null);
        sessionStorage.removeItem('atlas_redesignacion_data');
        if (data?.tab === 'licencias' || data?.tab === 'designaciones' || data?.tab === 'renuncias') {
          setTramitesTab(data.tab);
          sessionStorage.setItem('atlas_tramites_tab', data.tab);
        }
        setRenunciasInitialEstado(
          typeof data?.renunciasEstado === 'string' ? data.renunciasEstado : ''
        );
      }
    } else {
      setRedesignacionData(null);
      setRenunciasInitialEstado('');
      sessionStorage.removeItem('atlas_redesignacion_data');
    }


    if (page === 'renuncia_detalle' && data) {
      const id = typeof data === 'number' ? data : Number(data?.renunciaId ?? data?.id);
      if (Number.isFinite(id) && id > 0) {
        setSelectedRenunciaId(id);
        sessionStorage.setItem('atlas_selected_renuncia_id', String(id));
      }
    }

    if (page === 'licencia_detalle' && data) {
      setSelectedLicencia(data);
      sessionStorage.setItem('atlas_selected_licencia', JSON.stringify(data));
      updateListadoTab('licencias');
    }

    if (page === 'listado') {
      if (data?.tab) {
        updateListadoTab(data.tab);
      }
      if (Array.isArray(data?.filters)) {
        setListadoInitialFilters(data.filters);
        sessionStorage.setItem('atlas_listado_initial_filters', JSON.stringify(data.filters));
      } else {
        setListadoInitialFilters(null);
        sessionStorage.removeItem('atlas_listado_initial_filters');
      }
    }

    if (page === 'historial') {
      if (data?.responsable?.id && data?.responsable?.label) {
        setHistorialInitialResponsable(data.responsable);
        sessionStorage.setItem('atlas_historial_initial_responsable', JSON.stringify(data.responsable));
        setHistorialInitialTab('cambios');
      } else {
        setHistorialInitialResponsable(null);
        sessionStorage.removeItem('atlas_historial_initial_responsable');
        if (data?.tab === 'usuarios' || data?.tab === 'cambios' || data?.tab === 'tramites') {
          setHistorialInitialTab(data.tab);
        } else {
          setHistorialInitialTab('cambios');
        }
      }
    }
  };

  const handleNavigateRef = useRef(handleNavigate);
  useEffect(() => {
    handleNavigateRef.current = handleNavigate;
  });

  useEffect(() => {
    const onGlobalNavigate = (event: Event) => {
      const customEvent = event as CustomEvent<{ page?: Page; data?: unknown }>;
      if (customEvent.detail?.page) {
        handleNavigateRef.current(customEvent.detail.page, customEvent.detail.data);
      }
    };
    window.addEventListener(ATLAS_NAVIGATE_EVENT, onGlobalNavigate);
    return () => window.removeEventListener(ATLAS_NAVIGATE_EVENT, onGlobalNavigate);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      document.title = 'Iniciar Sesión | ATLAS';
      return;
    }
    const titles: Partial<Record<Page, string>> = {
      inicio: 'Inicio | ATLAS',
      listado: 'Listado | ATLAS',
      tramites: 'Trámites | ATLAS',
      designacion: 'Designación | ATLAS',
      gestion: 'Gestión | ATLAS',
      vencimientos: 'Vencimientos | ATLAS',
      historial: 'Historial | ATLAS',
      alertas: 'Alertas de Corrección | ATLAS',
      perfil: 'Mi Perfil | ATLAS',
      solicitar_licencia: 'Solicitar Licencia | ATLAS',
    };
    document.title = titles[activePage] || 'ATLAS';
  }, [isAuthenticated, activePage]);

  if (isAuthenticated) {
    const renderContent = () => {
      if (isDocente()) {
        if (activePage === 'renuncia_detalle' && selectedRenunciaId !== null) {
          return (
            <RenunciaDetallePage
              renunciaId={selectedRenunciaId}
              onBack={() => handleNavigate('inicio')}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
            />
          );
        }
        if (activePage === 'solicitar_licencia') {
          return <SolicitarLicencia onLogout={handleLogout} onNavigate={handleNavigate} />;
        }
        if (activePage === 'perfil') {
          return <Perfil onLogout={handleLogout} onNavigate={handleNavigate} />;
        }
        return <InicioDocente onLogout={handleLogout} onNavigate={handleNavigate} />;
      }

      switch (activePage) {
        case 'listado':
          return (
            <Listado
              key={listadoInitialFilters ? listadoInitialFilters.join('|') : 'default'}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              initialTab={listadoTab}
              initialFilters={listadoInitialFilters}
              onTabChange={updateListadoTab}
            />
          );

        case 'docente_detalle':
          return selectedDocente ? (
            <DocenteDetalle
              docente={selectedDocente}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
            />
          ) : (
            <Listado
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              initialTab="docentes"
              onTabChange={updateListadoTab}
            />
          );

        case 'cargo_detalle':
          return selectedCargo ? (
            <CargoDetalle
              cargo={selectedCargo}
              previousCargo={cargoHistory.length > 0 ? cargoHistory[cargoHistory.length - 1] : null}
              onBack={handleBackCargo}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
            />
          ) : (
            <Listado
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              initialTab="cargos"
              onTabChange={updateListadoTab}
            />
          );

        case 'licencia_detalle':
          return selectedLicencia ? (
            <LicenciaDetalle
              licencia={selectedLicencia}
              onBack={() => handleNavigate('listado', { tab: 'licencias' })}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
            />
          ) : (
            <Listado
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              initialTab="licencias"
              onTabChange={updateListadoTab}
            />
          );

        case 'nuevo_usuario':
          return (
            <AltaUsuario
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate(newUserReturnPage || 'gestion')}
              initialRol={newUserInitialRole || undefined}
            />
          );

        case 'alta_cargo':
          return (
            <AltaCargo
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate(altaCargoReturnPage || 'gestion')}
            />
          );

        case 'alta_materia':
          return (
            <AltaMateria
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'modificar_materia':
          return (
            <ModificarMateria
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'baja_materia':
          return (
            <BajaMateria
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'modificar_cargo':
          return (
            <ModificarCargo
              initialCargo={selectedCargo}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'modificar_usuario':
        case 'modificar_docente':
          return (
            <ModificarUsuario
              initialDocente={selectedDocente}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'baja_usuario':
          return (
            <BajaUsuario
              initialUsuario={selectedDocente}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'baja_cargo':
          if (!isGlobalAdmin()) {
            return <Gestion onLogout={handleLogout} onNavigate={handleNavigate} />;
          }
          return (
            <BajaCargo
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'alta_catedra':
          return (
            <AltaCatedra
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'modificar_catedra':
          return (
            <ModificarCatedra
              initialCatedra={selectedCatedra}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'baja_catedra':
          return (
            <BajaCatedra
              initialCatedra={selectedCatedra}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'gestion':
          return <Gestion onLogout={handleLogout} onNavigate={handleNavigate} />;

        case 'vencimientos':
          return (
            <Vencimientos
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'renuncia_detalle':
          return selectedRenunciaId !== null ? (
            <RenunciaDetallePage
              renunciaId={selectedRenunciaId}
              onBack={() => handleNavigate('tramites', { tab: 'renuncias' })}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
            />
          ) : (
            <Designacion
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('inicio')}
              initialTab="renuncias"
              onTabChange={updateTramitesTab}
            />
          );

        case 'tramites':
        case 'designacion':
          return (
            <Designacion
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate(redesignacionData ? 'vencimientos' : 'inicio')}
              redesignacionData={redesignacionData}
              onClearRedesignacion={() => {
                setRedesignacionData(null);
                sessionStorage.removeItem('atlas_redesignacion_data');
              }}
              initialTab={tramitesTab}
              initialRenunciasEstado={renunciasInitialEstado}
              onTabChange={updateTramitesTab}
            />
          );

        case 'historial':
          if (isDocente()) {
            return <Perfil onLogout={handleLogout} onNavigate={handleNavigate} />;
          }
          return (
            <Historial
              key={`${historialInitialTab}-${historialInitialResponsable ? historialInitialResponsable.id : 'default'}`}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              initialResponsable={historialInitialResponsable}
              initialTab={historialInitialTab}
            />
          );

        case 'alertas':
          if (!(isGlobalAdmin() || isUnitAdmin())) {
            return <Inicio onLogout={handleLogout} onNavigate={handleNavigate} />;
          }
          return (
            <AlertasCorreccion
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onBack={() => handleNavigate('gestion')}
            />
          );

        case 'perfil':
          return <Perfil onLogout={handleLogout} onNavigate={handleNavigate} />;

        case 'solicitar_licencia':
          if (!isDocente()) {
            return <Inicio onLogout={handleLogout} onNavigate={handleNavigate} />;
          }
          return <SolicitarLicencia onLogout={handleLogout} onNavigate={handleNavigate} />;

        case 'inicio':
        default:
          return <Inicio onLogout={handleLogout} onNavigate={handleNavigate} />;
      }
    };

    return (
      <>
        {renderContent()}
        <IdleTimeoutModal onLogout={handleLogout} warningSeconds={60} />
        <ChangePasswordModal
          open={mustChangePassword}
          mandatory
          onLogout={handleLogout}
          onSuccess={() => setMustChangePasswordState(false)}
        />
      </>
    );
  }

  return <Login onLogin={handleLogin} />
}

export default App

