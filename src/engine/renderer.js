import { PHYSICS, PITCH_PRESETS, TEAM_PALETTE } from '../data/constants.js';
import { resolveOutfitVisuals, STADIUM_THEMES } from '../data/cosmetics.js';
import { getPowerById } from '../data/powers.js';

let authBackdropCache = { canvas: null, key: '' };
let stadiumStaticCache = { canvas: null, key: '' };

function createOffscreenCanvas(width, height) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function resizeCanvasToViewport(canvas) {
  const w = Math.max(320, window.innerWidth);
  const h = Math.max(240, window.innerHeight);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h };
}

function drawPixelSoccerBall(ctx, x, y, radius, spinAngle, fireTimer = 0, meteorTimer = 0, elevation = 0) {
  const bx = Math.round(x);
  const by = Math.round(y);
  const scale = radius / 8;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(Math.round(bx - 6 * scale), Math.round(by + 4 * scale), Math.round(12 * scale), Math.round(4 * scale));

  ctx.save();
  ctx.translate(bx, Math.round(by - elevation));

  if (meteorTimer > 0) {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.fillRect(Math.round(-12 * scale), Math.round(-12 * scale), Math.round(24 * scale), Math.round(24 * scale));
  } else if (fireTimer > 0) {
    ctx.fillStyle = 'rgba(251, 146, 60, 0.45)';
    ctx.fillRect(Math.round(-11 * scale), Math.round(-11 * scale), Math.round(22 * scale), Math.round(22 * scale));
  }

  ctx.fillStyle = '#090d1a';
  ctx.fillRect(Math.round(-6 * scale), Math.round(-8 * scale), Math.round(12 * scale), Math.round(16 * scale));
  ctx.fillRect(Math.round(-8 * scale), Math.round(-6 * scale), Math.round(16 * scale), Math.round(12 * scale));

  ctx.fillStyle = meteorTimer > 0 ? '#fef08a' : (fireTimer > 0 ? '#fed7aa' : '#ffffff');
  ctx.fillRect(Math.round(-5 * scale), Math.round(-7 * scale), Math.round(10 * scale), Math.round(14 * scale));
  ctx.fillRect(Math.round(-7 * scale), Math.round(-5 * scale), Math.round(14 * scale), Math.round(10 * scale));

  const phase = Math.floor((spinAngle * 2) % 4);
  ctx.fillStyle = '#1e293b';
  if (phase === 0 || phase === 2) {
    ctx.fillRect(Math.round(-2 * scale), Math.round(-5 * scale), Math.round(4 * scale), Math.round(4 * scale));
    ctx.fillRect(Math.round(-5 * scale), Math.round(1 * scale), Math.round(4 * scale), Math.round(4 * scale));
    ctx.fillRect(Math.round(1 * scale), Math.round(1 * scale), Math.round(4 * scale), Math.round(4 * scale));
  } else {
    ctx.fillRect(Math.round(-5 * scale), Math.round(-3 * scale), Math.round(4 * scale), Math.round(4 * scale));
    ctx.fillRect(Math.round(1 * scale), Math.round(-3 * scale), Math.round(4 * scale), Math.round(4 * scale));
    ctx.fillRect(Math.round(-2 * scale), Math.round(2 * scale), Math.round(4 * scale), Math.round(4 * scale));
  }

  ctx.restore();
}

