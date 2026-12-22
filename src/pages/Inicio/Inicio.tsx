import React, { useState, useEffect, useMemo, useRef } from 'react';
import './Inicio.css';
import Sidebar from '../../components/Sidebar';
import Topbar from '../../components/Topbar';
import { FiAlertCircle, FiX } from 'react-icons/fi';

import FilterBar, { type FilterCategory } from '../../components/FilterBar';
import { isGlobalAdmin, isUnitAdmin, getUserUnitInfo, type UserUnitInfo } from '../../utils/auth';

interface DesignacionVencimientosResumen {
  totalPorVencer: number;
  umbralDias: number;
  unidadId: number | null;
  unidadNombre: string | null;
  tieneVencimientosCriticos: boolean;
  totalCriticos: number;
}



// Types
interface DonutData {
  label: string;
  value: number;
  color: string;
}

// Chart Component
const DonutChart = ({ data, size = 200, thickness = 30, centerText, centerSubtext, onMouseMove, onMouseLeave, onClick }: {
  data: DonutData[],
  size?: number,
  thickness?: number,
  centerText: string,
  centerSubtext: string,
  onMouseMove?: (e: React.MouseEvent, label: string, value: number, color: string) => void,
  onMouseLeave?: () => void,
  onClick?: (label: string, value: number, color: string) => void
}) => {
  const center = size / 2;
  const radius = center - thickness / 2;
  const circumference = 2 * Math.PI * radius;

  const total = data.reduce((sum, item) => sum + item.value, 0);
  let currentOffset = 0;

  const isSmall = size <= 120;
  const mainFontSize = size * (isSmall ? 0.18 : 0.15);
  const subFontSize = size * (isSmall ? 0.09 : 0.075);

  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} style={{ display: 'block' }}>
      <circle cx={center} cy={center} r={radius - thickness / 2 + 1} fill="#FFFFFF" />
      {data.map((item, index) => {
        const valueRatio = total > 0 ? item.value / total : 0;
        const strokeDasharray = `${valueRatio * circumference} ${circumference}`;
        const strokeDashoffset = -currentOffset;
        currentOffset += valueRatio * circumference;

        return (
          <circle
            key={index}
            className="donut-segment"
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={item.color}
            strokeWidth={thickness}
            strokeDasharray={strokeDasharray}
            strokeDashoffset={strokeDashoffset}
            transform={`rotate(-90 ${center} ${center})`}
            role="button"
            tabIndex={item.value > 0 ? 0 : -1}
            aria-label={`${item.label}: ${item.value} docentes asignados. Click para ver en Listado`}
            style={{ transition: 'stroke-dasharray 0.5s ease, stroke-dashoffset 0.5s ease, opacity 0.2s ease', cursor: 'pointer', outline: 'none' }}
            onMouseMove={(e) => onMouseMove && onMouseMove(e, item.label, item.value, item.color)}
            onMouseLeave={() => onMouseLeave && onMouseLeave()}
            onClick={() => onClick && onClick(item.label, item.value, item.color)}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && onClick) {
                e.preventDefault();
                onClick(item.label, item.value, item.color);
              }
            }}
          />
        );
      })}
      <text x="50%" y={isSmall ? '43%' : '44%'} textAnchor="middle" dominantBaseline="middle" fontSize={mainFontSize} fontWeight="700" fill="#1f2937" pointerEvents="none">
        {centerText}
      </text>
      <text x="50%" y={isSmall ? '61%' : '59%'} textAnchor="middle" dominantBaseline="middle" fontSize={subFontSize} fontWeight="500" fill="#6b7280" pointerEvents="none">
        {centerSubtext}
      </text>
    </svg>
  );
};

const ESTADO_FILTER_CATEGORY: FilterCategory = {
  id: 'estado',
  name: 'Estado',
  options: [
    { id: 'Activo', label: 'Activo' },
    { id: 'Licencia', label: 'Licencia' }
  ]
};

const MATERIAS_COLORS = [
  '#f24c3d',
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#84cc16',
  '#f97316',
  '#6366f1',
  '#14b8a6',
  '#e11d48',
  '#a855f7',
  '#0ea5e9',
  '#eab308',
  '#22c55e'
];

const isMateriaInactive = (estado?: string | null): boolean => {
  if (!estado) return false;
  const normalized = estado.trim().toLowerCase();
  return (
    normalized === 'dada de baja' ||
    normalized === 'dado de baja' ||
    normalized === 'inactiva' ||
    normalized === 'inactivo'
  );
};

