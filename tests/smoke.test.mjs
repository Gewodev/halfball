import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOT_DIFFICULTIES,
  DEFAULT_CONTROLS,
  GAME_MODES,
  MAX_FIELD_PER_TEAM,
  MAX_ONLINE_SLOTS,
  PHYSICS,
  PITCH_PRESETS,
  formatKeyCode,
  pickPitchPreset
} from '../src/data/constants.js';
import { BOOTS_CATALOG, JERSEY_CATALOG, resolveOutfitVisuals } from '../src/data/cosmetics.js';
import { PACKS_CATALOG, POWERS_CATALOG, REDEEM_CODES } from '../src/data/powers.js';
import { STORY_PHASES } from '../src/data/story.js';
import { assignFormationSpawns, buildMatchRoster, getSquadStats } from '../src/engine/formations.js';
import { getConnectedGamepadName, pollGamepad } from '../src/engine/gamepad.js';
import { GameEngine } from '../src/engine/simulation.js';
import { DEFAULT_SUPABASE_URL, isValidSupabaseConfig } from '../src/services/db/config.js';
import { databaseManager } from '../src/services/db/index.js';
import {
  createDefaultProfile,
  evaluatePasswordStrength,
  validateEmail,
  validateUsername
} from '../src/services/db/localAdapter.js';
import { mergeGuestProgress } from '../src/services/profileStore.js';
import { parseInviteRoomCode } from '../src/ui/modalUtils.js';
import { HalfBallRoom } from '../server/src/rooms/HalfBallRoom.mjs';
import { createHalfBallServer } from '../server/src/index.mjs';

test('pitch presets scale smoothly from NORMAL (1-3) to BIG (4-6) and MEGA (7-10)', () => {
  assert.equal(pickPitchPreset(1).id, 'NORMAL');
  assert.equal(pickPitchPreset(3).id, 'NORMAL');
  assert.equal(pickPitchPreset(4).id, 'BIG');
  assert.equal(pickPitchPreset(6).id, 'BIG');
  assert.equal(pickPitchPreset(7).id, 'MEGA');
  assert.equal(pickPitchPreset(10).id, 'MEGA');
  assert.equal(MAX_FIELD_PER_TEAM, 10);
  assert.equal(MAX_ONLINE_SLOTS, 20);
  assert.equal(PITCH_PRESETS.MEGA.canvasW, 1520);
});

test('10v10 + Goalkeepers (22 entities) roster and formation spawn cleanly without NaN', () => {
  const cfg = {
    p1Team: 'LEFT',
    p2Mode: 'OFF',
    team1Bots: 9,
    team2Bots: 10,
    withGoalkeeper: true,
    team1ColorIndex: 0,
    team2ColorIndex: 1
  };
  const stats = getSquadStats(cfg);
  assert.equal(stats.leftFieldTotal, 10);
  assert.equal(stats.rightFieldTotal, 10);
  assert.equal(stats.pitchPreset.id, 'MEGA');

  const roster = buildMatchRoster(cfg, { username: 'TESTER' });
  assert.equal(roster.length, 22);
  assignFormationSpawns(roster, stats.pitchPreset);
  for (const p of roster) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(p.x >= stats.pitchPreset.left && p.x <= stats.pitchPreset.right);
    assert.ok(p.y >= stats.pitchPreset.top && p.y <= stats.pitchPreset.bottom);
  }
});

test('multiplayer roster supports up to 20 human slots cleanly', () => {
  const players = {};
  for (let i = 0; i < 20; i++) {
    players[String(i)] = { uid: 'u' + i, name: 'P' + (i + 1), team: i % 2 === 0 ? 'LEFT' : 'RIGHT' };
  }
  const mpState = { active: true, localSlot: 0, players };
  const roster = buildMatchRoster({ team1Bots: 5, team2Bots: 5, withGoalkeeper: true }, null, mpState);
  assert.equal(roster.length, 22);
  assert.equal(roster.filter(p => !p.isBot).length, 20);
});

