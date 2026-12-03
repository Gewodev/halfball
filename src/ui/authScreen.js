import { clearRuntimeConfig, isValidSupabaseConfig, resolveRuntimeConfig, saveRuntimeConfig } from '../services/db/config.js';
import { databaseManager } from '../services/db/index.js';
import { evaluatePasswordStrength } from '../services/db/localAdapter.js';
import { multiplayer } from '../services/multiplayer.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { showToast } from './toast.js';

export function mountAuthScreen(container, { onAuthenticated }) {
  let mode = 'login'; // 'login' | 'register' | 'verify' | 'forgot' | 'recovery'
  let showApiDrawer = false;
  let pendingEmail = '';
  let showPassword = false;
  let unconfirmedLoginEmail = '';
  let cooldownUntil = 0;

  const updateStrengthUi = (pw) => {
    const fill = container.querySelector('#auth-pw-fill');
    const hint = container.querySelector('#auth-pw-hint');
    if (!fill || !hint) return;
    if (!pw) {
      fill.style.width = '0%';
      fill.className = 'pw-meter-fill';
      hint.textContent = 'Mínimo 8 caracteres con letras y números.';
      return;
    }
    const info = evaluatePasswordStrength(pw);
    fill.style.width = `${Math.max(25, info.score * 25)}%`;
    fill.className = `pw-meter-fill ${info.level}`;
    hint.textContent = `Seguridad: ${info.label}`;
  };

  const render = () => {
    const rtCfg = resolveRuntimeConfig();
    const isSupa = databaseManager.isSupabaseActive;
    const dbBadgeLabel = isSupa ? 'SUPABASE POSTGRES CONECTADO' : 'BASE LOCAL + LAN ACTIVA';
    const pwType = showPassword ? 'text' : 'password';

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
            <span class="px-badge px-badge-green">${icon('shield', 13, '#69db7c')} ${dbBadgeLabel}</span>
          </div>
        </div>

        <div class="px-panel auth-card" style="padding:18px;">
          ${mode === 'login' || mode === 'register' ? `
            <div class="auth-tabs">
              <button id="auth-tab-login" class="px-btn ${mode === 'login' ? 'px-btn-gold' : 'px-btn-slate'}" type="button">
                INICIAR SESIÓN
              </button>
              <button id="auth-tab-register" class="px-btn ${mode === 'register' ? 'px-btn-gold' : 'px-btn-slate'}" type="button">
                REGISTRARSE
              </button>
            </div>
          ` : ''}

          ${mode === 'login' ? `
            <div class="auth-field">
              <label for="auth-email">CORREO ELECTRÓNICO</label>
              <input id="auth-email" class="px-input" type="email" placeholder="jugador@correo.com" autocomplete="email" value="${unconfirmedLoginEmail || pendingEmail}" />
            </div>

            <div class="auth-field">
              <label for="auth-password">CONTRASEÑA</label>
              <div class="auth-field-row">
                <input id="auth-password" class="px-input" type="${pwType}" placeholder="Tu contraseña" autocomplete="current-password" />
                <button id="auth-toggle-pw" class="px-btn px-btn-slate px-btn-sm" type="button" title="Mostrar u ocultar">${showPassword ? 'OCULTAR' : 'VER'}</button>
              </div>
            </div>

            <button id="auth-submit-btn" class="px-btn px-btn-green px-btn-lg" type="button">
              ENTRAR AL ESTADIO
            </button>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <button id="auth-go-forgot" class="px-btn px-btn-slate px-btn-sm" type="button" style="flex:1;">
                ¿OLVIDASTE TU CONTRASEÑA?
              </button>
              ${unconfirmedLoginEmail ? `
                <button id="auth-resend-inline" class="px-btn px-btn-gold px-btn-sm" type="button" style="flex:1;">
                  REENVIAR VERIFICACIÓN
                </button>
              ` : ''}
            </div>
          ` : ''}

          ${mode === 'register' ? `
            <div class="auth-field">
              <label for="auth-username">USERNAME (NOMBRE DE JUGADOR)</label>
              <input id="auth-username" class="px-input" maxlength="16" placeholder="Ej. CRACK99" autocomplete="nickname" />
            </div>

            <div class="auth-field">
              <label for="auth-email">CORREO ELECTRÓNICO</label>
              <input id="auth-email" class="px-input" type="email" placeholder="jugador@correo.com" autocomplete="email" />
            </div>

            <div class="auth-field">
              <label for="auth-password">CONTRASEÑA (MÍN. 8 CARACTERES, LETRA Y NÚMERO)</label>
              <div class="auth-field-row">
                <input id="auth-password" class="px-input" type="${pwType}" placeholder="Ej. Campeon2026" autocomplete="new-password" />
                <button id="auth-toggle-pw" class="px-btn px-btn-slate px-btn-sm" type="button">${showPassword ? 'OCULTAR' : 'VER'}</button>
              </div>
              <div class="pw-meter"><div id="auth-pw-fill" class="pw-meter-fill"></div></div>
              <div id="auth-pw-hint" class="pw-hints">Mínimo 8 caracteres con letras y números.</div>
            </div>

            <div class="auth-field">
              <label for="auth-password-confirm">CONFIRMAR CONTRASEÑA</label>
              <input id="auth-password-confirm" class="px-input" type="${pwType}" placeholder="Repite tu contraseña" autocomplete="new-password" />
            </div>

            <button id="auth-submit-btn" class="px-btn px-btn-green px-btn-lg" type="button">
              CREAR CUENTA Y VERIFICAR CORREO
            </button>
          ` : ''}

          ${mode === 'verify' ? `
            <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;text-align:center;align-items:center;">
              ${icon('mail', 32, '#ffe066')}
              <div style="font-family:var(--font-display);font-size:13px;color:var(--frame-gold);">VERIFICA TU CORREO</div>
              <p style="font-size:12px;color:var(--text-soft);line-height:1.55;">
                Enviamos un enlace de confirmación a <strong style="color:#fff;">${pendingEmail}</strong>.
                Abre tu bandeja (y carpeta de spam), confirma tu cuenta y entra al estadio.
              </p>
              <div style="display:flex;flex-direction:column;gap:8px;width:100%;">
                <button id="auth-verify-done" class="px-btn px-btn-green" type="button">YA VERIFIQUÉ · INICIAR SESIÓN</button>
                <button id="auth-resend-btn" class="px-btn px-btn-gold px-btn-sm" type="button">REENVIAR CORREO DE VERIFICACIÓN</button>
                <button id="auth-back-login" class="px-btn px-btn-slate px-btn-sm" type="button">CAMBIAR DE CUENTA</button>
              </div>
            </div>
          ` : ''}

          ${mode === 'forgot' ? `
            <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-family:var(--font-display);font-size:12px;color:var(--frame-gold);">RECUPERAR CONTRASEÑA</div>
              <p style="font-size:11px;color:var(--text-soft);line-height:1.5;">
                Ingresa el correo de tu cuenta y te enviaremos un enlace seguro para definir una nueva contraseña.
              </p>
              <div class="auth-field">
                <label for="auth-forgot-email">CORREO ELECTRÓNICO</label>
                <input id="auth-forgot-email" class="px-input" type="email" placeholder="jugador@correo.com" value="${pendingEmail}" />
              </div>
              <button id="auth-forgot-send" class="px-btn px-btn-gold" type="button">ENVIAR ENLACE DE RECUPERACIÓN</button>
              <button id="auth-back-login" class="px-btn px-btn-slate px-btn-sm" type="button">VOLVER A INICIAR SESIÓN</button>
            </div>
          ` : ''}

          ${mode === 'recovery' ? `
            <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-family:var(--font-display);font-size:12px;color:var(--emerald-hi);">NUEVA CONTRASEÑA</div>
              <div class="auth-field">
                <label for="auth-password">NUEVA CONTRASEÑA</label>
                <div class="auth-field-row">
                  <input id="auth-password" class="px-input" type="${pwType}" placeholder="Mínimo 8 caracteres, letra y número" autocomplete="new-password" />
                  <button id="auth-toggle-pw" class="px-btn px-btn-slate px-btn-sm" type="button">${showPassword ? 'OCULTAR' : 'VER'}</button>
                </div>
                <div class="pw-meter"><div id="auth-pw-fill" class="pw-meter-fill"></div></div>
                <div id="auth-pw-hint" class="pw-hints">Mínimo 8 caracteres con letras y números.</div>
              </div>
              <div class="auth-field">
                <label for="auth-password-confirm">CONFIRMAR NUEVA CONTRASEÑA</label>
                <input id="auth-password-confirm" class="px-input" type="${pwType}" placeholder="Repite la contraseña" autocomplete="new-password" />
              </div>
              <button id="auth-recovery-save" class="px-btn px-btn-green" type="button">GUARDAR NUEVA CONTRASEÑA</button>
            </div>
          ` : ''}

          <div class="auth-divider">ACCESO RÁPIDO SIN CUENTA</div>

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
              <div style="font-size:10px;color:var(--sky-hi);">Proyecto Supabase HalfBall (fceuhmmcbuityzxuwipr) &amp; Colyseus:</div>
              <input id="auth-sb-url" class="px-input" style="font-size:11px;padding:7px 9px;" value="${rtCfg.supabaseUrl}" placeholder="https://fceuhmmcbuityzxuwipr.supabase.co" />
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

    const doResend = async (targetEmail) => {
      const now = Date.now();
      if (now < cooldownUntil) {
        const secs = Math.ceil((cooldownUntil - now) / 1000);
        setMsg(`Espera ${secs}s antes de reenviar otro correo.`, true);
        return;
      }
      try {
        setMsg('Reenviando correo de verificación...');
        const res = await profileStore.resendVerificationEmail(targetEmail);
        cooldownUntil = Date.now() + 30000;
        setMsg(res?.message || 'Correo de verificación reenviado.');
        showToast('Verificación enviada');
      } catch (err) {
        sound.errorBuzz();
        setMsg(err.message || 'No se pudo reenviar el correo.', true);
      }
    };

    container.querySelector('#auth-tab-login')?.addEventListener('click', () => {
      sound.uiClick();
      mode = 'login';
      unconfirmedLoginEmail = '';
      render();
    });
    container.querySelector('#auth-tab-register')?.addEventListener('click', () => {
      sound.uiClick();
      mode = 'register';
      unconfirmedLoginEmail = '';
      render();
    });
    container.querySelector('#auth-toggle-api').addEventListener('click', () => {
      sound.uiClick();
      showApiDrawer = !showApiDrawer;
      render();
    });

    const togglePwBtn = container.querySelector('#auth-toggle-pw');
    if (togglePwBtn) {
      togglePwBtn.addEventListener('click', () => {
        showPassword = !showPassword;
        const p1 = container.querySelector('#auth-password');
        const p2 = container.querySelector('#auth-password-confirm');
        if (p1) p1.type = showPassword ? 'text' : 'password';
        if (p2) p2.type = showPassword ? 'text' : 'password';
        togglePwBtn.textContent = showPassword ? 'OCULTAR' : 'VER';
      });
    }

    const pwInput = container.querySelector('#auth-password');
    if (pwInput && (mode === 'register' || mode === 'recovery')) {
      pwInput.addEventListener('input', (e) => updateStrengthUi(e.target.value));
    }

    container.querySelector('#auth-submit-btn')?.addEventListener('click', async () => {
      sound.uiClick();
      const email = container.querySelector('#auth-email').value;
      const password = container.querySelector('#auth-password').value;
      const confirmPw = container.querySelector('#auth-password-confirm')?.value || '';
      const username = container.querySelector('#auth-username')?.value || '';

      if (mode === 'register' && password !== confirmPw) {
        sound.errorBuzz();
        setMsg('Las contraseñas no coinciden.', true);
        return;
      }

      try {
        setMsg(mode === 'register' ? 'Creando cuenta y enviando verificación...' : 'Validando cuenta...');
        if (mode === 'register') {
          const res = await profileStore.register({ username, email, password });
          if (res?.requiresEmailVerification) {
            pendingEmail = res.email;
            mode = 'verify';
            showToast('Revisa tu correo para activar la cuenta');
            render();
            return;
          }
        } else {
          await profileStore.login({ email, password });
        }
        showToast('¡Bienvenido al estadio HalfBall!');
        onAuthenticated();
      } catch (err) {
        sound.errorBuzz();
        if (err.code === 'EMAIL_NOT_CONFIRMED') {
          unconfirmedLoginEmail = email.trim().toLowerCase();
          render();
          setMsg(err.message, true);
          return;
        }
        setMsg(err.message || 'No se pudo iniciar sesión.', true);
      }
    });

    container.querySelector('#auth-go-forgot')?.addEventListener('click', () => {
      sound.uiClick();
      pendingEmail = container.querySelector('#auth-email')?.value.trim() || pendingEmail;
      mode = 'forgot';
      render();
    });

    container.querySelector('#auth-resend-inline')?.addEventListener('click', () => {
      sound.uiClick();
      doResend(unconfirmedLoginEmail || container.querySelector('#auth-email')?.value);
    });

    container.querySelector('#auth-verify-done')?.addEventListener('click', () => {
      sound.uiClick();
      mode = 'login';
      render();
      setMsg('Ahora inicia sesión con tu correo verificado.');
    });

    container.querySelector('#auth-resend-btn')?.addEventListener('click', () => {
      sound.uiClick();
      doResend(pendingEmail);
    });

    container.querySelector('#auth-back-login')?.addEventListener('click', () => {
      sound.uiClick();
      mode = 'login';
      render();
    });

    container.querySelector('#auth-forgot-send')?.addEventListener('click', async () => {
      sound.uiClick();
      const target = container.querySelector('#auth-forgot-email')?.value || '';
      try {
        setMsg('Enviando enlace de recuperación...');
        const res = await profileStore.sendPasswordReset(target);
        pendingEmail = target.trim().toLowerCase();
        setMsg(res?.message || 'Revisa tu correo para recuperar tu contraseña.');
      } catch (err) {
        sound.errorBuzz();
        setMsg(err.message || 'Error al solicitar recuperación.', true);
      }
    });

    container.querySelector('#auth-recovery-save')?.addEventListener('click', async () => {
      sound.uiClick();
      const p1 = container.querySelector('#auth-password')?.value || '';
      const p2 = container.querySelector('#auth-password-confirm')?.value || '';
      if (p1 !== p2) {
        sound.errorBuzz();
        setMsg('Las contraseñas no coinciden.', true);
        return;
      }
      try {
        setMsg('Actualizando contraseña...');
        await profileStore.changePassword(p1);
        const restored = await profileStore.restoreSession();
        showToast('Contraseña actualizada');
        if (restored) {
          onAuthenticated();
        } else {
          mode = 'login';
          render();
          setMsg('Contraseña actualizada. Inicia sesión.');
        }
      } catch (err) {
        sound.errorBuzz();
        setMsg(err.message || 'No se pudo actualizar la contraseña.', true);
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
  return {
    refresh: render,
    openRecovery: () => {
      mode = 'recovery';
      render();
    }
  };
}
