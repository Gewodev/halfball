# Changelog

Todos los cambios relevantes de **HalfBall** se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

## [1.0.0] - 2026-12-03

### Added
- Estructura completa del repositorio `halfball` con entrada principal `index.html`.
- Gestión segura de API Firebase mediante `window.HALFBALL_FIREBASE_CONFIG`, `localStorage` y panel interactivo en `#online-screen`.
- Plantillas `.env.example`, `config/firebase.config.example.js`, reglas `firebase/database.rules.json` y script `scripts/generate-config.mjs`.
- Suite de validación (`scripts/validate.mjs`) y pruebas automatizadas (`tests/smoke.test.mjs`) con `node:test`.
- Documentación completa (`README.md`, `docs/API.md`, `docs/ARCHITECTURE.md`, `CONTRIBUTING.md`, `SECURITY.md`) y workflows CI/CD de GitHub Actions.

### Fixed
- Corregido el disparo de acciones (`kick`, `dash`, `slide`) para clientes invitados en partidas multijugador online.
- Corregido `buildMatchRoster()` y `getSquadStats()` para asignar correctamente hasta 4 slots humanos online (`0..3`) y escalar el estadio automáticamente.
- Sincronizado el estado `finished` / `playing` en Firebase al finalizar o reiniciar un partido online.
