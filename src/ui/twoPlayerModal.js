import { GAME_MODES, TARGET_SCORES, TEAM_PALETTE } from '../data/constants.js';
import { POWERS_CATALOG, getPowerById } from '../data/powers.js';
import { getSquadStats } from '../engine/formations.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { attachModalDismiss } from './modalUtils.js';

export function openTwoPlayerModal(modalRoot, currentConfig, { onStartMatch, onClose }) {
  const profile = profileStore.activeProfile;
  const draft = {
    ...currentConfig,
    p1Team: 'LEFT',
    p2Mode: currentConfig.p2Mode === 'LEFT' ? 'LEFT' : 'RIGHT',
    p2Label: 'JUG 2',
    p1PowerId: currentConfig.p1PowerId || profile?.equippedPowerId || POWERS_CATALOG[0].id,
    p2PowerId: currentConfig.p2PowerId || POWERS_CATALOG[1].id,
    team1Bots: Number(currentConfig.team1Bots) || 0,
    team2Bots: Number(currentConfig.team2Bots) || 0
  };
  let detachDismiss = null;

  const clampDraft = () => {
    if (draft.p2Mode === 'LEFT') {
      draft.team1Bots = Math.max(0, Math.min(4, draft.team1Bots));
      draft.team2Bots = Math.max(1, Math.min(5, draft.team2Bots));
    } else {
      draft.team1Bots = Math.max(0, Math.min(4, draft.team1Bots));
      draft.team2Bots = Math.max(0, Math.min(4, draft.team2Bots));
    }
  };
  clampDraft();

  const closeModal = () => {
    detachDismiss?.();
    detachDismiss = null;
    modalRoot.classList.add('hidden');
    modalRoot.setAttribute('aria-hidden', 'true');
    onClose?.();
  };

  detachDismiss = attachModalDismiss(modalRoot, closeModal);

  const cyclePower = (curId) => {
    const idx = POWERS_CATALOG.findIndex(p => p.id === curId);
    return POWERS_CATALOG[(idx + 1) % POWERS_CATALOG.length].id;
  };

  const render = () => {
    const stats = getSquadStats(draft);
    const mode = GAME_MODES[draft.modeIndex] || GAME_MODES[0];
    const t1 = TEAM_PALETTE[draft.team1ColorIndex] || TEAM_PALETTE[0];
    const t2 = TEAM_PALETTE[draft.team2ColorIndex] || TEAM_PALETTE[1];
    const p1Pwr = getPowerById(draft.p1PowerId);
    const p2Pwr = getPowerById(draft.p2PowerId);

    modalRoot.classList.remove('hidden');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="px-panel modal-window">
        <div class="modal-header">
          <div class="modal-title">
            ${icon('users', 18, '#66e3f4')}
            <span>2 JUGADORES EN LA MISMA LAPTOP (WASD vs FLECHAS)</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="px-badge px-badge-gold">${draft.p2Mode === 'LEFT' ? 'CO-OP 2P vs IA' : 'VERSUS P1 vs P2'} · ${stats.leftFieldTotal}v${stats.rightFieldTotal}</span>
            <button id="p2-close" class="px-btn px-btn-red px-btn-sm" type="button">X</button>
          </div>
        </div>

        <div class="modal-body">
          <!-- KEYBOARD MAP GUIDE FOR SAME LAPTOP -->
          <div class="cards-grid-2">
            <div class="px-subcard" style="border-color:${t1.primary};display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-family:var(--font-pixel);font-size:12px;color:${t1.secondary};">JUGADOR 1 (IZQUIERDA)</span>
                <span class="px-badge px-badge-sky">MANO IZQUIERDA</span>
              </div>
              <div class="keymap-row"><span>Mover</span><span><span class="keycap">W</span> <span class="keycap">A</span> <span class="keycap">S</span> <span class="keycap">D</span></span></div>
              <div class="keymap-row"><span>Patear / Robar</span><span><span class="keycap">ESPACIO</span> o <span class="keycap">F</span></span></div>
              <div class="keymap-row"><span>Dash / Regate</span><span><span class="keycap">SHIFT</span> o <span class="keycap">G</span></span></div>
              <div class="keymap-row"><span>Barrida</span><span><span class="keycap">Q</span> o <span class="keycap">C</span></span></div>
              <div class="keymap-row" style="border-bottom:none;"><span>Poder Especial</span><span><span class="keycap">E</span> o <span class="keycap">R</span></span></div>
            </div>

            <div class="px-subcard" style="border-color:${t2.primary};display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-family:var(--font-pixel);font-size:12px;color:${t2.secondary};">JUGADOR 2 (DERECHA)</span>
                <span class="px-badge px-badge-purple">MANO DERECHA</span>
              </div>
              <div class="keymap-row"><span>Mover</span><span><span class="keycap">↑</span> <span class="keycap">←</span> <span class="keycap">↓</span> <span class="keycap">→</span></span></div>
              <div class="keymap-row"><span>Patear / Robar</span><span><span class="keycap">ENTER</span> o <span class="keycap">K</span></span></div>
              <div class="keymap-row"><span>Dash / Regate</span><span><span class="keycap">R-SHIFT</span> o <span class="keycap">L</span></span></div>
              <div class="keymap-row"><span>Barrida</span><span><span class="keycap">.</span> o <span class="keycap">R-CTRL</span></span></div>
              <div class="keymap-row" style="border-bottom:none;"><span>Poder Especial</span><span><span class="keycap">M</span> o <span class="keycap">P</span></span></div>
            </div>
          </div>

          <!-- QUICK FORMAT PRESETS -->
          <div class="px-subcard" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span style="font-family:var(--font-pixel);font-size:11px;color:var(--frame-gold);">MODOS RÁPIDOS 2P:</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="px-btn px-btn-sm px-btn-green" data-2p-preset="1V1" type="button">1v1 PURO</button>
              <button class="px-btn px-btn-sm px-btn-sky" data-2p-preset="1V1_GK" type="button">1v1 + ARQUEROS</button>
              <button class="px-btn px-btn-sm px-btn-gold" data-2p-preset="COOP" type="button">2v2 CO-OP vs IA</button>
              <button class="px-btn px-btn-sm px-btn-purple" data-2p-preset="3V3" type="button">3v3 CON BOTS</button>
              <button class="px-btn px-btn-sm px-btn-slate" data-2p-preset="5V5" type="button">5v5 ESTADIO GRANDE</button>
            </div>
          </div>

          <!-- POWERS & MATCH RULES -->
          <div class="cards-grid-2">
            <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-family:var(--font-pixel);font-size:12px;color:var(--frame-gold);">PODERES DE DUELO</div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:12px;">PODER J1:</span>
                <button id="p2-pwr1" class="px-btn px-btn-sm" style="background:${p1Pwr.color};color:#111;text-shadow:none;" type="button">
                  ${icon(p1Pwr.icon, 13, '#111')} ${p1Pwr.name.toUpperCase()}
                </button>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:12px;">PODER J2:</span>
                <button id="p2-pwr2" class="px-btn px-btn-sm" style="background:${p2Pwr.color};color:#111;text-shadow:none;" type="button">
                  ${icon(p2Pwr.icon, 13, '#111')} ${p2Pwr.name.toUpperCase()}
                </button>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:12px;">BANDO DE J2:</span>
                <div style="display:flex;gap:6px;">
                  <button id="p2-side-vs" class="px-btn px-btn-sm ${draft.p2Mode === 'RIGHT' ? 'px-btn-red' : 'px-btn-slate'}" type="button">RIVAL (P1 vs P2)</button>
                  <button id="p2-side-coop" class="px-btn px-btn-sm ${draft.p2Mode === 'LEFT' ? 'px-btn-green' : 'px-btn-slate'}" type="button">ALIADO (CO-OP)</button>
                </div>
              </div>
            </div>

            <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-family:var(--font-pixel);font-size:12px;color:var(--frame-gold);">REGLAS DEL PARTIDO</div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:12px;">REGLA:</span>
                <button id="p2-mode-btn" class="px-btn px-btn-sm px-btn-sky" type="button">${mode.label}</button>
              </div>
              ${mode.id === 'FIRST_TO_X' ? `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <span style="font-size:12px;">META DE GOLES:</span>
                  <button id="p2-score-btn" class="px-btn px-btn-sm px-btn-gold" type="button">${TARGET_SCORES[draft.targetScoreIndex]} GOLES</button>
                </div>
              ` : ''}
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:12px;">ARQUEROS IA:</span>
                <button id="p2-gk-btn" class="px-btn px-btn-sm ${draft.withGoalkeeper ? 'px-btn-green' : 'px-btn-red'}" type="button">${draft.withGoalkeeper ? 'GK: ON' : 'GK: OFF'}</button>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:12px;">PODERES:</span>
                <button id="p2-pwrs-btn" class="px-btn px-btn-sm ${draft.powersEnabled ? 'px-btn-purple' : 'px-btn-slate'}" type="button">${draft.powersEnabled ? 'PODERES: ON' : 'PODERES: OFF'}</button>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:12px;">COLORES:</span>
                <div style="display:flex;gap:6px;align-items:center;">
                  <button id="p2-c1" class="px-btn px-btn-sm" style="background:${t1.primary}" type="button">${t1.name}</button>
                  <span>VS</span>
                  <button id="p2-c2" class="px-btn px-btn-sm" style="background:${t2.primary}" type="button">${t2.name}</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <button id="p2-cancel" class="px-btn px-btn-slate px-btn-sm" type="button">VOLVER AL HUB</button>
          <button id="p2-start" class="px-btn px-btn-green px-btn-lg" type="button">¡INICIAR DUELO 2 JUGADORES!</button>
        </div>
      </div>
    `;

    modalRoot.querySelector('#p2-close').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#p2-cancel').addEventListener('click', () => { sound.uiClick(); closeModal(); });

    modalRoot.querySelectorAll('[data-2p-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = btn.dataset['2pPreset'];
        if (p === '1V1') { draft.p2Mode = 'RIGHT'; draft.team1Bots = 0; draft.team2Bots = 0; draft.withGoalkeeper = false; }
        else if (p === '1V1_GK') { draft.p2Mode = 'RIGHT'; draft.team1Bots = 0; draft.team2Bots = 0; draft.withGoalkeeper = true; }
        else if (p === 'COOP') { draft.p2Mode = 'LEFT'; draft.team1Bots = 0; draft.team2Bots = 2; draft.withGoalkeeper = true; }
        else if (p === '3V3') { draft.p2Mode = 'RIGHT'; draft.team1Bots = 2; draft.team2Bots = 2; draft.withGoalkeeper = true; }
        else if (p === '5V5') { draft.p2Mode = 'RIGHT'; draft.team1Bots = 4; draft.team2Bots = 4; draft.withGoalkeeper = true; }
        clampDraft();
        sound.uiClick();
        render();
      });
    });

    modalRoot.querySelector('#p2-pwr1').addEventListener('click', () => { draft.p1PowerId = cyclePower(draft.p1PowerId); sound.uiClick(); render(); });
    modalRoot.querySelector('#p2-pwr2').addEventListener('click', () => { draft.p2PowerId = cyclePower(draft.p2PowerId); sound.uiClick(); render(); });
    modalRoot.querySelector('#p2-side-vs').addEventListener('click', () => { draft.p2Mode = 'RIGHT'; clampDraft(); sound.uiClick(); render(); });
    modalRoot.querySelector('#p2-side-coop').addEventListener('click', () => {
      draft.p2Mode = 'LEFT';
      if (draft.team2Bots < 1) draft.team2Bots = 2;
      clampDraft();
      sound.uiClick();
      render();
    });
    modalRoot.querySelector('#p2-mode-btn').addEventListener('click', () => { draft.modeIndex = (draft.modeIndex + 1) % GAME_MODES.length; sound.uiClick(); render(); });
    modalRoot.querySelector('#p2-score-btn')?.addEventListener('click', () => { draft.targetScoreIndex = (draft.targetScoreIndex + 1) % TARGET_SCORES.length; sound.uiClick(); render(); });
    modalRoot.querySelector('#p2-gk-btn').addEventListener('click', () => { draft.withGoalkeeper = !draft.withGoalkeeper; sound.uiClick(); render(); });
    modalRoot.querySelector('#p2-pwrs-btn').addEventListener('click', () => { draft.powersEnabled = !draft.powersEnabled; sound.uiClick(); render(); });
    modalRoot.querySelector('#p2-c1').addEventListener('click', () => {
      draft.team1ColorIndex = (draft.team1ColorIndex + 1) % TEAM_PALETTE.length;
      if (draft.team1ColorIndex === draft.team2ColorIndex) draft.team1ColorIndex = (draft.team1ColorIndex + 1) % TEAM_PALETTE.length;
      sound.uiClick();
      render();
    });
    modalRoot.querySelector('#p2-c2').addEventListener('click', () => {
      draft.team2ColorIndex = (draft.team2ColorIndex + 1) % TEAM_PALETTE.length;
      if (draft.team2ColorIndex === draft.team1ColorIndex) draft.team2ColorIndex = (draft.team2ColorIndex + 1) % TEAM_PALETTE.length;
      sound.uiClick();
      render();
    });

    modalRoot.querySelector('#p2-start').addEventListener('click', () => {
      sound.uiClick();
      closeModal();
      onStartMatch(draft);
    });
  };

  render();
}
