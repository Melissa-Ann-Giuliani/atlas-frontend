# Estilos y Componentes de ATLAS Frontend

Guía de referencia de los componentes compartidos y de las convenciones visuales implementadas en las hojas de estilo del proyecto (`src/index.css`, `src/components/*.css` y vistas principales).

---

## Catálogo de componentes compartidos

### 1. `Sidebar` (`src/components/Sidebar.tsx`)
Barra de navegación lateral fija con estado colapsable persistido en `localStorage` (`atlas_sidebar_collapsed`).

| Prop | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `activeItem` | `'inicio' \| 'listado' \| 'tramites' \| 'gestion' \| 'historial' \| null` | `undefined` | Ítem resaltado como activo (fondo terciario con borde redondeado a la derecha). |
| `onNavigate` | `(item: SidebarItem) => void` | `undefined` | Callback de navegación al seleccionar una sección. |
| `mode` | `'admin' \| 'docente'` | `'admin'` | Define el esquema cromático (`.sidebar--docente`) y los enlaces mostrados (en `'admin'`: Inicio, Listado, Trámites, Gestión, Historial; en `'docente'`: Inicio, Licencias, Historial). |

- **Ancho:** `220px` expandido, `80px` colapsado (`.sidebar.collapsed`).

---

### 2. `Topbar` (`src/components/Topbar.tsx`)
Encabezado superior de `60px` de alto con el isologotipo **FFHA / Atlas**, selector de modo claro/oscuro, botón de cierre de sesión y avatar con la inicial del usuario (sincronizado vía `atlas:profile-updated` y `storage`).

| Prop | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `onLogout` | `() => void` | `undefined` | Ejecuta el cierre de sesión. |
| `onNavigate` | `(page: 'perfil') => void` | `undefined` | Navega a `Perfil` (si se omite, dispara `requestNavigation('perfil')`). |
| `isProfileActive` | `boolean` | `false` | Marca el avatar como activo (`aria-current="page"` y borde resaltado). |
| `theme` | `'admin' \| 'docente'` | `'admin'` | Aplica el fondo institucional verde (`--admin-primary-900`) o azul (`.topbar--docente`, `--docente-primary-900`). |

---

### 3. `FilterBar` (`src/components/FilterBar.tsx`)
Barra de filtrado compuesta por un desplegable jerárquico de 2 niveles (Categoría → Opciones), campo de búsqueda y chips de filtros aplicados con animación de entrada/salida (respetando `prefers-reduced-motion`).

| Prop | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `availableFilters` | `FilterCategory[]` | `[]` | Categorías (`{ id, name, options: { id, label }[] }`) disponibles para seleccionar. |
| `appliedFilters` | `string[]` | `[]` | Lista de filtros activos con formato `"Categoría: Valor"`. |
| `onAddFilter` | `(filter: string) => void` | `undefined` | Se invoca al elegir una opción del menú. |
| `onRemoveFilter` | `(filter: string) => void` | `undefined` | Se invoca al cerrar un chip (tras finalizar la animación de salida). |
| `onSearch` | `(searchTerm: string) => void` | `undefined` | Callback en cada cambio del input de búsqueda. |
| `inlineTags` | `boolean` | `false` | Activa `.filter-bar--inline-tags` para ubicar los chips en línea junto al buscador (usado en `Inicio`). |

---

### 4. `ExportButton` (`src/components/ExportButton.tsx`)
Botón desplegable para exportar listados e historiales en **PDF (`.pdf`)** o **Excel (`.xlsx`)** mediante `src/utils/exportFile.ts`, preservando los filtros activos y excluyendo parámetros de paginación (`page`, `size`).

