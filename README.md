<div align="center">
  <img src="assets/banner.svg" alt="HalfBall — Action Football Arena" width="100%" />

  <h1>HalfBall v3.0 — Action-Cinema Football Arena, 60Hz LAN &amp; Colyseus 10v10</h1>
  <p>
    <strong>Juego web de fútbol arcade con cámara de acción cinematográfica, IA táctica y arqueros inteligentes, multijugador LAN ultra-fluido con Web Worker + predicción cliente, salas autoritativas Colyseus hasta 10v10 y cuentas persistentes en Supabase PostgreSQL.</strong>
  </p>

  <p>
    <a href="https://github.com/Gewodev/halfball/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Gewodev/halfball/ci.yml?branch=main&label=CI%20Validation&style=for-the-badge" alt="CI Validation" /></a>
    <a href="https://gewodev.github.io/halfball/"><img src="https://img.shields.io/badge/Play%20Live-GitHub%20Pages-37b24d?style=for-the-badge" alt="Play Live" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-ffd43b?style=for-the-badge" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Database-Supabase%20PostgreSQL-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Realtime-Colyseus%2010v10-7048e8?style=for-the-badge" alt="Colyseus" />
    <img src="https://img.shields.io/badge/Version-3.0.0-ffd166?style=for-the-badge" alt="Version 3.0.0" />
  </p>
</div>

---

## Tabla de Contenidos

