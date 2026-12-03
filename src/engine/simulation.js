import {
  BOT_DIFFICULTIES,
  GAME_MODES,
  PHYSICS,
  PITCH_PRESETS,
  TARGET_SCORES,
  TEAM_PALETTE,
  cloneDefaultControls
} from '../data/constants.js';
import { STADIUM_THEMES } from '../data/cosmetics.js';
import { getPowerById } from '../data/powers.js';
import { sound } from '../services/sound.js';
import { Ball, Player } from './entities.js';
import { assignFormationSpawns, buildMatchRoster, getSquadStats } from './formations.js';
import { updateBotAI } from './ai.js';
import {
  initAmbientParticles,
  launchFirework,
  spawnBurstParticles,
  spawnGoalConfetti,
  spawnShockwaveRing,
  updateParticles
} from './particles.js';

function r1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

export class GameEngine {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.pitch = { ...PITCH_PRESETS.NORMAL };
    this.storyPhase = null;
    this.stadiumTheme = STADIUM_THEMES.municipal;

    this.config = {
      p1Team: 'LEFT',
      p2Mode: 'OFF',
      team1Bots: 0,
      team2Bots: 1,
      withGoalkeeper: true,
      botDifficulty: 'MEDIUM',
      modeIndex: 0,
      targetScoreIndex: 1,
      team1ColorIndex: 0,
      team2ColorIndex: 1,
      powersEnabled: true,
      specialEffects: true,
      controls: cloneDefaultControls()
    };

    this.state = {
      screen: 'IDLE', // 'IDLE' | 'PLAYING' | 'GOAL' | 'KICKOFF' | 'PAUSED' | 'GAMEOVER'
      modeKind: 'LOCAL', // 'LOCAL' | 'STORY' | 'MULTIPLAYER'
      timeRemaining: 120,
      scores: { LEFT: 0, RIGHT: 0 },
      lastScoringTeam: null,
      goalText: '',
      goalTimer: 0,
      fireworkSpawnTimer: 0,
      netRipple: { LEFT: 0, RIGHT: 0 },
      screenShake: 0,
      crowdExcitement: 0,
      players: [],
      ball: new Ball(this.pitch.centerX, this.pitch.centerY),
      particles: [],
      shockwaves: [],
      confetti: [],
      fireworks: [],
      ambientParticles: []
    };

