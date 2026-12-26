// Distribución local opcional. No instala paquetes ni descarga el SDK.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const sdk = process.argv[2];
const revision = '35e3a4132e9a8eced61333e1b179463ba9e55c09';
const git = (...args) => execFileSync('git', ['-C', sdk, ...args]);
if (!sdk || git('rev-parse', 'HEAD').toString().trim() !== revision) {
  throw new Error('Uso: node scripts/build-mandos.mjs <ruta al SDK v0.40.5>');
}

const out = 'dist/mandos';
for (const file of [
  'LICENSE', 'mandos.html', 'src/mandos', 'src/styles', 'src/engine', 'src/data',
  'src/services/sound.js', 'src/ui/hud.js', 'src/ui/icons.js', 'src/ui/modalUtils.js',
  'src/ui/localModal.js', 'src/ui/twoPlayerModal.js'
]) {
  cpSync(file, out + '/' + file, { recursive: true });
}

// Leer los objetos de Git evita incluir modificaciones locales del SDK.
const files = git('ls-tree', '-r', '--name-only', revision, 'src', 'LICENSE.md');
for (const file of files.toString().trim().split('\n')) {
  if (!file.endsWith('.mjs') && file !== 'LICENSE.md') continue;
  const dest = out + '/sdk/' + file;
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, git('show', revision + ':' + file));
}
console.log('Listo: dist/mandos/mandos.html');
