<div align="center">
  <img src="assets/banner.svg" alt="HalfBall — Pixel Football Online RPG" width="100%" />

  <h1>HalfBall v2.1 — Pixel Football Online, Colyseus 10v10 &amp; Supabase</h1>
  <p>
    <strong>Juego web de fútbol pixel-art a pantalla completa con Vite + pnpm, Modo Historia con Poderes, Vestuario y Sobres, servidor autoritativo Colyseus (hasta 10v10), base de datos Supabase (PostgreSQL + Google Auth) y Modo LAN automático.</strong>
  </p>

  <p>
    <a href="https://github.com/Gewodev/halfball/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Gewodev/halfball/ci.yml?branch=main&label=CI%20Validation&style=for-the-badge" alt="CI Validation" /></a>
    <a href="https://gewodev.github.io/halfball/"><img src="https://img.shields.io/badge/Play%20Live-GitHub%20Pages-37b24d?style=for-the-badge" alt="Play Live" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-ffd43b?style=for-the-badge" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Database-Supabase%20PostgreSQL-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Realtime-Colyseus%2010v10-7048e8?style=for-the-badge" alt="Colyseus" />
  </p>
</div>

---

## Tabla de Contenidos

- [Características Principales](#-características-principales)
- [Arquitectura Multi-DB y Tiempo Real](#-arquitectura-multi-db-y-tiempo-real)
- [Los 3 Modos de Juego y LAN Fácil](#-los-3-modos-de-juego-y-lan-fácil)
- [Controles](#-controles)
- [Configuración de Supabase, Google Cloud y Colyseus](#-configuración-de-supabase-google-cloud-y-colyseus)
- [Comandos con pnpm](#-comandos-con-pnpm)
- [Ramificaciones (Git Flow)](#-ramificaciones-git-flow)

---

## Características Principales

- **Pantalla Completa (100vw × 100vh) + Estética RPG Pixel**: paneles biselados dorados, tipografía arcade (`Press Start 2P` + `Silkscreen`), botones táctiles nítidos y estadio pixel-art que llena toda la pantalla.
- **Cuentas con Supabase Auth & Google OAuth**: inicia sesión o regístrate con Username + Correo + Contraseña, vincula tu cuenta con Google, o juega al instante en modo Local/Invitado.
- **Multi-Base de Datos Intercambiable (`src/services/db/`)**: cambia sin reiniciar entre **Supabase (PostgreSQL + RLS)** y **LocalStorage** con fallback automático sin errores.
- **Hasta 10 vs 10 + Arqueros (`11v11` / 22 jugadores)**: auto-escalado entre **Estadio Normal (`960×600`)**, **Estadio Grande (`1200×750`)** y **Mega Estadio (`1520×920`)**.
- **Vestuario, Zapatos y Poderes**: personaliza camisetas, pantalonetas, botines con estela, piel/cabello, 6 poderes especiales, sobres y canje de códigos (`HALFBALL2026`, `PIXELPRO`, `GOLDEORO`, `SOCCERLAN`).

---

## Arquitectura Multi-DB y Tiempo Real

```mermaid
flowchart TD
    UI["Frontend Fullscreen Vite (src/ui/* + src/engine/*)"] --> DB["DatabaseManager (Multi-DB Pluggable)"]
    DB --> Supa["SupabaseAdapter (PostgreSQL + RLS + Google Auth)"]
    DB --> Local["LocalAdapter (Offline Zero-Error Fallback)"]
    UI <--> MP["MultiplayerManager (3 Transportes)"]
    MP --> Colyseus["Colyseus Server (server/ · WS 10v10 + /api/lan-info)"]
    MP --> SupaRT["Supabase Realtime (Broadcast + active_servers)"]
    MP --> LAN["BroadcastChannel (LAN Instantáneo mismo PC)"]
```

Consulta [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) y [docs/API.md](docs/API.md).

---

## Los 3 Modos de Juego y LAN Fácil

1. **Modo Historia (6 Fases por cuenta)**: derrota a jefes con poderes únicos desde `1v1` hasta `6v6` para desbloquear poderes, camisetas, botines y monedas.
2. **Modo Local (`1v1` hasta `10v10 + GK`)**: presets 1-clic (`1v1`, `3v3`, `5v5`, `7v7`, `10v10`), 2 jugadores locales, dificultad IA y poderes ON/OFF.
3. **Online & LAN (Asistente sin complicaciones)**:
   - **LAN Instantáneo**: abre otra pestaña en el mismo navegador y juega al instante sin internet.
   - **LAN Wi-Fi con amigos**: ejecuta `pnpm run dev:all`, el servidor detecta automáticamente tu IP Wi-Fi (`/api/lan-info`) y el juego te muestra un botón **`COPIAR LINK LAN`** (`http://TU-IP:3000`) para que cualquiera en tu red entre sin configurar nada.
   - **Online Global**: conecta tu servidor **Colyseus Cloud** (`wss://...`) o **Supabase Realtime**.

---

## Controles

| Acción | Jugador 1 (`P1`) | Jugador 2 (`P2`) |
| :--- | :---: | :---: |
| **Moverse** | `W` `A` `S` `D` | `↑` `←` `↓` `→` |
| **Patear / Pase / Robo** | `F` | `Enter` |
| **Dash / Regate** | `G` | `Right Shift` |
| **Barrida (Slide)** | `H` | `Right Ctrl` |
| **Activar Poder (100%)** | `E` | `M` |
| **Pausa / Reanudar** | `Esc` / `Space` | `Esc` / `Space` |

---

## Configuración de Supabase, Google Cloud y Colyseus

1. **Supabase (`supabase/migrations/001_halfball_schema.sql`)**:
   ```bash
   supabase login
   supabase link --project-ref <TU_PROJECT_REF_DE_HALFBALL>
   pnpm run db:push
   ```
   Crea las tablas `profiles`, `story_progress`, `redeemed_codes`, `match_history`, `active_servers`, el trigger automático `handle_new_user()` y todas las políticas RLS.
2. **Google Cloud OAuth (para botón "Vincular con Google")**:
   - Crea un ID de cliente OAuth 2.0 (Aplicación Web) en Google Cloud Console.
   - Origen autorizado: `https://<TU-REF>.supabase.co` y `https://gewodev.github.io`.
   - URI de redirección autorizada: `https://<TU-REF>.supabase.co/auth/v1/callback`.
   - Activa Google en **Supabase → Authentication → Providers** pegando Client ID y Client Secret.
3. **Colyseus (`server/`)**:
   - Local + LAN: `pnpm run dev:all` (levanta cliente `:3000` + servidor Colyseus `:2567`).
   - Nube (Colyseus Cloud / Railway / Render / Fly.io): despliega la carpeta `server/` (`pnpm install && pnpm start`) y coloca su URL `wss://...` en `VITE_COLYSEUS_URL`.

---

## Comandos con pnpm

```bash
# Instalar cliente + servidor Colyseus (workspace completo)
pnpm install

# Levantar Juego + Servidor Colyseus + Detección LAN Wi-Fi juntos
pnpm run dev:all

# Solo cliente Vite o solo servidor Colyseus
pnpm run dev
pnpm run server

# Validar sintaxis, secretos, esquema SQL, tests y build de Vite
pnpm run check
```

---

## Ramificaciones (Git Flow)

- `main`: versión estable desplegada automáticamente en [GitHub Pages](https://gewodev.github.io/halfball/).
- `develop`: rama de integración continua validada por CI.
- `feature/*`, `fix/*`, `docs/*`: ramas de trabajo con Pull Request hacia `develop`.

Consulta [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) y [LICENSE](LICENSE).
