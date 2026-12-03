export const POWERS_CATALOG = [
  {
    id: 'lightning_dash',
    name: 'Turbo Relámpago',
    short: 'RELÁMPAGO',
    rarity: 'common',
    color: '#38bdf8',
    icon: 'bolt',
    desc: 'Aumenta tu velocidad +48% por 2.5s y roba el balón al rozar rivales.',
    unlockSource: 'Inicial / Fase 1 Historia',
    unlockedByDefault: true
  },
  {
    id: 'fire_shot',
    name: 'Tiro de Fuego',
    short: 'FUEGO',
    rarity: 'rare',
    color: '#fb923c',
    icon: 'flame',
    desc: 'Tu próximo disparo sale llameante a 1.65x velocidad e imparable.',
    unlockSource: 'Fase 2 Historia o Sobres',
    unlockedByDefault: false
  },
  {
    id: 'frost_tackle',
    name: 'Barrida Glacial',
    short: 'HIELO',
    rarity: 'rare',
    color: '#67e8f9',
    icon: 'snow',
    desc: 'Desata una onda de hielo que ralentiza rivales cercanos por 2.4s.',
    unlockSource: 'Fase 3 Historia o Sobres',
    unlockedByDefault: false
  },
  {
    id: 'ball_magnet',
    name: 'Imán de Balón',
    short: 'IMÁN',
    rarity: 'epic',
    color: '#c084fc',
    icon: 'magnet',
    desc: 'Atrae el balón suelto hacia tus pies en un radio amplio durante 2.6s.',
    unlockSource: 'Fase 4 Historia o Sobres',
    unlockedByDefault: false
  },
  {
    id: 'shockwave',
    name: 'Onda de Choque',
    short: 'CHOQUE',
    rarity: 'epic',
    color: '#4ade80',
    icon: 'wave',
    desc: 'Pulso expansivo que empuja y aturde a rivales cercanos abriendo paso.',
    unlockSource: 'Fase 5 Historia o Sobres',
    unlockedByDefault: false
  },
  {
    id: 'meteor_strike',
    name: 'Meteoro Supremo',
    short: 'METEORO',
    rarity: 'legendary',
    color: '#facc15',
    icon: 'star',
    desc: 'Disparo parabólico legendario de altísima potencia con explosión dorada.',
    unlockSource: 'Fase 6 Historia o Sobre Legendario',
    unlockedByDefault: false
  }
];

export const PACKS_CATALOG = [
  {
    id: 'bronze_pack',
    name: 'Sobre Bronce',
    cost: 120,
    rarity: 'common',
    desc: '1 ítem garantizado: Camiseta, Botines o Poder (Común / Raro).',
    weights: { common: 0.45, rare: 0.45, epic: 0.1, legendary: 0 }
  },
  {
    id: 'epic_pack',
    name: 'Sobre Épico',
    cost: 280,
    rarity: 'epic',
    desc: 'Alta probabilidad de Poderes Épicos, Botines con estela y Camisetas Pro.',
    weights: { common: 0.05, rare: 0.4, epic: 0.48, legendary: 0.07 }
  },
  {
    id: 'legend_pack',
    name: 'Sobre Legendario',
    cost: 520,
    rarity: 'legendary',
    desc: 'Probabilidad máxima de Oro Campeón, Bota de Oro y Meteoro Supremo.',
    weights: { common: 0, rare: 0.15, epic: 0.45, legendary: 0.4 }
  }
];

export const REDEEM_CODES = {
  HALFBALL2026: {
    label: 'Bono de Lanzamiento HalfBall',
    coins: 250,
    bootsId: 'neon_sprint',
    message: '+250 Monedas y Botines Sprint Neón desbloqueados!'
  },
  PIXELPRO: {
    label: 'Kit Pixel Pro',
    coins: 150,
    jerseyId: 'midnight_cyan',
    message: '+150 Monedas y Camiseta Ciber Cian desbloqueada!'
  },
  GOLDEORO: {
    label: 'Regalo Poder de Fuego',
    coins: 100,
    powerId: 'fire_shot',
    message: '+100 Monedas y Poder Tiro de Fuego desbloqueado!'
  },
  SOCCERLAN: {
    label: 'Bono Torneo LAN',
    coins: 300,
    bootsId: 'aqua_glide',
    message: '+300 Monedas y Botines Hielo Cian desbloqueados!'
  }
};

export function getPowerById(id) {
  return POWERS_CATALOG.find(p => p.id === id) || POWERS_CATALOG[0];
}
