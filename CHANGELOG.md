# Changelog

Todos los cambios relevantes de **HalfBall** se documentan siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

## [3.1.0] - 2026-12-04

### Added
- **Acelerador WebRTC P2P UDP (`src/services/webrtcBridge.js`, `src/services/multiplayer.js`)**: canales DataChannel desordenados (`ordered: false, maxRetransmits: 0`) negociados automáticamente sobre Colyseus y Supabase Realtime para sincronizar inputs y snapshots a 60Hz sin bloqueo de cabeza de línea.
- **Modo Dedicado 2 Jugadores (Misma Laptop) (`src/ui/twoPlayerModal.js`, `src/ui/hubScreen.js`)**: duelo local con teclado dividido (`WASD` + `Espacio/F` vs `↑↓←→` + `Enter/K`), selector individual de poderes para J1/J2, presets `1v1`, `Co-Op vs IA`, `3v3`, `5v5` y doble barra de poder simultánea en el HUD (`src/ui/hud.js`).

### Changed
- **Rediseño Pixel-Art Nítido y Sin Lag GPU**: tipografía arcade `Press Start 2P` + `Silkscreen` + `Chakra Petch` legible en Inicio, Hub y Modales; eliminación de `backdrop-filter: blur` para evitar caídas de FPS en laptops.
- **Rework Completo de los 6 Poderes (`src/engine/simulation.js`)**: robo al contacto en `lightning_dash`, apuntado direccional + penetración y desvío ante arquero en `fire_shot`, lunge frontal en `frost_tackle`, robo magnético + tracción sin órbita en `ball_magnet`, recuperación de balón hacia el lanzador en `shockwave` y explosión dorada al impacto en tierra en `meteor_strike`.
- **Sincronización P2P/LAN Cero-Saltos**: ordenamiento estricto por secuencia `seq` de snapshots `v:2`, bit de aturdimiento `512`, predicción local con deadzone de reconciliación y ping RTT real sin sesgo de relojes.

## [3.0.0] - 2026-12-03

### Added
- **Cámara de Acción Cinematográfica (`src/engine/cinema.js`)**: zoom dinámico, cámara lenta selectiva y efecto *letterbox* en poderes especiales, disparos decisivos y goles, haciendo que los demás jugadores giren hacia la jugada.
- **Podio de Campeón y Cintillo Broadcast (`src/ui/hud.js`)**: resumen final del partido con ganador, trofeo/corona, MVP automático y estadísticas comparativas (`TIROS`, `PODERES`, `ROBOS`).
- **Transporte LAN Ultra-Fluido (`v:2`)**: snapshots compactos por tuplas (~88% menores), Web Worker en la pestaña host cuando pasa a segundo plano (`visibilitychange`), predicción local del jugador cliente, filtrado de auto-repetición de teclas (`e.repeat`) y medición de ping RTT LAN.
- **IA Táctica y Arquero Inteligente (`src/engine/ai.js`)**: detección de líneas de pase bloqueadas (`isPassLaneBlocked`), desplazamiento lateral del arquero para abrir ángulo al recibir presión y despeje alto abierto por banda (`lobClear`).

### Changed
- **UI Esports-Arcade Modernizada (`src/styles/tokens.css`, `src/styles/components.css`)**: tipografía `Chakra Petch` + `Outfit` con `image-rendering: pixelated` aplicado estrictamente a `<canvas>`, botones, tarjetas y HUD suavizados.

## [2.4.0] - 2026-12-03

### Changed
- Controles ergonómicos mejorados (`Espacio` patear instantáneo en `keydown`, `Shift` dash, `WASD` + `Flechas` duales para P1 en modo solo/online).
- Optimización de rendimiento con caché offscreen del estadio en `renderer.js`, caché DOM-diff en `hud.js` y presencia en vivo de equipos/miembros en salas.

## [2.3.0] - 2026-12-03

### Added
- Script `pnpm run db:connect` y soporte completo de cuentas con correo electrónico, verificación, medidor de seguridad de contraseña y recuperación de clave en `authScreen.js`.

## [2.2.0] - 2026-12-03

### Removed
- Eliminada la opción de Google OAuth temporal para priorizar flujo completo por correo electrónico y modo invitado con migración automática de progreso.

## [2.1.0] - 2026-12-03

### Added
- **Supabase completo (`supabase/migrations/001_halfball_schema.sql`)**: esquema PostgreSQL (`profiles`, `story_progress`, `redeemed_codes`, `match_history`, `active_servers`), trigger automático `handle_new_user` y políticas RLS.
- **Capa Multi-BD (`src/services/db/`)**: adaptadores intercambiables `SupabaseDatabaseAdapter` y `LocalDatabaseAdapter` con selector en vivo y fallback automático sin errores.
- **Servidor Autoritativo Colyseus (`server/`)**: sala `HalfBallRoom` con soporte real hasta **20 jugadores (`10v10` + GK = `11v11`)**, ping/pong en vivo, migración automática de host y endpoint `/api/lan-info` con IP Wi-Fi lista para compartir.
- **Asistente LAN amigable**: cualquier usuario puede jugar en LAN sin configuraciones técnicas mediante `LAN INSTANTÁNEO` (`BroadcastChannel`) o copiando el link automático generado por `pnpm run dev:all`.
- **Workspace `pnpm` unificado**: `pnpm-workspace.yaml` configurando cliente + servidor sin dependencias nativas problemáticas.

### Removed
- Eliminada por completo la integración y scripts de Firebase.

## [2.0.0] - 2026-12-03

### Added
- Interfaz RPG pixel-art a pantalla completa (`100vw × 100vh`) con Vite + ES Modules, Hub estilo wireframe personalizado, Modo Historia 6 Fases, Poderes, Sobres, Vestuario, Zapatos y soporte hasta 10v10.
