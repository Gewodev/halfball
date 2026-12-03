const RUNTIME_CONFIG_KEY = 'halfball_runtime_config';
export const DEFAULT_SUPABASE_URL = 'https://fceuhmmcbuityzxuwipr.supabase.co';

export function isValidSupabaseConfig(cfg) {
  const url = typeof cfg?.supabaseUrl === 'string' ? cfg.supabaseUrl.trim() : '';
  const key = typeof cfg?.supabaseAnonKey === 'string' ? cfg.supabaseAnonKey.trim() : '';
  return Boolean(
    url.startsWith('https://') &&
    key.length > 20 &&
    !key.toLowerCase().startsWith('your_')
  );
}

export function resolveDefaultColyseusUrl() {
  const envUrl = import.meta.env?.VITE_COLYSEUS_URL || '';
  if (envUrl.trim()) return envUrl.trim();
  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname || 'localhost';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    if (host === 'localhost' || host === '127.0.0.1' || /^192\.168\.|^10\.|^172\./.test(host)) {
      return `${proto}//${host}:2567`;
    }
  }
  return 'ws://localhost:2567';
}

export function resolveRuntimeConfig() {
  const envCfg = {
    supabaseUrl: import.meta.env?.VITE_SUPABASE_URL || '',
    supabaseAnonKey: import.meta.env?.VITE_SUPABASE_ANON_KEY || '',
    colyseusUrl: import.meta.env?.VITE_COLYSEUS_URL || '',
    dbProvider: import.meta.env?.VITE_DB_PROVIDER || 'auto'
  };

  let stored = {};
  try {
    const raw = typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem(RUNTIME_CONFIG_KEY)
      : null;
    if (raw) stored = JSON.parse(raw) || {};
  } catch {
    stored = {};
  }

  const injected = (typeof window !== 'undefined' && window.HALFBALL_RUNTIME_CONFIG) || {};
  return {
    supabaseUrl: (stored.supabaseUrl || injected.supabaseUrl || envCfg.supabaseUrl || DEFAULT_SUPABASE_URL).trim(),
    supabaseAnonKey: (stored.supabaseAnonKey || injected.supabaseAnonKey || envCfg.supabaseAnonKey || '').trim(),
    colyseusUrl: (stored.colyseusUrl || injected.colyseusUrl || envCfg.colyseusUrl || resolveDefaultColyseusUrl()).trim(),
    dbProvider: stored.dbProvider || injected.dbProvider || envCfg.dbProvider || 'auto'
  };
}

export function saveRuntimeConfig(cfg) {
  const next = {
    supabaseUrl: (cfg.supabaseUrl || DEFAULT_SUPABASE_URL).trim(),
    supabaseAnonKey: (cfg.supabaseAnonKey || '').trim(),
    colyseusUrl: (cfg.colyseusUrl || resolveDefaultColyseusUrl()).trim(),
    dbProvider: cfg.dbProvider || 'auto'
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(next));
  }
  return next;
}

export function clearRuntimeConfig() {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(RUNTIME_CONFIG_KEY);
  }
}
