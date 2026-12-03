# Guía de Contribución a HalfBall

¡Gracias por contribuir a **HalfBall**! Sigue este flujo para mantener el repositorio limpio, estable y libre de errores.

## Estrategia de Ramificaciones (Git Flow)

- `main`: rama estable lista para producción y despliegue en GitHub Pages. No hagas commits directos sobre `main`.
- `develop`: rama de integración continua donde convergen las nuevas funcionalidades antes de pasar a `main`.
- `feature/<nombre>`: nuevas funcionalidades (ej. `feature/touch-controls`, `feature/tournament-mode`).
- `fix/<nombre>`: corrección de errores (ej. `fix/gk-corner-stuck`).
- `docs/<nombre>`: mejoras de documentación y guías.

## Flujo de Trabajo

1. Haz un fork o crea tu rama desde `develop`:
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/mi-mejora
   ```
2. Realiza cambios pequeños, enfocados y mantén compatibilidad con ejecución sin bundler.
3. Nunca incluyas claves reales en `.env`, `config/firebase.config.js` ni en `index.html`.
4. Ejecuta las validaciones locales antes de subir cambios:
   ```bash
   pnpm run check
   ```
5. Abre un Pull Request apuntando a `develop` usando la plantilla oficial.
