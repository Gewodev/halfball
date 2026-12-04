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
import { isPassLaneBlocked, updateGoalkeeperAI } from '../src/engine/ai.js';
import { triggerCinema, updateCinema } from '../src/engine/cinema.js';
import { Ball, Player } from '../src/engine/entities.js';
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
import { WebRtcBridge } from '../src/services/webrtcBridge.js';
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

test('compact v2 snapshots fit cleanly under 1400 bytes and roundtrip game state', () => {
  const host = new GameEngine();
  host.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { p2Mode: 'OFF', team1Bots: 2, team2Bots: 2, withGoalkeeper: true }
  });
  host.state.scores.LEFT = 3;
  host.state.scores.RIGHT = 1;
  triggerCinema(host.state, host.pitch, {
    kind: 'shot',
    focusX: 620,
    focusY: 317,
    actor: host.state.players[0],
    title: 'REMATE LETAL',
    subtitle: 'AZUL'
  });

  const snap = host.serializeSnapshot(123456, true);
  const bytes = Buffer.byteLength(JSON.stringify(snap), 'utf8');
  assert.equal(snap.v, 2);
  assert.equal(snap.p.length, 7);
  assert.ok(Array.isArray(snap.b));
  assert.ok(bytes < 1400, `Expected compact v:2 7-player snapshot < 1400 bytes, got ${bytes}`);

  const client = new GameEngine();
  client.applySnapshot(snap, null, 0);
  assert.equal(client.state.players.length, 7);
  assert.equal(client.state.scores.LEFT, 3);
  assert.equal(client.state.scores.RIGHT, 1);
  assert.equal(client.state.cinema.active, true);
  assert.equal(client.state.cinema.title, 'REMATE LETAL');
});

test('isPassLaneBlocked and smart goalkeeper sidestep / wing lobClear avoid attackers', () => {
  const blockers = [{ x: 200, y: 300 }];
  assert.equal(isPassLaneBlocked(100, 300, 320, 300, blockers, 36), true);
  assert.equal(isPassLaneBlocked(100, 300, 320, 440, blockers, 36), false);

  const pitch = { ...PITCH_PRESETS.NORMAL };
  const gk = new Player(0, 'LEFT', null, true, { isGoalkeeper: true, role: 'GK' });
  gk.x = pitch.left + 26;
  gk.y = pitch.centerY;

  const mate = new Player(1, 'LEFT', null, true, { role: 'MID' });
  mate.x = pitch.left + 220;
  mate.y = pitch.centerY;

  const presser = new Player(2, 'RIGHT', null, true, { role: 'FWD' });
  presser.x = gk.x + 48;
  presser.y = gk.y + 4;

  const ball = new Ball(gk.x, gk.y);
  ball.owner = gk;
  gk.gkHoldTimer = 0.9;
  gk.kickCooldown = 0;

  const state = {
    players: [gk, mate, presser],
    ball,
    particles: []
  };

  let firedAction = null;
  updateGoalkeeperAI(gk, state, pitch, { botDifficulty: 'MEDIUM' }, 0.016, (_p, act) => {
    firedAction = act;
  });

  assert.ok(gk.aiMoveY !== 0, 'GK should sidestep vertically when an opponent presses closely');
  assert.equal(firedAction, 'kick');
  assert.equal(gk.lobClear, true, 'GK must set lobClear when direct pass lane is blocked');

  const engine = new GameEngine();
  engine.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { p2Mode: 'OFF', team1Bots: 1, team2Bots: 1, withGoalkeeper: true }
  });
  const engineGk = engine.state.players.find(p => p.team === 'LEFT' && p.isGoalkeeper);
  const engineMate = engine.state.players.find(p => p.team === 'LEFT' && !p.isGoalkeeper);
  const engineOpp = engine.state.players.find(p => p.team === 'RIGHT' && !p.isGoalkeeper);
  engineGk.x = engine.pitch.left + 24;
  engineGk.y = engine.pitch.centerY;
  engineMate.x = engineGk.x + 210;
  engineMate.y = engineGk.y;
  engineOpp.x = engineGk.x + 45;
  engineOpp.y = engineGk.y;
  engine.state.ball.owner = engineGk;
  engineGk.gkHoldTimer = 0.95;
  engineGk.kickCooldown = 0;

  engine.update(0.02, null);
  assert.equal(engine.state.ball.owner, null);
  assert.ok(engine.state.ball.vz >= 180, `Expected high clearance arc vz >= 180, got ${engine.state.ball.vz}`);
});

