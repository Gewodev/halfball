export const PITCH_PRESETS = {
  NORMAL: {
    id: 'NORMAL',
    label: 'ESTADIO NORMAL',
    isBig: false,
    canvasW: 960,
    canvasH: 600,
    left: 72,
    right: 888,
    top: 78,
    bottom: 556,
    centerX: 480,
    centerY: 317,
    centerRadius: 68,
    goalWidth: 34,
    goalHeight: 136,
    goalTop: 317 - 68,
    goalBottom: 317 + 68,
    penaltyWidth: 96,
    penaltyHeight: 224,
    gkBoxWidth: 54,
    gkBoxHeight: 158
  },
  BIG: {
    id: 'BIG',
    label: 'ESTADIO GRANDE',
    isBig: true,
    canvasW: 1200,
    canvasH: 750,
    left: 84,
    right: 1116,
    top: 84,
    bottom: 702,
    centerX: 600,
    centerY: 393,
    centerRadius: 86,
    goalWidth: 44,
    goalHeight: 196,
    goalTop: 393 - 98,
    goalBottom: 393 + 98,
    penaltyWidth: 132,
    penaltyHeight: 312,
    gkBoxWidth: 74,
    gkBoxHeight: 222
  },
  MEGA: {
    id: 'MEGA',
    label: 'MEGA ESTADIO 10v10',
    isBig: true,
    canvasW: 1520,
    canvasH: 920,
    left: 96,
    right: 1424,
    top: 90,
    bottom: 864,
    centerX: 760,
    centerY: 477,
    centerRadius: 104,
    goalWidth: 50,
    goalHeight: 232,
    goalTop: 477 - 116,
    goalBottom: 477 + 116,
    penaltyWidth: 168,
    penaltyHeight: 380,
    gkBoxWidth: 88,
    gkBoxHeight: 256
  }
};

export const MAX_FIELD_PER_TEAM = 10;
export const MAX_ONLINE_SLOTS = 20;

export function pickPitchPreset(maxFieldPerTeam) {
  if (maxFieldPerTeam > 6) return PITCH_PRESETS.MEGA;
  if (maxFieldPerTeam > 3) return PITCH_PRESETS.BIG;
  return PITCH_PRESETS.NORMAL;
}

export const PHYSICS = {
  playerRadius: 15,
  playerAccel: 1450,
  playerFriction: 8.5,
  playerMaxSpeed: 218,
  ballCarrierSpeedMult: 0.82,
  playerBounce: 0.35,

  dashSpeed: 415,
  dashDuration: 0.17,
  dashCooldown: 1.5,
  ballCarrierDashRechargeRate: 0.55,
  dribbleStealRadius: 36,

  slideSpeed: 390,
  slideDuration: 0.3,
  slideCooldown: 1.8,
  slideRecovery: 0.22,
  slideStealRadius: 42,

  kickPower: 500,
  kickMaxBallSpeed: 560,
  kickCooldown: 0.36,
  pokeStealRadius: 34,
  dribbleHoldDist: 17,
  stealImmunityTime: 0.32,

  gkCatchRadius: 27,
  gkDiveSpeed: 350,

  ballRadius: 8,
  ballFriction: 1.45,
  ballWallRestitution: 0.76,
  ballPostRestitution: 0.82
};

export const BOT_DIFFICULTIES = {
  EASY: {
    id: 'EASY',
    label: 'FÁCIL',
    badgeColor: '#69db7c',
    desc: 'IA Novata · Persecución suave y arquero relajado',
    reactionInterval: 0.26,
    speedMult: 0.72,
    gkSpeedMult: 0.72,
    predictionTime: 0.03,
    aimJitter: 0.32,
    shootDistance: 245,
    dashChance: 0.16,
    slideChance: 0.12,
    passChance: 0.24,
    defensiveCover: false
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'NORMAL',
    badgeColor: '#ffe066',
    desc: 'IA Equilibrada · Roles tácticos, pases y arquero atento',
    reactionInterval: 0.15,
    speedMult: 0.86,
    gkSpeedMult: 0.88,
    predictionTime: 0.16,
    aimJitter: 0.15,
    shootDistance: 275,
    dashChance: 0.44,
    slideChance: 0.38,
    passChance: 0.48,
    defensiveCover: true
  },
  HARD: {
    id: 'HARD',
    label: 'DIFÍCIL',
    badgeColor: '#ff8787',
    desc: 'IA Táctica · Juego en equipo, remates colocados y arquero ágil',
    reactionInterval: 0.09,
    speedMult: 0.98,
    gkSpeedMult: 1.03,
    predictionTime: 0.27,
    aimJitter: 0.06,
    shootDistance: 315,
    dashChance: 0.72,
    slideChance: 0.68,
    passChance: 0.68,
    defensiveCover: true
  }
};

export const TEAM_PALETTE = [
  { id: 'BLUE',   name: 'AZUL',     primary: '#228be6', secondary: '#74c0fc', dark: '#1864ab' },
  { id: 'RED',    name: 'ROJO',     primary: '#fa5252', secondary: '#ffa8a8', dark: '#c92a2a' },
  { id: 'GREEN',  name: 'VERDE',    primary: '#40c057', secondary: '#8ce99a', dark: '#2b8a3e' },
  { id: 'YELLOW', name: 'DORADO',   primary: '#fcc419', secondary: '#ffe066', dark: '#d97706' },
  { id: 'PURPLE', name: 'PÚRPURA',  primary: '#ae3ec9', secondary: '#e599f7', dark: '#862e9c' },
  { id: 'ORANGE', name: 'NARANJA',  primary: '#fd7e14', secondary: '#ffc078', dark: '#d9480f' },
  { id: 'CYAN',   name: 'CIAN',     primary: '#15aabf', secondary: '#66d9e8', dark: '#0b7285' },
  { id: 'PINK',   name: 'ROSA',     primary: '#e64980', secondary: '#faa2c1', dark: '#a61e4d' }
];

export const GAME_MODES = [
  { id: 'CLASSIC',     label: 'CLÁSICO (2 MIN)',  desc: 'Partido de 2 minutos · Gana quien anote más goles', duration: 120 },
  { id: 'BLITZ',       label: 'BLITZ (1 MIN)',    desc: 'Partido relámpago de 1 minuto de pura acción',      duration: 60 },
  { id: 'FIRST_TO_X',  label: 'PRIMERO A X',      desc: 'Gana el primer equipo en alcanzar la meta de goles', duration: 0 },
  { id: 'GOLDEN_GOAL', label: 'GOL DE ORO',       desc: 'Muerte súbita · El siguiente gol gana al instante', duration: 0 }
];

export const TARGET_SCORES = [3, 5, 7, 10];

export const DEFAULT_CONTROLS = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', kick: 'Space', dash: 'ShiftLeft', slide: 'KeyQ', power: 'KeyE' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', kick: 'Enter', dash: 'ShiftRight', slide: 'ControlRight', power: 'KeyM' }
];

export function cloneDefaultControls() {
  return DEFAULT_CONTROLS.map(c => ({ ...c }));
}

export function formatKeyCode(code) {
  if (!code) return 'NONE';
  if (code === 'Space') return 'ESPACIO';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6);
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  if (code === 'ShiftRight') return 'R-SHIFT';
  if (code === 'ShiftLeft') return 'SHIFT';
  if (code === 'ControlRight') return 'R-CTRL';
  if (code === 'ControlLeft') return 'CTRL';
  return code.toUpperCase();
}
