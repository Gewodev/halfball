import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

test('index.html exposes HalfBall title and canvas dimensions', () => {
  assert.match(html, /<title>HalfBall — Pixel Football Arcade<\/title>/);
  assert.match(html, /<canvas id="gameCanvas" width="960" height="600"><\/canvas>/);
});

test('pitch presets include NORMAL (960x600) and BIG (1200x750)', () => {
  assert.match(html, /canvasW:\s*960[\s\S]*canvasH:\s*600/);
  assert.match(html, /canvasW:\s*1200[\s\S]*canvasH:\s*750/);
});

test('Firebase runtime config resolver avoids hardcoded credentials', () => {
  assert.doesNotMatch(html, /AIzaSy[0-9A-Za-z_-]{20,}/);
  assert.match(html, /function resolveFirebaseConfig\(\)/);
  assert.match(html, /function isValidFirebaseConfig\(cfg\)/);
  assert.match(html, /window\.HALFBALL_FIREBASE_CONFIG/);
});

test('all 4 game modes and 3 AI difficulty profiles are defined', () => {
  for (const mode of ['CLASSIC', 'BLITZ', 'FIRST_TO_X', 'GOLDEN_GOAL']) {
    assert.ok(html.includes(`id: '${mode}'`), `Missing game mode ${mode}`);
  }
  for (const diff of ['EASY', 'MEDIUM', 'HARD']) {
    assert.ok(html.includes(`${diff}: {`), `Missing bot difficulty ${diff}`);
  }
});

test('online multiplayer supports slots 0..3, public server browser, and interpolation', () => {
  assert.match(html, /online\.active && !online\.isHost/);
  assert.match(html, /onlineSendInput\(action\)/);
  assert.match(html, /s >= 0 && s <= 3/);
  assert.match(html, /publicRooms/);
  assert.match(html, /function interpolateOnlineEntities\(dt\)/);
  assert.match(html, /function swapOnlineTeam\(\)/);
  assert.match(html, /\.info\/connected/);
  assert.match(html, /\.info\/serverTimeOffset/);
});

test('pixel touch pad and keyboard input protection are present', () => {
  assert.match(html, /id="touch-controls"/);
  assert.match(html, /id="hud-pad-btn"/);
  assert.match(html, /activeTag === 'INPUT' \|\| activeTag === 'TEXTAREA'/);
});
