import { useState, useEffect, useMemo, useCallback, type KeyboardEvent } from 'react';
import './Historial.css';
import Sidebar from '../../components/Sidebar';
import Topbar from '../../components/Topbar';
import FilterBar, { type FilterCategory, type FilterOption } from '../../components/FilterBar';
import ExportButton from '../../components/ExportButton';
import ImportarUsuariosModal from '../../components/ImportarUsuariosModal';
import { FiChevronLeft, FiChevronRight, FiChevronsLeft, FiChevronsRight, FiChevronUp, FiChevronDown, FiShieldOff, FiUpload } from 'react-icons/fi';
import { canImportUsers, isAuditor, isDocente, isGlobalAdmin, isUnitAdmin } from '../../utils/auth';
import UsuariosHistorialTable from './UsuariosHistorialTable';
import TramitesHistorialTable from './TramitesHistorialTable';
import {
  type PageResponse,
  type UsuarioHistorialDTO,
  type UsuarioSortColumn,
  type UsuarioSortConfig,
  USUARIO_HISTORIAL_ESTADO_OPTIONS,
  USUARIO_HISTORIAL_ROL_OPTIONS,
  formatUsuarioNombre,
  getRolFilterLabel,
} from './usuarioHistorial.types';
import {
  type TramiteResponseDTO,
  type TramiteSortColumn,
  type TramiteSortConfig,
  ESTADO_TRAMITE_OPTIONS,
  TIPO_TRAMITE_OPTIONS,
  formatTramiteResponsable,
  getEstadoTramiteLabel,
  getTipoTramiteLabel,
} from './tramiteHistorial.types';

interface UsuarioResumen {
  id: number;
  username: string;
  nombre?: string;
  apellido?: string;
}

interface CambioRecord {
  id: number;
  fechaHora: string;
  usuarioResponsable?: UsuarioResumen | null;
  categoria?: string | null;
  campoAfectado?: string | null;
  valorAnterior?: string | null;
  valorNuevo?: string | null;
  tipoOperacion?: 'ALTA' | 'MODIFICACION' | 'BAJA' | string | null;
  usuarioAfectadoId?: number | null;
  usuarioAfectadoNombreCompleto?: string | null;
  unidadId?: number | null;
}

export type HistorialTab = 'usuarios' | 'cambios' | 'tramites';

const HISTORIAL_TABS: HistorialTab[] = ['usuarios', 'cambios', 'tramites'];

type SortColumn =
  | 'fechaHora'
  | 'responsable'
  | 'usuarioAfectado'
  | 'categoria'
  | 'campoAfectado'
  | 'valorAnterior'
  | 'valorNuevo'
  | 'tipoOperacion';

type SortDirection = 'asc' | 'desc';

interface SortConfig {
  column: SortColumn;
  direction: SortDirection;
}

interface HistorialProps {
  onLogout?: () => void;
  onNavigate?: (page: any, data?: any) => void;
  initialResponsable?: { id: string; label: string } | null;
  initialTab?: HistorialTab;
}

const calculateRowsPerPage = (height: number): number => {
  if (height < 700) {
    return 6;
  } else if (height < 900) {
    return 8;
  } else {
    return 12;
  }
};

const CATEGORIAS_OPTIONS: FilterOption[] = [
  { id: 'Docente', label: 'Docente' },
  { id: 'Designación', label: 'Designación' },
  { id: 'Cargo', label: 'Cargo' },
  { id: 'Función', label: 'Función' },
  { id: 'Licencia', label: 'Licencia' },
  { id: 'Renuncia', label: 'Renuncia' },
  { id: 'Subrogancia', label: 'Subrogancia' },
  { id: 'Unidad', label: 'Unidad' },
  { id: 'Materia', label: 'Materia' },
  { id: 'Cátedra', label: 'Cátedra' },
  { id: 'Usuario', label: 'Usuario' }
];

const OPERACION_OPTIONS: FilterOption[] = [
  { id: 'ALTA', label: 'Alta' },
  { id: 'MODIFICACION', label: 'Modificación' },
  { id: 'BAJA', label: 'Baja' }
];

