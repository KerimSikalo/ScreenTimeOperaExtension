(function () {
  const ACTIVITY_EVENTS = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'];
  const CHECK_INTERVAL_MS = 2000;

  // file:// pages have no hostname, so group them all under one label.
  const hostname = location.hostname ||
    (location.protocol === 'file:' ? 'Local files' : location.protocol.replace(':', ''));

  let idleThreshold = 60;
  let lastActivity = Date.now();
  let pingInterval = null;
  let checkInterval = null;

  function contextAlive() {
    return !!(chrome.runtime && chrome.runtime.id);
  }

  // The extension was reloaded or removed: stop everything for good.
  function shutdown() {
    stopPinging();
    clearInterval(checkInterval);
    ACTIVITY_EVENTS.forEach(evt => window.removeEventListener(evt, onActivity));
    document.removeEventListener('visibilitychange', onReturn);
    window.removeEventListener('focus', onReturn);
    window.removeEventListener('blur', evaluate);
  }

  function safeSendMessage(msg) {
    if (!contextAlive()) return shutdown();
    try {
      chrome.runtime.sendMessage(msg, () => {
        const err = chrome.runtime.lastError;
        if (err && !(err.message || '').includes('Extension context invalidated')) {
          console.warn('Message error:', err.message);
        }
      });
    } catch (e) {
      if (String(e).includes('Extension context invalidated')) shutdown();
      else console.error('sendMessage failed:', e);
    }
  }

  function startPinging() {
    if (pingInterval) return;
    safeSendMessage({ type: 'ping', hostname });
    pingInterval = setInterval(() => safeSendMessage({ type: 'ping', hostname }), 1000);
  }

  function stopPinging() {
    if (!pingInterval) return;
    clearInterval(pingInterval);
    pingInterval = null;
  }

  function pageInForeground() {
    return document.visibilityState === 'visible' && document.hasFocus();
  }

  // Audible video/audio counts as activity (watching without touching the mouse).
  function isMediaPlaying() {
    return Array.from(document.querySelectorAll('video, audio')).some(m =>
      !m.paused && !m.ended && !m.muted && m.volume > 0 && m.readyState > 2
    );
  }

  function evaluate() {
    const idleSeconds = (Date.now() - lastActivity) / 1000;
    if (pageInForeground() && idleSeconds < idleThreshold) startPinging();
    else stopPinging();
  }

  function onActivity() {
    lastActivity = Date.now();
    evaluate();
  }

  function periodicCheck() {
    if (!contextAlive()) return shutdown();
    if (pageInForeground() && isMediaPlaying()) lastActivity = Date.now();
    evaluate();
  }

  function applySettings(settings) {
    // Clamp to the range allowed in Settings (10 s – 60 min), in case an older value is stored.
    if (settings && settings.idleThresholdSeconds) {
      idleThreshold = Math.min(3600, Math.max(10, settings.idleThresholdSeconds));
    }
  }

  function loadSettings() {
    if (!contextAlive()) return;
    chrome.storage.local.get(['settings'], res => {
      applySettings(res.settings);
      evaluate();
    });
  }

  // Re-read settings when the user comes back to this tab, so a new idle threshold
  // applies without a reload. (Deliberately no storage.onChanged listener: today's
  // data is written every second, which would wake every open tab every second.)
  function onReturn() {
    if (pageInForeground()) loadSettings();
    evaluate();
  }

  loadSettings();
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('focus', onReturn);
  window.addEventListener('blur', evaluate);
  ACTIVITY_EVENTS.forEach(evt => window.addEventListener(evt, onActivity, { passive: true }));

  checkInterval = setInterval(periodicCheck, CHECK_INTERVAL_MS);
  evaluate();
})();
