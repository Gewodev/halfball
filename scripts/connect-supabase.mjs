import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const PROJECT_REF = 'fceuhmmcbuityzxuwipr';
const SUPABASE_URL = 'https://fceuhmmcbuityzxuwipr.supabase.co';
const GITHUB_REPO = 'Gewodev/halfball';
const checkOnly = process.argv.includes('--check');

function getCliFlag(name) {
  const idx = process.argv.indexOf(name);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1].trim();
  const prefix = `${name}=`;
  const eqArg = process.argv.find(a => a.startsWith(prefix));
  return eqArg ? eqArg.slice(prefix.length).trim() : '';
}

function runSupabase(args, extraEnv = null) {
  const env = extraEnv || { ...process.env };
  try {
    const out = execFileSync('supabase', args, {
      cwd: rootDir,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32'
    });
    return { ok: true, stdout: out || '', envUsed: env };
  } catch (err) {
    const stdout = err.stdout ? String(err.stdout) : '';
    const stderr = err.stderr ? String(err.stderr) : '';
    const combined = `${stdout}\n${stderr}\n${err.message || ''}`;
    if (!extraEnv && env.SUPABASE_ACCESS_TOKEN && /Invalid access token|Unauthorized|401/i.test(combined)) {
      const cleanEnv = { ...process.env };
      delete cleanEnv.SUPABASE_ACCESS_TOKEN;
      return runSupabase(args, cleanEnv);
    }
    return { ok: false, error: combined.trim(), envUsed: env };
  }
}

function runGh(args) {
  try {
    const out = execFileSync('gh', args, {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32'
    });
    return { ok: true, stdout: out || '' };
  } catch (err) {
    return { ok: false, error: String(err.stderr || err.message || '') };
  }
}

function maskKey(key) {
  if (!key || key.length < 12) return '***';
  return `${key.slice(0, 6)}...${key.slice(-6)}`;
}

function printAuthHelp() {
  console.log('\n[HalfBall] Supabase CLI aún no tiene una sesión válida autorizada.');
  console.log(`Proyecto objetivo: ${PROJECT_REF} (${SUPABASE_URL})\n`);
  console.log('Para completar la conexión real, aplicar SQL y publicar GitHub Pages con Supabase:');
  console.log('  Opción A (CLI recomendada):');
  console.log('    1. Ejecuta: supabase login');
  console.log('    2. Ejecuta: pnpm run db:connect');
  console.log('    (O define un token personal válido: SUPABASE_ACCESS_TOKEN=sbp_<tu_token>)\n');
  console.log('  Opción B (MCP aislado en Antigravity):');
  console.log('    1. Reinicia Antigravity para cargar el servidor MCP "supabase-halfball".');
  console.log('    2. En Settings / MCP Servers pulsa Authenticate en "supabase-halfball".\n');
}

function writeLocalConfigFiles(anonKey) {
  const envPath = path.join(rootDir, '.env');
  const envContent = [
    '# Generado localmente por pnpm run db:connect (gitignored)',
    `VITE_SUPABASE_URL=${SUPABASE_URL}`,
    `VITE_SUPABASE_ANON_KEY=${anonKey}`,
    'VITE_COLYSEUS_URL=ws://localhost:2567',
    'VITE_DB_PROVIDER=auto',
    ''
  ].join('\n');
  fs.writeFileSync(envPath, envContent, 'utf8');

  const runtimeCfgPath = path.join(rootDir, 'config', 'runtime.config.js');
  const runtimeCfgContent = `// Generado localmente por pnpm run db:connect (gitignored)
window.HALFBALL_RUNTIME_CONFIG = {
  supabaseUrl: ${JSON.stringify(SUPABASE_URL)},
  supabaseAnonKey: ${JSON.stringify(anonKey)},
  colyseusUrl: "ws://localhost:2567",
  dbProvider: "auto"
};
`;
  fs.writeFileSync(runtimeCfgPath, runtimeCfgContent, 'utf8');
  console.log(`[HalfBall] .env y config/runtime.config.js actualizados (${maskKey(anonKey)}).`);
}

function syncGitHubPagesSecrets(anonKey) {
  const authRes = runGh(['auth', 'status']);
  if (!authRes.ok) {
    console.log('[HalfBall] gh CLI no autenticado; omitiendo sincronización automática de GitHub Pages secrets.');
    return;
  }
  const s1 = runGh(['secret', 'set', 'VITE_SUPABASE_URL', '--repo', GITHUB_REPO, '--body', SUPABASE_URL]);
  const s2 = runGh(['secret', 'set', 'VITE_SUPABASE_ANON_KEY', '--repo', GITHUB_REPO, '--body', anonKey]);
  if (s1.ok && s2.ok) {
    console.log('[HalfBall] Secrets VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY sincronizados en GitHub.');
    const wf = runGh(['workflow', 'run', 'pages.yml', '--repo', GITHUB_REPO]);
    if (wf.ok) {
      console.log('[HalfBall] Deploy automático de GitHub Pages disparado.');
    }
  } else {
    console.warn('[HalfBall] No se pudieron actualizar los secrets de GitHub:', s1.error || s2.error);
  }
}

function main() {
  const manualAnonKey = getCliFlag('--anon-key') || (process.env.HALFBALL_SUPABASE_ANON_KEY || '').trim();
  const res = runSupabase(['projects', 'api-keys', '--project-ref', PROJECT_REF, '--output', 'json']);

  if (!res.ok && !manualAnonKey) {
    printAuthHelp();
    if (checkOnly) {
      console.log('Estado --check: pendiente de autenticación Supabase (sin errores en script).');
      process.exit(0);
    }
    process.exit(1);
  }

  let anonKey = manualAnonKey;
  if (!anonKey && res.ok) {
    let keys = [];
    try {
      keys = JSON.parse(res.stdout);
    } catch {
      console.error('[HalfBall] Respuesta inesperada al leer api-keys de Supabase.');
      process.exit(1);
    }
    const anonEntry = Array.isArray(keys)
      ? (keys.find(k => k.name === 'anon') || keys.find(k => k.name === 'publishable'))
      : null;
    anonKey = anonEntry?.api_key || '';
  }

  if (!anonKey || anonKey.length < 20) {
    console.error('[HalfBall] No se encontró la Anon Key pública válida para', PROJECT_REF);
    process.exit(1);
  }

  if (checkOnly) {
    console.log(`[HalfBall] Sesión Supabase válida para ${PROJECT_REF}. Anon key lista (${maskKey(anonKey)}).`);
    process.exit(0);
  }

  writeLocalConfigFiles(anonKey);
  syncGitHubPagesSecrets(anonKey);

  if (res.ok) {
    const linkRes = runSupabase(['link', '--project-ref', PROJECT_REF], res.envUsed);
    if (!linkRes.ok) {
      console.warn('[HalfBall] Aviso en supabase link:', linkRes.error);
    } else {
      console.log(`[HalfBall] Proyecto enlazado: ${PROJECT_REF}`);
    }

    const pushRes = runSupabase(['db', 'push', '--yes'], res.envUsed);
    if (!pushRes.ok) {
      console.error('[HalfBall] Error aplicando migraciones SQL:', pushRes.error);
      process.exit(1);
    }
    console.log('[HalfBall] ¡Base de datos Supabase y migraciones aplicadas con éxito!');
  } else {
    console.log('[HalfBall] Config local/GitHub actualizada con --anon-key. Ejecuta `supabase login && pnpm run db:connect` para aplicar el SQL remoto.');
  }
}

main();
