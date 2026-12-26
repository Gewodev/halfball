import './styles/tokens.css';
import './styles/layout.css';
import './styles/components.css';

import { getStoryPhase, STORY_PHASES } from './data/story.js';
import { pollGamepad } from './engine/gamepad.js';
import { GameEngine } from './engine/simulation.js';
import { renderAuthBackdrop, renderGameFrame, renderHeroPreview } from './engine/renderer.js';
import { databaseManager } from './services/db/index.js';
import { multiplayer } from './services/multiplayer.js';
import { profileStore } from './services/profileStore.js';
import { sound } from './services/sound.js';
import { mountAuthScreen } from './ui/authScreen.js';
import { mountHubScreen } from './ui/hubScreen.js';
import { mountHud } from './ui/hud.js';
import { openLockerModal } from './ui/lockerModal.js';
import { openPowersModal } from './ui/powersModal.js';
import { openStoryModal } from './ui/storyModal.js';
import { openLocalModal } from './ui/localModal.js';
import { openTwoPlayerModal } from './ui/twoPlayerModal.js';
import { openOnlineModal } from './ui/onlineModal.js';
import { openSettingsModal } from './ui/settingsModal.js';
import { attachModalDismiss, parseInviteRoomCode } from './ui/modalUtils.js';
import { showToast } from './ui/toast.js';

const mainCanvas = document.getElementById('gameCanvas');
const bootSplash = document.getElementById('boot-splash');
const authContainer = document.getElementById('auth-screen');
const hubContainer = document.getElementById('hub-screen');
const hudContainer = document.getElementById('hud-root');
const modalRoot = document.getElementById('modal-root');

const uiPrefs = {
  touchPad: Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
};

let appView = 'AUTH'; // 'AUTH' | 'HUB' | 'MATCH'
let lastRewardInfo = null;
let pendingInviteCode = parseInviteRoomCode(window.location.search);
let hudCtrl = null;
let hubCtrl = null;
let authCtrl = null;

const engine = new GameEngine({
  onScreenChange: () => {
    hudCtrl?.sync();
  },
  onHudTick: () => {
    hudCtrl?.sync();
  },
  onMatchEnd: async (summary) => {
    lastRewardInfo = null;
    if (multiplayer.active && multiplayer.isHost) {
      multiplayer.finishMatchStatus();
    }
    const enrichedSummary = {
      ...summary,
      pitchId: engine.pitch.id || 'NORMAL',
      playersCount: engine.state.players.length
    };
    if (summary.modeKind === 'STORY' && summary.storyPhase) {
      if (summary.won) {
        const diff = summary.scores.LEFT - summary.scores.RIGHT;
        const res = await profileStore.recordStoryVictory(summary.storyPhase, diff);
        const nextPhase = summary.storyPhase.id < STORY_PHASES.length
          ? getStoryPhase(summary.storyPhase.id + 1)
          : null;
        lastRewardInfo = {
          text: `¡${summary.storyPhase.code} COMPLETADA! +${res.coinsEarned}🪙 · ${'★'.repeat(res.stars)}${res.newlyUnlocked.length ? ` · ${res.newlyUnlocked.length} DESBLOQUEO(S)!` : ''}`,
          nextPhase
        };
        sound.rewardFanfare();
      } else {
        const coins = await profileStore.recordQuickMatchReward(false, summary.scores.LEFT, enrichedSummary);
        lastRewardInfo = {
          text: `Inténtalo de nuevo contra ${summary.storyPhase.bossName}. (+${coins}🪙 por esfuerzo)`,
          nextPhase: null
        };
      }
    } else {
      const localPlayer = engine.state.players.find(p =>
        !p.isBot && (multiplayer.active ? p.onlineSlot === multiplayer.localSlot : p.index === 0)
      );
      const localGoals = localPlayer?.team === 'RIGHT' ? summary.scores.RIGHT : summary.scores.LEFT;
      const coins = await profileStore.recordQuickMatchReward(summary.won, localGoals, enrichedSummary);
      lastRewardInfo = {
        text: `${multiplayer.active ? 'Recompensa online' : 'Recompensa de partido'}: +${coins} monedas`,
        nextPhase: null
      };
    }
    hudCtrl?.showGameOverRewards(summary, lastRewardInfo);
    hubCtrl?.refresh();
  }
});

