// common.js - helpers shared by the service worker and the popup

// Each day is stored under its own key, e.g. "day_2026-11-28".
const DAY_PREFIX = 'day_';

// YYYY-MM-DD in the user's local time zone (toISOString() would give UTC).
function localDayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayStorageKey() {
  return DAY_PREFIX + localDayKey();
}