function drawDetailedOutfitSprite(ctx, px, py, outfit, opts = {}) {
  const s = opts.scale || 1;
  const runCycle = opts.runCycle || 0;
  const kickAnim = opts.kickAnim || 0;
  const slideAnim = opts.slideAnim || 0;
  const gkDive = opts.gkDive || 0;
  const facingX = opts.facingX ?? 1;
  const bounceY = opts.idleBounce || 0;

  const primary = outfit.customPrimary || outfit.jersey?.primary || '#2563eb';
  const accent = outfit.customAccent || outfit.jersey?.accent || '#93c5fd';
  const pattern = outfit.customPattern || outfit.jersey?.pattern || 'solid';
  const shorts = outfit.shortsColor || '#1e293b';
  const bootColor = outfit.boots?.primary || '#1f2937';
  const soleColor = outfit.boots?.sole || '#9ca3af';
  const skinHex = outfit.skin?.hex || '#e0a97a';
  const hairHex = outfit.hairColor || '#1c1926';
  const hairStyle = outfit.hairStyle || 'classic';

  ctx.save();
  ctx.translate(Math.round(px), Math.round(py + bounceY));
  if (slideAnim > 0) ctx.rotate((facingX >= 0 ? -1 : 1) * 0.42);
  else if (gkDive > 0) ctx.rotate((facingX >= 0 ? 1 : -1) * 0.25);

  // Legs + Boots
  const stride = Math.sin(runCycle * 1.4) * 4 * s;
  const kickExtra = kickAnim > 0 ? Math.sign(facingX || 1) * 5 * s : 0;

  // Left Leg & Boot
  ctx.fillStyle = skinHex;
  ctx.fillRect(Math.round(-6 * s), Math.round(6 * s + stride * 0.5), Math.round(4 * s), Math.round(5 * s));
  ctx.fillStyle = bootColor;
  ctx.fillRect(Math.round(-7 * s), Math.round(10 * s + stride * 0.5), Math.round(6 * s), Math.round(4 * s));
  ctx.fillStyle = soleColor;
  ctx.fillRect(Math.round(-7 * s), Math.round(13 * s + stride * 0.5), Math.round(6 * s), Math.round(2 * s));

  // Right Leg & Boot
  ctx.fillStyle = skinHex;
  ctx.fillRect(Math.round(2 * s), Math.round(6 * s - stride * 0.5), Math.round(4 * s), Math.round(5 * s));
  ctx.fillStyle = bootColor;
  ctx.fillRect(Math.round(1 * s + kickExtra), Math.round(10 * s - stride * 0.5), Math.round(6 * s), Math.round(4 * s));
  ctx.fillStyle = soleColor;
  ctx.fillRect(Math.round(1 * s + kickExtra), Math.round(13 * s - stride * 0.5), Math.round(6 * s), Math.round(2 * s));

  // Shorts
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(Math.round(-8 * s), Math.round(2 * s), Math.round(16 * s), Math.round(6 * s));
  ctx.fillStyle = shorts;
  ctx.fillRect(Math.round(-7 * s), Math.round(3 * s), Math.round(14 * s), Math.round(4 * s));

  // Jersey Torso
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(Math.round(-10 * s), Math.round(-9 * s), Math.round(20 * s), Math.round(13 * s));
  ctx.fillStyle = primary;
  ctx.fillRect(Math.round(-8 * s), Math.round(-8 * s), Math.round(16 * s), Math.round(11 * s));

  // Jersey Patterns
  ctx.fillStyle = accent;
  if (pattern === 'stripes') {
    ctx.fillRect(Math.round(-5 * s), Math.round(-8 * s), Math.round(3 * s), Math.round(11 * s));
    ctx.fillRect(Math.round(2 * s), Math.round(-8 * s), Math.round(3 * s), Math.round(11 * s));
  } else if (pattern === 'sash') {
    ctx.fillRect(Math.round(-7 * s), Math.round(-8 * s), Math.round(5 * s), Math.round(4 * s));
    ctx.fillRect(Math.round(-3 * s), Math.round(-4 * s), Math.round(6 * s), Math.round(4 * s));
    ctx.fillRect(Math.round(2 * s), Math.round(0), Math.round(6 * s), Math.round(3 * s));
  } else if (pattern === 'hoops') {
    ctx.fillRect(Math.round(-8 * s), Math.round(-6 * s), Math.round(16 * s), Math.round(3 * s));
    ctx.fillRect(Math.round(-8 * s), Math.round(-1 * s), Math.round(16 * s), Math.round(3 * s));
  } else if (pattern === 'crown') {
    ctx.fillRect(Math.round(-8 * s), Math.round(-8 * s), Math.round(16 * s), Math.round(2 * s));
    ctx.fillRect(Math.round(-3 * s), Math.round(-5 * s), Math.round(6 * s), Math.round(5 * s));
  } else {
    ctx.fillRect(Math.round(-3 * s), Math.round(-8 * s), Math.round(6 * s), Math.round(3 * s));
  }

  // Sleeves / Hands
  ctx.fillStyle = primary;
  ctx.fillRect(Math.round(-11 * s), Math.round(-7 * s), Math.round(3 * s), Math.round(6 * s));
  ctx.fillRect(Math.round(8 * s), Math.round(-7 * s), Math.round(3 * s), Math.round(6 * s));
  ctx.fillStyle = opts.isGoalkeeper ? '#ffd43b' : skinHex;
  ctx.fillRect(Math.round(-11 * s), Math.round(-1 * s), Math.round(3 * s), Math.round(4 * s));
  ctx.fillRect(Math.round(8 * s), Math.round(-1 * s), Math.round(3 * s), Math.round(4 * s));

  // Head
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(Math.round(-7 * s), Math.round(-19 * s), Math.round(14 * s), Math.round(11 * s));
  ctx.fillStyle = skinHex;
  ctx.fillRect(Math.round(-6 * s), Math.round(-18 * s), Math.round(12 * s), Math.round(9 * s));

  // Hair styles
  ctx.fillStyle = hairHex;
  ctx.fillRect(Math.round(-6 * s), Math.round(-20 * s), Math.round(12 * s), Math.round(4 * s));
  if (hairStyle === 'spiky') {
    ctx.fillRect(Math.round(-5 * s), Math.round(-23 * s), Math.round(3 * s), Math.round(3 * s));
    ctx.fillRect(Math.round(-1 * s), Math.round(-24 * s), Math.round(3 * s), Math.round(4 * s));
    ctx.fillRect(Math.round(3 * s), Math.round(-22 * s), Math.round(3 * s), Math.round(3 * s));
  } else if (hairStyle === 'bandana') {
    ctx.fillStyle = accent;
    ctx.fillRect(Math.round(-6 * s), Math.round(-17 * s), Math.round(12 * s), Math.round(2 * s));
  } else if (hairStyle === 'crown') {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(Math.round(-5 * s), Math.round(-24 * s), Math.round(10 * s), Math.round(3 * s));
    ctx.fillRect(Math.round(-5 * s), Math.round(-26 * s), Math.round(2 * s), Math.round(2 * s));
    ctx.fillRect(Math.round(-1 * s), Math.round(-26 * s), Math.round(2 * s), Math.round(2 * s));
    ctx.fillRect(Math.round(3 * s), Math.round(-26 * s), Math.round(2 * s), Math.round(2 * s));
  }

  // Pixel Eyes looking in facing direction
  const eyeShift = facingX >= 0 ? 1 : -1;
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(Math.round((-3 + eyeShift) * s), Math.round(-14 * s), Math.round(2 * s), Math.round(3 * s));
  ctx.fillRect(Math.round((2 + eyeShift) * s), Math.round(-14 * s), Math.round(2 * s), Math.round(3 * s));

  ctx.restore();
}

