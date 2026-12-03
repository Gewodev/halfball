import { getDefaultOutfit, JERSEY_CATALOG, BOOTS_CATALOG } from '../../data/cosmetics.js';
import { POWERS_CATALOG } from '../../data/powers.js';
import { STORY_PHASES } from '../../data/story.js';

const ACCOUNTS_KEY = 'halfball_accounts_v2';
const ACTIVE_ACCOUNT_KEY = 'halfball_active_account_v2';
const SERVERS_KEY = 'halfball_local_servers_v2';
const HISTORY_KEY = 'halfball_local_history_v2';

export function validateUsername(username = '') {
  const clean = String(username || '').trim().replace(/\s+/g, ' ').slice(0, 16);
  if (clean.length < 2) {
    return { valid: false, clean, error: 'El username debe tener al menos 2 caracteres.' };
  }
  if (!/^[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ _.-]{2,16}$/.test(clean)) {
    return { valid: false, clean, error: 'Usa letras, números, espacios o guiones en el username.' };
  }
  return { valid: true, clean, error: '' };
}

export function validateEmail(email = '') {
  const clean = String(email || '').trim().toLowerCase();
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
  return {
    valid,
    clean,
    error: valid ? '' : 'Ingresa un correo electrónico válido (ej. nombre@correo.com).'
  };
}

export function evaluatePasswordStrength(password = '') {
  const pw = String(password || '');
  const hasMinLen = pw.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(pw);
  const hasDigit = /\d/.test(pw);
  const hasMixedOrSymbol = /[^a-zA-Z0-9]/.test(pw) || (/[A-Z]/.test(pw) && /[a-z]/.test(pw));
  let score = 0;
  if (hasMinLen) score += 1;
  if (hasLetter) score += 1;
  if (hasDigit) score += 1;
  if (pw.length >= 12 || hasMixedOrSymbol) score += 1;

  const valid = hasMinLen && hasLetter && hasDigit;
  let level = 'weak';
  let label = 'DÉBIL (mín. 8 caracteres, letra y número)';
  if (valid && score >= 4) {
    level = 'strong';
    label = 'FUERTE';
  } else if (valid) {
    level = 'medium';
    label = 'MEDIA (válida)';
  }
  return { valid, level, score, label, hasMinLen, hasLetter, hasDigit };
}

export function createDefaultProfile({
  id,
  username,
  email = '',
  authProvider = 'local',
  googleLinked = false,
  emailVerified = false
}) {
  return {
    id,
    username: (username || 'JUGADOR').trim().slice(0, 16) || 'JUGADOR',
    email: (email || '').trim().toLowerCase(),
    authProvider,
    googleLinked,
    emailVerified: Boolean(emailVerified),
    coins: 200,
    xp: 0,
    level: 1,
    wins: 0,
    goalsScored: 0,
    outfit: getDefaultOutfit(),
    unlockedJerseys: JERSEY_CATALOG.filter(j => j.unlockedByDefault).map(j => j.id),
    unlockedBoots: BOOTS_CATALOG.filter(b => b.unlockedByDefault).map(b => b.id),
    unlockedPowers: POWERS_CATALOG.filter(p => p.unlockedByDefault).map(p => p.id),
    equippedPowerId: 'lightning_dash',
    redeemedCodes: [],
    story: {
      highestUnlocked: 1,
      stars: {}
    }
  };
}

