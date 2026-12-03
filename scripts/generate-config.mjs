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

function buildFirebaseConfig(env) {
  return {
    apiKey: env.FIREBASE_API_KEY || '',
    authDomain: env.FIREBASE_AUTH_DOMAIN || '',
    databaseURL: env.FIREBASE_DATABASE_URL || '',
    projectId: env.FIREBASE_PROJECT_ID || '',
    storageBucket: env.FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID || '',
    appId: env.FIREBASE_APP_ID || ''
  };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const envFromFile = parseEnvFile(path.join(rootDir, '.env'));
  const mergedEnv = { ...envFromFile, ...process.env };
  const cfg = buildFirebaseConfig(mergedEnv);

  const hasValidKeys = Boolean(cfg.apiKey && cfg.databaseURL && cfg.projectId);
  const configDir = path.join(rootDir, 'config');
  fs.mkdirSync(configDir, { recursive: true });

  if (hasValidKeys) {
    const outJs = `// Auto-generated from environment variables. Do not commit.\nwindow.HALFBALL_FIREBASE_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`;
    fs.writeFileSync(path.join(configDir, 'firebase.config.js'), outJs, 'utf8');
    console.log('Generated config/firebase.config.js');
  } else {
    console.log('No complete .env Firebase credentials found; skipping config/firebase.config.js (offline mode remains active).');
  }

  if (args.has('--dist')) {
    const distDir = path.join(rootDir, 'dist');
    fs.mkdirSync(distDir, { recursive: true });
    let html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    if (hasValidKeys) {
      const injectScript = `<script>window.HALFBALL_FIREBASE_CONFIG = ${JSON.stringify(cfg)};</script>\n`;
      html = html.replace('  <script>\n    /**', `  ${injectScript}  <script>\n    /**`);
    }
    fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf8');
    console.log('Built dist/index.html');
  }
}

main();
