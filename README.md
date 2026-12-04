<div align="center">
  <img src="assets/banner.svg" alt="HalfBall — Pixel Football Arena" width="100%" />

  <h1>HalfBall v3.1 — Pixel-Art Football Arena, P2P 60Hz &amp; 2P Misma Laptop</h1>
  <p>
    <strong>Juego web de fútbol estilo Pixel-Art a pantalla completa con aceleración directa WebRTC P2P para partidas LAN/Online sin lag, 6 poderes especiales rebalanceados, modo dedicado para 2 Jugadores en la misma laptop, salas autoritativas Colyseus 10v10 y persistencia en Supabase PostgreSQL.</strong>
  </p>

  <p>
    <a href="https://github.com/Gewodev/halfball/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Gewodev/halfball/ci.yml?branch=main&label=CI%20Validation&style=for-the-badge" alt="CI Validation" /></a>
    <a href="https://gewodev.github.io/halfball/"><img src="https://img.shields.io/badge/Play%20Live-GitHub%20Pages-37b24d?style=for-the-badge" alt="Play Live" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-ffd43b?style=for-the-badge" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Database-Supabase%20PostgreSQL-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Realtime-WebRTC%20P2P%20%2B%20Colyseus-7048e8?style=for-the-badge" alt="WebRTC P2P + Colyseus" />
    <img src="https://img.shields.io/badge/Version-3.1.0-ffd43b?style=for-the-badge" alt="Version 3.1.0" />
  </p>
</div>

---

## Tabla de Contenidos