export function normalizeProfile(raw, fallbackId = 'local_player') {
  const base = createDefaultProfile({
    id: raw?.id || fallbackId,
    username: raw?.username || 'JUGADOR',
    email: raw?.email || '',
    authProvider: raw?.authProvider || 'local',
    googleLinked: Boolean(raw?.googleLinked),
    emailVerified: Boolean(raw?.emailVerified)
  });
  return {
    ...base,
    ...raw,
    emailVerified: Boolean(raw?.emailVerified ?? base.emailVerified),
    outfit: { ...base.outfit, ...(raw?.outfit || {}) },
    unlockedJerseys: [...new Set([...base.unlockedJerseys, ...(raw?.unlockedJerseys || [])])],
    unlockedBoots: [...new Set([...base.unlockedBoots, ...(raw?.unlockedBoots || [])])],
    unlockedPowers: [...new Set([...base.unlockedPowers, ...(raw?.unlockedPowers || [])])],
    redeemedCodes: [...new Set(raw?.redeemedCodes || [])],
    story: {
      highestUnlocked: Math.max(1, Math.min(STORY_PHASES.length, Number(raw?.story?.highestUnlocked) || 1)),
      stars: { ...(raw?.story?.stars || {}) }
    }
  };
}

export class LocalDatabaseAdapter {
  constructor() {
    this.name = 'local';
  }

