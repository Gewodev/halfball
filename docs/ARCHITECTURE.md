# Arquitectura Técnica de HalfBall

HalfBall nació como un juego arcade autónomo de archivo único (`index.html`) y mantiene compatibilidad total de ejecución directa sin bundler, organizado internamente en 3 capas (CSS, UI HTML5 y Motor JS de 14 módulos).

---

## 1. Capas de `index.html`

| Capa | Líneas aprox. | Responsabilidad |
| :--- | :---: | :--- |
| **Estilos CSS Arcade** | `7 – 1008` | Variables de paleta retro, etapa 16:10 responsiva, overlay de scanlines CRT, HUD, menús, lobby online y modal de configuración. |
| **Estructura DOM & Overlays** | `1010 – 1365` | `<canvas id="gameCanvas">`, `#hud-bar`, `#goal-overlay`, `#kickoff-prompt`, `#title-screen`, `#online-screen`, `#settings-screen`, `#pause-screen`, `#gameover-screen`. |
| **SDKs Externos (CDN)** | `1367 – 1369` | Firebase App, Auth y Realtime Database v13.4.0 (`compat`). |
| **Motor de Juego (IIFE)** | `1370 – 5080` | 14 módulos encapsulados en `'use strict'` sin contaminación del scope global. |

---

## 2. Módulos del Motor JavaScript

1. **Dynamic Pitch Dimensions**: `PITCH_PRESETS.NORMAL` (`960x600`) y `PITCH_PRESETS.BIG` (`1200x750`) + constantes `PHYSICS`, `BOT_DIFFICULTIES` (`EASY`, `MEDIUM`, `HARD`), `TEAM_PALETTE` (8 equipos) y `GAME_MODES` (`CLASSIC`, `BLITZ`, `FIRST_TO_X`, `GOLDEN_GOAL`).
2. **Procedural Web Audio Engine**: clase `SoundEngine` con síntesis de efectos y fanfarria de gol.
3. **Game Configuration & State**: objetos `config` (equipos, bots `0–5`, arquero, controles, efectos) y `state` (pantalla actual, marcador, entidades, partículas).
4. **Online Multiplayer (Firebase RTDB)**: resolución dinámica de credenciales, autenticación anónima, creación/unión de salas de 8 caracteres, sincronización de inputs y snapshots.
5. **Entity Classes**: clases `Player` (humano, bot de campo o arquero) y `Ball` (posición 2.5D con altura `z`/`vz`, dueño y asistencia de pase).
6. **IA del Arquero (`GK`) y Bots de Campo**:
   - `5A`: posicionamiento en arco, lectura de trayectoria, estiradas (`gkDiveSpeed`) y despeje/pase rápido.
   - `5B`: roles tácticos (`DEF`, `MID`, `FWD`), cobertura defensiva, regate, pase inteligente y remate según dificultad.
7. **Squad Builder & Formation Calculator**: `buildMatchRoster()` y `assignFormationSpawns()` para formaciones de `1v1` hasta `6v6` + arqueros dedicados.
8. **Particle, Confetti & Fireworks Systems**: partículas de pasto/dash, confeti multicolor y cohetes pirotécnicos ("bombardas") en goles.
9. **Match Lifecycle & Rules Engine**: inicio de partido, detección de goles, condiciones de victoria y reinicio desde saque inicial (`KICKOFF`).
10. **Physics, Collisions & Soccer Mechanics**: aceleración, fricción, pase inteligente (`findBestPassTeammate`), robo limpio (`poke`), regate con dash (`performDribbleRegateSteal`), barrida (`slide`), rebote en postes y red.
11. **Procedural Pixel-Art Canvas Renderer**: dibujo del estadio, líneas, arcos con animación de red, sombras, jugadores con animación de carrera/patada/barrida, balón giratorio y efectos.
12. **UI Synchronization & Handlers**: sincronización bidireccional entre `config` y el menú principal / HUD.
13. **Settings Modal**: constructor dinámico de tarjetas de controles para P1/P2, detección de colisión de teclas y presets rápidos (`1V1`, `3V3`, `4V4`, `6V6`).
14. **Main Loop & Input Wiring**: eventos de teclado, botones de interfaz y bucle `requestAnimationFrame`.
