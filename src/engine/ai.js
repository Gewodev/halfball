import { BOT_DIFFICULTIES, PHYSICS } from '../data/constants.js';
import { sound } from '../services/sound.js';
import { spawnBurstParticles } from './particles.js';

export function updateGoalkeeperAI(gk, state, pitch, config, dt, triggerAction) {
  const diff = BOT_DIFFICULTIES[config.botDifficulty] || BOT_DIFFICULTIES.MEDIUM;
  const ball = state.ball;
  const isLeft = gk.team === 'LEFT';
  const goalLineX = isLeft ? pitch.left : pitch.right;
  const forwardDir = isLeft ? 1 : -1;

  const homeX = goalLineX + forwardDir * 24;
  const minBoxX = isLeft ? pitch.left + 12 : pitch.right - pitch.gkBoxWidth;
  const maxBoxX = isLeft ? pitch.left + pitch.gkBoxWidth : pitch.right - 12;
  const guardMinY = pitch.goalTop + 14;
  const guardMaxY = pitch.goalBottom - 14;

  if (gk.gkSaveAnim > 0) gk.gkSaveAnim = Math.max(0, gk.gkSaveAnim - dt);

  if (ball.owner === gk) {
    gk.gkHoldTimer += dt;
    gk.aiMoveX = 0;
    gk.aiMoveY = 0;
    gk.facingX = forwardDir;
    gk.facingY = 0;

    if (gk.gkHoldTimer >= 0.42 && gk.kickCooldown <= 0) {
      const teammates = state.players.filter(p => p !== gk && p.team === gk.team && !p.isGoalkeeper);
      let bestMate = null;
      let bestScore = -Infinity;
      for (const mate of teammates) {
        const dist = Math.hypot(mate.x - gk.x, mate.y - gk.y);
        if (dist < 60 || dist > 520) continue;
        const advance = (mate.x - gk.x) * forwardDir;
        const score = advance * 0.6 - Math.abs(dist - 240) * 0.4;
        if (score > bestScore) {
          bestScore = score;
          bestMate = mate;
        }
      }

      if (bestMate) {
        const dx = bestMate.x - gk.x;
        const dy = bestMate.y - gk.y;
        const len = Math.hypot(dx, dy) || 1;
        gk.facingX = dx / len;
        gk.facingY = dy / len;
      } else {
        gk.facingX = forwardDir;
        gk.facingY = (Math.random() - 0.5) * 0.55;
      }

      gk.gkHoldTimer = 0;
      triggerAction(gk, 'kick');
    }
    return;
  }

  gk.gkHoldTimer = 0;
  const distToBall = Math.hypot(ball.x - gk.x, ball.y - gk.y);
  const ballHeadingToGoal = isLeft ? (ball.vx < -45) : (ball.vx > 45);
  const ballInBox = isLeft
    ? (ball.x <= pitch.left + pitch.penaltyWidth + 15 && Math.abs(ball.y - pitch.centerY) <= pitch.penaltyHeight * 0.55)
    : (ball.x >= pitch.right - pitch.penaltyWidth - 15 && Math.abs(ball.y - pitch.centerY) <= pitch.penaltyHeight * 0.55);

  if (!ball.owner && ballInBox && distToBall <= PHYSICS.gkCatchRadius && ball.z < 24 && gk.pickupCooldown <= 0 && ball.meteorTimer <= 0) {
    ball.owner = gk;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.passTarget = null;
    ball.passAssistTimer = 0;
    ball.lastTouchTeam = gk.team;
    ball.stealImmunity = 0.45;
    ball.fireTimer = 0;
    gk.gkSaveAnim = 0.35;
    spawnBurstParticles(state, config, gk.x, gk.y, '#ffd43b', 10, 120);
    sound.gkSave();
    return;
  }

  let targetX = homeX;
  let targetY = pitch.centerY;

  if (ballHeadingToGoal) {
    const timeToLine = Math.abs((homeX - ball.x) / (Math.abs(ball.vx) + 1));
    const predictedY = ball.y + ball.vy * Math.min(0.85, timeToLine);
    targetY = Math.max(guardMinY, Math.min(guardMaxY, predictedY));
    targetX = homeX;

    if (distToBall < 155 && Math.abs(targetY - gk.y) > 26 && gk.dashCooldown <= 0 && Math.random() < diff.gkSpeedMult * 0.45) {
      gk.facingX = 0;
      gk.facingY = Math.sign(targetY - gk.y);
      triggerAction(gk, 'dash');
      gk.gkSaveAnim = 0.3;
    }
  } else {
    const offsetRatio = (ball.y - pitch.centerY) / ((pitch.bottom - pitch.top) * 0.5);
    targetY = pitch.centerY + offsetRatio * ((pitch.goalHeight * 0.5) - 14);
    targetY = Math.max(guardMinY, Math.min(guardMaxY, targetY));

    if (ballInBox && !ball.owner) {
      targetX = Math.max(minBoxX, Math.min(maxBoxX, ball.x));
      targetY = Math.max(guardMinY, Math.min(guardMaxY, ball.y));
    }
  }

  const dx = targetX - gk.x;
  const dy = targetY - gk.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 4) {
    gk.aiMoveX = dx / dist;
    gk.aiMoveY = dy / dist;
  } else {
    gk.aiMoveX = 0;
    gk.aiMoveY = 0;
    gk.facingX = forwardDir;
    gk.facingY = 0;
  }
}