| Prop | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `endpoint` | `string` | *(obligatorio)* | Ruta del endpoint de exportación del backend. |
| `params` | `URLSearchParams \| Record<string, string \| number \| boolean \| null \| undefined>` | `undefined` | Filtros activos a enviar como query string. |
| `fallbackBaseName` | `string` | *(obligatorio)* | Nombre base del archivo si el backend no envía `Content-Disposition`. |
| `disabled` | `boolean` | `false` | Deshabilita la interacción (también se deshabilita mientras exporta). |
| `onUnauthorized` | `() => void` | `undefined` | Callback ante respuesta `401`. |
| `onError` | `(message: string \| null) => void` | `undefined` | Delega el manejo de errores al padre; si no se provee, muestra un cartel inline. |
| `className` | `string` | `''` | Clases CSS adicionales para el contenedor. |
| `align` | `'left' \| 'right'` | `'left'` | Alineación horizontal del menú desplegable. |

---

### 5. `IdleTimeoutModal` (`src/components/IdleTimeoutModal.tsx`)
Modal bloqueante de advertencia antes de la expiración del JWT, montado de forma global en `App.tsx` mientras el usuario está autenticado.

| Prop | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `onLogout` | `() => void` | *(obligatorio)* | Cierra la sesión si el tiempo llega a 0, el usuario elige salir o falla la renovación. |
| `warningSeconds` | `number` | `60` | Segundos previos al `exp` del token en los que se muestra el aviso. |

---

### 6. Modales nativos con `<dialog>` (`NativeModalDialog` en `src/pages/Perfil/Perfil.tsx`)
Componente contenedor basado en el elemento HTML nativo `<dialog>` con `showModal()`, pseudoelemento `::backdrop` con desenfoque, soporte para `closedby` y fallback de cierre al hacer clic fuera para navegadores que no implementan `closedBy` (Safari).

| Prop | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `open` | `boolean` | *(obligatorio)* | Controla la apertura/cierre sincronizado con `dialog.showModal()` / `dialog.close()`. |
| `onClose` | `() => void` | *(obligatorio)* | Se dispara al cerrar el diálogo (botón `×`, tecla `Escape` o light-dismiss). |
| `title` | `string` | *(obligatorio)* | Título mostrado en `.perfil-dialog-header` (asociado vía `aria-labelledby`). |
| `closedBy` | `'any' \| 'closerequest'` | `'closerequest'` | `'closerequest'` evita cierres accidentales fuera del modal (formularios de *Editar Perfil* y *Cambiar Contraseña*); `'any'` habilita light-dismiss en modales informativos (*Verificación en dos pasos* y *Sesiones activas*). |
| `children` | `React.ReactNode` | *(obligatorio)* | Contenido interno del cuerpo del modal (`.perfil-dialog-body`). |

---

### 7. Visualización SVG (`DonutChart` en `src/pages/Inicio/Inicio.tsx`)
Componente SVG reutilizable dentro del tablero principal para renderizar gráficos de anillo interactivos con foco por teclado (`role="button"`, `tabIndex`), tooltip dinámico y navegación directa a `Listado` con filtros preaplicados. Acepta `data`, `size`, `thickness`, `centerText`, `centerSubtext`, `onMouseMove`, `onMouseLeave` y `onClick`.

---

## Convenciones visuales

### Variables CSS globales (`src/index.css`)

El sistema de diseño centraliza sus tokens en `:root` con escalas numéricas (`50` a `950`) por perfil de usuario y tokens semánticos para acciones:

| Familia de variables | Tono base (`500` / `800` / `900`) | Uso principal |
| :--- | :--- | :--- |
| `--admin-primary-50` … `950` | `#5CA365` / `#2A4B2F` / `#1A2E1C` | Tema Administrador: `Topbar`, `Sidebar`, botones primarios, encabezados y `theme_color` PWA (`#2A4B2F`). |
| `--admin-tertiary-50` … `950` | `#7BC33C` / `#395A1C` / `#223711` | Acentos activos del tema Administrador (ítem activo en `Sidebar`, foco en buscador). |
| `--docente-primary-50` … `950` | `#1F66E0` / `#0E2F67` / `#091C3F` | Tema Docente: `Topbar`, `Sidebar`, encabezados de modales, títulos y acciones en vista Docente. |
| `--docente-tertiary-50` … `950` | `#369BC9` / `#163F52` / `#0F2B38` | Acentos activos y estados `focus-visible` en el tema Docente. |
| `--auditor-primary-50` … `950` | `#7336C9` / `#2F1652` / `#200F38` | Paleta violeta reservada para el perfil Auditor. |
| `--auditor-tertiary-50` … `950` | `#870AE0` / `#440570` / `#290344` | Acentos terciarios reservados para el perfil Auditor. |
| `--users-secondary-50` … `950` | `#F6F3EE` (50) / `#E7DFD0` (100) / `#D7CAB2` (200) | Superficies cálidas compartidas: fondo de área de contenido (`100`), tarjetas (`50`) y barras/bordes (`200`). |
| `--users-neutral-50` … `950` | `#757873` (500) / `#3A3C39` (800) / `#242423` (900) | Textos principales, subtítulos, divisores y botones neutros. |

