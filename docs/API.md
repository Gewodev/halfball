# HalfBall — Referencia de APIs y Servicios

Este documento describe todas las APIs externas y del navegador utilizadas en **HalfBall**, su configuración segura, contratos de datos y manejo de errores.

---

## 1. Firebase Realtime Database & Anonymous Auth (Multijugador Online)

HalfBall utiliza el SDK **Firebase v13.4.0 (compat)** para salas multijugador por código (`rooms/{ROOM_CODE}`) y un navegador de servidores en vivo tipo LAN/Red (`publicRooms/{ROOM_CODE}`) bajo una arquitectura **Host-Authoritative** (el creador de la sala ejecuta la física y la IA a ~60 FPS, publica snapshots compactos a ~30 Hz y los clientes aplican interpolación suave a 60 FPS).

### 1.1 Resolución segura de credenciales

El cliente **nunca** incluye llaves privadas ni configuraciones de producción quemadas en el repositorio público. `resolveFirebaseConfig()` busca la configuración en el siguiente orden de prioridad:

1. `window.HALFBALL_FIREBASE_CONFIG` (inyectado desde `.env` mediante `pnpm run build` o `config/firebase.config.js`).
2. `localStorage.getItem('halfball_firebase_config')` (configurado en tiempo de ejecución desde el panel **FIREBASE API CONFIG** dentro de `ONLINE MULTIPLAYER`).
3. Sin credenciales → HalfBall opera en **modo offline** sin errores de red ni de consola.

Campos requeridos por `isValidFirebaseConfig(cfg)`:
- `apiKey` (string no vacío)
- `databaseURL` (URL de Realtime Database)
- `projectId` (ID del proyecto Firebase)
- Opcionales recomendados: `authDomain`, `storageBucket`, `messagingSenderId`, `appId`.

### 1.2 Estructura de datos en Realtime Database

```json
{
  "publicRooms": {
    "AB3K9P2M": {
      "hostUid": "firebase-anon-uid",
      "name": "HOST STADIUM",
      "hostName": "HOST",
      "status": "lobby",
      "playerCount": 2,
      "maxPlayers": 4,
      "modeLabel": "CLASSIC · GK ON",
      "updatedAt": 1700000005000
    }
  },
  "rooms": {
    "AB3K9P2M": {
      "hostUid": "firebase-anon-uid",
      "isPublic": true,
      "status": "lobby | playing | finished",
      "createdAt": 1700000000000,
      "updatedAt": 1700000005000,
      "config": {
        "modeIndex": 0,
        "targetScoreIndex": 1,
        "botDifficulty": "MEDIUM",
        "team1ColorIndex": 0,
        "team2ColorIndex": 1,
        "specialEffects": true,
        "withGoalkeeper": true,
        "team1Bots": 1,
        "team2Bots": 1
      },
      "players": {
        "0": { "uid": "uid-host", "name": "HOST", "team": "LEFT" },
        "1": { "uid": "uid-p2", "name": "PLAYER 2", "team": "RIGHT" }
      },
      "inputs": {
        "1": { "x": 1, "y": 0, "action": "kick", "actionSeq": 14 }
      },
      "snapshot": {
        "ts": 1700000005033,
        "screen": "PLAYING",
        "isBigPitch": false,
        "timeRemaining": 118.4,
        "scores": { "LEFT": 1, "RIGHT": 0 },
        "players": [],
        "ball": {}
      }
    }
  }
}
```

### 1.3 Monitoreo en Tiempo Real y Latencia

- **`.info/connected`**: detecta caídas y reconexiones en vivo mostrando `RECONNECTING...` o `LIVE · XXms` en el HUD (`#hud-net-badge`).
- **`.info/serverTimeOffset`**: calcula el desfase horario contra el servidor Firebase para medir latencia de sincronización sin escrituras adicionales.
- **Heartbeat del Host (cada 5 s)**: actualiza `updatedAt` en `rooms/{code}` y `publicRooms/{code}`, filtrando salas inactivas (>45 s) del explorador de servidores.

### 1.4 Reglas de Seguridad (`firebase/database.rules.json`)

- Lectura permitida solo a usuarios autenticados (`auth != null`, incluyendo `signInAnonymously()`).
- Creación y cierre de sala restringidos al `hostUid`.
- Escritura de `players/{slot}` permitida al dueño del UID o al host.
- Escritura de `inputs/{slot}` permitida exclusivamente al UID asignado a ese slot.
- Escritura de `snapshot` permitida únicamente al `hostUid`.
- Limpieza automática con `onDisconnect().remove()` al desconectarse el host o los clientes.

---

## 2. Web Audio API (`SoundEngine`)

Motor de audio 100% procedural sin archivos externos (`.mp3`/`.wav`).

- **Contexto**: `window.AudioContext || window.webkitAudioContext` con reactivación automática (`ctx.resume()`) en interacción del usuario.
- **Límite de voces**: `maxVoices = 12` para evitar saturación en goles y fuegos artificiales.
- **Métodos principales**:
  - `playTone(freqStart, freqEnd, duration, type, gainScale, delay)` — Osciladores `square`, `triangle`, `sawtooth`, `sine` con rampas exponenciales.
  - `playNoise(duration, filterFreq, gainScale, delay)` — Ruido blanco filtrado por `BiquadFilterNode` (`bandpass`) para público, barridas y explosiones.
  - Eventos semánticos: `uiClick()`, `kick()`, `gkSave()`, `bounce()`, `dash()`, `slide()`, `bump()`, `whistle(long)`, `goalCelebration()`, `fireworkLaunch()`, `fireworkBurst()`.

---

## 3. HTML5 Canvas 2D API

- Renderizado pixel-art a 60 FPS con `requestAnimationFrame` y `dt` acotado a `0.05s` para estabilidad física.
- Escalado dinámico del lienzo:
  - **Normal Pitch**: `960 × 600` (hasta 3 jugadores de campo por equipo).
  - **Big Pitch**: `1200 × 750` (cuando algún equipo tiene >3 jugadores de campo).

---

## 4. Web Storage, Clipboard y Keyboard Events APIs

- **LocalStorage**: clave `halfball_firebase_config` con parseo seguro (`try/catch`) para persistencia local de credenciales Firebase en el navegador.
- **Clipboard API**: `navigator.clipboard?.writeText(code)` con fallback visual en `#online-status`.
- **KeyboardEvent.code**: mapeo independiente de distribución de teclado (`KeyW`, `ArrowUp`, `ShiftRight`, etc.) con detección de conflictos entre P1 y P2.