    this.keysDown = new Set();
    this.gamepadInput = { active: false, x: 0, y: 0 };
    initAmbientParticles(this.state, this.pitch);
  }

  applyPitchPreset(preset) {
    Object.assign(this.pitch, preset || PITCH_PRESETS.NORMAL);
  }

  setScreen(screen) {
    this.state.screen = screen;
    this.callbacks.onScreenChange?.(screen, this);
  }

  startMatch({ modeKind = 'LOCAL', matchConfig = null, profile = null, mpState = null, storyPhase = null }) {
    sound.ensureContext();
    sound.whistle(false);

    if (matchConfig) {
      this.config = { ...this.config, ...matchConfig };
    }
    this.storyPhase = storyPhase || null;
    this.state.modeKind = modeKind;

    if (storyPhase) {
      this.stadiumTheme = STADIUM_THEMES[storyPhase.stadiumTheme] || STADIUM_THEMES.barrio;
      this.config.withGoalkeeper = Boolean(storyPhase.withGoalkeeper);
      this.config.botDifficulty = storyPhase.botDifficulty || 'MEDIUM';
      this.config.powersEnabled = true;
      this.config.modeIndex = 0;
      this.config.team1ColorIndex = 0;
      this.config.team2ColorIndex = storyPhase.enemyColorIndex ?? 1;
    } else {
      this.stadiumTheme = STADIUM_THEMES[this.config.stadiumThemeId || 'municipal'] || STADIUM_THEMES.municipal;
    }

    const stats = getSquadStats(this.config, mpState, storyPhase);
    this.applyPitchPreset(stats.pitchPreset);

    const mode = GAME_MODES[this.config.modeIndex] || GAME_MODES[0];
    this.state.scores = { LEFT: 0, RIGHT: 0 };
    this.state.lastScoringTeam = null;
    this.state.goalText = '';
    this.state.timeRemaining = storyPhase ? storyPhase.duration : mode.duration;
    this.state.particles = [];
    this.state.shockwaves = [];
    this.state.confetti = [];
    this.state.fireworks = [];
    this.state.netRipple = { LEFT: 0, RIGHT: 0 };
    this.state.screenShake = 0;
    this.state.crowdExcitement = 0.15;

    this.state.players = buildMatchRoster(this.config, profile, mpState, storyPhase);
    this.state.ball = new Ball(this.pitch.centerX, this.pitch.centerY);
    this.resetPositionsForKickoff();
    initAmbientParticles(this.state, this.pitch);

    this.setScreen('PLAYING');
    this.callbacks.onHudTick?.(this);
  }

  resetPositionsForKickoff() {
    assignFormationSpawns(this.state.players, this.pitch);
    this.state.ball.resetToCenter(this.pitch.centerX, this.pitch.centerY);
  }

  resumeFromKickoff() {
    if (this.state.screen !== 'KICKOFF') return;
    sound.whistle(false);
    this.setScreen('PLAYING');
    this.callbacks.onHudTick?.(this);
  }

  findBestPassTeammate(passer) {
    const dirLen = Math.hypot(passer.facingX, passer.facingY) || 1;
    const fx = passer.facingX / dirLen;
    const fy = passer.facingY / dirLen;
    const maxPassRange = this.pitch.isBig ? 390 : 285;

    let bestTeammate = null;
    let bestScore = -Infinity;

    for (const mate of this.state.players) {
      if (mate === passer || mate.team !== passer.team || mate.isGoalkeeper) continue;
      if (mate.stunTimer > 0) continue;

      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1 || dist > maxPassRange) continue;

      const nx = dx / dist;
      const ny = dy / dist;
      const alignment = fx * nx + fy * ny;

      const isAdjacent = dist <= 82;
      if (isAdjacent || alignment >= 0.25) {
        const score = (isAdjacent ? 1.5 : alignment * 1.4) - (dist / (maxPassRange + 40));
        if (score > bestScore) {
          bestScore = score;
          bestTeammate = mate;
        }
      }
    }
    return bestTeammate;
  }

  grantEnergy(player, amount) {
    if (!this.config.powersEnabled || !player || player.isGoalkeeper) return;
    player.powerEnergy = Math.min(100, (player.powerEnergy || 0) + amount);
  }

  startKickCharge(player) {
    if (!player || this.state.screen !== 'PLAYING') return;
    if (player.stunTimer > 0 || player.recoveryTimer > 0 || player.kickCooldown > 0) return;

    if (this.state.ball?.owner === player) {
      if (player.fireShotReady) {
        this.triggerAction(player, 'kick');
        return;
      }
      player.kickCharging = true;
      player.kickChargeTime = 0;
    } else {
      this.triggerAction(player, 'kick');
    }
  }

  releaseKickCharge(player) {
    if (!player || !player.kickCharging) return;
    const chargeTime = player.kickChargeTime || 0;
    player.kickCharging = false;
    player.kickChargeTime = 0;

    if (this.state.screen !== 'PLAYING') return;
    const ball = this.state.ball;
    if (!ball || ball.owner !== player) {
      this.triggerAction(player, 'kick');
      return;
    }

    if (chargeTime < 0.16) {
      this.triggerAction(player, 'kick');
      return;
    }

    const ratio = Math.min(1, Math.max(0, (chargeTime - 0.16) / (0.72 - 0.16)));
    const powerMult = 1.0 + ratio * 0.42;
    const dirLen = Math.hypot(player.facingX, player.facingY) || 1;
    const nx = player.facingX / dirLen;
    const ny = player.facingY / dirLen;

    player.kickCooldown = PHYSICS.kickCooldown;
    player.kickAnimTimer = 0.2;
    ball.owner = null;
    player.pickupCooldown = 0.28;
    ball.passTarget = null;
    ball.passAssistTimer = 0;

    ball.x = player.x + nx * (PHYSICS.playerRadius + PHYSICS.ballRadius + 5);
    ball.y = player.y + ny * (PHYSICS.playerRadius + PHYSICS.ballRadius + 5);
    ball.vx = nx * (PHYSICS.kickPower * powerMult) + player.vx * 0.2;
    ball.vy = ny * (PHYSICS.kickPower * powerMult) + player.vy * 0.2;

    const maxSpd = PHYSICS.kickMaxBallSpeed * 1.18;
    const spd = Math.hypot(ball.vx, ball.vy);
    if (spd > maxSpd) {
      ball.vx = (ball.vx / spd) * maxSpd;
      ball.vy = (ball.vy / spd) * maxSpd;
    }

    ball.vz = 120 + ratio * 85;
    ball.lastTouchTeam = player.team;
    ball.stealImmunity = 0.18;
    this.grantEnergy(player, 12);

    if (ratio >= 0.6) {
      this.state.screenShake = Math.max(this.state.screenShake, 0.14);
    }
    spawnBurstParticles(this.state, this.config, ball.x, ball.y, ratio >= 0.6 ? '#ff922b' : '#ffd43b', 14, 175);
    sound.kick();
  }

  triggerAction(player, action) {
    if (!player || this.state.screen !== 'PLAYING') return;
    if (player.stunTimer > 0 || player.recoveryTimer > 0) return;

    const ball = this.state.ball;

    // A. SPECIAL POWER ACTIVATION
    if (action === 'power' && this.config.powersEnabled && !player.isGoalkeeper && player.powerEnergy >= 100) {
      const powerDef = getPowerById(player.powerId);
      player.powerEnergy = 0;
      player.powerActiveTimer = 2.5;
      sound.powerActivate();
      spawnBurstParticles(this.state, this.config, player.x, player.y, powerDef.color, 18, 175);

      if (powerDef.id === 'lightning_dash') {
        player.speedBoostTimer = 2.6;
        player.dashTimer = 0.28;
        const len = Math.hypot(player.facingX, player.facingY) || 1;
        player.vx = (player.facingX / len) * (PHYSICS.dashSpeed * 1.15);
        player.vy = (player.facingY / len) * (PHYSICS.dashSpeed * 1.15);
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#38bdf8', 95);
      } else if (powerDef.id === 'fire_shot') {
        player.fireShotReady = true;
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#fb923c', 90);
        if (ball.owner === player) {
          this.fireSpecialShot(player, 1.68, 120, 'fire');
        }
      } else if (powerDef.id === 'frost_tackle') {
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#67e8f9', 175);
        for (const opp of this.state.players) {
          if (opp.team !== player.team && Math.hypot(opp.x - player.x, opp.y - player.y) <= 175) {
            opp.frozenTimer = 2.4;
            opp.vx *= 0.25;
            opp.vy *= 0.25;
            if (ball.owner === opp && ball.stealImmunity <= 0) {
              ball.owner = player;
              ball.stealImmunity = 0.4;
            }
          }
        }
      } else if (powerDef.id === 'ball_magnet') {
        player.magnetTimer = 2.8;
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#c084fc', 150);
      } else if (powerDef.id === 'shockwave') {
        this.state.screenShake = Math.max(this.state.screenShake, 0.25);
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#4ade80', 170);
        for (const opp of this.state.players) {
          if (opp.team === player.team) continue;
          const dx = opp.x - player.x;
          const dy = opp.y - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 170 && dist > 0) {
            opp.vx = (dx / dist) * 320;
            opp.vy = (dy / dist) * 320;
            opp.stunTimer = 0.65;
            if (ball.owner === opp) {
              ball.owner = null;
              ball.vx = (dx / dist) * 260;
              ball.vy = (dy / dist) * 260;
            }
          }
        }
      } else if (powerDef.id === 'meteor_strike') {
        this.state.screenShake = Math.max(this.state.screenShake, 0.32);
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#facc15', 140);
        const distToBall = Math.hypot(ball.x - player.x, ball.y - player.y);
        if (ball.owner === player || (!ball.owner && distToBall < 95)) {
          this.fireSpecialShot(player, 1.85, 210, 'meteor');
        } else {
          player.fireShotReady = true;
        }
      }
      return;
    }

    // B. KICK / SMART PASS / POKE STEAL
    if (action === 'kick' && player.kickCooldown <= 0) {
      player.kickCooldown = PHYSICS.kickCooldown;
      player.kickAnimTimer = 0.16;

      if (ball.owner === player) {
        if (player.fireShotReady) {
          player.fireShotReady = false;
          const isMeteor = player.powerId === 'meteor_strike';
          this.fireSpecialShot(player, isMeteor ? 1.85 : 1.65, isMeteor ? 210 : 120, isMeteor ? 'meteor' : 'fire');
          return;
        }

        const teammate = this.findBestPassTeammate(player);
        let nx, ny, kickSpeed;

        if (teammate) {
          const leadX = teammate.x + teammate.vx * 0.14;
          const leadY = teammate.y + teammate.vy * 0.14;
          const dx = leadX - player.x;
          const dy = leadY - player.y;
          const dist = Math.hypot(dx, dy) || 1;
          nx = dx / dist;
          ny = dy / dist;
          kickSpeed = Math.min(PHYSICS.kickPower * 0.94, Math.max(265, dist * 3.5 + 160));
          ball.passTarget = teammate;
          ball.passAssistTimer = 0.44;
        } else {
          const dirLen = Math.hypot(player.facingX, player.facingY) || 1;
          nx = player.facingX / dirLen;
          ny = player.facingY / dirLen;
          kickSpeed = player.isGoalkeeper ? PHYSICS.kickPower * 1.05 : PHYSICS.kickPower;
          ball.passTarget = null;
          ball.passAssistTimer = 0;
        }

        ball.owner = null;
        player.pickupCooldown = 0.26;
        ball.x = player.x + nx * (PHYSICS.playerRadius + PHYSICS.ballRadius + 5);
        ball.y = player.y + ny * (PHYSICS.playerRadius + PHYSICS.ballRadius + 5);
        ball.vx = nx * kickSpeed + (teammate ? 0 : player.vx * 0.25);
        ball.vy = ny * kickSpeed + (teammate ? 0 : player.vy * 0.25);

        const spd = Math.hypot(ball.vx, ball.vy);
        if (spd > PHYSICS.kickMaxBallSpeed) {
          ball.vx = (ball.vx / spd) * PHYSICS.kickMaxBallSpeed;
          ball.vy = (ball.vy / spd) * PHYSICS.kickMaxBallSpeed;
        }
        ball.vz = teammate ? 55 : 115;
        ball.lastTouchTeam = player.team;
        ball.stealImmunity = 0.12;
        this.grantEnergy(player, 10);

        spawnBurstParticles(this.state, this.config, ball.x, ball.y, teammate ? '#66d9e8' : '#ffd43b', 9, 140);
        sound.kick();
      } else {
        const distToBall = Math.hypot(ball.x - player.x, ball.y - player.y);
        const stealRad = player.isGoalkeeper ? PHYSICS.gkCatchRadius + 8 : PHYSICS.pokeStealRadius;
        if (distToBall <= stealRad) {
          if (!ball.owner || (ball.owner.team !== player.team && ball.stealImmunity <= 0)) {
            const prevOwner = ball.owner;
            ball.owner = null;
            ball.passTarget = null;
            ball.passAssistTimer = 0;
            if (prevOwner) {
              prevOwner.stunTimer = 0.22;
              prevOwner.pickupCooldown = 0.26;
            }
            const dx = ball.x - player.x;
            const dy = ball.y - player.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = dx / len;
            const ny = dy / len;

            ball.vx = nx * (PHYSICS.kickPower * 0.8);
            ball.vy = ny * (PHYSICS.kickPower * 0.8);
            ball.vz = 85;
            ball.lastTouchTeam = player.team;
            ball.stealImmunity = PHYSICS.stealImmunityTime;
            this.grantEnergy(player, 15);

            spawnBurstParticles(this.state, this.config, ball.x, ball.y, '#22b8cf', 8, 120);
            sound.kick();
          }
        }
      }
      return;
    }

    // C. SPEED DASH
    if (action === 'dash' && player.dashCooldown <= 0 && player.slideTimer <= 0) {
      const dirLen = Math.hypot(player.facingX, player.facingY) || 1;
      const speed = player.isGoalkeeper ? PHYSICS.gkDiveSpeed : PHYSICS.dashSpeed;
      player.vx = (player.facingX / dirLen) * speed;
      player.vy = (player.facingY / dirLen) * speed;
      player.dashTimer = PHYSICS.dashDuration;
      player.dashCooldown = PHYSICS.dashCooldown;

      spawnBurstParticles(this.state, this.config, player.x, player.y, '#66d9e8', 8, 110);
      sound.dash();
      return;
    }

    // D. SLIDE TACKLE
    if (action === 'slide' && player.slideCooldown <= 0 && player.slideTimer <= 0) {
      const dirLen = Math.hypot(player.facingX, player.facingY) || 1;
      player.vx = (player.facingX / dirLen) * PHYSICS.slideSpeed;
      player.vy = (player.facingY / dirLen) * PHYSICS.slideSpeed;
      player.slideTimer = PHYSICS.slideDuration;
      player.slideCooldown = PHYSICS.slideCooldown;

      spawnBurstParticles(this.state, this.config, player.x, player.y, '#d8f5a2', 10, 95);
      sound.slide();
    }
  }

  fireSpecialShot(player, powerMult, vzBoost, kind) {
    const ball = this.state.ball;
    const enemyGoalX = player.team === 'LEFT' ? this.pitch.right : this.pitch.left;
    const dx = enemyGoalX - player.x;
    const dy = this.pitch.centerY - player.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    player.facingX = nx;
    player.facingY = ny;
    player.fireShotReady = false;
    ball.owner = null;
    player.pickupCooldown = 0.32;
    ball.x = player.x + nx * (PHYSICS.playerRadius + PHYSICS.ballRadius + 6);
    ball.y = player.y + ny * (PHYSICS.playerRadius + PHYSICS.ballRadius + 6);
    ball.vx = nx * (PHYSICS.kickPower * powerMult);
    ball.vy = ny * (PHYSICS.kickPower * powerMult);
    ball.vz = vzBoost;
    ball.lastTouchTeam = player.team;
    ball.stealImmunity = 0.28;
    if (kind === 'meteor') ball.meteorTimer = 1.65;
    else ball.fireTimer = 1.45;
    this.state.screenShake = Math.max(this.state.screenShake, 0.22);
    spawnBurstParticles(this.state, this.config, ball.x, ball.y, kind === 'meteor' ? '#facc15' : '#fb923c', 18, 200);
    sound.kick();
  }

  triggerGoal(scoringSide) {
    if (this.state.screen !== 'PLAYING') return;

    this.state.scores[scoringSide]++;
    this.state.lastScoringTeam = scoringSide;
    this.state.netRipple[scoringSide === 'LEFT' ? 'RIGHT' : 'LEFT'] = 1.0;
    this.state.screenShake = this.config.specialEffects ? 0.36 : 0;
    this.state.crowdExcitement = 1.0;
    this.state.goalTimer = 2.6;
    this.state.fireworkSpawnTimer = 0.25;

    const palette = TEAM_PALETTE[scoringSide === 'LEFT' ? this.config.team1ColorIndex : this.config.team2ColorIndex] || TEAM_PALETTE[0];
    this.state.goalText = `¡GOL DE ${palette.name}!`;

    // Grant comeback power energy to conceding team
    for (const p of this.state.players) {
      if (p.team !== scoringSide) this.grantEnergy(p, 25);
    }

    spawnGoalConfetti(this.state, this.config, this.pitch, 130);
    launchFirework(this.state, this.config, this.pitch, scoringSide);
    launchFirework(this.state, this.config, this.pitch, scoringSide);
    sound.goalCelebration();

    this.setScreen('GOAL');
    this.callbacks.onGoal?.(scoringSide, this.state.goalText, this);
    this.callbacks.onHudTick?.(this);
  }

  checkWinConditionsAfterGoal() {
    const mode = GAME_MODES[this.config.modeIndex] || GAME_MODES[0];
    const target = TARGET_SCORES[this.config.targetScoreIndex] || 5;

    if (!this.storyPhase && mode.id === 'FIRST_TO_X') {
      if (this.state.scores.LEFT >= target || this.state.scores.RIGHT >= target) {
        this.finishMatch();
        return true;
      }
    } else if (!this.storyPhase && mode.id === 'GOLDEN_GOAL') {
      this.finishMatch();
      return true;
    }
    return false;
  }

  finishMatch() {
    this.setScreen('GAMEOVER');
    sound.whistle(true);
    const left = this.state.scores.LEFT;
    const right = this.state.scores.RIGHT;
    if (left > right) {
      spawnGoalConfetti(this.state, this.config, this.pitch, 110);
      launchFirework(this.state, this.config, this.pitch, 'LEFT');
    } else if (right > left) {
      spawnGoalConfetti(this.state, this.config, this.pitch, 110);
      launchFirework(this.state, this.config, this.pitch, 'RIGHT');
    }
    this.callbacks.onMatchEnd?.({
      modeKind: this.state.modeKind,
      storyPhase: this.storyPhase,
      scores: { ...this.state.scores },
      won: left > right,
      draw: left === right
    }, this);
  }

  update(dt, mpState = null) {
    if (this.state.screenShake > 0) this.state.screenShake = Math.max(0, this.state.screenShake - dt);
    this.state.netRipple.LEFT = Math.max(0, this.state.netRipple.LEFT - dt * 1.4);
    this.state.netRipple.RIGHT = Math.max(0, this.state.netRipple.RIGHT - dt * 1.4);
    this.state.crowdExcitement = Math.max(0.15, this.state.crowdExcitement - dt * 0.25);

    updateParticles(this.state, this.pitch, dt);

    if (this.state.screen === 'GOAL') {
      this.state.players.forEach(p => {
        p.celebratePhase = p.team === this.state.lastScoringTeam ? p.celebratePhase + dt * 12 : 0;
      });
      if (this.config.specialEffects) {
        this.state.fireworkSpawnTimer -= dt;
        if (this.state.fireworkSpawnTimer <= 0 && this.state.goalTimer > 0.65) {
          launchFirework(this.state, this.config, this.pitch, this.state.lastScoringTeam);
          this.state.fireworkSpawnTimer = 0.42;
        }
      }
      this.state.goalTimer -= dt;
      if (this.state.goalTimer <= 0) {
        if (!this.checkWinConditionsAfterGoal()) {
          this.resetPositionsForKickoff();
          this.setScreen('KICKOFF');
          this.callbacks.onKickoff?.(this);
        }
      }
      return;
    }

    if (this.state.screen !== 'PLAYING') return;

    const mode = GAME_MODES[this.config.modeIndex] || GAME_MODES[0];
    const hasTimer = this.storyPhase ? true : mode.duration > 0;
    if (hasTimer) {
      this.state.timeRemaining -= dt;
      if (this.state.timeRemaining <= 0) {
        this.state.timeRemaining = 0;
        this.finishMatch();
        return;
      }
    }

    const ball = this.state.ball;
    if (ball.stealImmunity > 0) ball.stealImmunity = Math.max(0, ball.stealImmunity - dt);
    if (ball.fireTimer > 0) ball.fireTimer = Math.max(0, ball.fireTimer - dt);
    if (ball.meteorTimer > 0) ball.meteorTimer = Math.max(0, ball.meteorTimer - dt);
    if (ball.passAssistTimer > 0) {
      ball.passAssistTimer = Math.max(0, ball.passAssistTimer - dt);
      if (ball.passAssistTimer <= 0) ball.passTarget = null;
    }

    const diffProfile = BOT_DIFFICULTIES[this.config.botDifficulty] || BOT_DIFFICULTIES.MEDIUM;
    const triggerBound = (pl, act) => this.triggerAction(pl, act);

    for (const p of this.state.players) {
      const dashRechargeMult = ball.owner === p ? PHYSICS.ballCarrierDashRechargeRate : 1.0;
      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt * dashRechargeMult);
      if (p.slideCooldown > 0) p.slideCooldown = Math.max(0, p.slideCooldown - dt);
      if (p.kickCooldown > 0) p.kickCooldown = Math.max(0, p.kickCooldown - dt);
      if (p.kickAnimTimer > 0) p.kickAnimTimer = Math.max(0, p.kickAnimTimer - dt);
      if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
      if (p.pickupCooldown > 0) p.pickupCooldown = Math.max(0, p.pickupCooldown - dt);
      if (p.powerActiveTimer > 0) p.powerActiveTimer = Math.max(0, p.powerActiveTimer - dt);
      if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
      if (p.frozenTimer > 0) p.frozenTimer = Math.max(0, p.frozenTimer - dt);
      if (p.speedBoostTimer > 0) p.speedBoostTimer = Math.max(0, p.speedBoostTimer - dt);

      if (p.kickCharging) {
        if (ball.owner !== p || p.stunTimer > 0 || p.recoveryTimer > 0) {
          p.kickCharging = false;
          p.kickChargeTime = 0;
        } else {
          p.kickChargeTime += dt;
          if (p.kickChargeTime >= 0.72) {
            this.releaseKickCharge(p);
          }
        }
      }

      if (this.config.powersEnabled && !p.isGoalkeeper && p.powerEnergy < 100) {
        p.powerEnergy = Math.min(100, p.powerEnergy + dt * 11);
      }

      if (p.magnetTimer > 0 && !ball.owner) {
        const mdx = p.x - ball.x;
        const mdy = p.y - ball.y;
        const mDist = Math.hypot(mdx, mdy);
        if (mDist > 8 && mDist < 260) {
          ball.vx += (mdx / mDist) * 780 * dt;
          ball.vy += (mdy / mDist) * 780 * dt;
        }
      }

      if (p.isBot && p.stunTimer <= 0 && p.recoveryTimer <= 0 && p.slideTimer <= 0) {
        updateBotAI(p, this.state, this.pitch, this.config, dt, triggerBound);
      }

      if (p.slideTimer > 0) {
        p.slideTimer -= dt;
        p.vx *= Math.pow(0.18, dt);
        p.vy *= Math.pow(0.18, dt);
        if (Math.random() < 0.55) spawnBurstParticles(this.state, this.config, p.x, p.y + 6, '#b2f2bb', 1, 45);
        if (ball.owner && ball.owner.team !== p.team && ball.stealImmunity <= 0) {
          const victim = ball.owner;
          const distBall = Math.hypot(ball.x - p.x, ball.y - p.y);
          const distVictim = Math.hypot(victim.x - p.x, victim.y - p.y);
          if (distBall <= PHYSICS.slideStealRadius || distVictim <= PHYSICS.slideStealRadius) {
            const dirLen = Math.hypot(p.facingX, p.facingY) || 1;
            this.performSlideTackleSteal(p, victim, p.facingX / dirLen, p.facingY / dirLen);
          }
        }
        if (p.slideTimer <= 0) p.recoveryTimer = PHYSICS.slideRecovery;
      } else if (p.dashTimer > 0) {
        p.dashTimer -= dt;
        if (ball.owner && ball.owner.team !== p.team && ball.stealImmunity <= 0 && p.pickupCooldown <= 0) {
          const victim = ball.owner;
          const distBall = Math.hypot(ball.x - p.x, ball.y - p.y);
          const distVictim = Math.hypot(victim.x - p.x, victim.y - p.y);
          if (distBall <= PHYSICS.dribbleStealRadius || distVictim <= PHYSICS.dribbleStealRadius) {
            this.performDribbleRegateSteal(p, victim);
          }
        }
      } else if (p.recoveryTimer > 0) {
        p.recoveryTimer -= dt;
        p.vx *= Math.pow(0.05, dt);
        p.vy *= Math.pow(0.05, dt);
      } else if (p.stunTimer > 0) {
        p.vx *= Math.pow(0.08, dt);
        p.vy *= Math.pow(0.08, dt);
      } else {
        let ix = 0;
        let iy = 0;

        if (p.isBot) {
          ix = p.aiMoveX;
          iy = p.aiMoveY;
        } else if (mpState && mpState.active && mpState.isHost && p.onlineSlot !== mpState.localSlot && p.onlineSlot >= 0) {
          const remote = mpState.remoteInputs[p.onlineSlot] || { x: 0, y: 0 };
          ix = remote.x;
          iy = remote.y;
        } else if (p.controls) {
          if (this.keysDown.has(p.controls.left)) ix -= 1;
          if (this.keysDown.has(p.controls.right)) ix += 1;
          if (this.keysDown.has(p.controls.up)) iy -= 1;
          if (this.keysDown.has(p.controls.down)) iy += 1;
          if (this.state.modeKind !== 'LOCAL' || this.config.p2Mode === 'OFF') {
            if (this.keysDown.has('ArrowLeft')) ix -= 1;
            if (this.keysDown.has('ArrowRight')) ix += 1;
            if (this.keysDown.has('ArrowUp')) iy -= 1;
            if (this.keysDown.has('ArrowDown')) iy += 1;
          }
          ix = Math.max(-1, Math.min(1, ix));
          iy = Math.max(-1, Math.min(1, iy));
          if (ix === 0 && iy === 0 && this.gamepadInput?.active && (p.index === 0 || (mpState?.active && p.onlineSlot === mpState.localSlot))) {
            ix = this.gamepadInput.x;
            iy = this.gamepadInput.y;
          }
        }

        if (ix !== 0 || iy !== 0) {
          const len = Math.hypot(ix, iy);
          ix /= len;
          iy /= len;
          p.facingX = ix;
          p.facingY = iy;
          const accelBoost = p.speedBoostTimer > 0 ? 1.48 : (p.frozenTimer > 0 ? 0.45 : 1.0);
          p.vx += ix * PHYSICS.playerAccel * accelBoost * dt;
          p.vy += iy * PHYSICS.playerAccel * accelBoost * dt;
        } else {
          const damp = Math.exp(-PHYSICS.playerFriction * dt);
          p.vx *= damp;
          p.vy *= damp;
        }

        const botSpeedFactor = p.isGoalkeeper
          ? diffProfile.gkSpeedMult
          : (p.isBot ? diffProfile.speedMult : 1.0);
        const statusMult = (p.speedBoostTimer > 0 ? 1.46 : 1.0)
          * (p.frozenTimer > 0 ? 0.5 : 1.0)
          * (p.kickCharging ? 0.86 : 1.0);

        const effectiveMaxSpeed = ((ball.owner === p)
          ? PHYSICS.playerMaxSpeed * PHYSICS.ballCarrierSpeedMult
          : PHYSICS.playerMaxSpeed) * botSpeedFactor * statusMult;

        const speed = Math.hypot(p.vx, p.vy);
        if (speed > effectiveMaxSpeed) {
          p.vx = (p.vx / speed) * effectiveMaxSpeed;
          p.vy = (p.vy / speed) * effectiveMaxSpeed;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const curSpeed = Math.hypot(p.vx, p.vy);
      if (curSpeed > 18 && p.slideTimer <= 0) {
        p.runCycle += curSpeed * dt * 0.08;
        if (p.outfit?.boots?.trail && Math.random() < 0.25) {
          spawnBurstParticles(this.state, this.config, p.x, p.y + 10, p.outfit.boots.trail, 1, 35);
        }
      } else {
        p.runCycle = 0;
      }

      this.constrainPlayerToPitch(p);
    }

    for (let i = 0; i < this.state.players.length; i++) {
      for (let j = i + 1; j < this.state.players.length; j++) {
        this.resolvePlayerCollision(this.state.players[i], this.state.players[j]);
      }
    }

    if (ball.owner) {
      const owner = ball.owner;
      const dirLen = Math.hypot(owner.facingX, owner.facingY) || 1;
      const fx = owner.facingX / dirLen;
      const fy = owner.facingY / dirLen;

      ball.x = owner.x + fx * PHYSICS.dribbleHoldDist;
      ball.y = owner.y + fy * PHYSICS.dribbleHoldDist + 3;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.z = 0;
      ball.spinAngle += Math.hypot(owner.vx, owner.vy) * dt * 0.08;

      if (this.checkBallGoalOrWalls(ball)) return;
    } else {
      if (ball.passTarget && ball.passAssistTimer > 0) {
        const dx = ball.passTarget.x - ball.x;
        const dy = ball.passTarget.y - ball.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6 && dist < 360) {
          const spd = Math.hypot(ball.vx, ball.vy);
          const targetVx = (dx / dist) * spd;
          const targetVy = (dy / dist) * spd;
          ball.vx += (targetVx - ball.vx) * Math.min(1, dt * 7.5);
          ball.vy += (targetVy - ball.vy) * Math.min(1, dt * 7.5);
        }
      }

      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      if (ball.fireTimer > 0 && Math.random() < 0.65) {
        spawnBurstParticles(this.state, this.config, ball.x, ball.y - ball.z, '#fb923c', 1, 55);
      } else if (ball.meteorTimer > 0 && Math.random() < 0.8) {
        spawnBurstParticles(this.state, this.config, ball.x, ball.y - ball.z, '#facc15', 2, 75);
      }

      if (ball.z > 0 || ball.vz > 0) {
        ball.z += ball.vz * dt;
        ball.vz -= 480 * dt;
        if (ball.z <= 0) {
          ball.z = 0;
          ball.vz = Math.abs(ball.vz) > 45 ? -ball.vz * 0.45 : 0;
        }
      }

      const damp = Math.exp(-PHYSICS.ballFriction * dt);
      ball.vx *= damp;
      ball.vy *= damp;
      const bSpeed = Math.hypot(ball.vx, ball.vy);
      if (bSpeed < 6) {
        ball.vx = 0;
        ball.vy = 0;
      }
      ball.spinAngle += bSpeed * dt * 0.09;

      if (this.checkBallGoalOrWalls(ball)) return;

      for (const p of this.state.players) {
        if (p.stunTimer > 0 || p.pickupCooldown > 0) continue;
        const dist = Math.hypot(ball.x - p.x, ball.y - p.y);
        const pickupRadius = p.isGoalkeeper
          ? PHYSICS.gkCatchRadius
          : (PHYSICS.playerRadius + PHYSICS.ballRadius + 3);

        if (dist <= pickupRadius && ball.z < 22) {
          if (ball.meteorTimer > 0 && p.team !== ball.lastTouchTeam && !p.isGoalkeeper) continue;
          if (p.slideTimer > 0) {
            const dirLen = Math.hypot(p.facingX, p.facingY) || 1;
            ball.vx = (p.facingX / dirLen) * (PHYSICS.kickPower * 0.72);
            ball.vy = (p.facingY / dirLen) * (PHYSICS.kickPower * 0.72);
            ball.lastTouchTeam = p.team;
            ball.passTarget = null;
            ball.passAssistTimer = 0;
            sound.kick();
          } else {
            const wasFastShot = bSpeed > 260 && p.isGoalkeeper && ball.lastTouchTeam !== p.team;
            ball.owner = p;
            ball.passTarget = null;
            ball.passAssistTimer = 0;
            ball.vx = 0;
            ball.vy = 0;
            ball.z = 0;
            ball.vz = 0;
            ball.fireTimer = 0;
            ball.meteorTimer = 0;
            ball.lastTouchTeam = p.team;
            if (wasFastShot) {
              p.gkSaveAnim = 0.4;
              ball.stealImmunity = 0.45;
              spawnBurstParticles(this.state, this.config, p.x, p.y, '#ffd43b', 12, 130);
              sound.gkSave();
            }
            break;
          }
        }
      }
    }

    this.callbacks.onHudTick?.(this);
  }

  resolvePlayerCollision(p1, p2) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    const minDist = PHYSICS.playerRadius * 2;

    if (dist > 0 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) * 0.5;

      p1.x -= nx * overlap;
      p1.y -= ny * overlap;
      p2.x += nx * overlap;
      p2.y += ny * overlap;

      if (p1.slideTimer > 0 && p1.team !== p2.team) this.performSlideTackleSteal(p1, p2, nx, ny);
      if (p2.slideTimer > 0 && p2.team !== p1.team) this.performSlideTackleSteal(p2, p1, -nx, -ny);

      const rvx = p2.vx - p1.vx;
      const rvy = p2.vy - p1.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal < 0) {
        const impulse = -(1 + PHYSICS.playerBounce) * velAlongNormal * 0.5;
        p1.vx -= impulse * nx;
        p1.vy -= impulse * ny;
        p2.vx += impulse * nx;
        p2.vy += impulse * ny;
      }

      this.constrainPlayerToPitch(p1);
      this.constrainPlayerToPitch(p2);
    }
  }

  performSlideTackleSteal(tackler, target, nx, ny) {
    const ball = this.state.ball;
    if (ball.owner !== target || ball.stealImmunity > 0) return;

    ball.owner = null;
    ball.passTarget = null;
    ball.passAssistTimer = 0;
    ball.x = tackler.x + nx * (PHYSICS.playerRadius + PHYSICS.ballRadius + 6);
    ball.y = tackler.y + ny * (PHYSICS.playerRadius + PHYSICS.ballRadius + 6);
    ball.vx = nx * 215 + (Math.random() - 0.5) * 45;
    ball.vy = ny * 215 + (Math.random() - 0.5) * 45;
    ball.vz = 85;
    ball.stealImmunity = PHYSICS.stealImmunityTime;
    ball.lastTouchTeam = tackler.team;
    this.grantEnergy(tackler, 18);

    target.stunTimer = 0.42;
    target.pickupCooldown = 0.45;
    target.vx = nx * 150;
    target.vy = ny * 150;

    spawnBurstParticles(this.state, this.config, ball.x, ball.y, '#ff922b', 14, 155);
    sound.bump();
  }

  performDribbleRegateSteal(stealer, target) {
    const ball = this.state.ball;
    if (ball.owner !== target || ball.stealImmunity > 0) return;

    ball.owner = stealer;
    ball.passTarget = null;
    ball.passAssistTimer = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.stealImmunity = PHYSICS.stealImmunityTime + 0.1;
    ball.lastTouchTeam = stealer.team;
    this.grantEnergy(stealer, 16);

    target.stunTimer = 0.3;
    target.pickupCooldown = 0.4;
    target.vx *= 0.35;
    target.vy *= 0.35;

    spawnBurstParticles(this.state, this.config, stealer.x, stealer.y, '#22b8cf', 12, 145);
    sound.dash();
  }

  constrainPlayerToPitch(p) {
    const r = PHYSICS.playerRadius;
    if (p.x - r < this.pitch.left) { p.x = this.pitch.left + r; p.vx = 0; }
    if (p.x + r > this.pitch.right) { p.x = this.pitch.right - r; p.vx = 0; }
    if (p.y - r < this.pitch.top) { p.y = this.pitch.top + r; p.vy = 0; }
    if (p.y + r > this.pitch.bottom) { p.y = this.pitch.bottom - r; p.vy = 0; }

    if (p.isGoalkeeper) {
      const penTop = this.pitch.centerY - this.pitch.penaltyHeight / 2 + r;
      const penBot = this.pitch.centerY + this.pitch.penaltyHeight / 2 - r;
      if (p.y < penTop) { p.y = penTop; p.vy = 0; }
      if (p.y > penBot) { p.y = penBot; p.vy = 0; }

      if (p.team === 'LEFT') {
        const maxGkX = this.pitch.left + this.pitch.penaltyWidth - r;
        if (p.x > maxGkX) { p.x = maxGkX; p.vx = 0; }
      } else {
        const minGkX = this.pitch.right - this.pitch.penaltyWidth + r;
        if (p.x < minGkX) { p.x = minGkX; p.vx = 0; }
      }
    }
  }

  checkBallGoalOrWalls(ball) {
    const r = PHYSICS.ballRadius;
    const inGoalY = ball.y > this.pitch.goalTop + r * 0.5 && ball.y < this.pitch.goalBottom - r * 0.5;

    if (inGoalY && ball.x + r < this.pitch.left) {
      ball.owner = null;
      this.triggerGoal('RIGHT');
      return true;
    }

    if (inGoalY && ball.x - r > this.pitch.right) {
      ball.owner = null;
      this.triggerGoal('LEFT');
      return true;
    }

    const posts = [
      { x: this.pitch.left, y: this.pitch.goalTop },
      { x: this.pitch.left, y: this.pitch.goalBottom },
      { x: this.pitch.right, y: this.pitch.goalTop },
      { x: this.pitch.right, y: this.pitch.goalBottom }
    ];
    for (const post of posts) {
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const dist = Math.hypot(dx, dy);
      const minD = r + 5;
      if (dist > 0 && dist < minD) {
        const nx = dx / dist;
        const ny = dy / dist;
        ball.x = post.x + nx * minD;
        ball.y = post.y + ny * minD;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx = (ball.vx - 2 * dot * nx) * PHYSICS.ballPostRestitution;
          ball.vy = (ball.vy - 2 * dot * ny) * PHYSICS.ballPostRestitution;
          sound.bounce();
        }
      }
    }

    if (ball.y - r < this.pitch.top) {
      ball.y = this.pitch.top + r;
      if (ball.vy < 0) { ball.vy = -ball.vy * PHYSICS.ballWallRestitution; sound.bounce(); }
    } else if (ball.y + r > this.pitch.bottom) {
      ball.y = this.pitch.bottom - r;
      if (ball.vy > 0) { ball.vy = -ball.vy * PHYSICS.ballWallRestitution; sound.bounce(); }
    }

    if (!inGoalY) {
      if (ball.x - r < this.pitch.left) {
        ball.x = this.pitch.left + r;
        if (ball.vx < 0) { ball.vx = -ball.vx * PHYSICS.ballWallRestitution; sound.bounce(); }
      } else if (ball.x + r > this.pitch.right) {
        ball.x = this.pitch.right - r;
        if (ball.vx > 0) { ball.vx = -ball.vx * PHYSICS.ballWallRestitution; sound.bounce(); }
      }
    }

    return false;
  }

  serializeSnapshot(serverNow) {
    const playerFields = [
      'vx', 'vy', 'facingX', 'facingY', 'dashTimer', 'dashCooldown',
      'slideTimer', 'slideCooldown', 'recoveryTimer', 'kickCooldown', 'kickAnimTimer',
      'stunTimer', 'pickupCooldown', 'gkSaveAnim', 'runCycle', 'celebratePhase',
      'powerEnergy', 'powerActiveTimer', 'frozenTimer', 'speedBoostTimer', 'magnetTimer'
    ];
    return {
      ts: serverNow,
      screen: this.state.screen,
      pitchId: this.pitch.id || 'NORMAL',
      timeRemaining: r1(this.state.timeRemaining),
      scores: this.state.scores,
      lastScoringTeam: this.state.lastScoringTeam,
      goalText: this.state.goalText,
      goalTimer: r2(this.state.goalTimer),
      netRipple: { LEFT: r2(this.state.netRipple.LEFT), RIGHT: r2(this.state.netRipple.RIGHT) },
      screenShake: r2(this.state.screenShake),
      players: this.state.players.map(p => {
        const item = {
          index: p.index,
          team: p.team,
          isBot: p.isBot,
          isGoalkeeper: p.isGoalkeeper,
          isBoss: p.isBoss,
          role: p.role,
          label: p.label,
          onlineSlot: p.onlineSlot,
          powerId: p.powerId,
          x: r2(p.x),
          y: r2(p.y),
          kickChargeTime: r2(p.kickChargeTime)
        };
        playerFields.forEach(k => { item[k] = r1(p[k]); });
        return item;
      }),
      ball: this.state.ball ? {
        x: r2(this.state.ball.x), y: r2(this.state.ball.y),
        vx: r1(this.state.ball.vx), vy: r1(this.state.ball.vy),
        z: r1(this.state.ball.z), vz: r1(this.state.ball.vz),
        owner: this.state.ball.owner ? this.state.ball.owner.index : -1,
        passTarget: this.state.ball.passTarget ? this.state.ball.passTarget.index : -1,
        lastTouchTeam: this.state.ball.lastTouchTeam,
        spinAngle: r2(this.state.ball.spinAngle),
        fireTimer: r2(this.state.ball.fireTimer),
        meteorTimer: r2(this.state.ball.meteorTimer)
      } : null
    };
  }

  applySnapshot(snap, roomPlayers = null) {
    if (!snap || !snap.players || !snap.ball) return;
    const preset = PITCH_PRESETS[snap.pitchId] || PITCH_PRESETS.NORMAL;
    this.applyPitchPreset(preset);

    const prevScreen = this.state.screen;
    this.state.timeRemaining = Number(snap.timeRemaining) || 0;
    this.state.scores = snap.scores || { LEFT: 0, RIGHT: 0 };
    this.state.lastScoringTeam = snap.lastScoringTeam || null;
    this.state.goalText = snap.goalText || '';
    this.state.goalTimer = Number(snap.goalTimer) || 0;
    this.state.netRipple = snap.netRipple || { LEFT: 0, RIGHT: 0 };
    this.state.screenShake = Number(snap.screenShake) || 0;

    const isNewRoster = this.state.players.length !== snap.players.length;
    if (isNewRoster) {
      this.state.players = snap.players.map((data, i) => {
        const rp = roomPlayers && data.onlineSlot >= 0 ? roomPlayers[String(data.onlineSlot)] : null;
        return new Player(i, data.team, null, !!data.isBot, {
          isGoalkeeper: !!data.isGoalkeeper,
          isBoss: !!data.isBoss,
          role: data.role || 'MID',
          label: data.label || (data.isGoalkeeper ? 'GK' : 'BOT'),
          onlineSlot: typeof data.onlineSlot === 'number' ? data.onlineSlot : -1,
          outfit: rp?.outfit || {},
          powerId: data.powerId || rp?.powerId || 'lightning_dash'
        });
      });
    }

    const fields = [
      'vx', 'vy', 'facingX', 'facingY', 'dashTimer', 'dashCooldown',
      'slideTimer', 'slideCooldown', 'recoveryTimer', 'kickCooldown', 'kickAnimTimer',
      'stunTimer', 'pickupCooldown', 'gkSaveAnim', 'runCycle', 'celebratePhase',
      'powerEnergy', 'powerActiveTimer', 'frozenTimer', 'speedBoostTimer', 'magnetTimer',
      'kickChargeTime'
    ];

    snap.players.forEach((data, i) => {
      const p = this.state.players[i];
      if (!p || !data) return;
      p.team = data.team;
      p.isBot = !!data.isBot;
      p.isGoalkeeper = !!data.isGoalkeeper;
      p.label = data.label || p.label;
      p.powerId = data.powerId || p.powerId;
      if (Number.isFinite(data.x) && Number.isFinite(data.y)) {
        if (isNewRoster || !Number.isFinite(p.netX) || prevScreen !== (snap.screen || this.state.screen)) {
          p.x = data.x;
          p.y = data.y;
        }
        p.netX = data.x;
        p.netY = data.y;
      }
      fields.forEach(k => { if (Number.isFinite(data[k])) p[k] = data[k]; });
      p.kickCharging = (p.kickChargeTime || 0) > 0;
    });

    const isNewBall = !this.state.ball;
    if (isNewBall) this.state.ball = new Ball(this.pitch.centerX, this.pitch.centerY);
    const b = snap.ball;
    ['vx', 'vy', 'z', 'vz', 'spinAngle', 'fireTimer', 'meteorTimer'].forEach(k => {
      if (Number.isFinite(b[k])) this.state.ball[k] = b[k];
    });
    if (Number.isFinite(b.x) && Number.isFinite(b.y)) {
      if (isNewBall || !Number.isFinite(this.state.ball.netX) || prevScreen !== (snap.screen || this.state.screen)) {
        this.state.ball.x = b.x;
        this.state.ball.y = b.y;
      }
      this.state.ball.netX = b.x;
      this.state.ball.netY = b.y;
    }
    this.state.ball.owner = b.owner >= 0 ? this.state.players[b.owner] || null : null;
    this.state.ball.passTarget = b.passTarget >= 0 ? this.state.players[b.passTarget] || null : null;
    this.state.ball.lastTouchTeam = b.lastTouchTeam || null;

    const nextScreen = snap.screen || this.state.screen;
    if (prevScreen !== nextScreen) {
      this.setScreen(nextScreen);
      if (nextScreen === 'GOAL') {
        spawnGoalConfetti(this.state, this.config, this.pitch, 110);
        launchFirework(this.state, this.config, this.pitch, this.state.lastScoringTeam);
        sound.goalCelebration();
      } else if (nextScreen === 'GAMEOVER') {
        sound.whistle(true);
      }
    }
    this.callbacks.onHudTick?.(this);
  }

  interpolate(dt, mpState = null) {
    updateParticles(this.state, this.pitch, dt);
    const blend = Math.min(1, dt * 24);
    const isPlaying = this.state.screen === 'PLAYING';
    const c0 = this.config.controls?.[0];

    for (const p of this.state.players) {
      if (isPlaying && Number.isFinite(p.netX) && Number.isFinite(p.netY)) {
        // Velocity dead-reckoning between network ticks prevents 30Hz step stutter
        p.netX = Math.max(this.pitch.left - 12, Math.min(this.pitch.right + 12, p.netX + (p.vx || 0) * dt * 0.88));
        p.netY = Math.max(this.pitch.top - 12, Math.min(this.pitch.bottom + 12, p.netY + (p.vy || 0) * dt * 0.88));
      }

      if (Number.isFinite(p.netX) && Number.isFinite(p.netY)) {
        const dist = Math.hypot(p.netX - p.x, p.netY - p.y);
        if (dist > 140) {
          p.x = p.netX;
          p.y = p.netY;
        } else {
          p.x += (p.netX - p.x) * blend;
          p.y += (p.netY - p.y) * blend;
        }
      }

      if (isPlaying) {
        // Zero-latency local facing feel for the remote player
        if (!p.isBot && mpState?.active && p.onlineSlot === mpState.localSlot && c0) {
          let lx = 0;
          let ly = 0;
          if (this.keysDown.has(c0.left) || this.keysDown.has('ArrowLeft')) lx -= 1;
          if (this.keysDown.has(c0.right) || this.keysDown.has('ArrowRight')) lx += 1;
          if (this.keysDown.has(c0.up) || this.keysDown.has('ArrowUp')) ly -= 1;
          if (this.keysDown.has(c0.down) || this.keysDown.has('ArrowDown')) ly += 1;
          if (lx === 0 && ly === 0 && this.gamepadInput?.active) {
            lx = this.gamepadInput.x;
            ly = this.gamepadInput.y;
          }
          if (lx !== 0 || ly !== 0) {
            const lLen = Math.hypot(lx, ly) || 1;
            p.facingX = lx / lLen;
            p.facingY = ly / lLen;
          }
        }
        const spd = Math.hypot(p.vx || 0, p.vy || 0);
        p.runCycle = spd > 18 && p.slideTimer <= 0 ? p.runCycle + spd * dt * 0.08 : 0;
      }
    }

    const ball = this.state.ball;
    if (ball) {
      if (isPlaying && ball.owner) {
        const owner = ball.owner;
        const dirLen = Math.hypot(owner.facingX, owner.facingY) || 1;
        ball.x = owner.x + (owner.facingX / dirLen) * PHYSICS.dribbleHoldDist;
        ball.y = owner.y + (owner.facingY / dirLen) * PHYSICS.dribbleHoldDist + 3;
        ball.netX = ball.x;
        ball.netY = ball.y;
        ball.spinAngle += Math.hypot(owner.vx || 0, owner.vy || 0) * dt * 0.08;
      } else if (Number.isFinite(ball.netX) && Number.isFinite(ball.netY)) {
        if (isPlaying) {
          ball.netX += (ball.vx || 0) * dt * 0.9;
          ball.netY += (ball.vy || 0) * dt * 0.9;
          ball.spinAngle += Math.hypot(ball.vx || 0, ball.vy || 0) * dt * 0.08;
        }
        const bDist = Math.hypot(ball.netX - ball.x, ball.netY - ball.y);
        if (bDist > 160) {
          ball.x = ball.netX;
          ball.y = ball.netY;
        } else {
          ball.x += (ball.netX - ball.x) * Math.min(1, dt * 26);
          ball.y += (ball.netY - ball.y) * Math.min(1, dt * 26);
        }
      }
    }
  }
}
