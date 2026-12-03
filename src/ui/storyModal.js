import { getPowerById } from '../data/powers.js';
import { STORY_PHASES } from '../data/story.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { attachModalDismiss } from './modalUtils.js';

export function openStoryModal(modalRoot, { onPlayPhase, onClose }) {
  let detachDismiss = null;

  const closeModal = () => {
    detachDismiss?.();
    detachDismiss = null;
    modalRoot.classList.add('hidden');
    modalRoot.setAttribute('aria-hidden', 'true');
    onClose?.();
  };

  detachDismiss = attachModalDismiss(modalRoot, closeModal);

  const render = () => {
    const profile = profileStore.activeProfile;
    if (!profile) return;
    const highest = profile.story?.highestUnlocked || 1;
    const starsMap = profile.story?.stars || {};

    modalRoot.classList.remove('hidden');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="px-panel modal-window">
        <div class="modal-header">
          <div class="modal-title">
            ${icon('trophy', 18, '#f5c26b')}
            <span>MODO HISTORIA · RUTA DEL CAMPEÓN</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="px-badge px-badge-gold">${icon('star', 13, '#ffe066')} ${profileStore.getTotalStoryStars()}/${STORY_PHASES.length * 3}</span>
            <button id="sty-close" class="px-btn px-btn-red px-btn-sm" type="button">X</button>
          </div>
        </div>

        <div class="modal-body">
          <div class="cards-grid-2">
            ${STORY_PHASES.map(phase => {
              const unlocked = phase.id <= highest;
              const earnedStars = Number(starsMap[String(phase.id)] || 0);
              const bossPower = getPowerById(phase.bossPowerId);
              const rewardPower = phase.rewardPowerId ? getPowerById(phase.rewardPowerId) : null;
              const teamSize = `${1 + phase.allyBots}v${phase.enemyBots}`;

              return `
                <div class="px-subcard" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;opacity:${unlocked ? '1' : '0.55'};border-color:${unlocked ? 'var(--frame-gold-mid)' : '#0c0a14'};">
                  <div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                      <span class="px-badge ${unlocked ? 'px-badge-gold' : ''}">${phase.code} · ${teamSize} ${phase.withGoalkeeper ? '+ GK' : ''}</span>
                      <div style="display:flex;gap:3px;">
                        ${[1, 2, 3].map(s => icon('star', 14, s <= earnedStars ? '#facc15' : '#334155')).join('')}
                      </div>
                    </div>

                    <div style="font-size:14px;color:#fff;font-weight:700;margin-top:8px;">${phase.title}</div>
                    <div style="font-size:11px;color:var(--sky-hi);margin-top:2px;">Jefe: ${phase.bossName} · Poder: ${bossPower.short}</div>
                    <p style="font-size:11px;color:var(--text-muted);margin-top:6px;font-style:italic;">"${phase.bossQuote}"</p>
                  </div>

                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:2px solid #262238;">
                    <div style="font-size:10px;color:var(--frame-gold);">
                      +${phase.rewardCoins}🪙${rewardPower ? ` · ${rewardPower.short}` : ''}${phase.rewardBootsId ? ' · BOTÍN' : ''}${phase.rewardJerseyId ? ' · CAMISETA' : ''}
                    </div>
                    <button type="button" class="px-btn px-btn-sm ${unlocked ? 'px-btn-green' : 'px-btn-slate'}" data-story-phase="${phase.id}" ${!unlocked ? 'disabled' : ''}>
                      ${unlocked ? (earnedStars > 0 ? 'REJUGAR' : 'JUGAR FASE') : 'BLOQUEADO'}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="modal-footer">
          <span style="font-size:11px;color:var(--text-muted);">Gana partidos para desbloquear la siguiente fase, poderes y equipamiento.</span>
          <button id="sty-back" class="px-btn px-btn-slate px-btn-sm" type="button">VOLVER AL HUB</button>
        </div>
      </div>
    `;

    modalRoot.querySelector('#sty-close').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#sty-back').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelectorAll('[data-story-phase]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.storyPhase);
        const phase = STORY_PHASES.find(p => p.id === id);
        if (phase) {
          sound.uiClick();
          closeModal();
          onPlayPhase(phase);
        }
      });
    });
  };

  render();
}
