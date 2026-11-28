// popup.js
const DAYS_SHOWN = 7;
const SITES_COLLAPSED = 10; // rows shown before "Show all"

let days = [];                   // last 7 days, oldest first: [{ key, date, data: { total, bySite } }]
let prevDays = [];               // the 7 days before those (for the trend)
let selectedKey = localDayKey(); // day shown in the totals and site list
let selectedSite = null;         // hostname in the detail view, or null for the main view
let showAll = false;

// ---- Formatting ------------------------------------------------------------

function fmtSeconds(s) {
  s = Math.round(s || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function fmtPercent(fraction) {
  const pct = fraction * 100;
  return pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`;
}

// Oldest first, today last. `offset` shifts the whole window back.
function lastNDays(n, offset = 0) {
  const now = new Date();
  const out = [];
  for (let i = n - 1 + offset; i >= offset; i--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    out.push({ key: localDayKey(date), date });
  }
  return out;
}

function dayName(day, style) {
  const today = localDayKey();
  const yesterday = localDayKey(new Date(Date.now() - 86400000));
  if (style === 'short') return day.key === today ? 'Today' : day.date.toLocaleDateString('en-GB', { weekday: 'short' });
  if (day.key === today) return 'today';
  if (day.key === yesterday) return 'yesterday';
  return day.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}

function sum(values) {
  return values.reduce((a, b) => a + b, 0);
}

// "↑ 20% vs previous 7 days" - empty when there's too little history to compare.
function trendText(current, previous) {
  if (previous < 60) return '';
  const change = Math.round(((current - previous) / previous) * 100);
  if (change === 0) return 'Same as previous 7 days';
  return `${change > 0 ? '↑' : '↓'} ${Math.abs(change)}% vs previous 7 days`;
}

function siteSeconds(day, host) {
  return (day.data.bySite && day.data.bySite[host]) || 0;
}

// ---- Favicons --------------------------------------------------------------

// Only real hostnames have a favicon (not e.g. "Local files").
function hasFavicon(host) {
  return host.includes('.') || host === 'localhost';
}

// The icon comes from the browser's own favicon cache - nothing leaves the browser.
function faviconUrl(host) {
  const url = new URL(chrome.runtime.getURL('/_favicon/'));
  url.searchParams.set('pageUrl', `https://${host}`);
  url.searchParams.set('size', '32');
  return url.toString();
}

function letterIcon(host) {
  const el = document.createElement('span');
  el.className = 'favicon letter';
  el.textContent = host.replace(/^www\./, '').charAt(0);
  return el;
}

function siteIcon(host) {
  if (!hasFavicon(host)) return letterIcon(host);
  const img = document.createElement('img');
  img.className = 'favicon';
  img.alt = '';
  img.src = faviconUrl(host);
  img.onerror = () => img.replaceWith(letterIcon(host)); // e.g. favicon permission unsupported
  return img;
}

// ---- 7-day bar chart -------------------------------------------------------

// Builds the bars once; update() only changes them, so live refreshes
// don't break hover/focus. Clicking a bar calls onSelect(dayKey).
function createWeekChart(container, onSelect) {
  const tooltip = document.createElement('div');
  tooltip.className = 'week-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  container.appendChild(tooltip);

  const cols = [];
  let entries = []; // [{ day, value }]
  let hovered = -1;

  function showTooltip() {
    const { day, value } = entries[hovered];
    const { btn } = cols[hovered];
    const label = day.key === localDayKey()
      ? 'Today'
      : day.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    tooltip.textContent = `${label} · ${fmtSeconds(value)}`;
    // Center above the bar, but keep it inside the card.
    const center = btn.offsetLeft + btn.offsetWidth / 2;
    const half = tooltip.offsetWidth / 2;
    tooltip.style.left = `${Math.min(container.clientWidth - half, Math.max(half, center))}px`;
    tooltip.classList.add('show');
  }

  for (let i = 0; i < DAYS_SHOWN; i++) {
    const btn = document.createElement('button');
    btn.className = 'day';
    const area = document.createElement('div');
    area.className = 'bar-area';
    const bar = document.createElement('div');
    bar.className = 'bar';
    area.appendChild(bar);
    const label = document.createElement('span');
    label.className = 'day-label';
    btn.append(area, label);

    btn.addEventListener('click', () => onSelect(entries[i].day.key));
    const show = () => { hovered = i; showTooltip(); };
    const hide = () => { hovered = -1; tooltip.classList.remove('show'); };
    btn.addEventListener('mouseenter', show);
    btn.addEventListener('focus', show);
    btn.addEventListener('mouseleave', hide);
    btn.addEventListener('blur', hide);

    container.appendChild(btn);
    cols.push({ btn, bar, label });
  }

  return {
    update(newEntries, activeKey) {
      entries = newEntries;
      const max = Math.max(...entries.map(e => e.value), 1);
      entries.forEach(({ day, value }, i) => {
        const { btn, bar, label } = cols[i];
        btn.setAttribute('aria-pressed', String(day.key === activeKey));
        btn.setAttribute('aria-label', `${dayName(day)}: ${fmtSeconds(value)}`);
        bar.classList.toggle('empty', !value);
        // Small days still get a visible sliver.
        bar.style.height = value ? `${Math.max(4, (value / max) * 100)}%` : '0';
        label.textContent = dayName(day, 'short');
      });
      if (hovered >= 0) showTooltip();
    }
  };
}

function selectDay(key) {
  selectedKey = key;
  showAll = false;
  render();
}

const mainChart = createWeekChart(document.getElementById('week'), selectDay);
const siteChart = createWeekChart(document.getElementById('siteWeek'), selectDay);

// ---- Main view -------------------------------------------------------------

function siteRow(host, secs, dayTotal) {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.className = 'site-row';
  btn.title = `${host} - show last 7 days`;

  const name = document.createElement('span');
  name.className = 'site-name';
  name.textContent = host;
  const share = dayTotal ? secs / dayTotal : 0;
  const pct = document.createElement('span');
  pct.className = 'site-pct';
  pct.textContent = fmtPercent(share);
  const time = document.createElement('span');
  time.className = 'site-time';
  time.textContent = fmtSeconds(secs);
  const bar = document.createElement('span');
  bar.className = 'share';
  bar.style.width = `${share * 100}%`;

  btn.append(siteIcon(host), name, pct, time, bar);
  btn.addEventListener('click', () => openSite(host));
  li.appendChild(btn);
  return li;
}

function renderMain() {
  const day = days.find(d => d.key === selectedKey);
  const isToday = day.key === localDayKey();

  document.getElementById('total').textContent = fmtSeconds(day.data.total);
  document.getElementById('dayLabel').textContent = `Active time ${dayName(day)}`;
  mainChart.update(days.map(d => ({ day: d, value: d.data.total })), selectedKey);

  const weekTotal = sum(days.map(d => d.data.total));
  document.getElementById('weekSummary').innerHTML =
    `Last 7 days: <strong>${fmtSeconds(weekTotal)}</strong> · ` +
    `Avg <strong>${fmtSeconds(weekTotal / DAYS_SHOWN)}</strong>/day`;
  document.getElementById('weekTrend').textContent =
    trendText(weekTotal, sum(prevDays.map(d => d.data.total)));

  document.getElementById('sitesTitle').textContent = isToday ? 'By Website' : `By Website · ${dayName(day)}`;
  const sitesEl = document.getElementById('sites');
  const showAllBtn = document.getElementById('showAllBtn');
  sitesEl.innerHTML = '';

  const entries = Object.entries(day.data.bySite || {}).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = 'No data yet';
    sitesEl.appendChild(empty);
    showAllBtn.hidden = true;
    return;
  }

  const visible = showAll ? entries : entries.slice(0, SITES_COLLAPSED);
  for (const [host, secs] of visible) sitesEl.appendChild(siteRow(host, secs, day.data.total));

  showAllBtn.hidden = entries.length <= SITES_COLLAPSED;
  showAllBtn.textContent = showAll ? 'Show less' : `Show all ${entries.length} sites`;
}

document.getElementById('showAllBtn').addEventListener('click', () => {
  showAll = !showAll;
  renderMain();
});

// ---- Site detail view ------------------------------------------------------

function renderSite() {
  const host = selectedSite;
  const day = days.find(d => d.key === selectedKey);

  document.getElementById('siteTitle').textContent = host;
  document.getElementById('siteTitle').title = host;
  const iconSlot = document.getElementById('siteIcon');
  if (iconSlot.dataset.host !== host) {
    iconSlot.replaceChildren(siteIcon(host));
    iconSlot.dataset.host = host;
  }

  document.getElementById('siteTotal').textContent = fmtSeconds(siteSeconds(day, host));
  document.getElementById('siteDayLabel').textContent = `Time on this site ${dayName(day)}`;
  siteChart.update(days.map(d => ({ day: d, value: siteSeconds(d, host) })), selectedKey);

  const weekTotal = sum(days.map(d => siteSeconds(d, host)));
  const weekAll = sum(days.map(d => d.data.total));
  document.getElementById('siteSummary').innerHTML =
    `Last 7 days: <strong>${fmtSeconds(weekTotal)}</strong> · ` +
    `Avg <strong>${fmtSeconds(weekTotal / DAYS_SHOWN)}</strong>/day · ` +
    `<strong>${fmtPercent(weekAll ? weekTotal / weekAll : 0)}</strong> of all`;
  document.getElementById('siteTrend').textContent =
    trendText(weekTotal, sum(prevDays.map(d => siteSeconds(d, host))));
}

function openSite(host) {
  selectedSite = host;
  render();
  document.getElementById('backBtn').focus();
}

function closeSite() {
  selectedSite = null;
  render();
}

document.getElementById('backBtn').addEventListener('click', closeSite);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && selectedSite) {
    e.preventDefault(); // don't close the popup, just go back
    closeSite();
  }
});

// ---- Loading ---------------------------------------------------------------

function render() {
  document.getElementById('mainView').hidden = !!selectedSite;
  document.getElementById('siteView').hidden = !selectedSite;
  if (selectedSite) renderSite();
  else renderMain();
}

function loadData() {
  const shown = lastNDays(DAYS_SHOWN);
  const previous = lastNDays(DAYS_SHOWN, DAYS_SHOWN);
  const keys = [...previous, ...shown].map(d => DAY_PREFIX + d.key);
  chrome.storage.local.get(keys, res => {
    const withData = d => ({ ...d, data: res[DAY_PREFIX + d.key] || { total: 0, bySite: {} } });
    days = shown.map(withData);
    prevDays = previous.map(withData);
    if (!days.some(d => d.key === selectedKey)) selectedKey = days[days.length - 1].key;
    render();
  });
}

document.getElementById('resetBtn').addEventListener('click', () => {
  // Reset goes through the background worker so it can't race with incoming pings.
  chrome.runtime.sendMessage({ type: 'resetToday' }, loadData);
});

// Keep the numbers live while the popup is open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && Object.keys(changes).some(k => k.startsWith(DAY_PREFIX))) loadData();
});

loadData();
