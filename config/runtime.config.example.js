/**
 * Runtime configuration template for HalfBall (Supabase + Colyseus + Multi-DB).
 * Copy to `config/runtime.config.js` (gitignored) or configure inside the game UI / `.env`.
 */
window.HALFBALL_RUNTIME_CONFIG = {
  supabaseUrl: "https://your-project-ref.supabase.co",
  supabaseAnonKey: "YOUR_SUPABASE_ANON_KEY",
  colyseusUrl: "ws://localhost:2567",
  dbProvider: "auto"
};
