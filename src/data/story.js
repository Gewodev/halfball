export const STORY_PHASES = [
  {
    id: 1,
    code: 'FASE 1',
    title: 'Potrero del Barrio',
    subtitle: 'Tu debut callejero 1v1',
    bossName: 'Nico Callejero',
    bossQuote: '¡Nadie pasa de mi esquina sin ganarme primero!',
    stadiumTheme: 'barrio',
    allyBots: 0,
    enemyBots: 1,
    withGoalkeeper: false,
    botDifficulty: 'EASY',
    duration: 75,
    enemyColorIndex: 5, // Orange
    bossPowerId: 'lightning_dash',
    rewardCoins: 160,
    rewardPowerId: 'fire_shot',
    rewardJerseyId: null,
    rewardBootsId: 'neon_sprint'
  },
  {
    id: 2,
    code: 'FASE 2',
    title: 'Cancha Escolar',
    subtitle: 'Duelo táctico 2v2 con Arqueros',
    bossName: 'Capitana Sofía',
    bossQuote: 'Aquí jugamos con arquero y paredes rápidas.',
    stadiumTheme: 'escolar',
    allyBots: 1,
    enemyBots: 2,
    withGoalkeeper: true,
    botDifficulty: 'EASY',
    duration: 90,
    enemyColorIndex: 1, // Red
    bossPowerId: 'fire_shot',
    rewardCoins: 240,
    rewardPowerId: 'frost_tackle',
    rewardJerseyId: 'sunset_striker',
    rewardBootsId: null
  },
  {
    id: 3,
    code: 'FASE 3',
    title: 'Estadio Municipal',
    subtitle: 'Torneo regional 3v3',
    bossName: 'Muro Mateo',
    bossQuote: 'Mi defensa congela hasta los mejores delanteros.',
    stadiumTheme: 'municipal',
    allyBots: 2,
    enemyBots: 3,
    withGoalkeeper: true,
    botDifficulty: 'MEDIUM',
    duration: 100,
    enemyColorIndex: 6, // Cyan
    bossPowerId: 'frost_tackle',
    rewardCoins: 320,
    rewardPowerId: 'ball_magnet',
    rewardJerseyId: 'midnight_cyan',
    rewardBootsId: 'aqua_glide'
  },
  {
    id: 4,
    code: 'FASE 4',
    title: 'Copa Nocturna',
    subtitle: 'Estadio Grande 4v4 bajo reflectores',
    bossName: 'Rayo Valentina',
    bossQuote: 'En cancha grande mi imán controla todo el mediocampo.',
    stadiumTheme: 'nocturno',
    allyBots: 3,
    enemyBots: 4,
    withGoalkeeper: true,
    botDifficulty: 'MEDIUM',
    duration: 110,
    enemyColorIndex: 4, // Purple
    bossPowerId: 'ball_magnet',
    rewardCoins: 420,
    rewardPowerId: 'shockwave',
    rewardJerseyId: 'phantom_violet',
    rewardBootsId: 'blaze_cleats'
  },
  {
    id: 5,
    code: 'FASE 5',
    title: 'Arena Neo-Pixel',
    subtitle: 'Semifinal Élite 5v5 con poderes',
    bossName: 'Ciber-Striker',
    bossQuote: 'Cálculos al 100%. Prepárate para mi onda expansiva.',
    stadiumTheme: 'neopixel',
    allyBots: 4,
    enemyBots: 5,
    withGoalkeeper: true,
    botDifficulty: 'HARD',
    duration: 120,
    enemyColorIndex: 2, // Green
    bossPowerId: 'shockwave',
    rewardCoins: 580,
    rewardPowerId: null,
    rewardJerseyId: 'obsidian_neon',
    rewardBootsId: 'shadow_pulse'
  },
  {
    id: 6,
    code: 'FASE 6',
    title: 'Final Mundial HalfBall',
    subtitle: 'Gran Final 6v6 por la Corona Dorada',
    bossName: 'Rey Dorado',
    bossQuote: 'Solo una leyenda merece el Meteoro Supremo y la Copa.',
    stadiumTheme: 'mundial',
    allyBots: 5,
    enemyBots: 6,
    withGoalkeeper: true,
    botDifficulty: 'HARD',
    duration: 120,
    enemyColorIndex: 3, // Gold
    bossPowerId: 'meteor_strike',
    rewardCoins: 1000,
    rewardPowerId: 'meteor_strike',
    rewardJerseyId: 'golden_king',
    rewardBootsId: 'golden_boot'
  }
];

export function getStoryPhase(id) {
  return STORY_PHASES.find(p => p.id === id) || STORY_PHASES[0];
}