test('triggerCinema enforces cooldown, aims bystanders toward action, and scales time', () => {
  const pitch = { ...PITCH_PRESETS.NORMAL };
  const actor = new Player(0, 'LEFT', null, false);
  actor.x = 580;
  actor.y = 240;

  const bystander = new Player(1, 'RIGHT', null, true);
  bystander.x = 280;
  bystander.y = 340;
  bystander.facingX = -1;
  bystander.facingY = 0;

  const state = {
    players: [actor, bystander],
    cinema: null
  };

  const first = triggerCinema(state, pitch, {
    kind: 'power',
    actor,
    focusX: 580,
    focusY: 240,
    zoom: 1.25,
    slowMo: 0.35,
    duration: 0.6,
    title: 'IMPACTO SOLAR'
  });

  assert.equal(first, true);
  assert.equal(state.cinema.active, true);
  assert.ok(bystander.facingX > 0.7, 'Bystanders should rotate to face decisive plays');

  const secondBlocked = triggerCinema(state, pitch, {
    kind: 'shot',
    actor,
    focusX: 600,
    focusY: 260,
    title: 'OTRO TIRO'
  });
  assert.equal(secondBlocked, false, 'Non-forced cinema must respect cooldown');

  const scaledDt = updateCinema(state, pitch, 0.04);
  assert.ok(scaledDt > 0 && scaledDt < 0.02, `Expected slow-mo scaled dt < 0.02, got ${scaledDt}`);
});

test('WebRtcBridge runs safely in Node and v2 seq ordering discards stale snapshots + syncs stun', () => {
  const bridge = new WebRtcBridge();
  assert.equal(bridge.supported, false);
  assert.equal(bridge.sendToHost({ type: 'IN' }), false);
  assert.doesNotThrow(() => bridge.closeAll());

  const host = new GameEngine();
  host.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { p2Mode: 'OFF', team1Bots: 0, team2Bots: 1, withGoalkeeper: false }
  });
  host.state.scores.LEFT = 2;
  host.state.players[1].stunTimer = 0.5;
  const freshSnap = host.serializeSnapshot(1000, true);
  assert.ok(freshSnap.seq >= 1);

  const client = new GameEngine();
  client.applySnapshot(freshSnap, null, 0);
  assert.equal(client.state.scores.LEFT, 2);
  assert.ok(client.state.players[1].stunTimer > 0, 'Stun bit 512 must sync to clients');

  const staleSnap = { ...freshSnap, seq: freshSnap.seq - 1, sc: [99, 99] };
  client.applySnapshot(staleSnap, null, 0);
  assert.equal(client.state.scores.LEFT, 2, 'Out-of-order stale snapshot seq must be ignored');
});

