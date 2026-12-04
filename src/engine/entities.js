import { resolveOutfitVisuals } from '../data/cosmetics.js';

export class Player {
  constructor(index, teamSide, controls = null, isBot = false, opts = {}) {
    this.index = index;
    this.isBot = Boolean(isBot);
    this.isGoalkeeper = Boolean(opts.isGoalkeeper);
    this.isBoss = Boolean(opts.isBoss);
    this.role = opts.role || 'MID'; // 'GK' | 'DEF' | 'MID' | 'FWD'
    this.laneBias = typeof opts.laneBias === 'number' ? opts.laneBias : 0;
    this.onlineSlot = typeof opts.onlineSlot === 'number' ? opts.onlineSlot : -1;
    this.label = opts.label || (this.isGoalkeeper ? 'GK' : (this.isBot ? 'BOT' : `P${index + 1}`));
    this.team = teamSide === 'RIGHT' ? 'RIGHT' : 'LEFT';
    this.controls = controls;
    this.outfit = resolveOutfitVisuals(opts.outfit || {});
    this.powerId = opts.powerId || 'lightning_dash';

    this.x = 0;
    this.y = 0;
    this.spawnX = 0;
    this.spawnY = 0;
    this.vx = 0;
    this.vy = 0;
    this.facingX = this.team === 'LEFT' ? 1 : -1;
    this.facingY = 0;
    this.netX = null;
    this.netY = null;

    // Movement & Action Timers
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.recoveryTimer = 0;
    this.kickCooldown = 0;
    this.kickAnimTimer = 0;
    this.kickCharging = false;
    this.kickChargeTime = 0;
    this.stunTimer = 0;
    this.pickupCooldown = 0;
    this.gkHoldTimer = 0;
    this.gkSaveAnim = 0;
    this.lobClear = false;
    this.predVx = 0;
    this.predVy = 0;

    // Special Power State
    this.powerEnergy = 100;
    this.powerActiveTimer = 0;
    this.fireShotReady = false;
    this.fireShotTimer = 0;
    this.lightningStealCd = 0;
    this.magnetTimer = 0;
    this.frozenTimer = 0;
    this.speedBoostTimer = 0;

    // AI Decision Memory
    this.aiThinkTimer = Math.random() * 0.1;
    this.aiMoveX = 0;
    this.aiMoveY = 0;
    this.botPassCooldown = 0;

    // Visual Animation Phase
    this.runCycle = 0;
    this.celebratePhase = 0;
  }

  resetToSpawn(x, y) {
    this.spawnX = x;
    this.spawnY = y;
    this.x = x;
    this.y = y;
    this.netX = x;
    this.netY = y;
    this.vx = 0;
    this.vy = 0;
    this.facingX = this.team === 'LEFT' ? 1 : -1;
    this.facingY = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.recoveryTimer = 0;
    this.kickCooldown = 0;
    this.kickAnimTimer = 0;
    this.kickCharging = false;
    this.kickChargeTime = 0;
    this.stunTimer = 0;
    this.pickupCooldown = 0;
    this.gkHoldTimer = 0;
    this.gkSaveAnim = 0;
    this.lobClear = false;
    this.predVx = 0;
    this.predVy = 0;
    this.powerActiveTimer = 0;
    this.fireShotReady = false;
    this.fireShotTimer = 0;
    this.lightningStealCd = 0;
    this.magnetTimer = 0;
    this.frozenTimer = 0;
    this.speedBoostTimer = 0;
    this.aiThinkTimer = Math.random() * 0.08;
    this.aiMoveX = 0;
    this.aiMoveY = 0;
    this.botPassCooldown = 0;
  }
}

export class Ball {
  constructor(centerX = 480, centerY = 317) {
    this.x = centerX;
    this.y = centerY;
    this.netX = centerX;
    this.netY = centerY;
    this.vx = 0;
    this.vy = 0;
    this.z = 0;
    this.vz = 0;
    this.owner = null;
    this.passTarget = null;
    this.passAssistTimer = 0;
    this.stealImmunity = 0;
    this.lastTouchTeam = null;
    this.lastTouchPlayerName = '';
    this.spinAngle = 0;
    this.fireTimer = 0;
    this.meteorTimer = 0;
    this.meteorExploded = false;
  }

  resetToCenter(centerX, centerY) {
    this.x = centerX;
    this.y = centerY;
    this.netX = centerX;
    this.netY = centerY;
    this.vx = 0;
    this.vy = 0;
    this.z = 0;
    this.vz = 0;
    this.owner = null;
    this.passTarget = null;
    this.passAssistTimer = 0;
    this.stealImmunity = 0;
    this.lastTouchPlayerName = '';
    this.fireTimer = 0;
    this.meteorTimer = 0;
    this.meteorExploded = false;
  }
}
