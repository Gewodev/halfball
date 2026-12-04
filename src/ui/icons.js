const SVG_MAP = {
  back: `<path d="M9 3H7v2H5v2H3v2h2v2h2v2h2v-2H7V9h6V7H7V5h2V3z"/>`,
  shirt: `<path d="M5 2h6l3 3-2 3-1-1v7H5V7L4 8 2 5l3-3zm2 1v1h2V3H7z"/>`,
  boot: `<path d="M3 4h4v5h4l2 2v3H3V4zm0 9h10v1H3v-1z"/>`,
  bolt: `<path d="M9 1L4 9h4l-1 6 5-8H8l1-6z"/>`,
  pack: `<path d="M3 2h10v12H3V2zm2 2v8h6V4H5zm2 2h2v4H7V6z"/>`,
  trophy: `<path d="M4 2h8v4c0 2-1.5 3.5-3 4v2h2v2H5v-2h2v-2C5.5 9.5 4 8 4 6V2zM2 3h2v3H2V3zm10 0h2v3h-2V3z"/>`,
  globe: `<path d="M8 1a7 7 0 100 14A7 7 0 008 1zm0 2c1 0 2 2 2 5s-1 5-2 5-2-2-2-5 1-5 2-5zM3 8h10v1H3V8z"/>`,
  gamepad: `<path d="M2 5h12v6H2V5zm2 2v2h2V7H4zm6 0v1h1V7h-1zm2 1v1h1V8h-1z"/>`,
  gear: `<path d="M7 1h2v2h2l1-1 1 1-1 1v2h2v2h-2v2l1 1-1 1-1-1H9v2H7v-2H5l-1 1-1-1 1-1V9H2V7h2V5L3 4l1-1 1 1h2V1zm1 5a2 2 0 100 4 2 2 0 000-4z"/>`,
  coin: `<path d="M8 2a6 6 0 100 12A6 6 0 008 2zm-1 3h2v6H7V5z"/>`,
  star: `<path d="M8 1l2.2 4.5 5 .7-3.6 3.5.9 5L8 12.3 3.5 14.7l.9-5L.8 6.2l5-.7L8 1z"/>`,
  google: `<path d="M14.5 8.1c0-.5-.1-1-.2-1.5H8v2.9h3.6c-.2.9-.7 1.7-1.5 2.2v1.8h2.4c1.4-1.3 2-3.2 2-5.4z" fill="#4285F4"/><path d="M8 14.7c1.8 0 3.3-.6 4.5-1.6l-2.4-1.8c-.6.4-1.3.6-2.1.6-1.6 0-3-.9-3.5-2.3H2.1v1.9C3.3 13.4 5.5 14.7 8 14.7z" fill="#34A853"/><path d="M4.5 9.6c-.1-.5-.2-1-.2-1.6s.1-1.1.2-1.6V4.5H2.1C1.4 5.6 1 6.8 1 8s.4 2.4 1.1 3.5l2.4-1.9z" fill="#FBBC05"/><path d="M8 4.1c1 0 1.9.3 2.6 1l2-2C11.3 1.9 9.8 1.3 8 1.3 5.5 1.3 3.3 2.6 2.1 4.5l2.4 1.9C5 5 6.4 4.1 8 4.1z" fill="#EA4335"/>`,
  sound: `<path d="M2 6h3l4-3v10L5 10H2V6zm9-1l2 2-2 2 1 1 3-3-3-3-1 1z"/>`,
  lock: `<path d="M5 6V4a3 3 0 016 0v2h1v8H4V6h1zm2 0h2V4a1 1 0 00-2 0v2z"/>`,
  check: `<path d="M6.5 11.5L3 8l1.5-1.5 2 2 5-5L13 5l-6.5 6.5z"/>`,
  users: `<path d="M5 3a2.5 2.5 0 110 5 2.5 2.5 0 010-5zm6 1a2 2 0 110 4 2 2 0 010-4zM2 13v-1a3 3 0 016 0v1H2zm7 0v-1a2.5 2.5 0 015 0v1H9z"/>`,
  flame: `<path d="M8 1c1 3 4 4 4 8a4 4 0 11-8 0c0-2 1-4 2-5 0 2 1 3 2 3 0-2 0-4 0-6z"/>`,
  snow: `<path d="M7 1h2v14H7V1zM1 7h14v2H1V7zm2.5-3.5l9 9-1.4 1.4-9-9 1.4-1.4zm9 0l-9 9 1.4 1.4 9-9-1.4-1.4z"/>`,
  magnet: `<path d="M3 2h3v6a2 2 0 004 0V2h3v6a5 5 0 01-10 0V2zM3 2h3v2H3V2zm7 0h3v2h-3V2z"/>`,
  wave: `<path d="M8 2a6 6 0 100 12A6 6 0 008 2zm0 2a4 4 0 110 8 4 4 0 010-8zm0 2a2 2 0 100 4 2 2 0 000-4z"/>`,
  refresh: `<path d="M8 2a6 6 0 105.6 8h-2.1A4 4 0 118 4c1.1 0 2.1.4 2.8 1.2L9 7h5V2l-1.8 1.8A6 6 0 008 2z"/>`,
  copy: `<path d="M5 2h8v10H5V2zm-2 3h1v8h7v1H3V5z"/>`,
  mail: `<path d="M2 3h12v10H2V3zm2 2v.4l4 2.7 4-2.7V5H4zm8 2.4l-4 2.7-4-2.7V11h8V7.4z"/>`,
  shield: `<path d="M8 1l6 2v4c0 3.8-2.5 6.8-6 8-3.5-1.2-6-4.2-6-8V3l6-2zm-1 9.5L11.5 6 10 4.5 7 7.5 5.5 6 4 7.5l3 3z"/>`,
  crown: `<path d="M2 12h12v2H2v-2zm0-1L1 5l4 3 3-5 3 5 4-3-1 6H2z"/>`
};

export function icon(name, size = 16, color = 'currentColor') {
  const path = SVG_MAP[name] || SVG_MAP.star;
  const useCustomColor = name === 'google' ? '' : ` fill="${color}"`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true"${useCustomColor} style="flex-shrink:0;">${path}</svg>`;
}
