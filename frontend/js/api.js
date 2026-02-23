/**
 * API client for Penguin Jump backend
 */
const API = (() => {
  const BASE = 'http://localhost:3001/api';

  async function request(method, path, body) {
    try {
      const opts = { method, headers: { 'Content-Type': 'application/json' } };
      if (body) opts.body = JSON.stringify(body);
      const res = await fetch(BASE + path, opts);
      return await res.json();
    } catch {
      return null;
    }
  }

  return {
    getSettings: () => request('GET', '/settings'),
    saveSettings: (s) => request('POST', '/settings', s),
    resetSettings: () => request('DELETE', '/settings'),
    getScores: () => request('GET', '/scores'),
    saveScore: (score, level, playerName) => request('POST', '/scores', { score, level, playerName }),
    getLevels: () => request('GET', '/levels'),
  };
})();

/**
 * Announce to screen readers
 */
function announce(msg) {
  const el = document.getElementById('aria-live');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => { el.textContent = msg; }, 50);
}
