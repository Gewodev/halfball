import { resolveOutfitVisuals } from '../data/cosmetics.js';
import { getPowerById } from '../data/powers.js';
import { getStoryPhase, STORY_PHASES } from '../data/story.js';
import { multiplayer } from '../services/multiplayer.js';
import { profileStore } from '../services/profileStore.js';
import { sound } from '../services/sound.js';
import { icon } from './icons.js';

export function mountHubScreen(container, actions) {
  let heroCanvas = null;

  const render = () => {
    const profile = profileStore.activeProfile;
    if (!profile) return;

    const outfit = resolveOutfitVisuals(profile.outfit);
    const power = getPowerById(profile.equippedPowerId);
    const nextPhaseId = Math.min(STORY_PHASES.length, profile.story?.highestUnlocked || 1);
    const currentPhase = getStoryPhase(nextPhaseId);
    const totalStars = profileStore.getTotalStoryStars();
    const maxStars = STORY_PHASES.length * 3;
    const progressPct = Math.round((totalStars / maxStars) * 100);

    container.innerHTML = `
      <div class="hub-shell">
        <!-- TOP BAR (3 ZONES FROM IMAGE #5) -->
        <header class="hub-topbar">
          <!-- 1. TOP-LEFT SQUARE BACK / SWITCH ACCOUNT BUTTON -->
          <button id="hub-btn-back" class="px-btn px-btn-red hub-back-btn" type="button" title="Cambiar cuenta / Cerrar sesión">
            ${icon('back', 22, '#ffffff')}
          </button>

          <!-- 2. TOP-CENTER ACCOUNT STATUS BAR -->
          <div class="px-panel hub-account-bar">
            <div class="hub-account-id">
              <div class="hub-avatar-mini" style="background:${outfit.jersey.primary};border-color:${outfit.jersey.accent};">
                ${icon('shirt', 20, '#ffffff')}
              </div>
              <div class="hub-user-meta">
                <div class="hub-username">${profile.username}</div>
                <div class="hub-user-sub">
                  <span>NV. ${profile.level}</span>
                  <span>·</span>
                  <span>${profile.authProvider === 'guest' ? 'INVITADO' : (profile.emailVerified ? 'CORREO VERIFICADO' : 'VERIFICACIÓN PENDIENTE')}</span>
                  ${profile.authProvider === 'guest' ? `
                    <button id="hub-btn-upgrade" class="px-btn px-btn-gold px-btn-sm" type="button" style="padding:2px 7px;font-size:9px;margin-left:4px;">CREAR CUENTA</button>
                  ` : ''}
                </div>
              </div>
            </div>

            <div class="hub-currencies">
              <span class="px-badge px-badge-gold">${icon('coin', 13, '#ffe066')} ${profile.coins}</span>
              <span class="px-badge px-badge-purple">${icon('star', 13, '#facc15')} ${totalStars}/${maxStars}</span>
              <span class="px-badge px-badge-sky" title="Poder equipado">${icon('bolt', 13, power.color)} ${power.short}</span>
            </div>
          </div>

          <!-- 3. TOP-RIGHT QUICK BUTTONS (LOCKER, POWERS, SETTINGS) -->
          <div class="px-panel hub-actions-bar">
            <button id="hub-btn-locker" class="px-btn px-btn-sky px-btn-sm" type="button">
              ${icon('shirt', 14, '#ffffff')}
              <span>VESTUARIO</span>
            </button>
            <button id="hub-btn-powers" class="px-btn px-btn-purple px-btn-sm" type="button">
              ${icon('bolt', 14, '#ffffff')}
              <span>PODERES &amp; SOBRES</span>
            </button>
            <button id="hub-btn-settings" class="px-btn px-btn-slate px-btn-sm" type="button">
              ${icon('gear', 14, '#ffffff')}
              <span>AJUSTES</span>
            </button>
          </div>
        </header>

        <!-- MAIN HUB BODY (IMAGE #5 EXACT SPLIT: LEFT CHARACTER / RIGHT 3 CARDS) -->
        <div class="hub-body">
          <!-- LEFT COLUMN: BIG CHARACTER SHOWCASE + EQUIPPED GEAR -->
          <aside class="px-panel hub-character-panel">
            <div class="hero-stage-header">
              <span class="hero-stage-title">TU FUTBOLISTA</span>
              <span class="px-badge px-badge-green">${profile.wins} VICTORIAS</span>
            </div>

            <div class="hero-canvas-wrap">
              <canvas id="hubHeroCanvas"></canvas>
            </div>

            <div class="hero-gear-summary">
              <div class="hero-gear-chip">
                <span>CAMISETA</span>
                <strong style="color:${outfit.jersey.accent}">${outfit.jersey.name}</strong>
              </div>
              <div class="hero-gear-chip">
                <span>ZAPATOS</span>
                <strong style="color:${outfit.boots.trail || '#ffffff'}">${outfit.boots.name}</strong>
              </div>
              <div class="hero-gear-chip">
                <span>PODER</span>
                <strong style="color:${power.color}">${power.short}</strong>
              </div>
            </div>

            <button id="hub-btn-customize" class="px-btn px-btn-gold" type="button" style="width:100%;">
              ${icon('shirt', 15, '#2b1d12')}
              <span>PERFIL Y VESTIMENTA</span>
            </button>
          </aside>

          <!-- RIGHT COLUMN: TOP 2 MODES + BOTTOM BIG STORY CARD -->
          <main class="hub-modes-col">
            <div class="hub-modes-top">
              <!-- CARD 1: LOCAL MATCH (1v1 TO 10v10) -->
              <div id="hub-card-local" class="px-panel mode-card mode-card-local" role="button" tabindex="0">
                <div class="mode-card-top">
                  <div>
                    <span class="px-badge px-badge-green">OFFLINE · 1v1 A 10v10</span>
                    <h2 class="mode-card-title" style="margin-top:10px;">PARTIDO LOCAL</h2>
                    <p class="mode-card-desc">
                      Juega 1v1, 3v3 o <strong>Mega Estadio 10v10</strong> con bots tácticos, arqueros inteligentes y poderes.
                    </p>
                  </div>
                  ${icon('gamepad', 32, '#8ce99a')}
                </div>
                <div class="mode-card-footer">
                  <span style="font-size:11px;color:#b2f2bb;">1P / CON BOTS</span>
                  <span class="px-btn px-btn-green px-btn-sm">JUGAR LOCAL</span>
                </div>
              </div>

              <!-- CARD 2: 2 PLAYERS ON SAME LAPTOP -->
              <div id="hub-card-2p" class="px-panel mode-card mode-card-2p" role="button" tabindex="0">
                <div class="mode-card-top">
                  <div>
                    <span class="px-badge px-badge-gold">WASD vs FLECHAS ↑↓←→</span>
                    <h2 class="mode-card-title" style="margin-top:10px;">2 JUGADORES (LAPTOP)</h2>
                    <p class="mode-card-desc">
                      Duelo <strong>P1 vs P2</strong> o <strong>Co-Op vs IA</strong> en la misma laptop con 2 barras de poder en cancha.
                    </p>
                  </div>
                  ${icon('users', 32, '#ffe066')}
                </div>
                <div class="mode-card-footer">
                  <span style="font-size:11px;color:#ffe066;">TECLADO COMPARTIDO</span>
                  <span class="px-btn px-btn-gold px-btn-sm">DUELO 2P</span>
                </div>
              </div>

              <!-- CARD 3: ONLINE & LAN MULTIPLAYER (UP TO 20 PLAYERS) -->
              <div id="hub-card-online" class="px-panel mode-card mode-card-online" role="button" tabindex="0">
                <div class="mode-card-top">
                  <div>
                    <span id="hub-live-online-badge" class="px-badge px-badge-sky">P2P 60Hz · LAN + 10v10</span>
                    <h2 class="mode-card-title" style="margin-top:10px;">ONLINE &amp; LAN</h2>
                    <p class="mode-card-desc">
                      Salas <strong>P2P / LAN sin lag</strong> y <strong>Colyseus 10v10</strong> con predicción local y ping real.
                    </p>
                  </div>
                  ${icon('globe', 32, '#66d9e8')}
                </div>
                <div class="mode-card-footer">
                  <span id="hub-live-online-sub" style="font-size:11px;color:#a5f3fc;">SERVIDORES EN VIVO</span>
                  <span class="px-btn px-btn-sky px-btn-sm">ENTRAR A SALA</span>
                </div>
              </div>
            </div>

            <!-- CARD 3 (BOTTOM FULL-WIDTH): STORY MODE WITH PHASES & BOSS POWERS -->
            <div id="hub-card-story" class="px-panel mode-card mode-card-story" role="button" tabindex="0">
              <div class="mode-card-top">
                <div>
                  <span class="px-badge px-badge-gold">CAMPAÑA · ${currentPhase.code}: ${currentPhase.title.toUpperCase()}</span>
                  <h2 class="mode-card-title" style="margin-top:10px;">MODO HISTORIA: RUTA DEL CAMPEÓN</h2>
                  <p class="mode-card-desc">
                    Enfrenta a <strong>${currentPhase.bossName}</strong> (${currentPhase.subtitle}). Gana fases para desbloquear
                    <strong>Poderes</strong>, camisetas, zapatos de oro y monedas para abrir sobres.
                  </p>
                </div>
                ${icon('trophy', 44, '#ffe066')}
              </div>

              <div class="mode-card-footer">
                <div class="story-progress-wrap">
                  <div class="story-meta-row">
                    <span>PROGRESO DE CAMPAÑA: ${totalStars}/${maxStars} ESTRELLAS</span>
                    <span>${progressPct}%</span>
                  </div>
                  <div class="px-progress">
                    <div class="px-progress-fill" style="width:${progressPct}%;"></div>
                  </div>
                </div>
                <button id="hub-btn-story-play" class="px-btn px-btn-gold px-btn-lg" type="button">
                  ${icon('star', 16, '#2b1d12')}
                  <span>EXPLORAR FASES</span>
                </button>
              </div>
            </div>
          </main>
        </div>
      </div>
    `;

    heroCanvas = container.querySelector('#hubHeroCanvas');

    container.querySelector('#hub-btn-back').addEventListener('click', () => {
      sound.uiClick();
      if (profile.authProvider !== 'guest' && actions.onRequestLogout) {
        actions.onRequestLogout();
      } else {
        actions.onLogout();
      }
    });
    container.querySelector('#hub-btn-upgrade')?.addEventListener('click', () => {
      sound.uiClick();
      actions.onUpgradeGuest?.();
    });
    container.querySelector('#hub-btn-locker').addEventListener('click', () => {
      sound.uiClick();
      actions.onOpenLocker();
    });
    container.querySelector('#hub-btn-customize').addEventListener('click', () => {
      sound.uiClick();
      actions.onOpenLocker();
    });
    container.querySelector('#hub-btn-powers').addEventListener('click', () => {
      sound.uiClick();
      actions.onOpenPowers();
    });
    container.querySelector('#hub-btn-settings').addEventListener('click', () => {
      sound.uiClick();
      actions.onOpenSettings();
    });

    const wireCard = (el, fn) => {
      el.addEventListener('click', () => { sound.uiClick(); fn(); });
      el.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          sound.uiClick();
          fn();
        }
      });
    };

    wireCard(container.querySelector('#hub-card-local'), actions.onOpenLocal);
    wireCard(container.querySelector('#hub-card-2p'), actions.onOpenTwoPlayer || actions.onOpenLocal);
    wireCard(container.querySelector('#hub-card-online'), actions.onOpenOnline);
    wireCard(container.querySelector('#hub-card-story'), actions.onOpenStory);
    container.querySelector('#hub-btn-story-play').addEventListener('click', (e) => {
      e.stopPropagation();
      sound.uiClick();
      actions.onOpenStory();
    });
    updateLiveStatus();
  };

  const updateLiveStatus = () => {
    const badge = container.querySelector('#hub-live-online-badge');
    const sub = container.querySelector('#hub-live-online-sub');
    if (!badge || !sub) return;
    const rooms = multiplayer.publicServers || [];
    const totalPlayers = rooms.reduce((sum, r) => sum + Number(r.playerCount || 0), 0);
    if (rooms.length > 0) {
      badge.className = 'px-badge px-badge-green';
      badge.innerHTML = `<span class="live-dot"></span> ${totalPlayers} EN LINEA · ${rooms.length} SALA(S)`;
      sub.textContent = `${rooms[0].name} (${rooms[0].playerCount}/${rooms[0].maxPlayers})`;
    } else {
      badge.className = 'px-badge px-badge-sky';
      badge.textContent = multiplayer.colyseusOnline ? 'SERVIDOR 10v10 ACTIVO' : 'MODO NUBE + LAN LISTO';
      sub.textContent = multiplayer.lanInfo?.suggestedClientUrls?.length ? 'WI-FI / LAN DETECTADO' : 'LAN ULTRA-FLUIDO · HASTA 10v10';
    }
  };

  render();
  return {
    refresh: render,
    updateLiveStatus,
    getHeroCanvas: () => heroCanvas
  };
}
