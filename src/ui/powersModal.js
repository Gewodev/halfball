import { PACKS_CATALOG, POWERS_CATALOG, REDEEM_CODES, getPowerById } from '../data/powers.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { attachModalDismiss } from './modalUtils.js';
import { showToast } from './toast.js';

export function openPowersModal(modalRoot, { onClose }) {
  let activeTab = 'powers'; // 'powers' | 'packs' | 'redeem'
  let selectedPowerId = profileStore.activeProfile?.equippedPowerId || 'lightning_dash';
  let lastPackReward = null;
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
    const unlocked = profile.unlockedPowers || [];
    const selectedPower = getPowerById(selectedPowerId);

    modalRoot.classList.remove('hidden');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="px-panel modal-window">
        <div class="modal-header">
          <div class="modal-title">
            ${icon('bolt', 18, '#da77f2')}
            <span>PODERES ESPECIALES, SOBRES Y CANJES</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="px-badge px-badge-gold">${icon('coin', 13, '#ffe066')} ${profile.coins} MONEDAS</span>
            <button id="pwr-tab-powers" class="px-btn px-btn-sm ${activeTab === 'powers' ? 'px-btn-purple' : 'px-btn-slate'}" type="button">MIS PODERES</button>
            <button id="pwr-tab-packs" class="px-btn px-btn-sm ${activeTab === 'packs' ? 'px-btn-purple' : 'px-btn-slate'}" type="button">SOBRES</button>
            <button id="pwr-tab-redeem" class="px-btn px-btn-sm ${activeTab === 'redeem' ? 'px-btn-purple' : 'px-btn-slate'}" type="button">CANJEAR CÓDIGOS</button>
            <button id="pwr-close" class="px-btn px-btn-red px-btn-sm" type="button">X</button>
          </div>
        </div>

        <div class="modal-body">
          ${activeTab === 'powers' ? `
            <div class="two-col-grid">
              <div class="px-subcard" style="display:flex;flex-direction:column;gap:12px;">
                <div style="display:flex;align-items:center;gap:10px;">
                  <div style="width:44px;height:44px;background:var(--panel-slate);border:3px solid ${selectedPower.color};display:flex;align-items:center;justify-content:center;">
                    ${icon(selectedPower.icon, 24, selectedPower.color)}
                  </div>
                  <div>
                    <div style="font-size:13px;color:${selectedPower.color};font-weight:700;">${selectedPower.name}</div>
                    <div style="font-size:10px;color:var(--text-muted);">${selectedPower.rarity.toUpperCase()}</div>
                  </div>
                </div>
                <p style="font-size:12px;line-height:1.5;color:#eef2ff;">${selectedPower.desc}</p>
                <div style="font-size:10px;color:var(--frame-gold);">Origen: ${selectedPower.unlockSource}</div>
                <button id="pwr-equip-btn" class="px-btn ${profile.equippedPowerId === selectedPower.id ? 'px-btn-slate' : 'px-btn-green'}" type="button" ${!unlocked.includes(selectedPower.id) || profile.equippedPowerId === selectedPower.id ? 'disabled' : ''}>
                  ${profile.equippedPowerId === selectedPower.id ? 'EQUIPADO ACTUALMENTE' : (unlocked.includes(selectedPower.id) ? 'EQUIPAR ESTE PODER' : 'BLOQUEADO')}
                </button>
              </div>

              <div class="inv-grid">
                ${POWERS_CATALOG.map(p => {
                  const hasIt = unlocked.includes(p.id);
                  const isEq = profile.equippedPowerId === p.id;
                  const isSel = selectedPowerId === p.id;
                  return `
                    <button type="button" class="inv-slot rarity-${p.rarity} ${isEq ? 'equipped' : ''} ${!hasIt ? 'locked' : ''}" data-power="${p.id}" style="${isSel ? 'outline:3px solid #ffe066;' : ''}">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        ${icon(p.icon, 22, p.color)}
                        <span style="font-size:9px;color:${isEq ? '#69db7c' : (hasIt ? '#cbd5f5' : '#94a3b8')}">${isEq ? 'ACTIVO' : (hasIt ? 'LISTO' : 'BLOQUEADO')}</span>
                      </div>
                      <div style="font-size:11px;color:#fff;text-align:left;margin-top:4px;">${p.name}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          ${activeTab === 'packs' ? `
            <div class="cards-grid-3">
              ${PACKS_CATALOG.map(pack => `
                <div class="px-subcard inv-slot rarity-${pack.rarity}" style="cursor:default;justify-content:space-between;gap:12px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;">
                    ${icon('pack', 28, pack.rarity === 'legendary' ? '#facc15' : (pack.rarity === 'epic' ? '#c084fc' : '#94a3b8'))}
                    <span class="px-badge px-badge-gold">${pack.cost} 🪙</span>
                  </div>
                  <div>
                    <div style="font-size:13px;color:#fff;font-weight:700;">${pack.name}</div>
                    <p style="font-size:11px;color:var(--text-soft);margin-top:6px;line-height:1.45;">${pack.desc}</p>
                  </div>
                  <button type="button" class="px-btn px-btn-gold" data-open-pack="${pack.id}" ${profile.coins < pack.cost ? 'disabled' : ''}>
                    ABRIR SOBRE
                  </button>
                </div>
              `).join('')}
            </div>

            ${lastPackReward ? `
              <div class="px-panel-parchment" style="padding:14px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
                <div>
                  <div style="font-size:11px;font-weight:700;">¡RECOMPENSA OBTENIDA (${lastPackReward.reward.kind.toUpperCase()})!</div>
                  <div style="font-size:15px;font-weight:700;margin-top:4px;">${lastPackReward.reward.name} (${lastPackReward.reward.rarity.toUpperCase()})</div>
                </div>
                <span class="px-badge ${lastPackReward.isDuplicate ? 'px-badge-gold' : 'px-badge-green'}">
                  ${lastPackReward.isDuplicate ? `REPETIDO (+${lastPackReward.refundCoins} 🪙)` : '¡NUEVO DESBLOQUEO!'}
                </span>
              </div>
            ` : ''}
          ` : ''}

          ${activeTab === 'redeem' ? `
            <div class="cards-grid-2">
              <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;">
                <div style="font-size:12px;color:var(--frame-gold);">CANJEAR CÓDIGO PROMOCIONAL</div>
                <input id="pwr-redeem-input" class="px-input" style="text-transform:uppercase;letter-spacing:2px;" placeholder="Ej. HALFBALL2026" />
                <button id="pwr-redeem-btn" class="px-btn px-btn-green" type="button">CANJEAR CÓDIGO</button>
                <div style="font-size:10px;color:var(--text-muted);line-height:1.5;">
                  Códigos oficiales disponibles para probar: <strong>HALFBALL2026</strong>, <strong>PIXELPRO</strong>, <strong>GOLDEORO</strong>, <strong>SOCCERLAN</strong>.
                </div>
              </div>
              <div class="px-subcard">
                <div style="font-size:11px;color:var(--frame-gold);margin-bottom:8px;">CÓDIGOS CANJEADOS (${(profile.redeemedCodes || []).length}/${Object.keys(REDEEM_CODES).length})</div>
                <div style="display:flex;flex-direction:column;gap:6px;">
                  ${(profile.redeemedCodes || []).length
                    ? profile.redeemedCodes.map(c => `<div class="px-badge px-badge-green">${icon('check', 12, '#69db7c')} ${c} · ${REDEEM_CODES[c]?.label || ''}</div>`).join('')
                    : '<div style="font-size:11px;color:var(--text-muted);">Aún no has canjeado códigos en esta cuenta.</div>'}
                </div>
              </div>
            </div>
          ` : ''}
        </div>

        <div class="modal-footer">
          <span style="font-size:11px;color:var(--text-muted);">Activa tu poder en partido presionando [E] (o botón PWR).</span>
          <button id="pwr-done" class="px-btn px-btn-slate px-btn-sm" type="button">CERRAR</button>
        </div>
      </div>
    `;

    modalRoot.querySelector('#pwr-close').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#pwr-done').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#pwr-tab-powers').addEventListener('click', () => { sound.uiClick(); activeTab = 'powers'; render(); });
    modalRoot.querySelector('#pwr-tab-packs').addEventListener('click', () => { sound.uiClick(); activeTab = 'packs'; render(); });
    modalRoot.querySelector('#pwr-tab-redeem').addEventListener('click', () => { sound.uiClick(); activeTab = 'redeem'; render(); });

    modalRoot.querySelectorAll('[data-power]').forEach(btn => {
      btn.addEventListener('click', () => { sound.uiClick(); selectedPowerId = btn.dataset.power; render(); });
    });

    const equipBtn = modalRoot.querySelector('#pwr-equip-btn');
    if (equipBtn) {
      equipBtn.addEventListener('click', async () => {
        sound.powerActivate();
        await profileStore.updateProfileFields({ equippedPowerId: selectedPowerId });
        showToast('Poder equipado: ' + selectedPower.name);
        render();
      });
    }

    modalRoot.querySelectorAll('[data-open-pack]').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          lastPackReward = await profileStore.openPack(btn.dataset.openPack);
          sound.packOpen();
          showToast(`¡Obtuviste ${lastPackReward.reward.name}!`);
          render();
        } catch (err) {
          sound.errorBuzz();
          showToast(err.message, 'error');
        }
      });
    });

    const redeemBtn = modalRoot.querySelector('#pwr-redeem-btn');
    if (redeemBtn) {
      redeemBtn.addEventListener('click', async () => {
        const code = modalRoot.querySelector('#pwr-redeem-input').value;
        try {
          const def = await profileStore.redeemCode(code);
          sound.rewardFanfare();
          showToast(def.message);
          render();
        } catch (err) {
          sound.errorBuzz();
          showToast(err.message, 'error');
        }
      });
    }
  };

  render();
}
