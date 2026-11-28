// theme.js - applies the theme chosen in Settings ('auto' | 'light' | 'dark').
// Loaded in <head> so the right colors are there before the page paints.

const THEME_CACHE_KEY = 'theme';

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
  else root.removeAttribute('data-theme'); // auto: follow the system
}

// chrome.storage is async, so first apply the last known theme from
// localStorage (sync) to avoid a flash of the wrong colors.
try { applyTheme(localStorage.getItem(THEME_CACHE_KEY)); } catch (e) {}

function syncTheme(theme) {
  applyTheme(theme);
  try { localStorage.setItem(THEME_CACHE_KEY, theme || 'auto'); } catch (e) {}
}

chrome.storage.local.get(['settings'], res => syncTheme(res.settings && res.settings.theme));

// Switch live when the theme is changed while the page is open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) {
    syncTheme(changes.settings.newValue && changes.settings.newValue.theme);
  }
});
