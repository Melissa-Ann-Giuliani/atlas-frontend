# ATLAS Frontend — Sistema de Gestión de Mapa Docente (FFHA - UNSJ)

Interfaz web SPA/PWA de **ATLAS**, orientada a la gestión del mapa docente de la Facultad de Filosofía, Humanidades y Artes (UNSJ): consulta y filtrado de docentes, cargos y licencias, tramitación de designaciones con generación de PDF oficial, administración de cargos, cátedras, materias y usuarios, seguimiento de vencimientos y auditoría histórica de cambios.

---

## Stack tecnológico

| Capa / Categoría | Tecnología | Versión (en `package.json`) |
| :--- | :--- | :--- |
| Framework UI | React + React DOM | `^19.2.8` |
| Optimización de render | React Compiler (`babel-plugin-react-compiler` + `@rolldown/plugin-babel`) | `^1.0.0` / `^0.2.3` |
| Lenguaje | TypeScript | `~6.0.2` |
| Bundler y Dev Server | Vite (`@vitejs/plugin-react`) | `^8.3.0` |
| Soporte PWA | `vite-plugin-pwa` (registro `autoUpdate`, manifest standalone) | `^1.3.0` |
| Iconografía | `react-icons` (Feather Icons `react-icons/fi`) | `^5.7.0` |
| Fechas y selectores | `date-fns` + `react-datepicker` | `^4.4.0` / `^9.1.0` |
| Generación de PDF en cliente | `html2pdf.js` (hojas A4 de designaciones) | `^0.14.0` |
| Calidad de código | ESLint + `typescript-eslint` + `eslint-plugin-react-hooks` + `eslint-plugin-react-refresh` | `^10.10.0` |
| Contenedorización y servido | Docker multi-stage (`node:22-alpine` → `nginx:1.27-alpine`) | — |

---

## Requisitos previos

- **Node.js** `20+` (en el `Dockerfile` de producción se utiliza `node:22-alpine`).
- **npm** `10+`.
- **`atlas-backend`** en ejecución en `http://localhost:8081` (para desarrollo local).
- **Docker Desktop** (opcional, si se desea ejecutar en contenedor o mediante `docker compose` junto con el backend y la base de datos).

---

## Cómo correr en local

1. **Clonar el repositorio e instalar dependencias:**
   ```bash
   npm install
   ```

2. **Configurar variables de entorno locales:**
   Verificá el archivo `.env` en la raíz del proyecto (por defecto apunta al backend local):
   ```dotenv
   VITE_API_URL=http://localhost:8081
   ```

3. **Asegurar que `atlas-backend` esté corriendo** en `http://localhost:8081`.
   - La documentación interactiva (OpenAPI / Swagger UI) del backend queda disponible en:
     `http://localhost:8081/swagger-ui.html`

4. **Iniciar el servidor de desarrollo (Vite con HMR):**
   ```bash
   npm run dev
   ```
   - La aplicación estará disponible en **`http://localhost:5173`**.

### Ejecución con Docker

#### Solo Frontend (build multi-stage con Nginx)
El `Dockerfile` exige el argumento `VITE_API_URL` en tiempo de compilación:
```bash
docker build --build-arg VITE_API_URL=http://localhost -t atlas-frontend .
docker run -d -p 80:80 --name atlas_frontend atlas-frontend
```
Para detener y eliminar el contenedor:
```bash
docker stop atlas_frontend && docker rm atlas_frontend
```

#### Stack completo (Base de Datos + Backend + Frontend)
Desde la carpeta raíz donde reside `docker-compose.yml` (administrado por `atlas-backend`):
```bash
docker compose up -d
```
- Frontend: `http://localhost` (puerto `80`).
- Backend: `http://localhost:8081`.
- Para detener todo el stack: `docker compose down`.

---

## Variables de entorno y configuración de proxy/API

