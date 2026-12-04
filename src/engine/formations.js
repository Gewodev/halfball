import {
  MAX_FIELD_PER_TEAM,
  MAX_ONLINE_SLOTS,
  TEAM_PALETTE,
  cloneDefaultControls,
  pickPitchPreset
} from '../data/constants.js';
import { getDefaultOutfit } from '../data/cosmetics.js';
import { Player } from './entities.js';

export function getSquadStats(config, mpState = null, storyPhase = null) {
  if (storyPhase) {
    const leftFieldTotal = Math.min(MAX_FIELD_PER_TEAM, 1 + (storyPhase.allyBots || 0));
    const rightFieldTotal = Math.min(MAX_FIELD_PER_TEAM, Math.max(1, storyPhase.enemyBots || 1));
    const maxFieldPerTeam = Math.max(leftFieldTotal, rightFieldTotal);
    const pitchPreset = pickPitchPreset(maxFieldPerTeam);
    return {
      leftHumans: 1,
      rightHumans: 0,
      leftFieldTotal,
      rightFieldTotal,
      maxFieldPerTeam,
      pitchPreset,
      isBigPitch: pitchPreset.isBig
    };
  }

  let leftHumans = 0;
  let rightHumans = 0;

  if (mpState && mpState.active && mpState.players) {
    Object.values(mpState.players).forEach(pl => {
      if (!pl) return;
      if (pl.team === 'RIGHT') rightHumans++;
      else leftHumans++;
    });
  } else {
    leftHumans = config.p1Team === 'LEFT' ? 1 : 0;
    rightHumans = config.p1Team === 'RIGHT' ? 1 : 0;
    if (config.p2Mode === 'LEFT') leftHumans++;
    if (config.p2Mode === 'RIGHT') rightHumans++;
  }

  const leftFieldTotal = Math.max(1, Math.min(MAX_FIELD_PER_TEAM, leftHumans + (config.team1Bots || 0)));
  const rightFieldTotal = Math.max(1, Math.min(MAX_FIELD_PER_TEAM, rightHumans + (config.team2Bots || 0)));
  const maxFieldPerTeam = Math.max(leftFieldTotal, rightFieldTotal);
  const pitchPreset = pickPitchPreset(maxFieldPerTeam);

  return {
    leftHumans,
    rightHumans,
    leftFieldTotal,
    rightFieldTotal,
    maxFieldPerTeam,
    pitchPreset,
    isBigPitch: pitchPreset.isBig
  };
}

function makeTeamBotOutfit(colorIndex, isGk = false) {
  const pal = TEAM_PALETTE[colorIndex] || TEAM_PALETTE[0];
  return {
    ...getDefaultOutfit(),
    jerseyId: null,
    customPrimary: isGk ? '#f59f00' : pal.primary,
    customAccent: isGk ? '#fff3bf' : pal.secondary,
    customPattern: isGk ? 'hoops' : 'stripes',
    shortsColor: '#0f172a',
    bootsId: 'street_black',
    skinId: 'warm',
    hairStyle: isGk ? 'bandana' : 'classic',
    hairColor: '#1c1926'
  };
}