test('story mode defines 6 progressive phases with bosses, rewards, and powers', () => {
  assert.equal(STORY_PHASES.length, 6);
  assert.equal(POWERS_CATALOG.length, 6);
  assert.ok(PACKS_CATALOG.length >= 3);
  assert.ok(Object.keys(REDEEM_CODES).includes('HALFBALL2026'));

  const phase6 = STORY_PHASES[5];
  const storyRoster = buildMatchRoster({ team1ColorIndex: 0 }, { username: 'HERO', equippedPowerId: 'meteor_strike' }, null, phase6);
  assert.ok(storyRoster.some(p => p.isBoss));
  assert.equal(GAME_MODES.length, 4);
  assert.equal(Object.keys(BOT_DIFFICULTIES).length, 3);
});

test('multi-DB layer validates Supabase configs and falls back safely to Local adapter', async () => {
  assert.equal(isValidSupabaseConfig(null), false);
  assert.equal(isValidSupabaseConfig({ supabaseUrl: 'http://insecure', supabaseAnonKey: 'short' }), false);
  assert.equal(isValidSupabaseConfig({ supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'a'.repeat(32) }), true);

  const initRes = await databaseManager.init({ supabaseUrl: '', supabaseAnonKey: '', dbProvider: 'auto' });
  assert.equal(initRes.ok, true);
  assert.equal(initRes.provider, 'local');

  const outfit = resolveOutfitVisuals({ jerseyId: 'golden_king', bootsId: 'golden_boot' });
  assert.equal(outfit.jersey.name, 'Oro Campeón');
  assert.equal(outfit.boots.name, 'Bota de Oro');
});

test('Colyseus HalfBallRoom and server factory load cleanly', () => {
  assert.equal(typeof HalfBallRoom, 'function');
  assert.equal(typeof createHalfBallServer, 'function');
});

test('auth validators enforce username, email, password strength, and project defaults', () => {
  assert.equal(validateUsername('A').valid, false);
  assert.equal(validateUsername('CRACK 99').valid, true);
  assert.equal(validateEmail('sin-arroba').valid, false);
  assert.equal(validateEmail('Jugador@Correo.com').clean, 'jugador@correo.com');

  assert.equal(evaluatePasswordStrength('abc12').valid, false);
  assert.equal(evaluatePasswordStrength('abcdefgh').valid, false);
  assert.equal(evaluatePasswordStrength('12345678').valid, false);

  const med = evaluatePasswordStrength('campeon2026');
  assert.equal(med.valid, true);
  assert.equal(med.level, 'medium');

  const strong = evaluatePasswordStrength('Campeon2026!');
  assert.equal(strong.valid, true);
  assert.equal(strong.level, 'strong');

  assert.equal(DEFAULT_SUPABASE_URL, 'https://fceuhmmcbuityzxuwipr.supabase.co');
  assert.equal(isValidSupabaseConfig({ supabaseUrl: DEFAULT_SUPABASE_URL, supabaseAnonKey: 'YOUR_SUPABASE_ANON_KEY' }), false);
});