export default function Inicio({ onLogout, onNavigate, onNavigateToListado }: { onLogout?: () => void, onNavigate?: (page: any, data?: any) => void, onNavigateToListado?: (filter: string) => void }) {
  const userIsGlobalAdmin = useMemo(() => isGlobalAdmin(), []);
  const userIsUnitAdmin = useMemo(() => isUnitAdmin(), []);
  const canManageLicencias = userIsGlobalAdmin || userIsUnitAdmin;
  const [unitMeta, setUnitMeta] = useState<UserUnitInfo>(() => getUserUnitInfo());
  const [allUnidades, setAllUnidades] = useState<any[]>([]);
  const [allMaterias, setAllMaterias] = useState<any[]>([]);
  const [unitCatalogsLoaded, setUnitCatalogsLoaded] = useState<boolean>(() => !isUnitAdmin());
  const docenteDetailsCacheRef = useRef<Map<number, any>>(new Map());

  // Mock Data mimicking the backend RF-04 API response
  const [data, setData] = useState<{
    totalDocentes: number;
    unitTypes: DonutData[];
    centros: DonutData[];
    departamentos: DonutData[];
    institutos: DonutData[];
    materias?: DonutData[];
  } | null>(null);

  const [tooltip, setTooltip] = useState<{ x: number, y: number, label: string, value: number, color: string } | null>(null);
  const [appliedFilters, setAppliedFilters] = useState<string[]>(['Estado: Activo']);
  const [availableFilters, setAvailableFilters] = useState<FilterCategory[]>([ESTADO_FILTER_CATEGORY]);
  const [tiposUnidadOptions, setTiposUnidadOptions] = useState<{ id: string; label: string }[]>([]);
  const [vencimientosResumen, setVencimientosResumen] = useState<DesignacionVencimientosResumen | null>(null);
  const [licenciasCount, setLicenciasCount] = useState<number>(0);
  const [alertasCount, setAlertasCount] = useState<number>(0);
  const [renunciasParteCount, setRenunciasParteCount] = useState<number>(0);
  const [showNotificationToast, setShowNotificationToast] = useState<boolean>(false);
  const [isToastPaused, setIsToastPaused] = useState<boolean>(false);
  // Remaining milliseconds for modal auto-dismiss (10s animation + 3s delay = 13s)
  const [toastTimeLeft, setToastTimeLeft] = useState<number>(13000);
  const [isToastClosing, setIsToastClosing] = useState<boolean>(false);

  useEffect(() => {
    const fetchResumenVencimientos = async () => {
      try {
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
        const token = localStorage.getItem('token');
        const headers: Record<string, string> = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        const res = await fetch(`${apiUrl}/api/designaciones/vencimientos/resumen`, { headers });
        if (res.ok) {
          const data: DesignacionVencimientosResumen = await res.json();
          if (data && data.totalPorVencer > 0) {
            setVencimientosResumen(data);
            setShowNotificationToast(true);
            setToastTimeLeft(13000);
            setIsToastClosing(false);
          } else {
            setVencimientosResumen(null);
          }
        }
      } catch (err) {
        console.warn('No se pudo cargar el resumen de vencimientos para el dashboard:', err);
      }
    };

    const fetchLicenciasPendientes = async () => {
      if (!canManageLicencias) {
        setLicenciasCount(0);
        return;
      }

      try {
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
        const token = localStorage.getItem('token');
        const headers: Record<string, string> = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        const res = await fetch(`${apiUrl}/api/licencias/solicitudes?estado=PENDIENTE&page=0&size=1`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data.totalElements === 'number') {
            setLicenciasCount(data.totalElements);
            if (data.totalElements > 0) {
              setShowNotificationToast(true);
              setToastTimeLeft(13000);
              setIsToastClosing(false);
            }
          }
        }
      } catch (err) {
        console.warn('No se pudieron cargar las solicitudes de licencia pendientes para el dashboard:', err);
      }
    };

    const fetchAlertasPendientes = async () => {
      if (!canManageLicencias) {
        setAlertasCount(0);
        return;
      }

      try {
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
        const token = localStorage.getItem('token');
        const headers: Record<string, string> = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        const res = await fetch(`${apiUrl}/api/alertas-correccion?estado=PENDIENTE&page=0&size=1`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data.totalElements === 'number') {
            setAlertasCount(data.totalElements);
            if (data.totalElements > 0) {
              setShowNotificationToast(true);
              setToastTimeLeft(13000);
              setIsToastClosing(false);
            }
          }
        }
      } catch (err) {
        console.warn('No se pudieron cargar las alertas de corrección pendientes para el dashboard:', err);
      }
    };

    const fetchRenunciasPartePendientes = async () => {
      if (!canManageLicencias) {
        setRenunciasParteCount(0);
        return;
      }

      try {
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
        const token = localStorage.getItem('token');
        const headers: Record<string, string> = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        const res = await fetch(`${apiUrl}/api/renuncias?estado=PARTE_NOVEDADES&page=0&size=1`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data.totalElements === 'number') {
            setRenunciasParteCount(data.totalElements);
            if (data.totalElements > 0) {
              setShowNotificationToast(true);
              setToastTimeLeft(13000);
              setIsToastClosing(false);
            }
          }
        }
      } catch (err) {
        console.warn('No se pudieron cargar las renuncias en parte pendientes para el dashboard:', err);
      }
    };

    fetchResumenVencimientos();
    fetchLicenciasPendientes();
    fetchAlertasPendientes();
    fetchRenunciasPartePendientes();
  }, [canManageLicencias]);

  const handleCloseToast = () => {
    setIsToastClosing(true);
    setTimeout(() => {
      setShowNotificationToast(false);
      setIsToastClosing(false);
    }, 350);
  };

  // Timer countdown: ticks down every 100ms when modal is shown and not paused
  useEffect(() => {
    if (!showNotificationToast || isToastPaused || isToastClosing) return;

    if (toastTimeLeft <= 0) {
      handleCloseToast();
      return;
    }

    const interval = setInterval(() => {
      setToastTimeLeft(prev => {
        if (prev <= 100) {
          clearInterval(interval);
          handleCloseToast();
          return 0;
        }
        return prev - 100;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [showNotificationToast, isToastPaused, isToastClosing, toastTimeLeft]);

  useEffect(() => {
    const fetchFilters = async () => {
      try {
        const token = localStorage.getItem('token');
        const headers = { 'Authorization': `Bearer ${token}` };

        const [resCaracteres, resCategorias, resDedicaciones, resOrigenes, resTiposUnidad] = await Promise.all([
          fetch(`${import.meta.env.VITE_API_URL}/api/caracteres`, { headers }),
          fetch(`${import.meta.env.VITE_API_URL}/api/categorias`, { headers }),
          fetch(`${import.meta.env.VITE_API_URL}/api/dedicaciones`, { headers }),
          fetch(`${import.meta.env.VITE_API_URL}/api/origenes`, { headers }),
          fetch(`${import.meta.env.VITE_API_URL}/api/tipos-unidad`, { headers })
        ]);

        if (resCaracteres.status === 401 || resCategorias.status === 401 || resDedicaciones.status === 401 || resOrigenes.status === 401 || resTiposUnidad.status === 401) {
          if (onLogout) onLogout();
          return;
        }

        const [caracteres, categorias, dedicaciones, origenes, tiposUnidad] = await Promise.all([
          resCaracteres.ok ? resCaracteres.json() : [],
          resCategorias.ok ? resCategorias.json() : [],
          resDedicaciones.ok ? resDedicaciones.json() : [],
          resOrigenes.ok ? resOrigenes.json() : [],
          resTiposUnidad.ok ? resTiposUnidad.json() : []
        ]);

        setTiposUnidadOptions(
          tiposUnidad.map((item: any) => ({
            id: (item.tipoUnidadId || item.id)?.toString() || '',
            label: item.tipoUnidadNombre || item.nombre || 'Desconocido'
          }))
        );

        setAvailableFilters([
          ESTADO_FILTER_CATEGORY,
          {
            id: 'caracter',
            name: 'Caracter',
            options: caracteres.map((item: any) => ({
              id: (item.caracterId || item.id)?.toString() || '',
              label: item.caracterNombre || item.nombre || 'Desconocido'
            }))
          },
          {
            id: 'categoria',
            name: 'Categoría',
            options: categorias.map((item: any) => ({
              id: (item.categoriaId || item.id)?.toString() || '',
              label: item.categoriaNombre || item.nombre || 'Desconocido'
            }))
          },
          {
            id: 'dedicacion',
            name: 'Dedicación',
            options: dedicaciones.map((item: any) => ({
              id: (item.dedicacionId || item.id)?.toString() || '',
              label: item.dedicacionNombre || item.nombre || 'Desconocido'
            }))
          },
          {
            id: 'origen',
            name: 'Origen',
            options: origenes.map((item: any) => ({
              id: (item.origenId || item.id)?.toString() || '',
              label: item.origenNombre || item.nombre || 'Desconocido'
            }))
          }
        ]);
      } catch (err) {
        console.error("Error fetching filter options:", err);
      }
    };

    fetchFilters();
  }, []);

  useEffect(() => {
    if (!userIsUnitAdmin) return;

    const fetchUnitCatalogs = async () => {
      try {
        const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
        const token = localStorage.getItem('token');
        const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

        const [resUnidades, resMaterias] = await Promise.all([
          fetch(`${apiUrl}/api/unidades`, { headers }).catch(() => null),
          fetch(`${apiUrl}/api/materias?size=1000`, { headers }).catch(() => null)
        ]);

        if (resUnidades?.status === 401 || resMaterias?.status === 401) {
          if (onLogout) onLogout();
          return;
        }

        if (resUnidades?.ok) {
          const unidadesData = await resUnidades.json();
          if (Array.isArray(unidadesData)) {
            setAllUnidades(unidadesData);
          }
        }

        if (resMaterias?.ok) {
          const materiasData = await resMaterias.json();
          const list = Array.isArray(materiasData)
            ? materiasData
            : Array.isArray(materiasData?.content)
              ? materiasData.content
              : [];
          setAllMaterias(list);
        }
      } catch (err) {
        console.error('Error fetching unit catalogs for Inicio:', err);
      } finally {
        setUnitCatalogsLoaded(true);
      }
    };

    fetchUnitCatalogs();
  }, [userIsUnitAdmin, onLogout]);

  useEffect(() => {
    if (!userIsUnitAdmin) return;

    setUnitMeta(prev => {
      let unidadId = prev.unidadId ?? vencimientosResumen?.unidadId ?? null;
      let unidadNombre = prev.unidadNombre ?? vencimientosResumen?.unidadNombre ?? null;
      let tipoUnidadId = prev.tipoUnidadId;
      let tipoUnidadNombre = prev.tipoUnidadNombre;

      if (allUnidades.length > 0) {
        let matchedUnit: any = null;
        if (unidadId !== null) {
          matchedUnit = allUnidades.find(
            u => Number(u.unidadId ?? u.id) === Number(unidadId)
          );
        } else if (unidadNombre) {
          const normTarget = normalizeText(unidadNombre);
          matchedUnit = allUnidades.find(
            u => normalizeText(String(u.unidadNombre ?? u.nombre ?? '')) === normTarget
          );
        }

        if (matchedUnit) {
          unidadId = unidadId ?? Number(matchedUnit.unidadId ?? matchedUnit.id);
          unidadNombre = unidadNombre || matchedUnit.unidadNombre || matchedUnit.nombre || null;
          const rawTipoId = matchedUnit.tipoUnidadId ?? matchedUnit.tipoUnidad?.tipoUnidadId ?? matchedUnit.tipoUnidad?.id ?? null;
          if (tipoUnidadId === null && rawTipoId !== null) {
            tipoUnidadId = Number(rawTipoId);
          }
          const rawTipoNombre =
            matchedUnit.tipoUnidadNombre ??
            matchedUnit.tipoUnidad?.tipoUnidadNombre ??
            matchedUnit.tipoUnidad?.nombre ??
            null;
          if (!tipoUnidadNombre && rawTipoNombre) {
            tipoUnidadNombre = String(rawTipoNombre);
          }
        }
      }

      if (!tipoUnidadNombre && tipoUnidadId !== null && tiposUnidadOptions.length > 0) {
        const matchedTipo = tiposUnidadOptions.find(t => String(t.id) === String(tipoUnidadId));
        if (matchedTipo) {
          tipoUnidadNombre = matchedTipo.label;
        }
      }

      if (
        prev.unidadId === unidadId &&
        prev.unidadNombre === unidadNombre &&
        prev.tipoUnidadId === tipoUnidadId &&
        prev.tipoUnidadNombre === tipoUnidadNombre
      ) {
        return prev;
      }

      return { unidadId, unidadNombre, tipoUnidadId, tipoUnidadNombre };
    });
  }, [userIsUnitAdmin, allUnidades, tiposUnidadOptions, vencimientosResumen]);

  const handleAddFilter = (newFilter: string) => {
    if (!appliedFilters.includes(newFilter)) {
      setAppliedFilters(prev => [...prev, newFilter]);
    }
  };

  const handleRemoveFilter = (filterToRemove: string) => {
    setAppliedFilters(prev => prev.filter(f => f !== filterToRemove));
  };

  const normalizeText = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();

  const resolveTipoUnidadLabel = (rawLabel: string): string => {
    if (tiposUnidadOptions.length === 0) {
      return rawLabel;
    }

    const normalizedRaw = normalizeText(rawLabel);
    const singularRaw = normalizedRaw.endsWith('s') ? normalizedRaw.slice(0, -1) : normalizedRaw;

    const exactMatch = tiposUnidadOptions.find(
      opt => normalizeText(opt.label) === normalizedRaw
    );
    if (exactMatch) return exactMatch.label;

    const singularMatch = tiposUnidadOptions.find(opt => {
      const normalizedOpt = normalizeText(opt.label);
      const singularOpt = normalizedOpt.endsWith('s') ? normalizedOpt.slice(0, -1) : normalizedOpt;
      return singularOpt === singularRaw;
    });
    if (singularMatch) return singularMatch.label;

    return rawLabel;
  };

  const buildListadoFilters = (extraFilters: string[], replacePrefixes: string[] = []): string[] => {
    const preserved = appliedFilters.filter(
      filter => !replacePrefixes.some(prefix => filter.startsWith(prefix))
    );
    const result = [...preserved];
    extraFilters.forEach(filter => {
      if (!result.includes(filter)) {
        result.push(filter);
      }
    });
    return result;
  };

  const handleChartClick = (
    chartKind: 'tipoUnidad' | 'unidad' | 'materia',
    label: string,
    tipoUnidadHint?: string
  ) => {
    if (onNavigate) {
      if (chartKind === 'materia') {
        const filters = buildListadoFilters(
          [`Materia: ${label}`],
          ['Materia: ']
        );
        onNavigate('listado', { tab: 'docentes', filters });
      } else if (chartKind === 'tipoUnidad') {
        const resolvedTipo = resolveTipoUnidadLabel(label);
        const filters = buildListadoFilters(
          [`Tipo de Unidad: ${resolvedTipo}`],
          ['Tipo de Unidad: ', 'Unidad: ']
        );
        onNavigate('listado', { tab: 'docentes', filters });
      } else {
        const extraFilters: string[] = [];
        if (tipoUnidadHint) {
          extraFilters.push(`Tipo de Unidad: ${resolveTipoUnidadLabel(tipoUnidadHint)}`);
        }
        extraFilters.push(`Unidad: ${label}`);
        const filters = buildListadoFilters(extraFilters, ['Tipo de Unidad: ', 'Unidad: ']);
        onNavigate('listado', { tab: 'docentes', filters });
      }
      return;
    }

    if (onNavigateToListado) {
      onNavigateToListado(label);
    }
  };

  const unitHeaderTitle = useMemo(() => {
    const tipo = unitMeta.tipoUnidadNombre?.trim() || '';
    const unidad = unitMeta.unidadNombre?.trim() || '';

    if (tipo && unidad) {
      const normTipo = normalizeText(tipo);
      const normUnidad = normalizeText(unidad);
      if (normUnidad.startsWith(normTipo)) {
        return unidad;
      }
      return `${tipo} de ${unidad}`;
    }

    return unidad || 'Mi Unidad';
  }, [unitMeta]);

  const handleMouseMove = (e: React.MouseEvent, label: string, value: number, color: string) => {
    setTooltip({
      x: e.clientX,
      y: e.clientY,
      label,
      value,
      color
    });
  };

  const handleMouseLeave = () => {
    setTooltip(null);
  };

  useEffect(() => {
    if (userIsUnitAdmin && !unitCatalogsLoaded) {
      return;
    }

    const controller = new AbortController();

    // ---- BACKEND INTEGRATION ----
    const queryParams = new URLSearchParams();
    const docentesParams = new URLSearchParams();
    appliedFilters.forEach(filter => {
      const [categoryName, optionLabel] = filter.split(': ');
      if (categoryName && optionLabel) {
        const category = availableFilters.find(c => c.name === categoryName);
        if (category) {
          const option = category.options.find(o => o.label === optionLabel);
          if (option) {
            if (category.id === 'estado') {
              queryParams.append('estado', option.id);
              docentesParams.append('estado', option.id);
            } else {
              queryParams.append(`${category.id}Id`, option.id);
              docentesParams.append(`${category.id}Id`, option.id);
              docentesParams.append(category.id, option.label);
            }
          }
        }
      }
    });

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
    const token = localStorage.getItem('token');
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    const loadDashboardData = async () => {
      try {
        const res = await fetch(`${apiUrl}/api/inicio/mapa-docente?${queryParams.toString()}`, {
          headers,
          signal: controller.signal
        });

        if (res.status === 401) {
          if (onLogout) onLogout();
          throw new Error('No autorizado');
        }
        if (!res.ok) throw new Error('Error en la respuesta del servidor');

        const fetchedData = await res.json();
        console.log("=== BACKEND JSON DATA ===", fetchedData);
        const CENTROS_COLORS = ['#e87a98', '#00b171', '#efc562', '#f4a261', '#e76f51'];
        const DEPARTAMENTOS_COLORS = ['#f24c3d', '#7d0f36', '#fdc500', '#e9f5b9', '#f97316', '#ef4444', '#b91c1c'];
        const INSTITUTOS_COLORS = ['#b388ff', '#68d8d6', '#22b2da', '#1e4a5d', '#ed2b59', '#312e81', '#3b82f6', '#0ea5e9'];
        const DEFAULT_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f472b6', '#fbbf24'];

        const addColors = (items: any[], palette: string[]) => items?.map((item, idx) => ({
          ...item,
          color: item.color || palette[idx % palette.length]
        })) || [];

        if (!userIsUnitAdmin) {
          setData({
            totalDocentes: fetchedData.totalDocentes || 0,
            unitTypes: addColors(fetchedData.unitTypes || [], DEFAULT_COLORS),
            centros: addColors(fetchedData.centros || [], CENTROS_COLORS),
            departamentos: addColors(fetchedData.departamentos || [], DEPARTAMENTOS_COLORS),
            institutos: addColors(fetchedData.institutos || [], INSTITUTOS_COLORS)
          });
          return;
        }

        // Infer unit identity from mapa-docente if JWT/catalogs didn't provide it
        let resolvedUnidadId = unitMeta.unidadId ?? (fetchedData.unidadId != null ? Number(fetchedData.unidadId) : null);
        let resolvedUnidadNombre = unitMeta.unidadNombre || fetchedData.unidadNombre || null;
        let resolvedTipoNombre = unitMeta.tipoUnidadNombre || fetchedData.tipoUnidadNombre || null;

        if (!resolvedUnidadNombre || !resolvedTipoNombre) {
          const singleCentro = fetchedData.centros?.length === 1 ? fetchedData.centros[0] : null;
          const singleDepto = fetchedData.departamentos?.length === 1 ? fetchedData.departamentos[0] : null;
          const singleInst = fetchedData.institutos?.length === 1 ? fetchedData.institutos[0] : null;

          if (singleCentro) {
            resolvedUnidadNombre = resolvedUnidadNombre || singleCentro.label;
            resolvedTipoNombre = resolvedTipoNombre || 'Centro';
          } else if (singleDepto) {
            resolvedUnidadNombre = resolvedUnidadNombre || singleDepto.label;
            resolvedTipoNombre = resolvedTipoNombre || 'Departamento';
          } else if (singleInst) {
            resolvedUnidadNombre = resolvedUnidadNombre || singleInst.label;
            resolvedTipoNombre = resolvedTipoNombre || 'Instituto';
          }

          if (resolvedUnidadNombre && resolvedUnidadId === null && allUnidades.length > 0) {
            const normTarget = normalizeText(resolvedUnidadNombre);
            const matched = allUnidades.find(
              u => normalizeText(String(u.unidadNombre ?? u.nombre ?? '')) === normTarget
            );
            if (matched) {
              resolvedUnidadId = Number(matched.unidadId ?? matched.id);
            }
          }

          if (
            resolvedUnidadId !== unitMeta.unidadId ||
            resolvedUnidadNombre !== unitMeta.unidadNombre ||
            resolvedTipoNombre !== unitMeta.tipoUnidadNombre
          ) {
            setUnitMeta(prev => ({
              ...prev,
              unidadId: prev.unidadId ?? resolvedUnidadId,
              unidadNombre: prev.unidadNombre ?? resolvedUnidadNombre,
              tipoUnidadNombre: prev.tipoUnidadNombre ?? resolvedTipoNombre
            }));
          }
        }

        // If backend already provides materias breakdown directly in mapa-docente, use it
        if (Array.isArray(fetchedData.materias)) {
          const materiasChart = addColors(fetchedData.materias, MATERIAS_COLORS);
          setData({
            totalDocentes: fetchedData.totalDocentes || 0,
            unitTypes: [],
            centros: [],
            departamentos: [],
            institutos: [],
            materias: materiasChart
          });
          return;
        }

        // Filter active materias linked to this unidad
        const activeMaterias = allMaterias.filter(m => !isMateriaInactive(m?.estado));
        const hasAnyUnidadField = activeMaterias.some(
          m =>
            m?.unidadId != null ||
            m?.unidad_id != null ||
            m?.unidad?.unidadId != null ||
            m?.unidad?.id != null ||
            m?.materiaUnidadId != null ||
            m?.unidadNombre != null ||
            m?.unidad?.unidadNombre != null ||
            m?.unidad?.nombre != null
        );

        const unitMateriasRaw = hasAnyUnidadField
          ? activeMaterias.filter(m => {
              const mUnidadId =
                m?.unidadId ??
                m?.unidad_id ??
                m?.unidad?.unidadId ??
                m?.unidad?.id ??
                m?.materiaUnidadId ??
                null;
              if (resolvedUnidadId !== null && mUnidadId !== null) {
                return Number(mUnidadId) === Number(resolvedUnidadId);
              }
              const mUnidadNombre =
                m?.unidadNombre ?? m?.unidad?.unidadNombre ?? m?.unidad?.nombre ?? '';
              if (resolvedUnidadNombre && mUnidadNombre) {
                return normalizeText(String(mUnidadNombre)) === normalizeText(resolvedUnidadNombre);
              }
              return false;
            })
          : activeMaterias;

        // Disambiguate duplicate materia names using planEstudio if needed
        const nameCounts = new Map<string, number>();
        unitMateriasRaw.forEach(m => {
          const rawName = String(m?.nombreMateria ?? m?.materiaNombre ?? m?.nombre ?? '').trim();
          const key = normalizeText(rawName);
          nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
        });

        const unitMaterias = unitMateriasRaw.map(m => {
          const id = Number(m?.materiaId ?? m?.id);
          const rawName = String(m?.nombreMateria ?? m?.materiaNombre ?? m?.nombre ?? `Materia #${id}`).trim();
          const plan = m?.planEstudio ?? m?.materiaPlanEstudio ?? m?.nroPlan ?? m?.plan ?? null;
          const isDuplicateName = (nameCounts.get(normalizeText(rawName)) || 0) > 1;
          const label = isDuplicateName && plan ? `${rawName} (Plan ${plan})` : rawName;
          return { id, rawName, label };
        });

        // Fetch filtered docentes for this unidad to count docentes assigned per materia
        const buildDocentesUrl = (pageNum: number) => {
          const p = new URLSearchParams(docentesParams.toString());
          p.set('page', String(pageNum));
          p.set('size', '1000');
          return `${apiUrl}/api/docentes?${p.toString()}`;
        };

        let filteredDocentes: any[] = [];
        const firstDocRes = await fetch(buildDocentesUrl(0), {
          headers,
          signal: controller.signal
        });

        if (firstDocRes.status === 401) {
          if (onLogout) onLogout();
          throw new Error('No autorizado');
        }

        if (firstDocRes.ok) {
          const firstDocData = await firstDocRes.json();
          filteredDocentes = Array.isArray(firstDocData?.content)
            ? firstDocData.content
            : Array.isArray(firstDocData)
              ? firstDocData
              : [];

          const totalPages = firstDocData?.totalPages || 1;
          if (totalPages > 1) {
            const remainingPages = Array.from({ length: totalPages - 1 }, (_, i) => i + 1);
            const remainingResponses = await Promise.all(
              remainingPages.map(p =>
                fetch(buildDocentesUrl(p), { headers, signal: controller.signal })
                  .then(r => (r.ok ? r.json() : { content: [] }))
                  .catch(() => ({ content: [] }))
              )
            );
            remainingResponses.forEach(pageData => {
              if (Array.isArray(pageData?.content)) {
                filteredDocentes = filteredDocentes.concat(pageData.content);
              }
            });
          }
        }

        // Fetch and cache /api/docentes/{id} for docentes not yet in cache
        const docenteIds = Array.from(
          new Set(
            filteredDocentes
              .map(d => Number(d?.usuarioId ?? d?.id))
              .filter(id => Number.isFinite(id) && id > 0)
          )
        );

        const missingIds = docenteIds.filter(id => !docenteDetailsCacheRef.current.has(id));
        const BATCH_SIZE = 15;
        for (let i = 0; i < missingIds.length; i += BATCH_SIZE) {
          const batch = missingIds.slice(i, i + BATCH_SIZE);
          await Promise.all(
            batch.map(async id => {
              try {
                const detailRes = await fetch(`${apiUrl}/api/docentes/${id}`, {
                  headers,
                  signal: controller.signal
                });
                if (detailRes.ok) {
                  const detailJson = await detailRes.json();
                  docenteDetailsCacheRef.current.set(id, detailJson);
                }
              } catch (err: any) {
                if (err?.name === 'AbortError') throw err;
              }
            })
          );
        }

        // Count unique docentes per linked materia
        const countByMateriaId = new Map<number, number>();
        const materiaIdByNormName = new Map<string, number>();
        unitMaterias.forEach(m => {
          countByMateriaId.set(m.id, 0);
          const norm = normalizeText(m.rawName);
          if (!materiaIdByNormName.has(norm)) {
            materiaIdByNormName.set(norm, m.id);
          }
        });

        docenteIds.forEach(docId => {
          const detail = docenteDetailsCacheRef.current.get(docId);
          const actividades = Array.isArray(detail?.actividadesActuales)
            ? detail.actividadesActuales
            : [];
          const seenForDocente = new Set<number>();

          actividades.forEach((act: any) => {
            let matchedMateriaId: number | null = null;
            const actMatId = Number(act?.materiaId);
            if (Number.isFinite(actMatId) && countByMateriaId.has(actMatId)) {
              matchedMateriaId = actMatId;
            } else if (act?.materiaNombre) {
              const byName = materiaIdByNormName.get(normalizeText(String(act.materiaNombre)));
              if (byName !== undefined) {
                matchedMateriaId = byName;
              }
            }

            if (matchedMateriaId !== null && !seenForDocente.has(matchedMateriaId)) {
              seenForDocente.add(matchedMateriaId);
              countByMateriaId.set(
                matchedMateriaId,
                (countByMateriaId.get(matchedMateriaId) || 0) + 1
              );
            }
          });
        });

        const materiasDonut: DonutData[] = unitMaterias
          .map(m => ({
            label: m.label,
            value: countByMateriaId.get(m.id) || 0,
            color: ''
          }))
          .sort((a, b) => {
            if (b.value !== a.value) return b.value - a.value;
            return a.label.localeCompare(b.label, 'es', { sensitivity: 'base' });
          })
          .map((item, idx) => ({
            ...item,
            color: MATERIAS_COLORS[idx % MATERIAS_COLORS.length]
          }));

        setData({
          totalDocentes: fetchedData.totalDocentes ?? docenteIds.length,
          unitTypes: [],
          centros: [],
          departamentos: [],
          institutos: [],
          materias: materiasDonut
        });
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        console.error("Error fetching teaching map data:", err);
      }
    };

    loadDashboardData();

    return () => controller.abort();
    // ------------------------------------------------------------------------
  }, [appliedFilters, availableFilters, userIsUnitAdmin, unitCatalogsLoaded, allMaterias, allUnidades, unitMeta.unidadId, unitMeta.unidadNombre, unitMeta.tipoUnidadNombre]);

  return (
    <div className="dashboard-layout">
      <Topbar onLogout={onLogout} />

      {tooltip && (
        <div className="chart-tooltip" style={{ left: tooltip.x, top: tooltip.y }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', backgroundColor: tooltip.color, borderRadius: '50%' }}></span>
            <span>{tooltip.label}</span>
          </div>
          <div style={{ marginTop: '4px', paddingLeft: '16px' }}>
            <strong>{tooltip.value}</strong> docentes asignados
          </div>
        </div>
      )}

      <div className="dashboard-body">
        <Sidebar activeItem="inicio" onNavigate={onNavigate} />

        {/* Main Content */}
        <main className="main-content">
          <div className="content-area">
            <FilterBar
              availableFilters={availableFilters}
              appliedFilters={appliedFilters}
              onAddFilter={handleAddFilter}
              onRemoveFilter={handleRemoveFilter}
              onSearch={(term) => console.log('Searching for:', term)}
              inlineTags
            />

            {!data ? (
              <div className="loading-state">Cargando tablero...</div>
            ) : userIsUnitAdmin ? (
              <div className="dashboard-grid">
                <div className="card main-card unit-admin-card">
                  <div className="card-header main-card-header">
                    <h2>{unitHeaderTitle}</h2>
                  </div>
                  <div className="card-content main-card-content unit-admin-card-content">
                    <div className="legend-section unit-admin-legend-section">
                      {(data.materias || []).length === 0 ? (
                        <p className="unit-admin-empty-legend">
                          No hay materias vinculadas a esta unidad.
                        </p>
                      ) : (
                        <ul className="legend-list">
                          {(data.materias || []).map((item: DonutData, idx: number) => (
                            <li
                              key={idx}
                              className="legend-item legend-item--clickable"
                              role="button"
                              tabIndex={0}
                              onClick={() => handleChartClick('materia', item.label)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleChartClick('materia', item.label);
                                }
                              }}
                              title={`Ver docentes de ${item.label} en Listado`}
                            >
                              <span className="legend-color" style={{ backgroundColor: item.color }}></span>
                              <span className="legend-label">{item.label}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="chart-section unit-admin-chart-section">
                      <DonutChart
                        data={data.materias || []}
                        size={210}
                        thickness={42}
                        centerText={(data.totalDocentes || 0).toString()}
                        centerSubtext="Docentes"
                        onMouseMove={handleMouseMove}
                        onMouseLeave={handleMouseLeave}
                        onClick={(label) => handleChartClick('materia', label)}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="dashboard-grid">
                {/* Main Card */}
                <div className="card main-card">
                  <div className="card-header main-card-header">
                    <h2>Fac. de Filosofía, Humanidades y Artes</h2>
                  </div>
                  <div className="card-content main-card-content">
                    <div className="legend-section">
                      <ul className="legend-list">
                        {data.unitTypes.map((item: DonutData, idx: number) => (
                          <li key={idx} className="legend-item">
                            <span className="legend-color" style={{ backgroundColor: item.color }}></span>
                            <span className="legend-label">{item.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="chart-section">
                      <DonutChart
                        data={data.unitTypes || []}
                        size={200}
                        thickness={40}
                        centerText={(data.totalDocentes || 0).toString()}
                        centerSubtext="Docentes"
                        onMouseMove={handleMouseMove}
                        onMouseLeave={handleMouseLeave}
                        onClick={(label) => handleChartClick('tipoUnidad', label)}
                      />
                    </div>
                  </div>
                </div>

                {/* Sub Cards */}
                <div className="sub-cards-container">
                  {/* Centros */}
                  <div className="card sub-card">
                    <div className="card-header sub-card-header">
                      <h3>Centros</h3>
                    </div>
                    <div className="card-content sub-card-content">
                      <div className="legend-wrapper-sm">
                        <ul className="legend-list compact">
                          {data.centros.map((item: DonutData, idx: number) => (
                            <li key={idx} className="legend-item">
                              <span className="legend-color" style={{ backgroundColor: item.color }}></span>
                              <span className="legend-label">{item.label}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="chart-section-sm">
                        <DonutChart
                          data={data.centros || []}
                          size={100}
                          thickness={20}
                          centerText={(data.centros || []).reduce((acc: number, val: DonutData) => acc + val.value, 0).toString()}
                          centerSubtext="Docentes"
                          onMouseMove={handleMouseMove}
                          onMouseLeave={handleMouseLeave}
                          onClick={(label) => handleChartClick('unidad', label, 'Centro')}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Departamentos */}
                  <div className="card sub-card">
                    <div className="card-header sub-card-header">
                      <h3>Departamentos</h3>
                    </div>
                    <div className="card-content sub-card-content">
                      <div className="legend-wrapper-sm">
                        <ul className="legend-list compact">
                          {data.departamentos.map((item: DonutData, idx: number) => (
                            <li key={idx} className="legend-item">
                              <span className="legend-color" style={{ backgroundColor: item.color }}></span>
                              <span className="legend-label">{item.label}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="chart-section-sm">
                        <DonutChart
                          data={data.departamentos || []}
                          size={100}
                          thickness={20}
                          centerText={(data.departamentos || []).reduce((acc: number, val: DonutData) => acc + val.value, 0).toString()}
                          centerSubtext="Docentes"
                          onMouseMove={handleMouseMove}
                          onMouseLeave={handleMouseLeave}
                          onClick={(label) => handleChartClick('unidad', label, 'Departamento')}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Institutos */}
                  <div className="card sub-card">
                    <div className="card-header sub-card-header">
                      <h3>Institutos</h3>
                    </div>
                    <div className="card-content sub-card-content">
                      <div className="legend-wrapper-sm">
                        <ul className="legend-list compact">
                          {data.institutos.map((item: DonutData, idx: number) => (
                            <li key={idx} className="legend-item">
                              <span className="legend-color" style={{ backgroundColor: item.color }}></span>
                              <span className="legend-label">{item.label}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="chart-section-sm">
                        <DonutChart
                          data={data.institutos || []}
                          size={100}
                          thickness={20}
                          centerText={(data.institutos || []).reduce((acc: number, val: DonutData) => acc + val.value, 0).toString()}
                          centerSubtext="Docentes"
                          onMouseMove={handleMouseMove}
                          onMouseLeave={handleMouseLeave}
                          onClick={(label) => handleChartClick('unidad', label, 'Instituto')}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
            {/* Toast / Notification Floating Modal with Progress Bar */}
            {showNotificationToast && (vencimientosResumen || licenciasCount > 0 || alertasCount > 0 || renunciasParteCount > 0) && (
              <div
                className={`dashboard-alert-modal-container ${isToastClosing ? 'closing' : ''}`}
                onMouseEnter={() => setIsToastPaused(true)}
                onMouseLeave={() => setIsToastPaused(false)}
                role="alert"
                aria-live="polite"
              >
                <button
                  type="button"
                  className="dashboard-alert-modal-close"
                  onClick={handleCloseToast}
                  title="Cerrar notificación"
                  aria-label="Cerrar notificación"
                >
                  <FiX />
                </button>

                <div className="dashboard-alert-modal-body">
                  <div className="dashboard-alert-modal-icon-col">
                    <FiAlertCircle className="dashboard-alert-modal-icon" />
                  </div>

                  <div className="dashboard-alert-modal-content-col">
                    {(vencimientosResumen?.totalPorVencer || 0) > 0 && (
                      <div className="dashboard-alert-modal-row">
                        <span className="dashboard-alert-modal-text">
                          <strong className="dashboard-alert-modal-keyword">VENCIMIENTOS:</strong> Tiene{' '}
                          {vencimientosResumen?.totalPorVencer || 0} docent
                          {(vencimientosResumen?.totalPorVencer || 0) === 1 ? 'e' : 'es'} con designación por vencer
                        </span>
                        <button
                          type="button"
                          className="dashboard-alert-modal-link-btn"
                          onClick={() => onNavigate && onNavigate('vencimientos')}
                        >
                          Ver más detalles
                        </button>
                      </div>
                    )}

                    {canManageLicencias && licenciasCount > 0 && (
                      <div className="dashboard-alert-modal-row">
                        <span className="dashboard-alert-modal-text">
                          <strong className="dashboard-alert-modal-keyword">LICENCIAS:</strong> Tiene{' '}
                          {licenciasCount} solicitud{licenciasCount === 1 ? '' : 'es'} de licencia pendiente{licenciasCount === 1 ? '' : 's'}
                        </span>
                        <button
                          type="button"
                          className="dashboard-alert-modal-link-btn"
                          onClick={() => onNavigate && onNavigate('tramites', { tab: 'licencias' })}
                        >
                          Ver más detalles
                        </button>
                      </div>
                    )}

                    {canManageLicencias && alertasCount > 0 && (
                      <div className="dashboard-alert-modal-row">
                        <span className="dashboard-alert-modal-text">
                          <strong className="dashboard-alert-modal-keyword">ALERTAS:</strong> Tiene{' '}
                          {alertasCount} alerta{alertasCount === 1 ? '' : 's'} de corrección pendiente{alertasCount === 1 ? '' : 's'}
                        </span>
                        <button
                          type="button"
                          className="dashboard-alert-modal-link-btn"
                          onClick={() => onNavigate && onNavigate('alertas')}
                        >
                          Ver más detalles
                        </button>
                      </div>
                    )}

                    {canManageLicencias && renunciasParteCount > 0 && (
                      <div className="dashboard-alert-modal-row">
                        <span className="dashboard-alert-modal-text">
                          <strong className="dashboard-alert-modal-keyword">RENUNCIAS:</strong> Tiene{' '}
                          {renunciasParteCount} renuncia{renunciasParteCount === 1 ? '' : 's'} en parte de novedades pendiente{renunciasParteCount === 1 ? '' : 's'} de resolución
                        </span>
                        <button
                          type="button"
                          className="dashboard-alert-modal-link-btn"
                          onClick={() => onNavigate && onNavigate('tramites', { tab: 'renuncias', renunciasEstado: 'PARTE_NOVEDADES' })}
                        >
                          Ver más detalles
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Progress bar line that stretches/fills across to show remaining time */}
                <div className="dashboard-alert-modal-progress-track">
                  <div
                    className={`dashboard-alert-modal-progress-fill ${isToastPaused ? 'paused' : ''}`}
                  />
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
