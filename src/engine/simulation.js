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
import { createCinemaState, triggerCinema, updateCinema } from './cinema.js';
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
      lastScorerName: '',
      goalText: '',
      goalTimer: 0,
      fireworkSpawnTimer: 0,
      netRipple: { LEFT: 0, RIGHT: 0 },
      screenShake: 0,
      crowdExcitement: 0,
      cinema: createCinemaState(),
      matchStats: { shotsL: 0, shotsR: 0, powersL: 0, powersR: 0, stealsL: 0, stealsR: 0, scorers: {} },
      mvpName: '',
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
    this._snapCounter = 0;
    this._lastSnapSeq = 0;
    this._lastAppliedCinemaSeq = 0;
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
    this.state.lastScorerName = '';
    this.state.goalText = '';
    this.state.timeRemaining = storyPhase ? storyPhase.duration : mode.duration;
    this.state.particles = [];
    this.state.shockwaves = [];
    this.state.confetti = [];
    this.state.fireworks = [];
    this.state.netRipple = { LEFT: 0, RIGHT: 0 };
    this.state.screenShake = 0;
    this.state.crowdExcitement = 0.15;
    this.state.cinema = createCinemaState();
    this.state.matchStats = { shotsL: 0, shotsR: 0, powersL: 0, powersR: 0, stealsL: 0, stealsR: 0, scorers: {} };
    this.state.mvpName = '';
    this._snapCounter = 0;
    this._lastSnapSeq = 0;
    this._lastAppliedCinemaSeq = 0;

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
    if (player.fireShotReady) {
      this.triggerAction(player, 'kick');
      return;
    }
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
      if (player.team === 'LEFT') this.state.matchStats.powersL++;
      else this.state.matchStats.powersR++;
      sound.powerActivate();
      spawnBurstParticles(this.state, this.config, player.x, player.y, powerDef.color, 18, 175);

      if (powerDef.id === 'lightning_dash') {
        player.speedBoostTimer = 2.6;
        player.dashTimer = 0.28;
        player.lightningStealCd = 0;
        const len = Math.hypot(player.facingX, player.facingY) || 1;
        player.vx = (player.facingX / len) * (PHYSICS.dashSpeed * 1.18);
        player.vy = (player.facingY / len) * (PHYSICS.dashSpeed * 1.18);
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#38bdf8', 95);
        const inAttackHalf = player.team === 'LEFT' ? player.x >= this.pitch.centerX : player.x <= this.pitch.centerX;
        if (ball.owner === player && inAttackHalf) {
          triggerCinema(this.state, this.pitch, {
            kind: 'power_dash',
            focusX: player.x,
            focusY: player.y,
            zoom: 1.2,
            duration: 0.48,
            slowMo: 0.42,
            title: 'TURBO RELÁMPAGO',
            subtitle: player.label,
            accent: '#38bdf8',
            actor: player
          });
        }
      } else if (powerDef.id === 'fire_shot') {
        player.fireShotReady = true;
        player.fireShotTimer = 8.0;
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#fb923c', 95);
        if (ball.owner === player) {
          this.fireSpecialShot(player, 1.68, 120, 'fire');
        } else {
          triggerCinema(this.state, this.pitch, {
            kind: 'power_fire',
            focusX: player.x,
            focusY: player.y,
            zoom: 1.22,
            duration: 0.5,
            slowMo: 0.36,
            title: 'TIRO DE FUEGO',
            subtitle: player.label,
            accent: '#fb923c',
            actor: player
          });
        }
      } else if (powerDef.id === 'frost_tackle') {
        const fLen = Math.hypot(player.facingX, player.facingY) || 1;
        player.vx = (player.facingX / fLen) * (PHYSICS.dashSpeed * 0.92);
        player.vy = (player.facingY / fLen) * (PHYSICS.dashSpeed * 0.92);
        player.dashTimer = 0.22;
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#67e8f9', 185);
        let hitCount = 0;
        for (const opp of this.state.players) {
          const dist = Math.hypot(opp.x - player.x, opp.y - player.y);
          if (opp.team !== player.team && dist <= 185) {
            opp.frozenTimer = 2.6;
            opp.vx *= 0.25;
            opp.vy *= 0.25;
            hitCount++;
            if (ball.owner === opp && ball.stealImmunity <= 0) {
              if (opp.isGoalkeeper) {
                ball.owner = null;
                opp.pickupCooldown = 0.3;
                ball.stealImmunity = 0.2;
                ball.vx = (player.x - opp.x) * 0.8;
                ball.vy = (player.y - opp.y) * 0.8;
              } else if (dist <= 118) {
                ball.owner = player;
                ball.lastTouchTeam = player.team;
                ball.lastTouchPlayerName = player.label;
                ball.stealImmunity = 0.4;
              }
            }
          }
        }
        triggerCinema(this.state, this.pitch, {
          kind: 'power_frost',
          focusX: player.x,
          focusY: player.y,
          zoom: hitCount > 0 ? 1.24 : 1.18,
          duration: 0.56,
          slowMo: 0.32,
          title: 'BARRIDA GLACIAL',
          subtitle: player.label,
          accent: '#67e8f9',
          actor: player
        });
      } else if (powerDef.id === 'ball_magnet') {
        player.magnetTimer = 2.8;
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#c084fc', 165);
        if (ball.owner && ball.owner.team !== player.team && !ball.owner.isGoalkeeper && ball.stealImmunity <= 0) {
          const prevOwner = ball.owner;
          const bDist = Math.hypot(ball.x - player.x, ball.y - player.y);
          if (bDist <= 135 && bDist > 0) {
            ball.owner = null;
            prevOwner.pickupCooldown = 0.35;
            ball.stealImmunity = 0.18;
            ball.vx = ((player.x - ball.x) / bDist) * 260;
            ball.vy = ((player.y - ball.y) / bDist) * 260;
            if (player.team === 'LEFT') this.state.matchStats.stealsL++;
            else this.state.matchStats.stealsR++;
            spawnBurstParticles(this.state, this.config, ball.x, ball.y, '#c084fc', 12, 140);
          }
        }
        if (!ball.owner && Math.hypot(ball.x - player.x, ball.y - player.y) <= 240) {
          triggerCinema(this.state, this.pitch, {
            kind: 'power_magnet',
            focusX: (player.x + ball.x) * 0.5,
            focusY: (player.y + ball.y) * 0.5,
            zoom: 1.18,
            duration: 0.45,
            slowMo: 0.48,
            title: 'IMÁN DE BALÓN',
            subtitle: player.label,
            accent: '#c084fc',
            actor: player
          });
        }
      } else if (powerDef.id === 'shockwave') {
        this.state.screenShake = Math.max(this.state.screenShake, 0.25);
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#4ade80', 190);
        let stoleFromCarrier = false;
        for (const opp of this.state.players) {
          if (opp.team === player.team) continue;
          const dx = opp.x - player.x;
          const dy = opp.y - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 190 && dist > 0) {
            opp.vx = (dx / dist) * 350;
            opp.vy = (dy / dist) * 350;
            opp.stunTimer = 0.75;
            if (ball.owner === opp) {
              ball.owner = null;
              opp.pickupCooldown = 0.4;
              ball.stealImmunity = 0.12;
              ball.vx = (-dx / dist) * 110;
              ball.vy = (-dy / dist) * 110;
              stoleFromCarrier = true;
              if (player.team === 'LEFT') this.state.matchStats.stealsL++;
              else this.state.matchStats.stealsR++;
            }
          }
        }
        if (!ball.owner && !stoleFromCarrier) {
          const bDist = Math.hypot(ball.x - player.x, ball.y - player.y);
          if (bDist <= 175 && bDist > 0) {
            const enemyDir = player.team === 'LEFT' ? 1 : -1;
            const kx = ((ball.x - player.x) / bDist) * 0.65 + enemyDir * 0.35;
            const ky = (ball.y - player.y) / bDist * 0.65;
            const kLen = Math.hypot(kx, ky) || 1;
            ball.vx = (kx / kLen) * (PHYSICS.kickPower * 0.75);
            ball.vy = (ky / kLen) * (PHYSICS.kickPower * 0.75);
            ball.lastTouchTeam = player.team;
            ball.lastTouchPlayerName = player.label;
          }
        }
        triggerCinema(this.state, this.pitch, {
          kind: 'power_shock',
          focusX: player.x,
          focusY: player.y,
          zoom: 1.24,
          duration: 0.56,
          slowMo: 0.3,
          title: 'ONDA DE CHOQUE',
          subtitle: player.label,
          accent: '#4ade80',
          actor: player
        });
      } else if (powerDef.id === 'meteor_strike') {
        this.state.screenShake = Math.max(this.state.screenShake, 0.32);
        spawnShockwaveRing(this.state, this.config, player.x, player.y, '#facc15', 140);
        const distToBall = Math.hypot(ball.x - player.x, ball.y - player.y);
        if (ball.owner === player || (!ball.owner && distToBall < 95)) {
          this.fireSpecialShot(player, 1.88, 225, 'meteor');
        } else {
          player.fireShotReady = true;
          player.fireShotTimer = 8.0;
          triggerCinema(this.state, this.pitch, {
            kind: 'power_meteor',
            focusX: player.x,
            focusY: player.y,
            zoom: 1.24,
            duration: 0.52,
            slowMo: 0.35,
            title: 'METEORO CARGADO',
            subtitle: player.label,
            accent: '#facc15',
            actor: player
          });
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

        const isLobClear = Boolean(player.lobClear);
        player.lobClear = false;
        const teammate = isLobClear ? null : this.findBestPassTeammate(player);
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
          kickSpeed = player.isGoalkeeper
            ? PHYSICS.kickPower * (isLobClear ? 0.96 : 1.05)
            : PHYSICS.kickPower;
          ball.passTarget = null;
          ball.passAssistTimer = 0;
          if (!player.isGoalkeeper) {
            if (player.team === 'LEFT') this.state.matchStats.shotsL++;
            else this.state.matchStats.shotsR++;
          }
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
        ball.vz = isLobClear ? 205 : (teammate ? 55 : 115);
        ball.lastTouchTeam = player.team;
        ball.lastTouchPlayerName = player.label;
        ball.stealImmunity = isLobClear ? 0.3 : 0.12;
        this.grantEnergy(player, 10);

        if (!teammate && !player.isGoalkeeper) {
          const mode = GAME_MODES[this.config.modeIndex] || GAME_MODES[0];
          const target = TARGET_SCORES[this.config.targetScoreIndex] || 5;
          const enemyGoalX = player.team === 'LEFT' ? this.pitch.right : this.pitch.left;
          const distGoal = Math.hypot(enemyGoalX - player.x, this.pitch.centerY - player.y);
          const aimingForward = player.team === 'LEFT' ? nx > 0.35 : nx < -0.35;
          const isDecisiveTime =
            mode.id === 'GOLDEN_GOAL' ||
            (this.state.timeRemaining > 0 && this.state.timeRemaining <= 20 && Math.abs(this.state.scores.LEFT - this.state.scores.RIGHT) <= 1) ||
            (mode.id === 'FIRST_TO_X' && Math.max(this.state.scores.LEFT, this.state.scores.RIGHT) >= target - 1);

          if (isDecisiveTime && aimingForward && distGoal <= 340) {
            triggerCinema(this.state, this.pitch, {
              kind: 'decisive_shot',
              focusX: ball.x,
              focusY: ball.y,
              zoom: 1.22,
              duration: 0.48,
              slowMo: 0.34,
              title: 'REMATE DECISIVO',
              subtitle: player.label,
              accent: '#ffd166',
              actor: player
            });
          }
        }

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
              if (player.team === 'LEFT') this.state.matchStats.stealsL++;
              else this.state.matchStats.stealsR++;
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
            ball.lastTouchPlayerName = player.label;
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
    const forwardDir = player.team === 'LEFT' ? 1 : -1;
    const enemyGk = this.state.players.find(pl => pl.team !== player.team && pl.isGoalkeeper);
    const cornerOffsetY = enemyGk
      ? (enemyGk.y >= this.pitch.centerY ? -1 : 1) * this.pitch.goalHeight * 0.3
      : (Math.random() < 0.5 ? -1 : 1) * this.pitch.goalHeight * 0.28;

    const goalDx = enemyGoalX - player.x;
    const goalDy = (this.pitch.centerY + cornerOffsetY) - player.y;
    const goalLen = Math.hypot(goalDx, goalDy) || 1;
    const gnx = goalDx / goalLen;
    const gny = goalDy / goalLen;

    const fLen = Math.hypot(player.facingX, player.facingY) || 1;
    const fnx = player.facingX / fLen;
    const fny = player.facingY / fLen;
    let nx = gnx;
    let ny = gny;
    if (fnx * forwardDir > 0.15) {
      const bx = fnx * 0.55 + gnx * 0.45;
      const by = fny * 0.55 + gny * 0.45;
      const bLen = Math.hypot(bx, by) || 1;
      nx = bx / bLen;
      ny = by / bLen;
    }

    player.facingX = nx;
    player.facingY = ny;
    player.fireShotReady = false;
    player.fireShotTimer = 0;
    ball.owner = null;
    player.pickupCooldown = 0.32;
    ball.x = player.x + nx * (PHYSICS.playerRadius + PHYSICS.ballRadius + 6);
    ball.y = player.y + ny * (PHYSICS.playerRadius + PHYSICS.ballRadius + 6);
    ball.vx = nx * (PHYSICS.kickPower * powerMult);
    ball.vy = ny * (PHYSICS.kickPower * powerMult);
    ball.vz = vzBoost;
    ball.lastTouchTeam = player.team;
    ball.lastTouchPlayerName = player.label;
    ball.stealImmunity = 0.28;
    ball.meteorExploded = false;
    if (player.team === 'LEFT') this.state.matchStats.shotsL++;
    else this.state.matchStats.shotsR++;
    if (kind === 'meteor') ball.meteorTimer = 1.65;
    else ball.fireTimer = 1.45;
    this.state.screenShake = Math.max(this.state.screenShake, 0.22);
    triggerCinema(this.state, this.pitch, {
      kind: kind === 'meteor' ? 'power_meteor' : 'power_fire',
      focusX: ball.x,
      focusY: ball.y,
      zoom: 1.28,
      duration: 0.6,
      slowMo: 0.28,
      title: kind === 'meteor' ? 'METEORO SUPREMO' : 'TIRO DE FUEGO',
      subtitle: player.label,
      accent: kind === 'meteor' ? '#facc15' : '#fb923c',
      actor: player
    });
    spawnBurstParticles(this.state, this.config, ball.x, ball.y, kind === 'meteor' ? '#facc15' : '#fb923c', 18, 200);
    sound.kick();
  }

  computeMvpName() {
    const scorers = Object.entries(this.state.matchStats?.scorers || {});
    if (scorers.length > 0) {
      scorers.sort((a, b) => b[1] - a[1]);
      return scorers[0][0];
    }
    const human = this.state.players.find(p => !p.isBot);
    return human?.label || 'CAMPEÓN';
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
    const ball = this.state.ball;
    const scorer = ball.lastTouchTeam === scoringSide && ball.lastTouchPlayerName ? ball.lastTouchPlayerName : '';
    this.state.lastScorerName = scorer;
    if (scorer) {
      this.state.matchStats.scorers[scorer] = (this.state.matchStats.scorers[scorer] || 0) + 1;
    }
    this.state.goalText = scorer ? `¡GOL DE ${scorer} (${palette.name})!` : `¡GOL DE ${palette.name}!`;

    const mode = GAME_MODES[this.config.modeIndex] || GAME_MODES[0];
    const isDecisiveGoal =
      mode.id === 'GOLDEN_GOAL' ||
      (this.state.timeRemaining > 0 && this.state.timeRemaining <= 20 && Math.abs(this.state.scores.LEFT - this.state.scores.RIGHT) <= 1) ||
      ball.fireTimer > 0 ||
      ball.meteorTimer > 0;

    triggerCinema(this.state, this.pitch, {
      kind: isDecisiveGoal ? 'decisive_goal' : 'goal',
      focusX: scoringSide === 'LEFT' ? this.pitch.right - 28 : this.pitch.left + 28,
      focusY: this.pitch.centerY,
      zoom: isDecisiveGoal ? 1.32 : 1.15,
      duration: isDecisiveGoal ? 1.15 : 0.7,
      slowMo: isDecisiveGoal ? 0.35 : 0.65,
      title: isDecisiveGoal ? '¡GOL DECISIVO!' : '¡GOOOOL!',
      subtitle: scorer || palette.name,
      accent: palette.secondary,
      force: true
    });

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
    const mvpName = this.computeMvpName();
    this.state.mvpName = mvpName;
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
    const localPlayer = this.state.players.find(p => !p.isBot && p.controls) || this.state.players.find(p => !p.isBot);
    const localTeam = localPlayer?.team || 'LEFT';
    const won = localTeam === 'RIGHT' ? right > left : left > right;
    this.callbacks.onMatchEnd?.({
      modeKind: this.state.modeKind,
      p2Mode: this.config.p2Mode,
      storyPhase: this.storyPhase,
      scores: { ...this.state.scores },
      won,
      draw: left === right,
      mvpName,
      stats: { ...this.state.matchStats }
    }, this);
  }

  update(rawDt, mpState = null) {
    const dt = updateCinema(this.state, this.pitch, rawDt);
    if (this.state.screenShake > 0) this.state.screenShake = Math.max(0, this.state.screenShake - dt);
    this.state.netRipple.LEFT = Math.max(0, this.state.netRipple.LEFT - dt * 1.4);
    this.state.netRipple.RIGHT = Math.max(0, this.state.netRipple.RIGHT - dt * 1.4);
    this.state.crowdExcitement = Math.max(0.15, this.state.crowdExcitement - dt * 0.25);

    if (typeof document === 'undefined' || !document.hidden) {
      updateParticles(this.state, this.pitch, dt);
    }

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
      if (p.lightningStealCd > 0) p.lightningStealCd = Math.max(0, p.lightningStealCd - dt);
      if (p.fireShotTimer > 0) {
        p.fireShotTimer = Math.max(0, p.fireShotTimer - dt);
        if (p.fireShotTimer <= 0) p.fireShotReady = false;
      }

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

      if (p.speedBoostTimer > 0 && p.lightningStealCd <= 0 && ball.owner && ball.owner.team !== p.team && !ball.owner.isGoalkeeper && ball.stealImmunity <= 0 && p.pickupCooldown <= 0) {
        const victim = ball.owner;
        const distBall = Math.hypot(ball.x - p.x, ball.y - p.y);
        const distVictim = Math.hypot(victim.x - p.x, victim.y - p.y);
        if (distBall <= PHYSICS.dribbleStealRadius + 8 || distVictim <= PHYSICS.dribbleStealRadius + 8) {
          this.performDribbleRegateSteal(p, victim);
          p.lightningStealCd = 0.32;
        }
      }

      if (p.magnetTimer > 0 && !ball.owner) {
        const mdx = p.x - ball.x;
        const mdy = p.y - ball.y;
        const mDist = Math.hypot(mdx, mdy);
        if (mDist > 4 && mDist < 310) {
          const rx = mdx / mDist;
          const ry = mdy / mDist;
          // Radial pull + tangential damping so the ball snaps smoothly onto feet instead of orbiting
          const radialVel = ball.vx * rx + ball.vy * ry;
          const tangVx = ball.vx - radialVel * rx;
          const tangVy = ball.vy - radialVel * ry;
          ball.vx = (radialVel * rx + rx * 880 * dt) + tangVx * Math.exp(-5.5 * dt);
          ball.vy = (radialVel * ry + ry * 880 * dt) + tangVy * Math.exp(-5.5 * dt);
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
          if (ix === 0 && iy === 0) {
            const local = this.state.modeKind === 'LOCAL';
            const padIndex = local ? (this.localPadIndex ?? 0) : 0;
            if (local && p.localStick) {
              ix = p.localStick.x;
              iy = p.localStick.y;
            } else if (this.gamepadInput?.active && (p.index === padIndex || (mpState?.active && p.onlineSlot === mpState.localSlot))) {
              ix = this.gamepadInput.x;
              iy = this.gamepadInput.y;
            }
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
          if (ball.meteorTimer > 0 && !ball.meteorExploded) {
            ball.meteorExploded = true;
            this.state.screenShake = Math.max(this.state.screenShake, 0.3);
            spawnShockwaveRing(this.state, this.config, ball.x, ball.y, '#facc15', 145);
            spawnBurstParticles(this.state, this.config, ball.x, ball.y, '#facc15', 22, 220);
            for (const opp of this.state.players) {
              if (opp.team === ball.lastTouchTeam || opp.isGoalkeeper) continue;
              const odx = opp.x - ball.x;
              const ody = opp.y - ball.y;
              const oDist = Math.hypot(odx, ody);
              if (oDist <= 135 && oDist > 0) {
                opp.vx = (odx / oDist) * 280;
                opp.vy = (ody / oDist) * 280;
                opp.stunTimer = 0.45;
              }
            }
          }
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
          if ((ball.fireTimer > 0 || ball.meteorTimer > 0) && p.team !== ball.lastTouchTeam) {
            if (!p.isGoalkeeper) {
              const kdx = p.x - ball.x;
              const kdy = p.y - ball.y;
              const kLen = Math.hypot(kdx, kdy) || 1;
              p.stunTimer = 0.35;
              p.pickupCooldown = 0.4;
              p.vx += (kdx / kLen) * 180;
              p.vy += (kdy / kLen) * 180;
              spawnBurstParticles(this.state, this.config, p.x, p.y, ball.meteorTimer > 0 ? '#facc15' : '#fb923c', 10, 140);
              continue;
            }
            if (ball.fireTimer > 0 && bSpeed > 420) {
              p.gkSaveAnim = 0.45;
              p.pickupCooldown = 0.25;
              ball.fireTimer = 0;
              ball.vx = (p.team === 'LEFT' ? 1 : -1) * 260;
              ball.vy = (p.y >= this.pitch.centerY ? -1 : 1) * 240;
              ball.vz = 110;
              ball.stealImmunity = 0.25;
              spawnBurstParticles(this.state, this.config, p.x, p.y, '#fb923c', 14, 165);
              sound.gkSave();
              break;
            }
          }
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
    ball.lastTouchPlayerName = tackler.label;
    if (tackler.team === 'LEFT') this.state.matchStats.stealsL++;
    else this.state.matchStats.stealsR++;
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
    ball.lastTouchPlayerName = stealer.label;
    if (stealer.team === 'LEFT') this.state.matchStats.stealsL++;
    else this.state.matchStats.stealsR++;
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

  serializeSnapshot(serverNow, forceMeta = false) {
    this._snapCounter = (this._snapCounter || 0) + 1;
    const includeMeta = forceMeta || this._snapCounter <= 3 || this._snapCounter % 30 === 0;
    const ball = this.state.ball;
    const cin = this.state.cinema;

    const snap = {
      v: 2,
      seq: this._snapCounter,
      t: serverNow,
      s: this.state.screen,
      pid: this.pitch.id || 'NORMAL',
      tr: r1(this.state.timeRemaining),
      sc: [this.state.scores.LEFT, this.state.scores.RIGHT],
      ls: this.state.lastScoringTeam === 'LEFT' ? 1 : (this.state.lastScoringTeam === 'RIGHT' ? 2 : 0),
      gt: this.state.goalText || '',
      sn: this.state.lastScorerName || '',
      nr: [r2(this.state.netRipple.LEFT), r2(this.state.netRipple.RIGHT)],
      sh: r2(this.state.screenShake),
      ce: r2(this.state.crowdExcitement),
      p: this.state.players.map(p => {
        let flags = 0;
        if (p.dashTimer > 0) flags |= 1;
        if (p.slideTimer > 0) flags |= 2;
        if (p.kickAnimTimer > 0) flags |= 4;
        if (p.gkSaveAnim > 0) flags |= 8;
        if (p.powerActiveTimer > 0) flags |= 16;
        if (p.fireShotReady) flags |= 32;
        if (p.magnetTimer > 0) flags |= 64;
        if (p.frozenTimer > 0) flags |= 128;
        if (p.speedBoostTimer > 0) flags |= 256;
        if (p.stunTimer > 0 || p.recoveryTimer > 0) flags |= 512;
        return [
          r2(p.x), r2(p.y),
          r1(p.vx), r1(p.vy),
          r2(p.facingX), r2(p.facingY),
          flags,
          Math.round(p.powerEnergy || 0),
          r1(p.runCycle),
          r2(p.kickChargeTime)
        ];
      }),
      b: ball ? [
        r2(ball.x), r2(ball.y),
        r1(ball.vx), r1(ball.vy),
        r1(ball.z), r1(ball.vz),
        ball.owner ? ball.owner.index : -1,
        r2(ball.spinAngle), r1(ball.fireTimer), r1(ball.meteorTimer)
      ] : null
    };

    if (includeMeta) {
      snap.m = this.state.players.map(p => [
        p.team === 'RIGHT' ? 1 : 0,
        p.isBot ? 1 : 0,
        p.isGoalkeeper ? 1 : 0,
        p.isBoss ? 1 : 0,
        p.role || 'MID',
        p.label || '',
        p.onlineSlot,
        p.powerId || 'lightning_dash'
      ]);
    }

    if (cin && cin.timer > 0) {
      snap.cin = [
        cin.seq, cin.kind, r1(cin.focusX), r1(cin.focusY),
        r2(cin.targetZoom), r2(cin.duration), r2(cin.slowMo),
        cin.title, cin.subtitle, cin.accent
      ];
    }

    if (this.state.screen === 'GAMEOVER') {
      snap.st = this.state.matchStats;
      snap.mvp = this.state.mvpName || this.computeMvpName();
    }

    return snap;
  }

  applySnapshot(snap, roomPlayers = null, localSlot = -1) {
    if (!snap) return;

    if (snap.v === 2 && Array.isArray(snap.p)) {
      const prevScreen = this.state.screen;
      const nextScreen = snap.s || this.state.screen;
      if (Number.isFinite(snap.seq)) {
        if (prevScreen === 'GAMEOVER' && nextScreen === 'PLAYING') {
          this._lastSnapSeq = 0;
        }
        if (snap.seq <= this._lastSnapSeq && prevScreen === nextScreen) return;
        this._lastSnapSeq = snap.seq;
      }

      const preset = PITCH_PRESETS[snap.pid] || PITCH_PRESETS.NORMAL;
      this.applyPitchPreset(preset);

      this.state.timeRemaining = Number(snap.tr) || 0;
      if (Array.isArray(snap.sc)) {
        this.state.scores = { LEFT: Number(snap.sc[0]) || 0, RIGHT: Number(snap.sc[1]) || 0 };
      }
      this.state.lastScoringTeam = snap.ls === 1 ? 'LEFT' : (snap.ls === 2 ? 'RIGHT' : null);
      this.state.goalText = snap.gt || '';
      this.state.lastScorerName = snap.sn || '';
      if (Array.isArray(snap.nr)) {
        this.state.netRipple = { LEFT: Number(snap.nr[0]) || 0, RIGHT: Number(snap.nr[1]) || 0 };
      }
      this.state.screenShake = Number(snap.sh) || 0;
      if (Number.isFinite(snap.ce)) this.state.crowdExcitement = snap.ce;

      const meta = Array.isArray(snap.m) ? snap.m : null;
      const isNewRoster = this.state.players.length !== snap.p.length;
      if (isNewRoster) {
        this.state.players = snap.p.map((_arr, i) => {
          const m = meta?.[i];
          const team = m ? (m[0] === 1 ? 'RIGHT' : 'LEFT') : (i % 2 === 0 ? 'LEFT' : 'RIGHT');
          const slot = m ? m[6] : -1;
          const rp = roomPlayers && slot >= 0 ? roomPlayers[String(slot)] : null;
          return new Player(i, team, slot === localSlot ? this.config.controls[0] : null, Boolean(m?.[1]), {
            isGoalkeeper: Boolean(m?.[2]),
            isBoss: Boolean(m?.[3]),
            role: m?.[4] || 'MID',
            label: m?.[5] || (m?.[2] ? 'GK' : `J${i + 1}`),
            onlineSlot: typeof slot === 'number' ? slot : -1,
            outfit: rp?.outfit || {},
            powerId: m?.[7] || rp?.powerId || 'lightning_dash'
          });
        });
      } else if (meta) {
        snap.p.forEach((_arr, i) => {
          const p = this.state.players[i];
          const m = meta[i];
          if (!p || !m) return;
          p.team = m[0] === 1 ? 'RIGHT' : 'LEFT';
          p.isBot = Boolean(m[1]);
          p.isGoalkeeper = Boolean(m[2]);
          p.isBoss = Boolean(m[3]);
          p.role = m[4] || p.role;
          p.label = m[5] || p.label;
          p.onlineSlot = typeof m[6] === 'number' ? m[6] : p.onlineSlot;
          p.powerId = m[7] || p.powerId;
          if (!p.controls && p.onlineSlot === localSlot && localSlot >= 0) {
            p.controls = this.config.controls[0];
          }
        });
      }

      snap.p.forEach((arr, i) => {
        const p = this.state.players[i];
        if (!p || !Array.isArray(arr)) return;
        const [x, y, vx, vy, fx, fy, flags, pwr, rc, kc] = arr;
        if (Number.isFinite(x) && Number.isFinite(y)) {
          if (isNewRoster || !Number.isFinite(p.netX) || prevScreen !== nextScreen) {
            p.x = x;
            p.y = y;
          }
          p.netX = x;
          p.netY = y;
        }
        p.vx = Number(vx) || 0;
        p.vy = Number(vy) || 0;
        p.facingX = Number.isFinite(fx) ? fx : p.facingX;
        p.facingY = Number.isFinite(fy) ? fy : p.facingY;
        const f = Number(flags) || 0;
        p.dashTimer = (f & 1) ? 0.12 : 0;
        p.slideTimer = (f & 2) ? 0.12 : 0;
        p.kickAnimTimer = (f & 4) ? 0.12 : 0;
        p.gkSaveAnim = (f & 8) ? 0.15 : 0;
        p.powerActiveTimer = (f & 16) ? 1 : 0;
        p.fireShotReady = Boolean(f & 32);
        p.magnetTimer = (f & 64) ? 1 : 0;
        p.frozenTimer = (f & 128) ? 1 : 0;
        p.speedBoostTimer = (f & 256) ? 1 : 0;
        p.stunTimer = (f & 512) ? 0.14 : 0;
        p.powerEnergy = Number.isFinite(pwr) ? pwr : p.powerEnergy;
        p.runCycle = Number.isFinite(rc) ? rc : p.runCycle;
        p.kickChargeTime = Number.isFinite(kc) ? kc : 0;
        p.kickCharging = p.kickChargeTime > 0;
      });

      if (!this.state.ball) this.state.ball = new Ball(this.pitch.centerX, this.pitch.centerY);
      if (Array.isArray(snap.b)) {
        const [bx, by, bvx, bvy, bz, bvz, ownerIdx, spin, fireT, metT] = snap.b;
        if (Number.isFinite(bx) && Number.isFinite(by)) {
          if (!Number.isFinite(this.state.ball.netX) || prevScreen !== nextScreen) {
            this.state.ball.x = bx;
            this.state.ball.y = by;
          }
          this.state.ball.netX = bx;
          this.state.ball.netY = by;
        }
        this.state.ball.vx = Number(bvx) || 0;
        this.state.ball.vy = Number(bvy) || 0;
        this.state.ball.z = Number(bz) || 0;
        this.state.ball.vz = Number(bvz) || 0;
        this.state.ball.owner = ownerIdx >= 0 ? this.state.players[ownerIdx] || null : null;
        this.state.ball.spinAngle = Number(spin) || 0;
        this.state.ball.fireTimer = Number(fireT) || 0;
        this.state.ball.meteorTimer = Number(metT) || 0;
      }

      if (prevScreen === 'GAMEOVER' && nextScreen === 'PLAYING') {
        this._lastAppliedCinemaSeq = 0;
      }

      if (Array.isArray(snap.cin)) {
        const [seq, kind, fx, fy, zoom, dur, slowMo, title, sub, accent] = snap.cin;
        if (seq > (this._lastAppliedCinemaSeq || 0)) {
          this._lastAppliedCinemaSeq = seq;
          triggerCinema(this.state, this.pitch, {
            kind,
            focusX: fx,
            focusY: fy,
            zoom,
            duration: dur,
            slowMo,
            title,
            subtitle: sub,
            accent,
            force: true
          });
        }
      }

      if (snap.st) this.state.matchStats = snap.st;
      if (snap.mvp) this.state.mvpName = snap.mvp;

      if (prevScreen !== nextScreen) {
        this.setScreen(nextScreen);
        if (nextScreen === 'GOAL') {
          spawnGoalConfetti(this.state, this.config, this.pitch, 110);
          launchFirework(this.state, this.config, this.pitch, this.state.lastScoringTeam);
          sound.goalCelebration();
        } else if (nextScreen === 'GAMEOVER') {
          sound.whistle(true);
          const left = this.state.scores.LEFT;
          const right = this.state.scores.RIGHT;
          const localPlayer = this.state.players.find(pl => !pl.isBot && pl.onlineSlot === localSlot)
            || this.state.players.find(pl => !pl.isBot);
          const localTeam = localPlayer?.team || 'LEFT';
          const won = localTeam === 'RIGHT' ? right > left : left > right;
          this.callbacks.onMatchEnd?.({
            modeKind: this.state.modeKind,
            storyPhase: this.storyPhase,
            scores: { ...this.state.scores },
            won,
            draw: left === right,
            mvpName: this.state.mvpName || this.computeMvpName(),
            stats: { ...this.state.matchStats }
          }, this);
        }
      }
      this.callbacks.onHudTick?.(this);
      return;
    }

    if (!snap.players || !snap.ball) return;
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

  interpolate(rawDt, mpState = null) {
    const dt = updateCinema(this.state, this.pitch, rawDt);
    updateParticles(this.state, this.pitch, dt);
    const blend = Math.min(1, rawDt * 24);
    const isPlaying = this.state.screen === 'PLAYING';
    const c0 = this.config.controls?.[0];
    const ball = this.state.ball;

    for (const p of this.state.players) {
      const isLocalClientPlayer = isPlaying && !p.isBot && mpState?.active && p.onlineSlot === mpState.localSlot && c0;

      if (isPlaying && Number.isFinite(p.netX) && Number.isFinite(p.netY)) {
        const stepX = (p.vx || 0) * dt * 0.75;
        const stepY = (p.vy || 0) * dt * 0.75;
        p.netX = Math.max(this.pitch.left - 12, Math.min(this.pitch.right + 12, p.netX + stepX));
        p.netY = Math.max(this.pitch.top - 12, Math.min(this.pitch.bottom + 12, p.netY + stepY));
      }

      if (isLocalClientPlayer && p.stunTimer <= 0 && p.recoveryTimer <= 0 && p.slideTimer <= 0) {
        // Latency-aware client-side movement prediction + deadzone reconciliation (0ms jitter-free feel)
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
        lx = Math.max(-1, Math.min(1, lx));
        ly = Math.max(-1, Math.min(1, ly));

        const movingInput = lx !== 0 || ly !== 0;
        if (movingInput) {
          const lLen = Math.hypot(lx, ly) || 1;
          lx /= lLen;
          ly /= lLen;
          p.facingX = lx;
          p.facingY = ly;
          const accelBoost = p.speedBoostTimer > 0 ? 1.48 : (p.frozenTimer > 0 ? 0.45 : 1.0);
          p.predVx += lx * PHYSICS.playerAccel * accelBoost * dt;
          p.predVy += ly * PHYSICS.playerAccel * accelBoost * dt;
        } else {
          const damp = Math.exp(-PHYSICS.playerFriction * dt);
          p.predVx *= damp;
          p.predVy *= damp;
        }

        const statusMult = (p.speedBoostTimer > 0 ? 1.46 : 1.0) * (p.frozenTimer > 0 ? 0.5 : 1.0);
        const maxSpd = (ball?.owner === p ? PHYSICS.playerMaxSpeed * PHYSICS.ballCarrierSpeedMult : PHYSICS.playerMaxSpeed) * statusMult;
        const pSpd = Math.hypot(p.predVx, p.predVy);
        if (pSpd > maxSpd) {
          p.predVx = (p.predVx / pSpd) * maxSpd;
          p.predVy = (p.predVy / pSpd) * maxSpd;
        }

        p.x += p.predVx * dt;
        p.y += p.predVy * dt;

        if (Number.isFinite(p.netX) && Number.isFinite(p.netY)) {
          const leadSec = Math.min(0.1, (mpState?.latencyMs || 8) / 1000);
          const authX = p.netX + (p.vx || 0) * leadSec * 0.45;
          const authY = p.netY + (p.vy || 0) * leadSec * 0.45;
          const err = Math.hypot(authX - p.x, authY - p.y);
          if (err > 125) {
            p.x = p.netX;
            p.y = p.netY;
            p.predVx = p.vx || 0;
            p.predVy = p.vy || 0;
          } else if (!movingInput || err >= 10) {
            const rec = movingInput ? Math.min(1, rawDt * 4.5) : Math.min(1, rawDt * 15);
            p.x += (authX - p.x) * rec;
            p.y += (authY - p.y) * rec;
          }
        }
        this.constrainPlayerToPitch(p);
      } else {
        p.predVx = p.vx || 0;
        p.predVy = p.vy || 0;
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
      }

      if (isPlaying) {
        const spd = isLocalClientPlayer ? Math.hypot(p.predVx || 0, p.predVy || 0) : Math.hypot(p.vx || 0, p.vy || 0);
        p.runCycle = spd > 18 && p.slideTimer <= 0 ? p.runCycle + spd * dt * 0.08 : 0;
      }
    }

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
          ball.netX += (ball.vx || 0) * dt * 0.72;
          ball.netY += (ball.vy || 0) * dt * 0.72;
          ball.spinAngle += Math.hypot(ball.vx || 0, ball.vy || 0) * dt * 0.08;
        }
        const bDist = Math.hypot(ball.netX - ball.x, ball.netY - ball.y);
        if (bDist > 150) {
          ball.x = ball.netX;
          ball.y = ball.netY;
        } else {
          ball.x += (ball.netX - ball.x) * Math.min(1, rawDt * 24);
          ball.y += (ball.netY - ball.y) * Math.min(1, rawDt * 24);
        }
      }
    }
  }
}
