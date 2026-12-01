# Arquitectura de ATLAS Frontend

Este documento describe la organización de carpetas, el sistema de navegación, el ciclo de vida de la autenticación JWT, las claves persistidas en el navegador y la matriz de visibilidad/acciones según el rol del usuario.

---

## Mapa de carpetas y módulos

```text
atlas-frontend/
├── .github/workflows/
│   └── deploy.yml                  # CI/CD: build Docker a GHCR y despliegue en talampaya
├── public/                         # Recursos estáticos públicos (favicon, íconos PWA 192/512)
├── src/
│   ├── main.tsx                    # Entrypoint: instala interceptor global de fetch y monta <App />
│   ├── App.tsx                     # Orquestador de sesión, enrutamiento SPA (History API) y estado compartido
│   ├── App.css / index.css         # Reset global, variables CSS de temas/colores y scrollbar
│   ├── assets/                     # Membretes e imágenes institucionales (FFHA / UNSJ) para login y PDFs
│   ├── components/                 # Componentes transversales reutilizables
│   │   ├── ExportButton.tsx/.css   # Menú desplegable de exportación a PDF y Excel (.xlsx)
│   │   ├── FilterBar.tsx/.css      # Barra de filtros en dos niveles + buscador + chips activos
│   │   ├── IdleTimeoutModal.tsx/.css # Aviso de expiración de JWT y renovación de sesión
│   │   ├── Sidebar.tsx/.css        # Navegación lateral colapsable (modos admin y docente)
│   │   └── Topbar.tsx/.css         # Barra superior con marca, modo claro/oscuro, logout y avatar
│   ├── pages/                      # Vistas agrupadas por dominio funcional
│   │   ├── Login/                  # Inicio de sesión y recuperación de contraseña
│   │   ├── Inicio/                 # Tablero principal con gráficos Donut SVG y alertas flotantes
│   │   ├── Listado/                # Listado unificado (Docentes, Cargos, Licencias)
│   │   │   ├── DocenteDetalle/     # Ficha detallada de docente
│   │   │   ├── CargoDetalle/       # Ficha detallada de cargo (con historial de navegación entre cargos)
│   │   │   └── LicenciaDetalle/    # Ficha detallada de licencia
│   │   ├── Tramites/
│   │   │   └── Designacion/        # Formulario de designación / redesignación + vista previa A4 / PDF
│   │   ├── Gestion/                # Panel central de ABM y vencimientos
│   │   │   ├── AltaCargo/ ModificarCargo/ BajaCargo/
│   │   │   ├── AltaCatedra/ ModificarCatedra/ BajaCatedra/
│   │   │   ├── AltaMateria/ ModificarMateria/ BajaMateria/
│   │   │   ├── AltaUsuario/ ModificarUsuario/ BajaUsuario/
│   │   │   └── Vencimientos/       # Reporte de designaciones por vencer y acceso a redesignación
│   │   ├── Historial/              # Auditoría histórica (Cambios, Usuarios, Trámites)
│   │   └── Perfil/                 # Perfil del usuario, resumen, seguridad y modales nativos <dialog>
│   └── utils/                      # Utilidades sin UI
│       ├── auth.ts                 # Decodificación JWT, helpers de rol/unidad, interceptor 401 y eventos
│       ├── designacionPdf.ts       # Generación A4 con html2pdf.js y subida/descarga al backend
│       └── exportFile.ts           # Descarga binaria autenticada de PDF/XLSX con Content-Disposition
├── Dockerfile                      # Build multi-stage (Node 22 → Nginx 1.27)
├── nginx.conf                      # SPA fallback, cacheo PWA/assets y proxy /api/ → backend:8081
└── vite.config.ts                  # Configuración Vite, React Compiler, VitePWA y proxy local
```

### Enrutamiento SPA sin librería externa

