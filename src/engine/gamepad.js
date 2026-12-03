const DEADZONE = 0.2;
const prevButtons = new Array(16).fill(false);
let lastStickActive = false;

export function getConnectedGamepadName() {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return null;
  }
  const pads = navigator.getGamepads() || [];
  for (const gp of pads) {
    if (gp && gp.connected) {
      const clean = String(gp.id || 'MANDO CONECTADO')
        .replace(/\s*\(.*?\)\s*/g, '')
        .trim()
        .slice(0, 26);
      return clean || 'MANDO CONECTADO';
    }
  }
  return null;
}

export function pollGamepad(engine, multiplayer, { onKickoff, onTogglePause } = {}) {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return;
  }
  const pads = navigator.getGamepads() || [];
  let activePad = null;
  for (const gp of pads) {
    if (gp && gp.connected) {
      activePad = gp;
      break;
    }
  }

  if (!activePad) {
    if (engine.gamepadInput?.active) {
      engine.gamepadInput = { active: false, x: 0, y: 0 };
      if (multiplayer?.active && !multiplayer.isHost && lastStickActive) {
        multiplayer.sendInput(engine.config.controls[0], engine.keysDown, null, engine.gamepadInput);
      }
      lastStickActive = false;
    }
    prevButtons.fill(false);
    return;
  }

  let ax = Math.abs(activePad.axes?.[0] || 0) > DEADZONE ? activePad.axes[0] : 0;
  let ay = Math.abs(activePad.axes?.[1] || 0) > DEADZONE ? activePad.axes[1] : 0;

  if (activePad.buttons?.[14]?.pressed) ax -= 1;
  if (activePad.buttons?.[15]?.pressed) ax += 1;
  if (activePad.buttons?.[12]?.pressed) ay -= 1;
  if (activePad.buttons?.[13]?.pressed) ay += 1;

  const mag = Math.hypot(ax, ay);
  if (mag > 1) {
    ax /= mag;
    ay /= mag;
  }
  ax = Math.round(ax * 100) / 100;
  ay = Math.round(ay * 100) / 100;

  const isStickActive = mag > 0.05;
  engine.gamepadInput = { active: isStickActive, x: ax, y: ay };

  const isRemoteClient = Boolean(multiplayer?.active && !multiplayer.isHost);
  if (isRemoteClient && engine.state.screen === 'PLAYING' && (isStickActive || lastStickActive)) {
    multiplayer.sendInput(engine.config.controls[0], engine.keysDown, null, engine.gamepadInput);
  }
  lastStickActive = isStickActive;

  const localPlayer = engine.state.players.find(p =>
    !p.isBot && (multiplayer?.active ? p.onlineSlot === multiplayer.localSlot : p.index === 0)
  );

  const justPressed = (idx) => Boolean(activePad.buttons?.[idx]?.pressed) && !prevButtons[idx];
  const justReleased = (idx) => !activePad.buttons?.[idx]?.pressed && prevButtons[idx];

  const sendOrTrigger = (action) => {
    if (engine.state.screen !== 'PLAYING') return;
    if (isRemoteClient) {
      multiplayer.sendInput(engine.config.controls[0], engine.keysDown, action, engine.gamepadInput);
    } else if (localPlayer) {
      if (action === 'kick_start') engine.startKickCharge(localPlayer);
      else if (action === 'kick_release') engine.releaseKickCharge(localPlayer);
      else engine.triggerAction(localPlayer, action);
    }
  };

  if (justPressed(9)) {
    onTogglePause?.();
  }

  if (justPressed(0)) {
    if (engine.state.screen === 'KICKOFF') onKickoff?.();
    else sendOrTrigger('kick_start');
  } else if (justReleased(0)) {
    sendOrTrigger('kick_release');
  }

  if (justPressed(1)) sendOrTrigger('dash');
  if (justPressed(2)) sendOrTrigger('slide');
  if (justPressed(3) || justPressed(5)) sendOrTrigger('power');

  for (let i = 0; i < prevButtons.length; i++) {
    prevButtons[i] = Boolean(activePad.buttons?.[i]?.pressed);
  }
}
