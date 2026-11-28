// background.js - service worker
// Aggregates active seconds per day and per hostname,
// and shows today's total on the toolbar icon (badge).

importScripts('common.js');

const DEFAULT_SETTINGS = {
  idleThresholdSeconds: 60, // if idle for >= this, consider user inactive
  theme: 'auto',            // 'auto' (follow system) | 'light' | 'dark'
  showBadge: true           // show today's time on the toolbar icon
};
const KEEP_DAYS = 60;
const PRUNE_ALARM = 'prune';
const MIDNIGHT_ALARM = 'midnight';
const BADGE_COLOR = '#3498db';

// Storage schema:
//   "day_YYYY-MM-DD": { total: seconds, bySite: { hostname: seconds } }
//   settings: { idleThresholdSeconds, theme, showBadge }
// Each day has its own key, so a ping only rewrites today's data.

// All storage writes go through this queue, so concurrent pings
// can't read the same old value and overwrite each other.
let queue = Promise.resolve();
function enqueue(task) {
  const result = queue.then(task);
  queue = result.catch(err => console.error(err));
  return result;
}

// One-time migration from the old schema ({ daily: { "YYYY-MM-DD": ... } }).
async function migrateLegacyStorage() {
  const { daily } = await chrome.storage.local.get('daily');
  if (!daily) return;
  const items = {};
  for (const [day, data] of Object.entries(daily)) items[DAY_PREFIX + day] = data;
  await chrome.storage.local.set(items);
  await chrome.storage.local.remove('daily');
}
enqueue(migrateLegacyStorage); // runs before any other queued write

// ---- Badge -----------------------------------------------------------------

let showBadge = true;
let lastBadgeText = null;

// Fits the badge's ~4 characters: "" (< 1 min), "45m", "1.5h", "12h"
function fmtBadge(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return '';
  if (minutes < 60) return `${minutes}m`;
  const hours = seconds / 3600;
  if (hours >= 10) return `${Math.floor(hours)}h`;
  const rounded = Math.floor(hours * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}h`;
}

// totalSeconds is optional; without it today's total is read from storage.
async function updateBadge(totalSeconds) {
  if (totalSeconds === undefined) {
    const key = todayStorageKey();
    const res = await chrome.storage.local.get(key);
    totalSeconds = res[key] ? res[key].total : 0;
  }
  const text = showBadge ? fmtBadge(totalSeconds) : '';
  if (text === lastBadgeText) return; // only touch the badge when the text changes
  lastBadgeText = text;
  await chrome.action.setBadgeText({ text });
}

async function initBadge() {
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: '#ffffff' });
  const { settings } = await chrome.storage.local.get('settings');
  showBadge = !settings || settings.showBadge !== false;
  lastBadgeText = null;
  await updateBadge();
}
initBadge().catch(console.error);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) {
    const s = changes.settings.newValue;
    showBadge = !s || s.showBadge !== false;
    updateBadge().catch(console.error);
  }
});

// ---- Tracking --------------------------------------------------------------

function addSeconds(hostname, seconds) {
  return enqueue(async () => {
    const key = todayStorageKey();
    const res = await chrome.storage.local.get(key);
    const day = res[key] || { total: 0, bySite: {} };
    day.total += seconds;
    day.bySite[hostname] = (day.bySite[hostname] || 0) + seconds;
    await chrome.storage.local.set({ [key]: day });
    updateBadge(day.total).catch(console.error);
  });
}

function resetToday() {
  return enqueue(async () => {
    await chrome.storage.local.set({ [todayStorageKey()]: { total: 0, bySite: {} } });
    updateBadge(0).catch(console.error);
  });
}

function pruneOldDays() {
  return enqueue(async () => {
    const cutoff = DAY_PREFIX + localDayKey(new Date(Date.now() - KEEP_DAYS * 86400000));
    const all = await chrome.storage.local.get(null);
    const toRemove = Object.keys(all).filter(k => k.startsWith(DAY_PREFIX) && k < cutoff);
    if (toRemove.length) await chrome.storage.local.remove(toRemove);
  });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;

  // Content scripts send { type: 'ping', hostname } once per second while the user is active.
  if (msg.type === 'ping' && msg.hostname) {
    addSeconds(msg.hostname, 1);
    sendResponse({ ok: true });
    return;
  }

  // The popup's reset goes through the same queue as the pings.
  if (msg.type === 'resetToday') {
    resetToday().then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true; // sendResponse is called asynchronously
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  await chrome.storage.local.set({ settings: Object.assign({}, DEFAULT_SETTINGS, settings) });
});

// ---- Alarms ----------------------------------------------------------------

// A few seconds after the next local midnight.
function nextMidnight() {
  const d = new Date();
  d.setHours(24, 0, 5, 0);
  return d.getTime();
}

// Create alarms only if they don't exist yet. Calling create() on every
// service worker start would reset their timers, so they would never fire.
(async () => {
  if (!(await chrome.alarms.get(PRUNE_ALARM))) {
    chrome.alarms.create(PRUNE_ALARM, { delayInMinutes: 1, periodInMinutes: 60 * 24 });
  }
  if (!(await chrome.alarms.get(MIDNIGHT_ALARM))) {
    chrome.alarms.create(MIDNIGHT_ALARM, { when: nextMidnight() });
  }
})();

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === PRUNE_ALARM) pruneOldDays();
  if (alarm.name === MIDNIGHT_ALARM) {
    // New day: reset the badge even if nothing is browsed after midnight.
    updateBadge().catch(console.error);
    chrome.alarms.create(MIDNIGHT_ALARM, { when: nextMidnight() });
  }
});
