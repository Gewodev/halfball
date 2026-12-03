import { clearRuntimeConfig, isValidSupabaseConfig, resolveRuntimeConfig, saveRuntimeConfig } from '../services/db/config.js';
import { databaseManager } from '../services/db/index.js';
import { multiplayer } from '../services/multiplayer.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { showToast } from './toast.js';

export function mountAuthScreen(container, { onAuthenticated }) {
  let mode = 'login'; // 'login' | 'register'
  let showApiDrawer = false;

  const render = () => {
    const rtCfg = resolveRuntimeConfig();
    const isSupa = databaseManager.isSupabaseActive;
    const dbBadgeLabel = isSupa ? 'SUPABASE POSTGRES CONECTADO' : 'BASE LOCAL + LAN ACTIVA';

    container.innerHTML = `
      <div class="auth-overlay">
        <div class="auth-hero">
          <div class="auth-crest-badge">
            ${icon('trophy', 15, '#8c5500')}
            <span>HALFBALL · FÚTBOL PIXEL ONLINE RPG</span>
          </div>
          <h1 class="auth-title">HALF<span>BALL</span></h1>
          <p class="auth-subtitle">
            Domina el estadio en <strong>Modo Historia</strong> con poderes especiales, personaliza camiseta y zapatos,
            o juega en tiempo real con <strong>Colyseus (hasta 10 vs 10)</strong> y <strong>Modo LAN</strong> automático.
          </p>
          <div class="auth-feature-pills">
            <span class="px-badge px-badge-gold">${icon('star', 13, '#ffe066')} 6 FASES HISTORIA</span>
            <span class="px-badge px-badge-purple">${icon('bolt', 13, '#da77f2')} PODERES Y SOBRES</span>
            <span class="px-badge px-badge-sky">${icon('globe', 13, '#66d9e8')} COLYSEUS 10v10 + LAN</span>
            <span class="px-badge px-badge-green">${icon('check', 13, '#69db7c')} ${dbBadgeLabel}</span>
          </div>
        </div>

        <div class="px-panel auth-card" style="padding:18px;">
          <div class="auth-tabs">
            <button id="auth-tab-login" class="px-btn ${mode === 'login' ? 'px-btn-gold' : 'px-btn-slate'}" type="button">
              INICIAR SESIÓN
            </button>
            <button id="auth-tab-register" class="px-btn ${mode === 'register' ? 'px-btn-gold' : 'px-btn-slate'}" type="button">
              REGISTRARSE
            </button>
          </div>

          ${mode === 'register' ? `
            <div class="auth-field">
              <label for="auth-username">USERNAME (NOMBRE DE JUGADOR)</label>
              <input id="auth-username" class="px-input" maxlength="16" placeholder="Ej. CRACK99" autocomplete="nickname" />
            </div>
          ` : ''}

          <div class="auth-field">
            <label for="auth-email">CORREO ELECTRÓNICO</label>
            <input id="auth-email" class="px-input" type="email" placeholder="jugador@correo.com" autocomplete="email" />
          </div>

          <div class="auth-field">
            <label for="auth-password">CONTRASEÑA</label>
            <input id="auth-password" class="px-input" type="password" placeholder="Mínimo 6 caracteres" autocomplete="current-password" />
          </div>

          <button id="auth-submit-btn" class="px-btn px-btn-green px-btn-lg" type="button">
            ${mode === 'login' ? 'ENTRAR AL ESTADIO' : 'CREAR CUENTA Y JUGAR'}
          </button>

          <div class="auth-divider">O VINCULA TU CUENTA</div>

          <button id="auth-google-btn" class="px-btn px-btn-google" type="button">
            ${icon('google', 16)}
            <span>CONTINUAR / VINCULAR CON GOOGLE</span>
          </button>

          <button id="auth-guest-btn" class="px-btn px-btn-slate px-btn-sm" type="button">
            ${icon('gamepad', 14, '#fff')}
            <span>ENTRAR RÁPIDO COMO INVITADO</span>
          </button>

          <div id="auth-msg" class="auth-status-msg"></div>

          <div style="display:flex;justify-content:center;">
            <button id="auth-toggle-api" class="px-btn px-btn-slate px-btn-sm" type="button">
              ${icon('gear', 13, '#66d9e8')}
              <span>${showApiDrawer ? 'OCULTAR CONEXIÓN DB' : 'CONFIGURAR SUPABASE & COLYSEUS'}</span>
            </button>
          </div>

          ${showApiDrawer ? `
            <div class="px-subcard" style="display:flex;flex-direction:column;gap:8px;">
              <div style="font-size:10px;color:var(--sky-hi);">Conecta tu proyecto Supabase y servidor Colyseus (opcional):</div>
              <input id="auth-sb-url" class="px-input" style="font-size:11px;padding:7px 9px;" value="${rtCfg.supabaseUrl}" placeholder="https://tu-proyecto.supabase.co" />
              <input id="auth-sb-key" class="px-input" style="font-size:11px;padding:7px 9px;" value="${rtCfg.supabaseAnonKey}" placeholder="Supabase Anon Public Key" />
              <input id="auth-col-url" class="px-input" style="font-size:11px;padding:7px 9px;" value="${rtCfg.colyseusUrl}" placeholder="ws://localhost:2567 o wss://tu-app.colyseus.cloud" />
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <button id="auth-db-save" class="px-btn px-btn-sky px-btn-sm" type="button">GUARDAR Y CONECTAR</button>
                <button id="auth-db-clear" class="px-btn px-btn-red px-btn-sm" type="button">USAR LOCAL</button>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    const setMsg = (txt, isError = false) => {
      const el = container.querySelector('#auth-msg');
      if (el) {
        el.textContent = txt;
        el.classList.toggle('error', isError);
      }
    };

    container.querySelector('#auth-tab-login').addEventListener('click', () => { sound.uiClick(); mode = 'login'; render(); });
    container.querySelector('#auth-tab-register').addEventListener('click', () => { sound.uiClick(); mode = 'register'; render(); });
    container.querySelector('#auth-toggle-api').addEventListener('click', () => { sound.uiClick(); showApiDrawer = !showApiDrawer; render(); });

    container.querySelector('#auth-submit-btn').addEventListener('click', async () => {
      sound.uiClick();
      const email = container.querySelector('#auth-email').value;
      const password = container.querySelector('#auth-password').value;
      const username = container.querySelector('#auth-username')?.value || '';
      try {
        setMsg('Validando cuenta...');
        if (mode === 'register') await profileStore.register({ username, email, password });
        else await profileStore.login({ email, password });
        showToast('¡Bienvenido al estadio HalfBall!');
        onAuthenticated();
      } catch (err) {
        sound.errorBuzz();
        setMsg(err.message || 'No se pudo iniciar sesión.', true);
      }
    });

    container.querySelector('#auth-google-btn').addEventListener('click', async () => {
      sound.uiClick();
      const preferredName = container.querySelector('#auth-username')?.value || '';
      try {
        setMsg('Conectando con Google...');
        const res = await profileStore.loginWithGoogle(preferredName);
        if (res.mode === 'oauth-redirect') return; // Redirecting to Google OAuth
        showToast('Cuenta vinculada localmente (conecta Supabase para Google OAuth real).');
        onAuthenticated();
      } catch (err) {
        sound.errorBuzz();
        setMsg(err.message || 'Error al conectar con Google.', true);
      }
    });

    container.querySelector('#auth-guest-btn').addEventListener('click', async () => {
      sound.uiClick();
      const preferred = container.querySelector('#auth-username')?.value || 'INVITADO';
      await profileStore.loginAsGuest(preferred);
      showToast('Sesión iniciada como Invitado');
      onAuthenticated();
    });

    if (showApiDrawer) {
      container.querySelector('#auth-db-save').addEventListener('click', async () => {
        sound.uiClick();
        const supabaseUrl = container.querySelector('#auth-sb-url').value.trim();
        const supabaseAnonKey = container.querySelector('#auth-sb-key').value.trim();
        const colyseusUrl = container.querySelector('#auth-col-url').value.trim();
        if (supabaseUrl && !isValidSupabaseConfig({ supabaseUrl, supabaseAnonKey })) {
          sound.errorBuzz();
          setMsg('Supabase URL debe iniciar con https:// y llevar Anon Key válida.', true);
          return;
        }
        const saved = saveRuntimeConfig({ supabaseUrl, supabaseAnonKey, colyseusUrl, dbProvider: 'auto' });
        await databaseManager.init(saved);
        multiplayer.setColyseusUrl(saved.colyseusUrl);
        await multiplayer.autoSelectBestTransport();
        showToast('Configuración guardada');
        render();
      });

      container.querySelector('#auth-db-clear').addEventListener('click', async () => {
        sound.uiClick();
        clearRuntimeConfig();
        await databaseManager.switchProvider('local');
        showToast('Modo Local activado');
        render();
      });
    }
  };

  render();
  return { refresh: render };
}