let hostBgWorker = null;
function stopHostBackgroundTicker() {
  if (hostBgWorker) {
    hostBgWorker.terminate();
    hostBgWorker = null;
  }
}
function startHostBackgroundTicker() {
  if (hostBgWorker || typeof Worker === 'undefined' || typeof Blob === 'undefined') return;
  try {
    const blob = new Blob(['setInterval(() => postMessage(0), 16);'], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    hostBgWorker = new Worker(url);
    URL.revokeObjectURL(url);
    let bgLast = performance.now();
    hostBgWorker.onmessage = () => {
      if (!document.hidden || appView !== 'MATCH' || !multiplayer.active || !multiplayer.isHost) {
        stopHostBackgroundTicker();
        return;
      }
      const now = performance.now();
      const dt = Math.min(0.033, Math.max(0.008, (now - bgLast) / 1000));
      bgLast = now;
      engine.update(dt, multiplayer);
      multiplayer.publishSnapshot(now, engine);
    };
  } catch {
    // ignore Worker creation issues
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && appView === 'MATCH' && multiplayer.active && multiplayer.isHost) {
    startHostBackgroundTicker();
  } else {
    stopHostBackgroundTicker();
  }
});

function openLogoutConfirm() {
  let detach = null;
  const closeConfirm = () => {
    detach?.();
    detach = null;
    modalRoot.classList.add('hidden');
    modalRoot.setAttribute('aria-hidden', 'true');
  };

  modalRoot.classList.remove('hidden');
  modalRoot.setAttribute('aria-hidden', 'false');
  modalRoot.innerHTML = `
    <div class="px-panel" style="width:min(400px,92vw);padding:20px;display:flex;flex-direction:column;gap:12px;text-align:center;">
      <div style="font-family:var(--font-display);font-size:14px;color:var(--frame-gold);">¿CERRAR SESIÓN?</div>
      <p style="font-size:12px;color:var(--text-soft);line-height:1.5;">
        Saldrás de tu cuenta <strong>${profileStore.activeProfile?.username || ''}</strong> y volverás a la pantalla de inicio.
      </p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <button id="cfm-cancel" class="px-btn px-btn-slate" type="button">CANCELAR</button>
        <button id="cfm-logout" class="px-btn px-btn-red" type="button">CERRAR SESIÓN</button>
      </div>
    </div>
  `;

  detach = attachModalDismiss(modalRoot, closeConfirm);
  modalRoot.querySelector('#cfm-cancel').addEventListener('click', () => { sound.uiClick(); closeConfirm(); });
  modalRoot.querySelector('#cfm-logout').addEventListener('click', async () => {
    sound.uiClick();
    closeConfirm();
    await profileStore.logout();
    setAppView('AUTH');
  });
}

function setAppView(next) {
  appView = next;
  if (next !== 'MATCH') stopHostBackgroundTicker();
  authContainer.classList.toggle('hidden', next !== 'AUTH');
  hubContainer.classList.toggle('hidden', next !== 'HUB');
  if (next === 'HUB') hubCtrl?.refresh();
  if (next === 'AUTH') authCtrl?.refresh();
  hudCtrl?.sync();

  if (next === 'HUB' && pendingInviteCode) {
    const code = pendingInviteCode;
    pendingInviteCode = null;
    try {
      const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
      window.history?.replaceState?.(null, '', cleanUrl);
    } catch {
      // ignore history errors
    }
    openOnlineModal(modalRoot, {
      autoJoinCode: code,
      onStartMultiplayerMatch: startMultiplayerMatch,
      onClose: () => hubCtrl?.refresh()
    });
  }
}

function triggerLocalAction(action) {
  if (appView !== 'MATCH' || engine.state.screen !== 'PLAYING') return;
  if (multiplayer.active && !multiplayer.isHost) {
    multiplayer.sendInput(engine.config.controls[0], engine.keysDown, action, engine.gamepadInput);
    return;
  }
  const localP = engine.state.players.find(p =>
    !p.isBot && (multiplayer.active ? p.onlineSlot === multiplayer.localSlot : p.index === 0)
  );
  if (localP) engine.triggerAction(localP, action);
}