La aplicación no utiliza `react-router`; gestiona las rutas en `src/App.tsx` combinando:
- Estado React (`activePage: Page`) sincronizado con `window.history.pushState` y el listener `popstate`.
- Mapeo bidireccional entre identificadores internos y URLs limpias (`getPathFromPage` / `getPageFromPath`), por ejemplo: `/inicio`, `/listado`, `/listado/docente_detalle`, `/listado/cargo_detalle`, `/listado/licencia_detalle`, `/tramites`, `/gestion`, `/gestion/vencimientos`, `/gestion/alta_cargo`, `/gestion/baja_cargo`, `/historial`, `/perfil`.
- Evento personalizado global `atlas:navigate` (`requestNavigation()` en `src/utils/auth.ts`) para disparar navegación desde componentes desacoplados como `Topbar`.

---

## Flujo de autenticación, JWT, interceptor `401` y expiración de sesión

1. **Instalación temprana del interceptor (`src/main.tsx`):** antes de renderizar `<App />`, se ejecuta `installAuthFetchInterceptor()`, que envuelve `window.fetch`.
2. **Inicio de sesión (`src/pages/Login/Login.tsx`):** envía credenciales a `POST /api/auth/login`. Al recibir respuesta exitosa, guarda el JWT en `localStorage['token']` y autentica la sesión en `App`.
3. **Validación inicial y decodificación (`src/utils/auth.ts`):** al cargar `App`, se verifica `localStorage['token']` con `isTokenExpired()`. Si falta o expiró, se invoca `clearSession()` y se redirige a `/`. Los claims del JWT (`rol`/`role`/`roles`/`authorities`, `unidadId`, `unidadNombre`, `tipoUnidadId`, `tipoUnidadNombre`, `usuarioId`/`id`, `username`/`sub`, `nombre`, `apellido`, `correo`/`email`, `cargo`, `iat`, `exp`) se decodifican en cliente vía `getParsedToken()`.
4. **Interceptor global de `401`:** cualquier petición `fetch` hacia el backend (`url.startsWith(VITE_API_URL)` o `url.includes('/api/')`) que responda `401 Unauthorized` —exceptuando los endpoints públicos `/api/auth/login` y `/api/auth/reset-password`— invoca `notifyUnauthorized()`, que limpia sesión (`clearSession()`) y emite `window.dispatchEvent(new CustomEvent('atlas:auth-expired'))`. `App` escucha este evento y ejecuta `handleLogout()`.
5. **Control de expiración y renovación (`src/components/IdleTimeoutModal.tsx`):**
   - Calcula el tiempo restante a partir del claim `exp` del JWT (`getTokenExpirationMs()`).
   - Programa un temporizador para mostrar el modal cuando falten **`warningSeconds`** (configurado en **60 segundos** desde `App.tsx`) para expirar, actualizando la cuenta regresiva cada `500 ms`.
   - Reevalúa inmediatamente la expiración ante eventos `visibilitychange`, `focus` y cambios de `token` en `storage` (sincronización entre pestañas).
   - Si el usuario elige **"Mantener Sesión"**, invoca `POST /api/auth/renew` con el `Bearer` actual; si recibe un nuevo JWT válido, lo persiste en `localStorage['token']` y reprograma el temporizador. Si el tiempo llega a 0, el usuario elige cerrar sesión o la renovación falla, ejecuta `onLogout()`.

```mermaid
sequenceDiagram
    actor U as Usuario
    participant App as App / Login
    participant Auth as utils/auth.ts (fetch interceptor)
    participant Idle as IdleTimeoutModal
    participant API as atlas-backend

    U->>App: Ingresa credenciales
    App->>API: POST /api/auth/login
    API-->>App: 200 OK { token (JWT) }
    App->>App: localStorage.setItem("token", jwt)
    App->>Idle: Monta monitor de expiración (warningSeconds = 60)

    Note over Auth,API: Peticiones autenticadas durante la sesión
    App->>Auth: fetch("/api/...", Bearer JWT)
    Auth->>API: Reenvía request
    alt Respuesta 401 (no login ni reset-password)
        API-->>Auth: 401 Unauthorized
        Auth->>Auth: clearSession() + evento "atlas:auth-expired"
        Auth-->>App: handleLogout() → vuelve a Login ("/")
    else Respuesta 2xx
        API-->>App: Datos solicitados
    end

    Note over Idle,API: Faltan ≤ 60s para claim exp del JWT
    Idle->>U: Muestra modal "Sesión por expirar" con cuenta regresiva
    alt Usuario elige "Mantener Sesión"
        Idle->>API: POST /api/auth/renew (Bearer JWT)
        alt Token renovado válido
            API-->>Idle: 200 OK { token }
            Idle->>Idle: Actualiza localStorage["token"] y reprograma timer
        else Error o token inválido
            Idle-->>App: onLogout() → clearSession() + Login
        end
    else Tiempo agotado o "Cerrar Sesión"
        Idle-->>App: onLogout() → clearSession() + Login
    end
```