#### Botones y estados semánticos
| Variable | Color | Significado |
| :--- | :--- | :--- |
| `--btn-confirm` | `#305839` | Confirmar / guardar / alta |
| `--btn-modify` | `#0551DD` | Modificar / editar |
| `--btn-delete` | `#890505` | Eliminar / baja / acción destructiva |
| `--btn-warning` | `#DE7200` | Advertencia (encabezado de `IdleTimeoutModal`) |
| `--btn-caution` | `#FFC801` | Precaución / acento del cuadrante amarillo del logo FFHA |
| `--btn-expiring` | `#EF476F` | Alertas de vencimientos próximos |

---

### Temas visuales: Administrador vs. Docente (y modo oscuro)

- **Tema Administrador (por defecto):**
  - `Topbar`: `#1A2E1C` (`--admin-primary-900`)
  - `Sidebar`: `#2A4B2F` (`--admin-primary-800`) con ítem activo en `#6FAE36` / `#7BC33C` (`--admin-tertiary-600`)
  - Superficies de contenido sobre arena/crema (`#E7DFD0` y `#F6F3EE`) con bordes en `#D7CAB2`.
- **Tema Docente (`.topbar--docente`, `.sidebar--docente`, `.perfil-docente-theme`):**
  - Se activa automáticamente para usuarios con rol `DOCENTE`, y de forma dinámica en `Perfil` cuando un `ADMIN_UNIDAD` cambia el selector de vista a **Docente**.
  - Reemplaza los verdes institucionales por azules profundos: `Topbar` en `#091C3F` (`--docente-primary-900`), `Sidebar` en `#0E2F67` (`--docente-primary-800`), ítem activo en `#2C7FA5` (`--docente-tertiary-600`), backdrop de modales en `rgba(9, 28, 63, 0.48)` y encabezados/valores clave en `#0E2F67`.
- **Preferencia claro/oscuro:** `Topbar` permite alternar la clase `dark-theme` sobre `document.body` y persiste la elección en `localStorage['theme']` (con detección inicial mediante `prefers-color-scheme: dark`).

---

### Paletas de gráficos (`src/pages/Inicio/Inicio.tsx`)

Los gráficos `DonutChart` utilizan paletas diferenciadas por categoría:

- **Centros (`CENTROS_COLORS`):** `#e87a98`, `#00b171`, `#efc562`, `#f4a261`, `#e76f51`
- **Departamentos (`DEPARTAMENTOS_COLORS`):** `#f24c3d`, `#7d0f36`, `#fdc500`, `#e9f5b9`, `#f97316`, `#ef4444`, `#b91c1c`
- **Institutos (`INSTITUTOS_COLORS`):** `#b388ff`, `#68d8d6`, `#22b2da`, `#1e4a5d`, `#ed2b59`, `#312e81`, `#3b82f6`, `#0ea5e9`
- **Materias — vista `ADMIN_UNIDAD` (`MATERIAS_COLORS`):** secuencia de 16 colores de alto contraste (`#f24c3d`, `#3b82f6`, `#10b981`, `#8b5cf6`, `#f59e0b`, `#ec4899`, `#06b6d4`, `#84cc16`, `#f97316`, `#6366f1`, `#14b8a6`, `#e11d48`, `#a855f7`, `#0ea5e9`, `#eab308`, `#22c55e`)
- **Respaldo (`DEFAULT_COLORS`):** `#3b82f6`, `#8b5cf6`, `#10b981`, `#f472b6`, `#fbbf24`

