import { applyPhone, clearPhone } from './input.js';

const colors = ['#66e3f4', '#ffad55'];
const label = seat => `J${seat.index + 1} / MANDO ${seat.device}`;
const el = id => document.getElementById(id);

function button(parent, text, action, color = 'slate') {
  const btn = document.createElement('button');
  btn.className = 'px-btn px-btn-sm px-btn-' + color;
  btn.textContent = text;
  btn.onclick = action;
  parent.append(btn);
}

export function mountPhones(engine, menu) {
  const seats = new Map();
  let room = null;
  let surface;
  let pending = null;
  let attempt = 0;
  let offline = false;
  let problem = '';
  const listeners = [];
  const solo = () => engine.state.screen !== 'IDLE' && engine.config.p2Mode === 'OFF';
  const at = index => [...seats.values()].find(s => s.index === index);

  function show(seat) {
    if (offline || !seat.connected) return;
    const playerLabel = label(seat);
    const playerColor = colors[seat.index];
    const waiting = solo() && seat.index === 1;
    const { title, actions } = waiting ? { title: 'Espera un partido de dos', actions: [] } : menu(seat.index);
    if (title === 'PLAYING') {
      const buttons = [
        { id: 'face.south', label: 'TIRO' },
        { id: 'face.east', label: 'REGATE' },
        { id: 'face.west', label: 'BARRIDA' }
      ];
      if (engine.config.powersEnabled) buttons.push({ id: 'face.north', label: 'PODER' });
      room.view(seat.id, {
        kind: 'gamepad', title: 'HalfBall', modes: ['gamepad'], layout: 'compact',
        move: 'stick', buttons, start: true, playerLabel, playerColor,
        instruments: { lcd: ['HALFBALL', playerLabel, 'TIRO: PASE O ROBO'] }
      });
      return;
    }
    const { lcd, keys, column } = surface;
    const parts = [lcd({ title: 'HALFBALL / ' + playerLabel, text: title, size: 100 })];
    if (actions.length) {
      parts.push(keys(actions.map(([id, name]) => ({
        id, label: name, event: 'menu', payload: { target: id }, color: playerColor
      })), { shape: 'tile', columns: actions.length > 4 ? 3 : 2 }));
    }
    room.view(seat.id, {
      ...surface.surface({ id: 'hb-' + title, root: column(parts) }), playerLabel, playerColor
    });
  }

  function render() {
    const invite = el('invite');
    const status = el('status');
    const options = el('options');
    options.replaceChildren();
    el('seats').replaceChildren();
    el('manage').textContent = 'Móviles';
    for (const index of [0, 1]) {
      const seat = at(index);
      const row = document.createElement('div');
      row.className = 'px-subcard';
      row.style.borderColor = colors[index];
      const heading = document.createElement('div');
      const name = document.createElement('strong');
      const note = document.createElement('small');
      name.style.color = colors[index];
      name.textContent = seat ? label(seat) : 'JUGADOR ' + (index + 1);
      note.textContent = index && solo() ? 'Sin plaza en 1P' : index ? 'Teclado J2' : 'Teclado J1';
      if (seat) {
        const badge = document.createElement('span');
        badge.style.color = colors[index];
        badge.textContent = ' · ' + label(seat) + (seat.connected ? '' : ' (sin señal)');
        el('manage').append(badge);
        note.textContent = !seat.connected ? 'Sin señal · Plaza reservada' :
          index && solo() ? 'En espera · Partido de 1P' : 'Conectado';
      }
      heading.append(name, note);
      row.append(heading);
      if (seat) button(row, 'Desconectar J' + (index + 1), () => remove(seat), 'red');
      else if (pending === null && !offline && !(solo() && index)) {
        button(row, 'Conectar J' + (index + 1), () => connect(index), 'sky');
      }
      el('seats').append(row);
    }

    invite.hidden = true;
    el('qr').removeAttribute('src');
    el('code').textContent = '';
    status.textContent = problem;
    if (offline) {
      status.textContent = 'Conexión interrumpida. Reconectando…';
      button(options, 'Cerrar sala', close, 'red');
    } else if (pending !== null) {
      const index = pending;
      if (problem) button(options, 'Reintentar', () => connect(index), 'green');
      else if (!room) status.textContent = 'Conectando con Controller+…';
      else {
        status.textContent = 'Esperando al móvil de J' + (index + 1);
        invite.hidden = false;
        const qr = el('qr');
        qr.hidden = !room.qrSVG;
        qr.onerror = () => { qr.hidden = true; };
        if (room.qrSVG) qr.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(room.qrSVG);
        if (room.joinCode) el('code').textContent = 'Código para «ENTER CODE» · ' + room.joinCode;
        const link = new URL(room.joinURL);
        if (link.origin === 'https://controller.plus') {
          const a = document.createElement('a');
          a.textContent = 'Abrir mando';
          a.href = link.href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.style.color = 'var(--sky-hi)';
          options.append(a);
        }
      }
      button(options, 'Cancelar', cancel);
    } else if (seats.size && !solo()) {
      button(options, 'Intercambiar J1 ↔ J2', () => {
        for (const seat of seats.values()) {
          clearPhone(engine, seat);
          seat.index = 1 - seat.index;
          show(seat);
        }
        render();
      }, 'gold');
    }
  }

  function close() {
    attempt++;
    pending = null;
    offline = false;
    problem = '';
    for (const off of listeners.splice(0)) off();
    for (const seat of seats.values()) clearPhone(engine, seat);
    seats.clear();
    const previous = room;
    room = null;
    previous?.close();
    render();
  }

  function cancel() {
    pending = null;
    problem = '';
    if (!seats.size) close();
    else render();
  }

  function remove(seat) {
    clearPhone(engine, seat);
    seats.delete(seat.id);
    room.remove(seat.id);
    if (!seats.size && pending === null) close();
    else render();
  }

  function join(id) {
    let seat = seats.get(id);
    if (!seat) {
      if (pending === null || at(pending)) return room.remove(id);
      seat = { id, index: pending, device: [...seats.values()].some(s => s.device === 'A') ? 'B' : 'A', buttons: [] };
      seats.set(id, seat);
      pending = null;
    }
    seat.connected = true;
    show(seat);
    render();
  }

  function watch(movement) {
    function ended() {
      close();
      problem = 'La sala se cerró. Vuelve a conectar el móvil.';
      render();
    }
    listeners.push(
      room.on('join', ({ playerId }) => join(playerId)),
      room.on('leave', ({ playerId }) => {
        const seat = seats.get(playerId);
        if (!seat) return;
        seat.connected = false;
        clearPhone(engine, seat);
        render();
      }),
      room.on('removed', ({ playerId }) => {
        const seat = seats.get(playerId);
        if (!seat) return;
        clearPhone(engine, seat);
        seats.delete(playerId);
        if (!seats.size && pending === null) close();
        else render();
      }),
      room.on('input', ({ playerId, input, recovered }) => {
        const seat = seats.get(playerId);
        // El SDK también emite un neutro al caer el enlace. No es un tiro.
        if (!seat?.connected || !room.session.ready || !room.players.get(playerId)?.connected) return;
        applyPhone(engine, seat, input, movement(input), recovered);
      }),
      room.on('event', ({ playerId, event, payload }) => {
        const seat = seats.get(playerId);
        if (!seat?.connected || offline) return;
        if (event === 'controller-leave') return remove(seat);
        if (event !== 'menu' || (solo() && seat.index === 1)) return;
        const action = menu(seat.index).actions.find(([id]) => id === payload?.target);
        if (action) {
          room.feedback(playerId, 'ui.confirm');
          action[2]();
        }
      }),
      room.session.on('disconnected', () => {
        if (room.session.finalError) return ended();
        offline = true;
        for (const seat of seats.values()) {
          seat.connected = false;
          clearPhone(engine, seat);
        }
        render();
      }),
      room.session.on('state', () => {
        if (!offline) return;
        offline = false;
        problem = '';
        for (const seat of seats.values()) {
          seat.connected = !!room.players.get(seat.id)?.connected;
          show(seat);
        }
        render();
      }),
      room.on('error', () => {
        if (room.session.finalError) return ended();
        problem = 'No se pudo mantener la conexión. Vuelve a conectar el móvil.';
        render();
      })
    );
    for (const p of room.players.values()) if (p.connected) join(p.id);
  }

  async function connect(index) {
    pending = index;
    problem = '';
    render();
    if (room) return;
    const current = ++attempt;
    try {
      const sdk = await import('../../sdk/src/relay-host.mjs');
      surface = await import('../../sdk/src/surface.mjs');
      if (current !== attempt) return;
      const created = await sdk.createRoom({
        game: { id: 'halfball', name: 'HalfBall' }, maxPlayers: 2,
        relay: 'https://controller.plus', localControllers: false, peer: false
      });
      if (current !== attempt) return created.close();
      room = created;
      watch(sdk.movement);
    } catch (error) {
      if (current !== attempt) return;
      problem = ['room_limit', 'rate_limited'].includes(error.code)
        ? 'Demasiadas solicitudes. Espera un minuto antes de reintentar.'
        : 'No se pudo conectar. Comprueba Internet o sigue con el teclado.';
    }
    render();
  }

  render();
  window.addEventListener('pagehide', close);
  return {
    close, cancel,
    sync() {
      for (const seat of seats.values()) {
        clearPhone(engine, seat);
        show(seat);
      }
      render();
    }
  };
}
