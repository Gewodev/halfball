# Changelog

Todos los cambios relevantes de **HalfBall** se documentan siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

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
