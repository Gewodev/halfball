import { BOT_DIFFICULTIES, GAME_MODES, MAX_FIELD_PER_TEAM, TARGET_SCORES, TEAM_PALETTE } from '../data/constants.js';
import { getSquadStats } from '../engine/formations.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { attachModalDismiss } from './modalUtils.js';

export function openLocalModal(modalRoot, currentConfig, { onStartMatch, onClose }) {
  const draft = { ...currentConfig };
  let detachDismiss = null;

  const clampSquad = () => {
    const p1L = draft.p1Team === 'LEFT' ? 1 : 0;
    const p1R = draft.p1Team === 'RIGHT' ? 1 : 0;
    const p2L = draft.p2Mode === 'LEFT' ? 1 : 0;
    const p2R = draft.p2Mode === 'RIGHT' ? 1 : 0;
    const maxB1 = Math.max(0, MAX_FIELD_PER_TEAM - p1L - p2L);
    const maxB2 = Math.max(0, MAX_FIELD_PER_TEAM - p1R - p2R);
    draft.team1Bots = Math.max(p1L + p2L === 0 ? 1 : 0, Math.min(maxB1, draft.team1Bots));
    draft.team2Bots = Math.max(p1R + p2R === 0 ? 1 : 0, Math.min(maxB2, draft.team2Bots));
  };
  clampSquad();

  const closeModal = () => {
    detachDismiss?.();
    detachDismiss = null;
    modalRoot.classList.add('hidden');
    modalRoot.setAttribute('aria-hidden', 'true');
    onClose?.();
  };

  detachDismiss = attachModalDismiss(modalRoot, closeModal);

  const render = () => {
    const stats = getSquadStats(draft);
    const mode = GAME_MODES[draft.modeIndex] || GAME_MODES[0];
    const diff = BOT_DIFFICULTIES[draft.botDifficulty] || BOT_DIFFICULTIES.MEDIUM;
    const t1 = TEAM_PALETTE[draft.team1ColorIndex] || TEAM_PALETTE[0];
    const t2 = TEAM_PALETTE[draft.team2ColorIndex] || TEAM_PALETTE[1];

    modalRoot.classList.remove('hidden');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="px-panel modal-window">
        <div class="modal-header">
          <div class="modal-title">
            ${icon('gamepad', 18, '#69db7c')}
            <span>PARTIDO LOCAL (HASTA 10 vs 10 + ARQUEROS)</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="px-badge px-badge-gold">${stats.leftFieldTotal}v${stats.rightFieldTotal} · ${stats.pitchPreset.label}</span>
            <button id="loc-close" class="px-btn px-btn-red px-btn-sm" type="button">X</button>
          </div>
        </div>

        <div class="modal-body">
          <!-- PRESETS 1 CLICK -->
          <div class="px-subcard" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span style="font-size:11px;color:var(--frame-gold);">TAMAÑOS RÁPIDOS DE EQUIPO:</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="px-btn px-btn-sm px-btn-slate" data-preset="1V1" type="button">1v1 DUELO</button>
              <button class="px-btn px-btn-sm px-btn-slate" data-preset="3V3" type="button">3v3 NORMAL</button>
              <button class="px-btn px-btn-sm px-btn-sky" data-preset="5V5" type="button">5v5 GRANDE</button>
              <button class="px-btn px-btn-sm px-btn-purple" data-preset="7V7" type="button">7v7 MEGA</button>
              <button class="px-btn px-btn-sm px-btn-gold" data-preset="10V10" type="button">10v10 + GK (11v11)</button>
            </div>
          </div>

          <div class="cards-grid-2">
            <!-- SQUAD BUILDER -->
            <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:12px;color:var(--frame-gold);">1. EQUIPOS, HUMANOS Y BOTS</div>
              <div class="px-panel-parchment" style="padding:7px 10px;font-size:10px;font-weight:700;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span>INTEGRANTES EN CANCHA: ${stats.leftFieldTotal + stats.rightFieldTotal + (draft.withGoalkeeper ? 2 : 0)}</span>
                <span>${stats.leftFieldTotal}v${stats.rightFieldTotal}${draft.withGoalkeeper ? ' + 2 GK' : ''}</span>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:11px;">JUGADOR 2 (TECLADO):</span>
                <div style="display:flex;gap:6px;">
                  ${[
                    { id: 'OFF', label: 'OFF' },
                    { id: 'RIGHT', label: 'RIVAL' },
                    { id: 'LEFT', label: 'ALIADO' }
                  ].map(opt => `<button type="button" class="px-btn px-btn-sm ${draft.p2Mode === opt.id ? 'px-btn-green' : 'px-btn-slate'}" data-p2="${opt.id}">${opt.label}</button>`).join('')}
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:11px;color:${t1.secondary};">BOTS EQUIPO 1 (${t1.name}):</span>
                <div style="display:flex;align-items:center;gap:8px;">
                  <button id="loc-b1-dec" class="px-btn px-btn-sm px-btn-slate" type="button">-</button>
                  <strong style="min-width:26px;text-align:center;">${draft.team1Bots}</strong>
                  <button id="loc-b1-inc" class="px-btn px-btn-sm px-btn-slate" type="button">+</button>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:11px;color:${t2.secondary};">BOTS EQUIPO 2 (${t2.name}):</span>
                <div style="display:flex;align-items:center;gap:8px;">
                  <button id="loc-b2-dec" class="px-btn px-btn-sm px-btn-slate" type="button">-</button>
                  <strong style="min-width:26px;text-align:center;">${draft.team2Bots}</strong>
                  <button id="loc-b2-inc" class="px-btn px-btn-sm px-btn-slate" type="button">+</button>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:11px;">ARQUEROS IA (GK):</span>
                <button id="loc-gk-toggle" class="px-btn px-btn-sm ${draft.withGoalkeeper ? 'px-btn-green' : 'px-btn-red'}" type="button">
                  ${draft.withGoalkeeper ? 'CON ARQUERO' : 'SIN ARQUERO'}
                </button>
              </div>
            </div>

            <!-- RULES & COLORS -->
            <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;">
              <div style="font-size:12px;color:var(--frame-gold);">2. REGLAS, DIFICULTAD Y PODERES</div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:11px;">MODO:</span>
                <button id="loc-mode-btn" class="px-btn px-btn-sm px-btn-sky" type="button">${mode.label}</button>
              </div>

              ${mode.id === 'FIRST_TO_X' ? `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <span style="font-size:11px;">META DE GOLES:</span>
                  <button id="loc-score-btn" class="px-btn px-btn-sm px-btn-gold" type="button">${TARGET_SCORES[draft.targetScoreIndex]} GOLES</button>
                </div>
              ` : ''}

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:11px;">NIVEL IA:</span>
                <div style="display:flex;gap:6px;">
                  ${['EASY', 'MEDIUM', 'HARD'].map(d => `<button type="button" class="px-btn px-btn-sm ${draft.botDifficulty === d ? 'px-btn-gold' : 'px-btn-slate'}" data-diff="${d}">${d === 'EASY' ? 'FÁCIL' : (d === 'MEDIUM' ? 'NORMAL' : 'DIFÍCIL')}</button>`).join('')}
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:11px;">PODERES EN PARTIDO:</span>
                <button id="loc-powers-btn" class="px-btn px-btn-sm ${draft.powersEnabled ? 'px-btn-purple' : 'px-btn-slate'}" type="button">
                  ${draft.powersEnabled ? 'PODERES: ON' : 'PODERES: OFF'}
                </button>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:11px;">COLORES:</span>
                <div style="display:flex;gap:8px;align-items:center;">
                  <button id="loc-c1-btn" class="px-btn px-btn-sm" style="background:${t1.primary}" type="button">${t1.name}</button>
                  <span>VS</span>
                  <button id="loc-c2-btn" class="px-btn px-btn-sm" style="background:${t2.primary}" type="button">${t2.name}</button>
                </div>
              </div>
            </div>
          </div>

          <div style="font-size:11px;color:var(--text-soft);text-align:center;">
            ${diff.desc} · ${mode.desc}
          </div>
        </div>

        <div class="modal-footer">
          <button id="loc-cancel" class="px-btn px-btn-slate px-btn-sm" type="button">VOLVER AL HUB</button>
          <button id="loc-start" class="px-btn px-btn-green px-btn-lg" type="button">¡COMENZAR PARTIDO!</button>
        </div>
      </div>
    `;

    modalRoot.querySelector('#loc-close').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#loc-cancel').addEventListener('click', () => { sound.uiClick(); closeModal(); });

    modalRoot.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.preset;
        draft.p1Team = 'LEFT';
        draft.p2Mode = 'OFF';
        if (p === '1V1') { draft.team1Bots = 0; draft.team2Bots = 1; }
        else if (p === '3V3') { draft.team1Bots = 2; draft.team2Bots = 3; }
        else if (p === '5V5') { draft.team1Bots = 4; draft.team2Bots = 5; }
        else if (p === '7V7') { draft.team1Bots = 6; draft.team2Bots = 7; }
        else if (p === '10V10') { draft.team1Bots = 9; draft.team2Bots = 10; draft.withGoalkeeper = true; }
        clampSquad();
        sound.uiClick();
        render();
      });
    });

    modalRoot.querySelectorAll('[data-p2]').forEach(btn => {
      btn.addEventListener('click', () => {
        draft.p2Mode = btn.dataset.p2;
        clampSquad();
        sound.uiClick();
        render();
      });
    });

    modalRoot.querySelector('#loc-b1-dec').addEventListener('click', () => { draft.team1Bots--; clampSquad(); sound.uiClick(); render(); });
    modalRoot.querySelector('#loc-b1-inc').addEventListener('click', () => { draft.team1Bots++; clampSquad(); sound.uiClick(); render(); });
    modalRoot.querySelector('#loc-b2-dec').addEventListener('click', () => { draft.team2Bots--; clampSquad(); sound.uiClick(); render(); });
    modalRoot.querySelector('#loc-b2-inc').addEventListener('click', () => { draft.team2Bots++; clampSquad(); sound.uiClick(); render(); });

    modalRoot.querySelector('#loc-gk-toggle').addEventListener('click', () => { draft.withGoalkeeper = !draft.withGoalkeeper; sound.uiClick(); render(); });
    modalRoot.querySelector('#loc-powers-btn').addEventListener('click', () => { draft.powersEnabled = !draft.powersEnabled; sound.uiClick(); render(); });
    modalRoot.querySelector('#loc-mode-btn').addEventListener('click', () => { draft.modeIndex = (draft.modeIndex + 1) % GAME_MODES.length; sound.uiClick(); render(); });

    const scoreBtn = modalRoot.querySelector('#loc-score-btn');
    if (scoreBtn) {
      scoreBtn.addEventListener('click', () => {
        draft.targetScoreIndex = (draft.targetScoreIndex + 1) % TARGET_SCORES.length;
        sound.uiClick();
        render();
      });
    }

    modalRoot.querySelectorAll('[data-diff]').forEach(btn => {
      btn.addEventListener('click', () => { draft.botDifficulty = btn.dataset.diff; sound.uiClick(); render(); });
    });

    modalRoot.querySelector('#loc-c1-btn').addEventListener('click', () => {
      draft.team1ColorIndex = (draft.team1ColorIndex + 1) % TEAM_PALETTE.length;
      if (draft.team1ColorIndex === draft.team2ColorIndex) draft.team1ColorIndex = (draft.team1ColorIndex + 1) % TEAM_PALETTE.length;
      sound.uiClick();
      render();
    });
    modalRoot.querySelector('#loc-c2-btn').addEventListener('click', () => {
      draft.team2ColorIndex = (draft.team2ColorIndex + 1) % TEAM_PALETTE.length;
      if (draft.team2ColorIndex === draft.team1ColorIndex) draft.team2ColorIndex = (draft.team2ColorIndex + 1) % TEAM_PALETTE.length;
      sound.uiClick();
      render();
    });

    modalRoot.querySelector('#loc-start').addEventListener('click', () => {
      sound.uiClick();
      closeModal();
      onStartMatch(draft);
    });
  };

  render();
}
