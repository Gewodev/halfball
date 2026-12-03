import { BOOTS_CATALOG, JERSEY_CATALOG } from '../data/cosmetics.js';
import { PACKS_CATALOG, POWERS_CATALOG, REDEEM_CODES } from '../data/powers.js';
import { STORY_PHASES } from '../data/story.js';
import { databaseManager } from './db/index.js';
import { createDefaultProfile, normalizeProfile } from './db/localAdapter.js';

const PENDING_GUEST_MERGE_KEY = 'halfball_pending_guest_merge';

export function mergeGuestProgress(targetProfile, guestProfile) {
  if (!guestProfile || guestProfile.authProvider !== 'guest') {
    return targetProfile;
  }
  const base = normalizeProfile(targetProfile, targetProfile?.id);
  const unlockedJerseys = [...new Set([...(base.unlockedJerseys || []), ...(guestProfile.unlockedJerseys || [])])];
  const unlockedBoots = [...new Set([...(base.unlockedBoots || []), ...(guestProfile.unlockedBoots || [])])];
  const unlockedPowers = [...new Set([...(base.unlockedPowers || []), ...(guestProfile.unlockedPowers || [])])];
  const redeemedCodes = [...new Set([...(base.redeemedCodes || []), ...(guestProfile.redeemedCodes || [])])];

  const mergedStars = { ...(base.story?.stars || {}) };
  for (const [phaseId, stars] of Object.entries(guestProfile.story?.stars || {})) {
    mergedStars[phaseId] = Math.max(Number(mergedStars[phaseId] || 0), Number(stars || 0));
  }

  const nextXp = (base.xp || 0) + (guestProfile.xp || 0);
  const equippedPowerId = unlockedPowers.includes(guestProfile.equippedPowerId)
    ? guestProfile.equippedPowerId
    : base.equippedPowerId;

  return normalizeProfile({
    ...base,
    coins: Math.max(base.coins || 0, guestProfile.coins || 0),
    xp: nextXp,
    level: 1 + Math.floor(nextXp / 250),
    wins: (base.wins || 0) + (guestProfile.wins || 0),
    goalsScored: (base.goalsScored || 0) + (guestProfile.goalsScored || 0),
    outfit: { ...base.outfit, ...(guestProfile.outfit || {}) },
    unlockedJerseys,
    unlockedBoots,
    unlockedPowers,
    equippedPowerId,
    redeemedCodes,
    story: {
      highestUnlocked: Math.max(base.story?.highestUnlocked || 1, guestProfile.story?.highestUnlocked || 1),
      stars: mergedStars
    }
  }, base.id);
}

function readPendingGuestStash() {
  try {
    const raw = typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem(PENDING_GUEST_MERGE_KEY)
      : null;
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writePendingGuestStash(guestProfile, email) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PENDING_GUEST_MERGE_KEY, JSON.stringify({ guest: guestProfile, email }));
    }
  } catch {
    // ignore quota errors
  }
}

