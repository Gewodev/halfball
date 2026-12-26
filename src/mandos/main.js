import { formatKeyCode } from '../data/constants.js';
import { pollGamepad } from '../engine/gamepad.js';
import { renderAuthBackdrop, renderGameFrame } from '../engine/renderer.js';
import { GameEngine } from '../engine/simulation.js';
import { mountHud } from '../ui/hud.js';
import { openLocalModal } from '../ui/localModal.js';
import { openTwoPlayerModal } from '../ui/twoPlayerModal.js';
import { mountPhones } from './phones.js';

const el = id => document.getElementById(id);
const canvas = el('gameCanvas');
const modal = el('modal-root');
const devices = el('devices');
let setup = null;
let padIndex = 0;

const engine = new GameEngine({
  onScreenChange: () => { hud.sync(); phones.sync(); },
  onHudTick: () => hud.sync(),
  onMatchEnd: summary => hud.showGameOverRewards(summary)
});
const hud = mountHud(el('hud-root'), engine, { touchPad: matchMedia('(pointer: coarse)').matches }, {
  onKickoff: () => engine.resumeFromKickoff(),
  onTriggerLocalAction: action => engine.triggerAction(engine.state.players[0], action),
  onRestart: () => start(engine.config),
  onExitToHub: () => {
    phones.close();
    engine.keysDown.clear();
    engine.setScreen('IDLE');
    el('home').classList.remove('hidden');
    el('manage').classList.add('hidden');
    el('dock').append(el('phones'));
  }
});
const phones = mountPhones(engine, menu);

function start(config) {
  engine.keysDown.clear();
  engine.localPadIndex = config.p2Mode === 'OFF' ? 0 : padIndex;
  el('home').classList.add('hidden');
  el('manage').classList.remove('hidden');
  devices.prepend(el('phones'));
  engine.startMatch({ matchConfig: config, profile: { username: 'JUG 1' } });
}

function configure(duo) {
  phones.cancel();
  const open = duo ? openTwoPlayerModal : openLocalModal;
  setup = duo ? 'p2' : 'loc';
  open(modal, duo ? engine.config : { ...engine.config, p2Mode: 'OFF' }, {
    onClose: () => { setup = null; phones.sync(); },
    onStartMatch: start
  });
  phones.sync();
}
el('solo').onclick = () => configure(false);
el('duo').onclick = () => configure(true);

el('manage').onclick = () => {
  if (engine.state.screen === 'PLAYING') engine.setScreen('PAUSED');
  devices.showModal();
  phones.sync();
};
devices.onclose = () => { phones.cancel(); phones.sync(); };

// Lista cerrada por pantalla. El móvil nunca suministra un selector ni una plaza.
function menu(index) {
  const click = (id, text) => [id, text, () => el(id).click()];
  if (devices.open) return { title: 'Revisa los mandos en la laptop', actions: [] };
  if (setup) {
    const duo = setup === 'p2';
    const presets = duo ? ['1V1', '1V1_GK', 'COOP', '3V3', '5V5'] : ['1V1', '3V3', '5V5', '7V7', '10V10'];
    const actions = presets.map(id => [
      id, id === 'COOP' ? 'Co-op vs IA' : id.replace('_GK', ' + ARQ'),
      () => modal.querySelector(`[data-${duo ? '2p-' : ''}preset="${id}"]`).click()
    ]);
    actions.push(click(setup + '-mode-btn', 'Regla'));
    if (duo) actions.push(click('p2-pwr' + (index + 1), 'Poder J' + (index + 1)));
    else actions.push(click('loc-gk-toggle', 'Arqueros'));
    actions.push(click(setup + '-cancel', 'Volver'), click(setup + '-start', 'Jugar'));
    return { title: duo ? 'Dos jugadores' : 'Partido local', actions };
  }
  switch (engine.state.screen) {
    case 'IDLE':
      return { title: 'Elige partido', actions: [click('solo', 'Partido local'), click('duo', '2 Jugadores')] };
    case 'PAUSED':
      return { title: 'Pausa', actions: [click('pause-resume', 'Reanudar'), click('pause-restart', 'Reiniciar'), click('pause-exit', 'Salir')] };
    case 'GAMEOVER':
      return { title: 'Fin del partido', actions: [click('go-play-again', 'Revancha'), click('go-back-hub', 'Salir')] };
    case 'KICKOFF':
      return { title: 'Saque inicial', actions: [click('hud-btn-kickoff', 'Sacar')] };
    case 'GOAL':
      return { title: '¡Gol!', actions: [] };
    default:
      return { title: 'PLAYING', actions: [] };
  }
}

