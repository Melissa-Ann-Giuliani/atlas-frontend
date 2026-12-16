import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import { FiChevronRight, FiX, FiCheck, FiShield, FiMonitor, FiAlertTriangle } from 'react-icons/fi';
import { FaUserEdit } from 'react-icons/fa';
import Sidebar from '../../components/Sidebar';
import Topbar from '../../components/Topbar';
import SaldoLicenciaCard from '../../components/SaldoLicenciaCard';
import NotificarErrorModal from '../../components/NotificarErrorModal';
import { normalizeSaldoLicencia, type SaldoLicenciaDTO } from '../../utils/saldoLicencias';
import {
  getCurrentUserFromToken,
  getUserUnitInfo,
  isAuditor,
  isDocente,
  isGlobalAdmin,
  isUnitAdmin,
  setCachedUserProfileSummary,
} from '../../utils/auth';
import './Perfil.css';

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as LooseRecord)
    : null;

const getStr = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

type PerfilTargetPage =
  | 'inicio'
  | 'listado'
  | 'tramites'
  | 'gestion'
  | 'vencimientos'
  | 'historial'
  | 'alertas'
  | 'perfil'
  | 'solicitar_licencia'
  | 'docente_detalle';

interface PerfilProps {
  onLogout?: () => void;
  onNavigate?: (page: PerfilTargetPage, data?: unknown) => void;
}

type ProfileViewMode = 'administrador' | 'docente';
type ActiveModal = null | 'editar' | 'password' | '2fa' | 'sesiones';

interface UserProfileData {
  id: number | null;
  username: string;
  nombre: string;
  apellido: string;
  emailInstitucional: string;
  telefonos: string[];
  cargo: string;
  cargoRaw: string;
  fechaIngreso: string | null;
  unidadId: number | null;
  unidadNombre: string;
  tipoUnidadNombre: string;
}

interface DocenteActividad {
  funcionId: number;
  funcionNombre: string;
  funcionHoras: number;
  cargoId: number;
  materiaId: number;
  materiaNombre: string;
}

interface DocenteProfileData {
  usuarioId: number;
  dni?: number | string;
  legajo?: number | string;
  cargosCount: number;
  horasTotales: number;
  materiasCount: number;
  proyectosCount: number;
  licenciasCount: number;
  actividades: DocenteActividad[];
  saldoLicencia: SaldoLicenciaDTO | null;
}

interface ActividadReciente {
  id: number;
  prefix: string;
  highlight: string;
  timestamp: string;
}

interface ResumenGestion {
  docentes: number | null;
  tramitesPendientes: number | null;
  materias: number | null;
  unidades: number | null;
}

const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const normalizeText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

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

const formatDisplayCargo = (raw?: string | null): string => {
  if (!raw) return '';
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();

  const dictionary: Record<string, string> = {
    DIRECCION_DE_PERSONAL: 'Dirección de Personal',
    'DIRECCION DE PERSONAL': 'Dirección de Personal',
    SECRETARIA_ADMINISTRATIVA: 'Secretaría Administrativa',
    'SECRETARIA ADMINISTRATIVA': 'Secretaría Administrativa',
    VICE_DIRECTOR_DE_DEPARTAMENTO: 'Vice Dir. de Departamento',
    VICEDIRECTOR_DE_DEPARTAMENTO: 'Vice Dir. de Departamento',
    DIRECTOR_DE_DEPARTAMENTO: 'Director de Departamento',
    DIRECTOR_DE_INSTITUTO: 'Director de Instituto',
    DIRECTOR_DE_CENTRO: 'Director de Centro',
    DECANO: 'Decano',
    VICEDECANO: 'Vicedecano',
  };

  if (dictionary[upper]) return dictionary[upper];

  if (trimmed.includes('_') || trimmed === upper) {
    const minorWords = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'en', 'a']);
    return trimmed
      .split(/[_\s]+/)
      .map((word, idx) => {
        const lower = word.toLowerCase();
        if (idx > 0 && minorWords.has(lower)) return lower;
        return lower.charAt(0).toUpperCase() + lower.slice(1);
      })
      .join(' ');
  }

  return trimmed;
};

const parseDateParts = (rawDate?: string | null): { year: number; monthIdx: number; day: number } | null => {
  if (!rawDate) return null;
  const isoPart = rawDate.split('T')[0];
  const segments = isoPart.split('-');
  if (segments.length === 3) {
    const year = Number(segments[0]);
    const monthIdx = Number(segments[1]) - 1;
    const day = Number(segments[2]);
    if (year > 1900 && monthIdx >= 0 && monthIdx <= 11 && day >= 1 && day <= 31) {
      return { year, monthIdx, day };
    }
  }
  const date = new Date(rawDate);
  if (Number.isNaN(date.getTime())) return null;
  return {
    year: date.getFullYear(),
    monthIdx: date.getMonth(),
    day: date.getDate(),
  };
};

const formatFechaIngresoFull = (rawDate?: string | null): string => {
  const parts = parseDateParts(rawDate);
  if (!parts) return 'No registrada';
  return `${parts.day} de ${MONTHS_ES[parts.monthIdx]} ${parts.year}`;
};

const formatDesdeMesAnio = (rawDate?: string | null): string => {
  const parts = parseDateParts(rawDate);
  if (!parts) return '';
  return `${MONTHS_ES[parts.monthIdx]} ${parts.year}`;
};