export function buildMatchRoster(config, profile = null, mpState = null, storyPhase = null) {
  const roster = [];
  let idx = 0;
  const controls = config.controls || cloneDefaultControls();
  const p1Outfit = profile?.outfit || getDefaultOutfit();
  const p1Power = config.p1PowerId || profile?.equippedPowerId || 'lightning_dash';
  const p1Name = (profile?.username || 'P1').slice(0, 10);

  if (storyPhase) {
    // 1. Human player (LEFT)
    roster.push(new Player(idx++, 'LEFT', controls[0], false, {
      isGoalkeeper: false,
      role: 'FWD',
      label: p1Name,
      onlineSlot: 0,
      outfit: p1Outfit,
      powerId: p1Power
    }));

    // 2. Story ally bots
    const allies = Math.min(MAX_FIELD_PER_TEAM - 1, storyPhase.allyBots || 0);
    for (let b = 0; b < allies; b++) {
      const role = b % 3 === 0 ? 'MID' : (b % 3 === 1 ? 'DEF' : 'FWD');
      roster.push(new Player(idx++, 'LEFT', null, true, {
        isGoalkeeper: false,
        role,
        label: `ALI${b + 1}`,
        outfit: makeTeamBotOutfit(config.team1ColorIndex),
        powerId: 'lightning_dash'
      }));
    }

    // 3. Story Boss (RIGHT)
    const enemyPal = TEAM_PALETTE[storyPhase.enemyColorIndex ?? 1] || TEAM_PALETTE[1];
    roster.push(new Player(idx++, 'RIGHT', null, true, {
      isGoalkeeper: false,
      isBoss: true,
      role: 'FWD',
      label: storyPhase.bossName.split(' ')[0].toUpperCase().slice(0, 9),
      outfit: {
        ...getDefaultOutfit(),
        customPrimary: enemyPal.primary,
        customAccent: '#ffe066',
        customPattern: 'crown',
        shortsColor: '#1e293b',
        bootsId: 'golden_boot',
        hairStyle: 'crown',
        hairColor: '#f5c242'
      },
      powerId: storyPhase.bossPowerId || 'lightning_dash'
    }));

    // 4. Story enemy bots
    const extraEnemies = Math.max(0, Math.min(MAX_FIELD_PER_TEAM - 1, (storyPhase.enemyBots || 1) - 1));
    for (let b = 0; b < extraEnemies; b++) {
      const role = b % 3 === 0 ? 'DEF' : (b % 3 === 1 ? 'MID' : 'FWD');
      roster.push(new Player(idx++, 'RIGHT', null, true, {
        isGoalkeeper: false,
        role,
        label: `RIV${b + 1}`,
        outfit: makeTeamBotOutfit(storyPhase.enemyColorIndex ?? 1),
        powerId: 'lightning_dash'
      }));
    }

    if (storyPhase.withGoalkeeper) {
      roster.push(new Player(idx++, 'LEFT', null, true, {
        isGoalkeeper: true,
        role: 'GK',
        label: 'GK',
        outfit: makeTeamBotOutfit(config.team1ColorIndex, true)
      }));
      roster.push(new Player(idx++, 'RIGHT', null, true, {
        isGoalkeeper: true,
        role: 'GK',
        label: 'GK',
        outfit: makeTeamBotOutfit(storyPhase.enemyColorIndex ?? 1, true)
      }));
    }

    return roster;
  }

  let leftHumans = 0;
  let rightHumans = 0;

  if (mpState && mpState.active && mpState.players) {
    const slots = Object.keys(mpState.players)
      .map(Number)
      .filter(s => Number.isInteger(s) && s >= 0 && s < MAX_ONLINE_SLOTS && mpState.players[String(s)])
      .sort((a, b) => a - b);

    slots.forEach(slot => {
      const rp = mpState.players[String(slot)];
      const teamSide = rp.team === 'RIGHT' ? 'RIGHT' : 'LEFT';
      if (teamSide === 'RIGHT') rightHumans++;
      else leftHumans++;
      const isLocal = slot === mpState.localSlot;
      roster.push(new Player(idx++, teamSide, isLocal ? controls[0] : null, false, {
        isGoalkeeper: false,
        role: 'FWD',
        label: (rp.name || `P${slot + 1}`).slice(0, 9),
        onlineSlot: slot,
        outfit: rp.outfit || (isLocal ? p1Outfit : makeTeamBotOutfit(teamSide === 'LEFT' ? config.team1ColorIndex : config.team2ColorIndex)),
        powerId: rp.powerId || (isLocal ? p1Power : 'lightning_dash')
      }));
    });
  } else {
    if (config.p1Team === 'RIGHT') rightHumans++;
    else leftHumans++;
    roster.push(new Player(idx++, config.p1Team || 'LEFT', controls[0], false, {
      isGoalkeeper: false,
      role: 'FWD',
      label: p1Name,
      onlineSlot: 0,
      outfit: p1Outfit,
      powerId: p1Power
    }));

    if (config.p2Mode === 'LEFT' || config.p2Mode === 'RIGHT') {
      if (config.p2Mode === 'RIGHT') rightHumans++;
      else leftHumans++;
      const p2Power = config.p2PowerId || 'lightning_dash';
      const p2Name = (config.p2Label || 'JUG 2').slice(0, 9);
      roster.push(new Player(idx++, config.p2Mode, controls[1], false, {
        isGoalkeeper: false,
        role: 'FWD',
        label: p2Name,
        onlineSlot: 1,
        outfit: makeTeamBotOutfit(config.p2Mode === 'LEFT' ? config.team1ColorIndex : config.team2ColorIndex),
        powerId: p2Power
      }));
    }
  }

  const maxLeftBots = Math.max(0, MAX_FIELD_PER_TEAM - leftHumans);
  const maxRightBots = Math.max(0, MAX_FIELD_PER_TEAM - rightHumans);
  const t1Bots = Math.min(maxLeftBots, config.team1Bots || 0);
  const t2Bots = Math.min(maxRightBots, config.team2Bots || 0);

  for (let b = 0; b < t1Bots; b++) {
    const role = b % 3 === 0 ? 'MID' : (b % 3 === 1 ? 'DEF' : 'FWD');
    roster.push(new Player(idx++, 'LEFT', null, true, {
      isGoalkeeper: false,
      role,
      label: `B1-${b + 1}`,
      outfit: makeTeamBotOutfit(config.team1ColorIndex),
      powerId: 'lightning_dash'
    }));
  }

  for (let b = 0; b < t2Bots; b++) {
    const role = b % 3 === 0 ? 'FWD' : (b % 3 === 1 ? 'DEF' : 'MID');
    roster.push(new Player(idx++, 'RIGHT', null, true, {
      isGoalkeeper: false,
      role,
      label: `B2-${b + 1}`,
      outfit: makeTeamBotOutfit(config.team2ColorIndex),
      powerId: 'lightning_dash'
    }));
  }

  if (config.withGoalkeeper) {
    roster.push(new Player(idx++, 'LEFT', null, true, {
      isGoalkeeper: true,
      role: 'GK',
      label: 'GK',
      outfit: makeTeamBotOutfit(config.team1ColorIndex, true)
    }));
    roster.push(new Player(idx++, 'RIGHT', null, true, {
      isGoalkeeper: true,
      role: 'GK',
      label: 'GK',
      outfit: makeTeamBotOutfit(config.team2ColorIndex, true)
    }));
  }

  return roster;
}