- [Novedades de v3.0](#-novedades-de-v30)
- [Arquitectura Multi-DB y Tiempo Real](#-arquitectura-multi-db-y-tiempo-real)
- [Los 3 Modos de Juego y LAN Ultra-Fluido](#-los-3-modos-de-juego-y-lan-ultra-fluido)
- [Controles](#-controles)
- [Configuración de Supabase y Colyseus](#-configuración-de-supabase-y-colyseus)
- [Comandos con pnpm](#-comandos-con-pnpm)
- [Ramificaciones (Git Flow)](#-ramificaciones-git-flow)

---

## Novedades de v3.0

- **Cámara de Acción Cinematográfica + Podio de Campeón**: zoom suave y cámara lenta selectiva al activar poderes, disparos decisivos y goles, con jugadores en cancha girando hacia la jugada (`triggerCinema`), cintillo de transmisión y **Podio Final** con MVP y estadísticas (`TIROS`, `PODERES`, `ROBOS`).
- **LAN Ultra-Fluido para Clientes (`0` congelamientos)**:
  - Snapshots binarios compactos por tuplas (`v:2`, ~88% más livianos).
  - **Web Worker en el host** (`visibilitychange`) para mantener ticks y envíos estables aunque la pestaña del anfitrión pase a segundo plano.
  - Predicción local de movimiento para el jugador cliente, filtrado de auto-repetición de teclado (`e.repeat`) y medición de RTT LAN en vivo.
- **Arquero Inteligente y Bots Tácticos (`src/engine/ai.js`)**: detección de líneas de pase bloqueadas (`isPassLaneBlocked`), desplazamiento lateral del arquero para abrir ángulo cuando es presionado y despeje alto por banda abierta (`lobClear`) en lugar de estrellar el balón contra el delantero.
- **Interfaz Esports-Arcade Nítida**: paneles, tarjetas y botones modernos con tipografía `Chakra Petch` + `Outfit` libre de pixelación borrosa, conservando `image-rendering: pixelated` únicamente sobre los `<canvas>` del estadio.
- **Hasta 10 vs 10 + Arqueros (`11v11`)**: auto-escalado entre **Estadio Normal (`960×600`)**, **Estadio Grande (`1200×750`)** y **Mega Estadio (`1520×920`)** con caché offscreen del césped y tribunas para 60 FPS constantes.
- **Vestuario, Botines y Poderes**: 6 poderes especiales, apertura de sobres, progreso en Modo Historia (6 fases con jefes) y canje de códigos (`HALFBALL2026`, `PIXELPRO`, `GOLDEORO`, `SOCCERLAN`).

---

## Arquitectura Multi-DB y Tiempo Real

```mermaid
flowchart TD
    UI["Frontend Fullscreen Vite (src/ui/* + src/engine/*)"] --> DB["DatabaseManager (Multi-DB Pluggable)"]
    DB --> Supa["SupabaseAdapter (PostgreSQL + RLS + Email Auth)"]
    DB --> Local["LocalAdapter (Offline / Guest Fallback)"]
    UI <--> MP["MultiplayerManager (3 Transportes)"]
    MP --> Colyseus["Colyseus Server (server/ · WS 10v10 + /api/lan-info)"]
    MP --> SupaRT["Supabase Realtime (Broadcast + active_servers)"]
    MP --> LAN["BroadcastChannel 60Hz (Snapshots v:2 + Worker Host + Client Prediction)"]
```

Consulta [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) y [docs/API.md](docs/API.md).

---

## Los 3 Modos de Juego y LAN Ultra-Fluido

1. **Modo Historia (6 Fases por cuenta)**: derrota a jefes con poderes únicos desde `1v1` hasta `6v6` para desbloquear poderes, camisetas, zapatos de oro y monedas.
2. **Modo Local (`1v1` hasta `10v10 + GK`)**: presets 1-clic (`1v1`, `3v3`, `5v5`, `7v7`, `10v10`), 2 jugadores en el mismo teclado, dificultad de IA (`EASY`, `MEDIUM`, `HARD`) y poderes ON/OFF.
3. **Online & LAN Sin Configuraciones**:
   - **LAN Instantáneo**: abre otra pestaña en el mismo navegador y juega al instante con snapshots `v:2`, Worker en segundo plano y conteo en vivo de miembros.
   - **LAN Wi-Fi con amigos**: ejecuta `pnpm run dev:all`, el servidor detecta automáticamente tu IP local (`/api/lan-info`) y te entrega un botón **`COPIAR LINK LAN`** (`http://TU-IP:3000?room=...`) listo para compartir.
   - **Online Global**: conecta salas **Colyseus 10v10** (`wss://...`) o **Supabase Realtime**.

---

## Controles

| Acción | Jugador 1 (`P1`) | Jugador 2 (`P2` en 2P Local) |
| :--- | :---: | :---: |
| **Moverse** | `W` `A` `S` `D` *(o `↑` `←` `↓` `→` en 1P / Online)* | `↑` `←` `↓` `→` |
| **Patear / Pase / Robo** | `Espacio` *(respuesta al presionar)* | `Enter` |
| **Dash / Regate** | `Shift` | `Right Shift` |
| **Barrida (Slide)** | `Q` | `Right Ctrl` |
| **Activar Poder (100%)** | `E` | `M` |
| **Pausa / Mando / Táctil** | `Esc` / Gamepad / Botón `PAD` | — |

---

## Configuración de Supabase y Colyseus

1. **Supabase (`supabase/migrations/001_halfball_schema.sql`)**:
   - Conector interactivo o por variables de entorno:
     ```bash
     pnpm run db:connect
     ```
   - O vía Supabase CLI oficial:
     ```bash
     supabase login
     supabase link --project-ref <TU_PROJECT_REF>
     pnpm run db:push
     ```
   - Despliega las tablas `profiles`, `story_progress`, `redeemed_codes`, `match_history`, `active_servers`, el trigger automático `handle_new_user()` y todas las políticas RLS.
   - En producción (GitHub Pages), configura los Repository Secrets `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
2. **Colyseus (`server/`)**:
   - Local + LAN: `pnpm run dev:all` (levanta cliente `:3000` + servidor Colyseus `:2567`).
   - Nube (Railway / Render / Fly.io): despliega la carpeta `server/` (`pnpm install && pnpm start`) y define `VITE_COLYSEUS_URL=wss://tu-servidor`.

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

# Configurar credenciales públicas de Supabase
pnpm run db:connect

# Validar sintaxis, secretos, esquema SQL, tests unitarios y build de Vite
pnpm run check
```

---

## Ramificaciones (Git Flow)

- `main`: versión estable desplegada automáticamente en [GitHub Pages](https://gewodev.github.io/halfball/).
- `develop`: rama de integración continua validada por CI.
- `feature/*`, `fix/*`, `docs/*`: ramas de trabajo con Pull Request hacia `develop`.

Consulta [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) y [LICENSE](LICENSE).