---

### Tipografías

- **Base del documento (`:root`):** `system-ui, -apple-system, sans-serif` (`line-height: 1.5`, `font-weight: 400`).
- **Títulos e identidad institucional:** `'DM Serif Display', serif` (marca *"Atlas"* en `Topbar`, nombres y títulos de modales en `Perfil`) y `'Playfair Display', serif` (importada en `src/index.css`).
- **UI y formularios específicos:** `'DM Sans', sans-serif` (usada en `Perfil`, `IdleTimeoutModal` y controles asociados).

---

### Bordes, elevación y scrollbar

- **Radios de borde estandarizados:**
  - `4px`: badges, extensiones de archivo (`.export-item-ext`), chips de filtro (`.filter-chip`), ícono del logo.
  - `6px`: botones de acción (`.filter-btn`, `.export-trigger-btn`, `.perfil-edit-btn`, botones de modales).
  - `8px`: barras de filtro (`.filter-bar`) y menús desplegables.
  - `12px`: tarjetas principales (`.perfil-card`, `.perfil-dialog`, `.idle-modal`).
  - `24px` / `999px` / `50%`: input de búsqueda tipo pill, selector de rol en `Perfil`, ítem activo de `Sidebar` (`0 24px 24px 0`) y avatares circulares.
- **Sombras:** suaves y difusas (`0 2px 6px rgba(0, 0, 0, 0.06)` en tarjetas; `0 10px 24px rgba(0, 0, 0, 0.12)` en menús flotantes; `0 10px 30px rgba(0, 0, 0, 0.25)` en modales).
- **Scrollbar global (`src/index.css`):** delgada (`8px`, `scrollbar-width: thin`), pulgar `#7ba688` (hover `#2b5b3a`) sobre pista `#f1f1f1`.

---

### Comportamiento responsivo y accesibilidad

- **Ancho mínimo base:** `min-width: 320px` en `html, body`.
- **Breakpoints CSS principales:**
  - `max-width: 480px`: ajustes móviles en `Login`.
  - `max-width: 640px` / `680px`: apilado vertical de controles, tablas y tarjetas en `Inicio`, `Listado`, `Historial`, `Perfil`, `Vencimientos` y formularios de `Gestion`.
  - `max-width: 768px` / `900px`: reorganización de grillas de formularios (`GestionForm`, `ModificarCargo`, `Designacion`, `Historial`).
  - `max-width: 1024px` / `min-width: 1024px`: adaptación de layout principal (`App`, `Gestion`, `Perfil`, `LicenciaDetalle`) y escalado de padding/tipografía en `FilterBar`, `ExportButton`, `Inicio`, `Listado` e `Historial`.
  - `max-width: 1400px` y `min-width: 1540px` / `1800px`: ajuste de densidad en vistas de detalle (`DocenteDetalle`, `CargoDetalle`, `LicenciaDetalle`) y pantallas anchas (`Inicio`, `Listado`, `Historial`).
  - `max-height: 900px`: compactación vertical en `Inicio`, `Listado`, `Historial`, `Vencimientos` y `GestionForm`.
- **Paginación adaptativa a la altura de ventana:** en `Listado.tsx` e `Historial.tsx`, `calculateRowsPerPage(height)` ajusta automáticamente el tamaño de página (`6` filas si `< 700px`, `8` si `< 900px`, `12` si `>= 900px`).
- **Impresión:** `Designacion.css` incluye reglas `@media print` específicas para la impresión limpia de hojas A4.
- **Accesibilidad:** soporte de `prefers-reduced-motion` en animaciones de chips (`FilterBar.css`), estados `:focus-visible` con alto contraste adaptados a cada tema, atributos ARIA (`role="menu"`, `role="tablist"`, `aria-sort`, `aria-live`, `aria-labelledby`) y cierre con tecla `Escape` en desplegables y `<dialog>`.
