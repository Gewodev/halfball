import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function parseEnvFile(envPath) {
  const vars = {};
  if (!fs.existsSync(envPath)) return vars;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  }
  return vars;
}

function main() {
  const envFromFile = parseEnvFile(path.join(rootDir, '.env'));
  const merged = { ...envFromFile, ...process.env };
  const cfg = {
    supabaseUrl: merged.VITE_SUPABASE_URL || '',
    supabaseAnonKey: merged.VITE_SUPABASE_ANON_KEY || '',
    colyseusUrl: merged.VITE_COLYSEUS_URL || 'ws://localhost:2567',
    dbProvider: merged.VITE_DB_PROVIDER || 'auto'
  };

  const configDir = path.join(rootDir, 'config');
  fs.mkdirSync(configDir, { recursive: true });
  if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
    const outJs = `// Auto-generated from .env. Do not commit.\nwindow.HALFBALL_RUNTIME_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`;
    fs.writeFileSync(path.join(configDir, 'runtime.config.js'), outJs, 'utf8');
    console.log('Generated config/runtime.config.js');
  } else {
    console.log('No complete .env Supabase credentials found; using runtime UI / Local + LAN fallback.');
  }
}

main();
