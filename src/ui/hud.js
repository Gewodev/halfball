import { GAME_MODES, TEAM_PALETTE, formatKeyCode } from '../data/constants.js';
import { getPowerById } from '../data/powers.js';
import { getConnectedGamepadName } from '../engine/gamepad.js';
import { multiplayer } from '../services/multiplayer.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';

export function mountHud(container, engine, uiPrefs, callbacks) {
  container.innerHTML = `
    <!-- TOP FULL-WIDTH SCOREBOARD HUD -->
    <div id="match-hud" class="px-panel game-hud hidden">
      <div class="hud-side left">
        <div id="hud-l-swatch" class="hud-swatch"></div>
        <span id="hud-l-name" class="hud-team-label">AZUL (1)</span>
        <span id="hud-l-score" class="hud-score-num">0</span>
      </div>

      <div class="hud-mid">
        <div id="hud-clock" class="hud-clock">02:00</div>
        <div class="hud-sub-tags">
          <span id="hud-mode-tag">CLÁSICO</span>
          <span id="hud-roster-tag" class="px-badge px-badge-sky" style="padding:2px 6px;font-size:9px;">2 EN CANCHA</span>
          <span id="hud-net-tag" class="px-badge px-badge-green hidden" style="padding:2px 6px;font-size:9px;">LAN</span>
        </div>
      </div>

      <div class="hud-side right">
        <span id="hud-r-score" class="hud-score-num">0</span>
        <span id="hud-r-name" class="hud-team-label">(1) ROJO</span>
        <div id="hud-r-swatch" class="hud-swatch"></div>
        <button id="hud-btn-pad" class="px-btn px-btn-sm px-btn-slate" type="button">PAD</button>
        <button id="hud-btn-sfx" class="px-btn px-btn-sm px-btn-slate" type="button">${icon('sound', 13, '#fff')}</button>
        <button id="hud-btn-pause" class="px-btn px-btn-sm px-btn-gold" type="button">PAUSA</button>
      </div>
    </div>

    <!-- BOTTOM EQUIPPED POWER BAR (P1 / ONLINE) -->
    <div id="hud-power-dock" class="px-panel hud-power-dock hidden">
      <span id="hud-power-icon"></span>
      <div>
        <div style="font-family:var(--font-pixel);font-size:10px;color:var(--frame-gold);margin-bottom:3px;">
          <span id="hud-power-name">PODER</span> · <span id="hud-power-pct">100%</span>
        </div>
        <div class="hud-power-bar">
          <div id="hud-power-fill" class="hud-power-fill ready" style="width:100%;"></div>
        </div>
      </div>
      <button id="hud-btn-use-power" class="px-btn px-btn-sm px-btn-purple" type="button">[E] USAR</button>
    </div>

    <!-- PLAYER 2 POWER BAR (2P SAME LAPTOP MODE) -->
    <div id="hud-power-dock-p2" class="px-panel hud-power-dock-p2 hidden">
      <span id="hud-p2-power-icon"></span>
      <div>
        <div style="font-family:var(--font-pixel);font-size:10px;color:var(--sky-hi);margin-bottom:3px;">
          J2 <span id="hud-p2-power-name">PODER</span> · <span id="hud-p2-power-pct">100%</span>
        </div>
        <div class="hud-power-bar">
          <div id="hud-p2-power-fill" class="hud-power-fill ready" style="width:100%;"></div>
        </div>
      </div>
      <span id="hud-p2-power-tag" class="px-badge px-badge-purple">[M / P]</span>
    </div>

    <!-- COMPACT IN-GAME CONTROLS HINT STRIP -->
    <div id="hud-controls-strip" class="px-panel hud-controls-strip hidden"></div>

    <!-- ACTION-CINEMA BROADCAST BANNER -->
    <div id="hud-cinema-banner" class="cinema-banner hidden">
      <div id="cinema-accent-bar" class="cinema-accent-bar"></div>
      <div class="cinema-copy">
        <div id="cinema-kicker" class="cinema-kicker">MOMENTO DECISIVO</div>
        <div id="cinema-headline" class="cinema-headline">CÁMARA DE ACCIÓN</div>
        <div id="cinema-sub" class="cinema-sub"></div>
      </div>
    </div>

    <!-- GOAL OVERLAY -->
    <div id="hud-goal-overlay" class="goal-banner-layer hidden">
      <div class="goal-text-big">¡GOOOOL!</div>
      <div id="hud-goal-sub" class="px-badge px-badge-gold" style="font-size:14px;padding:8px 18px;">¡GOL DE AZUL!</div>
    </div>

    <!-- KICKOFF OVERLAY -->
    <div id="hud-kickoff-overlay" class="kickoff-layer hidden">
      <button id="hud-btn-kickoff" class="px-btn px-btn-green px-btn-lg" type="button">SAQUE INICIAL (KICK OFF)</button>
      <div style="font-size:12px;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,0.8);">Pulsa ESPACIO o haz clic para reanudar</div>
    </div>

    <!-- PAUSE OVERLAY -->
    <div id="hud-pause-overlay" class="modal-backdrop hidden">
      <div class="px-panel" style="width:360px;padding:22px;display:flex;flex-direction:column;gap:10px;text-align:center;">
        <div style="font-family:var(--font-display);font-size:18px;font-weight:700;color:var(--frame-gold);margin-bottom:4px;">PARTIDO EN PAUSA</div>
        <button id="pause-resume" class="px-btn px-btn-green" type="button">REANUDAR</button>
        <button id="pause-restart" class="px-btn px-btn-gold" type="button">REINICIAR PARTIDO</button>
        <button id="pause-exit" class="px-btn px-btn-red" type="button">SALIR AL HUB</button>
      </div>
    </div>

    <!-- CHAMPIONSHIP WINNER PODIUM OVERLAY -->
    <div id="hud-gameover-overlay" class="modal-backdrop hidden">
      <div class="px-panel winner-podium">
        <div id="go-crest" class="winner-crest-wrap">${icon('crown', 30, '#ffd166')}</div>
        <div id="go-title" class="winner-title">¡CAMPEÓN DEL ESTADIO!</div>
        <div id="go-subtitle" class="winner-subtitle">RESUMEN OFICIAL DEL ENCUENTRO</div>

        <div class="px-subcard winner-score-stage">
          <div class="winner-team-col">
            <span id="go-l-name" class="winner-team-name">AZUL</span>
            <span id="go-l-score" class="winner-team-score">0</span>
          </div>
          <span class="winner-vs-pill">FINAL</span>
          <div class="winner-team-col">
            <span id="go-r-name" class="winner-team-name">ROJO</span>
            <span id="go-r-score" class="winner-team-score">0</span>
          </div>
        </div>

        <div class="winner-mvp-row">
          <span id="go-mvp-badge" class="px-badge px-badge-gold">${icon('star', 13, '#ffe066')} MVP DEL PARTIDO: —</span>
        </div>

        <div class="winner-stats-grid">
          <div class="winner-stat-cell">
            <span class="winner-stat-label">TIROS</span>
            <span id="go-stat-shots" class="winner-stat-val">0 - 0</span>
          </div>
          <div class="winner-stat-cell">
            <span class="winner-stat-label">PODERES</span>
            <span id="go-stat-powers" class="winner-stat-val">0 - 0</span>
          </div>
          <div class="winner-stat-cell">
            <span class="winner-stat-label">ROBOS</span>
            <span id="go-stat-steals" class="winner-stat-val">0 - 0</span>
          </div>
        </div>

        <div id="go-rewards-box" class="px-panel-parchment hidden" style="padding:10px 12px;font-size:12px;font-weight:700;"></div>

        <div style="display:flex;flex-direction:column;gap:8px;margin-top:2px;">
          <button id="go-next-story" class="px-btn px-btn-gold px-btn-lg hidden" type="button">SIGUIENTE FASE</button>
          <button id="go-play-again" class="px-btn px-btn-green" type="button">REVANCHA</button>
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

  // Cache references & last rendered strings so 60Hz ticks perform ZERO DOM reflow/innerHTML thrashing
  const nodes = {
    hud: el('match-hud'),
    lSwatch: el('hud-l-swatch'),
    rSwatch: el('hud-r-swatch'),
    lName: el('hud-l-name'),
    rName: el('hud-r-name'),
    lScore: el('hud-l-score'),
    rScore: el('hud-r-score'),
    clock: el('hud-clock'),
    modeTag: el('hud-mode-tag'),
    rosterTag: el('hud-roster-tag'),
    netTag: el('hud-net-tag'),
    cinemaBanner: el('hud-cinema-banner'),
    cinemaAccentBar: el('cinema-accent-bar'),
    cinemaKicker: el('cinema-kicker'),
    cinemaHeadline: el('cinema-headline'),
    cinemaSub: el('cinema-sub'),
    goalOverlay: el('hud-goal-overlay'),
    goalSub: el('hud-goal-sub'),
    kickoffOverlay: el('hud-kickoff-overlay'),
    pauseOverlay: el('hud-pause-overlay'),
    gameoverOverlay: el('hud-gameover-overlay'),
    touchPadLayer: el('hud-touch-pad'),
    btnPad: el('hud-btn-pad'),
    powerDock: el('hud-power-dock'),
    powerIcon: el('hud-power-icon'),
    powerName: el('hud-power-name'),
    powerPct: el('hud-power-pct'),
    powerFill: el('hud-power-fill'),
    btnUsePower: el('hud-btn-use-power'),
    p2PowerDock: el('hud-power-dock-p2'),
    p2PowerIcon: el('hud-p2-power-icon'),
    p2PowerName: el('hud-p2-power-name'),
    p2PowerPct: el('hud-p2-power-pct'),
    p2PowerFill: el('hud-p2-power-fill'),
    p2PowerTag: el('hud-p2-power-tag'),
    ctrlStrip: el('hud-controls-strip')
  };

  const cache = {};
  const setText = (key, node, value) => {
    const str = String(value);
    if (cache[key] !== str) {
      cache[key] = str;
      node.textContent = str;
    }
  };
  const setToggle = (key, node, cls, active) => {
    const val = Boolean(active);
    if (cache[key] !== val) {
      cache[key] = val;
      node.classList.toggle(cls, val);
    }
  };

  const syncPowerDock = (slotKey, player, refs) => {
    const pwr = getPowerById(player.powerId);
    const pct = Math.round(player.powerEnergy || 0);
    const armed = Boolean(player.fireShotReady);
    const activeFx = (player.powerActiveTimer || 0) > 0 || (player.speedBoostTimer || 0) > 0 || (player.magnetTimer || 0) > 0;
    const statusText = armed ? '¡CARGADO!' : (activeFx ? 'ACTIVO' : `${pct}%`);
    const renderKey = `${pwr.id}|${pct}|${armed ? 1 : 0}|${activeFx ? 1 : 0}`;
    if (cache[`${slotKey}_id`] !== pwr.id) {
      cache[`${slotKey}_id`] = pwr.id;
      refs.iconEl.innerHTML = icon(pwr.icon, 22, pwr.color);
      refs.nameEl.textContent = pwr.short;
    }
    if (cache[slotKey] !== renderKey) {
      cache[slotKey] = renderKey;
      refs.pctEl.textContent = statusText;
      refs.fillEl.style.width = `${armed || activeFx ? 100 : pct}%`;
      refs.fillEl.classList.toggle('ready', pct >= 100 || armed || activeFx);
      if (refs.btnEl) refs.btnEl.disabled = pct < 100;
    }
  };

  const sync = () => {
    const scr = engine.state.screen;
    const inMatch = ['PLAYING', 'GOAL', 'KICKOFF', 'PAUSED', 'GAMEOVER'].includes(scr);

    setToggle('hudHide', nodes.hud, 'hidden', !inMatch || scr === 'GAMEOVER');
    setToggle('goalHide', nodes.goalOverlay, 'hidden', scr !== 'GOAL');
    setToggle('kickoffHide', nodes.kickoffOverlay, 'hidden', scr !== 'KICKOFF');
    setToggle('pauseHide', nodes.pauseOverlay, 'hidden', scr !== 'PAUSED');
    setToggle('goHide', nodes.gameoverOverlay, 'hidden', scr !== 'GAMEOVER');

    const showPad = Boolean(uiPrefs.touchPad && ['PLAYING', 'GOAL', 'KICKOFF'].includes(scr));
    setToggle('padHide', nodes.touchPadLayer, 'hidden', !showPad);
    setText('btnPad', nodes.btnPad, uiPrefs.touchPad ? 'PAD: ON' : 'PAD: OFF');

    if (!inMatch) {
      setToggle('pwrHide', nodes.powerDock, 'hidden', true);
      setToggle('pwr2Hide', nodes.p2PowerDock, 'hidden', true);
      setToggle('stripHide', nodes.ctrlStrip, 'hidden', true);
      setToggle('cinemaHide', nodes.cinemaBanner, 'hidden', true);
      return;
    }

    const cin = engine.state.cinema;
    const showCinema = Boolean(inMatch && scr !== 'GAMEOVER' && scr !== 'GOAL' && cin?.active && cin?.title);
    setToggle('cinemaHide', nodes.cinemaBanner, 'hidden', !showCinema);
    if (showCinema) {
      const cinemaKey = `${cin.seq || 0}|${cin.kind}|${cin.title}|${cin.subtitle}|${cin.accent}`;
      if (cache.cinemaKey !== cinemaKey) {
        cache.cinemaKey = cinemaKey;
        const kickerMap = {
          power: 'PODER ESPECIAL ACTIVO',
          shot: 'DISPARO DECISIVO',
          save: 'ATAJADA AL LÍMITE',
          goal: 'CÁMARA DE GOL'
        };
        nodes.cinemaKicker.textContent = kickerMap[cin.kind] || 'MOMENTO DECISIVO';
        nodes.cinemaHeadline.textContent = cin.title;
        nodes.cinemaSub.textContent = cin.subtitle || '';
        nodes.cinemaSub.classList.toggle('hidden', !cin.subtitle);
        nodes.cinemaAccentBar.style.background = cin.accent || 'var(--frame-gold)';
        nodes.cinemaAccentBar.style.boxShadow = `0 0 12px ${cin.accent || 'rgba(255, 209, 102, 0.7)'}`;
      }
    }

    const t1 = TEAM_PALETTE[engine.config.team1ColorIndex] || TEAM_PALETTE[0];
    const t2 = TEAM_PALETTE[engine.config.team2ColorIndex] || TEAM_PALETTE[1];
    if (cache.t1Bg !== t1.primary) {
      cache.t1Bg = t1.primary;
      nodes.lSwatch.style.background = t1.primary;
    }
    if (cache.t2Bg !== t2.primary) {
      cache.t2Bg = t2.primary;
      nodes.rSwatch.style.background = t2.primary;
    }

    let leftTotal = 0;
    let rightTotal = 0;
    let humansCount = 0;
    let botsCount = 0;
    for (const p of engine.state.players) {
      if (p.team === 'LEFT') leftTotal++;
      else rightTotal++;
      if (p.isBot) botsCount++;
      else humansCount++;
    }

    const lLabel = `${engine.storyPhase ? 'TU EQUIPO' : t1.name} (${leftTotal})`;
    const rLabel = `(${rightTotal}) ${engine.storyPhase ? engine.storyPhase.bossName.toUpperCase() : t2.name}`;
    setText('lName', nodes.lName, lLabel);
    setText('rName', nodes.rName, rLabel);
    setText('lScore', nodes.lScore, engine.state.scores.LEFT);
    setText('rScore', nodes.rScore, engine.state.scores.RIGHT);

    const mode = GAME_MODES[engine.config.modeIndex] || GAME_MODES[0];
    let clockStr;
    if (engine.storyPhase || mode.duration > 0) {
      const total = Math.max(0, Math.ceil(engine.state.timeRemaining));
      const mm = String(Math.floor(total / 60)).padStart(2, '0');
      const ss = String(total % 60).padStart(2, '0');
      clockStr = `${mm}:${ss}`;
    } else {
      clockStr = mode.id === 'GOLDEN_GOAL' ? 'GOL ORO' : 'META';
    }
    setText('clock', nodes.clock, clockStr);

    const modeStr = engine.storyPhase
      ? `${engine.storyPhase.code} · ${engine.storyPhase.title.toUpperCase()}`
      : `${mode.label}`;
    setText('modeTag', nodes.modeTag, modeStr);

    const totalPlayers = leftTotal + rightTotal;
    const rosterSummary = humansCount > 1
      ? `${totalPlayers} EN CANCHA (${humansCount} JUG · ${botsCount} BOT)`
      : `${totalPlayers} EN CANCHA (${leftTotal}v${rightTotal})`;
    setText('rosterTag', nodes.rosterTag, rosterSummary);

    setToggle('netHide', nodes.netTag, 'hidden', !multiplayer.active);
    if (multiplayer.active) {
      const linkBadge = multiplayer.getLinkBadgeLabel();
      const pingBucket = Math.max(1, Math.round(multiplayer.latencyMs || 1));
      const netStr = multiplayer.isHost
        ? `${linkBadge} HOST · ${multiplayer.roomCode}`
        : `${linkBadge} · ${pingBucket}ms`;
      setText('netTag', nodes.netTag, netStr);
    }

    setText('goalSub', nodes.goalSub, engine.state.goalText || '¡GOOOOL!');

    const localPlayer = engine.state.players.find(p =>
      !p.isBot && (multiplayer.active ? p.onlineSlot === multiplayer.localSlot : p.index === 0)
    );
    const p2Player = (!multiplayer.active && engine.config.p2Mode !== 'OFF')
      ? engine.state.players.find(p => !p.isBot && p.index === 1)
      : null;

    const showPower = Boolean(engine.config.powersEnabled && localPlayer && ['PLAYING', 'KICKOFF', 'GOAL'].includes(scr));
    const showPowerP2 = Boolean(engine.config.powersEnabled && p2Player && ['PLAYING', 'KICKOFF', 'GOAL'].includes(scr));
    setToggle('pwrHide', nodes.powerDock, 'hidden', !showPower);
    setToggle('pwrLeft', nodes.powerDock, 'dock-left', showPowerP2);
    setToggle('pwr2Hide', nodes.p2PowerDock, 'hidden', !showPowerP2);

    if (showPower) {
      syncPowerDock('pwr1', localPlayer, {
        iconEl: nodes.powerIcon,
        nameEl: nodes.powerName,
        pctEl: nodes.powerPct,
        fillEl: nodes.powerFill,
        btnEl: nodes.btnUsePower
      });
    }
    if (showPowerP2) {
      syncPowerDock('pwr2', p2Player, {
        iconEl: nodes.p2PowerIcon,
        nameEl: nodes.p2PowerName,
        pctEl: nodes.p2PowerPct,
        fillEl: nodes.p2PowerFill
      });
    }

    const showStrip = scr === 'PLAYING' && !uiPrefs.touchPad;
    setToggle('stripHide', nodes.ctrlStrip, 'hidden', !showStrip);
    setToggle('strip2p', nodes.ctrlStrip, 'strip-top-2p', Boolean(p2Player));
    if (showStrip) {
      const c = engine.config.controls[0] || {};
      const c2 = engine.config.controls[1] || {};
      const padName = getConnectedGamepadName() ? '1' : '0';
      const isTwoP = p2Player ? '1' : '0';
      const dualArrows = (multiplayer.active || engine.config.p2Mode === 'OFF') ? '1' : '0';
      const stripKey = `${c.up}|${c.left}|${c.down}|${c.right}|${c.kick}|${c.dash}|${c.power}|${padName}|${dualArrows}|${isTwoP}|${c2.kick}|${c2.power}`;
      if (cache.stripKey !== stripKey) {
        cache.stripKey = stripKey;
        if (isTwoP === '1') {
          nodes.ctrlStrip.innerHTML = `
            <span><strong>J1 WASD</strong> · <strong>ESP/F</strong> PATEAR · <strong>SH/G</strong> DASH · <strong>E/R</strong> PODER</span>
            <span>|</span>
            <span><strong>J2 ↑↓←→</strong> · <strong>ENT/K</strong> PATEAR · <strong>R-SH/L</strong> DASH · <strong>M/P</strong> PODER</span>
          `;
        } else {
          const moveLabel = dualArrows === '1'
            ? 'WASD / ↑↓←→'
            : `${formatKeyCode(c.up)}/${formatKeyCode(c.left)}/${formatKeyCode(c.down)}/${formatKeyCode(c.right)}`;
          nodes.ctrlStrip.innerHTML = `
            <span><strong>${moveLabel}</strong> MOVER</span>
            <span><strong>${formatKeyCode(c.kick)}</strong> PATEAR</span>
            <span><strong>${formatKeyCode(c.dash)}</strong> DASH</span>
            <span><strong>${formatKeyCode(c.power)}</strong> PODER</span>
            ${padName === '1' ? `<span class="px-badge px-badge-green">${icon('gamepad', 11, '#111')} MANDO</span>` : ''}
          `;
        }
      }
    }
  };

  const showGameOverRewards = (summary, rewardInfo) => {
    const t1 = TEAM_PALETTE[engine.config.team1ColorIndex] || TEAM_PALETTE[0];
    const t2 = TEAM_PALETTE[engine.config.team2ColorIndex] || TEAM_PALETTE[1];
    el('go-l-name').textContent = engine.storyPhase ? 'TU EQUIPO' : t1.name;
    el('go-r-name').textContent = engine.storyPhase ? engine.storyPhase.bossName.toUpperCase() : t2.name;
    el('go-l-score').textContent = summary.scores.LEFT;
    el('go-r-score').textContent = summary.scores.RIGHT;

    const crestEl = el('go-crest');
    const titleEl = el('go-title');
    const subEl = el('go-subtitle');
    if (summary.draw) {
      titleEl.textContent = 'EMPATE EN CANCHA';
      crestEl.innerHTML = icon('trophy', 28, '#66e3f4');
    } else if (summary.modeKind === 'LOCAL' && summary.p2Mode === 'RIGHT') {
      titleEl.textContent = summary.scores.LEFT > summary.scores.RIGHT ? '¡GANÓ JUGADOR 1!' : '¡GANÓ JUGADOR 2!';
      crestEl.innerHTML = icon('crown', 30, '#ffd166');
    } else if (summary.won) {
      titleEl.textContent = summary.modeKind === 'STORY' ? '¡CAMPEÓN DEL ESTADIO!' : '¡VICTORIA DECISIVA!';
      crestEl.innerHTML = icon('crown', 30, '#ffd166');
    } else {
      titleEl.textContent = 'FIN DEL PARTIDO';
      crestEl.innerHTML = icon('shield', 28, '#94a3b8');
    }

    subEl.textContent = summary.storyPhase
      ? `${summary.storyPhase.code} · ${summary.storyPhase.title.toUpperCase()}`
      : (summary.modeKind === 'MULTIPLAYER'
          ? 'PARTIDO ONLINE / LAN FINALIZADO'
          : (summary.p2Mode === 'RIGHT' ? 'DUELO 2 JUGADORES (MISMA LAPTOP)' : 'PARTIDO LOCAL FINALIZADO'));

    const mvpEl = el('go-mvp-badge');
    mvpEl.innerHTML = `${icon('star', 13, '#ffe066')} MVP DEL PARTIDO: <span id="go-mvp-name"></span>`;
    el('go-mvp-name').textContent = summary.mvpName || '—';

    const st = summary.stats || {};
    el('go-stat-shots').textContent = `${st.shotsL ?? 0} - ${st.shotsR ?? 0}`;
    el('go-stat-powers').textContent = `${st.powersL ?? 0} - ${st.powersR ?? 0}`;
    el('go-stat-steals').textContent = `${st.stealsL ?? 0} - ${st.stealsR ?? 0}`;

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

  // Virtual Touch Pad wiring — instant 0ms kick on touch
  container.querySelectorAll('[data-pad-dir]').forEach(btn => {
    const dir = btn.dataset.padDir;
    const setDir = (pressed) => {
      const code = engine.config.controls[0]?.[dir];
      if (!code) return;
      if (pressed) engine.keysDown.add(code);
      else engine.keysDown.delete(code);
      btn.classList.toggle('active', pressed);
      if (multiplayer.active && !multiplayer.isHost) {
        multiplayer.sendInput(engine.config.controls[0], engine.keysDown, null, engine.gamepadInput);
      }
    };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); setDir(true); });
    btn.addEventListener('pointerup', (e) => { e.preventDefault(); setDir(false); });
    btn.addEventListener('pointercancel', () => setDir(false));
    btn.addEventListener('pointerleave', () => setDir(false));
  });

  container.querySelectorAll('[data-pad-act]').forEach(btn => {
    const act = btn.dataset.padAct;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('active');
      callbacks.onTriggerLocalAction(act);
    });
    const clear = () => btn.classList.remove('active');
    btn.addEventListener('pointerup', clear);
    btn.addEventListener('pointercancel', clear);
    btn.addEventListener('pointerleave', clear);
  });

  return { sync, showGameOverRewards };
}
