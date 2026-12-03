import { createClient } from '@supabase/supabase-js';
import {
  createDefaultProfile,
  evaluatePasswordStrength,
  normalizeProfile,
  validateEmail,
  validateUsername
} from './localAdapter.js';
import { isValidSupabaseConfig } from './config.js';

export class SupabaseDatabaseAdapter {
  constructor() {
    this.name = 'supabase';
    this.client = null;
    this.ready = false;
    this.recoveryListeners = new Set();
    this._authSub = null;
  }

  onPasswordRecovery(cb) {
    this.recoveryListeners.add(cb);
    return () => this.recoveryListeners.delete(cb);
  }

  getEmailRedirectUrl() {
    if (typeof window !== 'undefined' && window.location) {
      return `${window.location.origin}${window.location.pathname}`;
    }
    return undefined;
  }

  async init(cfg) {
    this._authSub?.unsubscribe?.();
    this._authSub = null;

    if (!isValidSupabaseConfig(cfg)) {
      this.client = null;
      this.ready = false;
      return { ok: false, reason: 'not_configured' };
    }
    this.client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      },
      realtime: {
        params: { eventsPerSecond: 30 }
      }
    });
    const { data: subData } = this.client.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        this.recoveryListeners.forEach(fn => fn());
      }
    });
    this._authSub = subData?.subscription || null;
    this.ready = true;
    return { ok: true, provider: 'supabase' };
  }

  async restoreSession() {
    if (!this.ready || !this.client) return null;
    const { data, error } = await this.client.auth.getSession();
    if (error || !data?.session?.user) return null;
    return this.fetchOrCreateProfile(data.session.user);
  }

  async fetchOrCreateProfile(authUser, preferredUsername = '') {
    const uid = authUser.id;
    const { data: row } = await this.client
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    const { data: storyRows } = await this.client
      .from('story_progress')
      .select('phase_id, stars')
      .eq('user_id', uid);

    const { data: codeRows } = await this.client
      .from('redeemed_codes')
      .select('code')
      .eq('user_id', uid);

    const starsMap = {};
    (storyRows || []).forEach(r => { starsMap[String(r.phase_id)] = r.stars; });

    const emailVerified = Boolean(authUser.email_confirmed_at);

    if (!row) {
      const fresh = createDefaultProfile({
        id: uid,
        username: preferredUsername || authUser.user_metadata?.username || authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'JUGADOR',
        email: authUser.email || '',
        authProvider: 'supabase-email',
        googleLinked: false,
        emailVerified
      });
      await this.saveProfile(fresh);
      return fresh;
    }

    return normalizeProfile({
      id: row.id,
      username: row.username,
      email: row.email || authUser.email || '',
      authProvider: 'supabase-email',
      googleLinked: Boolean(row.google_linked),
      emailVerified,
      coins: row.coins,
      xp: row.xp,
      level: row.level,
      wins: row.wins,
      goalsScored: row.goals_scored,
      outfit: row.outfit,
      unlockedJerseys: row.unlocked_jerseys,
      unlockedBoots: row.unlocked_boots,
      unlockedPowers: row.unlocked_powers,
      equippedPowerId: row.equipped_power_id,
      redeemedCodes: (codeRows || []).map(c => c.code),
      story: {
        highestUnlocked: row.story_highest_unlocked || 1,
        stars: starsMap
      }
    }, uid);
  }

  async register({ username, email, password }) {
    if (!this.ready || !this.client) throw new Error('Supabase no conectado.');
    const uCheck = validateUsername(username);
    if (!uCheck.valid) throw new Error(uCheck.error);
    const eCheck = validateEmail(email);
    if (!eCheck.valid) throw new Error(eCheck.error);
    const pwCheck = evaluatePasswordStrength(password);
    if (!pwCheck.valid) throw new Error('La contraseña debe tener al menos 8 caracteres e incluir letras y números.');

    const { data, error } = await this.client.auth.signUp({
      email: eCheck.clean,
      password,
      options: {
        data: { username: uCheck.clean },
        emailRedirectTo: this.getEmailRedirectUrl()
      }
    });
    if (error) {
      if (/already registered/i.test(error.message)) {
        throw new Error('Ese correo ya está registrado. Inicia sesión o recupera tu contraseña.');
      }
      throw new Error(error.message);
    }
    if (!data?.user) throw new Error('No se pudo crear la cuenta en Supabase.');
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('Ese correo ya está registrado. Inicia sesión o recupera tu contraseña.');
    }
    if (!data.session) {
      return { requiresEmailVerification: true, email: eCheck.clean, profile: null };
    }
    const profile = await this.fetchOrCreateProfile(data.user, uCheck.clean);
    return { requiresEmailVerification: false, email: eCheck.clean, profile };
  }

  async login({ email, password }) {
    if (!this.ready || !this.client) throw new Error('Supabase no conectado.');
    const eCheck = validateEmail(email);
    if (!eCheck.valid) throw new Error(eCheck.error);
    if (!password) throw new Error('Ingresa tu contraseña.');

    const { data, error } = await this.client.auth.signInWithPassword({
      email: eCheck.clean,
      password
    });
    if (error) {
      if (/Email not confirmed/i.test(error.message)) {
        const err = new Error('Tu correo aún no está verificado. Revisa tu bandeja o pulsa Reenviar verificación.');
        err.code = 'EMAIL_NOT_CONFIRMED';
        throw err;
      }
      if (/Invalid login credentials/i.test(error.message)) {
        throw new Error('Correo o contraseña incorrectos.');
      }
      throw new Error(error.message);
    }
    return this.fetchOrCreateProfile(data.user);
  }

  async resendVerificationEmail(email) {
    if (!this.ready || !this.client) throw new Error('Supabase no conectado.');
    const eCheck = validateEmail(email);
    if (!eCheck.valid) throw new Error(eCheck.error);
    const { error } = await this.client.auth.resend({
      type: 'signup',
      email: eCheck.clean,
      options: { emailRedirectTo: this.getEmailRedirectUrl() }
    });
    if (error) throw new Error(error.message);
    return {
      ok: true,
      message: `Correo de verificación reenviado a ${eCheck.clean}. Revisa spam si no llega en 1 minuto.`
    };
  }

  async sendPasswordReset(email) {
    if (!this.ready || !this.client) throw new Error('Supabase no conectado.');
    const eCheck = validateEmail(email);
    if (!eCheck.valid) throw new Error(eCheck.error);
    const { error } = await this.client.auth.resetPasswordForEmail(eCheck.clean, {
      redirectTo: this.getEmailRedirectUrl()
    });
    if (error) throw new Error(error.message);
    return {
      ok: true,
      message: `Enlace de recuperación enviado a ${eCheck.clean}. Ábrelo para definir tu nueva contraseña.`
    };
  }

  async updatePassword(newPassword) {
    if (!this.ready || !this.client) throw new Error('Supabase no conectado.');
    const pwCheck = evaluatePasswordStrength(newPassword);
    if (!pwCheck.valid) throw new Error('La nueva contraseña debe tener al menos 8 caracteres, letra y número.');
    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    return { ok: true };
  }

  async loginWithGoogle() {
    if (!this.ready || !this.client) throw new Error('Supabase no conectado.');
    const redirectTo = window.location.origin + window.location.pathname;
    const { data: sessionData } = await this.client.auth.getSession();

    if (sessionData?.session && this.client.auth.linkIdentity) {
      const { error } = await this.client.auth.linkIdentity({
        provider: 'google',
        options: { redirectTo }
      });
      if (!error) return { mode: 'oauth-redirect', profile: null };
    }

    const { error } = await this.client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo }
    });
    if (error) throw new Error(error.message);
    return { mode: 'oauth-redirect', profile: null };
  }

  async logout() {
    if (this.client) await this.client.auth.signOut().catch(() => {});
  }

  async saveProfile(profile) {
    if (!this.ready || !this.client || !profile) return;
    const { error } = await this.client.from('profiles').upsert({
      id: profile.id,
      username: profile.username,
      email: profile.email || null,
      google_linked: Boolean(profile.googleLinked),
      coins: profile.coins,
      xp: profile.xp,
      level: profile.level,
      wins: profile.wins,
      goals_scored: profile.goalsScored || 0,
      outfit: profile.outfit,
      unlocked_jerseys: profile.unlockedJerseys,
      unlocked_boots: profile.unlockedBoots,
      unlocked_powers: profile.unlockedPowers,
      equipped_power_id: profile.equippedPowerId,
      story_highest_unlocked: profile.story?.highestUnlocked || 1,
      updated_at: new Date().toISOString()
    }, { onConflict: 'id' });
    if (error) {
      console.warn(
        'Supabase profile upsert warning:',
        error.code === '23505' ? 'Username ya está en uso en Supabase.' : error.message
      );
    }

    // Sync story stars
    const starsEntries = Object.entries(profile.story?.stars || {});
    if (starsEntries.length) {
      await this.client.from('story_progress').upsert(
        starsEntries.map(([phaseId, stars]) => ({
          user_id: profile.id,
          phase_id: Number(phaseId),
          stars: Number(stars)
        })),
        { onConflict: 'user_id,phase_id' }
      );
    }

    // Sync redeemed codes
    if (profile.redeemedCodes?.length) {
      await this.client.from('redeemed_codes').upsert(
        profile.redeemedCodes.map(code => ({ user_id: profile.id, code })),
        { onConflict: 'user_id,code' }
      );
    }
  }

  async recordMatch(entry) {
    if (!this.ready || !this.client || !entry?.user_id) return;
    await this.client.from('match_history').insert(entry).catch(() => {});
  }

  async getLeaderboard(limit = 10) {
    if (!this.ready || !this.client) return [];
    const { data } = await this.client
      .from('profiles')
      .select('username, level, wins, goals_scored')
      .order('wins', { ascending: false })
      .order('goals_scored', { ascending: false })
      .limit(limit);
    return data || [];
  }

  async listPublicServers() {
    if (!this.ready || !this.client) return [];
    const cutoff = new Date(Date.now() - 45000).toISOString();
    const { data } = await this.client
      .from('active_servers')
      .select('*')
      .eq('is_public', true)
      .eq('status', 'lobby')
      .gte('updated_at', cutoff)
      .order('updated_at', { ascending: false })
      .limit(25);
    return data || [];
  }

  async upsertPublicServer(server) {
    if (!this.ready || !this.client) return;
    await this.client.from('active_servers').upsert({
      code: server.code,
      host_id: server.host_id,
      host_name: server.host_name,
      name: server.name,
      transport: server.transport || 'colyseus',
      ws_url: server.ws_url || null,
      status: server.status || 'lobby',
      player_count: server.player_count || 1,
      max_players: server.max_players || 20,
      mode_label: server.mode_label || 'CLÁSICO',
      room_config: server.room_config || {},
      is_public: server.is_public !== false,
      updated_at: new Date().toISOString()
    }, { onConflict: 'code' });
  }

  async removePublicServer(code) {
    if (!this.ready || !this.client || !code) return;
    await this.client.from('active_servers').delete().eq('code', code);
  }
}