export default function Historial({
  onLogout,
  onNavigate,
  initialResponsable = null,
  initialTab,
}: HistorialProps) {
  const canAccessHistorial = useMemo(
    () => !isDocente() && (isGlobalAdmin() || isUnitAdmin() || isAuditor()),
    []
  );

  const canFilterByUnidad = useMemo(() => {
    return isGlobalAdmin() || isAuditor();
  }, []);

  const userCanImport = useMemo(() => canImportUsers(), []);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<HistorialTab>(() => {
    if (initialResponsable) return 'cambios';
    return initialTab || 'cambios';
  });

  // Cambios tab state
  const [appliedFilters, setAppliedFilters] = useState<string[]>(() =>
    initialResponsable ? [`Responsable: ${initialResponsable.label}`] : []
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [responsablesOptions, setResponsablesOptions] = useState<FilterOption[]>(() =>
    initialResponsable ? [initialResponsable] : []
  );
  const [unidadesOptions, setUnidadesOptions] = useState<FilterOption[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [cambiosData, setCambiosData] = useState<CambioRecord[]>([]);
  const [sortConfig, setSortConfig] = useState<SortConfig | null>(null);

  // Usuarios historial (RF-38) tab state
  const [usuariosSearch, setUsuariosSearch] = useState('');
  const [debouncedUsuariosSearch, setDebouncedUsuariosSearch] = useState('');
  const [usuariosEstado, setUsuariosEstado] = useState('');
  const [usuariosRol, setUsuariosRol] = useState('');
  const [usuariosUnidadId, setUsuariosUnidadId] = useState('');
  const [usuariosPage, setUsuariosPage] = useState(0);
  const [usuariosTotalElements, setUsuariosTotalElements] = useState(0);
  const [usuariosTotalPages, setUsuariosTotalPages] = useState(1);
  const [isLoadingUsuarios, setIsLoadingUsuarios] = useState(false);
  const [usuariosData, setUsuariosData] = useState<UsuarioHistorialDTO[]>([]);
  const [usuariosSortConfig, setUsuariosSortConfig] = useState<UsuarioSortConfig | null>(null);
  const [usuariosError, setUsuariosError] = useState<string | null>(null);
  const [usuariosRetryTick, setUsuariosRetryTick] = useState(0);

  // Trámites historial (RF-40) tab state
  const [tramitesSearch, setTramitesSearch] = useState('');
  const [debouncedTramitesSearch, setDebouncedTramitesSearch] = useState('');
  const [tramitesTipo, setTramitesTipo] = useState('');
  const [tramitesEstado, setTramitesEstado] = useState('');
  const [tramitesResponsableId, setTramitesResponsableId] = useState('');
  const [tramitesUnidadId, setTramitesUnidadId] = useState('');
  const [tramitesFechaDesde, setTramitesFechaDesde] = useState('');
  const [tramitesFechaHasta, setTramitesFechaHasta] = useState('');
  const [tramitesPage, setTramitesPage] = useState(0);
  const [tramitesTotalElements, setTramitesTotalElements] = useState(0);
  const [tramitesTotalPages, setTramitesTotalPages] = useState(1);
  const [isLoadingTramites, setIsLoadingTramites] = useState(false);
  const [tramitesData, setTramitesData] = useState<TramiteResponseDTO[]>([]);
  const [tramitesSortConfig, setTramitesSortConfig] = useState<TramiteSortConfig | null>(null);
  const [tramitesError, setTramitesError] = useState<string | null>(null);
  const [tramitesRetryTick, setTramitesRetryTick] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedUsuariosSearch((prev) => {
        if (prev !== usuariosSearch) {
          setUsuariosPage(0);
        }
        return usuariosSearch;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [usuariosSearch]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedTramitesSearch((prev) => {
        if (prev !== tramitesSearch) {
          setTramitesPage(0);
        }
        return tramitesSearch;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [tramitesSearch]);

  const [rowsPerPage, setRowsPerPage] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      return calculateRowsPerPage(window.innerHeight);
    }
    return 12;
  });

  useEffect(() => {
    const handleResize = () => {
      const nextRows = calculateRowsPerPage(window.innerHeight);
      setRowsPerPage((prev) => {
        if (prev !== nextRows) {
          setCurrentPage(1);
          setUsuariosPage(0);
          setTramitesPage(0);
        }
        return nextRows;
      });
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!canAccessHistorial) {
      return;
    }

    const fetchResponsables = async () => {
      try {
        const token = localStorage.getItem('token');
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
        const response = await fetch(
          `${import.meta.env.VITE_API_URL || 'http://localhost:8081'}/api/usuarios?page=0&size=100`,
          { headers }
        );
        if (response.status === 401) {
          if (onLogout) onLogout();
          return;
        }
        if (response.ok) {
          const data = await response.json();
          const list = Array.isArray(data?.content) ? data.content : Array.isArray(data) ? data : [];
          const mapped: FilterOption[] = list.map((u: any) => {
            const id = (u.id ?? u.usuarioId)?.toString() || '';
            const fullName =
              u.apellido && u.nombre
                ? `${u.apellido}, ${u.nombre}`
                : u.nombre || u.apellido || u.username || `Usuario #${id}`;
            return { id, label: fullName };
          });
          if (initialResponsable) {
            const existing = mapped.find((opt) => opt.id === initialResponsable.id);
            if (existing) {
              if (existing.label !== initialResponsable.label) {
                setAppliedFilters((prev) =>
                  prev.map((f) =>
                    f === `Responsable: ${initialResponsable.label}`
                      ? `Responsable: ${existing.label}`
                      : f
                  )
                );
              }
            } else {
              mapped.unshift(initialResponsable);
            }
          }
          setResponsablesOptions(mapped);
        }
      } catch (err) {
        console.error('Error fetching usuarios for filter:', err);
      }
    };

    fetchResponsables();
  }, [canAccessHistorial, onLogout, initialResponsable]);

  useEffect(() => {
    if (!canAccessHistorial || !canFilterByUnidad) {
      return;
    }

    const fetchUnidades = async () => {
      try {
        const token = localStorage.getItem('token');
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
        const response = await fetch(
          `${import.meta.env.VITE_API_URL || 'http://localhost:8081'}/api/unidades`,
          { headers }
        );
        if (response.status === 401) {
          if (onLogout) onLogout();
          return;
        }
        if (response.ok) {
          const data = await response.json();
          const list = Array.isArray(data?.content) ? data.content : Array.isArray(data) ? data : [];
          const mapped: FilterOption[] = list
            .map((u: { id?: number | string; unidadId?: number | string; unidadNombre?: string; nombre?: string; descripcion?: string }) => {
              const id = (u.id ?? u.unidadId)?.toString() || '';
              const label = u.unidadNombre || u.nombre || u.descripcion || `Unidad #${id}`;
              return { id, label };
            })
            .filter((opt: FilterOption) => Boolean(opt.id))
            .sort((a: FilterOption, b: FilterOption) =>
              a.label.localeCompare(b.label, 'es', { sensitivity: 'base' })
            );
          setUnidadesOptions(mapped);
        }
      } catch (err) {
        console.error('Error fetching unidades for filter:', err);
      }
    };

    fetchUnidades();
  }, [canAccessHistorial, canFilterByUnidad, onLogout]);

  const availableFilters: FilterCategory[] = useMemo(() => {
    if (activeTab !== 'cambios') {
      return [];
    }
    const filters: FilterCategory[] = [
      {
        id: 'tipoOperacion',
        name: 'Operación',
        options: OPERACION_OPTIONS
      },
      {
        id: 'categoria',
        name: 'Categoría',
        options: CATEGORIAS_OPTIONS
      }
    ];
    if (responsablesOptions.length > 0) {
      filters.push({
        id: 'usuarioId',
        name: 'Responsable',
        options: responsablesOptions
      });
    }
    if (canFilterByUnidad && unidadesOptions.length > 0) {
      filters.push({
        id: 'unidadId',
        name: 'Unidad',
        options: unidadesOptions
      });
    }
    return filters;
  }, [activeTab, responsablesOptions, canFilterByUnidad, unidadesOptions]);

  const handleAddFilter = (newFilter: string) => {
    const [categoryName] = newFilter.split(': ');
    // Replace any existing filter of the same category since backend expects single values per filter param
    setAppliedFilters((prev) => {
      const withoutSameCategory = prev.filter((f) => !f.startsWith(`${categoryName}: `));
      return [...withoutSameCategory, newFilter];
    });
    setCurrentPage(1);
  };

  const handleRemoveFilter = (filterToRemove: string) => {
    setAppliedFilters((prev) => prev.filter((f) => f !== filterToRemove));
    setCurrentPage(1);
  };

  const handleTabChange = (tab: HistorialTab) => {
    setActiveTab(tab);
    setCurrentPage(1);
    setUsuariosPage(0);
    setTramitesPage(0);
    setExportError(null);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIdx = HISTORIAL_TABS.indexOf(activeTab);
    if (currentIdx === -1) return;

    let nextIdx: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIdx = (currentIdx + 1) % HISTORIAL_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIdx = (currentIdx - 1 + HISTORIAL_TABS.length) % HISTORIAL_TABS.length;
    } else if (event.key === 'Home') {
      nextIdx = 0;
    } else if (event.key === 'End') {
      nextIdx = HISTORIAL_TABS.length - 1;
    }

    if (nextIdx !== null) {
      event.preventDefault();
      const nextTab = HISTORIAL_TABS[nextIdx];
      handleTabChange(nextTab);
      const nextButton = document.getElementById(`historial-tab-${nextTab}`);
      nextButton?.focus();
    }
  };

  const usuariosAvailableFilters: FilterCategory[] = useMemo(() => {
    const filters: FilterCategory[] = [
      {
        id: 'estado',
        name: 'Estado',
        options: USUARIO_HISTORIAL_ESTADO_OPTIONS.map((opt) => ({
          id: opt.value,
          label: opt.label,
        })),
      },
      {
        id: 'rol',
        name: 'Rol',
        options: USUARIO_HISTORIAL_ROL_OPTIONS.map((opt) => ({
          id: opt.value,
          label: opt.label,
        })),
      },
    ];
    if (canFilterByUnidad && unidadesOptions.length > 0) {
      filters.push({
        id: 'unidadId',
        name: 'Unidad',
        options: unidadesOptions,
      });
    }
    return filters;
  }, [canFilterByUnidad, unidadesOptions]);

  const usuariosAppliedFilters: string[] = useMemo(() => {
    const chips: string[] = [];
    if (usuariosEstado) {
      chips.push(`Estado: ${usuariosEstado}`);
    }
    if (usuariosRol) {
      chips.push(`Rol: ${getRolFilterLabel(usuariosRol)}`);
    }
    if (canFilterByUnidad && usuariosUnidadId) {
      const unidadLabel =
        unidadesOptions.find((opt) => opt.id === usuariosUnidadId)?.label || usuariosUnidadId;
      chips.push(`Unidad: ${unidadLabel}`);
    }
    return chips;
  }, [usuariosEstado, usuariosRol, canFilterByUnidad, usuariosUnidadId, unidadesOptions]);

  const handleAddUsuariosFilter = useCallback(
    (newFilter: string) => {
      const separatorIdx = newFilter.indexOf(': ');
      if (separatorIdx === -1) return;
      const categoryName = newFilter.slice(0, separatorIdx);
      const optionLabel = newFilter.slice(separatorIdx + 2);
      const category = usuariosAvailableFilters.find((c) => c.name === categoryName);
      if (!category) return;
      const option = category.options.find((o) => o.label === optionLabel);
      if (!option) return;

      if (category.id === 'estado') {
        setUsuariosEstado(option.id);
      } else if (category.id === 'rol') {
        setUsuariosRol(option.id);
      } else if (category.id === 'unidadId' && canFilterByUnidad) {
        setUsuariosUnidadId(option.id);
      }
      setUsuariosPage(0);
    },
    [usuariosAvailableFilters, canFilterByUnidad]
  );

  const handleRemoveUsuariosFilter = useCallback((filterToRemove: string) => {
    if (filterToRemove.startsWith('Estado: ')) {
      setUsuariosEstado('');
    } else if (filterToRemove.startsWith('Rol: ')) {
      setUsuariosRol('');
    } else if (filterToRemove.startsWith('Unidad: ')) {
      setUsuariosUnidadId('');
    }
    setUsuariosPage(0);
  }, []);

  const handleClearUsuariosFilters = useCallback(() => {
    setUsuariosSearch('');
    setDebouncedUsuariosSearch('');
    setUsuariosEstado('');
    setUsuariosRol('');
    setUsuariosUnidadId('');
    setUsuariosPage(0);
  }, []);

  const hasActiveUsuariosFilters = Boolean(
    usuariosSearch.trim() ||
      usuariosEstado ||
      usuariosRol ||
      (canFilterByUnidad && usuariosUnidadId)
  );

  const tramitesAvailableFilters: FilterCategory[] = useMemo(() => {
    const filters: FilterCategory[] = [
      {
        id: 'tipoTramite',
        name: 'Tipo de trámite',
        options: TIPO_TRAMITE_OPTIONS.map((opt) => ({
          id: opt.value,
          label: opt.label,
        })),
      },
      {
        id: 'estado',
        name: 'Estado',
        options: ESTADO_TRAMITE_OPTIONS.map((opt) => ({
          id: opt.value,
          label: opt.label,
        })),
      },
    ];
    if (responsablesOptions.length > 0) {
      filters.push({
        id: 'usuarioResponsableId',
        name: 'Responsable',
        options: responsablesOptions,
      });
    }
    if (canFilterByUnidad && unidadesOptions.length > 0) {
      filters.push({
        id: 'unidadId',
        name: 'Unidad',
        options: unidadesOptions,
      });
    }
    return filters;
  }, [responsablesOptions, canFilterByUnidad, unidadesOptions]);

  const tramitesAppliedFilters: string[] = useMemo(() => {
    const chips: string[] = [];
    if (tramitesTipo) {
      chips.push(`Tipo de trámite: ${getTipoTramiteLabel(tramitesTipo)}`);
    }
    if (tramitesEstado) {
      chips.push(`Estado: ${getEstadoTramiteLabel(tramitesEstado)}`);
    }
    if (tramitesResponsableId) {
      const respLabel =
        responsablesOptions.find((opt) => opt.id === tramitesResponsableId)?.label ||
        tramitesResponsableId;
      chips.push(`Responsable: ${respLabel}`);
    }
    if (canFilterByUnidad && tramitesUnidadId) {
      const unidadLabel =
        unidadesOptions.find((opt) => opt.id === tramitesUnidadId)?.label || tramitesUnidadId;
      chips.push(`Unidad: ${unidadLabel}`);
    }
    return chips;
  }, [
    tramitesTipo,
    tramitesEstado,
    tramitesResponsableId,
    responsablesOptions,
    canFilterByUnidad,
    tramitesUnidadId,
    unidadesOptions,
  ]);

  const handleAddTramitesFilter = useCallback(
    (newFilter: string) => {
      const separatorIdx = newFilter.indexOf(': ');
      if (separatorIdx === -1) return;
      const categoryName = newFilter.slice(0, separatorIdx);
      const optionLabel = newFilter.slice(separatorIdx + 2);
      const category = tramitesAvailableFilters.find((c) => c.name === categoryName);
      if (!category) return;
      const option = category.options.find((o) => o.label === optionLabel);
      if (!option) return;

      if (category.id === 'tipoTramite') {
        setTramitesTipo(option.id);
      } else if (category.id === 'estado') {
        setTramitesEstado(option.id);
      } else if (category.id === 'usuarioResponsableId') {
        setTramitesResponsableId(option.id);
      } else if (category.id === 'unidadId' && canFilterByUnidad) {
        setTramitesUnidadId(option.id);
      }
      setTramitesPage(0);
    },
    [tramitesAvailableFilters, canFilterByUnidad]
  );

  const handleRemoveTramitesFilter = useCallback((filterToRemove: string) => {
    if (filterToRemove.startsWith('Tipo de trámite: ')) {
      setTramitesTipo('');
    } else if (filterToRemove.startsWith('Estado: ')) {
      setTramitesEstado('');
    } else if (filterToRemove.startsWith('Responsable: ')) {
      setTramitesResponsableId('');
    } else if (filterToRemove.startsWith('Unidad: ')) {
      setTramitesUnidadId('');
    }
    setTramitesPage(0);
  }, []);

  const handleClearTramitesFilters = useCallback(() => {
    setTramitesSearch('');
    setDebouncedTramitesSearch('');
    setTramitesTipo('');
    setTramitesEstado('');
    setTramitesResponsableId('');
    setTramitesUnidadId('');
    setTramitesFechaDesde('');
    setTramitesFechaHasta('');
    setTramitesPage(0);
  }, []);

  const hasInvalidTramitesDateRange = Boolean(
    tramitesFechaDesde && tramitesFechaHasta && tramitesFechaDesde > tramitesFechaHasta
  );

  const hasActiveTramitesFilters = Boolean(
    tramitesSearch.trim() ||
      tramitesTipo ||
      tramitesEstado ||
      tramitesResponsableId ||
      (canFilterByUnidad && tramitesUnidadId) ||
      tramitesFechaDesde ||
      tramitesFechaHasta
  );

  const isSorting = sortConfig !== null;
  const fetchPage = isSorting ? 0 : currentPage - 1;
  const fetchSize = isSorting ? 1000 : rowsPerPage;

  useEffect(() => {
    if (!canAccessHistorial || activeTab !== 'cambios') {
      setErrorMessage(null);
      return;
    }

    if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) {
      setErrorMessage('La fecha "Desde" no puede ser posterior a la fecha "Hasta".');
      setCambiosData([]);
      setTotalElements(0);
      setTotalPages(1);
      return;
    }

    const controller = new AbortController();

    const fetchCambios = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const buildParams = (pageNum: number, sizeNum: number) => {
          const params = new URLSearchParams({
            page: pageNum.toString(),
            size: sizeNum.toString()
          });

          if (debouncedSearchTerm.trim()) {
            params.append('usuarioAfectado', debouncedSearchTerm.trim());
          }
          if (fechaDesde) {
            params.append('fechaDesde', fechaDesde);
          }
          if (fechaHasta) {
            params.append('fechaHasta', fechaHasta);
          }

          appliedFilters.forEach((filter) => {
            const separatorIdx = filter.indexOf(': ');
            if (separatorIdx === -1) return;
            const categoryName = filter.slice(0, separatorIdx);
            const optionLabel = filter.slice(separatorIdx + 2);
            const category = availableFilters.find((c) => c.name === categoryName);
            if (!category) return;
            const option = category.options.find((o) => o.label === optionLabel);
            if (!option) return;
            params.append(category.id, option.id);
          });

          return params;
        };

        const token = localStorage.getItem('token');
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';

        const response = await fetch(
          `${apiUrl}/api/cambios?${buildParams(fetchPage, fetchSize).toString()}`,
          { headers, signal: controller.signal }
        );

        if (response.ok) {
          const data = await response.json();
          let items: CambioRecord[] = data.content || [];

          if (isSorting && (data.totalPages || 1) > 1) {
            const remainingPages = Array.from({ length: data.totalPages - 1 }, (_, i) => i + 1);
            const remainingResponses = await Promise.all(
              remainingPages.map((p) =>
                fetch(`${apiUrl}/api/cambios?${buildParams(p, fetchSize).toString()}`, {
                  headers,
                  signal: controller.signal
                }).then((res) => (res.ok ? res.json() : { content: [] }))
              )
            );
            for (const pageData of remainingResponses) {
              if (Array.isArray(pageData.content)) {
                items = items.concat(pageData.content);
              }
            }
          }

          setCambiosData(items);
          setTotalElements(isSorting ? items.length : (data.totalElements || 0));
          setTotalPages(isSorting ? Math.max(1, Math.ceil(items.length / rowsPerPage)) : Math.max(1, data.totalPages || 1));
        } else if (response.status === 401) {
          if (onLogout) onLogout();
        } else if (response.status === 403) {
          setErrorMessage('No tiene permisos para consultar el historial de cambios.');
          setCambiosData([]);
          setTotalElements(0);
          setTotalPages(1);
        } else if (response.status === 400) {
          setErrorMessage('Los filtros ingresados no son válidos. Verifique el rango de fechas.');
          setCambiosData([]);
          setTotalElements(0);
          setTotalPages(1);
        } else {
          setErrorMessage('Ocurrió un error al cargar el historial de cambios.');
          setCambiosData([]);
          setTotalElements(0);
          setTotalPages(1);
        }
      } catch (error: any) {
        if (error?.name === 'AbortError') return;
        console.error('Error fetching cambios:', error);
        setErrorMessage('No se pudo conectar con el servidor para obtener el historial de cambios.');
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchCambios();
    return () => controller.abort();
  }, [canAccessHistorial, activeTab, fetchPage, fetchSize, isSorting, debouncedSearchTerm, fechaDesde, fechaHasta, appliedFilters, availableFilters, onLogout]);

  const isSortingUsuarios = usuariosSortConfig !== null;
  const usuariosFetchPage = isSortingUsuarios ? 0 : usuariosPage;
  const usuariosFetchSize = isSortingUsuarios ? 1000 : rowsPerPage;

  useEffect(() => {
    if (!canAccessHistorial || activeTab !== 'usuarios') {
      return;
    }

    const controller = new AbortController();

    const fetchUsuariosHistorial = async () => {
      setIsLoadingUsuarios(true);
      setUsuariosError(null);
      try {
        const buildUsuariosParams = (pageNum: number, sizeNum: number) => {
          const params = new URLSearchParams({
            page: String(pageNum),
            size: String(sizeNum),
          });

          const trimmedSearch = debouncedUsuariosSearch.trim();
          if (trimmedSearch) {
            params.append('search', trimmedSearch);
          }
          if (usuariosRol) {
            params.append('rol', usuariosRol);
          }
          if (usuariosEstado) {
            params.append('estado', usuariosEstado);
          }
          if (canFilterByUnidad && usuariosUnidadId) {
            params.append('unidadId', usuariosUnidadId);
          }
          return params;
        };

        const token = localStorage.getItem('token');
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';

        const response = await fetch(
          `${apiUrl}/api/usuarios/historial?${buildUsuariosParams(usuariosFetchPage, usuariosFetchSize).toString()}`,
          { headers, signal: controller.signal }
        );

        if (response.ok) {
          const data: PageResponse<UsuarioHistorialDTO> = await response.json();
          let items = Array.isArray(data?.content) ? data.content : [];

          if (isSortingUsuarios && (data?.totalPages || 1) > 1) {
            const remainingPages = Array.from({ length: data.totalPages - 1 }, (_, i) => i + 1);
            const remainingResponses = await Promise.all(
              remainingPages.map((p) =>
                fetch(
                  `${apiUrl}/api/usuarios/historial?${buildUsuariosParams(p, usuariosFetchSize).toString()}`,
                  { headers, signal: controller.signal }
                ).then((res) => (res.ok ? res.json() : { content: [] }))
              )
            );
            for (const pageData of remainingResponses) {
              if (Array.isArray(pageData?.content)) {
                items = items.concat(pageData.content);
              }
            }
          }

          const totalEl = isSortingUsuarios
            ? items.length
            : typeof data?.totalElements === 'number'
              ? data.totalElements
              : items.length;
          const totalPgs = isSortingUsuarios
            ? Math.max(1, Math.ceil(items.length / rowsPerPage))
            : Math.max(1, typeof data?.totalPages === 'number' ? data.totalPages : 1);

          if (!isSortingUsuarios && usuariosFetchPage > 0 && usuariosFetchPage >= totalPgs) {
            setUsuariosPage(Math.max(0, totalPgs - 1));
            return;
          }

          setUsuariosData(items);
          setUsuariosTotalElements(totalEl);
          setUsuariosTotalPages(totalPgs);
        } else if (response.status === 401) {
          if (onLogout) onLogout();
        } else if (response.status === 403) {
          setUsuariosError('No tiene permisos para consultar el historial de usuarios.');
          setUsuariosData([]);
          setUsuariosTotalElements(0);
          setUsuariosTotalPages(1);
        } else if (response.status === 400) {
          const errBody = await response.json().catch(() => null);
          const detail = errBody?.message || errBody?.error;
          setUsuariosError(
            typeof detail === 'string' && detail.trim()
              ? detail.trim()
              : 'Los filtros ingresados no son válidos.'
          );
          setUsuariosData([]);
          setUsuariosTotalElements(0);
          setUsuariosTotalPages(1);
        } else {
          setUsuariosError('Ocurrió un error al cargar el historial de usuarios.');
          setUsuariosData([]);
          setUsuariosTotalElements(0);
          setUsuariosTotalPages(1);
        }
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        console.error('Error fetching historial de usuarios:', error);
        setUsuariosError('No se pudo conectar con el servidor para obtener el historial de usuarios.');
        setUsuariosData([]);
        setUsuariosTotalElements(0);
        setUsuariosTotalPages(1);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingUsuarios(false);
        }
      }
    };

    fetchUsuariosHistorial();
    return () => controller.abort();
  }, [
    canAccessHistorial,
    activeTab,
    usuariosFetchPage,
    usuariosFetchSize,
    isSortingUsuarios,
    rowsPerPage,
    debouncedUsuariosSearch,
    usuariosRol,
    usuariosEstado,
    canFilterByUnidad,
    usuariosUnidadId,
    usuariosRetryTick,
    onLogout,
  ]);

  const isSortingTramites = tramitesSortConfig !== null;
  const tramitesFetchPage = isSortingTramites ? 0 : tramitesPage;
  const tramitesFetchSize = isSortingTramites ? 1000 : rowsPerPage;

  useEffect(() => {
    if (!canAccessHistorial || activeTab !== 'tramites' || hasInvalidTramitesDateRange) {
      return;
    }

    const controller = new AbortController();

    const fetchTramitesHistorial = async () => {
      setIsLoadingTramites(true);
      setTramitesError(null);
      try {
        const buildTramitesParams = (pageNum: number, sizeNum: number) => {
          const params = new URLSearchParams({
            page: String(pageNum),
            size: String(sizeNum),
          });

          const trimmedSearch = debouncedTramitesSearch.trim();
          if (trimmedSearch) {
            if (/^\d+$/.test(trimmedSearch)) {
              params.append('docenteId', trimmedSearch);
            } else {
              params.append('docente', trimmedSearch);
            }
          }
          if (tramitesTipo) {
            params.append('tipoTramite', tramitesTipo);
          }
          if (tramitesEstado) {
            params.append('estado', tramitesEstado);
          }
          if (tramitesResponsableId) {
            params.append('usuarioResponsableId', tramitesResponsableId);
          }
          if (canFilterByUnidad && tramitesUnidadId) {
            params.append('unidadId', tramitesUnidadId);
          }
          if (tramitesFechaDesde) {
            params.append('fechaDesde', tramitesFechaDesde);
          }
          if (tramitesFechaHasta) {
            params.append('fechaHasta', tramitesFechaHasta);
          }
          return params;
        };

        const token = localStorage.getItem('token');
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';

        const response = await fetch(
          `${apiUrl}/api/tramites?${buildTramitesParams(tramitesFetchPage, tramitesFetchSize).toString()}`,
          { headers, signal: controller.signal }
        );

        if (response.ok) {
          const data: PageResponse<TramiteResponseDTO> = await response.json();
          let items = Array.isArray(data?.content) ? data.content : [];

          if (isSortingTramites && (data?.totalPages || 1) > 1) {
            const remainingPages = Array.from({ length: data.totalPages - 1 }, (_, i) => i + 1);
            const remainingResponses = await Promise.all(
              remainingPages.map((p) =>
                fetch(
                  `${apiUrl}/api/tramites?${buildTramitesParams(p, tramitesFetchSize).toString()}`,
                  { headers, signal: controller.signal }
                ).then((res) => (res.ok ? res.json() : { content: [] }))
              )
            );
            for (const pageData of remainingResponses) {
              if (Array.isArray(pageData?.content)) {
                items = items.concat(pageData.content);
              }
            }
          }

          const totalEl = isSortingTramites
            ? items.length
            : typeof data?.totalElements === 'number'
              ? data.totalElements
              : items.length;
          const totalPgs = isSortingTramites
            ? Math.max(1, Math.ceil(items.length / rowsPerPage))
            : Math.max(1, typeof data?.totalPages === 'number' ? data.totalPages : 1);

          if (!isSortingTramites && tramitesFetchPage > 0 && tramitesFetchPage >= totalPgs) {
            setTramitesPage(Math.max(0, totalPgs - 1));
            return;
          }

          setTramitesData(items);
          setTramitesTotalElements(totalEl);
          setTramitesTotalPages(totalPgs);
        } else if (response.status === 401) {
          if (onLogout) onLogout();
        } else if (response.status === 403) {
          setTramitesError('No tiene permisos para consultar el historial de trámites.');
          setTramitesData([]);
          setTramitesTotalElements(0);
          setTramitesTotalPages(1);
        } else if (response.status === 400) {
          const errBody = await response.json().catch(() => null);
          const detail = errBody?.message || errBody?.error;
          setTramitesError(
            typeof detail === 'string' && detail.trim()
              ? detail.trim()
              : 'Los filtros ingresados no son válidos. Verifique el rango de fechas.'
          );
          setTramitesData([]);
          setTramitesTotalElements(0);
          setTramitesTotalPages(1);
        } else {
          setTramitesError('Ocurrió un error al cargar el historial de trámites.');
          setTramitesData([]);
          setTramitesTotalElements(0);
          setTramitesTotalPages(1);
        }
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        console.error('Error fetching historial de trámites:', error);
        setTramitesError('No se pudo conectar con el servidor para obtener el historial de trámites.');
        setTramitesData([]);
        setTramitesTotalElements(0);
        setTramitesTotalPages(1);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingTramites(false);
        }
      }
    };

    fetchTramitesHistorial();
    return () => controller.abort();
  }, [
    canAccessHistorial,
    activeTab,
    hasInvalidTramitesDateRange,
    tramitesFetchPage,
    tramitesFetchSize,
    isSortingTramites,
    rowsPerPage,
    debouncedTramitesSearch,
    tramitesTipo,
    tramitesEstado,
    tramitesResponsableId,
    canFilterByUnidad,
    tramitesUnidadId,
    tramitesFechaDesde,
    tramitesFechaHasta,
    tramitesRetryTick,
    onLogout,
  ]);

  const exportConfig = useMemo(() => {
    const params = new URLSearchParams();

    if (activeTab === 'usuarios') {
      const trimmedUsuariosSearch = usuariosSearch.trim();
      if (trimmedUsuariosSearch) {
        params.append('search', trimmedUsuariosSearch);
        params.append('filtros', `Búsqueda: ${trimmedUsuariosSearch}`);
      }
      if (usuariosEstado) {
        params.append('estado', usuariosEstado);
        params.append('filtros', `Estado: ${usuariosEstado}`);
      }
      if (usuariosRol) {
        params.append('rol', usuariosRol);
        params.append('filtros', `Rol: ${getRolFilterLabel(usuariosRol)}`);
      }
      if (canFilterByUnidad && usuariosUnidadId) {
        params.append('unidadId', usuariosUnidadId);
        const unidadLabel =
          unidadesOptions.find((opt) => opt.id === usuariosUnidadId)?.label || usuariosUnidadId;
        params.append('filtros', `Unidad: ${unidadLabel}`);
      }

      return {
        endpoint: '/api/usuarios/historial/exportar',
        fallbackBaseName: 'historial_usuarios',
        params,
        disabled: false,
      };
    }

    if (activeTab === 'tramites') {
      const trimmedTramitesSearch = tramitesSearch.trim();
      if (trimmedTramitesSearch) {
        if (/^\d+$/.test(trimmedTramitesSearch)) {
          params.append('docenteId', trimmedTramitesSearch);
          params.append('filtros', `Docente ID: ${trimmedTramitesSearch}`);
        } else {
          params.append('docente', trimmedTramitesSearch);
          params.append('filtros', `Docente: ${trimmedTramitesSearch}`);
        }
      }
      if (tramitesTipo) {
        params.append('tipoTramite', tramitesTipo);
        params.append('filtros', `Tipo de trámite: ${getTipoTramiteLabel(tramitesTipo)}`);
      }
      if (tramitesEstado) {
        params.append('estado', tramitesEstado);
        params.append('filtros', `Estado: ${getEstadoTramiteLabel(tramitesEstado)}`);
      }
      if (tramitesResponsableId) {
        params.append('usuarioResponsableId', tramitesResponsableId);
        const respLabel =
          responsablesOptions.find((opt) => opt.id === tramitesResponsableId)?.label ||
          tramitesResponsableId;
        params.append('filtros', `Responsable: ${respLabel}`);
      }
      if (canFilterByUnidad && tramitesUnidadId) {
        params.append('unidadId', tramitesUnidadId);
        const unidadLabel =
          unidadesOptions.find((opt) => opt.id === tramitesUnidadId)?.label || tramitesUnidadId;
        params.append('filtros', `Unidad: ${unidadLabel}`);
      }
      if (tramitesFechaDesde) {
        params.append('fechaDesde', tramitesFechaDesde);
        params.append('filtros', `Desde: ${tramitesFechaDesde}`);
      }
      if (tramitesFechaHasta) {
        params.append('fechaHasta', tramitesFechaHasta);
        params.append('filtros', `Hasta: ${tramitesFechaHasta}`);
      }

      return {
        endpoint: '/api/tramites/exportar',
        fallbackBaseName: 'historial_tramites',
        params,
        disabled: hasInvalidTramitesDateRange,
      };
    }

    const trimmedSearch = searchTerm.trim();
    if (trimmedSearch) {
      params.append('usuarioAfectado', trimmedSearch);
      params.append('filtros', `Búsqueda: ${trimmedSearch}`);
    }
    if (fechaDesde) {
      params.append('fechaDesde', fechaDesde);
      params.append('filtros', `Desde: ${fechaDesde}`);
    }
    if (fechaHasta) {
      params.append('fechaHasta', fechaHasta);
      params.append('filtros', `Hasta: ${fechaHasta}`);
    }

    appliedFilters.forEach((filter) => {
      const separatorIdx = filter.indexOf(': ');
      if (separatorIdx === -1) return;
      const categoryName = filter.slice(0, separatorIdx);
      const optionLabel = filter.slice(separatorIdx + 2);
      const category = availableFilters.find((c) => c.name === categoryName);
      if (!category) return;
      const option = category.options.find((o) => o.label === optionLabel);
      if (!option) return;
      params.append(category.id, option.id);
      params.append('filtros', filter);
    });

    const hasInvalidDateRange = Boolean(fechaDesde && fechaHasta && fechaDesde > fechaHasta);

    return {
      endpoint: '/api/cambios/exportar',
      fallbackBaseName: 'historial_cambios',
      params,
      disabled: hasInvalidDateRange,
    };
  }, [
    activeTab,
    searchTerm,
    fechaDesde,
    fechaHasta,
    appliedFilters,
    availableFilters,
    usuariosSearch,
    usuariosEstado,
    usuariosRol,
    canFilterByUnidad,
    usuariosUnidadId,
    unidadesOptions,
    responsablesOptions,
    tramitesSearch,
    tramitesTipo,
    tramitesEstado,
    tramitesResponsableId,
    tramitesUnidadId,
    tramitesFechaDesde,
    tramitesFechaHasta,
    hasInvalidTramitesDateRange,
  ]);

  const effectiveTotalPages = isSorting ? Math.max(1, Math.ceil(totalElements / rowsPerPage)) : totalPages;
  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = Math.min(startIndex + rowsPerPage, totalElements);

  const usuariosEffectiveTotalPages = isSortingUsuarios
    ? Math.max(1, Math.ceil(usuariosTotalElements / rowsPerPage))
    : usuariosTotalPages;
  const usuariosCurrentPage = usuariosPage + 1;
  const usuariosStartIndex = usuariosPage * rowsPerPage;
  const usuariosEndIndex = Math.min(usuariosStartIndex + rowsPerPage, usuariosTotalElements);

  const handleUsuariosSort = useCallback((column: UsuarioSortColumn) => {
    setUsuariosSortConfig((prev) => {
      if (!prev || prev.column !== column) {
        return { column, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { column, direction: 'desc' };
      }
      return null;
    });
    setUsuariosPage(0);
  }, []);

  const sortedUsuariosData = useMemo(() => {
    if (!usuariosSortConfig) return usuariosData;

    const { column, direction } = usuariosSortConfig;
    const multiplier = direction === 'asc' ? 1 : -1;

    const parseSortableTime = (raw?: string | null): number => {
      if (!raw || !raw.trim()) return NaN;
      const trimmed = raw.trim();
      const dateOnly = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (dateOnly) {
        return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])).getTime();
      }
      return new Date(trimmed).getTime();
    };

    return [...usuariosData].sort((a, b) => {
      if (column === 'fechaCreacion' || column === 'ultimoAcceso') {
        const timeA = parseSortableTime(column === 'fechaCreacion' ? a.fechaCreacion : a.ultimoAcceso);
        const timeB = parseSortableTime(column === 'fechaCreacion' ? b.fechaCreacion : b.ultimoAcceso);
        const validA = !Number.isNaN(timeA);
        const validB = !Number.isNaN(timeB);
        if (validA && validB) return (timeA - timeB) * multiplier;
        if (validA) return -1 * multiplier;
        if (validB) return 1 * multiplier;
        return 0;
      }

      const getTextValue = (record: UsuarioHistorialDTO): string => {
        switch (column) {
          case 'apellidoYNombre':
            return formatUsuarioNombre(record);
          case 'estado':
            return record.estado || '';
          case 'rol':
            return record.rol || '';
          case 'cargo':
            return record.cargo || '';
          case 'unidad':
            return record.unidad || '';
        }
      };

      const valA = getTextValue(a);
      const valB = getTextValue(b);
      return valA.localeCompare(valB, 'es', { numeric: true, sensitivity: 'base' }) * multiplier;
    });
  }, [usuariosData, usuariosSortConfig]);

  const displayedUsuariosData = useMemo(
    () =>
      isSortingUsuarios
        ? sortedUsuariosData.slice(usuariosStartIndex, usuariosStartIndex + rowsPerPage)
        : sortedUsuariosData,
    [isSortingUsuarios, sortedUsuariosData, usuariosStartIndex, rowsPerPage]
  );

  const effectiveTramitesError = hasInvalidTramitesDateRange
    ? 'La fecha "Desde" no puede ser posterior a la fecha "Hasta".'
    : tramitesError;
  const effectiveTramitesTotalElements = hasInvalidTramitesDateRange ? 0 : tramitesTotalElements;
  const tramitesEffectiveTotalPages = hasInvalidTramitesDateRange
    ? 1
    : isSortingTramites
      ? Math.max(1, Math.ceil(tramitesTotalElements / rowsPerPage))
      : tramitesTotalPages;
  const tramitesCurrentPage = tramitesPage + 1;
  const tramitesStartIndex = tramitesPage * rowsPerPage;
  const tramitesEndIndex = Math.min(tramitesStartIndex + rowsPerPage, effectiveTramitesTotalElements);

  const handleTramitesSort = useCallback((column: TramiteSortColumn) => {
    setTramitesSortConfig((prev) => {
      if (!prev || prev.column !== column) {
        return { column, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { column, direction: 'desc' };
      }
      return null;
    });
    setTramitesPage(0);
  }, []);

  const sortedTramitesData = useMemo(() => {
    if (!tramitesSortConfig) return tramitesData;

    const { column, direction } = tramitesSortConfig;
    const multiplier = direction === 'asc' ? 1 : -1;

    return [...tramitesData].sort((a, b) => {
      if (column === 'fechaHora') {
        const timeA = a.fechaHora ? new Date(a.fechaHora).getTime() : NaN;
        const timeB = b.fechaHora ? new Date(b.fechaHora).getTime() : NaN;
        const validA = !Number.isNaN(timeA);
        const validB = !Number.isNaN(timeB);
        if (validA && validB) {
          if (timeA !== timeB) return (timeA - timeB) * multiplier;
          return (a.id - b.id) * multiplier;
        }
        if (validA) return -1 * multiplier;
        if (validB) return 1 * multiplier;
        return 0;
      }

      const getTextValue = (record: TramiteResponseDTO): string => {
        switch (column) {
          case 'tipoTramite':
            return getTipoTramiteLabel(record.tipoTramite);
          case 'estado':
            return getEstadoTramiteLabel(record.estado);
          case 'docente':
            return record.docenteNombreCompleto || '';
          case 'responsable':
            return formatTramiteResponsable(record.usuarioResponsable);
          case 'nroResolucion':
            return record.nroResolucion || '';
          case 'descripcion':
            return record.descripcion || '';
        }
      };

      const valA = getTextValue(a);
      const valB = getTextValue(b);
      return valA.localeCompare(valB, 'es', { numeric: true, sensitivity: 'base' }) * multiplier;
    });
  }, [tramitesData, tramitesSortConfig]);

  const displayedTramitesData = useMemo(
    () =>
      isSortingTramites
        ? sortedTramitesData.slice(tramitesStartIndex, tramitesStartIndex + rowsPerPage)
        : sortedTramitesData,
    [isSortingTramites, sortedTramitesData, tramitesStartIndex, rowsPerPage]
  );

  const goToTramitesPage = (pageOneBased: number) => {
    if (pageOneBased >= 1 && pageOneBased <= tramitesEffectiveTotalPages) {
      setTramitesPage(pageOneBased - 1);
    }
  };

  const goToPage = (page: number) => {
    if (page >= 1 && page <= effectiveTotalPages) {
      setCurrentPage(page);
    }
  };

  const goToUsuariosPage = (pageOneBased: number) => {
    if (pageOneBased >= 1 && pageOneBased <= usuariosEffectiveTotalPages) {
      setUsuariosPage(pageOneBased - 1);
    }
  };

  const renderPageButtons = (
    activePageNum: number,
    totalPageCount: number,
    onSelectPage: (page: number) => void
  ) => {
    const buttons = [];
    const maxVisibleButtons = 3;
    let startPage = Math.max(1, activePageNum - Math.floor(maxVisibleButtons / 2));
    const endPage = Math.min(totalPageCount, startPage + maxVisibleButtons - 1);

    if (endPage - startPage + 1 < maxVisibleButtons) {
      startPage = Math.max(1, endPage - maxVisibleButtons + 1);
    }

    for (let i = startPage; i <= endPage; i++) {
      buttons.push(
        <button
          key={i}
          type="button"
          className={`historial-page-btn ${activePageNum === i ? 'active' : ''}`}
          onClick={() => onSelectPage(i)}
          aria-label={`Página ${i}`}
          aria-current={activePageNum === i ? 'page' : undefined}
        >
          {i}
        </button>
      );
    }
    return buttons;
  };

  const formatDateTime = (dateTimeStr?: string) => {
    if (!dateTimeStr) return '-';
    const date = new Date(dateTimeStr);
    if (Number.isNaN(date.getTime())) return dateTimeStr;
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}`;
  };

  const formatResponsable = (responsable?: UsuarioResumen | null) => {
    if (!responsable) return '-';
    const apellido = responsable.apellido?.trim() || '';
    const nombre = responsable.nombre?.trim() || '';
    if (apellido && nombre) return `${apellido}, ${nombre}`;
    if (apellido) return apellido;
    if (nombre) return nombre;
    return responsable.username || '-';
  };

  const formatOperacion = (op?: string | null) => {
    if (!op) return { label: '-', className: '' };
    const upper = op.toUpperCase();
    if (upper === 'ALTA') return { label: 'Alta', className: 'op-alta' };
    if (upper === 'MODIFICACION') return { label: 'Modificación', className: 'op-modificacion' };
    if (upper === 'BAJA') return { label: 'Baja', className: 'op-baja' };
    return { label: op, className: '' };
  };

  const handleSort = (column: SortColumn) => {
    setSortConfig((prev) => {
      if (!prev || prev.column !== column) {
        return { column, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { column, direction: 'desc' };
      }
      return null;
    });
    setCurrentPage(1);
  };

  const sortedCambiosData = useMemo(() => {
    if (!sortConfig) return cambiosData;

    const { column, direction } = sortConfig;
    const multiplier = direction === 'asc' ? 1 : -1;

    return [...cambiosData].sort((a, b) => {
      if (column === 'fechaHora') {
        const timeA = a.fechaHora ? new Date(a.fechaHora).getTime() : NaN;
        const timeB = b.fechaHora ? new Date(b.fechaHora).getTime() : NaN;
        const validA = !Number.isNaN(timeA);
        const validB = !Number.isNaN(timeB);
        if (validA && validB) return (timeA - timeB) * multiplier;
        if (validA) return -1 * multiplier;
        if (validB) return 1 * multiplier;
        return 0;
      }

      const getTextValue = (record: CambioRecord): string => {
        switch (column) {
          case 'responsable':
            return formatResponsable(record.usuarioResponsable);
          case 'usuarioAfectado':
            return record.usuarioAfectadoNombreCompleto || '';
          case 'categoria':
            return record.categoria || '';
          case 'campoAfectado':
            return record.campoAfectado || '';
          case 'valorAnterior':
            return record.valorAnterior ?? '';
          case 'valorNuevo':
            return record.valorNuevo ?? '';
          case 'tipoOperacion':
            return formatOperacion(record.tipoOperacion).label;
        }
      };

      const valA = getTextValue(a);
      const valB = getTextValue(b);
      return valA.localeCompare(valB, 'es', { numeric: true, sensitivity: 'base' }) * multiplier;
    });
  }, [cambiosData, sortConfig]);

  const displayedCambiosData = useMemo(
    () => (isSorting ? sortedCambiosData.slice(startIndex, startIndex + rowsPerPage) : sortedCambiosData),
    [isSorting, sortedCambiosData, startIndex, rowsPerPage]
  );

  const getAriaSort = (column: SortColumn): 'ascending' | 'descending' | 'none' => {
    if (!sortConfig || sortConfig.column !== column) return 'none';
    return sortConfig.direction === 'asc' ? 'ascending' : 'descending';
  };

  const renderSortHeader = (column: SortColumn, label: string) => {
    const isActive = sortConfig?.column === column;
    return (
      <th aria-sort={getAriaSort(column)} className="historial-sortable-th">
        <button
          type="button"
          className={`historial-sort-btn ${isActive ? 'active' : ''}`}
          onClick={() => handleSort(column)}
        >
          <span>{label}</span>
          <span className="historial-sort-icons" aria-hidden="true">
            <FiChevronUp
              className={`historial-sort-icon ${isActive && sortConfig.direction === 'asc' ? 'active' : ''}`}
            />
            <FiChevronDown
              className={`historial-sort-icon ${isActive && sortConfig.direction === 'desc' ? 'active' : ''}`}
            />
          </span>
        </button>
      </th>
    );
  };

  const getTitle = () => {
    if (activeTab === 'usuarios') return 'Historial de Usuarios';
    if (activeTab === 'tramites') return 'Historial de Trámites';
    return 'Historial de Cambios';
  };

  if (!canAccessHistorial) {
    return (
      <div className="dashboard-layout">
        <Topbar onLogout={onLogout} theme={isDocente() ? 'docente' : 'admin'} />

        <div className="dashboard-body">
          <Sidebar
            activeItem={null}
            onNavigate={onNavigate}
            mode={isDocente() ? 'docente' : 'admin'}
          />

          <main className="main-content">
            <div className="content-area historial-content-area">
              <div className="historial-inner-container historial-access-denied">
                <FiShieldOff size={36} className="historial-access-denied-icon" aria-hidden="true" />
                <h1 className="historial-title">Acceso restringido</h1>
                <p className="historial-access-denied-text">
                  No tiene permisos para acceder al historial del sistema.
                </p>
                {onNavigate && (
                  <button
                    type="button"
                    className="usuarios-state-action-btn"
                    onClick={() => onNavigate('perfil')}
                  >
                    Ir a Mi Perfil
                  </button>
                )}
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-layout">
      <Topbar onLogout={onLogout} />

      <div className="dashboard-body">
        <Sidebar activeItem="historial" onNavigate={onNavigate} />

        <main className="main-content">
          <div className="content-area historial-content-area">
            <div className="historial-inner-container">
              <div className="historial-header-row">
                <div className="historial-header-left">
                  <h1 className="historial-title">{getTitle()}</h1>
                  <div className="historial-tabs-row">
                    <div
                      className="historial-tabs"
                      role="tablist"
                      aria-label="Secciones de historial"
                      onKeyDown={handleTabKeyDown}
                    >
                      <button
                        type="button"
                        id="historial-tab-usuarios"
                        role="tab"
                        aria-selected={activeTab === 'usuarios'}
                        tabIndex={activeTab === 'usuarios' ? 0 : -1}
                        className={`historial-tab-btn ${activeTab === 'usuarios' ? 'active' : ''}`}
                        onClick={() => handleTabChange('usuarios')}
                      >
                        Usuarios
                      </button>
                      <button
                        type="button"
                        id="historial-tab-cambios"
                        role="tab"
                        aria-selected={activeTab === 'cambios'}
                        tabIndex={activeTab === 'cambios' ? 0 : -1}
                        className={`historial-tab-btn ${activeTab === 'cambios' ? 'active' : ''}`}
                        onClick={() => handleTabChange('cambios')}
                      >
                        Cambios
                      </button>
                      <button
                        type="button"
                        id="historial-tab-tramites"
                        role="tab"
                        aria-selected={activeTab === 'tramites'}
                        tabIndex={activeTab === 'tramites' ? 0 : -1}
                        className={`historial-tab-btn ${activeTab === 'tramites' ? 'active' : ''}`}
                        onClick={() => handleTabChange('tramites')}
                      >
                        Trámites
                      </button>
                    </div>
                    <ExportButton
                      endpoint={exportConfig.endpoint}
                      params={exportConfig.params}
                      fallbackBaseName={exportConfig.fallbackBaseName}
                      disabled={exportConfig.disabled}
                      onUnauthorized={onLogout}
                      onError={setExportError}
                    />
                    {activeTab === 'usuarios' && userCanImport && (
                      <button
                        type="button"
                        className="import-trigger-btn"
                        onClick={() => setIsImportModalOpen(true)}
                      >
                        <FiUpload size={15} aria-hidden="true" />
                        <span>Importar usuarios</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="historial-filter-wrapper">
                  {activeTab === 'usuarios' ? (
                    <FilterBar
                      key="usuarios-filter-bar"
                      availableFilters={usuariosAvailableFilters}
                      appliedFilters={usuariosAppliedFilters}
                      onAddFilter={handleAddUsuariosFilter}
                      onRemoveFilter={handleRemoveUsuariosFilter}
                      searchValue={usuariosSearch}
                      onSearch={(term) => {
                        setUsuariosSearch(term);
                      }}
                    />
                  ) : activeTab === 'tramites' ? (
                    <>
                      <FilterBar
                        key="tramites-filter-bar"
                        availableFilters={tramitesAvailableFilters}
                        appliedFilters={tramitesAppliedFilters}
                        onAddFilter={handleAddTramitesFilter}
                        onRemoveFilter={handleRemoveTramitesFilter}
                        searchValue={tramitesSearch}
                        searchPlaceholder="Buscar por docente o ID..."
                        onSearch={(term) => {
                          setTramitesSearch(term);
                        }}
                      />
                      <div className="historial-date-filters">
                        <label className="historial-date-field">
                          <span>Desde:</span>
                          <input
                            type="date"
                            className="historial-date-input"
                            value={tramitesFechaDesde}
                            onChange={(e) => {
                              setTramitesFechaDesde(e.target.value);
                              setTramitesPage(0);
                            }}
                          />
                        </label>
                        <label className="historial-date-field">
                          <span>Hasta:</span>
                          <input
                            type="date"
                            className="historial-date-input"
                            value={tramitesFechaHasta}
                            onChange={(e) => {
                              setTramitesFechaHasta(e.target.value);
                              setTramitesPage(0);
                            }}
                          />
                        </label>
                        {(tramitesFechaDesde || tramitesFechaHasta) && (
                          <button
                            type="button"
                            className="historial-clear-dates-btn"
                            onClick={() => {
                              setTramitesFechaDesde('');
                              setTramitesFechaHasta('');
                              setTramitesPage(0);
                            }}
                          >
                            Limpiar fechas
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <FilterBar
                        key="cambios-filter-bar"
                        availableFilters={availableFilters}
                        appliedFilters={appliedFilters}
                        onAddFilter={handleAddFilter}
                        onRemoveFilter={handleRemoveFilter}
                        searchValue={searchTerm}
                        onSearch={(term) => {
                          setSearchTerm(term);
                          setCurrentPage(1);
                        }}
                      />
                      <div className="historial-date-filters">
                        <label className="historial-date-field">
                          <span>Desde:</span>
                          <input
                            type="date"
                            className="historial-date-input"
                            value={fechaDesde}
                            onChange={(e) => {
                              setFechaDesde(e.target.value);
                              setCurrentPage(1);
                            }}
                          />
                        </label>
                        <label className="historial-date-field">
                          <span>Hasta:</span>
                          <input
                            type="date"
                            className="historial-date-input"
                            value={fechaHasta}
                            onChange={(e) => {
                              setFechaHasta(e.target.value);
                              setCurrentPage(1);
                            }}
                          />
                        </label>
                        {(fechaDesde || fechaHasta) && (
                          <button
                            type="button"
                            className="historial-clear-dates-btn"
                            onClick={() => {
                              setFechaDesde('');
                              setFechaHasta('');
                              setCurrentPage(1);
                            }}
                          >
                            Limpiar fechas
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {activeTab === 'cambios' && errorMessage && (
                <div className="historial-error-banner" role="alert">
                  {errorMessage}
                </div>
              )}

              {activeTab === 'usuarios' && usuariosError && (
                <div className="historial-error-banner historial-export-error" role="alert">
                  <span>{usuariosError}</span>
                  <button
                    type="button"
                    className="historial-error-close"
                    onClick={() => setUsuariosError(null)}
                    aria-label="Cerrar mensaje de error"
                  >
                    ×
                  </button>
                </div>
              )}

              {activeTab === 'tramites' && effectiveTramitesError && (
                <div className="historial-error-banner historial-export-error" role="alert">
                  <span>{effectiveTramitesError}</span>
                  {!hasInvalidTramitesDateRange && (
                    <button
                      type="button"
                      className="historial-error-close"
                      onClick={() => setTramitesError(null)}
                      aria-label="Cerrar mensaje de error"
                    >
                      ×
                    </button>
                  )}
                </div>
              )}

              {exportError && (
                <div className="historial-error-banner historial-export-error" role="alert">
                  <span>{exportError}</span>
                  <button
                    type="button"
                    className="historial-error-close"
                    onClick={() => setExportError(null)}
                    aria-label="Cerrar mensaje de error"
                  >
                    ×
                  </button>
                </div>
              )}

              <div
                role="tabpanel"
                aria-labelledby={`historial-tab-${activeTab}`}
                className="historial-tabpanel"
              >
                {activeTab === 'usuarios' ? (
                  <UsuariosHistorialTable
                    usuarios={displayedUsuariosData}
                    isLoading={isLoadingUsuarios}
                    errorMessage={usuariosError}
                    hasActiveFilters={hasActiveUsuariosFilters}
                    onClearFilters={handleClearUsuariosFilters}
                    onRetry={() => setUsuariosRetryTick((t) => t + 1)}
                    sortConfig={usuariosSortConfig}
                    onSort={handleUsuariosSort}
                    skeletonRows={Math.min(rowsPerPage, 8)}
                  />
                ) : activeTab === 'cambios' ? (
                  <div className="historial-table-container">
                    <table className="historial-table">
                      <thead>
                        <tr>
                          {renderSortHeader('fechaHora', 'Fecha y Hora')}
                          {renderSortHeader('responsable', 'Responsable')}
                          {renderSortHeader('usuarioAfectado', 'Usuario Afectado')}
                          {renderSortHeader('categoria', 'Categoría')}
                          {renderSortHeader('campoAfectado', 'Campo')}
                          {renderSortHeader('valorAnterior', 'Valor Anterior')}
                          {renderSortHeader('valorNuevo', 'Valor Nuevo')}
                          {renderSortHeader('tipoOperacion', 'Operación')}
                        </tr>
                      </thead>
                      <tbody>
                        {isLoading ? (
                          <tr>
                            <td colSpan={8} style={{ textAlign: 'center', padding: '24px' }}>
                              Cargando historial de cambios...
                            </td>
                          </tr>
                        ) : displayedCambiosData.length === 0 ? (
                          <tr>
                            <td colSpan={8} style={{ textAlign: 'center', padding: '24px' }}>
                              No se encontraron cambios
                            </td>
                          </tr>
                        ) : (
                          displayedCambiosData.map((cambio) => {
                            const opInfo = formatOperacion(cambio.tipoOperacion);
                            return (
                              <tr key={cambio.id}>
                                <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(cambio.fechaHora)}</td>
                                <td>{formatResponsable(cambio.usuarioResponsable)}</td>
                                <td>{cambio.usuarioAfectadoNombreCompleto || '-'}</td>
                                <td>{cambio.categoria || '-'}</td>
                                <td>{cambio.campoAfectado || '-'}</td>
                                <td className="historial-valor-cell" title={cambio.valorAnterior || ''}>
                                  {cambio.valorAnterior ?? '-'}
                                </td>
                                <td className="historial-valor-cell" title={cambio.valorNuevo || ''}>
                                  {cambio.valorNuevo ?? '-'}
                                </td>
                                <td>
                                  <span className={`historial-op-badge ${opInfo.className}`}>
                                    {opInfo.label}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <TramitesHistorialTable
                    tramites={hasInvalidTramitesDateRange ? [] : displayedTramitesData}
                    isLoading={!hasInvalidTramitesDateRange && isLoadingTramites}
                    errorMessage={effectiveTramitesError}
                    isDateRangeError={hasInvalidTramitesDateRange}
                    hasActiveFilters={hasActiveTramitesFilters}
                    onClearFilters={handleClearTramitesFilters}
                    onRetry={() => setTramitesRetryTick((t) => t + 1)}
                    sortConfig={tramitesSortConfig}
                    onSort={handleTramitesSort}
                    skeletonRows={Math.min(rowsPerPage, 8)}
                  />
                )}
              </div>
            </div>

            {activeTab === 'usuarios' && (
              <div className="historial-pagination">
                <span className="historial-pagination-info">
                  {usuariosTotalElements > 0
                    ? `${usuariosStartIndex + 1}-${usuariosEndIndex} usuarios de ${usuariosTotalElements}`
                    : '0 usuarios'}
                </span>
                <div className="historial-pagination-controls">
                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToUsuariosPage(1)}
                    disabled={usuariosCurrentPage === 1 || isLoadingUsuarios}
                    aria-label="Primera página"
                  >
                    <FiChevronsLeft />
                  </button>
                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToUsuariosPage(usuariosCurrentPage - 1)}
                    disabled={usuariosCurrentPage === 1 || isLoadingUsuarios}
                    aria-label="Página anterior"
                  >
                    <FiChevronLeft />
                  </button>

                  {renderPageButtons(usuariosCurrentPage, usuariosEffectiveTotalPages, goToUsuariosPage)}

                  {usuariosEffectiveTotalPages > 3 && usuariosCurrentPage < usuariosEffectiveTotalPages - 1 && (
                    <button type="button" className="historial-page-btn dots" disabled aria-hidden="true">
                      ...
                    </button>
                  )}

                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToUsuariosPage(usuariosCurrentPage + 1)}
                    disabled={usuariosCurrentPage >= usuariosEffectiveTotalPages || isLoadingUsuarios}
                    aria-label="Página siguiente"
                  >
                    <FiChevronRight />
                  </button>
                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToUsuariosPage(usuariosEffectiveTotalPages)}
                    disabled={usuariosCurrentPage >= usuariosEffectiveTotalPages || isLoadingUsuarios}
                    aria-label="Última página"
                  >
                    <FiChevronsRight />
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'cambios' && (
              <div className="historial-pagination">
                <span className="historial-pagination-info">
                  {totalElements > 0
                    ? `${startIndex + 1}-${endIndex} cambios de ${totalElements}`
                    : '0 cambios'}
                </span>
                <div className="historial-pagination-controls">
                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToPage(1)}
                    disabled={currentPage === 1}
                    aria-label="Primera página"
                  >
                    <FiChevronsLeft />
                  </button>
                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToPage(currentPage - 1)}
                    disabled={currentPage === 1}
                    aria-label="Página anterior"
                  >
                    <FiChevronLeft />
                  </button>

                  {renderPageButtons(currentPage, effectiveTotalPages, goToPage)}

                  {effectiveTotalPages > 3 && currentPage < effectiveTotalPages - 1 && (
                    <button type="button" className="historial-page-btn dots" disabled aria-hidden="true">
                      ...
                    </button>
                  )}

                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToPage(currentPage + 1)}
                    disabled={currentPage === effectiveTotalPages}
                    aria-label="Página siguiente"
                  >
                    <FiChevronRight />
                  </button>
                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToPage(effectiveTotalPages)}
                    disabled={currentPage === effectiveTotalPages}
                    aria-label="Última página"
                  >
                    <FiChevronsRight />
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'tramites' && (
              <div className="historial-pagination">
                <span className="historial-pagination-info">
                  {effectiveTramitesTotalElements > 0
                    ? `${tramitesStartIndex + 1}-${tramitesEndIndex} trámites de ${effectiveTramitesTotalElements}`
                    : '0 trámites'}
                </span>
                <div className="historial-pagination-controls">
                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToTramitesPage(1)}
                    disabled={tramitesCurrentPage === 1 || isLoadingTramites}
                    aria-label="Primera página"
                  >
                    <FiChevronsLeft />
                  </button>
                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToTramitesPage(tramitesCurrentPage - 1)}
                    disabled={tramitesCurrentPage === 1 || isLoadingTramites}
                    aria-label="Página anterior"
                  >
                    <FiChevronLeft />
                  </button>

                  {renderPageButtons(tramitesCurrentPage, tramitesEffectiveTotalPages, goToTramitesPage)}

                  {tramitesEffectiveTotalPages > 3 && tramitesCurrentPage < tramitesEffectiveTotalPages - 1 && (
                    <button type="button" className="historial-page-btn dots" disabled aria-hidden="true">
                      ...
                    </button>
                  )}

                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToTramitesPage(tramitesCurrentPage + 1)}
                    disabled={tramitesCurrentPage >= tramitesEffectiveTotalPages || isLoadingTramites}
                    aria-label="Página siguiente"
                  >
                    <FiChevronRight />
                  </button>
                  <button
                    type="button"
                    className="historial-page-btn"
                    onClick={() => goToTramitesPage(tramitesEffectiveTotalPages)}
                    disabled={tramitesCurrentPage >= tramitesEffectiveTotalPages || isLoadingTramites}
                    aria-label="Última página"
                  >
                    <FiChevronsRight />
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {userCanImport && (
        <ImportarUsuariosModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onUnauthorized={onLogout}
          onImportSuccess={() => {
            setUsuariosPage(0);
            setUsuariosRetryTick((prev) => prev + 1);
          }}
        />
      )}
    </div>
  );
}
