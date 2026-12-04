import { GAME_MODES } from '../data/constants.js';
import { multiplayer } from '../services/multiplayer.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { attachModalDismiss } from './modalUtils.js';
import { showToast } from './toast.js';

export function openOnlineModal(modalRoot, { autoJoinCode = null, onStartMultiplayerMatch, onClose }) {
  let roomNameDraft = `${profileStore.activeProfile?.username || 'HALFBALL'} ARENA`.slice(0, 18);
  let isPublicDraft = true;
  let maxPlayersDraft = 20;
  let codeInputDraft = autoJoinCode || '';
  let unsubMp = null;
  let detachDismiss = null;
  let closed = false;
  let autoJoinTried = false;

  const closeModal = () => {
    closed = true;
    detachDismiss?.();
    detachDismiss = null;
    if (unsubMp) unsubMp();
    unsubMp = null;
    modalRoot.classList.add('hidden');
    modalRoot.setAttribute('aria-hidden', 'true');
    onClose?.();
  };

  detachDismiss = attachModalDismiss(modalRoot, closeModal);

  const buildInviteUrl = (code) => {
    const lanUrls = multiplayer.lanInfo?.suggestedClientUrls || [];
    const baseLan = lanUrls[0];
    const baseWeb = (typeof window !== 'undefined' && window.location)
      ? `${window.location.origin}${window.location.pathname}`
      : '';
    const base = baseLan || baseWeb;
    if (!base) return code;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}room=${code}`;
  };

  const render = () => {
    const profile = profileStore.activeProfile;
    const t = multiplayer.transport; // 'colyseus' | 'supabase' | 'lan'
    const playersList = Object.entries(multiplayer.players || {}).sort((a, b) => Number(a[0]) - Number(b[0]));
    const leftHumans = playersList.filter(([, p]) => p.team === 'LEFT');
    const rightHumans = playersList.filter(([, p]) => p.team === 'RIGHT');
    const botsL = Number(multiplayer.roomConfig.team1Bots || 0);
    const botsR = Number(multiplayer.roomConfig.team2Bots || 0);
    const botsTotal = botsL + botsR;
    const gkTotal = multiplayer.roomConfig.withGoalkeeper ? 2 : 0;
    const totalMatch = playersList.length + botsTotal + gkTotal;
    const mode = GAME_MODES[multiplayer.roomConfig.modeIndex] || GAME_MODES[0];
    const lanUrls = multiplayer.lanInfo?.suggestedClientUrls || [];
    const onlineBadge = multiplayer.p2pConnected
      ? 'P2P DIRECTO 60Hz'
      : (multiplayer.colyseusOnline ? 'SERVIDOR 10v10 LISTO' : 'MODO NUBE / LAN');
    const hostUid = playersList[0]?.[1]?.uid;

    modalRoot.classList.remove('hidden');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="px-panel modal-window">
        <div class="modal-header">
          <div class="modal-title">
            ${icon('globe', 18, '#66d9e8')}
            <span>MULTIJUGADOR ONLINE 10v10 &amp; LAN</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="px-badge ${multiplayer.colyseusOnline ? 'px-badge-green' : 'px-badge-sky'}">${onlineBadge}</span>
            <button id="onl-close" class="px-btn px-btn-red px-btn-sm" type="button">X</button>
          </div>
        </div>

        <div class="modal-body">
          <!-- CHANNEL SELECTOR -->
          <div class="px-subcard" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button id="onl-mode-col" class="px-btn px-btn-sm ${t === 'colyseus' ? 'px-btn-gold' : 'px-btn-slate'}" type="button" ${multiplayer.active ? 'disabled' : ''}>
                ONLINE 10v10
              </button>
              <button id="onl-mode-sb" class="px-btn px-btn-sm ${t === 'supabase' ? 'px-btn-sky' : 'px-btn-slate'}" type="button" ${multiplayer.active ? 'disabled' : ''}>
                SALA NUBE
              </button>
              <button id="onl-mode-lan" class="px-btn px-btn-sm ${t === 'lan' ? 'px-btn-green' : 'px-btn-slate'}" type="button" ${multiplayer.active ? 'disabled' : ''}>
                LAN INSTANTÁNEO
              </button>
            </div>
            <span style="font-size:10px;color:var(--text-muted);">Salas rápidas con código o link directo</span>
          </div>

          <!-- EASY LAN ASSISTANT -->
          <div class="px-panel-parchment" style="padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            ${lanUrls.length ? `
              <div style="font-size:11px;line-height:1.45;">
                <strong>¡TU RED WI-FI / LAN ESTÁ LISTA!</strong> Comparte este link con amigos en tu misma red:
                <span style="background:#151e3d;color:#ffe066;padding:2px 6px;margin-left:4px;">${lanUrls[0]}</span>
              </div>
              <button id="onl-copy-lan" class="px-btn px-btn-gold px-btn-sm" type="button">${icon('copy', 12, '#111')} COPIAR LINK LAN</button>
            ` : `
              <div style="font-size:11px;line-height:1.45;">
                <strong>¿Jugar con amigos?</strong>
                Crea una sala, pulsa <strong>COPIAR LINK INVITACIÓN</strong> y compártelo. También puedes probar <strong>LAN INSTANTÁNEO</strong> en dos pestañas.
              </div>
            `}
          </div>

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
                      <div style="font-size:11px;color:#fff;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${srv.name}</div>
                      <div style="display:flex;align-items:center;gap:6px;margin-top:3px;flex-wrap:wrap;">
                        <span class="px-badge px-badge-green" style="padding:2px 6px;font-size:9px;"><span class="live-dot"></span> ${srv.playerCount}/${srv.maxPlayers} INTEGRANTES</span>
                        <span style="font-size:9px;color:var(--text-muted);">${srv.code} · ${srv.modeLabel || ''}</span>
                      </div>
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
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <span style="font-size:12px;color:var(--frame-gold);">2. INTEGRANTES EN SALA</span>
                  ${multiplayer.active ? `
                    <span class="px-badge px-badge-green" style="font-size:10px;">
                      <span class="live-dot"></span> ${playersList.length}/${multiplayer.maxPlayers} CONECTADOS (${totalMatch} EN CANCHA)
                    </span>
                  ` : ''}
                </div>

                ${multiplayer.active ? `
                  <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
                    <button id="onl-copy-invite-btn" class="px-btn px-btn-sky px-btn-sm" type="button">${icon('copy', 12, '#fff')} COPIAR LINK</button>
                    <button id="onl-copy-btn" class="px-btn px-btn-slate px-btn-sm" type="button">${icon('copy', 12, '#fff')} ${multiplayer.roomCode}</button>
                    <button id="onl-swap-btn" class="px-btn px-btn-gold px-btn-sm" type="button">CAMBIAR EQUIPO</button>
                  </div>

                  <div class="roster-grid-2" style="margin-top:8px;">
                    <div class="roster-team-box">
                      <div class="roster-team-head" style="color:var(--sky-hi);">
                        <span>AZUL (${leftHumans.length}/10)</span>
                        <span>+${botsL} BOTS</span>
                      </div>
                      ${leftHumans.length ? leftHumans.map(([slot, p]) => {
                        const isMe = Number(slot) === multiplayer.localSlot;
                        const isHostSlot = p.uid && hostUid && p.uid === hostUid;
                        return `
                          <div class="roster-player-row ${isMe ? 'is-me' : ''}">
                            <span>${p.name}</span>
                            <span style="font-size:9px;color:var(--frame-gold);">${isMe ? 'TÚ' : (isHostSlot ? 'HOST' : 'JUG')}</span>
                          </div>
                        `;
                      }).join('') : `<div style="font-size:10px;color:var(--text-muted);padding:4px 0;">Sin jugadores humanos</div>`}
                    </div>

                    <div class="roster-team-box">
                      <div class="roster-team-head" style="color:var(--crimson-hi);">
                        <span>ROJO (${rightHumans.length}/10)</span>
                        <span>+${botsR} BOTS</span>
                      </div>
                      ${rightHumans.length ? rightHumans.map(([slot, p]) => {
                        const isMe = Number(slot) === multiplayer.localSlot;
                        const isHostSlot = p.uid && hostUid && p.uid === hostUid;
                        return `
                          <div class="roster-player-row ${isMe ? 'is-me' : ''}">
                            <span>${p.name}</span>
                            <span style="font-size:9px;color:var(--frame-gold);">${isMe ? 'TÚ' : (isHostSlot ? 'HOST' : 'JUG')}</span>
                          </div>
                        `;
                      }).join('') : `<div style="font-size:10px;color:var(--text-muted);padding:4px 0;">Sin jugadores humanos</div>`}
                    </div>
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
                    Crea una sala en <strong>Online 10v10</strong>, <strong>Sala Nube</strong> o <strong>LAN Instantáneo</strong> para jugar en equipo hasta 10 vs 10.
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
          <span style="font-size:11px;color:var(--text-muted);">
            ${multiplayer.active
              ? `Estado: Conectado (${multiplayer.roomCode}) · ${multiplayer.p2pConnected ? 'P2P DIRECTO 60Hz · ' : ''}Ping: ${Math.max(1, Math.round(multiplayer.latencyMs || 1))}ms`
              : 'Estado: Listo para crear o unirte a una sala'}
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

    modalRoot.querySelector('#onl-copy-lan')?.addEventListener('click', () => {
      if (!lanUrls[0]) return;
      navigator.clipboard?.writeText(lanUrls[0]).then(() => showToast('Link LAN copiado: ' + lanUrls[0]));
    });

    modalRoot.querySelector('#onl-room-name')?.addEventListener('input', (e) => { roomNameDraft = e.target.value.toUpperCase(); });
    const codeInput = modalRoot.querySelector('#onl-code-input');
    if (codeInput) {
      codeInput.addEventListener('input', (e) => {
        codeInputDraft = e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 8);
        e.target.value = codeInputDraft;
      });
      codeInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          modalRoot.querySelector('#onl-join-btn')?.click();
        }
      });
    }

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
        showToast(`Sala creada: ${code}`);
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

    modalRoot.querySelector('#onl-copy-invite-btn')?.addEventListener('click', () => {
      if (!multiplayer.roomCode) return;
      const url = buildInviteUrl(multiplayer.roomCode);
      navigator.clipboard?.writeText(url).then(() => showToast('Link de invitación copiado'));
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

  render();
  multiplayer.autoSelectBestTransport().then(async () => {
    if (closed || !autoJoinCode || autoJoinTried) return;
    autoJoinTried = true;
    try {
      await multiplayer.joinRoom(autoJoinCode, profileStore.activeProfile);
      showToast('Te uniste a la sala ' + autoJoinCode);
    } catch (err) {
      sound.errorBuzz();
      showToast(err.message || 'No se pudo unir automáticamente a la sala.', 'error');
    }
  });
}