---

## Claves persistidas en el navegador

### `localStorage` (persistente entre sesiones)

| Clave | Módulo que la gestiona | Propósito | ¿Se limpia en `clearSession()`? |
| :--- | :--- | :--- | :---: |
| `token` | `Login`, `IdleTimeoutModal`, `utils/auth.ts` | JWT de autenticación del usuario actual. | Sí |
| `atlas_sidebar_collapsed` | `components/Sidebar.tsx` | Preferencia de menú lateral contraído (`"true"` / `"false"`). | No |
| `theme` | `components/Topbar.tsx` | Preferencia de modo visual (`"dark"` / `"light"`). | No |
| `atlas_confirmed_designaciones_docs` | `pages/Tramites/Designacion/Designacion.tsx` | Registro local de documentos de designación confirmados recientemente. | No |

### `sessionStorage` (estado de navegación de la pestaña actual)

Todas las claves de `sessionStorage` definidas en `SESSION_STORAGE_KEYS` (`src/utils/auth.ts`) **se eliminan automáticamente** al ejecutar `clearSession()` en el cierre de sesión o expiración:

| Clave | Módulo principal | Propósito |
| :--- | :--- | :--- |
| `atlas_selected_docente` | `App.tsx`, `Listado`, `DocenteDetalle` | Docente seleccionado para mantener la vista de detalle tras recargar o navegar el historial. |
| `atlas_selected_cargo` | `App.tsx`, `Listado`, `CargoDetalle` | Cargo seleccionado actualmente en detalle o modificación. |
| `atlas_selected_licencia` | `App.tsx`, `Listado`, `LicenciaDetalle` | Licencia seleccionada en la vista de detalle. |
| `atlas_cargo_history` | `App.tsx`, `CargoDetalle` | Pila de navegación entre cargos relacionados (permite volver al cargo anterior). |
| `atlas_listado_tab` | `App.tsx`, `Listado` | Pestaña activa en Listado (`"docentes"`, `"cargos"` o `"licencias"`). |
| `atlas_listado_initial_filters` | `App.tsx`, `Inicio`, `Listado` | Filtros iniciales preaplicados al navegar desde un gráfico de `Inicio` hacia `Listado`. |
| `atlas_historial_initial_responsable` | `App.tsx`, `Perfil`, `Historial` | Filtro inicial de responsable al entrar desde *"Historial de mis acciones"* en `Perfil`. |
| `atlas_new_user_initial_role` | `App.tsx`, `AltaUsuario` | Rol preseleccionado al abrir el alta de usuario desde otro flujo. |
| `atlas_new_user_return_page` | `App.tsx`, `AltaUsuario` | Página de retorno tras completar o cancelar el alta de usuario. |
| `atlas_alta_cargo_return_page` | `App.tsx`, `AltaCargo` | Página de retorno tras completar o cancelar el alta de cargo. |
| `atlas_redesignacion_data` | `App.tsx`, `Vencimientos`, `Designacion` | Datos precargados al iniciar una redesignación desde `Vencimientos`. |
| `atlas_user_profile_summary` | `utils/auth.ts`, `Perfil`, `Topbar` | Caché ligera (`nombre`, `apellido`, `username`) para mostrar la inicial del avatar en `Topbar`. |

---

## Matriz de pantallas, pestañas y acciones por rol

> **Importante:** Las comprobaciones de rol en el frontend (`isGlobalAdmin()`, `isUnitAdmin()`, `isAuditor()`, `isDocente()` en `src/utils/auth.ts`) adaptan la interfaz, los filtros y las vistas mostradas; el control de autorización definitivo sobre cada recurso y operación lo aplica `atlas-backend`.

