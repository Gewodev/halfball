import { isValidSupabaseConfig, resolveRuntimeConfig } from './config.js';
import { LocalDatabaseAdapter } from './localAdapter.js';
import { SupabaseDatabaseAdapter } from './supabaseAdapter.js';

class DatabaseManager {
  constructor() {
    this.local = new LocalDatabaseAdapter();
    this.supabase = new SupabaseDatabaseAdapter();
    this.active = this.local;
    this.providerMode = 'auto'; // 'auto' | 'supabase' | 'local'
    this.runtimeConfig = resolveRuntimeConfig();
    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.listeners.forEach(fn => fn(this));
  }

  get providerName() {
    return this.active.name;
  }

  get isSupabaseActive() {
    return this.active.name === 'supabase' && this.supabase.ready;
  }

  async init(overrideConfig = null) {
    this.runtimeConfig = overrideConfig || resolveRuntimeConfig();
    this.providerMode = this.runtimeConfig.dbProvider || 'auto';

    await this.local.init();

    if (this.providerMode !== 'local' && isValidSupabaseConfig(this.runtimeConfig)) {
      const sbRes = await this.supabase.init(this.runtimeConfig);
      if (sbRes.ok) {
        this.active = this.supabase;
        this.emit();
        return { ok: true, provider: 'supabase' };
      }
    }

    await this.supabase.init(null);
    this.active = this.local;
    this.emit();
    return { ok: true, provider: 'local' };
  }

  async switchProvider(mode) {
    this.providerMode = mode;
    if (mode === 'local') {
      this.active = this.local;
      this.emit();
      return { ok: true, provider: 'local' };
    }
    return this.init({ ...this.runtimeConfig, dbProvider: mode });
  }

  getSupabaseClient() {
    return this.supabase.ready ? this.supabase.client : null;
  }
}

export const databaseManager = new DatabaseManager();
