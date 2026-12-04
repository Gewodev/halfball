import { cloneDefaultControls, formatKeyCode } from '../data/constants.js';
import { getConnectedGamepadName } from '../engine/gamepad.js';
import { clearRuntimeConfig, isValidSupabaseConfig, resolveRuntimeConfig, saveRuntimeConfig } from '../services/db/config.js';
import { databaseManager } from '../services/db/index.js';
import { multiplayer } from '../services/multiplayer.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { attachModalDismiss } from './modalUtils.js';
import { showToast } from './toast.js';

const ACTIONS = [
  { key: 'up', label: 'ARRIBA' },
  { key: 'down', label: 'ABAJO' },
  { key: 'left', label: 'IZQUIERDA' },
  { key: 'right', label: 'DERECHA' },
  { key: 'kick', label: 'PATEAR / PASE' },
  { key: 'dash', label: 'DASH / REGATE' },
  { key: 'slide', label: 'BARRIDA' },
  { key: 'power', label: 'ACTIVAR PODER' }
];

export function openSettingsModal(modalRoot, engineConfig, uiPrefs, { onSave, onLogout, onClose }) {
  let activeTab = 'controls'; // 'controls' | 'audio' | 'database'
  let controls = engineConfig.controls.map(c => ({ ...c }));
  let listening = null;
  let specialEffects = engineConfig.specialEffects !== false;
  let touchPad = Boolean(uiPrefs.touchPad);
  let volume = Math.round(sound.volume * 100);
  let muted = sound.muted;
  let showAdvancedNet = false;
  let detachDismiss = null;

  const closeModal = () => {
    detachDismiss?.();
    detachDismiss = null;
    window.removeEventListener('keydown', keyCapture, true);
    modalRoot.classList.add('hidden');
    modalRoot.setAttribute('aria-hidden', 'true');
    onClose?.();
  };

  const keyCapture = (e) => {
    if (!listening) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code !== 'Escape') {
      controls[listening.playerIdx][listening.action] = e.code;
    }
    listening = null;
    sound.uiClick();
    render();
  };
  window.addEventListener('keydown', keyCapture, true);
  detachDismiss = attachModalDismiss(modalRoot, closeModal, () => Boolean(listening));

  const render = () => {
    const rtCfg = resolveRuntimeConfig();
    const profile = profileStore.activeProfile;

    modalRoot.classList.remove('hidden');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="px-panel modal-window">
        <div class="modal-header">
          <div class="modal-title">
            ${icon('gear', 18, '#f5c26b')}
            <span>AJUSTES, CONTROLES Y BASE DE DATOS</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="set-tab-ctrl" class="px-btn px-btn-sm ${activeTab === 'controls' ? 'px-btn-gold' : 'px-btn-slate'}" type="button">CONTROLES</button>
            <button id="set-tab-audio" class="px-btn px-btn-sm ${activeTab === 'audio' ? 'px-btn-gold' : 'px-btn-slate'}" type="button">AUDIO &amp; PANTALLA</button>
            <button id="set-tab-db" class="px-btn px-btn-sm ${activeTab === 'database' ? 'px-btn-gold' : 'px-btn-slate'}" type="button">CUENTA &amp; SERVIDOR</button>
            <button id="set-close" class="px-btn px-btn-red px-btn-sm" type="button">X</button>
          </div>
        </div>

        <div class="modal-body">
          ${activeTab === 'controls' ? `
            <div class="cards-grid-2">
              ${[0, 1].map(pIdx => `
                <div class="px-subcard" style="display:flex;flex-direction:column;gap:8px;">
                  <div style="font-size:12px;color:var(--frame-gold);">JUGADOR ${pIdx + 1}</div>
                  ${ACTIONS.map(act => {
                    const isLis = listening && listening.playerIdx === pIdx && listening.action === act.key;
                    return `
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                        <span style="font-size:11px;color:var(--text-soft);">${act.label}</span>
                        <button type="button" class="px-btn px-btn-sm ${isLis ? 'px-btn-gold' : 'px-btn-slate'}" data-bind-p="${pIdx}" data-bind-a="${act.key}" style="min-width:110px;">
                          ${isLis ? 'PULSA TECLA...' : formatKeyCode(controls[pIdx][act.key])}
                        </button>
                      </div>
                    `;
                  }).join('')}
                </div>
              `).join('')}
            </div>

            <div class="px-subcard" style="margin-top:12px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;color:var(--frame-gold);">${icon('gamepad', 14, '#ffe066')} MANDO / GAMEPAD (XBOX · PS · GENÉRICO)</span>
                <span class="px-badge ${getConnectedGamepadName() ? 'px-badge-green' : 'px-badge-slate'}">
                  ${getConnectedGamepadName() || 'NINGÚN MANDO DETECTADO'}
                </span>
              </div>
              <div style="font-size:11px;color:var(--text-soft);line-height:1.6;">
                <strong>1 Jugador / Online:</strong> Muevete con <strong>WASD</strong> o <strong>Flechas ↑↓←→</strong> · Patear <strong>ESPACIO</strong> · Poder <strong>E</strong>.<br/>
                <strong>2 Jugadores (Misma Laptop):</strong> J1 <strong>WASD + ESPACIO/F · SHIFT/G · Q/C · E/R</strong> · J2 <strong>↑↓←→ + ENTER/K · R-SHIFT/L · ./R-CTRL · M/P</strong>.<br/>
                <strong>Mando:</strong> Stick / D-Pad Mover · <strong>A/✕</strong> Patear · <strong>B/○</strong> Dash · <strong>X/□</strong> Barrida · <strong>Y/RB</strong> Poder · <strong>Start</strong> Pausa
              </div>
            </div>
          ` : ''}

          ${activeTab === 'audio' ? `
            <div class="cards-grid-2">
              <div class="px-subcard" style="display:flex;flex-direction:column;gap:12px;">
                <div style="font-size:12px;color:var(--frame-gold);">SONIDO PROCEDURAL (WEB AUDIO)</div>
                <div style="display:flex;align-items:center;justify-content:space-between;">
                  <span style="font-size:11px;">EFECTOS SFX:</span>
                  <button id="set-mute-btn" class="px-btn px-btn-sm ${!muted ? 'px-btn-green' : 'px-btn-red'}" type="button">${muted ? 'SFX: OFF' : 'SFX: ON'}</button>
                </div>
                <div>
                  <label for="set-vol-range" style="font-size:11px;display:block;margin-bottom:6px;">VOLUMEN GENERAL: ${volume}%</label>
                  <input id="set-vol-range" type="range" min="0" max="100" value="${volume}" style="width:100%;accent-color:var(--frame-gold);" />
                </div>
              </div>

              <div class="px-subcard" style="display:flex;flex-direction:column;gap:12px;">
                <div style="font-size:12px;color:var(--frame-gold);">EFECTOS Y CONTROLES EN PANTALLA</div>
                <div style="display:flex;align-items:center;justify-content:space-between;">
                  <span style="font-size:11px;">PARTÍCULAS Y FUEGOS:</span>
                  <button id="set-fx-btn" class="px-btn px-btn-sm ${specialEffects ? 'px-btn-green' : 'px-btn-slate'}" type="button">${specialEffects ? 'FX: ON' : 'FX: OFF'}</button>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;">
                  <span style="font-size:11px;">BOTONES TÁCTILES EN CANCHA:</span>
                  <button id="set-pad-btn" class="px-btn px-btn-sm ${touchPad ? 'px-btn-sky' : 'px-btn-slate'}" type="button">${touchPad ? 'PAD: ON' : 'PAD: OFF'}</button>
                </div>
              </div>
            </div>
          ` : ''}

          ${activeTab === 'database' ? `
            <div class="cards-grid-2">
              <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;">
                <div style="font-size:12px;color:var(--frame-gold);">TU CUENTA</div>
                <div style="font-size:11px;color:var(--text-soft);line-height:1.6;">
                  <div><strong>Usuario:</strong> ${profile?.username || '-'}</div>
                  <div><strong>Correo:</strong> ${profile?.email || 'Invitado'}</div>
                  <div><strong>Verificación:</strong> ${profile?.authProvider === 'guest' ? 'Invitado' : (profile?.emailVerified ? 'Correo Verificado' : 'Pendiente')}</div>
                  <div><strong>Guardado activo:</strong> ${databaseManager.isSupabaseActive ? 'Nube en línea' : 'Local en navegador'}</div>
                </div>
                <button id="set-logout-btn" class="px-btn px-btn-red px-btn-sm" type="button">CERRAR SESIÓN</button>
              </div>

              <div class="px-subcard" style="display:flex;flex-direction:column;gap:8px;">
                <div style="font-size:12px;color:var(--frame-gold);">ESTADO DEL SERVIDOR</div>
                <div style="font-size:11px;color:var(--text-soft);line-height:1.55;">
                  <div><strong>Nube:</strong> ${databaseManager.isSupabaseActive ? 'Conectado' : 'Modo Local'}</div>
                  <div><strong>Sala 10v10:</strong> ${multiplayer.colyseusOnline ? 'Disponible' : 'Canal Nube / LAN'}</div>
                </div>
                <button id="set-toggle-adv" class="px-btn px-btn-slate px-btn-sm" type="button">
                  ${showAdvancedNet ? 'OCULTAR OPCIONES AVANZADAS' : 'OPCIONES AVANZADAS DE SERVIDOR'}
                </button>
                ${showAdvancedNet ? `
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
                    ${['auto', 'supabase', 'local'].map(m => `<button type="button" class="px-btn px-btn-sm ${databaseManager.providerMode === m ? 'px-btn-gold' : 'px-btn-slate'}" data-db-mode="${m}">${m.toUpperCase()}</button>`).join('')}
                  </div>
                  <input id="set-sb-url" class="px-input" style="font-size:11px;padding:7px;" value="${rtCfg.supabaseUrl}" placeholder="https://fceuhmmcbuityzxuwipr.supabase.co" />
                  <input id="set-sb-key" class="px-input" style="font-size:11px;padding:7px;" value="${rtCfg.supabaseAnonKey}" placeholder="Supabase Anon Key" />
                  <input id="set-col-url" class="px-input" style="font-size:11px;padding:7px;" value="${rtCfg.colyseusUrl}" placeholder="ws://localhost:2567" />
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                    <button id="set-db-save" class="px-btn px-btn-sky px-btn-sm" type="button">CONECTAR</button>
                    <button id="set-db-clear" class="px-btn px-btn-red px-btn-sm" type="button">LIMPIAR</button>
                  </div>
                ` : ''}
              </div>
            </div>
          ` : ''}
        </div>

        <div class="modal-footer">
          <button id="set-defaults" class="px-btn px-btn-slate px-btn-sm" type="button">RESTAURAR TECLAS</button>
          <button id="set-save" class="px-btn px-btn-green" type="button">GUARDAR AJUSTES</button>
        </div>
      </div>
    `;

    modalRoot.querySelector('#set-close').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#set-tab-ctrl').addEventListener('click', () => { sound.uiClick(); activeTab = 'controls'; render(); });
    modalRoot.querySelector('#set-tab-audio').addEventListener('click', () => { sound.uiClick(); activeTab = 'audio'; render(); });
    modalRoot.querySelector('#set-tab-db').addEventListener('click', () => { sound.uiClick(); activeTab = 'database'; render(); });

    modalRoot.querySelectorAll('[data-bind-p]').forEach(btn => {
      btn.addEventListener('click', () => {
        sound.uiClick();
        listening = { playerIdx: Number(btn.dataset.bindP), action: btn.dataset.bindA };
        render();
      });
    });

    modalRoot.querySelector('#set-mute-btn')?.addEventListener('click', () => { muted = !muted; sound.muted = muted; sound.uiClick(); render(); });
    modalRoot.querySelector('#set-vol-range')?.addEventListener('input', (e) => { volume = Number(e.target.value); sound.volume = volume / 100; });
    modalRoot.querySelector('#set-fx-btn')?.addEventListener('click', () => { specialEffects = !specialEffects; sound.uiClick(); render(); });
    modalRoot.querySelector('#set-pad-btn')?.addEventListener('click', () => { touchPad = !touchPad; sound.uiClick(); render(); });

    modalRoot.querySelectorAll('[data-db-mode]').forEach(btn => {
      btn.addEventListener('click', async () => {
        sound.uiClick();
        await databaseManager.switchProvider(btn.dataset.dbMode);
        showToast('Adaptador DB: ' + databaseManager.providerName.toUpperCase());
        render();
      });
    });

    modalRoot.querySelector('#set-logout-btn')?.addEventListener('click', () => { sound.uiClick(); closeModal(); onLogout(); });
    modalRoot.querySelector('#set-toggle-adv')?.addEventListener('click', () => {
      sound.uiClick();
      showAdvancedNet = !showAdvancedNet;
      render();
    });

    modalRoot.querySelector('#set-db-save')?.addEventListener('click', async () => {
      sound.uiClick();
      const supabaseUrl = modalRoot.querySelector('#set-sb-url').value.trim();
      const supabaseAnonKey = modalRoot.querySelector('#set-sb-key').value.trim();
      const colyseusUrl = modalRoot.querySelector('#set-col-url').value.trim();
      if (supabaseUrl && !isValidSupabaseConfig({ supabaseUrl, supabaseAnonKey })) {
        sound.errorBuzz();
        showToast('Supabase URL/Key inválidas.', 'error');
        return;
      }
      const saved = saveRuntimeConfig({ supabaseUrl, supabaseAnonKey, colyseusUrl, dbProvider: 'auto' });
      await databaseManager.init(saved);
      multiplayer.setColyseusUrl(saved.colyseusUrl);
      await multiplayer.autoSelectBestTransport();
      showToast('Conexión guardada');
      render();
    });

    modalRoot.querySelector('#set-db-clear')?.addEventListener('click', async () => {
      sound.uiClick();
      clearRuntimeConfig();
      await databaseManager.switchProvider('local');
      showToast('Configuración limpiada (Modo Local activo)');
      render();
    });

    modalRoot.querySelector('#set-defaults').addEventListener('click', () => { controls = cloneDefaultControls(); sound.uiClick(); render(); });
    modalRoot.querySelector('#set-save').addEventListener('click', () => {
      sound.uiClick();
      onSave({ controls, specialEffects, touchPad });
      closeModal();
    });
  };

  render();
}