function triggerLocalKickStart() {
  if (appView !== 'MATCH' || engine.state.screen !== 'PLAYING') return;
  if (multiplayer.active && !multiplayer.isHost) {
    multiplayer.sendInput(engine.config.controls[0], engine.keysDown, 'kick_start', engine.gamepadInput);
    return;
  }
  const localP = engine.state.players.find(p =>
    !p.isBot && (multiplayer.active ? p.onlineSlot === multiplayer.localSlot : p.index === 0)
  );
  if (localP) engine.startKickCharge(localP);
}

function triggerLocalKickRelease() {
  if (appView !== 'MATCH') return;
  if (multiplayer.active && !multiplayer.isHost) {
    multiplayer.sendInput(engine.config.controls[0], engine.keysDown, 'kick_release', engine.gamepadInput);
    return;
  }
  const localP = engine.state.players.find(p =>
    !p.isBot && (multiplayer.active ? p.onlineSlot === multiplayer.localSlot : p.index === 0)
  );
  if (localP) engine.releaseKickCharge(localP);
}

function startStoryPhase(phase) {
  setAppView('MATCH');
  engine.startMatch({
    modeKind: 'STORY',
    storyPhase: phase,
    profile: profileStore.activeProfile
  });
}

function startLocalMatch(matchConfig) {
  setAppView('MATCH');
  engine.startMatch({
    modeKind: 'LOCAL',
    matchConfig,
    profile: profileStore.activeProfile
  });
}

function startMultiplayerMatch() {
  setAppView('MATCH');
  engine.startMatch({
    modeKind: 'MULTIPLAYER',
    matchConfig: multiplayer.roomConfig,
    profile: profileStore.activeProfile,
    mpState: multiplayer
  });
}

hudCtrl = mountHud(hudContainer, engine, uiPrefs, {
  onKickoff: () => {
    if (multiplayer.active && !multiplayer.isHost) {
      multiplayer.sendInput(engine.config.controls[0], engine.keysDown, 'kickoff');
    } else {
      engine.resumeFromKickoff();
    }
  },
  onTriggerLocalAction: triggerLocalAction,
  onKickChargeStart: triggerLocalKickStart,
  onKickChargeRelease: triggerLocalKickRelease,
  onRestart: () => {
    if (multiplayer.active) {
      if (!multiplayer.isHost) return;
      multiplayer.startMatch();
      startMultiplayerMatch();
    } else if (engine.storyPhase) {
      startStoryPhase(engine.storyPhase);
    } else {
      startLocalMatch(engine.config);
    }
  },
  onNextStory: () => {
    if (lastRewardInfo?.nextPhase) startStoryPhase(lastRewardInfo.nextPhase);
  },
  onExitToHub: async () => {
    if (multiplayer.active) await multiplayer.leaveRoom(false);
    engine.setScreen('IDLE');
    setAppView('HUB');
  }
}, multiplayer);

multiplayer.attachEngineHooks({
  onRemoteMatchStart: () => startMultiplayerMatch(),
  onRemoteAction: (slot, action) => {
    if (action === 'kickoff' && engine.state.screen === 'KICKOFF') {
      engine.resumeFromKickoff();
      return;
    }
    const player = engine.state.players.find(p => p.onlineSlot === slot);
    if (player && !player.isBot) {
      if (action === 'kick_start') engine.startKickCharge(player);
      else if (action === 'kick_release') engine.releaseKickCharge(player);
      else if (['kick', 'dash', 'slide', 'power'].includes(action)) engine.triggerAction(player, action);
    }
  },
  onRemoteSnapshot: (snap, players) => engine.applySnapshot(snap, players, multiplayer.localSlot)
});

multiplayer.onChange(() => {
  if (appView === 'HUB') hubCtrl?.updateLiveStatus?.();
});

authCtrl = mountAuthScreen(authContainer, {
  onAuthenticated: () => setAppView('HUB')
});

