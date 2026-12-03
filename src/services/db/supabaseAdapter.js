import { createClient } from '@supabase/supabase-js';
import { createDefaultProfile, normalizeProfile } from './localAdapter.js';
import { isValidSupabaseConfig } from './config.js';

export class SupabaseDatabaseAdapter {
  constructor() {
    this.name = 'supabase';
    this.client = null;
    this.ready = false;
  }

  async init(cfg) {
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

    if (!row) {
      const fresh = createDefaultProfile({
        id: uid,
        username: preferredUsername || authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'JUGADOR',
        email: authUser.email || '',
        authProvider: authUser.app_metadata?.provider === 'google' ? 'google' : 'supabase-email',
        googleLinked: authUser.app_metadata?.provider === 'google'
      });
      await this.saveProfile(fresh);
      return fresh;
    }

    return normalizeProfile({
      id: row.id,
      username: row.username,
      email: row.email || authUser.email || '',
      googleLinked: Boolean(row.google_linked || authUser.app_metadata?.provider === 'google'),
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
    const cleanName = (username || '').trim().toUpperCase();
    const cleanEmail = (email || '').trim().toLowerCase();
    if (cleanName.length < 2) throw new Error('Username mínimo de 2 caracteres.');

    const { data, error } = await this.client.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { username: cleanName } }
    });
    if (error) throw new Error(error.message);
    if (!data.user) throw new Error('Confirma tu correo en Supabase para continuar.');
    return this.fetchOrCreateProfile(data.user, cleanName);
  }

  async login({ email, password }) {
    if (!this.ready || !this.client) throw new Error('Supabase no conectado.');
    const { data, error } = await this.client.auth.signInWithPassword({
      email: (email || '').trim().toLowerCase(),
      password
    });
    if (error) throw new Error(error.message);
    return this.fetchOrCreateProfile(data.user);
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
    if (error) console.warn('Supabase profile upsert warning:', error.message);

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