| Pantalla / Módulo | Subvista / Pestaña / Acción | `ADMIN_GLOBAL` | `ADMIN_UNIDAD` | `AUDITOR` | `DOCENTE` |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Navegación (`Sidebar`)** | Menú completo (`Inicio`, `Listado`, `Trámites`, `Gestión`, `Historial`) | Sí (modo `admin`) | Sí (modo `admin`; en `Perfil` puede previsualizar modo `docente`) | Sí (modo `admin`) | En `Perfil` usa modo `docente` (`Inicio`, `Licencias`, `Historial` en preparación) |
| **Inicio (`Inicio.tsx`)** | Tablero general FFHA (4 gráficos Donut: Facultad + Centros + Departamentos + Institutos) | Sí | No (ve tablero acotado) | Sí | *(Sin vista específica; carga tablero general si accede)* |
| **Inicio (`Inicio.tsx`)** | Tablero de su Unidad Académica (Donut desglosado por materias de su unidad) | No | Sí | No | No |
| **Inicio (`Inicio.tsx`)** | Alerta flotante de Vencimientos y Licencias pendientes | Sí | Sí (acotada a su unidad) | Sí | — |
| **Listado (`Listado.tsx`)** | Pestañas `Docentes`, `Cargos` y `Licencias` + exportación PDF/XLSX | Sí (todas las unidades) | Sí (catálogo de materias filtrado a su unidad) | Sí (solo consulta según backend) | *(Restringido por backend)* |
| **Listado (Detalles)** | `DocenteDetalle`, `CargoDetalle`, `LicenciaDetalle` | Sí | Sí | Sí | — |
| **Trámites (`Designacion.tsx`)** | Alta de designación / redesignación, vista previa A4 y descarga/subida de PDF | Sí | Sí | *(Restringido por backend)* | *(Restringido por backend)* |
| **Gestión (`Gestion.tsx`)** | Tarjeta **Cargos**: `Alta de Cargo`, `Modificación de Cargo` | Sí | Sí | *(Restringido por backend)* | *(Restringido por backend)* |
| **Gestión (`Gestion.tsx` / `App.tsx`)** | Tarjeta **Cargos**: **`Baja de Cargo`** (ocultada en UI y bloqueada en `App.tsx`) | **Sí (exclusivo)** | No (redirige a `gestion`) | No (redirige a `gestion`) | No (redirige a `gestion`) |
| **Gestión (ABM)** | **Cátedras** y **Materias** (`Alta`, `Modificación`, `Baja`) | Sí (cualquier dependencia/unidad) | Sí (unidad fija a la asignada en el JWT) | *(Restringido por backend)* | *(Restringido por backend)* |
| **Gestión (ABM)** | **Usuarios** (`Alta`, `Modificación`, `Baja`) | Sí | Sí | *(Restringido por backend)* | *(Restringido por backend)* |
| **Gestión (`Vencimientos.tsx`)** | Reporte de designaciones por vencer y botón para redesignar | Sí | Sí | *(Restringido por backend)* | *(Restringido por backend)* |
| **Historial (`Historial.tsx`)** | Pestañas `Cambios`, `Usuarios` y `Trámites` + exportación PDF/XLSX | Sí | Sí | Sí | *(Restringido por backend)* |
| **Historial (`Historial.tsx`)** | Filtro por **Unidad** (`canFilterByUnidad`) | **Sí** | No (acotado a su unidad) | **Sí** | No |
| **Perfil (`Perfil.tsx`)** | Edición de datos propios (botón y modal `Editar Perfil`) | **Sí** | **Sí** | No (solo lectura) | No (solo lectura) |
| **Perfil (`Perfil.tsx`)** | Selector de vista `Administrador` / `Docente` (`showRoleSwitcher`) | No | **Sí** | No | No (siempre vista Docente) |
| **Perfil (`Perfil.tsx`)** | Tarjetas de Resumen y Accesos Rápidos (modo Admin) | Sí (`Unidades académicas`) | Sí (`Materias supervisadas`) | Sí (solo lectura) | No (ve horas, materias y proyectos docentes) |
| **Perfil (`Perfil.tsx`)** | Seguridad: `Cambiar contraseña`, `Verificación en dos pasos` (informativo), `Sesiones activas` | Sí | Sí | Sí | Sí |