function distributeRow(rowPlayers, xPos, pitch, pitchSpanY) {
  const n = rowPlayers.length;
  rowPlayers.forEach((p, idx) => {
    const laneBias = n === 1 ? 0 : ((idx / (n - 1)) * 2 - 1) * 0.8;
    const y = pitch.centerY + laneBias * (pitchSpanY * 0.4);
    p.laneBias = laneBias;
    p.resetToSpawn(xPos, y);
  });
}

export function assignFormationSpawns(players, pitch) {
  const pitchSpanX = pitch.right - pitch.left;
  const pitchSpanY = pitch.bottom - pitch.top;

  const placeSide = (sidePlayers, isLeft) => {
    const dir = isLeft ? 1 : -1;
    const fieldPlayers = sidePlayers.filter(p => !p.isGoalkeeper);
    const gks = sidePlayers.filter(p => p.isGoalkeeper);

    gks.forEach(gk => {
      const goalX = isLeft ? pitch.left + 26 : pitch.right - 26;
      gk.resetToSpawn(goalX, pitch.centerY);
    });

    const count = fieldPlayers.length;
    if (count === 0) return;

    const frontX = pitch.centerX - dir * (pitchSpanX * 0.12);
    const midX = pitch.centerX - dir * (pitchSpanX * 0.24);
    const backX = pitch.centerX - dir * (pitchSpanX * 0.36);

    if (count <= 2) {
      distributeRow(fieldPlayers, frontX, pitch, pitchSpanY * 0.85);
    } else if (count === 3) {
      distributeRow(fieldPlayers.slice(0, 1), frontX + dir * 18, pitch, pitchSpanY);
      distributeRow(fieldPlayers.slice(1), midX, pitch, pitchSpanY * 0.9);
    } else if (count <= 5) {
      const fwdCount = 2;
      const midCount = count === 5 ? 1 : 0;
      distributeRow(fieldPlayers.slice(0, fwdCount), frontX, pitch, pitchSpanY * 0.85);
      if (midCount > 0) distributeRow(fieldPlayers.slice(fwdCount, fwdCount + midCount), midX, pitch, pitchSpanY);
      distributeRow(fieldPlayers.slice(fwdCount + midCount), backX, pitch, pitchSpanY * 0.9);
    } else {
      // 6 to 10 field players distributed into FWD, MID, DEF lines cleanly
      const fwdCount = count >= 9 ? 3 : 2;
      const midCount = count >= 8 ? (count >= 10 ? 4 : 3) : Math.ceil((count - fwdCount) / 2);
      const defCount = count - fwdCount - midCount;

      const fwds = fieldPlayers.slice(0, fwdCount);
      const mids = fieldPlayers.slice(fwdCount, fwdCount + midCount);
      const defs = fieldPlayers.slice(fwdCount + midCount, fwdCount + midCount + defCount);

      fwds.forEach(p => { p.role = 'FWD'; });
      mids.forEach(p => { p.role = 'MID'; });
      defs.forEach(p => { p.role = 'DEF'; });

      distributeRow(fwds, frontX, pitch, pitchSpanY * 0.88);
      distributeRow(mids, midX, pitch, pitchSpanY * 0.96);
      distributeRow(defs, backX, pitch, pitchSpanY * 0.92);
    }
  };

  placeSide(players.filter(p => p.team === 'LEFT'), true);
  placeSide(players.filter(p => p.team === 'RIGHT'), false);
}