| Variable | Ámbito | Obligatoria | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `VITE_API_URL` | Frontend (Vite / build-arg Docker) | Sí en Docker; opcional en local | `http://localhost:8081` | URL base que usa el código cliente (`import.meta.env.VITE_API_URL`) para llamar al backend (`/api/...`). En producción recibe la URL pública del sitio para compartir origen vía Nginx. |
| `BACKEND_PROXY_TARGET` | Dev Server (`vite.config.ts`) | No | `VITE_API_URL` o `http://localhost:8081` | Destino alternativo del proxy de desarrollo de Vite para las peticiones a `/api`. |
| `PUBLIC_URL` | CI/CD (`.github/workflows/deploy.yml`) | No | `https://atlas.ffha.unsj.edu.ar` | Variable de repositorio de GitHub Actions que se pasa como `build-arg` `VITE_API_URL` al construir la imagen Docker. |
| `DEPLOY_DIR` | CI/CD (`.github/workflows/deploy.yml`) | No | `/opt/atlas` | Directorio en el servidor `talampaya` donde reside el stack `docker-compose.yml` + `.env`. |

### Resolución de proxy y API según entorno

- **Desarrollo local (`vite.config.ts`):**
  Vite expone un proxy para `/api` hacia `env.BACKEND_PROXY_TARGET || env.VITE_API_URL || 'http://localhost:8081'` con `changeOrigin: true`. Además, las llamadas `fetch` de la aplicación prefijan `import.meta.env.VITE_API_URL || 'http://localhost:8081'`.
- **Producción (`nginx.conf` + `Dockerfile`):**
  El contenedor Nginx sirve el bundle estático de `dist/` en el puerto `80` con soporte SPA (`try_files $uri $uri/ /index.html`), política `no-cache` para archivos PWA (`sw.js`, `registerSW.js`, `workbox-*.js`, `manifest.webmanifest`), cacheo inmutable de 1 año para `/assets/`, y **proxy reverso** de `/api/` hacia `http://backend:8081` (resolviendo el servicio Docker dinámicamente vía `127.0.0.11` con `client_max_body_size 10m` y cabeceras `X-Forwarded-*`).

---

## Scripts disponibles

| Script | Comando | Descripción |
| :--- | :--- | :--- |
| `dev` | `npm run dev` | Levanta el servidor de desarrollo de Vite (`http://localhost:5173`) con HMR y soporte PWA en desarrollo. |
| `build` | `npm run build` | Ejecuta la verificación de tipos con TypeScript (`tsc -b`) y genera el bundle de producción en `dist/` (`vite build`). |
| `lint` | `npm run lint` | Ejecuta ESLint (`eslint .`) sobre todo el repositorio con reglas de TypeScript, React Hooks y React Refresh. |
| `preview` | `npm run preview` | Sirve localmente el contenido compilado de `dist/` para verificar el build de producción. |

> **Nota sobre tests:** Actualmente `package.json` no cuenta con un script ni framework de pruebas automatizadas configurado. La validación en desarrollo y CI se realiza mediante `tsc -b`, `vite build` y `eslint .`.

---

## Documentación técnica y despliegue

- **Arquitectura, autenticación, storage y matriz de roles:** [docs/arquitectura.md](docs/arquitectura.md)
- **Catálogo de componentes compartidos y convenciones visuales:** [docs/estilos-y-componentes.md](docs/estilos-y-componentes.md)
- **API del backend (Swagger UI en local):** `http://localhost:8081/swagger-ui.html`
- **Pipeline de CI/CD:** [.github/workflows/deploy.yml](.github/workflows/deploy.yml)
  - En **Pull Requests** a `main`: compila la imagen Docker para verificar que el proyecto construya sin errores (sin publicar).
  - En **push a `main`** o ejecución manual (`workflow_dispatch`): construye y publica la imagen en `ghcr.io/areadesarrollosffha-maxi/atlas-frontend` (`:latest` y `:<sha>`), y luego el runner self-hosted (`talampaya`) descarga la imagen y reinicia el servicio `frontend` con `docker compose up -d --no-deps frontend`.
- **Contenedor y servidor web:** [Dockerfile](Dockerfile) y [nginx.conf](nginx.conf)