function clearPendingGuestStash() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(PENDING_GUEST_MERGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

class ProfileStore {
  constructor() {
    this.activeProfile = null;
    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.listeners.forEach(fn => fn(this.activeProfile));
  }

  async applyPendingGuestMergeIfAny(profile) {
    if (!profile || profile.authProvider === 'guest') return profile;
    const stash = readPendingGuestStash();
    if (!stash?.guest) return profile;
    if (stash.email && profile.email && stash.email !== profile.email) return profile;
    clearPendingGuestStash();
    return mergeGuestProgress(profile, stash.guest);
  }

  async restoreSession() {
    const restored = await databaseManager.active.restoreSession();
    if (restored) {
      let next = normalizeProfile(restored, restored.id);
      const merged = await this.applyPendingGuestMergeIfAny(next);
      const hadMerge = merged !== next;
      this.activeProfile = merged;
      if (hadMerge) await this.commitProfile();
      else this.emit();
      return this.activeProfile;
    }
    if (databaseManager.isSupabaseActive) {
      const fallback = await databaseManager.local.restoreSession();
      if (fallback) {
        this.activeProfile = normalizeProfile(fallback, fallback.id);
        this.emit();
        return this.activeProfile;
      }
    }
    return null;
  }

  async commitProfile() {
    if (!this.activeProfile) return;
    this.activeProfile.level = 1 + Math.floor((this.activeProfile.xp || 0) / 250);
    await databaseManager.local.saveProfile(this.activeProfile);
    if (databaseManager.isSupabaseActive && this.activeProfile.authProvider !== 'guest') {
      await databaseManager.supabase.saveProfile(this.activeProfile);
    }
    this.emit();
  }

  async register({ username, email, password }) {
    const priorGuest = this.activeProfile?.authProvider === 'guest'
      ? JSON.parse(JSON.stringify(this.activeProfile))
      : null;

    const res = await databaseManager.active.register({ username, email, password });
    if (res?.requiresEmailVerification) {
      if (priorGuest) writePendingGuestStash(priorGuest, res.email);
      return { requiresEmailVerification: true, email: res.email, profile: null };
    }

    const rawProfile = res?.profile || res;
    let nextProfile = normalizeProfile(rawProfile, rawProfile.id);
    if (priorGuest) {
      nextProfile = mergeGuestProgress(nextProfile, priorGuest);
      clearPendingGuestStash();
    }
    this.activeProfile = nextProfile;
    await this.commitProfile();
    return {
      requiresEmailVerification: false,
      email: this.activeProfile.email,
      profile: this.activeProfile
    };
  }

  async login({ email, password }) {
    const profile = await databaseManager.active.login({ email, password });
    let nextProfile = normalizeProfile(profile, profile.id);
    nextProfile = await this.applyPendingGuestMergeIfAny(nextProfile);
    this.activeProfile = nextProfile;
    await this.commitProfile();
    return this.activeProfile;
  }

  async resendVerificationEmail(email) {
    return databaseManager.active.resendVerificationEmail(email || this.activeProfile?.email || '');
  }

  async sendPasswordReset(email) {
    return databaseManager.active.sendPasswordReset(email || this.activeProfile?.email || '');
  }

  async changePassword(newPassword) {
    if (databaseManager.isSupabaseActive) {
      return databaseManager.supabase.updatePassword(newPassword);
    }
    if (!this.activeProfile?.id) throw new Error('Inicia sesión para cambiar tu contraseña.');
    return databaseManager.local.updatePassword(this.activeProfile.id, newPassword);
  }

  onPasswordRecovery(cb) {
    return databaseManager.supabase.onPasswordRecovery(cb);
  }

  async loginWithGoogle(preferredName = '') {
    if (databaseManager.isSupabaseActive) {
      return databaseManager.supabase.loginWithGoogle();
    }
    const res = await databaseManager.local.loginWithGoogle(preferredName, this.activeProfile);
    this.activeProfile = res.profile;
    await this.commitProfile();
    return res;
  }

  async loginAsGuest(username = 'INVITADO') {
    const profile = await databaseManager.local.loginAsGuest(username);
    this.activeProfile = normalizeProfile(profile, profile.id);
    await databaseManager.local.saveProfile(this.activeProfile);
    this.emit();
    return this.activeProfile;
  }

  async logout() {
    await databaseManager.local.logout();
    if (databaseManager.isSupabaseActive) await databaseManager.supabase.logout();
    this.activeProfile = null;
    this.emit();
  }

  async updateProfileFields(partial) {
    if (!this.activeProfile) return;
    if (typeof partial.username === 'string' && partial.username.trim().length >= 2) {
      this.activeProfile.username = partial.username.trim().slice(0, 16);
    }
    if (partial.outfit) {
      this.activeProfile.outfit = { ...this.activeProfile.outfit, ...partial.outfit };
    }
    if (partial.equippedPowerId && this.activeProfile.unlockedPowers.includes(partial.equippedPowerId)) {
      this.activeProfile.equippedPowerId = partial.equippedPowerId;
    }
    await this.commitProfile();
  }

  async recordStoryVictory(phase, scoreDiff) {
    if (!this.activeProfile) return null;
    const stars = scoreDiff >= 3 ? 3 : (scoreDiff >= 2 ? 2 : 1);
    const prevStars = Number(this.activeProfile.story.stars[String(phase.id)] || 0);
    const firstClear = prevStars === 0;

    this.activeProfile.story.stars[String(phase.id)] = Math.max(prevStars, stars);
    if (phase.id >= this.activeProfile.story.highestUnlocked && phase.id < STORY_PHASES.length) {
      this.activeProfile.story.highestUnlocked = phase.id + 1;
    }

    const coinsEarned = firstClear ? phase.rewardCoins : Math.round(phase.rewardCoins * 0.45);
    this.activeProfile.coins += coinsEarned;
    this.activeProfile.xp += firstClear ? 160 : 75;
    this.activeProfile.wins += 1;

    const newlyUnlocked = [];
    if (phase.rewardPowerId && !this.activeProfile.unlockedPowers.includes(phase.rewardPowerId)) {
      this.activeProfile.unlockedPowers.push(phase.rewardPowerId);
      newlyUnlocked.push({ type: 'power', id: phase.rewardPowerId });
    }
    if (phase.rewardJerseyId && !this.activeProfile.unlockedJerseys.includes(phase.rewardJerseyId)) {
      this.activeProfile.unlockedJerseys.push(phase.rewardJerseyId);
      newlyUnlocked.push({ type: 'jersey', id: phase.rewardJerseyId });
    }
    if (phase.rewardBootsId && !this.activeProfile.unlockedBoots.includes(phase.rewardBootsId)) {
      this.activeProfile.unlockedBoots.push(phase.rewardBootsId);
      newlyUnlocked.push({ type: 'boots', id: phase.rewardBootsId });
    }

    await this.commitProfile();
    return { stars, coinsEarned, firstClear, newlyUnlocked };
  }

  async recordQuickMatchReward(won, goals = 0, summary = null) {
    if (!this.activeProfile) return 0;
    const coins = (won ? 80 : 35) + Math.min(5, goals) * 10;
    this.activeProfile.coins += coins;
    this.activeProfile.xp += won ? 80 : 35;
    if (won) this.activeProfile.wins += 1;
    this.activeProfile.goalsScored += goals;
    await this.commitProfile();
    if (summary) {
      await databaseManager.active.recordMatch({
        user_id: this.activeProfile.id,
        mode: summary.modeKind || 'LOCAL',
        left_score: summary.scores?.LEFT || 0,
        right_score: summary.scores?.RIGHT || 0,
        pitch_size: summary.pitchId || 'NORMAL',
        players_count: summary.playersCount || 2,
        won: Boolean(won)
      });
    }
    return coins;
  }

  async openPack(packId) {
    if (!this.activeProfile) throw new Error('Inicia sesión primero.');
    const pack = PACKS_CATALOG.find(p => p.id === packId);
    if (!pack) throw new Error('Sobre no encontrado.');
    if (this.activeProfile.coins < pack.cost) {
      throw new Error(`Necesitas ${pack.cost} monedas (tienes ${this.activeProfile.coins}).`);
    }

    this.activeProfile.coins -= pack.cost;

    const roll = Math.random();
    let acc = 0;
    let rarity = 'common';
    for (const [tier, weight] of Object.entries(pack.weights)) {
      acc += weight;
      if (roll <= acc) { rarity = tier; break; }
    }

    const pool = [
      ...POWERS_CATALOG.map(p => ({ kind: 'power', ...p })),
      ...JERSEY_CATALOG.map(j => ({ kind: 'jersey', ...j })),
      ...BOOTS_CATALOG.map(b => ({ kind: 'boots', ...b }))
    ];
    let candidates = pool.filter(item => item.rarity === rarity);
    if (!candidates.length) candidates = pool;

    const unowned = candidates.filter(item => {
      if (item.kind === 'power') return !this.activeProfile.unlockedPowers.includes(item.id);
      if (item.kind === 'jersey') return !this.activeProfile.unlockedJerseys.includes(item.id);
      return !this.activeProfile.unlockedBoots.includes(item.id);
    });
    const pickList = unowned.length ? unowned : candidates;
    const reward = pickList[Math.floor(Math.random() * pickList.length)];

    let isDuplicate = false;
    let refundCoins = 0;
    if (reward.kind === 'power') {
      if (this.activeProfile.unlockedPowers.includes(reward.id)) isDuplicate = true;
      else this.activeProfile.unlockedPowers.push(reward.id);
    } else if (reward.kind === 'jersey') {
      if (this.activeProfile.unlockedJerseys.includes(reward.id)) isDuplicate = true;
      else this.activeProfile.unlockedJerseys.push(reward.id);
    } else {
      if (this.activeProfile.unlockedBoots.includes(reward.id)) isDuplicate = true;
      else this.activeProfile.unlockedBoots.push(reward.id);
    }

    if (isDuplicate) {
      refundCoins = Math.round(pack.cost * 0.55);
      this.activeProfile.coins += refundCoins;
    }

    await this.commitProfile();
    return { reward, isDuplicate, refundCoins };
  }

  async redeemCode(rawCode) {
    if (!this.activeProfile) throw new Error('Inicia sesión primero.');
    const code = (rawCode || '').trim().toUpperCase();
    if (!code) throw new Error('Escribe un código para canjear.');
    const def = REDEEM_CODES[code];
    if (!def) throw new Error('Código inválido o expirado.');
    if (this.activeProfile.redeemedCodes.includes(code)) {
      throw new Error('Ya canjeaste este código en esta cuenta.');
    }

    this.activeProfile.redeemedCodes.push(code);
    if (def.coins) this.activeProfile.coins += def.coins;
    if (def.powerId && !this.activeProfile.unlockedPowers.includes(def.powerId)) {
      this.activeProfile.unlockedPowers.push(def.powerId);
    }
    if (def.jerseyId && !this.activeProfile.unlockedJerseys.includes(def.jerseyId)) {
      this.activeProfile.unlockedJerseys.push(def.jerseyId);
    }
    if (def.bootsId && !this.activeProfile.unlockedBoots.includes(def.bootsId)) {
      this.activeProfile.unlockedBoots.push(def.bootsId);
    }

    await this.commitProfile();
    return def;
  }

  getTotalStoryStars() {
    if (!this.activeProfile) return 0;
    return Object.values(this.activeProfile.story.stars || {}).reduce((sum, n) => sum + Number(n || 0), 0);
  }
}

export { createDefaultProfile };
export const profileStore = new ProfileStore();
