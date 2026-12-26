// El móvil aporta dirección y flancos de botón. La simulación conserva las
// reglas de posesión, carga, energía, pases y robos de cada jugador.
export function clearPhone(engine, seat) {
  seat.buttons = [];
  const player = engine.state.players[seat.index];
  if (!player || player.isBot) return;
  player.localStick = null;
  player.kickCharging = false;
  player.kickChargeTime = 0;
}

export function applyPhone(engine, seat, { buttons }, [x, y], recovered) {
  const player = engine.state.players[seat.index];
  if (engine.state.screen !== 'PLAYING' || !player || player.isBot) return;

  const before = seat.buttons;
  seat.buttons = buttons;
  const pressed = i => !recovered && buttons[i] >= 0.5 && !(before[i] >= 0.5);
  if (pressed(9)) {
    engine.setScreen('PAUSED');
    return;
  }

  const length = Math.hypot(x, y);
  player.localStick = length > 0.2 ? { x, y } : null;
  // Un regate y su dirección pueden llegar en el mismo paquete.
  if (player.localStick && player.stunTimer <= 0 && player.recoveryTimer <= 0) {
    player.facingX = x / length;
    player.facingY = y / length;
  }
  if (pressed(0)) engine.startKickCharge(player);
  if (before[0] >= 0.5 && buttons[0] < 0.5) engine.releaseKickCharge(player);
  if (pressed(1)) engine.triggerAction(player, 'dash');
  if (pressed(2)) engine.triggerAction(player, 'slide');
  if (pressed(3) && engine.config.powersEnabled) engine.triggerAction(player, 'power');
}