- [Novedades de v3.1](#-novedades-de-v31)
- [Arquitectura Multi-DB y Tiempo Real](#-arquitectura-multi-db-y-tiempo-real)
- [Los 4 Modos de Juego](#-los-4-modos-de-juego)
- [Controles (1P y 2 Jugadores Misma Laptop)](#-controles-1p-y-2-jugadores-misma-laptop)
- [Los 6 Poderes Especiales](#-los-6-poderes-especiales)
- [Configuración de Supabase y Colyseus](#-configuración-de-supabase-y-colyseus)
- [Comandos con pnpm](#-comandos-con-pnpm)
- [Ramificaciones (Git Flow)](#-ramificaciones-git-flow)

---

## Novedades de v3.1

- **Interfaz Pixel-Art Auténtica y Ultra Legible**: estética arcade consistente desde la pantalla de **Inicio** y la **Etapa Inicial (Hub)** hasta el **Podio Final**, combinando `Press Start 2P`, `Silkscreen` y `Chakra Petch` sin `backdrop-filter: blur` para cero caídas de FPS en laptops.
- **Netcode P2P Directo Cero-Lag (`src/services/webrtcBridge.js`, `src/services/multiplayer.js`)**:
  - DataChannels WebRTC desordenados (`ordered: false, maxRetransmits: 0`) negociados automáticamente sobre Colyseus y Supabase Realtime.
  - Snapshots `v:2` numerados por secuencia (`seq`) con descarte de paquetes obsoletos, predicción local con deadzone de reconciliación y ping RTT real.
  - Web Worker en el host (`visibilitychange`) para mantener 60Hz estables aunque la pestaña host esté en segundo plano.
- **Modo Dedicado "2 Jugadores (Misma Laptop)" (`src/ui/twoPlayerModal.js`)**: selecciona duelo `1v1`, `2v2 Co-Op vs IA`, `3v3` o `5v5`, elige poderes independientes para J1 y J2 y visualiza ambas barras de poder simultáneamente en el HUD.
- **Rework Completo de los 6 Poderes + Arqueros Tácticos**: mecánicas precisas sin bloqueos fantasmas, cámara cinematográfica (`src/engine/cinema.js`) y despejes inteligentes (`isPassLaneBlocked`, `lobClear`).

---

## Arquitectura Multi-DB y Tiempo Real

```mermaid
flowchart TD
    UI["Frontend Pixel-Art Vite (src/ui/* + src/engine/*)"] --> DB["DatabaseManager (Multi-DB Pluggable)"]
    DB --> Supa["SupabaseAdapter (PostgreSQL + RLS + Email Auth)"]
    DB --> Local["LocalAdapter (Offline / Guest Fallback)"]
    UI <--> MP["MultiplayerManager (3 Transportes + P2P)"]
    MP --> P2P["WebRTC DataChannel UDP-like (60Hz Directo entre Pares)"]
    MP --> Colyseus["Colyseus Server (server/ · WS 10v10 + rtc_signal)"]
    MP --> SupaRT["Supabase Realtime (Señalización + Sala Nube)"]
    MP --> LAN["BroadcastChannel 60Hz (Mismo Navegador / Worker Host)"]
```

Consulta [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) y [docs/API.md](docs/API.md).

---

## Los 4 Modos de Juego

1. **Partido Local (`1v1` hasta `10v10 + GK`)**: configura tamaño de estadio automático (`Normal`, `Grande`, `Mega 10v10`), dificultad de bots y reglas.
2. **2 Jugadores en Misma Laptop (`WASD` vs `↑↓←→`)**: duelos `1v1`, `Co-Op vs IA` o partidos con bots, teclado dividido y poderes individuales por jugador.
3. **Online & LAN (`P2P` / `LAN Instantáneo` / `Colyseus 10v10` / `Sala Nube`)**: salas rápidas por código de 8 letras o link compartible con detección automática Wi-Fi (`/api/lan-info`).
4. **Modo Historia: Ruta del Campeón**: 6 fases progresivas con jefes temáticos, poderes exclusivos, sobres y recompensas.

---

## Controles (1P y 2 Jugadores Misma Laptop)

| Acción | Jugador 1 (`P1` / 2P Laptop) | Jugador 2 (`2P Misma Laptop`) |
| :--- | :---: | :---: |
| **Moverse** | `W` `A` `S` `D` *(también `↑` `←` `↓` `→` en 1P / Online)* | `↑` `←` `↓` `→` |
| **Patear / Pase / Robo** | `Espacio` o `F` *(y `J` en 1P)* | `Enter` o `K` / `Num 0` |
| **Dash / Regate** | `Shift` o `G` | `Right Shift` o `L` / `Num 1` |
| **Barrida (Slide)** | `Q` o `C` *(y `X` en 1P)* | `.` o `Right Ctrl` / `Num 2` |
| **Activar Poder (100%)** | `E` o `R` | `M` o `P` / `Num 3` |
| **Pausa / Mando / Táctil** | `Esc` / Gamepad / Botón `PAD` | — |

---

## Los 6 Poderes Especiales

- **Turbo Relámpago**: `+48%` velocidad durante `2.6s` y robo automático del balón al rozar rivales.
- **Tiro de Fuego**: disparo llameante dirigido hacia la esquina abierta del arco que derriba defensores en su trayectoria y exige desvío al arquero.
- **Barrida Glacial**: estocada frontal con onda expansiva que congela rivales (`2.6s`), roba en corto alcance y suelta el balón al arquero.
- **Imán de Balón**: arrebata el balón cercano de rivales y atrae el balón suelto sin órbita directa hacia tus pies.
- **Onda de Choque**: empuja y aturde rivales cercanos lanzando el balón suelto hacia tus pies o hacia campo rival.
- **Meteoro Supremo**: disparo parabólico de altísima potencia que detona una onda dorada aturdidora al impactar el césped.

---

## Configuración de Supabase y Colyseus

1. **Supabase (`supabase/migrations/001_halfball_schema.sql`)**:
   ```bash
   pnpm run db:connect
   ```
   O mediante Supabase CLI:
   ```bash
   supabase login
   supabase link --project-ref <TU_PROJECT_REF>
   pnpm run db:push
   ```
2. **Colyseus (`server/`)**:
   - Local + LAN: `pnpm run dev:all` (cliente `:3000` + servidor Colyseus `:2567`).
   - Nube (Railway / Render / Fly.io): despliega `server/` (`pnpm install && pnpm start`) y define `VITE_COLYSEUS_URL=wss://tu-servidor`.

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
