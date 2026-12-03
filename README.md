<div align="center">
  <img src="assets/banner.svg" alt="HalfBall — Pixel Football Arcade" width="100%" />

  <h1>HalfBall — Pixel Football Arcade</h1>
  <p>
    <strong>Juego arcade de fútbol 2D en HTML5 Canvas, audio procedural con Web Audio API, IA táctica hasta 6v6 con arqueros dedicados y multijugador online vía Firebase Realtime Database.</strong>
  </p>

  <p>
    <a href="https://github.com/Gewodev/halfball/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Gewodev/halfball/ci.yml?branch=main&label=CI%20Validation&style=for-the-badge" alt="CI Validation" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-ffd43b?style=for-the-badge" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/HTML5-Canvas%202D-228be6?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5 Canvas" />
    <img src="https://img.shields.io/badge/Audio-Web%20Audio%20API-40c057?style=for-the-badge" alt="Web Audio API" />
    <img src="https://img.shields.io/badge/Multiplayer-Firebase%20RTDB-ff922b?style=for-the-badge&logo=firebase&logoColor=white" alt="Firebase Realtime Database" />
  </p>
</div>

---

## Tabla de Contenidos

- [Descripción General](#-descripción-general)
- [Arquitectura del Proyecto](#-arquitectura-del-proyecto)
- [Estructura del Repositorio](#-estructura-del-repositorio)
- [Jugabilidad, Modos y Controles](#-jugabilidad-modos-y-controles)
- [Manejo de APIs y Seguridad](#-manejo-de-apis-y-seguridad)
- [Instalación y Ejecución Local](#-instalación-y-ejecución-local)
- [Estrategia de Ramificaciones (Git Flow)](#-estrategia-de-ramificaciones-git-flow)
- [Validación, Pruebas y CI/CD](#-validación-pruebas-y-cicd)
- [Contribución y Licencia](#-contribución-y-licencia)

---

## Descripción General

**HalfBall** es un motor arcade de fútbol pixel-art autónomo construido en **HTML5 + CSS3 + Vanilla JavaScript**, diseñado para ejecutarse de forma instantánea en el navegador (incluso abriendo `index.html` directamente o desplegándolo como sitio estático).

### Características Principales

- **Equipos desde `1v1` hasta `6v6` + Arqueros dedicados (`CON ARQUERO` / `SIN ARQUERO`)**: configura de `0` a `5` bots por equipo y activa hasta 2 jugadores humanos locales o hasta 4 humanos en sala online.
- **Auto-escalado de estadio**: con hasta 3 jugadores de campo por equipo usa **Normal Pitch** (`960×600`); al superar los 3 jugadores en cualquier equipo escala automáticamente a **Big Pitch & Big Goal** (`1200×750`).
- **Motor de IA táctica (3 niveles)**: perfiles `FÁCIL`, `NORMAL` y `DIFÍCIL` con roles (`DEF`, `MID`, `FWD`), predicción de trayectoria, pases al espacio, cobertura y arqueros que se estiran y despejan.
- **Mecánicas arcade completas**: tiro/pase inteligente con asistencia, robo limpio (*poke steal*), turbo *dash* con robo por regate y barrida (*slide tackle*).
- **Audio 100% procedural (`SoundEngine`)**: sintetizador en tiempo real sobre **Web Audio API** (silbato, golpeo, barrida, público, fanfarria de gol y fuegos artificiales) sin archivos de audio externos.
- **Servidores Públicos (LAN/Red) y Salas Privadas**: navegador de salas en vivo (`publicRooms`), código privado de 8 caracteres, apodo, cambio de equipo en lobby, sincronización **Host-Authoritative a 30 Hz** con interpolación en clientes, monitoreo de latencia (`LIVE · XXms`) y configuración segura sin secretos quemados en el código.
- **Controles optimizados con diseño Pixel-Art intacto**: teclado personalizable (`P1` / `P2`) con protección contra conflictos, navegación accesible y **Gamepad Táctil Pixel (`PAD: ON/OFF`)** opcional para pantallas táctiles o móviles.

---

## Arquitectura del Proyecto

```mermaid
flowchart TD
    UI["UI Overlays & HUD<br/>(#title-screen, #online-screen, #settings-screen, #hud-bar)"] --> Loop["Main Loop (requestAnimationFrame)<br/>dt capped <= 0.05s"]
    Input["Keyboard & Action Input<br/>(P1, P2, Online Client)"] --> Loop
    Loop --> Sim["Physics & Rules Engine<br/>(Ball 2.5D, Dash, Slide, Poke, Goals)"]
    Sim --> AI["AI Tactical Engine<br/>(Field Bots 0-5 + Dedicated GK)"]
    Sim --> Audio["Procedural SoundEngine<br/>(Web Audio API Oscillators & Noise)"]
    Sim --> Render["Pixel-Art Canvas 2D Renderer<br/>(960x600 Normal / 1200x750 Big Pitch)"]
    Loop <-->|"Host Snapshots (30Hz) & Client Inputs"| Firebase["Firebase API Manager<br/>(RTDB + publicRooms + Ping + LocalStorage)"]
```

Para ver el desglose detallado de los **14 módulos internos** del motor y las capas CSS/DOM, consulta [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Estructura del Repositorio

```text
halfball/
├── index.html                        # Juego completo HalfBall (UI + Motor + Render + Audio + Online)
├── package.json                      # Scripts de desarrollo, build, validación y tests (Node >= 20)
├── .env.example                      # Plantilla de variables de entorno para Firebase API
├── .gitignore                        # Exclusión de .env, config/firebase.config.js, dist/ y caches
├── .gitattributes                    # Normalización de saltos de línea LF
├── LICENSE                           # Licencia MIT
├── README.md                         # Documentación principal del proyecto
├── CHANGELOG.md                      # Historial de versiones y correcciones
├── CONTRIBUTING.md                   # Guía de contribución y flujo de ramas
├── SECURITY.md                       # Política de seguridad y manejo de credenciales
├── CODE_OF_CONDUCT.md                # Código de conducta de la comunidad
├── assets/
│   └── banner.svg                    # Banner vectorial pixel-art para el README
├── config/
│   └── firebase.config.example.js    # Plantilla de configuración inyectable para Firebase
├── firebase/
│   └── database.rules.json           # Reglas de seguridad para Firebase Realtime Database
├── docs/
│   ├── API.md                        # Contrato de APIs (Firebase RTDB, Web Audio, Canvas, Storage)
│   └── ARCHITECTURE.md               # Análisis técnico de capas y módulos de index.html
├── scripts/
│   ├── generate-config.mjs           # Generador de config/firebase.config.js y dist/ desde .env
│   └── validate.mjs                  # Validación de sintaxis JS, integridad DOM y escaneo de secretos
├── tests/
│   └── smoke.test.mjs                # Suite de pruebas automatizadas con node:test
└── .github/
    ├── ISSUE_TEMPLATE/
    │   ├── bug_report.yml            # Plantilla para reportar bugs
    │   └── feature_request.yml       # Plantilla para nuevas funcionalidades
    ├── PULL_REQUEST_TEMPLATE.md      # Checklist para Pull Requests
    └── workflows/
        ├── ci.yml                    # Validación continua en push/PR (main y develop)
        └── pages.yml                 # Despliegue automático a GitHub Pages desde main
```

---

## Jugabilidad, Modos y Controles

### Modos de Juego

| Modo | Regla de Victoria | Duración |
| :--- | :--- | :--- |
| `CLASSIC` | Mayor cantidad de goles al finalizar el tiempo | `02:00` |
| `BLITZ` | Partido arcade rápido de alta intensidad | `01:00` |
| `FIRST TO X GOALS` | Primer equipo en alcanzar `3`, `5`, `7` o `10` goles | Sin límite |
| `GOLDEN GOAL` | Muerte súbita: el próximo gol gana | Sin límite |

### Controles por Defecto (Personalizables en `SETTINGS & SQUADS`)

| Acción | Jugador 1 (`P1`) | Jugador 2 (`P2`) |
| :--- | :---: | :---: |
| **Moverse** | `W` `A` `S` `D` | `↑` `←` `↓` `→` |
| **Patear / Pase / Poke Steal** | `F` | `Enter` |
| **Dash / Regate Steal** | `G` | `Right Shift` |
| **Barrida (Slide Tackle)** | `H` | `Right Ctrl` |
| **Pausa / Reanudar** | `Esc` / `Space` | `Esc` / `Space` |

---

## Manejo de APIs y Seguridad

El repositorio separa completamente el código cliente de las credenciales privadas de Firebase.

### 1. Modo Offline (por defecto, cero configuración)
Abre `index.html` directamente en tu navegador o inicia un servidor local. Si no hay configuración de Firebase presente, HalfBall funciona al 100% en modo local (`1v1` a `6v6`, bots, arqueros y audio procedural) sin errores en consola.

### 2. Activar Multijugador Online (3 opciones)

- **Opción A — En tiempo de ejecución desde la UI (`localStorage`)**:
  1. Entra a `ONLINE MULTIPLAYER · ROOM CODE`.
  2. Abre el panel **`FIREBASE API CONFIG (JSON / LOCALSTORAGE)`**.
  3. Pega el JSON de tu proyecto Firebase (`apiKey`, `authDomain`, `databaseURL`, `projectId`, `appId`) y pulsa **`SAVE & CONNECT`**.
- **Opción B — Mediante variables de entorno (`.env`) y compilación estática**:
  ```bash
  cp .env.example .env
  # Edita .env con tus credenciales reales (nunca lo subas a Git)
  pnpm run build
  ```
  Esto genera `dist/index.html` con `window.HALFBALL_FIREBASE_CONFIG` inyectado para despliegue.
- **Opción C — GitHub Actions Secrets (`pages.yml`)**:
  Configura los secrets `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_DATABASE_URL`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID` y `FIREBASE_APP_ID` en **Settings → Secrets and variables → Actions**.

### 3. Reglas de Firebase Realtime Database

Aplica las reglas de [`firebase/database.rules.json`](firebase/database.rules.json) en tu consola de Firebase para garantizar que:
- Solo usuarios autenticados (`signInAnonymously`) puedan leer/escribir salas.
- Solo el `hostUid` pueda cambiar el estado de la sala y publicar `snapshot`.
- Cada jugador remoto solo pueda escribir en su propio `inputs/{slot}`.

Consulta todos los detalles técnicos en [docs/API.md](docs/API.md).

---

## Instalación y Ejecución Local

Requisitos: navegador moderno y **Node.js `>= 20`** (solo necesario para validaciones, tests y build de configuración).

```bash
# 1. Clonar el repositorio
git clone https://github.com/Gewodev/halfball.git
cd halfball

# 2. Validar código, integridad DOM, secretos y tests con pnpm
pnpm run check

# 3. Servir localmente (o abrir index.html directamente en el navegador)
pnpm run dev
```

---

## Estrategia de Ramificaciones (Git Flow)

El repositorio está estructurado con ramas claras para desarrollo ordenado:

| Rama | Propósito | Política |
| :--- | :--- | :--- |
| `main` | Versión estable de producción y despliegue en GitHub Pages | Solo recibe merges validados por CI |
| `develop` | Rama principal de integración de nuevas características | Base para crear ramas de trabajo |
| `feature/*` | Nuevas funcionalidades (ej. `feature/touch-gamepad`) | Pull Request hacia `develop` |
| `fix/*` | Corrección de errores específicos (ej. `fix/online-sync`) | Pull Request hacia `develop` o `main` |
| `docs/*` | Cambios de documentación, README o guías | Pull Request hacia `develop` |

---

## Validación, Pruebas y CI/CD

Cada `push` o `pull_request` sobre `main` y `develop` ejecuta automáticamente [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

1. `node scripts/validate.mjs`: verifica sintaxis JS de `index.html`, existencia de todos los IDs DOM referenciados, validez JSON de reglas/paquete y ausencia de claves expuestas.
2. `node --test tests/smoke.test.mjs`: ejecuta pruebas automatizadas sobre presets de cancha, modos de juego, dificultad de IA, configuración Firebase y lógica multijugador.
3. `node scripts/generate-config.mjs --dist`: verifica la generación limpia del artefacto de distribución en `dist/index.html`.

---

## Contribución y Licencia

- Lee [CONTRIBUTING.md](CONTRIBUTING.md) y [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) antes de abrir un Pull Request.
- Usa las plantillas de Issues en `.github/ISSUE_TEMPLATE/` para reportar errores o proponer mejoras.
- Distribuido bajo licencia **MIT** — consulta [LICENSE](LICENSE).
