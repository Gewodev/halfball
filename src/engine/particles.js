import { TEAM_PALETTE } from '../data/constants.js';
import { sound } from '../services/sound.js';

const MAX_PARTICLES = 140;
const MAX_CONFETTI = 150;

export function spawnBurstParticles(state, config, x, y, color, count = 10, maxSpeed = 140) {
  if (!config.specialEffects) return;
  const available = Math.max(0, MAX_PARTICLES - state.particles.length);
  const spawnCount = Math.min(count, available);
  for (let i = 0; i < spawnCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 25 + Math.random() * maxSpeed;
    const life = 0.25 + Math.random() * 0.3;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: Math.random() < 0.5 ? 3 : 4,
      color,
      life,
      maxLife: life
    });
  }
}

export function spawnShockwaveRing(state, config, x, y, color, maxRadius = 165) {
  if (!config.specialEffects) return;
  state.shockwaves.push({
    x,
    y,
    radius: 12,
    maxRadius,
    color,
    life: 0.38,
    maxLife: 0.38
  });
}

export function spawnGoalConfetti(state, config, pitch, count = 120) {
  if (!config.specialEffects) return;
  const colors = ['#ffd43b', '#ff6b6b', '#4dabf7', '#51cf66', '#cc5de8', '#22b8cf', '#ffffff'];
  const spawnCount = Math.min(count, Math.max(0, MAX_CONFETTI - state.confetti.length));
  for (let i = 0; i < spawnCount; i++) {
    state.confetti.push({
      x: Math.random() * pitch.canvasW,
      y: -20 - Math.random() * 220,
      vx: (Math.random() - 0.5) * 110,
      vy: 90 + Math.random() * 165,
      size: 5 + Math.floor(Math.random() * 5),
      color: colors[i % colors.length],
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 8,
      isStar: i % 5 === 0,
      life: 3.5 + Math.random() * 1.5
    });
  }
}

export function launchFirework(state, config, pitch, scoringSide) {
  if (!config.specialEffects) return;
  const idx = scoringSide === 'LEFT'
    ? config.team1ColorIndex
    : (scoringSide === 'RIGHT' ? config.team2ColorIndex : Math.floor(Math.random() * TEAM_PALETTE.length));
  const palette = TEAM_PALETTE[idx] || TEAM_PALETTE[0];
  const burstColors = [palette.primary, palette.secondary, '#ffd43b', '#ff922b', '#ffffff', '#22b8cf'];
  const chosenColor = burstColors[Math.floor(Math.random() * burstColors.length)];

  const startX = 110 + Math.random() * Math.max(120, pitch.canvasW - 220);
  const startY = pitch.canvasH - 16;
  const targetY = 90 + Math.random() * 165;
  const flightTime = 0.48 + Math.random() * 0.24;

  state.fireworks.push({
    x: startX,
    y: startY,
    vx: (Math.random() - 0.5) * 90,
    vy: (targetY - startY) / flightTime,
    targetY,
    color: chosenColor,
    secondaryColor: palette.secondary,
    trailTimer: 0
  });
  sound.fireworkLaunch();
}

export function explodeFirework(state, fw) {
  const count = 30;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
    const speed = 75 + Math.random() * 165;
    const life = 0.55 + Math.random() * 0.45;
    state.particles.push({
      x: fw.x,
      y: fw.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: i % 3 === 0 ? 5 : 3,
      color: i % 4 === 0 ? '#ffffff' : (i % 2 === 0 ? fw.color : fw.secondaryColor),
      life,
      maxLife: life,
      gravity: 190
    });
  }
  sound.fireworkBurst();
}

export function initAmbientParticles(state, pitch) {
  state.ambientParticles = [];
  for (let i = 0; i < 36; i++) {
    state.ambientParticles.push({
      x: Math.random() * pitch.canvasW,
      y: Math.random() * pitch.canvasH,
      vx: (Math.random() - 0.5) * 14,
      vy: -8 - Math.random() * 16,
      size: Math.random() < 0.65 ? 2 : 3,
      color: Math.random() < 0.5 ? 'rgba(255, 224, 102, 0.32)' : 'rgba(102, 217, 232, 0.25)'
    });
  }
}

export function updateParticles(state, pitch, dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.gravity) {
      pt.vy += pt.gravity * dt;
      pt.vx *= Math.pow(0.25, dt);
    } else {
      pt.vx *= Math.pow(0.1, dt);
      pt.vy *= Math.pow(0.1, dt);
    }
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.shockwaves.length - 1; i >= 0; i--) {
    const sw = state.shockwaves[i];
    sw.life -= dt;
    const progress = 1 - Math.max(0, sw.life / sw.maxLife);
    sw.radius = 12 + (sw.maxRadius - 12) * progress;
    if (sw.life <= 0) state.shockwaves.splice(i, 1);
  }

  for (let i = state.fireworks.length - 1; i >= 0; i--) {
    const fw = state.fireworks[i];
    fw.x += fw.vx * dt;
    fw.y += fw.vy * dt;
    fw.trailTimer += dt;
    if (fw.trailTimer >= 0.025) {
      fw.trailTimer = 0;
      state.particles.push({
        x: fw.x + (Math.random() - 0.5) * 4,
        y: fw.y + 4,
        vx: (Math.random() - 0.5) * 24,
        vy: 35 + Math.random() * 30,
        size: 3,
        color: '#ffe066',
        life: 0.22,
        maxLife: 0.22
      });
    }
    if (fw.y <= fw.targetY) {
      explodeFirework(state, fw);
      state.fireworks.splice(i, 1);
    }
  }

  for (let i = state.confetti.length - 1; i >= 0; i--) {
    const c = state.confetti[i];
    c.x += c.vx * dt + Math.sin(c.rot) * 28 * dt;
    c.y += c.vy * dt;
    c.rot += c.rotSpeed * dt;
    c.life -= dt;
    if (c.life <= 0 || c.y > pitch.canvasH + 30) {
      state.confetti.splice(i, 1);
    }
  }

  for (const ap of state.ambientParticles) {
    ap.x += ap.vx * dt;
    ap.y += ap.vy * dt;
    if (ap.y < -10) {
      ap.y = pitch.canvasH + 10;
      ap.x = Math.random() * pitch.canvasW;
    }
    if (ap.x < 0) ap.x = pitch.canvasW;
    if (ap.x > pitch.canvasW) ap.x = 0;
  }
}
