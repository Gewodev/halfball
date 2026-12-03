# Arquitectura Modular de HalfBall v2.1

HalfBall es un **pnpm workspace** compuesto por la aplicación web **Vite** (`src/`) y el servidor multijugador **Colyseus** (`server/`), respaldado por migraciones SQL de **Supabase** (`supabase/`).

## Mapa de Carpetas

| Carpeta / Archivo | Responsabilidad |
| :--- | :--- |
| `index.html`, `vite.config.js` | Shell HTML5 fullscreen y empaquetador Vite. |
| `src/main.js` | Bootstrap de `databaseManager`, auto-detección de transporte en `multiplayer`, vistas (`AUTH`, `HUB`, `MATCH`), teclado y loop 60 FPS. |
| `src/styles/` | `tokens.css` (paleta RPG pixel), `layout.css` (stage fullscreen + Hub 3 zonas) y `components.css` (paneles biselados, botones, inventario, HUD). |
| `src/data/` | `constants.js` (`NORMAL`, `BIG`, `MEGA 10v10`, física, controles), `cosmetics.js` (camisetas, botines, piel, cabello, estadios), `powers.js` (6 poderes, sobres y canjes) y `story.js` (6 fases). |
| `src/engine/` | `entities.js`, `particles.js`, `formations.js` (1v1–10v10 + GK), `ai.js`, `simulation.js` (`GameEngine`) y `renderer.js` (estadio fullscreen, personaje grande y fondo animado). |
| `src/services/db/` | `config.js`, `localAdapter.js`, `supabaseAdapter.js` e `index.js` (`databaseManager` Multi-DB). |
| `src/services/` | `sound.js` (Web Audio), `lanChannel.js` (`BroadcastChannel`), `profileStore.js` y `multiplayer.js` (Colyseus / Supabase Realtime / LAN). |
| `src/ui/` | `icons.js`, `toast.js`, `authScreen.js`, `hubScreen.js`, `lockerModal.js`, `powersModal.js`, `storyModal.js`, `localModal.js`, `onlineModal.js`, `settingsModal.js` y `hud.js`. |
| `server/src/` | `index.mjs` (Express + Colyseus + `/api/lan-info` + `/api/rooms`) y `rooms/HalfBallRoom.mjs` (sala 20 slots). |
| `supabase/` | `config.toml` y `migrations/001_halfball_schema.sql` (tablas PostgreSQL, trigger de usuario y políticas RLS). |
