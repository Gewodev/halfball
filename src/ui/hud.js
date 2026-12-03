import { GAME_MODES, TEAM_PALETTE, formatKeyCode } from '../data/constants.js';
import { getConnectedGamepadName } from '../engine/gamepad.js';
import { getPowerById } from '../data/powers.js';
import { multiplayer } from '../services/multiplayer.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';

export function mountHud(container, engine, uiPrefs, callbacks) {
  container.innerHTML = `
    <!-- TOP FULL-WIDTH SCOREBOARD HUD -->
    <div id="match-hud" class="px-panel game-hud hidden">
      <div class="hud-side left">
        <div id="hud-l-swatch" class="hud-swatch"></div>
        <span id="hud-l-name" class="hud-team-label">AZUL</span>
        <span id="hud-l-score" class="hud-score-num">0</span>
      </div>

      <div class="hud-mid">
        <div id="hud-clock" class="hud-clock">02:00</div>
        <div class="hud-sub-tags">
          <span id="hud-mode-tag">CLÁSICO</span>
          <span id="hud-net-tag" class="px-badge px-badge-green hidden">LAN</span>
        </div>
      </div>

      <div class="hud-side right">
        <span id="hud-r-score" class="hud-score-num">0</span>
        <span id="hud-r-name" class="hud-team-label">ROJO</span>
        <div id="hud-r-swatch" class="hud-swatch"></div>
        <button id="hud-btn-pad" class="px-btn px-btn-sm px-btn-slate" type="button">PAD</button>
        <button id="hud-btn-sfx" class="px-btn px-btn-sm px-btn-slate" type="button">${icon('sound', 13, '#fff')}</button>
        <button id="hud-btn-pause" class="px-btn px-btn-sm px-btn-gold" type="button">PAUSA</button>
      </div>
    </div>

    <!-- BOTTOM EQUIPPED POWER BAR -->
    <div id="hud-power-dock" class="px-panel hud-power-dock hidden">
      <span id="hud-power-icon"></span>
      <div>
        <div style="font-size:10px;color:var(--frame-gold);margin-bottom:3px;">
          <span id="hud-power-name">PODER</span> · <span id="hud-power-pct">100%</span>
        </div>
        <div class="hud-power-bar">
          <div id="hud-power-fill" class="hud-power-fill ready" style="width:100%;"></div>
        </div>
      </div>
      <button id="hud-btn-use-power" class="px-btn px-btn-sm px-btn-purple" type="button">[E] USAR</button>
    </div>

    <!-- COMPACT IN-GAME CONTROLS HINT STRIP -->
    <div id="hud-controls-strip" class="px-panel hud-controls-strip hidden"></div>

    <!-- GOAL OVERLAY -->
    <div id="hud-goal-overlay" class="goal-banner-layer hidden">
      <div class="goal-text-big">¡GOOOOL!</div>
      <div id="hud-goal-sub" class="px-badge px-badge-gold" style="font-size:14px;padding:8px 18px;">¡GOL DE AZUL!</div>
    </div>

    <!-- KICKOFF OVERLAY -->
    <div id="hud-kickoff-overlay" class="kickoff-layer hidden">
      <button id="hud-btn-kickoff" class="px-btn px-btn-green px-btn-lg" type="button">SAQUE INICIAL (KICK OFF)</button>
      <div style="font-size:12px;color:#fff;text-shadow:2px 2px 0 #000;">Pulsa ESPACIO o haz clic para reanudar</div>
    </div>

    <!-- PAUSE OVERLAY -->
    <div id="hud-pause-overlay" class="modal-backdrop hidden">
      <div class="px-panel" style="width:360px;padding:20px;display:flex;flex-direction:column;gap:10px;text-align:center;">
        <div style="font-family:var(--font-display);font-size:16px;color:var(--frame-gold);margin-bottom:6px;">PARTIDO EN PAUSA</div>
        <button id="pause-resume" class="px-btn px-btn-green" type="button">REANUDAR</button>
        <button id="pause-restart" class="px-btn px-btn-gold" type="button">REINICIAR PARTIDO</button>
        <button id="pause-exit" class="px-btn px-btn-red" type="button">SALIR AL HUB</button>
      </div>
    </div>

    <!-- GAME OVER OVERLAY -->
    <div id="hud-gameover-overlay" class="modal-backdrop hidden">
      <div class="px-panel" style="width:min(460px,94vw);padding:22px;display:flex;flex-direction:column;gap:14px;text-align:center;">
        <div id="go-title" style="font-family:var(--font-display);font-size:18px;color:var(--frame-gold);">¡VICTORIA!</div>
        <div class="px-subcard" style="display:flex;align-items:center;justify-content:space-around;">
          <div>
            <div id="go-l-name" style="font-size:11px;">AZUL</div>
            <div id="go-l-score" style="font-family:var(--font-display);font-size:28px;color:var(--frame-gold);margin-top:4px;">0</div>
          </div>
          <span style="font-size:20px;">-</span>
          <div>
            <div id="go-r-name" style="font-size:11px;">ROJO</div>
            <div id="go-r-score" style="font-family:var(--font-display);font-size:28px;color:var(--frame-gold);margin-top:4px;">0</div>
          </div>
        </div>
        <div id="go-rewards-box" class="px-panel-parchment hidden" style="padding:10px;font-size:11px;font-weight:700;"></div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button id="go-next-story" class="px-btn px-btn-gold hidden" type="button">SIGUIENTE FASE HISTORIA</button>
          <button id="go-play-again" class="px-btn px-btn-green" type="button">JUGAR DE NUEVO</button>
          <button id="go-back-hub" class="px-btn px-btn-slate" type="button">VOLVER AL HUB</button>
        </div>
      </div>
    </div>

    <!-- VIRTUAL PIXEL TOUCH PAD -->
    <div id="hud-touch-pad" class="touch-pad-layer hidden">
      <div class="touch-dpad">
        <div></div><button class="touch-key" data-pad-dir="up" type="button">▲</button><div></div>
        <button class="touch-key" data-pad-dir="left" type="button">◀</button><div></div><button class="touch-key" data-pad-dir="right" type="button">▶</button>
        <div></div><button class="touch-key" data-pad-dir="down" type="button">▼</button><div></div>
      </div>
      <div class="touch-actions">
        <button class="touch-key" style="height:54px;" data-pad-act="power" type="button">PODER</button>
        <button class="touch-key" style="height:54px;background:var(--emerald);" data-pad-act="kick" type="button">PATEAR</button>
        <button class="touch-key" style="height:48px;background:var(--amber);color:#111;" data-pad-act="dash" type="button">DASH</button>
        <button class="touch-key" style="height:48px;background:var(--crimson);" data-pad-act="slide" type="button">BARRIDA</button>
      </div>
    </div>
  `;

  const el = (id) => container.querySelector('#' + id);

  const sync = () => {
    const scr = engine.state.screen;
    const inMatch = ['PLAYING', 'GOAL', 'KICKOFF', 'PAUSED', 'GAMEOVER'].includes(scr);

    el('match-hud').classList.toggle('hidden', !inMatch || scr === 'GAMEOVER');
    el('hud-goal-overlay').classList.toggle('hidden', scr !== 'GOAL');
    el('hud-kickoff-overlay').classList.toggle('hidden', scr !== 'KICKOFF');
    el('hud-pause-overlay').classList.toggle('hidden', scr !== 'PAUSED');
    el('hud-gameover-overlay').classList.toggle('hidden', scr !== 'GAMEOVER');

    const showPad = uiPrefs.touchPad && ['PLAYING', 'GOAL', 'KICKOFF'].includes(scr);
    el('hud-touch-pad').classList.toggle('hidden', !showPad);
    el('hud-btn-pad').textContent = uiPrefs.touchPad ? 'PAD: ON' : 'PAD: OFF';

    if (!inMatch) {
      el('hud-power-dock').classList.add('hidden');
      return;
    }

    const t1 = TEAM_PALETTE[engine.config.team1ColorIndex] || TEAM_PALETTE[0];
    const t2 = TEAM_PALETTE[engine.config.team2ColorIndex] || TEAM_PALETTE[1];
    el('hud-l-swatch').style.background = t1.primary;
    el('hud-r-swatch').style.background = t2.primary;
    el('hud-l-name').textContent = engine.storyPhase ? 'TU EQUIPO' : t1.name;
    el('hud-r-name').textContent = engine.storyPhase ? engine.storyPhase.bossName.toUpperCase() : t2.name;
    el('hud-l-score').textContent = engine.state.scores.LEFT;
    el('hud-r-score').textContent = engine.state.scores.RIGHT;

    const mode = GAME_MODES[engine.config.modeIndex] || GAME_MODES[0];
    if (engine.storyPhase || mode.duration > 0) {
      const total = Math.max(0, Math.ceil(engine.state.timeRemaining));
      const mm = String(Math.floor(total / 60)).padStart(2, '0');
      const ss = String(total % 60).padStart(2, '0');
      el('hud-clock').textContent = `${mm}:${ss}`;
    } else {
      el('hud-clock').textContent = mode.id === 'GOLDEN_GOAL' ? 'GOL ORO' : 'META';
    }

    el('hud-mode-tag').textContent = engine.storyPhase
      ? `${engine.storyPhase.code} · ${engine.storyPhase.title.toUpperCase()}`
      : `${mode.label} · ${engine.pitch.label}`;

    const netTag = el('hud-net-tag');
    if (multiplayer.active) {
      netTag.classList.remove('hidden');
      netTag.textContent = multiplayer.isHost
        ? `${multiplayer.transport.toUpperCase()} HOST · ${multiplayer.roomCode}`
        : `${multiplayer.transport.toUpperCase()} · ${Math.max(1, Math.round(multiplayer.latencyMs))}ms`;
    } else {
      netTag.classList.add('hidden');
    }

    el('hud-goal-sub').textContent = engine.state.goalText || '¡GOOOOL!';

    // Power Dock for local player
    const localPlayer = engine.state.players.find(p =>
      !p.isBot && (multiplayer.active ? p.onlineSlot === multiplayer.localSlot : p.index === 0)
    );
    const showPower = Boolean(engine.config.powersEnabled && localPlayer && ['PLAYING', 'KICKOFF', 'GOAL'].includes(scr));
    el('hud-power-dock').classList.toggle('hidden', !showPower);
    if (showPower) {
      const pwr = getPowerById(localPlayer.powerId);
      const pct = Math.round(localPlayer.powerEnergy || 0);
      el('hud-power-icon').innerHTML = icon(pwr.icon, 22, pwr.color);
      el('hud-power-name').textContent = pwr.short;
      el('hud-power-pct').textContent = `${pct}%`;
      el('hud-power-fill').style.width = `${pct}%`;
      el('hud-power-fill').classList.toggle('ready', pct >= 100);
      el('hud-btn-use-power').disabled = pct < 100;
    }

    const ctrlStrip = el('hud-controls-strip');
    const showStrip = scr === 'PLAYING' && !uiPrefs.touchPad;
    ctrlStrip.classList.toggle('hidden', !showStrip);
    if (showStrip) {
      const c = engine.config.controls[0] || {};
      const padName = getConnectedGamepadName();
      ctrlStrip.innerHTML = `
        <span><strong>${formatKeyCode(c.up)}/${formatKeyCode(c.left)}/${formatKeyCode(c.down)}/${formatKeyCode(c.right)}</strong> MOVER</span>
        <span><strong>${formatKeyCode(c.kick)}</strong> PASE / MANTENER TIRO</span>
        <span><strong>${formatKeyCode(c.dash)}</strong> DASH</span>
        <span><strong>${formatKeyCode(c.slide)}</strong> BARRIDA</span>
        <span><strong>${formatKeyCode(c.power)}</strong> PODER</span>
        ${padName ? `<span class="px-badge px-badge-green">${icon('gamepad', 11, '#111')} MANDO</span>` : ''}
      `;
    }
  };

  const showGameOverRewards = (summary, rewardInfo) => {
    const t1 = TEAM_PALETTE[engine.config.team1ColorIndex] || TEAM_PALETTE[0];
    const t2 = TEAM_PALETTE[engine.config.team2ColorIndex] || TEAM_PALETTE[1];
    el('go-l-name').textContent = engine.storyPhase ? 'TU EQUIPO' : t1.name;
    el('go-r-name').textContent = engine.storyPhase ? engine.storyPhase.bossName.toUpperCase() : t2.name;
    el('go-l-score').textContent = summary.scores.LEFT;
    el('go-r-score').textContent = summary.scores.RIGHT;
    el('go-title').textContent = summary.draw ? '¡EMPATE!' : (summary.won ? '¡VICTORIA!' : 'DERROTA');

    const box = el('go-rewards-box');
    const nextBtn = el('go-next-story');
    if (rewardInfo?.text) {
      box.classList.remove('hidden');
      box.textContent = rewardInfo.text;
    } else {
      box.classList.add('hidden');
    }
    nextBtn.classList.toggle('hidden', !rewardInfo?.nextPhase);
    sync();
  };

  // Wire HUD Buttons
  el('hud-btn-pause').addEventListener('click', () => {
    if (multiplayer.active && !multiplayer.isHost) return;
    sound.uiClick();
    engine.setScreen(engine.state.screen === 'PAUSED' ? 'PLAYING' : 'PAUSED');
  });
  el('hud-btn-sfx').addEventListener('click', () => {
    sound.muted = !sound.muted;
    if (!sound.muted) sound.uiClick();
    sync();
  });
  el('hud-btn-pad').addEventListener('click', () => {
    uiPrefs.touchPad = !uiPrefs.touchPad;
    sound.uiClick();
    sync();
  });
  el('hud-btn-kickoff').addEventListener('click', () => callbacks.onKickoff());
  el('hud-btn-use-power').addEventListener('click', () => callbacks.onTriggerLocalAction('power'));

  el('pause-resume').addEventListener('click', () => { sound.uiClick(); engine.setScreen('PLAYING'); });
  el('pause-restart').addEventListener('click', () => { sound.uiClick(); callbacks.onRestart(); });
  el('pause-exit').addEventListener('click', () => { sound.uiClick(); callbacks.onExitToHub(); });

  el('go-play-again').addEventListener('click', () => { sound.uiClick(); callbacks.onRestart(); });
  el('go-next-story').addEventListener('click', () => { sound.uiClick(); callbacks.onNextStory(); });
  el('go-back-hub').addEventListener('click', () => { sound.uiClick(); callbacks.onExitToHub(); });

  // Virtual Touch Pad wiring
  container.querySelectorAll('[data-pad-dir]').forEach(btn => {
    const dir = btn.dataset.padDir;
    const setDir = (pressed) => {
      const code = engine.config.controls[0]?.[dir];
      if (!code) return;
      if (pressed) engine.keysDown.add(code);
      else engine.keysDown.delete(code);
      btn.classList.toggle('active', pressed);
      if (multiplayer.active && !multiplayer.isHost) {
        multiplayer.sendInput(engine.config.controls[0], engine.keysDown);
      }
    };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); setDir(true); });
    btn.addEventListener('pointerup', (e) => { e.preventDefault(); setDir(false); });
    btn.addEventListener('pointercancel', () => setDir(false));
    btn.addEventListener('pointerleave', () => setDir(false));
  });

  container.querySelectorAll('[data-pad-act]').forEach(btn => {
    const act = btn.dataset.padAct;
    let held = false;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      held = true;
      btn.classList.add('active');
      if (act === 'kick') callbacks.onKickChargeStart?.();
      else callbacks.onTriggerLocalAction(act);
    });
    const clear = () => {
      btn.classList.remove('active');
      if (held && act === 'kick') {
        callbacks.onKickChargeRelease?.();
      }
      held = false;
    };
    btn.addEventListener('pointerup', clear);
    btn.addEventListener('pointercancel', clear);
    btn.addEventListener('pointerleave', clear);
  });

  return { sync, showGameOverRewards };
}
