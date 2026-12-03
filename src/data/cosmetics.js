export const SKIN_TONES = [
  { id: 'light',  name: 'Claro',   hex: '#ffd8b1', shade: '#e3b083' },
  { id: 'warm',   name: 'Trigueño',hex: '#e0a97a', shade: '#bd8352' },
  { id: 'tan',    name: 'Canela',  hex: '#b97b4c', shade: '#915a32' },
  { id: 'deep',   name: 'Oscuro',  hex: '#6f4124', shade: '#4c2a15' }
];

export const HAIR_STYLES = [
  { id: 'classic', name: 'Clásico' },
  { id: 'spiky',   name: 'Puntas' },
  { id: 'bandana', name: 'Cinta Pro' },
  { id: 'crown',   name: 'Corona' }
];

export const HAIR_COLORS = [
  { id: 'black',  name: 'Negro',   hex: '#1c1926' },
  { id: 'brown',  name: 'Castaño', hex: '#5c3a21' },
  { id: 'blonde', name: 'Rubio',   hex: '#f5c242' },
  { id: 'red',    name: 'Rojo',    hex: '#d93829' },
  { id: 'cyan',   name: 'Neón',    hex: '#22d3ee' },
  { id: 'white',  name: 'Platino', hex: '#e2e8f0' }
];

export const JERSEY_CATALOG = [
  { id: 'royal_classic',  name: 'Azul Real',       primary: '#2563eb', accent: '#93c5fd', pattern: 'solid',   rarity: 'common',    unlockedByDefault: true },
  { id: 'crimson_pro',    name: 'Furia Roja',      primary: '#dc2626', accent: '#fca5a5', pattern: 'stripes', rarity: 'common',    unlockedByDefault: true },
  { id: 'emerald_barrio', name: 'Verde Barrio',    primary: '#16a34a', accent: '#bbf7d0', pattern: 'sash',    rarity: 'common',    unlockedByDefault: true },
  { id: 'midnight_cyan',  name: 'Ciber Cian',      primary: '#0e7490', accent: '#67e8f9', pattern: 'hoops',   rarity: 'rare',      unlockedByDefault: false },
  { id: 'sunset_striker', name: 'Atardecer',       primary: '#ea580c', accent: '#fde047', pattern: 'sash',    rarity: 'rare',      unlockedByDefault: false },
  { id: 'phantom_violet', name: 'Sombra Violeta',  primary: '#7e22ce', accent: '#f0abfc', pattern: 'stripes', rarity: 'epic',      unlockedByDefault: false },
  { id: 'obsidian_neon',  name: 'Obsidiana Pro',   primary: '#18181b', accent: '#4ade80', pattern: 'hoops',   rarity: 'epic',      unlockedByDefault: false },
  { id: 'golden_king',    name: 'Oro Campeón',     primary: '#d97706', accent: '#fef08a', pattern: 'crown',   rarity: 'legendary', unlockedByDefault: false }
];

export const SHORTS_COLORS = [
  { id: 'navy',   name: 'Azul Marino', hex: '#1e293b' },
  { id: 'white',  name: 'Blanco',      hex: '#f8fafc' },
  { id: 'black',  name: 'Negro',       hex: '#0f172a' },
  { id: 'red',    name: 'Carmesí',     hex: '#991b1b' },
  { id: 'gold',   name: 'Dorado',      hex: '#b45309' },
  { id: 'green',  name: 'Esmeralda',   hex: '#166534' }
];

export const BOOTS_CATALOG = [
  { id: 'street_black',  name: 'Botín Urbano',    primary: '#1f2937', sole: '#9ca3af', trail: null,      rarity: 'common',    unlockedByDefault: true },
  { id: 'classic_white', name: 'Blanco Clásico',  primary: '#f8fafc', sole: '#334155', trail: null,      rarity: 'common',    unlockedByDefault: true },
  { id: 'neon_sprint',   name: 'Sprint Neón',     primary: '#22c55e', sole: '#fef08a', trail: '#86efac', rarity: 'rare',      unlockedByDefault: false },
  { id: 'aqua_glide',    name: 'Hielo Cian',      primary: '#06b6d4', sole: '#e0f2fe', trail: '#67e8f9', rarity: 'rare',      unlockedByDefault: false },
  { id: 'blaze_cleats',  name: 'Botines Fuego',   primary: '#ef4444', sole: '#fde047', trail: '#fb923c', rarity: 'epic',      unlockedByDefault: false },
  { id: 'shadow_pulse',  name: 'Pulso Púrpura',   primary: '#9333ea', sole: '#f5d0fe', trail: '#d8b4fe', rarity: 'epic',      unlockedByDefault: false },
  { id: 'golden_boot',   name: 'Bota de Oro',     primary: '#eab308', sole: '#ffffff', trail: '#fde047', rarity: 'legendary', unlockedByDefault: false }
];

export const STADIUM_THEMES = {
  barrio:    { name: 'Potrero de Día',     turfA: '#3ca344', turfB: '#32923b', border: '#216129', stands: '#3d3028', nightGlow: false, adText: 'HALFBALL BARRIO' },
  escolar:   { name: 'Cancha Escolar',     turfA: '#2f9e44', turfB: '#28893b', border: '#1d5e2a', stands: '#2c3652', nightGlow: false, adText: 'COPA ESCOLAR' },
  municipal: { name: 'Estadio Municipal',  turfA: '#2b9348', turfB: '#237a3b', border: '#175427', stands: '#252940', nightGlow: true,  adText: 'ESTADIO MUNICIPAL' },
  nocturno:  { name: 'Copa Nocturna',      turfA: '#1f7a3d', turfB: '#196633', border: '#124724', stands: '#191b33', nightGlow: true,  adText: 'NOCHE DE COPA' },
  neopixel:  { name: 'Arena Neo-Pixel',    turfA: '#1d6f5f', turfB: '#165a4d', border: '#0f3f36', stands: '#21163b', nightGlow: true,  adText: 'NEO PIXEL ARENA' },
  mundial:   { name: 'Estadio Mundial',    turfA: '#2fa84f', turfB: '#279143', border: '#1b632d', stands: '#382419', nightGlow: true,  adText: 'FINAL MUNDIAL HALFBALL' }
};

export function getDefaultOutfit() {
  return {
    jerseyId: 'royal_classic',
    shortsColor: '#1e293b',
    bootsId: 'street_black',
    skinId: 'warm',
    hairStyle: 'classic',
    hairColor: '#1c1926'
  };
}

export function resolveOutfitVisuals(outfit = {}) {
  const safe = { ...getDefaultOutfit(), ...outfit };
  const jersey = JERSEY_CATALOG.find(j => j.id === safe.jerseyId) || JERSEY_CATALOG[0];
  const boots = BOOTS_CATALOG.find(b => b.id === safe.bootsId) || BOOTS_CATALOG[0];
  const skin = SKIN_TONES.find(s => s.id === safe.skinId) || SKIN_TONES[1];
  return {
    ...safe,
    jersey,
    boots,
    skin
  };
}