hubCtrl = mountHubScreen(hubContainer, {
  onLogout: async () => {
    await profileStore.logout();
    setAppView('AUTH');
  },
  onRequestLogout: openLogoutConfirm,
  onUpgradeGuest: () => {
    setAppView('AUTH');
    authCtrl?.openRegister?.();
  },
  onOpenLocker: () => openLockerModal(modalRoot, { onClose: () => hubCtrl.refresh() }),
  onOpenPowers: () => openPowersModal(modalRoot, { onClose: () => hubCtrl.refresh() }),
  onOpenStory: () => openStoryModal(modalRoot, {
    onPlayPhase: startStoryPhase,
    onClose: () => hubCtrl.refresh()
  }),
  onOpenLocal: () => openLocalModal(modalRoot, engine.config, {
    onStartMatch: (cfg) => {
      const cleanCfg = { ...cfg };
      delete cleanCfg.p1PowerId;
      delete cleanCfg.p2PowerId;
      delete cleanCfg.p2Label;
      startLocalMatch(cleanCfg);
    },
    onClose: () => hubCtrl.refresh()
  }),
  onOpenTwoPlayer: () => openTwoPlayerModal(modalRoot, engine.config, {
    profile: profileStore.activeProfile,
    onStartMatch: startLocalMatch,
    onClose: () => hubCtrl.refresh()
  }),
  onOpenOnline: () => openOnlineModal(modalRoot, {
    onStartMultiplayerMatch: startMultiplayerMatch,
    onClose: () => hubCtrl.refresh()
  }),
  onOpenSettings: () => openSettingsModal(modalRoot, engine.config, uiPrefs, {
    onSave: ({ controls, specialEffects, touchPad }) => {
      engine.config.controls = controls;
      engine.config.specialEffects = specialEffects;
      uiPrefs.touchPad = touchPad;
      hudCtrl.sync();
      showToast('Ajustes guardados');
    },
    onLogout: async () => {
      await profileStore.logout();
      setAppView('AUTH');
    },
    onClose: () => hubCtrl.refresh()
  })
});

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (appView !== 'MATCH') return;
  if (e.repeat) return;

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }

  if (e.code === 'Escape') {
    if (multiplayer.active && !multiplayer.isHost) return;
    if (engine.state.screen === 'PLAYING') {
      sound.uiClick();
      engine.setScreen('PAUSED');
    } else if (engine.state.screen === 'PAUSED') {
      sound.uiClick();
      engine.setScreen('PLAYING');
    }
    return;
  }

  if (engine.state.screen === 'KICKOFF' && (e.code === 'Space' || e.code === 'Enter')) {
    if (multiplayer.active && !multiplayer.isHost) {
      multiplayer.sendInput(engine.config.controls[0], engine.keysDown, 'kickoff');
    } else {
      engine.resumeFromKickoff();
    }
    return;
  }

  const wasDown = engine.keysDown.has(e.code);
  engine.keysDown.add(e.code);

  if (!wasDown && engine.state.screen === 'PLAYING') {
    const singleHuman = multiplayer.active || engine.config.p2Mode === 'OFF';
    if (multiplayer.active && !multiplayer.isHost) {
      const c = engine.config.controls[0];
      let act = null;
      if (e.code === c.kick || e.code === 'KeyJ') act = 'kick';
      if (e.code === c.dash || e.code === 'KeyK') act = 'dash';
      if (e.code === c.slide || e.code === 'KeyX') act = 'slide';
      if (e.code === c.power || e.code === 'KeyL') act = 'power';
      multiplayer.sendInput(c, engine.keysDown, act, engine.gamepadInput);
      return;
    }

    for (const p of engine.state.players) {
      if (p.isBot || !p.controls) continue;
      if (multiplayer.active && p.onlineSlot !== multiplayer.localSlot) continue;
      const isP1Single = singleHuman && (p.index === 0 || multiplayer.active);
      const isP1TwoP = !singleHuman && p.index === 0;
      const isP2TwoP = !singleHuman && p.index === 1;

      if (e.code === p.controls.kick || (isP1Single && e.code === 'KeyJ') || (isP1TwoP && e.code === 'KeyF') || (isP2TwoP && (e.code === 'KeyK' || e.code === 'Numpad0'))) {
        engine.triggerAction(p, 'kick');
      } else if (e.code === p.controls.dash || (isP1Single && e.code === 'KeyK') || (isP1TwoP && e.code === 'KeyG') || (isP2TwoP && (e.code === 'KeyL' || e.code === 'Numpad1'))) {
        engine.triggerAction(p, 'dash');
      } else if (e.code === p.controls.slide || (isP1Single && e.code === 'KeyX') || (isP1TwoP && e.code === 'KeyC') || (isP2TwoP && (e.code === 'Period' || e.code === 'Numpad2'))) {
        engine.triggerAction(p, 'slide');
      } else if (e.code === p.controls.power || (isP1Single && e.code === 'KeyL') || (isP1TwoP && e.code === 'KeyR') || (isP2TwoP && (e.code === 'KeyP' || e.code === 'Numpad3'))) {
        engine.triggerAction(p, 'power');
      }
    }
    return;
  }

  if (multiplayer.active && !multiplayer.isHost) {
    multiplayer.sendInput(engine.config.controls[0], engine.keysDown, null, engine.gamepadInput);
  }
});

