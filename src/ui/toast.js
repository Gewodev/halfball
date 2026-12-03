export function showToast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const item = document.createElement('div');
  item.className = `toast-item ${type === 'error' ? 'error' : ''}`;
  item.textContent = message;
  root.appendChild(item);
  setTimeout(() => {
    item.remove();
  }, 3400);
}
