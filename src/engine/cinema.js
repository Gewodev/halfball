export function createCinemaState() {
  return {
    active: false,
    kind: '',
    timer: 0,
    duration: 0,
    slowMo: 1,
    cooldown: 0,
    zoom: 1,
    targetZoom: 1,
    x: 480,
    y: 317,
    targetX: 480,
    targetY: 317,
    letterbox: 0,
    title: '',
    subtitle: '',
    accent: '#ffd166',
    focusX: 480,
    focusY: 317,
    seq: 0
  };
}

export function triggerCinema(state, pitch, opts = {}) {
  if (!state) return false;
  if (!state.cinema) state.cinema = createCinemaState();
  const c = state.cinema;
  const force = Boolean(opts.force);
  if (!force && c.cooldown > 0) return false;

  const focusX = Number.isFinite(opts.focusX) ? opts.focusX : pitch.centerX;
  const focusY = Number.isFinite(opts.focusY) ? opts.focusY : pitch.centerY;

  c.active = true;
  c.kind = opts.kind || 'action';
  c.duration = Math.max(0.25, Number(opts.duration) || 0.58);
  c.timer = c.duration;
  c.slowMo = Math.max(0.15, Math.min(1, Number(opts.slowMo) || 0.3));
  c.zoom = Math.max(c.zoom || 1, 1.0);
  c.targetZoom = Math.max(1, Math.min(1.45, Number(opts.zoom) || 1.24));
  c.focusX = focusX;
  c.focusY = focusY;
  c.targetX = focusX;
  c.targetY = focusY;
  c.title = opts.title || '';
  c.subtitle = opts.subtitle || '';
  c.accent = opts.accent || '#ffd166';
  c.cooldown = force ? 2.5 : 5.5;
  c.seq = (c.seq || 0) + 1;

  // Spectators on the pitch turn toward the decisive action
  const actor = opts.actor || null;
  for (const p of state.players || []) {
    if (p === actor) continue;
    const dx = focusX - p.x;
    const dy = focusY - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 4) {
      p.facingX = dx / dist;
      p.facingY = dy / dist;
    }
  }

  return true;
}

export function updateCinema(state, pitch, rawDt) {
  if (!state?.cinema) return rawDt;
  const c = state.cinema;

  if (c.cooldown > 0) {
    c.cooldown = Math.max(0, c.cooldown - rawDt);
  }

  let timeScale = 1;
  if (c.timer > 0) {
    c.timer = Math.max(0, c.timer - rawDt);
    timeScale = c.timer > c.duration * 0.25 ? c.slowMo : 1.0;
    const camBlend = Math.min(1, rawDt * 11);
    c.zoom += (c.targetZoom - c.zoom) * camBlend;
    c.x += (c.targetX - c.x) * camBlend;
    c.y += (c.targetY - c.y) * camBlend;
    c.letterbox += (1 - c.letterbox) * Math.min(1, rawDt * 12);
    if (c.timer <= 0) {
      c.active = false;
    }
  } else {
    c.active = false;
    c.targetZoom = 1;
    c.targetX = pitch?.centerX || 480;
    c.targetY = pitch?.centerY || 317;
    const recBlend = Math.min(1, rawDt * 8);
    c.zoom += (1 - c.zoom) * recBlend;
    c.x += (c.targetX - c.x) * recBlend;
    c.y += (c.targetY - c.y) * recBlend;
    c.letterbox += (0 - c.letterbox) * Math.min(1, rawDt * 10);
    if (Math.abs(c.zoom - 1) < 0.002) c.zoom = 1;
    if (c.letterbox < 0.01) c.letterbox = 0;
  }

  return rawDt * timeScale;
}