export function renderAuthBackdrop(canvas, timeSec) {
  const { w, h } = resizeCanvasToViewport(canvas);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const horizonY = Math.round(h * 0.45);
  const bgKey = `${w}x${h}`;
  if (!authBackdropCache.canvas || authBackdropCache.key !== bgKey) {
    const off = createOffscreenCanvas(w, h);
    if (off) {
      const octx = off.getContext('2d');
      octx.imageSmoothingEnabled = false;
      const grad = octx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0b1024');
      grad.addColorStop(0.45, '#192347');
      grad.addColorStop(0.45, '#1f6e38');
      grad.addColorStop(1, '#144c26');
      octx.fillStyle = grad;
      octx.fillRect(0, 0, w, h);

      const stripeW = 48;
      octx.fillStyle = 'rgba(255,255,255,0.04)';
      for (let x = 0; x < w; x += stripeW * 2) {
        octx.fillRect(x, horizonY, stripeW, h - horizonY);
      }

      octx.strokeStyle = 'rgba(255,255,255,0.55)';
      octx.lineWidth = 4;
      octx.beginPath();
      octx.moveTo(0, horizonY);
      octx.lineTo(w, horizonY);
      octx.stroke();

      authBackdropCache = { canvas: off, key: bgKey };
    }
  }

  if (authBackdropCache.canvas) {
    ctx.drawImage(authBackdropCache.canvas, 0, 0);
  } else {
    ctx.fillStyle = '#0b1024';
    ctx.fillRect(0, 0, w, h);
  }

  const ballX = Math.round(w * 0.25);
  const ballY = Math.round(h * 0.67 + Math.sin(timeSec * 2.2) * 14);

  // Sweeping floodlight beams
  const beamAlpha = 0.08 + Math.sin(timeSec * 1.3) * 0.03;
  ctx.fillStyle = `rgba(255, 224, 102, ${beamAlpha})`;
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(ballX - 90, h);
  ctx.lineTo(ballX + 120, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = `rgba(102, 217, 232, ${beamAlpha})`;
  ctx.beginPath();
  ctx.moveTo(w - 40, 0);
  ctx.lineTo(ballX - 60, h);
  ctx.lineTo(ballX + 180, h);
  ctx.closePath();
  ctx.fill();

  // Giant pixel soccer ball on left pitch side
  drawPixelSoccerBall(ctx, ballX, ballY, Math.min(w, h) * 0.11, timeSec * 1.4, 0, 1);

  // Floating stadium sparks
  for (let i = 0; i < 18; i++) {
    const sx = ((i * 97 + timeSec * 24) % (w + 40)) - 20;
    const sy = ((i * 53 - timeSec * 18) % h + h) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 102, 0.38)' : 'rgba(102, 217, 232, 0.28)';
    ctx.fillRect(Math.round(sx), Math.round(sy), 4, 4);
  }
}

