import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function collectFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, exts, out);
    else if (exts.some(ext => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

function checkNoSecrets(content, filePath) {
  assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(content), `Hardcoded Google API key detected in ${filePath}`);
  assert(!/sbp_[0-9a-fA-F]{20,}/.test(content), `Hardcoded Supabase CLI token detected in ${filePath}`);
  assert(!/firebaseapp\.com|gstatic\.com\/firebasejs/i.test(content), `Legacy Firebase reference detected in ${filePath}`);
}

function validateShellAndModules() {
  const indexPath = path.join(rootDir, 'index.html');
  assert(fs.existsSync(indexPath), 'Missing index.html');
  const html = fs.readFileSync(indexPath, 'utf8');
  assert(html.includes('id="gameCanvas"'), 'Missing #gameCanvas in index.html');
  assert(html.includes('id="auth-screen"'), 'Missing #auth-screen in index.html');
  assert(html.includes('id="hub-screen"'), 'Missing #hub-screen in index.html');
  assert(html.includes('/src/main.js'), 'Missing /src/main.js module entry in index.html');
  checkNoSecrets(html, 'index.html');

  const srcFiles = collectFiles(path.join(rootDir, 'src'), ['.js', '.mjs']);
  const serverFiles = collectFiles(path.join(rootDir, 'server', 'src'), ['.js', '.mjs']);
  const allCodeFiles = [...srcFiles, ...serverFiles];
  assert(srcFiles.length >= 18, `Expected modular src/ files, found ${srcFiles.length}`);
  assert(serverFiles.length >= 2, `Expected Colyseus server files, found ${serverFiles.length}`);

  for (const file of allCodeFiles) {
    const content = fs.readFileSync(file, 'utf8');
    checkNoSecrets(content, path.relative(rootDir, file));
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }

  console.log(`OK: Verified index.html, ${srcFiles.length} client modules, and ${serverFiles.length} Colyseus server modules.`);
}

function validateJsonAndSqlFiles() {
  const jsonTargets = [
    'package.json',
    'server/package.json'
  ];
  for (const rel of jsonTargets) {
    const full = path.join(rootDir, rel);
    assert(fs.existsSync(full), `Missing ${rel}`);
    JSON.parse(fs.readFileSync(full, 'utf8'));
  }

  const sqlPath = path.join(rootDir, 'supabase', 'migrations', '001_halfball_schema.sql');
  assert(fs.existsSync(sqlPath), 'Missing supabase/migrations/001_halfball_schema.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert(sql.includes('create table if not exists public.profiles'), 'Missing public.profiles table in migration');
  assert(sql.includes('create table if not exists public.active_servers'), 'Missing public.active_servers table in migration');
  assert(sql.includes('enable row level security'), 'Missing RLS policy setup in migration');

  console.log('OK: Validated package manifests and Supabase SQL migration schema.');
}

function validateRepoAssets() {
  const requiredFiles = [
    'vite.config.js',
    'pnpm-workspace.yaml',
    'README.md',
    'LICENSE',
    '.gitignore',
    '.env.example',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CHANGELOG.md',
    'config/runtime.config.example.js',
    'supabase/config.toml',
    'docs/API.md',
    'docs/ARCHITECTURE.md',
    'assets/banner.svg'
  ];
  for (const rel of requiredFiles) {
    assert(fs.existsSync(path.join(rootDir, rel)), `Missing required project file: ${rel}`);
  }
  console.log(`OK: All ${requiredFiles.length} repository docs/config assets present.`);
}

try {
  validateShellAndModules();
  validateJsonAndSqlFiles();
  validateRepoAssets();
  console.log('ALL VALIDATIONS PASSED.');
} catch (err) {
  console.error('VALIDATION FAILED:', err.message);
  process.exit(1);
}
