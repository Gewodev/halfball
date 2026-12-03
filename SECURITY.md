# Política de Seguridad

## Manejo de Credenciales y APIs

- **No subas secretos al repositorio**: archivos `.env` y `config/firebase.config.js` están excluidos en `.gitignore`.
- Las credenciales de Firebase para multijugador deben configurarse mediante `.env` en entornos locales/CI o mediante la interfaz de **Firebase API Config** (`localStorage`) en tiempo de ejecución.
- Despliega siempre `firebase/database.rules.json` en tu proyecto Firebase para restringir escrituras de sala por `auth.uid` y rol de `hostUid`.

## Reporte de Vulnerabilidades

Si detectas una vulnerabilidad de seguridad o una regla de base de datos insegura, abre un issue etiquetado como `security` o contacta directamente al mantenedor del repositorio evitando exponer datos sensibles públicamente.
