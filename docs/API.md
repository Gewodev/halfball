# HalfBall v2.1 — Referencia de APIs, Multi-DB, Supabase y Colyseus

## 1. Capa Multi-Base de Datos (`src/services/db/`)

HalfBall abstrae toda la persistencia tras `databaseManager` (`src/services/db/index.js`), permitiendo alternar en tiempo real entre **Supabase (PostgreSQL + Auth + RLS)** y **LocalStorage** sin romper partidas ni pantallas:

- `src/services/db/config.js`: resuelve `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_COLYSEUS_URL` y `VITE_DB_PROVIDER` desde `.env`, `window.HALFBALL_RUNTIME_CONFIG` o `localStorage` (`halfball_runtime_config`).
- `src/services/db/supabaseAdapter.js`: implementa Auth (Email + Google OAuth), CRUD de `profiles`, `story_progress`, `redeemed_codes`, `match_history`, `active_servers` y `getLeaderboard`.
- `src/services/db/localAdapter.js`: implementa exactamente el mismo contrato de métodos en `localStorage` para juego 100% offline/invitado o fallback automático.

## 2. Esquema PostgreSQL en Supabase (`supabase/migrations/001_halfball_schema.sql`)

| Tabla | Propósito | Seguridad (RLS) |
| :--- | :--- | :--- |
| `public.profiles` | Usuario, monedas, XP, nivel, victorias, vestimenta (`jsonb`), camisetas/botines/poderes desbloqueados | Lectura pública para ranking; escritura restringida al dueño `auth.uid() = id` |
| `public.story_progress` | Estrellas (`1..3`) y mejor diferencia de goles por fase (`1..6`) | Solo dueño (`auth.uid() = user_id`) |
| `public.redeemed_codes` | Códigos promocionales canjeados por usuario | Solo dueño (`auth.uid() = user_id`) |
| `public.match_history` | Registro de partidos (`LOCAL`, `STORY`, `MULTIPLAYER`) hasta `10v10` | Solo dueño (`auth.uid() = user_id`) |
| `public.active_servers` | Directorio de salas públicas Colyseus / Supabase Realtime | Lectura pública (`is_public = true`); escritura restringida al host |

## 3. Servidor Autoritativo Colyseus (`server/`)

Construido con **`@colyseus/core` v0.18 + `@colyseus/ws-transport` + Express**:
- **Sala `HalfBallRoom`** (`server/src/rooms/HalfBallRoom.mjs`): soporta `maxClients = 20` (10 por equipo + 2 GK), balanceo automático `LEFT`/`RIGHT`, migración automática de host si se desconecta, mensajería `input` / `snapshot` (30 Hz) / `swap_team` / `ping`-`pong`.
- **Endpoints REST**:
  - `GET /api/health` — Estado del servidor y capacidad máxima.
  - `GET /api/lan-info` — Detecta interfaces IPv4 locales (`os.networkInterfaces()`) y devuelve URLs listas para compartir en Wi-Fi (`http://<LAN_IP>:3000` y `ws://<LAN_IP>:2567`).
  - `GET /api/rooms` — Lista de salas públicas abiertas vía `matchMaker.query({ name: 'halfball' })`.

## 4. Cliente Multijugador Unificado (`src/services/multiplayer.js`)

Tres transportes intercambiables:
1. **`colyseus`**: WebSockets `@colyseus/sdk` para 10v10 competitivo en internet o Wi-Fi LAN.
2. **`supabase`**: canales `supabase.channel('halfball-room-' + code)` (Realtime Broadcast) + directorio en `public.active_servers`.
3. **`lan`**: `BroadcastChannel` (`src/services/lanChannel.js`) sin internet ni servidor para pruebas o partidas instantáneas entre pestañas del mismo dispositivo.
