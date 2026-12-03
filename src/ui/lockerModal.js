import { BOOTS_CATALOG, HAIR_COLORS, HAIR_STYLES, JERSEY_CATALOG, SHORTS_COLORS, SKIN_TONES } from '../data/cosmetics.js';
import { renderHeroPreview } from '../engine/renderer.js';
import { databaseManager } from '../services/db/index.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';
import { attachModalDismiss } from './modalUtils.js';
import { showToast } from './toast.js';

export function openLockerModal(modalRoot, { onClose }) {
  let activeTab = 'outfit'; // 'outfit' | 'profile'
  let draftUsername = profileStore.activeProfile?.username || '';
  let draftOutfit = { ...(profileStore.activeProfile?.outfit || {}) };
  let animHandle = null;
  let detachDismiss = null;

  const stopPreview = () => {
    if (animHandle) cancelAnimationFrame(animHandle);
    animHandle = null;
  };

  const closeModal = () => {
    detachDismiss?.();
    detachDismiss = null;
    stopPreview();
    modalRoot.classList.add('hidden');
    modalRoot.setAttribute('aria-hidden', 'true');
    onClose?.();
  };

  detachDismiss = attachModalDismiss(modalRoot, closeModal);

  const render = () => {
    stopPreview();
    const profile = profileStore.activeProfile;
    if (!profile) return;

    const unlockedJerseys = profile.unlockedJerseys || [];
    const unlockedBoots = profile.unlockedBoots || [];

    modalRoot.classList.remove('hidden');
    modalRoot.setAttribute('aria-hidden', 'false');
    modalRoot.innerHTML = `
      <div class="px-panel modal-window">
        <div class="modal-header">
          <div class="modal-title">
            ${icon('shirt', 18, '#f5c26b')}
            <span>PERFIL Y VESTUARIO DEL FUTBOLISTA</span>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="lck-tab-outfit" class="px-btn px-btn-sm ${activeTab === 'outfit' ? 'px-btn-gold' : 'px-btn-slate'}" type="button">VESTIMENTA &amp; ZAPATOS</button>
            <button id="lck-tab-profile" class="px-btn px-btn-sm ${activeTab === 'profile' ? 'px-btn-gold' : 'px-btn-slate'}" type="button">CUENTA &amp; SEGURIDAD</button>
            <button id="lck-close" class="px-btn px-btn-red px-btn-sm" type="button">X</button>
          </div>
        </div>

        <div class="modal-body">
          <div class="two-col-grid">
            <!-- LIVE PREVIEW LEFT -->
            <div class="px-subcard" style="display:flex;flex-direction:column;gap:10px;align-items:center;">
              <div style="font-size:11px;color:var(--frame-gold);">VISTA PREVIA EN VIVO</div>
              <div class="hero-canvas-wrap" style="width:100%;height:260px;">
                <canvas id="lockerPreviewCanvas"></canvas>
              </div>
              <div style="font-size:12px;color:#fff;font-weight:700;">${draftUsername || profile.username}</div>
            </div>

            <!-- RIGHT CONFIG -->
            <div style="display:flex;flex-direction:column;gap:12px;">
              ${activeTab === 'outfit' ? `
                <div class="px-subcard">
                  <div style="font-size:11px;color:var(--frame-gold);margin-bottom:8px;">1. CAMISETAS (${unlockedJerseys.length}/${JERSEY_CATALOG.length})</div>
                  <div class="inv-grid" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr));">
                    ${JERSEY_CATALOG.map(j => {
                      const unlocked = unlockedJerseys.includes(j.id);
                      const eq = draftOutfit.jerseyId === j.id;
                      return `
                        <button type="button" class="inv-slot rarity-${j.rarity} ${eq ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}" data-jersey="${j.id}" ${!unlocked ? 'disabled' : ''}>
                          <div style="display:flex;justify-content:space-between;align-items:center;">
                            <span style="width:20px;height:14px;background:${j.primary};border:2px solid ${j.accent};display:inline-block;"></span>
                            <span style="font-size:9px;color:${unlocked ? '#69db7c' : '#94a3b8'}">${eq ? 'EQUIPADO' : (unlocked ? j.rarity.toUpperCase() : 'BLOQUEADO')}</span>
                          </div>
                          <div style="font-size:11px;color:#fff;text-align:left;">${j.name}</div>
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>

                <div class="px-subcard">
                  <div style="font-size:11px;color:var(--frame-gold);margin-bottom:8px;">2. ZAPATOS / BOTINES (${unlockedBoots.length}/${BOOTS_CATALOG.length})</div>
                  <div class="inv-grid" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr));">
                    ${BOOTS_CATALOG.map(b => {
                      const unlocked = unlockedBoots.includes(b.id);
                      const eq = draftOutfit.bootsId === b.id;
                      return `
                        <button type="button" class="inv-slot rarity-${b.rarity} ${eq ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}" data-boots="${b.id}" ${!unlocked ? 'disabled' : ''}>
                          <div style="display:flex;justify-content:space-between;align-items:center;">
                            <span style="width:20px;height:12px;background:${b.primary};border-bottom:3px solid ${b.sole};display:inline-block;"></span>
                            <span style="font-size:9px;color:${unlocked ? '#69db7c' : '#94a3b8'}">${eq ? 'EQUIPADO' : (unlocked ? b.rarity.toUpperCase() : 'BLOQUEADO')}</span>
                          </div>
                          <div style="font-size:11px;color:#fff;text-align:left;">${b.name}</div>
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>

                <div class="cards-grid-2">
                  <div class="px-subcard">
                    <div style="font-size:10px;color:var(--frame-gold);margin-bottom:6px;">3. PANTALONETA &amp; PIEL</div>
                    <div class="swatch-grid" style="margin-bottom:8px;">
                      ${SHORTS_COLORS.map(c => `<button type="button" class="swatch-btn ${draftOutfit.shortsColor === c.hex ? 'selected' : ''}" style="background:${c.hex}" title="${c.name}" data-shorts="${c.hex}"></button>`).join('')}
                    </div>
                    <div class="swatch-grid">
                      ${SKIN_TONES.map(s => `<button type="button" class="swatch-btn ${draftOutfit.skinId === s.id ? 'selected' : ''}" style="background:${s.hex}" title="${s.name}" data-skin="${s.id}"></button>`).join('')}
                    </div>
                  </div>

                  <div class="px-subcard">
                    <div style="font-size:10px;color:var(--frame-gold);margin-bottom:6px;">4. ESTILO &amp; COLOR DE CABELLO</div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
                      ${HAIR_STYLES.map(h => `<button type="button" class="px-btn px-btn-sm ${draftOutfit.hairStyle === h.id ? 'px-btn-sky' : 'px-btn-slate'}" data-hair-style="${h.id}">${h.name}</button>`).join('')}
                    </div>
                    <div class="swatch-grid">
                      ${HAIR_COLORS.map(hc => `<button type="button" class="swatch-btn ${draftOutfit.hairColor === hc.hex ? 'selected' : ''}" style="background:${hc.hex}" title="${hc.name}" data-hair-color="${hc.hex}"></button>`).join('')}
                    </div>
                  </div>
                </div>
              ` : `
                <div class="px-subcard" style="display:flex;flex-direction:column;gap:12px;">
                  <div>
                    <label for="lck-username" style="font-size:11px;color:var(--frame-gold);display:block;margin-bottom:6px;">NOMBRE DE JUGADOR (USERNAME)</label>
                    <input id="lck-username" class="px-input" maxlength="16" value="${draftUsername}" />
                  </div>
                  <div style="font-size:12px;color:var(--text-soft);display:flex;flex-direction:column;gap:6px;">
                    <div><strong>Correo:</strong> ${profile.email || 'Sin correo (Invitado)'}</div>
                    <div><strong>Nivel:</strong> ${profile.level} (${profile.xp} XP)</div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong>Estado del correo:</strong>
                      <span class="px-badge ${profile.authProvider === 'guest' ? 'px-badge-slate' : (profile.emailVerified ? 'px-badge-green' : 'px-badge-gold')}">
                        ${profile.authProvider === 'guest' ? 'INVITADO' : (profile.emailVerified ? 'VERIFICADO' : 'PENDIENTE')}
                      </span>
                      <span class="px-badge px-badge-sky">BD: ${databaseManager.providerName.toUpperCase()}</span>
                    </div>
                  </div>
                  ${!profile.emailVerified && profile.email && profile.authProvider !== 'guest' ? `
                    <button id="lck-resend-verify" class="px-btn px-btn-gold px-btn-sm" type="button">
                      ${icon('mail', 14, '#111')}
                      <span>REENVIAR CORREO DE VERIFICACIÓN</span>
                    </button>
                  ` : ''}
                  ${profile.authProvider !== 'guest' ? `
                    <div style="border-top:2px solid var(--panel-slate-hi);padding-top:10px;display:flex;flex-direction:column;gap:8px;">
                      <div style="font-size:11px;color:var(--frame-gold);">CAMBIAR CONTRASEÑA</div>
                      <input id="lck-new-pw" class="px-input" type="password" placeholder="Nueva contraseña (mín. 8, letra y número)" autocomplete="new-password" />
                      <input id="lck-confirm-pw" class="px-input" type="password" placeholder="Confirmar nueva contraseña" autocomplete="new-password" />
                      <button id="lck-update-pw" class="px-btn px-btn-sky px-btn-sm" type="button">ACTUALIZAR CONTRASEÑA</button>
                    </div>
                  ` : ''}
                </div>
              `}
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <span style="font-size:11px;color:var(--text-muted);">Desbloquea más camisetas y botines en Historia o Sobres.</span>
          <div style="display:flex;gap:8px;">
            <button id="lck-cancel" class="px-btn px-btn-slate px-btn-sm" type="button">CANCELAR</button>
            <button id="lck-save" class="px-btn px-btn-green" type="button">GUARDAR CAMBIOS</button>
          </div>
        </div>
      </div>
    `;

    const previewCanvas = modalRoot.querySelector('#lockerPreviewCanvas');
    const tick = (ts) => {
      if (!document.body.contains(previewCanvas)) return;
      renderHeroPreview(previewCanvas, { ...profile, outfit: draftOutfit }, ts / 1000);
      animHandle = requestAnimationFrame(tick);
    };
    animHandle = requestAnimationFrame(tick);

    modalRoot.querySelector('#lck-close').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#lck-cancel').addEventListener('click', () => { sound.uiClick(); closeModal(); });
    modalRoot.querySelector('#lck-tab-outfit').addEventListener('click', () => { sound.uiClick(); activeTab = 'outfit'; render(); });
    modalRoot.querySelector('#lck-tab-profile').addEventListener('click', () => { sound.uiClick(); activeTab = 'profile'; render(); });

    modalRoot.querySelectorAll('[data-jersey]').forEach(btn => {
      btn.addEventListener('click', () => { sound.uiClick(); draftOutfit.jerseyId = btn.dataset.jersey; render(); });
    });
    modalRoot.querySelectorAll('[data-boots]').forEach(btn => {
      btn.addEventListener('click', () => { sound.uiClick(); draftOutfit.bootsId = btn.dataset.boots; render(); });
    });
    modalRoot.querySelectorAll('[data-shorts]').forEach(btn => {
      btn.addEventListener('click', () => { sound.uiClick(); draftOutfit.shortsColor = btn.dataset.shorts; render(); });
    });
    modalRoot.querySelectorAll('[data-skin]').forEach(btn => {
      btn.addEventListener('click', () => { sound.uiClick(); draftOutfit.skinId = btn.dataset.skin; render(); });
    });
    modalRoot.querySelectorAll('[data-hair-style]').forEach(btn => {
      btn.addEventListener('click', () => { sound.uiClick(); draftOutfit.hairStyle = btn.dataset.hairStyle; render(); });
    });
    modalRoot.querySelectorAll('[data-hair-color]').forEach(btn => {
      btn.addEventListener('click', () => { sound.uiClick(); draftOutfit.hairColor = btn.dataset.hairColor; render(); });
    });

    const userInput = modalRoot.querySelector('#lck-username');
    if (userInput) {
      userInput.addEventListener('input', (e) => { draftUsername = e.target.value; });
    }

    const resendBtn = modalRoot.querySelector('#lck-resend-verify');
    if (resendBtn) {
      resendBtn.addEventListener('click', async () => {
        sound.uiClick();
        try {
          const res = await profileStore.resendVerificationEmail(profile.email);
          showToast(res?.message || 'Verificación reenviada');
        } catch (err) {
          sound.errorBuzz();
          showToast(err.message, 'error');
        }
      });
    }

    const updatePwBtn = modalRoot.querySelector('#lck-update-pw');
    if (updatePwBtn) {
      updatePwBtn.addEventListener('click', async () => {
        sound.uiClick();
        const pw1 = modalRoot.querySelector('#lck-new-pw')?.value || '';
        const pw2 = modalRoot.querySelector('#lck-confirm-pw')?.value || '';
        if (pw1 !== pw2) {
          sound.errorBuzz();
          showToast('Las contraseñas no coinciden.', 'error');
          return;
        }
        try {
          await profileStore.changePassword(pw1);
          showToast('Contraseña actualizada correctamente');
          render();
        } catch (err) {
          sound.errorBuzz();
          showToast(err.message || 'No se pudo cambiar la contraseña.', 'error');
        }
      });
    }

    modalRoot.querySelector('#lck-save').addEventListener('click', async () => {
      sound.uiClick();
      await profileStore.updateProfileFields({
        username: draftUsername,
        outfit: draftOutfit
      });
      showToast('Vestuario y perfil guardados');
      closeModal();
    });
  };

  render();
}