export function renderHeroPreview(canvas, profile, timeSec) {
  if (!canvas || !profile) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(180, Math.round(rect.width || 280));
  const h = Math.max(180, Math.round(rect.height || 260));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);

  const outfit = resolveOutfitVisuals(profile.outfit);
  const power = getPowerById(profile.equippedPowerId);

  const cx = Math.round(w * 0.5);
  const cy = Math.round(h * 0.58);
  const scale = Math.max(3.2, Math.min(6.4, Math.min(w, h) / 48));

  // Stadium spotlight behind player
  ctx.fillStyle = 'rgba(255, 224, 102, 0.1)';
  ctx.beginPath();
  ctx.moveTo(cx - 24, 0);
  ctx.lineTo(cx + 24, 0);
  ctx.lineTo(cx + 90, cy + 70);
  ctx.lineTo(cx - 90, cy + 70);
  ctx.closePath();
  ctx.fill();

  // Power Aura Ring
  const pulse = 0.25 + Math.abs(Math.sin(timeSec * 3.2)) * 0.35;
  ctx.strokeStyle = power.color;
  ctx.globalAlpha = pulse;
  ctx.lineWidth = 4;
  ctx.strokeRect(cx - 18 * scale, cy + 9 * scale, 36 * scale, 10 * scale);
  ctx.globalAlpha = 1;

  // Pedestal shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(Math.round(cx - 13 * scale), Math.round(cy + 13 * scale), Math.round(26 * scale), Math.round(5 * scale));

  // Idle bounce + juggling ball
  const idleBounce = Math.sin(timeSec * 3.6) * 3;
  drawDetailedOutfitSprite(ctx, cx, cy, outfit, {
    scale,
    runCycle: timeSec * 1.4,
    idleBounce,
    facingX: 1
  });

  // Mini juggling soccer ball beside feet
  const jugY = cy + 9 * scale - Math.abs(Math.sin(timeSec * 4.4)) * (10 * scale);
  drawPixelSoccerBall(ctx, cx + 14 * scale, jugY, 3.2 * scale, timeSec * 3);
}