  readStorage(key, fallback) {
    try {
      const raw = typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null;
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  writeStorage(key, value) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, JSON.stringify(value));
      }
    } catch {
      // ignore storage quota errors
    }
  }

  async init() {
    return { ok: true, provider: 'local' };
  }

  async restoreSession() {
    const lastId = typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem(ACTIVE_ACCOUNT_KEY)
      : null;
    if (!lastId) return null;
    const accounts = this.readStorage(ACCOUNTS_KEY, {});
    return accounts[lastId] ? normalizeProfile(accounts[lastId], lastId) : null;
  }

  async register({ username, email, password }) {
    const uCheck = validateUsername(username);
    if (!uCheck.valid) throw new Error(uCheck.error);
    const eCheck = validateEmail(email);
    if (!eCheck.valid) throw new Error(eCheck.error);
    const pwCheck = evaluatePasswordStrength(password);
    if (!pwCheck.valid) throw new Error('La contraseña debe tener al menos 8 caracteres e incluir letras y números.');

    const accounts = this.readStorage(ACCOUNTS_KEY, {});
    if (Object.values(accounts).some(a => a.email === eCheck.clean)) {
      throw new Error('Ese correo ya está registrado localmente.');
    }

    const id = 'local_' + eCheck.clean.replace(/[^a-z0-9]/g, '_');
    const profile = createDefaultProfile({
      id,
      username: uCheck.clean,
      email: eCheck.clean,
      authProvider: 'local-email',
      emailVerified: true
    });
    profile._passHash = btoa(password);
    accounts[id] = profile;
    this.writeStorage(ACCOUNTS_KEY, accounts);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ACTIVE_ACCOUNT_KEY, id);
    }
    return { profile, requiresEmailVerification: false, email: eCheck.clean };
  }

  async login({ email, password }) {
    const eCheck = validateEmail(email);
    if (!eCheck.valid) throw new Error(eCheck.error);
    if (!password) throw new Error('Ingresa tu contraseña.');

    const accounts = this.readStorage(ACCOUNTS_KEY, {});
    const found = Object.values(accounts).find(a => a.email === eCheck.clean);
    if (!found) throw new Error('Cuenta no encontrada. Regístrate o entra como invitado.');
    if (found._passHash && found._passHash !== btoa(password || '')) {
      throw new Error('Contraseña incorrecta.');
    }
    const profile = normalizeProfile({ ...found, emailVerified: found.authProvider !== 'guest' }, found.id);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ACTIVE_ACCOUNT_KEY, profile.id);
    }
    return profile;
  }

  async resendVerificationEmail(email) {
    const eCheck = validateEmail(email);
    if (!eCheck.valid) throw new Error(eCheck.error);
    return {
      ok: true,
      message: 'Modo local activo: tu correo ya figura verificado en este navegador.'
    };
  }

  async sendPasswordReset(email) {
    const eCheck = validateEmail(email);
    if (!eCheck.valid) throw new Error(eCheck.error);
    const accounts = this.readStorage(ACCOUNTS_KEY, {});
    const found = Object.values(accounts).find(a => a.email === eCheck.clean);
    if (!found) {
      throw new Error('No hay ninguna cuenta local registrada con ese correo.');
    }
    return {
      ok: true,
      message: 'En modo local puedes cambiar tu contraseña desde Vestuario > Cuenta & Seguridad. Conecta Supabase para envío por correo.'
    };
  }

  async updatePassword(userId, newPassword) {
    const pwCheck = evaluatePasswordStrength(newPassword);
    if (!pwCheck.valid) throw new Error('La nueva contraseña debe tener al menos 8 caracteres, letra y número.');
    const accounts = this.readStorage(ACCOUNTS_KEY, {});
    if (!userId || !accounts[userId]) throw new Error('Cuenta no encontrada.');
    accounts[userId]._passHash = btoa(newPassword);
    this.writeStorage(ACCOUNTS_KEY, accounts);
    return { ok: true };
  }

  async loginWithGoogle(preferredName = '', currentProfile = null) {
    const clean = (preferredName || currentProfile?.username || 'GOOGLE PRO').trim().slice(0, 16);
    const id = currentProfile?.id || 'google_local_' + clean.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const accounts = this.readStorage(ACCOUNTS_KEY, {});
    const existing = accounts[id] || currentProfile || {};
    const profile = normalizeProfile({
      ...existing,
      id,
      username: clean,
      email: existing.email || `${clean.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jugador'}@gmail.com`,
      authProvider: 'google-local',
      googleLinked: true
    }, id);
    accounts[id] = profile;
    this.writeStorage(ACCOUNTS_KEY, accounts);
    window.localStorage?.setItem(ACTIVE_ACCOUNT_KEY, id);
    return { profile, mode: 'local-preview' };
  }

  async loginAsGuest(username = 'INVITADO') {
    const clean = (username || 'INVITADO').trim().slice(0, 16) || 'INVITADO';
    const id = 'guest_local';
    const accounts = this.readStorage(ACCOUNTS_KEY, {});
    const existing = accounts[id];
    const profile = normalizeProfile(
      existing ? { ...existing, username: clean || existing.username } : { id, username: clean, authProvider: 'guest' },
      id
    );
    accounts[id] = profile;
    this.writeStorage(ACCOUNTS_KEY, accounts);
    window.localStorage?.setItem(ACTIVE_ACCOUNT_KEY, id);
    return profile;
  }

  async logout() {
    window.localStorage?.removeItem(ACTIVE_ACCOUNT_KEY);
  }

  async saveProfile(profile) {
    if (!profile) return;
    const accounts = this.readStorage(ACCOUNTS_KEY, {});
    accounts[profile.id] = profile;
    this.writeStorage(ACCOUNTS_KEY, accounts);
    window.localStorage?.setItem(ACTIVE_ACCOUNT_KEY, profile.id);
  }

  async recordMatch(entry) {
    const list = this.readStorage(HISTORY_KEY, []);
    list.unshift({ ...entry, created_at: new Date().toISOString() });
    this.writeStorage(HISTORY_KEY, list.slice(0, 40));
  }

  async getLeaderboard(limit = 10) {
    const accounts = this.readStorage(ACCOUNTS_KEY, {});
    return Object.values(accounts)
      .sort((a, b) => (b.wins || 0) - (a.wins || 0))
      .slice(0, limit)
      .map(p => ({ username: p.username, level: p.level || 1, wins: p.wins || 0, goals_scored: p.goalsScored || 0 }));
  }

  async listPublicServers() {
    const map = this.readStorage(SERVERS_KEY, {});
    const now = Date.now();
    return Object.values(map).filter(s => s && s.is_public && now - s.updated_at < 45000);
  }

  async upsertPublicServer(server) {
    const map = this.readStorage(SERVERS_KEY, {});
    map[server.code] = { ...server, updated_at: Date.now() };
    this.writeStorage(SERVERS_KEY, map);
  }

  async removePublicServer(code) {
    const map = this.readStorage(SERVERS_KEY, {});
    delete map[code];
    this.writeStorage(SERVERS_KEY, map);
  }
}
