import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function validateHtmlAndJs() {
  const indexPath = path.join(rootDir, 'index.html');
  assert(fs.existsSync(indexPath), 'Missing index.html');
  const html = fs.readFileSync(indexPath, 'utf8');

  const scriptMatch = html.match(/<script>([\s\S]*)<\/script>/);
  assert(scriptMatch && scriptMatch[1], 'Missing inline <script> block in index.html');
  const js = scriptMatch[1];

  // 1. Validate JavaScript syntax
  new Function(js);

  // 2. Verify zero leaked Google/Firebase API keys in tracked files
  assert(!/AIzaSy[0-9A-Za-z_-]{20,}/.test(html), 'Hardcoded Google/Firebase API key detected in index.html');

  // 3. Verify all static/dynamic DOM IDs referenced via getElementById exist
  const htmlPart = html.split('<script')[0];
  const staticIds = new Set([...htmlPart.matchAll(/id=["']([^"']+)["']/g)].map(m => m[1]));
  const templateIds = new Set([...js.matchAll(/id=["']([a-zA-Z0-9_-]+)["']/g)].map(m => m[1]));
  const knownIds = new Set([...staticIds, ...templateIds]);
  const referencedIds = [...new Set([...js.matchAll(/getElementById\(["']([^"']+)["']\)/g)].map(m => m[1]))];
  const missingIds = referencedIds.filter(id => !knownIds.has(id));
  assert(missingIds.length === 0, `Missing DOM IDs referenced by JS: ${missingIds.join(', ')}`);

  console.log(`OK: index.html JS syntax valid (${js.length} chars) and ${referencedIds.length} DOM IDs verified.`);
}

function validateJsonFiles() {
  const jsonTargets = [
    'package.json',
    'firebase/database.rules.json'
  ];
  for (const rel of jsonTargets) {
    const full = path.join(rootDir, rel);
    assert(fs.existsSync(full), `Missing ${rel}`);
    JSON.parse(fs.readFileSync(full, 'utf8'));
  }
  console.log(`OK: Validated JSON files (${jsonTargets.join(', ')}).`);
}

function validateRepoAssets() {
  const requiredFiles = [
    'README.md',
    'LICENSE',
    '.gitignore',
    '.env.example',
    'CONTRIBUTING.md',
    'SECURITY.md',
    'CHANGELOG.md',
    'config/firebase.config.example.js',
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
  validateHtmlAndJs();
  validateJsonFiles();
  validateRepoAssets();
  console.log('ALL VALIDATIONS PASSED.');
} catch (err) {
  console.error('VALIDATION FAILED:', err.message);
  process.exit(1);
}