export function renderGameFrame(canvas, engine, timeSec) {
  const { w, h } = resizeCanvasToViewport(canvas);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const pitch = engine.pitch;
  const state = engine.state;
  const theme = engine.stadiumTheme || STADIUM_THEMES.municipal;

  // Fill 100% viewport with stadium outer darkness & stands
  ctx.fillStyle = theme.stands || '#1e2238';
  ctx.fillRect(0, 0, w, h);

  // Compute uniform scale + optional Action-Cinema camera zoom & pan
  const baseScale = Math.min(w / pitch.canvasW, h / pitch.canvasH);
  const camZoom = state.cinema?.zoom > 1 ? state.cinema.zoom : 1;
  const scale = baseScale * camZoom;

  let focusX = pitch.centerX;
  let focusY = pitch.centerY;
  if (camZoom > 1.005 && state.cinema) {
    const t = Math.max(0, Math.min(1, (camZoom - 1) / 0.2));
    focusX = pitch.centerX + ((state.cinema.x || pitch.centerX) - pitch.centerX) * t;
    focusY = pitch.centerY + ((state.cinema.y || pitch.centerY) - pitch.centerY) * t;
  }

  const rawOffX = w * 0.5 - focusX * scale;
  const rawOffY = h * 0.5 - focusY * scale;
  const minOffX = w - (pitch.canvasW + 140) * scale;
  const maxOffX = 140 * scale;
  const minOffY = h - (pitch.canvasH + 100) * scale;
  const maxOffY = 100 * scale;
  const offsetX = Math.round(minOffX > maxOffX ? (w - pitch.canvasW * scale) * 0.5 : Math.max(minOffX, Math.min(maxOffX, rawOffX)));
  const offsetY = Math.round(minOffY > maxOffY ? (h - pitch.canvasH * scale) * 0.5 : Math.max(minOffY, Math.min(maxOffY, rawOffY)));

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  if (engine.config.specialEffects && state.screenShake > 0) {
    const mag = state.screenShake * 18;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  // 1-3. Cached Static Stadium + Pitch Layer (1 GPU blit per frame for high FPS)
  const team1Col = (TEAM_PALETTE[engine.config.team1ColorIndex] || TEAM_PALETTE[0]).primary;
  const team2Col = (TEAM_PALETTE[engine.config.team2ColorIndex] || TEAM_PALETTE[1]).primary;
  const cacheKey = `${pitch.id}:${theme.adText || 'DEFAULT'}:${team1Col}:${team2Col}:${theme.nightGlow ? 1 : 0}`;
  const padX = 160;
  const padY = 120;

  if (!stadiumStaticCache.canvas || stadiumStaticCache.key !== cacheKey) {
    const off = createOffscreenCanvas(pitch.canvasW + padX * 2, pitch.canvasH + padY * 2);
    if (off) {
      const octx = off.getContext('2d');
      octx.imageSmoothingEnabled = false;
      octx.translate(padX, padY);

      octx.fillStyle = '#151829';
      octx.fillRect(-padX, -padY, pitch.canvasW + padX * 2, pitch.canvasH + padY * 2);

      octx.fillStyle = theme.stands || '#252940';
      octx.fillRect(0, 0, pitch.canvasW, pitch.top - 10);
      octx.fillRect(0, pitch.bottom + 10, pitch.canvasW, pitch.canvasH - pitch.bottom);

      for (let x = 24; x < pitch.canvasW - 24; x += 22) {
        for (let row = 0; row < 2; row++) {
          const sy = 16 + row * 18;
          octx.fillStyle = (x + row) % 3 === 0 ? team1Col : ((x + row) % 3 === 1 ? team2Col : '#f3dfb8');
          octx.fillRect(x, sy, 8, 9);
          octx.fillStyle = '#ffd8b1';
          octx.fillRect(x + 2, sy - 4, 4, 4);
        }
      }

      octx.fillStyle = '#0f172a';
      octx.fillRect(pitch.left, pitch.top - 16, pitch.right - pitch.left, 12);
      octx.fillStyle = '#ffd166';
      octx.font = 'bold 9px "Courier New", monospace';
      octx.textAlign = 'center';
      for (let bx = pitch.left + 120; bx < pitch.right - 60; bx += 260) {
        octx.fillText(theme.adText || 'HALFBALL ONLINE', bx, pitch.top - 7);
      }

      octx.fillStyle = theme.border || '#1d5e2a';
      octx.fillRect(pitch.left - 18, pitch.top - 6, (pitch.right - pitch.left) + 36, (pitch.bottom - pitch.top) + 12);

      const pitchW = pitch.right - pitch.left;
      const pitchH = pitch.bottom - pitch.top;
      const stripeCount = pitch.id === 'MEGA' ? 14 : (pitch.isBig ? 12 : 10);
      const stripeW = pitchW / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        octx.fillStyle = i % 2 === 0 ? theme.turfA : theme.turfB;
        octx.fillRect(pitch.left + i * stripeW, pitch.top, stripeW + 1, pitchH);
      }

      octx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      octx.lineWidth = 3;
      octx.strokeRect(pitch.left, pitch.top, pitchW, pitchH);

      octx.beginPath();
      octx.moveTo(pitch.centerX, pitch.top);
      octx.lineTo(pitch.centerX, pitch.bottom);
      octx.stroke();

      octx.beginPath();
      octx.arc(pitch.centerX, pitch.centerY, pitch.centerRadius, 0, Math.PI * 2);
      octx.stroke();

      octx.fillStyle = '#ffffff';
      octx.fillRect(pitch.centerX - 3, pitch.centerY - 3, 6, 6);

      octx.strokeRect(pitch.left, pitch.centerY - pitch.penaltyHeight / 2, pitch.penaltyWidth, pitch.penaltyHeight);
      octx.strokeRect(pitch.right - pitch.penaltyWidth, pitch.centerY - pitch.penaltyHeight / 2, pitch.penaltyWidth, pitch.penaltyHeight);
      octx.strokeRect(pitch.left, pitch.centerY - pitch.gkBoxHeight / 2, pitch.gkBoxWidth, pitch.gkBoxHeight);
      octx.strokeRect(pitch.right - pitch.gkBoxWidth, pitch.centerY - pitch.gkBoxHeight / 2, pitch.gkBoxWidth, pitch.gkBoxHeight);

      stadiumStaticCache = { canvas: off, key: cacheKey };
    }
  }

  if (stadiumStaticCache.canvas) {
    ctx.drawImage(stadiumStaticCache.canvas, -padX, -padY);
  }

  // Cheer flash over stands only on high excitement / goal celebrations
  if (state.crowdExcitement > 0.35) {
    ctx.fillStyle = 'rgba(255, 224, 102, 0.25)';
    for (let x = 24; x < pitch.canvasW - 24; x += 44) {
      const jump = Math.round(Math.abs(Math.sin(timeSec * 10 + x)) * 4);
      ctx.fillRect(x, 12 - jump, 8, 4);
    }
  }

  // Corner flags
  const flagWave = Math.sin(timeSec * 7) * 2;
  [
    [pitch.left, pitch.top], [pitch.right, pitch.top],
    [pitch.left, pitch.bottom], [pitch.right, pitch.bottom]
  ].forEach(([fx, fy]) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx - 1, fy - 12, 2, 12);
    ctx.fillStyle = '#ffd43b';
    ctx.fillRect(fx + 1, fy - 12, 7 + flagWave * 0.4, 5);
  });

  // 4. Goals Back Net
  drawGoalNet(ctx, pitch, 'LEFT', state.netRipple.LEFT);
  drawGoalNet(ctx, pitch, 'RIGHT', state.netRipple.RIGHT);

  // 5. Shockwave rings
  for (const sw of state.shockwaves) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Player Shadows & Active Selection Rings
  for (const p of state.players) {
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(Math.round(p.x - 10), Math.round(p.y + 11), 20, 5);

    if (!p.isBot) {
      ctx.strokeStyle = p.onlineSlot === 0 || p.index === 0 ? '#ffe066' : '#66d9e8';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(p.x - 14), Math.round(p.y + 8), 28, 8);

      const flen = Math.hypot(p.facingX, p.facingY) || 1;
      const fx = p.facingX / flen;
      const fy = p.facingY / flen;
      const aimX = Math.round(p.x + fx * 20);
      const aimY = Math.round(p.y + 4 + fy * 16);
      ctx.fillStyle = '#090d1a';
      ctx.fillRect(aimX - 3, aimY - 3, 7, 7);
      ctx.fillStyle = state.ball.owner === p ? '#ffe066' : '#66d9e8';
      ctx.fillRect(aimX - 2, aimY - 2, 5, 5);
    }

    if (p.powerActiveTimer > 0 || p.fireShotReady || p.magnetTimer > 0 || p.speedBoostTimer > 0) {
      const pwr = getPowerById(p.powerId);
      ctx.save();
      const ringColor = p.fireShotReady ? '#fb923c' : pwr.color;
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.72 + Math.sin(timeSec * 8) * 0.22;
      ctx.strokeRect(Math.round(p.x - 18), Math.round(p.y - 10), 36, 36);

      if (p.fireShotReady) {
        ctx.fillStyle = p.powerId === 'meteor_strike' ? '#facc15' : '#fb923c';
        ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 34 + Math.sin(timeSec * 10) * 2), 6, 6);
      }

      if (p.magnetTimer > 0 && state.ball && !state.ball.owner) {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(state.ball.x, state.ball.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (p.speedBoostTimer > 0 && Math.hypot(p.vx, p.vy) > 40) {
        const len = Math.hypot(p.vx, p.vy) || 1;
        const bx = -p.vx / len;
        const by = -p.vy / len;
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(Math.round(p.x + bx * 14 - 2), Math.round(p.y + by * 14 - 6), 5, 3);
        ctx.fillRect(Math.round(p.x + bx * 20 - 2), Math.round(p.y + by * 20 + 2), 4, 3);
      }
      ctx.restore();
    }
  }

  // 7. Depth-sorted Players & Ball
  const renderables = [
    ...state.players.map(p => ({ kind: 'player', y: p.y, ref: p })),
    { kind: 'ball', y: state.ball.y, ref: state.ball }
  ].sort((a, b) => a.y - b.y);

  for (const item of renderables) {
    if (item.kind === 'ball') {
      const b = item.ref;
      drawPixelSoccerBall(ctx, b.x, b.y, PHYSICS.ballRadius, b.spinAngle, b.fireTimer, b.meteorTimer, b.z);
    } else {
      const p = item.ref;
      drawDetailedOutfitSprite(ctx, p.x, p.y, p.outfit, {
        scale: p.isBoss ? 1.15 : 1,
        runCycle: p.runCycle,
        kickAnim: p.kickAnimTimer,
        slideAnim: p.slideTimer,
        gkDive: p.gkSaveAnim,
        facingX: p.facingX,
        idleBounce: state.screen === 'GOAL' && p.team === state.lastScoringTeam ? -Math.abs(Math.sin(p.celebratePhase)) * 7 : 0,
        isGoalkeeper: p.isGoalkeeper
      });

      if (p.frozenTimer > 0) {
        ctx.fillStyle = 'rgba(103, 232, 249, 0.36)';
        ctx.fillRect(Math.round(p.x - 13), Math.round(p.y - 21), 26, 35);
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(p.x - 14), Math.round(p.y - 22), 28, 37);
      }

      // Label + Role Tag
      const displayLabel = p.isBoss ? `★ ${p.label}` : p.label;
      ctx.font = 'bold 9px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090d1a';
      ctx.fillText(displayLabel, Math.round(p.x + 1), Math.round(p.y - 25));
      ctx.fillStyle = p.isBoss ? '#facc15' : (!p.isBot ? '#ffe066' : (p.isGoalkeeper ? '#ffd43b' : '#ffffff'));
      ctx.fillText(displayLabel, Math.round(p.x), Math.round(p.y - 26));

      if (p.kickCharging || p.kickChargeTime > 0) {
        const chargeRatio = Math.min(1, Math.max(0, (p.kickChargeTime || 0) / 0.72));
        const bw = 28;
        const bx = Math.round(p.x - bw / 2);
        const by = Math.round(p.y + 18);
        ctx.fillStyle = '#090d1a';
        ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
        ctx.fillStyle = chargeRatio >= 0.8 ? '#ff6b6b' : (chargeRatio >= 0.35 ? '#ffd43b' : '#69db7c');
        ctx.fillRect(bx, by, Math.max(2, Math.round(bw * chargeRatio)), 4);
      }
    }
  }

  // 8. Front Goal Posts
  ctx.fillStyle = '#ffffff';
  [
    [pitch.left, pitch.goalTop], [pitch.left, pitch.goalBottom],
    [pitch.right, pitch.goalTop], [pitch.right, pitch.goalBottom]
  ].forEach(([px, py]) => {
    ctx.fillRect(px - 4, py - 4, 8, 8);
  });

  // 9. Particles, Fireworks & Confetti
  if (engine.config.specialEffects) {
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    for (const fw of state.fireworks) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(fw.x - 3), Math.round(fw.y - 5), 6, 8);
      ctx.fillStyle = fw.color;
      ctx.fillRect(Math.round(fw.x - 2), Math.round(fw.y - 7), 4, 4);
    }

    for (const c of state.confetti) {
      ctx.save();
      ctx.translate(Math.round(c.x), Math.round(c.y));
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.65);
      ctx.restore();
    }
  }

  // Night spotlight corners when theme.nightGlow is enabled
  if (theme.nightGlow) {
    ctx.fillStyle = 'rgba(255, 224, 102, 0.06)';
    ctx.beginPath();
    ctx.arc(pitch.left, pitch.top, 95, 0, Math.PI * 2);
    ctx.arc(pitch.right, pitch.top, 95, 0, Math.PI * 2);
    ctx.arc(pitch.left, pitch.bottom, 95, 0, Math.PI * 2);
    ctx.arc(pitch.right, pitch.bottom, 95, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // 10. Action-Cinema Speed Lines & Letterbox framing (Screen Space)
  if (state.cinema) {
    if (state.cinema.timer > 0 && state.cinema.slowMo < 0.75) {
      ctx.save();
      ctx.strokeStyle = state.cinema.accent || '#ffd166';
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 2;
      const cx = w * 0.5;
      const cy = h * 0.5;
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16 + timeSec * 0.9;
        const innerR = Math.min(w, h) * 0.36;
        const outerR = Math.max(w, h) * 0.68;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
        ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (state.cinema.letterbox > 0.02) {
      const barH = Math.round(state.cinema.letterbox * Math.min(36, h * 0.07));
      ctx.fillStyle = 'rgba(5, 7, 15, 0.9)';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
    }
  }
}

function drawGoalNet(ctx, pitch, side, ripple) {
  const isLeft = side === 'LEFT';
  const gx = isLeft ? pitch.left - pitch.goalWidth : pitch.right;
  const shift = (isLeft ? -1 : 1) * ripple * 8;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
  ctx.fillRect(gx + shift, pitch.goalTop, pitch.goalWidth, pitch.goalHeight);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  for (let x = gx; x <= gx + pitch.goalWidth; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x + shift * 0.5, pitch.goalTop);
    ctx.lineTo(x + shift, pitch.goalBottom);
    ctx.stroke();
  }
  for (let y = pitch.goalTop; y <= pitch.goalBottom; y += 10) {
    ctx.beginPath();
    ctx.moveTo(gx + shift, y);
    ctx.lineTo(gx + pitch.goalWidth + shift * 0.4, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(gx + shift * 0.5, pitch.goalTop, pitch.goalWidth, pitch.goalHeight);
}
