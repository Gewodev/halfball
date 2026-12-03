# Política de Seguridad

## Manejo de Credenciales y APIs

- **No subas secretos al repositorio**: archivos `.env` y `config/runtime.config.js` están excluidos en `.gitignore`.
- Las credenciales de Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) y Colyseus (`VITE_COLYSEUS_URL`) deben configurarse mediante `.env` en local, GitHub Secrets en CI/Pages, o mediante el panel integrado de conexión en la app (`localStorage`).
- Despliega siempre `supabase/migrations/001_halfball_schema.sql` para mantener activas las políticas Row Level Security (RLS) en PostgreSQL.

## Reporte de Vulnerabilidades

Si detectas una vulnerabilidad de seguridad o un problema en las políticas RLS o en el servidor Colyseus, abre un issue etiquetado como `security` evitando exponer claves o datos privados públicamente.
