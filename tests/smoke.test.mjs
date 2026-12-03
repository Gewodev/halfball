import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOT_DIFFICULTIES,
  GAME_MODES,
  MAX_FIELD_PER_TEAM,
  MAX_ONLINE_SLOTS,
  PITCH_PRESETS,
  pickPitchPreset
} from '../src/data/constants.js';
import { BOOTS_CATALOG, JERSEY_CATALOG, resolveOutfitVisuals } from '../src/data/cosmetics.js';
import { PACKS_CATALOG, POWERS_CATALOG, REDEEM_CODES } from '../src/data/powers.js';
import { STORY_PHASES } from '../src/data/story.js';
import { assignFormationSpawns, buildMatchRoster, getSquadStats } from '../src/engine/formations.js';
import { isValidSupabaseConfig } from '../src/services/db/config.js';
import { databaseManager } from '../src/services/db/index.js';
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