const formatRelativeDateTime = (rawDate?: string | null): string => {
  if (!rawDate) return '-';
  const date = new Date(rawDate);
  if (Number.isNaN(date.getTime())) return rawDate;

  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return `Hoy, ${hours}:${minutes}`;
  if (diffDays === 1) return `Ayer, ${hours}:${minutes}`;

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}, ${hours}:${minutes}`;
};

const formatActivityFromCambio = (rawCambio: unknown): ActividadReciente => {
  const cambio = asRecord(rawCambio) || {};
  const op = getStr(cambio.tipoOperacion).toUpperCase();
  const categoria = getStr(cambio.categoria).trim();
  const campo = getStr(cambio.campoAfectado).trim();
  const catLower = categoria.toLowerCase();
  const campoLower = campo.toLowerCase();
  const target = getStr(cambio.usuarioAfectadoNombreCompleto || cambio.valorNuevo).trim();

  let prefix = 'Registró un cambio';

  if (op === 'ALTA') {
    if (catLower.includes('licencia')) prefix = 'Aprobó la licencia de ';
    else if (catLower.includes('renuncia')) prefix = 'Aprobó la renuncia de ';
    else if (catLower.includes('designaci') || catLower.includes('cargo')) prefix = 'Asignó cargo a ';
    else if (catLower.includes('docente') || catLower.includes('usuario')) prefix = 'Dio de alta a ';
    else if (categoria) prefix = `Registró ${categoria.toLowerCase()} en `;
    else prefix = 'Registró alta de ';
  } else if (op === 'BAJA') {
    if (catLower.includes('cargo')) prefix = 'Dio de baja cargo de ';
    else if (catLower.includes('docente') || catLower.includes('usuario')) prefix = 'Dio de baja a ';
    else if (categoria) prefix = `Dio de baja ${categoria.toLowerCase()} de `;
    else prefix = 'Registró baja de ';
  } else if (op === 'MODIFICACION') {
    if (campoLower) prefix = `Cambió ${campoLower} de `;
    else if (categoria) prefix = `Modificó ${categoria.toLowerCase()} de `;
    else prefix = 'Modificó datos de ';
  } else if (categoria) {
    prefix = `${categoria}: `;
  }

  return {
    id: Number(cambio.id) || Math.random(),
    prefix: target ? prefix : prefix.replace(/\s+(de|a|en)\s*$/i, ''),
    highlight: target,
    timestamp: formatRelativeDateTime(getStr(cambio.fechaHora)),
  };
};

const formatFullTimestamp = (ms: number | null): string => {
  if (!ms) return 'No disponible';
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return 'No disponible';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

interface NativeModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  closedBy?: 'any' | 'closerequest';
  children: React.ReactNode;
}

function NativeModalDialog({
  open,
  onClose,
  title,
  closedBy = 'closerequest',
  children,
}: NativeModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for closedby="any" light dismiss (only when native closedBy is missing)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || closedBy !== 'any' || 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [closedBy]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="perfil-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
      {...({ closedby: closedBy } as Record<string, string>)}
    >
      <div className="perfil-dialog-header">
        <h1 id={titleId} className="perfil-dialog-title">
          {title}
        </h1>
        <button
          type="button"
          className="perfil-dialog-close"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar ventana"
        >
          <FiX size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="perfil-dialog-body">{children}</div>
    </dialog>
  );
}

export default function Perfil({ onLogout, onNavigate }: PerfilProps) {
  const userIsGlobalAdmin = useMemo(() => isGlobalAdmin(), []);
  const userIsUnitAdmin = useMemo(() => isUnitAdmin(), []);
  const userIsAuditor = useMemo(() => isAuditor(), []);
  const userIsDocente = useMemo(() => isDocente(), []);
  const showRoleSwitcher = userIsUnitAdmin && !userIsGlobalAdmin;
  // RF-31: solo ADMIN_GLOBAL y ADMIN_UNIDAD pueden editar su propio perfil; DOCENTE y AUDITOR son solo lectura
  const canEditProfile = userIsGlobalAdmin || userIsUnitAdmin;

  const tokenUser = useMemo(() => getCurrentUserFromToken(), []);
  const tokenUnit = useMemo(() => getUserUnitInfo(), []);

  const [viewMode, setViewMode] = useState<ProfileViewMode>('administrador');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [isReportErrorOpen, setIsReportErrorOpen] = useState<boolean>(false);
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(true);
  const [isLoadingActivities, setIsLoadingActivities] = useState<boolean>(true);

  const [profile, setProfile] = useState<UserProfileData>(() => ({
    id: tokenUser.id,
    username: tokenUser.username || '',
    nombre: tokenUser.nombre || '',
    apellido: tokenUser.apellido || '',
    emailInstitucional: tokenUser.correo || '',
    telefonos: [],
    cargo: formatDisplayCargo(tokenUser.cargo),
    cargoRaw: tokenUser.cargo || '',
    fechaIngreso: tokenUser.fechaIngreso,
    unidadId: tokenUnit.unidadId,
    unidadNombre: tokenUnit.unidadNombre || '',
    tipoUnidadNombre: tokenUnit.tipoUnidadNombre || '',
  }));

  const [docenteProfile, setDocenteProfile] = useState<DocenteProfileData | null>(null);
  const [actividades, setActividades] = useState<ActividadReciente[]>([]);
  const [resumen, setResumen] = useState<ResumenGestion>({
    docentes: null,
    tramitesPendientes: null,
    materias: null,
    unidades: null,
  });

  // Edit profile form state
  const [editNombre, setEditNombre] = useState('');
  const [editApellido, setEditApellido] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editTelefonos, setEditTelefonos] = useState('');
  const [editFeedback, setEditFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Change password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const adminTabRef = useRef<HTMLButtonElement>(null);
  const docenteTabRef = useRef<HTMLButtonElement>(null);
  const editFormIds = {
    nombre: useId(),
    apellido: useId(),
    email: useId(),
    telefonos: useId(),
    telefonosHint: useId(),
    currentPwd: useId(),
    newPwd: useId(),
    newPwdHint: useId(),
    confirmPwd: useId(),
  };

  useEffect(() => {
    const controller = new AbortController();
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
    const token = localStorage.getItem('token');
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    const loadProfileAndStats = async () => {
      setIsLoadingProfile(true);
      setIsLoadingActivities(true);

      let resolvedUser: LooseRecord | null = null;
      let resolvedId: number | null = tokenUser.id;
      let resolvedUnidadId: number | null = tokenUnit.unidadId;
      let resolvedUnidadNombre: string = tokenUnit.unidadNombre || '';
      let resolvedTipoUnidadNombre: string = tokenUnit.tipoUnidadNombre || '';

      try {
        // 1. Resolve current user record from backend (skip admin-only /api/usuarios endpoints for DOCENTE)
        if (!userIsDocente && resolvedId !== null) {
          const byIdRes = await fetch(`${apiUrl}/api/usuarios/${resolvedId}`, {
            headers,
            signal: controller.signal,
          }).catch(() => null);

          if (byIdRes?.status === 401) {
            onLogout?.();
            return;
          }
          if (byIdRes?.ok) {
            resolvedUser = asRecord(await byIdRes.json());
          }
        }

        if (!userIsDocente && !resolvedUser) {
          const meRes = await fetch(`${apiUrl}/api/usuarios/me`, {
            headers,
            signal: controller.signal,
          }).catch(() => null);

          if (meRes?.status === 401) {
            onLogout?.();
            return;
          }
          if (meRes?.ok) {
            resolvedUser = asRecord(await meRes.json());
          }
        }

        if (!userIsDocente && !resolvedUser && tokenUser.username) {
          const searchRes = await fetch(
            `${apiUrl}/api/usuarios?search=${encodeURIComponent(tokenUser.username)}&size=20`,
            { headers, signal: controller.signal }
          ).catch(() => null);

          if (searchRes?.status === 401) {
            onLogout?.();
            return;
          }
          if (searchRes?.ok) {
            const searchData = await searchRes.json();
            const list: LooseRecord[] = Array.isArray(searchData?.content)
              ? (searchData.content as LooseRecord[])
              : Array.isArray(searchData)
                ? (searchData as LooseRecord[])
                : [];
            const matched = list.find((u) => {
              const nestedUsr = asRecord(u.usuario);
              return (
                normalizeText(getStr(u.username || nestedUsr?.username)) ===
                normalizeText(tokenUser.username || '')
              );
            });
            if (matched) {
              resolvedUser = matched;
              const matchedId = matched.id ?? matched.usuarioId ?? null;
              if (matchedId != null && !Number.isNaN(Number(matchedId))) {
                resolvedId = Number(matchedId);
                const detailRes = await fetch(`${apiUrl}/api/usuarios/${resolvedId}`, {
                  headers,
                  signal: controller.signal,
                }).catch(() => null);
                if (detailRes?.ok) {
                  const detailJson = asRecord(await detailRes.json());
                  if (detailJson) {
                    resolvedUser = { ...matched, ...detailJson };
                  }
                }
              }
            }
          }
        }

        if (resolvedUser) {
          const nestedUsr = asRecord(resolvedUser.usuario);
          const nestedUni = asRecord(resolvedUser.unidad);
          const nestedTipo = asRecord(nestedUni?.tipoUnidad);

          const candidateId = resolvedUser.id ?? resolvedUser.usuarioId ?? nestedUsr?.id ?? null;
          if (candidateId !== null && !Number.isNaN(Number(candidateId))) {
            resolvedId = Number(candidateId);
          }
          if (resolvedUnidadId === null) {
            const uId = resolvedUser.unidadId ?? nestedUni?.unidadId ?? nestedUni?.id ?? null;
            if (uId !== null && !Number.isNaN(Number(uId))) resolvedUnidadId = Number(uId);
          }
          if (!resolvedUnidadNombre) {
            resolvedUnidadNombre = getStr(
              resolvedUser.unidadNombre ?? nestedUni?.unidadNombre ?? nestedUni?.nombre
            );
          }
          if (!resolvedTipoUnidadNombre) {
            resolvedTipoUnidadNombre = getStr(
              resolvedUser.tipoUnidadNombre ??
                nestedTipo?.nombre ??
                nestedUni?.tipoUnidadNombre
            );
          }
        }

        // 2. Fetch supplementary data in parallel
        const [
          resUnidades,
          resDocentesCount,
          resVencimientos,
          resMaterias,
          resDocenteDetail,
          resCambios,
        ] = await Promise.all([
          userIsUnitAdmin || userIsGlobalAdmin
            ? fetch(`${apiUrl}/api/unidades`, { headers, signal: controller.signal }).catch(() => null)
            : Promise.resolve(null),
          !userIsDocente
            ? fetch(`${apiUrl}/api/docentes?estado=Activo&page=0&size=1`, {
                headers,
                signal: controller.signal,
              }).catch(() => null)
            : Promise.resolve(null),
          !userIsDocente
            ? fetch(`${apiUrl}/api/designaciones/vencimientos/resumen`, {
                headers,
                signal: controller.signal,
              }).catch(() => null)
            : Promise.resolve(null),
          !userIsGlobalAdmin && !userIsDocente
            ? fetch(`${apiUrl}/api/materias?size=1000`, {
                headers,
                signal: controller.signal,
              }).catch(() => null)
            : Promise.resolve(null),
          (userIsUnitAdmin || userIsDocente) && resolvedId !== null
            ? fetch(`${apiUrl}/api/docentes/${resolvedId}`, {
                headers,
                signal: controller.signal,
              }).catch(() => null)
            : Promise.resolve(null),
          !userIsDocente
            ? resolvedId !== null
              ? fetch(`${apiUrl}/api/cambios?usuarioId=${resolvedId}&page=0&size=5`, {
                  headers,
                  signal: controller.signal,
                }).catch(() => null)
              : fetch(`${apiUrl}/api/cambios?page=0&size=20`, {
                  headers,
                  signal: controller.signal,
                }).catch(() => null)
            : Promise.resolve(null),
        ]);

        if (controller.signal.aborted) return;

        // Parse vencimientos resumen (also gives unidad metadata for unit admin if missing)
        let tramitesCount: number | null = null;
        if (resVencimientos?.ok) {
          const vencData = await resVencimientos.json();
          if (typeof vencData?.totalPorVencer === 'number') {
            tramitesCount = vencData.totalPorVencer;
          }
          if (userIsUnitAdmin) {
            if (resolvedUnidadId === null && vencData?.unidadId != null) {
              resolvedUnidadId = Number(vencData.unidadId);
            }
            if (!resolvedUnidadNombre && vencData?.unidadNombre) {
              resolvedUnidadNombre = String(vencData.unidadNombre);
            }
          }
        }

        // Parse /api/unidades for Admin Global count and Unit Admin metadata enrichment
        let unidadesCount: number | null = null;
        if (resUnidades?.ok) {
          const unidadesData = await resUnidades.json();
          const unidadesList: LooseRecord[] = Array.isArray(unidadesData)
            ? (unidadesData as LooseRecord[])
            : Array.isArray(unidadesData?.content)
              ? (unidadesData.content as LooseRecord[])
              : [];

          const activeUnidades = unidadesList.filter(
            (u) => u.activo !== false && !isMateriaInactive(getStr(u.estado))
          );
          unidadesCount = activeUnidades.length;

          if (userIsUnitAdmin) {
            let matchedUnit: LooseRecord | null = null;
            if (resolvedUnidadId !== null) {
              matchedUnit =
                unidadesList.find((u) => Number(u.unidadId ?? u.id) === Number(resolvedUnidadId)) ||
                null;
            } else if (resolvedUnidadNombre) {
              const normTarget = normalizeText(resolvedUnidadNombre);
              matchedUnit =
                unidadesList.find(
                  (u) => normalizeText(getStr(u.unidadNombre ?? u.nombre)) === normTarget
                ) || null;
            }
            if (matchedUnit) {
              const matchedTipo = asRecord(matchedUnit.tipoUnidad);
              resolvedUnidadId = resolvedUnidadId ?? Number(matchedUnit.unidadId ?? matchedUnit.id);
              resolvedUnidadNombre =
                resolvedUnidadNombre || getStr(matchedUnit.unidadNombre || matchedUnit.nombre);
              resolvedTipoUnidadNombre =
                resolvedTipoUnidadNombre ||
                getStr(
                  matchedUnit.tipoUnidadNombre ||
                    matchedTipo?.tipoUnidadNombre ||
                    matchedTipo?.nombre
                );
            }
          }
        }

        // Parse linked docente profile (for Admin de Unidad's "Docente" tab + phone/fechaIngreso enrichment)
        let docData: LooseRecord | null = null;
        if (resDocenteDetail?.ok) {
          docData = asRecord(await resDocenteDetail.json());
          if (docData) {
            const docDp = asRecord(docData.datosPersonales);
            const cargosArr: unknown[] = Array.isArray(docData.designacionesYCargos)
              ? docData.designacionesYCargos
              : [];
            const actArr: DocenteActividad[] = Array.isArray(docData.actividadesActuales)
              ? (docData.actividadesActuales as DocenteActividad[])
              : [];
            const licArr: unknown[] = Array.isArray(docData.licenciasActuales)
              ? docData.licenciasActuales
              : [];
            const horasFromActividades = actArr.reduce(
              (acc, item) => acc + (Number(item.funcionHoras) || 0),
              0
            );
            const horasFromCargos = cargosArr.reduce<number>((acc, rawCargoItem) => {
              const cargoObj = asRecord(rawCargoItem);
              if (!cargoObj) return acc;
              const estadoNorm = normalizeText(getStr(cargoObj.estado));
              if (estadoNorm.includes('baja') || estadoNorm.includes('inactiv')) return acc;
              return acc + (Number(cargoObj.horasOcupadas) || 0);
            }, 0);
            const horasTotales =
              horasFromActividades > 0 ? horasFromActividades : horasFromCargos;

            const isProyectoActividad = (act: DocenteActividad): boolean => {
              const fn = normalizeText(act.funcionNombre || '');
              return (
                fn.includes('investigaci') ||
                fn.includes('extensi') ||
                fn.includes('proyecto')
              );
            };

            const materiaKeys = new Set<string>();
            const proyectoKeys = new Set<string>();
            actArr.forEach((act) => {
              const key =
                act.materiaId != null
                  ? `id:${act.materiaId}`
                  : act.materiaNombre
                    ? `name:${normalizeText(act.materiaNombre)}`
                    : '';
              if (isProyectoActividad(act)) {
                proyectoKeys.add(key || `fn:${act.funcionId}-${act.cargoId}`);
              } else if (key) {
                materiaKeys.add(key);
              }
            });

            const explicitProyectos = Array.isArray(docData.proyectosActivos)
              ? docData.proyectosActivos.length
              : Array.isArray(docData.proyectos)
                ? docData.proyectos.length
                : null;
            const proyectosCount =
              explicitProyectos !== null ? explicitProyectos : proyectoKeys.size;

            setDocenteProfile({
              usuarioId: resolvedId as number,
              dni:
                typeof docDp?.dni === 'number' || typeof docDp?.dni === 'string'
                  ? docDp.dni
                  : undefined,
              legajo:
                typeof docDp?.legajo === 'number' || typeof docDp?.legajo === 'string'
                  ? docDp.legajo
                  : typeof docData.legajo === 'number' || typeof docData.legajo === 'string'
                    ? docData.legajo
                    : undefined,
              cargosCount: cargosArr.length,
              horasTotales,
              materiasCount: materiaKeys.size,
              proyectosCount,
              licenciasCount: licArr.length,
              actividades: actArr,
              saldoLicencia: normalizeSaldoLicencia(docData.saldoLicencia),
            });
          }
        }

        // Compose final profile state
        const dp: LooseRecord =
          asRecord(resolvedUser?.datosPersonales) || asRecord(docData?.datosPersonales) || {};
        const usr: LooseRecord = asRecord(resolvedUser?.usuario) || resolvedUser || {};

        const nombre = getStr(usr.nombre || dp.nombre || tokenUser.nombre).trim();
        const apellido = getStr(usr.apellido || dp.apellido || tokenUser.apellido).trim();
        const username = getStr(usr.username || tokenUser.username).trim();
        const emailInstitucional = getStr(
          dp.emailInstitucional ||
            usr.emailInstitucional ||
            usr.correo ||
            usr.email ||
            tokenUser.correo
        ).trim();

        const rawTelefonos =
          usr.telefonos ??
          dp.telefonos ??
          (usr.telefono ? [usr.telefono] : null) ??
          (dp.telefono ? [dp.telefono] : null) ??
          [];
        const telefonos: string[] = Array.isArray(rawTelefonos)
          ? rawTelefonos.map((t: unknown) => getStr(t).trim()).filter(Boolean)
          : typeof rawTelefonos === 'string' && rawTelefonos.trim()
            ? [rawTelefonos.trim()]
            : [];

        const rawCargo = getStr(
          usr.cargoNombre ||
            usr.cargoAdNombre ||
            usr.cargoAudNombre ||
            usr.cargo ||
            tokenUser.cargo
        ).trim();

        const fechaIngreso =
          getStr(
            usr.fechaIngreso ||
              dp.fechaIngreso ||
              usr.fechaCreacion ||
              usr.createdAt ||
              tokenUser.fechaIngreso
          ) || null;

        const nextProfile: UserProfileData = {
          id: resolvedId,
          username,
          nombre,
          apellido,
          emailInstitucional,
          telefonos,
          cargo: formatDisplayCargo(rawCargo),
          cargoRaw: rawCargo,
          fechaIngreso,
          unidadId: resolvedUnidadId,
          unidadNombre: resolvedUnidadNombre,
          tipoUnidadNombre: resolvedTipoUnidadNombre,
        };

        setProfile(nextProfile);
        setCachedUserProfileSummary({ nombre, apellido, username });

        // Parse Resumen de gestión numbers
        let docentesCount: number | null = null;
        if (resDocentesCount?.ok) {
          const docentesData = await resDocentesCount.json();
          if (typeof docentesData?.totalElements === 'number') {
            docentesCount = docentesData.totalElements;
          } else if (Array.isArray(docentesData)) {
            docentesCount = docentesData.length;
          }
        }

        let materiasCount: number | null = null;
        if (resMaterias?.ok) {
          const materiasData = await resMaterias.json();
          const list: LooseRecord[] = Array.isArray(materiasData)
            ? (materiasData as LooseRecord[])
            : Array.isArray(materiasData?.content)
              ? (materiasData.content as LooseRecord[])
              : [];
          const activeMaterias = list.filter((m) => !isMateriaInactive(getStr(m.estado)));

          if (userIsUnitAdmin && (resolvedUnidadId !== null || resolvedUnidadNombre)) {
            const hasUnidadField = activeMaterias.some((m) => {
              const mUni = asRecord(m.unidad);
              return (
                m.unidadId != null ||
                m.unidad_id != null ||
                mUni?.unidadId != null ||
                mUni?.id != null ||
                m.materiaUnidadId != null ||
                m.unidadNombre != null ||
                mUni?.unidadNombre != null ||
                mUni?.nombre != null
              );
            });

            if (hasUnidadField) {
              materiasCount = activeMaterias.filter((m) => {
                const mUni = asRecord(m.unidad);
                const mUnitId =
                  m.unidadId ??
                  m.unidad_id ??
                  mUni?.unidadId ??
                  mUni?.id ??
                  m.materiaUnidadId ??
                  null;
                if (resolvedUnidadId !== null && mUnitId !== null) {
                  return Number(mUnitId) === Number(resolvedUnidadId);
                }
                const mUnitName = getStr(m.unidadNombre ?? mUni?.unidadNombre ?? mUni?.nombre);
                if (resolvedUnidadNombre && mUnitName) {
                  return normalizeText(mUnitName) === normalizeText(resolvedUnidadNombre);
                }
                return false;
              }).length;
            } else {
              materiasCount = activeMaterias.length;
            }
          } else {
            materiasCount = activeMaterias.length;
          }
        }

        setResumen({
          docentes: docentesCount,
          tramitesPendientes: tramitesCount,
          materias: materiasCount,
          unidades: unidadesCount,
        });

        // Parse recent activities
        if (resCambios?.ok) {
          const cambiosJson = await resCambios.json();
          let cambiosList: LooseRecord[] = Array.isArray(cambiosJson?.content)
            ? (cambiosJson.content as LooseRecord[])
            : Array.isArray(cambiosJson)
              ? (cambiosJson as LooseRecord[])
              : [];

          if (resolvedId === null && username) {
            cambiosList = cambiosList.filter((c) => {
              const resp = asRecord(c.usuarioResponsable);
              return normalizeText(getStr(resp?.username)) === normalizeText(username);
            });
          }

          setActividades(cambiosList.slice(0, 5).map(formatActivityFromCambio));
        }
      } catch (err: unknown) {
        const errorName = err instanceof Error ? err.name : '';
        if (errorName !== 'AbortError') {
          console.error('Error al cargar datos del perfil:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingProfile(false);
          setIsLoadingActivities(false);
        }
      }
    };

    loadProfileAndStats();
    return () => controller.abort();
  }, [onLogout, tokenUser, tokenUnit, userIsGlobalAdmin, userIsUnitAdmin, userIsDocente]);

  const fullName = useMemo(() => {
    const combined = `${profile.nombre} ${profile.apellido}`.trim();
    if (combined) return combined;
    return profile.username || 'Usuario';
  }, [profile.nombre, profile.apellido, profile.username]);

  const fullNameComma = useMemo(() => {
    if (profile.apellido && profile.nombre) return `${profile.apellido}, ${profile.nombre}`;
    return fullName;
  }, [profile.apellido, profile.nombre, fullName]);

  const avatarInitial = useMemo(() => {
    const source = profile.nombre || profile.apellido || profile.username || 'U';
    return source.charAt(0).toUpperCase();
  }, [profile.nombre, profile.apellido, profile.username]);

  const unitFullLabel = useMemo(() => {
    const tipo = profile.tipoUnidadNombre.trim();
    const unidad = profile.unidadNombre.trim();
    if (tipo && unidad) {
      if (normalizeText(unidad).startsWith(normalizeText(tipo))) {
        return unidad;
      }
      return `${tipo} de ${unidad}`;
    }
    return unidad || 'Unidad Académica';
  }, [profile.tipoUnidadNombre, profile.unidadNombre]);

  const profileSubtitle = useMemo(() => {
    const desde = formatDesdeMesAnio(profile.fechaIngreso);
    const desdeSuffix = desde ? ` - Desde ${desde}` : '';

    if (userIsGlobalAdmin) {
      const scopePart = profile.cargo
        ? `${profile.cargo} - Facultad de Filosofía, Humanidades y Artes`
        : 'Facultad de Filosofía, Humanidades y Artes';
      return `Administrador Global - ${scopePart}${desdeSuffix}`;
    }

    if (userIsUnitAdmin) {
      return `Administrador de Unidad - ${unitFullLabel}${desdeSuffix}`;
    }

    if (userIsAuditor) {
      const scopePart = profile.cargo ? ` - ${profile.cargo}` : '';
      return `Auditor${scopePart}${desdeSuffix}`;
    }

    if (userIsDocente) {
      const unitPart = profile.unidadNombre ? ` - ${unitFullLabel}` : '';
      return `Docente${unitPart}${desdeSuffix}`;
    }

    const roleText = formatDisplayCargo(tokenUser.rol) || 'Usuario';
    return `${roleText}${desdeSuffix}`;
  }, [
    profile.fechaIngreso,
    profile.cargo,
    profile.unidadNombre,
    userIsGlobalAdmin,
    userIsUnitAdmin,
    userIsAuditor,
    userIsDocente,
    unitFullLabel,
    tokenUser.rol,
  ]);

  const unitFieldLabel = useMemo(() => {
    if (userIsGlobalAdmin) return 'ÁMBITO';
    const tipo = profile.tipoUnidadNombre.trim();
    return tipo ? tipo.toUpperCase() : 'DEPARTAMENTO';
  }, [userIsGlobalAdmin, profile.tipoUnidadNombre]);

  const unitFieldValue = useMemo(() => {
    if (userIsGlobalAdmin) return 'Facultad de Filosofía, Humanidades y Artes';
    return profile.unidadNombre || 'No asignada';
  }, [userIsGlobalAdmin, profile.unidadNombre]);

  const cargoFieldValue = useMemo(() => {
    const cargo = profile.cargo.trim();
    const tipo = profile.tipoUnidadNombre.trim();

    if (!cargo) {
      if (userIsGlobalAdmin) return 'Administrador Global';
      if (userIsUnitAdmin) return 'Administrador de Unidad';
      if (userIsAuditor) return 'Auditor';
      if (userIsDocente) return 'Docente';
      return formatDisplayCargo(tokenUser.rol) || 'Usuario';
    }

    if (userIsUnitAdmin && tipo && !normalizeText(cargo).includes(normalizeText(tipo))) {
      return `${cargo} de ${tipo}`;
    }

    return cargo;
  }, [
    profile.cargo,
    profile.tipoUnidadNombre,
    userIsGlobalAdmin,
    userIsUnitAdmin,
    userIsAuditor,
    userIsDocente,
    tokenUser.rol,
  ]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!showRoleSwitcher) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next: ProfileViewMode = viewMode === 'administrador' ? 'docente' : 'administrador';
      setViewMode(next);
      (next === 'administrador' ? adminTabRef : docenteTabRef).current?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setViewMode('administrador');
      adminTabRef.current?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      setViewMode('docente');
      docenteTabRef.current?.focus();
    }
  };

  const openEditModal = () => {
    if (!canEditProfile) return;
    setEditNombre(profile.nombre);
    setEditApellido(profile.apellido);
    setEditEmail(profile.emailInstitucional);
    setEditTelefonos(profile.telefonos.join('\n'));
    setEditFeedback(null);
    setActiveModal('editar');
  };

  const openPasswordModal = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordFeedback(null);
    setActiveModal('password');
  };

  const handleSaveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEditProfile) return;
    setEditFeedback(null);

    const nombreTrim = editNombre.trim();
    const apellidoTrim = editApellido.trim();
    const emailTrim = editEmail.trim();
    const parsedPhones = editTelefonos
      .split(/[\n,]+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (!nombreTrim || !apellidoTrim || !emailTrim) {
      setEditFeedback({
        type: 'error',
        message: 'Por favor complete nombre, apellido y correo institucional.',
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      setEditFeedback({
        type: 'error',
        message: 'Ingrese un correo electrónico válido.',
      });
      return;
    }

    if (!profile.id) {
      setEditFeedback({
        type: 'error',
        message: 'No se pudo identificar el ID del usuario actual para guardar los cambios.',
      });
      return;
    }

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8081';
    let endpoint: string;
    let payload: Record<string, unknown>;

    if (userIsGlobalAdmin) {
      endpoint = `${apiUrl}/api/usuarios/admin-global/${profile.id}`;
      payload = {
        nombre: nombreTrim,
        apellido: apellidoTrim,
        correo: emailTrim,
        username: profile.username,
        ...(profile.cargoRaw ? { cargoNombre: profile.cargoRaw } : {}),
      };
    } else if (userIsUnitAdmin) {
      endpoint = `${apiUrl}/api/usuarios/admin-unidad/${profile.id}`;
      payload = {
        nombre: nombreTrim,
        apellido: apellidoTrim,
        correo: emailTrim,
        username: profile.username,
        ...(profile.cargoRaw ? { cargoNombre: profile.cargoRaw } : {}),
        ...(profile.unidadId !== null ? { unidadId: profile.unidadId } : {}),
      };
    } else {
      setEditFeedback({
        type: 'error',
        message: 'Tu rol no tiene permisos para editar los datos del perfil.',
      });
      return;
    }

    setIsSavingEdit(true);
    try {
      const token = localStorage.getItem('token');
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const res = await fetch(endpoint, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        onLogout?.();
        return;
      }

      if (res.status === 403) {
        const errData = await res.json().catch(() => null);
        setEditFeedback({
          type: 'error',
          message: errData?.message || 'No tienes permisos para modificar este perfil.',
        });
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        setEditFeedback({
          type: 'error',
          message: errData?.message || 'No se pudieron guardar los cambios en el servidor.',
        });
        return;
      }

      setProfile((prev) => ({
        ...prev,
        nombre: nombreTrim,
        apellido: apellidoTrim,
        emailInstitucional: emailTrim,
        telefonos: parsedPhones,
      }));
      setCachedUserProfileSummary({
        nombre: nombreTrim,
        apellido: apellidoTrim,
        username: profile.username,
      });
      setEditFeedback({
        type: 'success',
        message: 'Perfil actualizado correctamente.',
      });
    } catch {
      setEditFeedback({
        type: 'error',
        message: 'Error de conexión al actualizar el perfil.',
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordFeedback({
        type: 'error',
        message: 'Por favor complete todos los campos.',
      });
      return;
    }

    if (newPassword.length < 8) {
      setPasswordFeedback({
        type: 'error',
        message: 'La nueva contraseña debe tener al menos 8 caracteres.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: 'error',
        message: 'La confirmación no coincide con la nueva contraseña.',
      });
      return;
    }

    setIsSavingPassword(true);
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

      if (res.status === 401) {
        onLogout?.();
        return;
      }

      if (res.ok) {
        setPasswordFeedback({
          type: 'success',
          message: 'Contraseña actualizada correctamente.',
        });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        const errData = await res.json().catch(() => null);
        setPasswordFeedback({
          type: 'error',
          message:
            errData?.message ||
            'No se pudo actualizar la contraseña. Verifique su contraseña actual o intente más tarde.',
        });
      }
    } catch {
      setPasswordFeedback({
        type: 'error',
        message: 'Error de conexión con el servidor.',
      });
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleNavigateMyHistory = () => {
    if (!onNavigate) return;
    if (profile.id !== null) {
      onNavigate('historial', {
        responsable: { id: String(profile.id), label: fullNameComma },
      });
    } else {
      onNavigate('historial');
    }
  };

  const browserLabel = useMemo(() => {
    if (typeof navigator === 'undefined') return 'Navegador web';
    const ua = navigator.userAgent;
    if (ua.includes('Edg/')) return 'Microsoft Edge';
    if (ua.includes('Chrome/')) return 'Google Chrome';
    if (ua.includes('Firefox/')) return 'Mozilla Firefox';
    if (ua.includes('Safari/')) return 'Safari';
    return 'Navegador web';
  }, []);

  const showingDocenteView = userIsDocente || (showRoleSwitcher && viewMode === 'docente');

  return (
    <div className={`dashboard-layout ${showingDocenteView ? 'perfil-docente-theme' : ''}`}>
      <Topbar
        onLogout={onLogout}
        onNavigate={onNavigate}
        isProfileActive
        theme={showingDocenteView ? 'docente' : 'admin'}
      />

      <div className="dashboard-body">
        <Sidebar
          activeItem={null}
          onNavigate={onNavigate}
          mode={showingDocenteView ? 'docente' : 'admin'}
        />

        <main className="main-content">
          <div className="content-area perfil-content-area">
            <div className="perfil-container">
              {/* Profile Header Card */}
              <section className="perfil-card perfil-header-card">
                <div className="perfil-header-top">
                  <div className="perfil-header-left">
                    <div className="perfil-avatar" aria-hidden="true">
                      {avatarInitial}
                    </div>
                    <div className="perfil-identity">
                      <h1 className="perfil-user-name">
                        {isLoadingProfile && !profile.nombre ? 'Cargando perfil...' : fullName}
                      </h1>
                      <p className="perfil-user-subtitle">{profileSubtitle}</p>

                      {showRoleSwitcher && (
                        <div
                          className="perfil-role-switcher"
                          role="tablist"
                          aria-label="Modo de vista del perfil"
                        >
                          <button
                            ref={adminTabRef}
                            id="perfil-tab-administrador"
                            type="button"
                            role="tab"
                            aria-selected={viewMode === 'administrador'}
                            aria-controls="perfil-panel-content"
                            tabIndex={viewMode === 'administrador' ? 0 : -1}
                            className={`perfil-role-tab ${viewMode === 'administrador' ? 'active' : ''}`}
                            onClick={() => setViewMode('administrador')}
                            onKeyDown={handleTabKeyDown}
                          >
                            Administrador
                          </button>
                          <button
                            ref={docenteTabRef}
                            id="perfil-tab-docente"
                            type="button"
                            role="tab"
                            aria-selected={viewMode === 'docente'}
                            aria-controls="perfil-panel-content"
                            tabIndex={viewMode === 'docente' ? 0 : -1}
                            className={`perfil-role-tab ${viewMode === 'docente' ? 'active' : ''}`}
                            onClick={() => setViewMode('docente')}
                            onKeyDown={handleTabKeyDown}
                          >
                            Docente
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {canEditProfile && (
                    <button
                      type="button"
                      className="perfil-edit-btn"
                      onClick={openEditModal}
                    >
                      <FaUserEdit size={16} aria-hidden="true" />
                      <span>Editar Perfil</span>
                    </button>
                  )}

                  {userIsDocente && profile.id !== null && (
                    <button
                      type="button"
                      className="perfil-edit-btn"
                      onClick={() => setIsReportErrorOpen(true)}
                    >
                      <FiAlertTriangle size={16} aria-hidden="true" />
                      <span>Notificar error</span>
                    </button>
                  )}
                </div>
              </section>

              {/* Main 2-Column Content */}
              <div
                id="perfil-panel-content"
                role={showRoleSwitcher ? 'tabpanel' : undefined}
                aria-labelledby={
                  showRoleSwitcher
                    ? viewMode === 'administrador'
                      ? 'perfil-tab-administrador'
                      : 'perfil-tab-docente'
                    : undefined
                }
                className="perfil-grid"
              >
                {/* Left Column */}
                <div className="perfil-col-left">
                  {/* Información de Contacto */}
                  <section className="perfil-card perfil-section-card">
                    <div className="perfil-section-header">
                      <h2 className="perfil-section-title">Información de Contacto</h2>
                    </div>

                    <dl className="perfil-contact-grid">
                      <div className="perfil-contact-item">
                        <dt className="perfil-contact-label">EMAIL INSTITUCIONAL</dt>
                        <dd className="perfil-contact-value">
                          {profile.emailInstitucional || 'No registrado'}
                        </dd>
                      </div>

                      <div className="perfil-contact-item">
                        <dt className="perfil-contact-label">TELEFONO/S</dt>
                        <dd className="perfil-contact-value perfil-phones-list">
                          {profile.telefonos.length > 0 ? (
                            profile.telefonos.map((tel, idx) => <span key={idx}>{tel}</span>)
                          ) : (
                            <span className="perfil-muted">No registrado</span>
                          )}
                        </dd>
                      </div>

                      <div className="perfil-contact-item">
                        <dt className="perfil-contact-label">CARGO</dt>
                        <dd className="perfil-contact-value">{cargoFieldValue}</dd>
                      </div>

                      <div className="perfil-contact-item">
                        <dt className="perfil-contact-label">FECHA DE INGRESO</dt>
                        <dd className="perfil-contact-value">
                          {formatFechaIngresoFull(profile.fechaIngreso)}
                        </dd>
                      </div>

                      <div className="perfil-contact-item">
                        <dt className="perfil-contact-label">{unitFieldLabel}</dt>
                        <dd className="perfil-contact-value">{unitFieldValue}</dd>
                      </div>
                    </dl>
                  </section>

                  {/* Saldo de Licencias (RF-14 - Docente view) */}
                  {showingDocenteView && (
                    <section className="perfil-card perfil-section-card">
                      <div className="perfil-section-header">
                        <h2 className="perfil-section-title">Saldo de Licencias</h2>
                      </div>
                      {isLoadingProfile && !docenteProfile ? (
                        <p className="perfil-empty-text">Cargando saldo de licencias...</p>
                      ) : (
                        <SaldoLicenciaCard
                          saldoLicencia={docenteProfile?.saldoLicencia ?? null}
                          variant="docente"
                        />
                      )}
                    </section>
                  )}

                  {/* Actividades recientes (Admin view only) */}
                  {!showingDocenteView && (
                    <section className="perfil-card perfil-section-card">
                      <div className="perfil-section-header">
                        <h2 className="perfil-section-title">Actividades recientes</h2>
                      </div>

                      {isLoadingActivities ? (
                        <p className="perfil-empty-text">Cargando actividades recientes...</p>
                      ) : actividades.length > 0 ? (
                        <ul className="perfil-activity-list">
                          {actividades.map((act) => (
                            <li key={act.id} className="perfil-activity-row">
                              <span className="perfil-activity-desc">
                                {act.prefix}
                                {act.highlight && <strong>{act.highlight}</strong>}
                              </span>
                              <span className="perfil-activity-time">{act.timestamp}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="perfil-empty-text">
                          No se registran actividades recientes para este usuario.
                        </p>
                      )}
                    </section>
                  )}
                </div>

                {/* Right Column */}
                <div className="perfil-col-right">
                  {/* Resumen de gestión */}
                  <section className="perfil-card perfil-section-card">
                    <div className="perfil-section-header">
                      <h2 className="perfil-section-title">Resumen de gestión</h2>
                    </div>

                    {showingDocenteView ? (
                      <div className="perfil-stats-grid">
                        <div className="perfil-stat-tile">
                          <span className="perfil-stat-value">
                            {docenteProfile ? docenteProfile.horasTotales : '—'}
                          </span>
                          <span className="perfil-stat-label">Horas totales</span>
                        </div>
                        <div className="perfil-stat-tile">
                          <span className="perfil-stat-value">
                            {docenteProfile ? docenteProfile.materiasCount : '—'}
                          </span>
                          <span className="perfil-stat-label">Materias a cargo</span>
                        </div>
                        <div className="perfil-stat-tile">
                          <span className="perfil-stat-value">
                            {docenteProfile ? docenteProfile.proyectosCount : '—'}
                          </span>
                          <span className="perfil-stat-label">Proyectos activos</span>
                        </div>
                      </div>
                    ) : (
                      <div className="perfil-stats-grid">
                        <button
                          type="button"
                          className="perfil-stat-tile perfil-stat-tile--clickable"
                          onClick={() => onNavigate?.('listado', { tab: 'docentes' })}
                        >
                          <span className="perfil-stat-value">
                            {resumen.docentes !== null ? resumen.docentes : '—'}
                          </span>
                          <span className="perfil-stat-label">Docentes a cargo</span>
                        </button>

                        <button
                          type="button"
                          className="perfil-stat-tile perfil-stat-tile--clickable"
                          onClick={() => onNavigate?.('vencimientos')}
                        >
                          <span className="perfil-stat-value">
                            {resumen.tramitesPendientes !== null ? resumen.tramitesPendientes : '—'}
                          </span>
                          <span className="perfil-stat-label">Trámites pendientes</span>
                        </button>

                        <button
                          type="button"
                          className="perfil-stat-tile perfil-stat-tile--clickable"
                          onClick={() => onNavigate?.('inicio')}
                        >
                          <span className="perfil-stat-value">
                            {userIsGlobalAdmin
                              ? resumen.unidades !== null
                                ? resumen.unidades
                                : '—'
                              : resumen.materias !== null
                                ? resumen.materias
                                : '—'}
                          </span>
                          <span className="perfil-stat-label">
                            {userIsGlobalAdmin ? 'Unidades académicas' : 'Materias supervisadas'}
                          </span>
                        </button>
                      </div>
                    )}
                  </section>

                  {/* Accesos Rápidos (Docente role) */}
                  {userIsDocente && (
                    <section className="perfil-card perfil-section-card">
                      <div className="perfil-section-header">
                        <h2 className="perfil-section-title">Accesos Rápidos</h2>
                      </div>

                      <ul className="perfil-action-list">
                        <li>
                          <button
                            type="button"
                            className="perfil-action-row"
                            onClick={() => onNavigate?.('solicitar_licencia')}
                          >
                            <span>Solicitar licencia</span>
                            <FiChevronRight className="perfil-action-chevron" aria-hidden="true" />
                          </button>
                        </li>
                        {profile.id !== null && (
                          <li>
                            <button
                              type="button"
                              className="perfil-action-row"
                              onClick={() => setIsReportErrorOpen(true)}
                            >
                              <span>Notificar error en mis datos</span>
                              <FiChevronRight className="perfil-action-chevron" aria-hidden="true" />
                            </button>
                          </li>
                        )}
                      </ul>
                    </section>
                  )}

                  {/* Accesos Rápidos (Admin view only) */}
                  {!showingDocenteView && (
                    <section className="perfil-card perfil-section-card">
                      <div className="perfil-section-header">
                        <h2 className="perfil-section-title">Accesos Rápidos</h2>
                      </div>

                      <ul className="perfil-action-list">
                        {(userIsGlobalAdmin || userIsUnitAdmin) && (
                          <li>
                            <button
                              type="button"
                              className="perfil-action-row"
                              onClick={() => onNavigate?.('alertas')}
                            >
                              <span>Bandeja de alertas de corrección</span>
                              <FiChevronRight className="perfil-action-chevron" aria-hidden="true" />
                            </button>
                          </li>
                        )}
                        <li>
                          <button
                            type="button"
                            className="perfil-action-row"
                            onClick={() => onNavigate?.('vencimientos')}
                          >
                            <span>Trámites pendientes</span>
                            <FiChevronRight className="perfil-action-chevron" aria-hidden="true" />
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            className="perfil-action-row"
                            onClick={handleNavigateMyHistory}
                          >
                            <span>Historial de mis acciones</span>
                            <FiChevronRight className="perfil-action-chevron" aria-hidden="true" />
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            className="perfil-action-row"
                            onClick={() => onNavigate?.('listado', { tab: 'docentes' })}
                          >
                            <span>Docentes a cargo</span>
                            <FiChevronRight className="perfil-action-chevron" aria-hidden="true" />
                          </button>
                        </li>
                      </ul>
                    </section>
                  )}

                  {/* Seguridad y Cuenta */}
                  <section className="perfil-card perfil-section-card">
                    <div className="perfil-section-header">
                      <h2 className="perfil-section-title">Seguridad y Cuenta</h2>
                    </div>

                    <ul className="perfil-action-list">
                      <li>
                        <button
                          type="button"
                          className="perfil-action-row"
                          onClick={openPasswordModal}
                        >
                          <span>Cambiar contraseña</span>
                          <FiChevronRight className="perfil-action-chevron" aria-hidden="true" />
                        </button>
                      </li>
                      <li>
                        <button
                          type="button"
                          className="perfil-action-row"
                          onClick={() => setActiveModal('2fa')}
                        >
                          <span>Verificación en dos pasos</span>
                          <FiChevronRight className="perfil-action-chevron" aria-hidden="true" />
                        </button>
                      </li>
                      <li>
                        <button
                          type="button"
                          className="perfil-action-row"
                          onClick={() => setActiveModal('sesiones')}
                        >
                          <span>Sesiones activas</span>
                          <FiChevronRight className="perfil-action-chevron" aria-hidden="true" />
                        </button>
                      </li>
                    </ul>
                  </section>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Modal: Editar Perfil */}
      {canEditProfile && (
        <NativeModalDialog
          open={activeModal === 'editar'}
          onClose={() => setActiveModal(null)}
          title="Editar Perfil"
          closedBy="closerequest"
        >
          <form className="perfil-modal-form" onSubmit={handleSaveProfile} noValidate>
            {editFeedback && (
              <div
                role={editFeedback.type === 'error' ? 'alert' : 'status'}
                className={`perfil-modal-feedback perfil-modal-feedback--${editFeedback.type}`}
              >
                {editFeedback.type === 'success' && <FiCheck aria-hidden="true" />}
                <span>{editFeedback.message}</span>
              </div>
            )}

            <div className="perfil-form-row-2">
              <div className="perfil-form-field">
                <label htmlFor={editFormIds.nombre}>Nombre *</label>
                <input
                  id={editFormIds.nombre}
                  type="text"
                  autoComplete="given-name"
                  value={editNombre}
                  onChange={(e) => setEditNombre(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="perfil-form-field">
                <label htmlFor={editFormIds.apellido}>Apellido *</label>
                <input
                  id={editFormIds.apellido}
                  type="text"
                  autoComplete="family-name"
                  value={editApellido}
                  onChange={(e) => setEditApellido(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="perfil-form-field">
              <label htmlFor={editFormIds.email}>Email Institucional *</label>
              <input
                id={editFormIds.email}
                type="email"
                autoComplete="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                required
              />
            </div>

            <div className="perfil-form-field">
              <label htmlFor={editFormIds.telefonos}>Teléfono/s</label>
              <span id={editFormIds.telefonosHint} className="perfil-field-hint">
                Ingrese un número por línea o separados por coma.
              </span>
              <textarea
                id={editFormIds.telefonos}
                rows={2}
                aria-describedby={editFormIds.telefonosHint}
                value={editTelefonos}
                onChange={(e) => setEditTelefonos(e.target.value)}
                placeholder="+54 264 0000000"
              />
            </div>

            <div className="perfil-modal-actions">
              <button
                type="button"
                className="perfil-btn-secondary"
                onClick={() => setActiveModal(null)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="perfil-btn-primary"
                disabled={isSavingEdit}
              >
                {isSavingEdit ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </form>
        </NativeModalDialog>
      )}

      {/* Modal: Cambiar contraseña */}
      <NativeModalDialog
        open={activeModal === 'password'}
        onClose={() => setActiveModal(null)}
        title="Cambiar contraseña"
        closedBy="closerequest"
      >
        <form className="perfil-modal-form" onSubmit={handleSavePassword} noValidate>
          {passwordFeedback && (
            <div
              role={passwordFeedback.type === 'error' ? 'alert' : 'status'}
              className={`perfil-modal-feedback perfil-modal-feedback--${passwordFeedback.type}`}
            >
              {passwordFeedback.type === 'success' && <FiCheck aria-hidden="true" />}
              <span>{passwordFeedback.message}</span>
            </div>
          )}

          <div className="perfil-form-field">
            <label htmlFor={editFormIds.currentPwd}>Contraseña actual *</label>
            <input
              id={editFormIds.currentPwd}
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="perfil-form-field">
            <label htmlFor={editFormIds.newPwd}>Nueva contraseña *</label>
            <span id={editFormIds.newPwdHint} className="perfil-field-hint">
              Debe contener al menos 8 caracteres.
            </span>
            <input
              id={editFormIds.newPwd}
              type="password"
              autoComplete="new-password"
              aria-describedby={editFormIds.newPwdHint}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>

          <div className="perfil-form-field">
            <label htmlFor={editFormIds.confirmPwd}>Confirmar nueva contraseña *</label>
            <input
              id={editFormIds.confirmPwd}
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <div className="perfil-modal-actions">
            <button
              type="button"
              className="perfil-btn-secondary"
              onClick={() => setActiveModal(null)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="perfil-btn-primary"
              disabled={isSavingPassword}
            >
              {isSavingPassword ? 'Actualizando...' : 'Actualizar contraseña'}
            </button>
          </div>
        </form>
      </NativeModalDialog>

      {/* Modal: Verificación en dos pasos */}
      <NativeModalDialog
        open={activeModal === '2fa'}
        onClose={() => setActiveModal(null)}
        title="Verificación en dos pasos"
        closedBy="any"
      >
        <div className="perfil-info-modal">
          <div className="perfil-info-badge">
            <FiShield size={20} aria-hidden="true" />
            <span>Estado actual: No configurada</span>
          </div>
          <p className="perfil-info-text">
            La verificación en dos pasos agrega una capa adicional de seguridad a tu cuenta institucional
            solicitando un código temporal al iniciar sesión.
          </p>
          <p className="perfil-info-subtext">
            Esta opción estará disponible próximamente cuando se habilite el proveedor de autenticación institucional.
          </p>
          <div className="perfil-modal-actions">
            <button
              type="button"
              className="perfil-btn-primary"
              autoFocus
              onClick={() => setActiveModal(null)}
            >
              Entendido
            </button>
          </div>
        </div>
      </NativeModalDialog>

      {/* Modal: Sesiones activas */}
      <NativeModalDialog
        open={activeModal === 'sesiones'}
        onClose={() => setActiveModal(null)}
        title="Sesiones activas"
        closedBy="any"
      >
        <div className="perfil-info-modal">
          <div className="perfil-session-card">
            <div className="perfil-session-icon" aria-hidden="true">
              <FiMonitor size={22} />
            </div>
            <div className="perfil-session-details">
              <div className="perfil-session-title-row">
                <strong>{browserLabel}</strong>
                <span className="perfil-session-pill">Sesión actual</span>
              </div>
              <p className="perfil-session-meta">
                Usuario: <strong>{profile.username || '—'}</strong> · Rol:{' '}
                <strong>
                  {userIsGlobalAdmin
                    ? 'Administrador Global'
                    : userIsUnitAdmin
                      ? 'Administrador de Unidad'
                      : userIsAuditor
                        ? 'Auditor'
                        : userIsDocente
                          ? 'Docente'
                          : formatDisplayCargo(tokenUser.rol) || 'Usuario'}
                </strong>
              </p>
              <p className="perfil-session-meta">
                Iniciada: {formatFullTimestamp(tokenUser.iatMs)}
              </p>
              <p className="perfil-session-meta">
                Expira: {formatFullTimestamp(tokenUser.expMs)}
              </p>
            </div>
          </div>

          <div className="perfil-modal-actions">
            <button
              type="button"
              className="perfil-btn-secondary"
              autoFocus
              onClick={() => setActiveModal(null)}
            >
              Cerrar
            </button>
            <button
              type="button"
              className="perfil-btn-danger"
              onClick={() => {
                setActiveModal(null);
                onLogout?.();
              }}
            >
              Cerrar sesión actual
            </button>
          </div>
        </div>
      </NativeModalDialog>

      {userIsDocente && profile.id !== null && (
        <NotificarErrorModal
          open={isReportErrorOpen}
          onClose={() => setIsReportErrorOpen(false)}
          docenteId={profile.id}
          docenteNombre={fullNameComma}
          theme="docente"
          onLogout={onLogout}
        />
      )}
    </div>
  );
}