test('reworked powers (lightning_dash, fire_shot, ball_magnet, shockwave, meteor_strike) work cleanly', () => {
  // 1. lightning_dash contact steal while active
  const eng1 = new GameEngine();
  eng1.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { p2Mode: 'RIGHT', team1Bots: 0, team2Bots: 0, withGoalkeeper: false, powersEnabled: true }
  });
  const [p1, p2] = eng1.state.players;
  p1.powerId = 'lightning_dash';
  p1.powerEnergy = 100;
  p2.x = p1.x + 18;
  p2.y = p1.y;
  eng1.state.ball.owner = p2;
  eng1.triggerAction(p1, 'power');
  eng1.update(0.02, null);
  assert.equal(eng1.state.ball.owner, p1, 'lightning_dash should steal ball on contact with rival carrier');

  // 2. fire_shot pierces rival outfielder instead of being caught cleanly
  const eng2 = new GameEngine();
  eng2.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { p2Mode: 'RIGHT', team1Bots: 0, team2Bots: 0, withGoalkeeper: false, powersEnabled: true }
  });
  const [fp1, fp2] = eng2.state.players;
  fp1.powerId = 'fire_shot';
  fp1.powerEnergy = 100;
  fp1.facingX = 1;
  fp1.facingY = 0;
  eng2.state.ball.owner = fp1;
  eng2.triggerAction(fp1, 'power');
  assert.ok(eng2.state.ball.fireTimer > 0);
  fp2.x = eng2.state.ball.x + 12;
  fp2.y = eng2.state.ball.y;
  fp2.pickupCooldown = 0;
  fp2.stunTimer = 0;
  eng2.update(0.016, null);
  assert.notEqual(eng2.state.ball.owner, fp2, 'fire_shot must knock rival outfielder aside rather than letting them catch it');

  // 3. ball_magnet rips ball from nearby rival carrier
  const eng3 = new GameEngine();
  eng3.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { p2Mode: 'RIGHT', team1Bots: 0, team2Bots: 0, withGoalkeeper: false, powersEnabled: true }
  });
  const [mp1, mp2] = eng3.state.players;
  mp1.powerId = 'ball_magnet';
  mp1.powerEnergy = 100;
  mp2.x = mp1.x + 65;
  mp2.y = mp1.y;
  eng3.state.ball.x = mp2.x;
  eng3.state.ball.y = mp2.y;
  eng3.state.ball.owner = mp2;
  eng3.triggerAction(mp1, 'power');
  assert.equal(eng3.state.ball.owner, null, 'ball_magnet should rip ball loose from nearby rival');
  assert.ok(eng3.state.ball.vx < 0, 'ripped ball must pull back toward caster');

  // 4. shockwave pulls ball toward caster & stuns rival
  const eng4 = new GameEngine();
  eng4.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { p2Mode: 'RIGHT', team1Bots: 0, team2Bots: 0, withGoalkeeper: false, powersEnabled: true }
  });
  const [sp1, sp2] = eng4.state.players;
  sp1.powerId = 'shockwave';
  sp1.powerEnergy = 100;
  sp2.x = sp1.x + 70;
  sp2.y = sp1.y;
  eng4.state.ball.owner = sp2;
  eng4.triggerAction(sp1, 'power');
  assert.ok(sp2.stunTimer > 0);
  assert.equal(eng4.state.ball.owner, null);
  assert.ok(eng4.state.ball.vx < 0, 'shockwave must nudge carrier ball toward caster');

  // 5. meteor_strike explodes upon landing on turf
  const eng5 = new GameEngine();
  eng5.startMatch({
    modeKind: 'LOCAL',
    matchConfig: { p2Mode: 'RIGHT', team1Bots: 0, team2Bots: 0, withGoalkeeper: false, powersEnabled: true }
  });
  const [mtp1] = eng5.state.players;
  mtp1.powerId = 'meteor_strike';
  mtp1.powerEnergy = 100;
  eng5.state.ball.owner = mtp1;
  eng5.triggerAction(mtp1, 'power');
  assert.equal(eng5.state.ball.meteorExploded, false);
  eng5.state.ball.z = 2;
  eng5.state.ball.vz = -200;
  eng5.update(0.05, null);
  eng5.update(0.05, null);
  assert.equal(eng5.state.ball.meteorExploded, true, 'meteor_strike must detonate upon ground impact');
});

test('2P Same-Laptop mode assigns independent powers, labels, and WASD vs Arrow movement', () => {
  const engine = new GameEngine();
  engine.startMatch({
    modeKind: 'LOCAL',
    matchConfig: {
      p2Mode: 'RIGHT',
      p1PowerId: 'fire_shot',
      p2PowerId: 'frost_tackle',
      p2Label: 'JUG 2',
      team1Bots: 0,
      team2Bots: 0,
      withGoalkeeper: false
    }
  });

  const p1 = engine.state.players[0];
  const p2 = engine.state.players[1];
  assert.equal(p1.powerId, 'fire_shot');
  assert.equal(p2.powerId, 'frost_tackle');
  assert.equal(p2.label, 'JUG 2');

  const p1StartX = p1.x;
  const p2StartY = p2.y;
  engine.keysDown.add('KeyD');
  engine.keysDown.add('ArrowUp');
  engine.update(0.05, null);

  assert.ok(p1.x > p1StartX && p1.vx > 0, 'P1 must move right cleanly with WASD (KeyD)');
  assert.equal(p1.vy, 0, 'ArrowUp must NOT hijack P1 in 2P Same-Laptop mode');
  assert.ok(p2.y < p2StartY && p2.vy < 0, 'P2 must move up cleanly with ArrowUp');
});
