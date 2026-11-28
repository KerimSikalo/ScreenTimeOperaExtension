const idleInput = document.getElementById('idle');
const unitRadios = document.querySelectorAll('input[name="idleUnit"]');
const idleHint = document.getElementById('idleHint');
const statusDiv = document.getElementById('status');
const themeRadios = document.querySelectorAll('input[name="theme"]');
const showBadgeInput = document.getElementById('showBadge');

// Allowed idle threshold range, in seconds.
const IDLE_MIN = 10;
const IDLE_MAX = 60 * 60;
const IDLE_DEFAULT = 60;

let savedTheme = 'auto';

// Seconds per selected unit: 1 (sec) or 60 (min).
function getUnit() {
  const checked = document.querySelector('input[name="idleUnit"]:checked');
  return checked ? Number(checked.value) : 1;
}

function setUnit(unit) {
  document.getElementById(unit === 60 ? 'unit-min' : 'unit-sec').checked = true;
}

// "90" -> "1 min 30 s", "3600" -> "60 min"
function fmtDuration(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  if (m && s) return `${m} min ${s} s`;
  if (m) return `${m} min`;
  return `${s} s`;
}

// Returns the threshold in seconds, or null if the input is empty/invalid/out of range.
function readIdleSeconds() {
  const n = Number(idleInput.value);
  if (idleInput.value.trim() === '' || !Number.isInteger(n)) return null;
  const seconds = n * getUnit();
  return seconds >= IDLE_MIN && seconds <= IDLE_MAX ? seconds : null;
}

function updateIdleHint() {
  const seconds = readIdleSeconds();
  const invalid = seconds === null;
  idleInput.classList.toggle('invalid', invalid);
  idleHint.classList.toggle('invalid', invalid);
  idleHint.textContent = invalid
    ? `Enter a whole number between ${fmtDuration(IDLE_MIN)} and ${fmtDuration(IDLE_MAX)}.`
    : `Tracking pauses after ${fmtDuration(seconds)} of inactivity.`;
}

// Show whole minutes as minutes, anything else as seconds.
function showIdleSeconds(seconds) {
  seconds = Math.min(IDLE_MAX, Math.max(IDLE_MIN, Math.round(seconds) || IDLE_DEFAULT));
  if (seconds >= 60 && seconds % 60 === 0) {
    setUnit(60);
    idleInput.value = seconds / 60;
  } else {
    setUnit(1);
    idleInput.value = seconds;
  }
  updateIdleHint();
}

function selectedTheme() {
  const checked = document.querySelector('input[name="theme"]:checked');
  return checked ? checked.value : 'auto';
}

document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get(['settings'], res => {
    const settings = Object.assign({ idleThresholdSeconds: IDLE_DEFAULT, theme: 'auto', showBadge: true }, res.settings);
    showIdleSeconds(settings.idleThresholdSeconds);
    showBadgeInput.checked = settings.showBadge !== false;
    savedTheme = settings.theme;
    const radio = document.getElementById(`theme-${savedTheme}`) || document.getElementById('theme-auto');
    radio.checked = true;
  });
});

idleInput.addEventListener('input', updateIdleHint);
unitRadios.forEach(r => r.addEventListener('change', updateIdleHint));

// Preview the theme right away; it's stored when "Save Settings" is clicked.
themeRadios.forEach(r => r.addEventListener('change', () => applyTheme(selectedTheme())));

// Leaving without saving: put the saved theme back so the preview doesn't stick.
window.addEventListener('pagehide', () => {
  try { localStorage.setItem(THEME_CACHE_KEY, savedTheme); } catch (e) {}
});

let statusTimer = null;
function showStatus(message, type = 'success') {
  statusDiv.textContent = message;
  statusDiv.className = `status ${type} show`;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => statusDiv.classList.remove('show'), 3000);
}

document.getElementById('save').addEventListener('click', () => {
  const idleSeconds = readIdleSeconds();
  if (idleSeconds === null) {
    showStatus(`Idle threshold must be between ${fmtDuration(IDLE_MIN)} and ${fmtDuration(IDLE_MAX)}.`, 'error');
    idleInput.focus();
    return;
  }
  const theme = selectedTheme();
  chrome.storage.local.get(['settings'], res => {
    const settings = Object.assign({}, res.settings, {
      idleThresholdSeconds: idleSeconds,
      theme,
      showBadge: showBadgeInput.checked
    });
    chrome.storage.local.set({ settings }, () => {
      savedTheme = theme;
      showIdleSeconds(idleSeconds);
      showStatus('✓ Settings saved successfully!', 'success');
    });
  });
});