export function updateBotAI(bot, state, pitch, config, dt, triggerAction) {
  if (bot.isGoalkeeper) {
    updateGoalkeeperAI(bot, state, pitch, config, dt, triggerAction);
    return;
  }

  const diff = BOT_DIFFICULTIES[config.botDifficulty] || BOT_DIFFICULTIES.MEDIUM;
  const ball = state.ball;

  if (bot.botPassCooldown > 0) {
    bot.botPassCooldown = Math.max(0, bot.botPassCooldown - dt);
  }

  const attackingRight = bot.team === 'LEFT';
  const enemyGoalX = attackingRight ? pitch.right : pitch.left;
  const ownGoalX = attackingRight ? pitch.left : pitch.right;
  const attackDir = attackingRight ? 1 : -1;
  const pitchSpanX = pitch.right - pitch.left;
  const pitchSpanY = pitch.bottom - pitch.top;

  bot.aiThinkTimer -= dt;
  if (bot.aiThinkTimer > 0) return;
  bot.aiThinkTimer = diff.reactionInterval * (0.85 + Math.random() * 0.3);

  const fieldTeammates = state.players.filter(p => p !== bot && p.team === bot.team && !p.isGoalkeeper);
  const opponents = state.players.filter(p => p.team !== bot.team);

  let nearestOpp = null;
  let nearestOppDist = Infinity;
  for (const opp of opponents) {
    const d = Math.hypot(opp.x - bot.x, opp.y - bot.y);
    if (d < nearestOppDist) {
      nearestOppDist = d;
      nearestOpp = opp;
    }
  }

  // Boss or Hard AI power trigger
  if (config.powersEnabled && bot.powerEnergy >= 100 && (bot.isBoss || (diff.id === 'HARD' && Math.random() < 0.14))) {
    const distToBall = Math.hypot(ball.x - bot.x, ball.y - bot.y);
    if (ball.owner === bot || distToBall < 140) {
      triggerAction(bot, 'power');
    }
  }

  if (ball.owner === bot) {
    const distToGoalX = Math.abs(enemyGoalX - bot.x);
    const distToGoalCenter = Math.hypot(enemyGoalX - bot.x, pitch.centerY - bot.y);
    const inAttackingThird = distToGoalX <= pitchSpanX * 0.34;
    const inVerticalGoalSpan = Math.abs(bot.y - pitch.centerY) < (pitch.goalHeight * 0.72);

    const canShoot = (distToGoalX <= diff.shootDistance && (inVerticalGoalSpan || distToGoalX < 185)) ||
                     (distToGoalCenter <= diff.shootDistance * 0.95);

    if (canShoot) {
      let targetGoalY = pitch.centerY;
      if (diff.id === 'HARD') {
        const topCorner = pitch.goalTop + 24;
        const botCorner = pitch.goalBottom - 24;
        let topDanger = 0;
        let botDanger = 0;
        for (const opp of opponents) {
          topDanger += 1 / (Math.hypot(opp.x - enemyGoalX, opp.y - topCorner) + 12);
          botDanger += 1 / (Math.hypot(opp.x - enemyGoalX, opp.y - botCorner) + 12);
        }
        targetGoalY = topDanger < botDanger ? topCorner : botCorner;
      } else if (diff.id === 'MEDIUM') {
        targetGoalY = pitch.centerY + (Math.random() - 0.5) * (pitch.goalHeight * 0.65);
      } else {
        targetGoalY = pitch.centerY + (Math.random() - 0.5) * (pitch.goalHeight * 1.05);
      }

      const aimDx = enemyGoalX - bot.x;
      const aimDy = targetGoalY - bot.y;
      const baseAngle = Math.atan2(aimDy, aimDx) + (Math.random() - 0.5) * diff.aimJitter;
      bot.facingX = Math.cos(baseAngle);
      bot.facingY = Math.sin(baseAngle);
      bot.aiMoveX = bot.facingX;
      bot.aiMoveY = bot.facingY;

      triggerAction(bot, 'kick');
      return;
    }

    if (!inAttackingThird && bot.botPassCooldown <= 0 && fieldTeammates.length > 0 && Math.random() < diff.passChance * 0.48) {
      let bestMate = null;
      let bestPassScore = 0;
      for (const mate of fieldTeammates) {
        if (mate.stunTimer > 0) continue;
        const mateDistGoal = Math.abs(enemyGoalX - mate.x);
        const mateClearlyAhead = mateDistGoal + 85 < distToGoalX;
        const botBlocked = nearestOpp && nearestOppDist < 58 && ((nearestOpp.x - bot.x) * attackDir > 0);
        const distToMate = Math.hypot(mate.x - bot.x, mate.y - bot.y);

        if ((mateClearlyAhead || botBlocked) && distToMate > 65 && distToMate < 320) {
          const score = (distToGoalX - mateDistGoal) + (botBlocked ? 65 : 0);
          if (score > bestPassScore) {
            bestPassScore = score;
            bestMate = mate;
          }
        }
      }

      if (bestMate) {
        const dx = bestMate.x - bot.x;
        const dy = bestMate.y - bot.y;
        const len = Math.hypot(dx, dy) || 1;
        bot.facingX = dx / len;
        bot.facingY = dy / len;
        bot.botPassCooldown = 2.0;
        if (bestMate.isBot) bestMate.botPassCooldown = 2.0;
        triggerAction(bot, 'kick');
        return;
      }
    }

    let targetX = enemyGoalX - attackDir * 52;
    let targetY = pitch.centerY + bot.laneBias * (pitchSpanY * 0.24) + Math.sin(performance.now() * 0.002 + bot.index) * 20;

    if (nearestOpp && nearestOppDist < 95) {
      const avoidDir = bot.y >= nearestOpp.y ? 1 : -1;
      targetY = Math.max(pitch.top + 32, Math.min(pitch.bottom - 32, bot.y + avoidDir * 82));

      if (bot.dashCooldown <= 0 && nearestOppDist < 62 && Math.random() < diff.dashChance * 0.45) {
        const dDx = targetX - bot.x;
        const dDy = targetY - bot.y;
        const dLen = Math.hypot(dDx, dDy) || 1;
        bot.facingX = dDx / dLen;
        bot.facingY = dDy / dLen;
        triggerAction(bot, 'dash');
      }
    }

    const moveDx = targetX - bot.x;
    const moveDy = targetY - bot.y;
    const moveLen = Math.hypot(moveDx, moveDy) || 1;
    bot.aiMoveX = moveDx / moveLen;
    bot.aiMoveY = moveDy / moveLen;
    return;
  }

  let predX = ball.x + ball.vx * diff.predictionTime;
  let predY = ball.y + ball.vy * diff.predictionTime;
  predX = Math.max(pitch.left + 14, Math.min(pitch.right - 14, predX));
  predY = Math.max(pitch.top + 14, Math.min(pitch.bottom - 14, predY));

  const myDistBall = Math.hypot(predX - bot.x, predY - bot.y);
  let closerTeammates = 0;
  for (const mate of fieldTeammates) {
    if (mate.stunTimer > 0) continue;
    const mateDist = Math.hypot(predX - mate.x, predY - mate.y);
    if (mateDist + 14 < myDistBall) closerTeammates++;
  }

  let destX = predX;
  let destY = predY;

  const maxPressers = fieldTeammates.length >= 6 ? 3 : (fieldTeammates.length >= 3 ? 2 : 1);
  if (closerTeammates >= maxPressers) {
    const laneY = pitch.centerY + bot.laneBias * (pitchSpanY * 0.36);
    if (bot.role === 'DEF') {
      destX = ownGoalX + attackDir * (pitchSpanX * 0.22);
      destY = laneY * 0.65 + ball.y * 0.35;
    } else if (bot.role === 'FWD') {
      destX = Math.max(pitch.left + 80, Math.min(pitch.right - 80, predX + attackDir * (pitchSpanX * 0.22)));
      destY = laneY;
    } else {
      destX = Math.max(pitch.left + 60, Math.min(pitch.right - 60, predX - attackDir * 70));
      destY = laneY;
    }
  }

  for (const mate of fieldTeammates) {
    const sdx = bot.x - mate.x;
    const sdy = bot.y - mate.y;
    const sdist = Math.hypot(sdx, sdy);
    if (sdist > 0 && sdist < 48) {
      destX += (sdx / sdist) * 38;
      destY += (sdy / sdist) * 38;
    }
  }

  destX = Math.max(pitch.left + 20, Math.min(pitch.right - 20, destX));
  destY = Math.max(pitch.top + 20, Math.min(pitch.bottom - 20, destY));

  const dx = destX - bot.x;
  const dy = destY - bot.y;
  const distToDest = Math.hypot(dx, dy);

  if (distToDest > 6) {
    bot.aiMoveX = dx / distToDest;
    bot.aiMoveY = dy / distToDest;
  } else {
    bot.aiMoveX = 0;
    bot.aiMoveY = 0;
  }

  const distToBall = Math.hypot(ball.x - bot.x, ball.y - bot.y);
  const enemyHasBall = ball.owner && ball.owner.team !== bot.team;

  if (enemyHasBall) {
    if (distToBall <= PHYSICS.pokeStealRadius + 2 && bot.kickCooldown <= 0) {
      const pDx = ball.x - bot.x;
      const pDy = ball.y - bot.y;
      const pLen = Math.hypot(pDx, pDy) || 1;
      bot.facingX = pDx / pLen;
      bot.facingY = pDy / pLen;
      triggerAction(bot, 'kick');
      return;
    }

    if (distToBall > 28 && distToBall < 76 && bot.slideCooldown <= 0 && Math.random() < diff.slideChance * 0.35) {
      const sDx = ball.x - bot.x;
      const sDy = ball.y - bot.y;
      const sLen = Math.hypot(sDx, sDy) || 1;
      bot.facingX = sDx / sLen;
      bot.facingY = sDy / sLen;
      triggerAction(bot, 'slide');
      return;
    }

    if (distToBall > 34 && distToBall < 140 && bot.dashCooldown <= 0 && Math.random() < diff.dashChance * 0.3) {
      const dDx = ball.x - bot.x;
      const dDy = ball.y - bot.y;
      const dLen = Math.hypot(dDx, dDy) || 1;
      bot.facingX = dDx / dLen;
      bot.facingY = dDy / dLen;
      triggerAction(bot, 'dash');
    }
  } else if (!ball.owner && closerTeammates === 0) {
    if (distToBall > 55 && distToBall < 175 && bot.dashCooldown <= 0 && Math.random() < diff.dashChance * 0.25) {
      bot.facingX = bot.aiMoveX || attackDir;
      bot.facingY = bot.aiMoveY || 0;
      triggerAction(bot, 'dash');
    }
  }
}