function pause() {
  if (engine.state.screen === 'PLAYING') engine.setScreen('PAUSED');
  else if (engine.state.screen === 'PAUSED') engine.setScreen('PLAYING');
}

el('physical').onclick = () => {
  padIndex = 1 - padIndex;
  el('physical').textContent = 'Mando físico: J' + (padIndex + 1);
};
const names = { up: 'Arriba', down: 'Abajo', left: 'Izquierda', right: 'Derecha', kick: 'Tiro', dash: 'Regate', slide: 'Barrida', power: 'Poder' };
let binding = null;
for (const [key, name] of Object.entries(names)) {
  const row = document.createElement('div');
  const title = document.createElement('span');
  title.textContent = name;
  row.append(title);
  engine.config.controls.forEach((controls, i) => {
    const btn = document.createElement('button');
    btn.className = 'px-btn px-btn-sm px-btn-slate';
    const update = () => { btn.textContent = 'J' + (i + 1) + ' ' + formatKeyCode(controls[key]); };
    btn.onclick = () => {
      binding?.();
      btn.textContent = 'Pulsa tecla';
      binding = code => {
        if (code && code !== 'Escape') controls[key] = code;
        binding = null;
        update();
      };
    };
    btn.onblur = () => binding?.();
    update();
    row.append(btn);
  });
  el('bindings').append(row);
}

window.addEventListener('keydown', e => {
  if (binding) {
    e.preventDefault();
    binding(e.code);
    return;
  }
  const screen = engine.state.screen;
  if (screen === 'IDLE' || devices.open || e.repeat) return;
  if (e.code === 'Escape') return pause();
  if (screen === 'KICKOFF' && ['Enter', 'Space'].includes(e.code)) return engine.resumeFromKickoff();
  if (screen !== 'PLAYING' || (e.code === 'Enter' && e.target.matches('button:focus-visible'))) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter'].includes(e.code)) e.preventDefault();
  if (engine.keysDown.has(e.code)) return;
  engine.keysDown.add(e.code);
  const aliases = engine.config.p2Mode === 'OFF'
    ? [['KeyJ', 'KeyK', 'KeyX', 'KeyL']]
    : [['KeyF', 'KeyG', 'KeyC', 'KeyR'], ['KeyK', 'KeyL', 'Period', 'KeyP']];
  aliases.forEach((codes, i) => {
    const player = engine.state.players[i];
    if (!player?.controls || player.isBot) return;
    const action = ['kick', 'dash', 'slide', 'power'].find((a, n) =>
      player.controls[a] === e.code || codes[n] === e.code || (i === 1 && e.code === 'Numpad' + n)
    );
    if (action) engine.triggerAction(player, action);
  });
});
window.addEventListener('keyup', e => engine.keysDown.delete(e.code));
window.addEventListener('blur', () => engine.keysDown.clear());

let last = 0;
function loop(ts) {
  if (engine.state.screen === 'IDLE') {
    renderAuthBackdrop(canvas, ts / 1000);
  } else {
    if (!devices.open) {
      pollGamepad(engine, null, { onKickoff: () => engine.resumeFromKickoff(), onTogglePause: pause });
      engine.update(Math.min(0.033, (ts - last) / 1000));
    }
    renderGameFrame(canvas, engine, ts / 1000);
  }
  last = ts;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