test('hold-to-charge shot boosts power, auto-releases at cap, and gamepad polls safely in Node', () => {
  const engine = new GameEngine();
  engine.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { team1Bots: 0, team2Bots: 0, withGoalkeeper: false, powersEnabled: false }
  });

  const p1 = engine.state.players[0];
  p1.facingX = 1;
  p1.facingY = 0;
  engine.state.ball.owner = p1;

  engine.startKickCharge(p1);
  assert.equal(p1.kickCharging, true);
  for (let i = 0; i < 9; i++) {
    engine.update(0.05, null);
  }
  assert.equal(p1.kickCharging, true);
  assert.ok(p1.kickChargeTime >= 0.44);

  engine.releaseKickCharge(p1);
  assert.equal(p1.kickCharging, false);
  assert.equal(engine.state.ball.owner, null);
  const chargedSpeed = Math.hypot(engine.state.ball.vx, engine.state.ball.vy);
  assert.ok(chargedSpeed > PHYSICS.kickPower, `Expected charged speed (${chargedSpeed}) > base (${PHYSICS.kickPower})`);

  p1.kickCooldown = 0;
  p1.pickupCooldown = 0;
  engine.state.ball.owner = p1;
  engine.startKickCharge(p1);
  for (let i = 0; i < 16; i++) {
    engine.update(0.05, null);
  }
  assert.equal(p1.kickCharging, false);
  assert.equal(engine.state.ball.owner, null);

  assert.equal(getConnectedGamepadName(), null);
  assert.doesNotThrow(() => pollGamepad(engine, { active: false }, {}));
});

test('guest progress merges cleanly into registered profile and invite room parser validates codes', () => {
  const guest = createDefaultProfile({
    id: 'guest_local',
    username: 'INVITADO_PRO',
    authProvider: 'guest'
  });
  guest.coins = 520;
  guest.xp = 300;
  guest.wins = 3;
  guest.goalsScored = 9;
  guest.unlockedJerseys.push('golden_king');
  guest.unlockedPowers.push('fire_shot');
  guest.equippedPowerId = 'fire_shot';
  guest.story.highestUnlocked = 3;
  guest.story.stars = { '1': 3, '2': 2 };

  const target = createDefaultProfile({
    id: 'user_real',
    username: 'JUGADOR1',
    email: 'jugador1@correo.com',
    authProvider: 'supabase-email',
    emailVerified: true
  });

  const merged = mergeGuestProgress(target, guest);
  assert.equal(merged.authProvider, 'supabase-email');
  assert.equal(merged.coins, 520);
  assert.equal(merged.xp, 300);
  assert.equal(merged.level, 2);
  assert.equal(merged.wins, 3);
  assert.equal(merged.goalsScored, 9);
  assert.ok(merged.unlockedJerseys.includes('golden_king'));
  assert.ok(merged.unlockedPowers.includes('fire_shot'));
  assert.equal(merged.equippedPowerId, 'fire_shot');
  assert.equal(merged.story.highestUnlocked, 3);
  assert.equal(merged.story.stars['1'], 3);
  assert.equal(merged.story.stars['2'], 2);

  assert.equal(parseInviteRoomCode('?room=ab23cd45'), 'AB23CD45');
  assert.equal(parseInviteRoomCode('?foo=1&join=xy89zw23'), 'XY89ZW23');
  assert.equal(parseInviteRoomCode('?room=invalid'), null);
  assert.equal(parseInviteRoomCode('?room=1234567O'), null);
  assert.equal(parseInviteRoomCode(''), null);
});

test('ergonomic Space kick, dual Arrow+WASD 1P movement, and velocity interpolation run smoothly', () => {
  assert.equal(DEFAULT_CONTROLS[0].kick, 'Space');
  assert.equal(DEFAULT_CONTROLS[0].dash, 'ShiftLeft');
  assert.equal(formatKeyCode('Space'), 'ESPACIO');

  const engine = new GameEngine();
  engine.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { p2Mode: 'OFF', team1Bots: 0, team2Bots: 0, withGoalkeeper: false }
  });

  const p1 = engine.state.players[0];
  const startX = p1.x;
  engine.keysDown.add('ArrowRight');
  engine.update(0.05, null);
  assert.ok(p1.vx > 0 && p1.x > startX, 'ArrowRight must move P1 immediately in 1P mode');

  p1.netX = p1.x;
  p1.vx = 180;
  const beforeInterp = p1.x;
  engine.interpolate(0.03, null);
  assert.ok(p1.x > beforeInterp && p1.netX > beforeInterp, 'Client interpolation must extrapolate smoothly with velocity');
});
