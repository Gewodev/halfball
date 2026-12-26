import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../src/engine/simulation.js';
import { pollGamepad } from '../src/engine/gamepad.js';
import { applyPhone, clearPhone } from '../src/mandos/input.js';

function match(p2Mode = 'RIGHT', withGoalkeeper = false) {
  const engine = new GameEngine();
  engine.startMatch({ matchConfig: {
    p2Mode, withGoalkeeper, team1Bots: 0, team2Bots: 0,
    p1PowerId: 'lightning_dash', p2PowerId: 'fire_shot'
  } });
  const seats = [0, 1].map(index => ({ index, buttons: [] }));
  const send = (i, x, y, button, recovered) => {
    const buttons = Array(16).fill(0);
    if (button != null) buttons[button] = 1;
    applyPhone(engine, seats[i], { buttons }, [x, y], recovered);
  };
  const tick = n => { for (let i = 0; i < n; i++) engine.update(1 / 60); };
  return { engine, seats, send, tick, ...engine.state };
}

test('J2 en espera no controla un bot. J1 puede cargar, cancelar y rematar en diagonal', () => {
  const { engine, seats, players: [a, bot], ball, send, tick } = match('OFF', true);
  send(1, 1, 1, 1);
  assert.ok(bot.isBot && !bot.localStick && !bot.dashTimer);
  ball.owner = a;
  send(0, 1, -1, 0);
  tick(18);
  assert.ok(a.kickCharging);
  clearPhone(engine, seats[0]);
  assert.ok(!a.localStick && !a.kickCharging);
  assert.equal(ball.owner, a);
  send(0, 1, -1, 0);
  tick(27);
  send(0, 1, -1);
  assert.equal(ball.owner, null);
  assert.ok(ball.vx > 0 && ball.vy < 0 && Math.hypot(ball.vx, ball.vy) > 500);
});

test('pase corto al aliado y robo de un rival en rango', () => {
  const coop = match('LEFT');
  const [a, b] = coop.players;
  b.x = a.x + 110;
  b.y = a.y;
  coop.ball.owner = a;
  coop.send(0, 1, 0, 0);
  coop.tick(3);
  coop.send(0, 0, 0);
  assert.equal(coop.ball.passTarget, b);
  coop.tick(18);
  assert.equal(coop.ball.owner, b);

  const duel = match();
  const [attacker, defender] = duel.players;
  defender.x = attacker.x + 44;
  duel.ball.owner = attacker;
  duel.tick(2);
  duel.send(1, -1, 0, 0);
  assert.equal(duel.matchStats.stealsR, 1);
  assert.ok(attacker.stunTimer > 0);
  assert.equal(duel.ball.owner, null);
});

test('dos mandos: dirección y poderes por plaza, sin repetir flancos', () => {
  const { engine, players: [a, b], send, tick, matchStats } = match();
  send(0, 0, -1, 1);
  send(1, -1, 0, 2);
  assert.ok(a.vy < 0 && a.dashTimer > 0 && b.vx < 0 && b.slideTimer > 0);
  tick(50);
  send(0, 0, 0, 3);
  assert.ok(a.speedBoostTimer && b.powerEnergy === 100);
  send(1, 0, 0, 3);
  assert.ok(b.fireShotReady);
  a.powerEnergy = 100;
  send(0, 0, 0, 3);
  send(0, 0, 0);
  send(0, 0, 0, 3, true);
  assert.equal(matchStats.powersL, 1);
  assert.equal(matchStats.powersR, 1);
  send(1, 0, 0, 9);
  assert.equal(engine.state.screen, 'PAUSED');
});

test('mando físico y móvil en ambos sentidos, con prioridad del teclado reasignado', t => {
  const { engine, players: [a, b], send, tick } = match();
  const pad = { connected: true, axes: [0, -1], buttons: [{ pressed: true }] };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const pads = [pad];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads } });
  t.after(() => {
    pads.length = 0;
    pollGamepad(engine, null);
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else delete globalThis.navigator;
  });
  engine.localPadIndex = 1;
  pollGamepad(engine, null);
  send(0, 1, 0);
  tick(2);
  assert.ok(b.vy < 0 && b.kickCooldown > 0 && a.vx > 0 && !a.vy && !a.kickCooldown);
  a.controls.left = 'KeyT';
  engine.keysDown.add('KeyT');
  tick(6);
  assert.ok(a.vx < 0);

  pad.buttons[0].pressed = false;
  pollGamepad(engine, null);
  const next = match();
  pad.buttons[0].pressed = true;
  pollGamepad(next.engine, null);
  next.send(1, -1, 0);
  next.tick(2);
  const [first, second] = next.players;
  assert.ok(first.vy < 0 && first.kickCooldown > 0 && second.vx < 0 && !second.vy && !second.kickCooldown);
});
