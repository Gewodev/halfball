import { GAME_MODES } from '../data/constants.js';
import { clearRuntimeConfig, isValidSupabaseConfig, resolveRuntimeConfig, saveRuntimeConfig } from '../services/db/config.js';
import { databaseManager } from '../services/db/index.js';
import { multiplayer } from '../services/multiplayer.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { showToast } from './toast.js';

export function openOnlineModal(modalRoot, { onStartMultiplayerMatch, onClose }) {
  let roomNameDraft = `${profileStore.activeProfile?.username || 'HALFBALL'} ARENA`.slice(0, 18);
  let isPublicDraft = true;
  let maxPlayersDraft = 20;
  let codeInputDraft = '';
  let showNetConfig = false;
  let unsubMp = null;

  const closeModal = () => {
    if (unsubMp) unsubMp();
    unsubMp = null;
    modalRoot.classList.add('hidden');
    modalRoot.setAttribute('aria-hidden', 'true');
    onClose?.();
  };

  const render = () => {
    const profile = profileStore.activeProfile;
    const t = multiplayer.transport; // 'colyseus' | 'supabase' | 'lan'
    const playersList = Object.entries(multiplayer.players || {}).sort((a, b) => Number(a[0]) - Number(b[0]));
    const leftCount = playersList.filter(([, p]) => p.team === 'LEFT').length;
    const rightCount = playersList.filter(([, p]) => p.team === 'RIGHT').length;
    const mode = GAME_MODES[multiplayer.roomConfig.modeIndex] || GAME_MODES[0];
    const rtCfg = resolveRuntimeConfig();
    const lanUrls = multiplayer.lanInfo?.suggestedClientUrls || [];
    const colyseusStatusText = multiplayer.colyseusOnline ? 'COLYSEUS ONLINE' : 'COLYSEUS OFFLINE';

    modalRoot.classList.remove('hidden');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="px-panel modal-window">
        <div class="modal-header">
          <div class="modal-title">
            ${icon('globe', 18, '#66d9e8')}
            <span>MULTIJUGADOR COLYSEUS 10v10, SUPABASE &amp; LAN</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="px-badge ${multiplayer.colyseusOnline ? 'px-badge-green' : 'px-badge-gold'}">${colyseusStatusText}</span>
            <span class="px-badge ${databaseManager.isSupabaseActive ? 'px-badge-sky' : ''}">DB: ${databaseManager.providerName.toUpperCase()}</span>
            <button id="onl-close" class="px-btn px-btn-red px-btn-sm" type="button">X</button>
          </div>
        </div>

        <div class="modal-body">
          <!-- TRANSPORT SELECTOR -->
          <div class="px-subcard" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button id="onl-mode-col" class="px-btn px-btn-sm ${t === 'colyseus' ? 'px-btn-gold' : 'px-btn-slate'}" type="button" ${multiplayer.active ? 'disabled' : ''}>
                COLYSEUS (10v10 PRO / WI-FI)
              </button>
              <button id="onl-mode-sb" class="px-btn px-btn-sm ${t === 'supabase' ? 'px-btn-sky' : 'px-btn-slate'}" type="button" ${multiplayer.active ? 'disabled' : ''}>
                SUPABASE REALTIME
              </button>
              <button id="onl-mode-lan" class="px-btn px-btn-sm ${t === 'lan' ? 'px-btn-green' : 'px-btn-slate'}" type="button" ${multiplayer.active ? 'disabled' : ''}>
                LAN INSTANTÁNEO (0 CONFIG)
              </button>
            </div>
            <button id="onl-toggle-cfg" class="px-btn px-btn-sm px-btn-slate" type="button">
              ${icon('gear', 13, '#66d9e8')} CONEXIÓN
            </button>
          </div>

          <!-- EASY LAN ASSISTANT FOR ANY USER -->
          <div class="px-panel-parchment" style="padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            ${lanUrls.length ? `
              <div style="font-size:11px;line-height:1.45;">
                <strong>¡TU RED WI-FI / LAN ESTÁ LISTA!</strong> Comparte este link con amigos en tu misma red:
                <span style="background:#151e3d;color:#ffe066;padding:2px 6px;margin-left:4px;">${lanUrls[0]}</span>
              </div>
              <button id="onl-copy-lan" class="px-btn px-btn-gold px-btn-sm" type="button">${icon('copy', 12, '#111')} COPIAR LINK LAN</button>
            ` : `
              <div style="font-size:11px;line-height:1.45;">
                <strong>¿Quieres jugar LAN sin saber de redes?</strong>
                En el mismo PC usa <strong>LAN INSTANTÁNEO</strong> abriendo otra pestaña.
                En Wi-Fi con amigos ejecuta <code>pnpm run dev:all</code> y te daremos el link automático aquí.
              </div>
            `}
          </div>

          ${showNetConfig ? `
            <div class="px-subcard" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div>
                <div style="font-size:10px;color:var(--frame-gold);margin-bottom:4px;">COLYSEUS SERVER (WS / WSS)</div>
                <input id="onl-cfg-col" class="px-input" style="font-size:11px;padding:7px;" value="${rtCfg.colyseusUrl}" placeholder="ws://localhost:2567 o wss://tu-app.colyseus.cloud" />
              </div>
              <div>
                <div style="font-size:10px;color:var(--sky-hi);margin-bottom:4px;">SUPABASE URL</div>
                <input id="onl-cfg-sburl" class="px-input" style="font-size:11px;padding:7px;" value="${rtCfg.supabaseUrl}" placeholder="https://tu-proyecto.supabase.co" />
              </div>
              <div style="grid-column:1 / -1;">
                <div style="font-size:10px;color:var(--sky-hi);margin-bottom:4px;">SUPABASE ANON KEY</div>
                <input id="onl-cfg-sbkey" class="px-input" style="font-size:11px;padding:7px;" value="${rtCfg.supabaseAnonKey}" placeholder="Supabase Anon Key" />
              </div>
              <div style="grid-column:1 / -1;display:flex;gap:8px;">
                <button id="onl-cfg-save" class="px-btn px-btn-sky px-btn-sm" type="button">GUARDAR Y RECONECTAR</button>
                <button id="onl-cfg-clear" class="px-btn px-btn-red px-btn-sm" type="button">LIMPIAR CONFIG</button>
              </div>
            </div>
          ` : ''}

          <div class="cards-grid-2">
            <!-- LEFT: CREATE / JOIN / SERVER BROWSER -->
            <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:12px;color:var(--frame-gold);">1. CREAR O UNIRSE A SALA</div>

              <div style="display:grid;grid-template-columns:1fr auto;gap:8px;">
                <input id="onl-room-name" class="px-input" maxlength="18" value="${roomNameDraft}" placeholder="NOMBRE DE SALA" ${multiplayer.active ? 'disabled' : ''} />
                <button id="onl-vis-btn" class="px-btn px-btn-sm ${isPublicDraft ? 'px-btn-sky' : 'px-btn-slate'}" type="button" ${multiplayer.active ? 'disabled' : ''}>
                  ${isPublicDraft ? 'PÚBLICA' : 'PRIVADA'}
                </button>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span style="font-size:10px;">MÁXIMO:</span>
                <div style="display:flex;gap:4px;flex-wrap:wrap;">
                  ${[4, 8, 12, 20].map(cap => `<button type="button" class="px-btn px-btn-sm ${maxPlayersDraft === cap ? 'px-btn-gold' : 'px-btn-slate'}" data-cap="${cap}" ${multiplayer.active ? 'disabled' : ''}>${cap}P (${cap / 2}v${cap / 2})</button>`).join('')}
                </div>
              </div>

              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <button id="onl-create-btn" class="px-btn px-btn-green" type="button">CREAR SALA</button>
                <button id="onl-leave-btn" class="px-btn px-btn-red" type="button" ${!multiplayer.active ? 'disabled' : ''}>SALIR DE SALA</button>
              </div>

              <div style="display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:4px;">
                <input id="onl-code-input" class="px-input" maxlength="8" style="text-transform:uppercase;letter-spacing:3px;text-align:center;" value="${codeInputDraft}" placeholder="CÓDIGO 8 LETRAS" />
                <button id="onl-join-btn" class="px-btn px-btn-sky" type="button">UNIRSE</button>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;">
                <span style="font-size:11px;color:var(--frame-gold);">SALAS DISPONIBLES (${multiplayer.publicServers.length})</span>
                <button id="onl-refresh-btn" class="px-btn px-btn-slate px-btn-sm" type="button">${icon('refresh', 12, '#fff')} ACTUALIZAR</button>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;max-height:145px;overflow-y:auto;">
                ${multiplayer.publicServers.length ? multiplayer.publicServers.map(srv => `
                  <div class="px-subcard" style="padding:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <div style="min-width:0;">
                      <div style="font-size:11px;color:#fff;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${srv.name} [${srv.code}]</div>
                      <div style="font-size:9px;color:var(--text-muted);">${srv.playerCount}/${srv.maxPlayers} · ${srv.modeLabel || ''}</div>
                    </div>
                    <button type="button" class="px-btn px-btn-green px-btn-sm" data-join-code="${srv.code}" ${multiplayer.roomCode === srv.code ? 'disabled' : ''}>
                      ${multiplayer.roomCode === srv.code ? 'DENTRO' : 'ENTRAR'}
                    </button>
                  </div>
                `).join('') : `<div style="font-size:11px;color:var(--text-muted);text-align:center;padding:12px;">No hay salas abiertas en este canal. ¡Crea una!</div>`}
              </div>
            </div>

            <!-- RIGHT: ACTIVE LOBBY -->
            <div class="px-subcard" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
              <div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <span style="font-size:12px;color:var(--frame-gold);">2. LOBBY (${t.toUpperCase()})</span>
                  ${multiplayer.active ? `<span class="px-badge px-badge-gold" style="letter-spacing:2px;">${multiplayer.roomCode}</span>` : ''}
                </div>

                ${multiplayer.active ? `
                  <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
                    <button id="onl-copy-btn" class="px-btn px-btn-slate px-btn-sm" type="button">${icon('copy', 12, '#fff')} COPIAR CÓDIGO</button>
                    <button id="onl-swap-btn" class="px-btn px-btn-gold px-btn-sm" type="button">CAMBIAR EQUIPO</button>
                  </div>

                  <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--text-soft);margin-top:8px;">
                    <span>IZQUIERDA: ${leftCount} + ${multiplayer.roomConfig.team1Bots} bots</span>
                    <span>DERECHA: ${rightCount} + ${multiplayer.roomConfig.team2Bots} bots</span>
                  </div>

                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;max-height:145px;overflow-y:auto;">
                    ${playersList.map(([slot, p]) => `
                      <div class="px-badge ${Number(slot) === multiplayer.localSlot ? 'px-badge-green' : 'px-badge-sky'}" style="justify-content:space-between;">
                        <span>${p.name}</span>
                        <span>${p.team}</span>
                      </div>
                    `).join('')}
                  </div>

                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
                    <button id="onl-cfg-gk" class="px-btn px-btn-sm ${multiplayer.roomConfig.withGoalkeeper ? 'px-btn-green' : 'px-btn-red'}" type="button" ${!multiplayer.isHost ? 'disabled' : ''}>
                      ${multiplayer.roomConfig.withGoalkeeper ? 'GK: ON' : 'GK: OFF'}
                    </button>
                    <button id="onl-cfg-pwr" class="px-btn px-btn-sm ${multiplayer.roomConfig.powersEnabled ? 'px-btn-purple' : 'px-btn-slate'}" type="button" ${!multiplayer.isHost ? 'disabled' : ''}>
                      ${multiplayer.roomConfig.powersEnabled ? 'PODERES: ON' : 'PODERES: OFF'}
                    </button>
                    <button id="onl-cfg-mode" class="px-btn px-btn-sm px-btn-slate" type="button" ${!multiplayer.isHost ? 'disabled' : ''}>
                      ${mode.label}
                    </button>
                    <button id="onl-cfg-bots" class="px-btn px-btn-sm px-btn-slate" type="button" ${!multiplayer.isHost ? 'disabled' : ''}>
                      BOTS: ${multiplayer.roomConfig.team1Bots}v${multiplayer.roomConfig.team2Bots}
                    </button>
                  </div>
                ` : `
                  <p style="font-size:11px;color:var(--text-muted);margin-top:16px;line-height:1.55;">
                    Crea una sala en <strong>Colyseus</strong> (ideal hasta 10 vs 10 por internet o Wi-Fi), <strong>Supabase Realtime</strong> o <strong>LAN Instantáneo</strong>.
                  </p>
                `}
              </div>

              <button id="onl-start-btn" class="px-btn px-btn-green px-btn-lg" type="button" ${!(multiplayer.active && multiplayer.isHost) ? 'disabled' : ''}>
                ${multiplayer.active ? (multiplayer.isHost ? 'INICIAR PARTIDO ONLINE' : 'ESPERANDO AL HOST...') : 'ENTRA O CREA UNA SALA'}
              </button>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <span style="font-size:10px;color:var(--text-muted);">
            Colyseus WS: ${multiplayer.colyseusUrl} · Ping: ${multiplayer.latencyMs || 0}ms
          </span>
          <button id="onl-back" class="px-btn px-btn-slate px-btn-sm" type="button">VOLVER AL HUB</button>
        </div>
      </div>
    `;

    modalRoot.querySelector('#onl-close').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#onl-back').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#onl-mode-col').addEventListener('click', () => { sound.uiClick(); multiplayer.setTransport('colyseus'); });
    modalRoot.querySelector('#onl-mode-sb').addEventListener('click', () => { sound.uiClick(); multiplayer.setTransport('supabase'); });
    modalRoot.querySelector('#onl-mode-lan').addEventListener('click', () => { sound.uiClick(); multiplayer.setTransport('lan'); });
    modalRoot.querySelector('#onl-toggle-cfg').addEventListener('click', () => { sound.uiClick(); showNetConfig = !showNetConfig; render(); });

    modalRoot.querySelector('#onl-copy-lan')?.addEventListener('click', () => {
      if (!lanUrls[0]) return;
      navigator.clipboard?.writeText(lanUrls[0]).then(() => showToast('Link LAN copiado: ' + lanUrls[0]));
    });

    modalRoot.querySelector('#onl-room-name')?.addEventListener('input', (e) => { roomNameDraft = e.target.value.toUpperCase(); });
    modalRoot.querySelector('#onl-code-input')?.addEventListener('input', (e) => {
      codeInputDraft = e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 8);
      e.target.value = codeInputDraft;
    });

    modalRoot.querySelector('#onl-vis-btn').addEventListener('click', () => { sound.uiClick(); isPublicDraft = !isPublicDraft; render(); });
    modalRoot.querySelectorAll('[data-cap]').forEach(btn => {
      btn.addEventListener('click', () => { sound.uiClick(); maxPlayersDraft = Number(btn.dataset.cap); render(); });
    });

    modalRoot.querySelector('#onl-create-btn').addEventListener('click', async () => {
      sound.uiClick();
      try {
        const code = await multiplayer.createRoom(profile, {
          roomName: roomNameDraft,
          isPublic: isPublicDraft,
          maxPlayers: maxPlayersDraft
        });
        codeInputDraft = code;
        showToast(`Sala creada (${multiplayer.transport.toUpperCase()}): ${code}`);
      } catch (err) {
        sound.errorBuzz();
        showToast(err.message, 'error');
      }
    });

    modalRoot.querySelector('#onl-join-btn').addEventListener('click', async () => {
      sound.uiClick();
      try {
        await multiplayer.joinRoom(codeInputDraft, profile);
        showToast('Conectado a la sala');
      } catch (err) {
        sound.errorBuzz();
        showToast(err.message, 'error');
      }
    });

    modalRoot.querySelectorAll('[data-join-code]').forEach(btn => {
      btn.addEventListener('click', async () => {
        sound.uiClick();
        try {
          await multiplayer.joinRoom(btn.dataset.joinCode, profile);
          showToast('Conectado a sala ' + btn.dataset.joinCode);
        } catch (err) {
          sound.errorBuzz();
          showToast(err.message, 'error');
        }
      });
    });

    modalRoot.querySelector('#onl-leave-btn').addEventListener('click', async () => {
      sound.uiClick();
      await multiplayer.leaveRoom(true);
      showToast('Saliste de la sala');
    });

    modalRoot.querySelector('#onl-refresh-btn').addEventListener('click', () => {
      sound.uiClick();
      multiplayer.refreshServers();
    });

    modalRoot.querySelector('#onl-copy-btn')?.addEventListener('click', () => {
      if (!multiplayer.roomCode) return;
      navigator.clipboard?.writeText(multiplayer.roomCode).then(() => showToast('Código copiado: ' + multiplayer.roomCode));
    });

    modalRoot.querySelector('#onl-swap-btn')?.addEventListener('click', () => { sound.uiClick(); multiplayer.swapTeam(); });
    modalRoot.querySelector('#onl-cfg-gk')?.addEventListener('click', () => {
      sound.uiClick();
      multiplayer.updateHostConfig({ withGoalkeeper: !multiplayer.roomConfig.withGoalkeeper });
    });
    modalRoot.querySelector('#onl-cfg-pwr')?.addEventListener('click', () => {
      sound.uiClick();
      multiplayer.updateHostConfig({ powersEnabled: !multiplayer.roomConfig.powersEnabled });
    });
    modalRoot.querySelector('#onl-cfg-mode')?.addEventListener('click', () => {
      sound.uiClick();
      multiplayer.updateHostConfig({ modeIndex: (multiplayer.roomConfig.modeIndex + 1) % GAME_MODES.length });
    });
    modalRoot.querySelector('#onl-cfg-bots')?.addEventListener('click', () => {
      sound.uiClick();
      const cycle = [0, 1, 2, 4, 6, 9];
      const next = cycle[(cycle.indexOf(multiplayer.roomConfig.team1Bots) + 1) % cycle.length];
      multiplayer.updateHostConfig({ team1Bots: next, team2Bots: next });
    });

    modalRoot.querySelector('#onl-start-btn')?.addEventListener('click', async () => {
      if (!multiplayer.active || !multiplayer.isHost) return;
      sound.uiClick();
      await multiplayer.startMatch();
      closeModal();
      onStartMultiplayerMatch();
    });

    if (showNetConfig) {
      modalRoot.querySelector('#onl-cfg-save').addEventListener('click', async () => {
        sound.uiClick();
        const colyseusUrl = modalRoot.querySelector('#onl-cfg-col').value.trim();
        const supabaseUrl = modalRoot.querySelector('#onl-cfg-sburl').value.trim();
        const supabaseAnonKey = modalRoot.querySelector('#onl-cfg-sbkey').value.trim();
        if (supabaseUrl && !isValidSupabaseConfig({ supabaseUrl, supabaseAnonKey })) {
          sound.errorBuzz();
          showToast('Supabase URL/Key inválidas.', 'error');
          return;
        }
        const saved = saveRuntimeConfig({ colyseusUrl, supabaseUrl, supabaseAnonKey, dbProvider: 'auto' });
        await databaseManager.init(saved);
        multiplayer.setColyseusUrl(saved.colyseusUrl);
        await multiplayer.autoSelectBestTransport();
        showToast('Conexión actualizada');
        render();
      });

      modalRoot.querySelector('#onl-cfg-clear').addEventListener('click', async () => {
        sound.uiClick();
        clearRuntimeConfig();
        await databaseManager.switchProvider('local');
        multiplayer.setTransport('lan');
        showToast('Configuración reiniciada a Local/LAN');
        render();
      });
    }
  };

  unsubMp = multiplayer.onChange(() => {
    if (multiplayer.active && !multiplayer.isHost && multiplayer.roomStatus === 'playing') {
      closeModal();
      return;
    }
    const active = document.activeElement;
    if (active && modalRoot.contains(active) && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      return;
    }
    render();
  });

  multiplayer.autoSelectBestTransport();
  render();
}