window.addEventListener('keyup', (e) => {
  engine.keysDown.delete(e.code);
  if (appView !== 'MATCH') return;

  if (multiplayer.active && !multiplayer.isHost) {
    multiplayer.sendInput(engine.config.controls[0], engine.keysDown, null, engine.gamepadInput);
  }
});

window.addEventListener('blur', () => {
  engine.keysDown.clear();
  for (const p of engine.state.players) {
    if (p.kickCharging) engine.releaseKickCharge(p);
  }
  if (multiplayer.active && !multiplayer.isHost && appView === 'MATCH') {
    multiplayer.sendInput(engine.config.controls[0], engine.keysDown, null, engine.gamepadInput);
  }
});

let lastTs = 0;
let lastMenuRenderTs = 0;
function loop(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.033, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  const timeSec = ts / 1000;

  if (appView === 'MATCH') {
    pollGamepad(engine, multiplayer, {
      onKickoff: () => {
        if (multiplayer.active && !multiplayer.isHost) {
          multiplayer.sendInput(engine.config.controls[0], engine.keysDown, 'kickoff', engine.gamepadInput);
        } else {
          engine.resumeFromKickoff();
        }
      },
      onTogglePause: () => {
        if (multiplayer.active && !multiplayer.isHost) return;
        if (engine.state.screen === 'PLAYING') {
          sound.uiClick();
          engine.setScreen('PAUSED');
        } else if (engine.state.screen === 'PAUSED') {
          sound.uiClick();
          engine.setScreen('PLAYING');
        }
      }
    });
    if (multiplayer.active && !multiplayer.isHost) {
      if (engine.state.screen === 'PLAYING') {
        multiplayer.sendInputHeartbeat(engine.config.controls[0], engine.keysDown, engine.gamepadInput);
      }
      engine.interpolate(dt, multiplayer);
    } else {
      engine.update(dt, multiplayer);
    }
    renderGameFrame(mainCanvas, engine, timeSec);
    if (multiplayer.active && multiplayer.isHost) {
      multiplayer.publishSnapshot(ts, engine);
    }
  } else if (ts - lastMenuRenderTs >= 32) {
    lastMenuRenderTs = ts;
    renderAuthBackdrop(mainCanvas, timeSec);
    if (appView === 'HUB' && profileStore.activeProfile) {
      const heroCanvas = hubCtrl?.getHeroCanvas();
      if (heroCanvas) renderHeroPreview(heroCanvas, profileStore.activeProfile, timeSec);
    }
  }

  requestAnimationFrame(loop);
}

async function bootstrap() {
  try {
    await databaseManager.init();
    profileStore.onPasswordRecovery(() => {
      setAppView('AUTH');
      authCtrl?.openRecovery?.();
      showToast('Define tu nueva contraseña para completar la recuperación.');
    });
    await multiplayer.autoSelectBestTransport();
    const restored = await profileStore.restoreSession();
    setAppView(restored ? 'HUB' : 'AUTH');
  } finally {
    bootSplash?.classList.add('hidden');
  }
  requestAnimationFrame(loop);
}

bootstrap();
