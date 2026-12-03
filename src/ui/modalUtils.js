import { sound } from '../services/sound.js';

export function attachModalDismiss(modalRoot, closeModal, isLockedFn = null) {
  const onBackdropClick = (e) => {
    if (e.target !== modalRoot) return;
    if (isLockedFn?.()) return;
    sound.uiClick();
    closeModal();
  };

  const onKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    if (modalRoot.classList.contains('hidden')) return;
    if (isLockedFn?.()) return;
    e.preventDefault();
    sound.uiClick();
    closeModal();
  };

  modalRoot.addEventListener('click', onBackdropClick);
  window.addEventListener('keydown', onKeyDown);

  return () => {
    modalRoot.removeEventListener('click', onBackdropClick);
    window.removeEventListener('keydown', onKeyDown);
  };
}

export function parseInviteRoomCode(searchStr = '') {
  if (!searchStr || typeof searchStr !== 'string') return null;
  const query = searchStr.startsWith('?') ? searchStr.slice(1) : searchStr;
  const params = new URLSearchParams(query);
  const raw = params.get('room') || params.get('join') || '';
  const code = raw.trim().toUpperCase();
  return /^[A-HJ-NP-Z2-9]{8}$/.test(code) ? code : null;
}
