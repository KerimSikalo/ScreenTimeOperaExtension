# Screen Time Tracker for Opera

A lightweight browser extension that tracks your active browsing time across different websites. Get insights into your web habits with automatic idle detection and local data storage.

![Version](https://img.shields.io/badge/version-0.3.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Chrome Extension](https://img.shields.io/badge/Opera-Extension-red)

## Available on Opera Add-ons

You can install the extension directly from the official Opera Add-ons store:

👉 **Download from Opera Add-ons:**
[https://addons.opera.com/en/extensions/details/screen-time-tracker-2/](https://addons.opera.com/en/extensions/details/screen-time-tracker-2/)

## Features

* **Real-time Tracking** – Monitors active time on each website with per-second precision
* **Smart Idle Detection** – Automatically pauses tracking when you're inactive (customizable threshold)
* **100% Local Storage** – All data stays on your device using browser storage APIs—no servers, no external tracking
* **Daily Statistics** – View total browsing time and breakdown by website, with site icons
* **Weekly Overview** – Bar chart of the last 7 days; click any day to see its breakdown
* **Toolbar Badge** – Today's total (e.g. "45m", "1.5h") shown right on the extension icon
* **Customizable Settings** – Adjust idle detection sensitivity to fit your workflow
* **Dark Mode** – Light, Dark, or Auto (follows your system theme), selectable in Settings
* **Minimal Footprint** – Lightweight background service worker that runs efficiently in the background

## How It Works

1. **Activity Monitoring** – The extension detects mouse movement, keyboard input, page focus, and scrolling
2. **Time Tracking** – When active, it records 1 second per ping from each website's content script
3. **Idle Detection** – If no activity is detected for the threshold duration (default: 60 seconds), tracking pauses
4. **Data Storage** – All statistics are stored locally in your browser storage, organized by date
5. **Auto-cleanup** – Old data beyond 60 days is automatically pruned to save storage space

## Installation (Developer Mode)

### For Opera Browser

1. Clone or download this repository:

   ```bash
   git clone https://github.com/KerimSikalo/ScreenTimeOperaExtension.git
   ```

2. Open Opera and navigate to extensions:

   * Type `opera://extensions` in the address bar or go to Menu → Extensions → Manage Extensions

3. Enable **Developer Mode** (toggle in the top right corner)

4. Click **Load unpacked** and select the project folder

5. The extension will appear in your Opera toolbar—click it to view your screen time

### For Chrome-based Browsers

The same process works for Chromium-based browsers:

* Chrome: `chrome://extensions`
* Edge: `edge://extensions`
* Brave: `brave://extensions`

## Usage

### Popup View

Click the extension icon to see:

* **Total active time today** displayed prominently
* **Last 7 days chart** – hover a bar for its total, click it to view that day, plus the trend vs the previous 7 days
* **List of websites** with their icons, share of the day (% and bar), ranked by time spent – top 10, with **Show all** for the rest
* **Site details** – click a website to see its own 7-day chart, average, share of all browsing, and trend
* **Reset button** to clear today's data
* **Settings link** to customize behavior

### Settings

Access extension options to configure:

* **Idle Threshold** – How long before the extension considers you inactive, in seconds or minutes

  * Range: 10 seconds – 60 minutes
  * Default: 60 seconds
  * Adjust based on your browsing habits

* **Theme** – Auto (follows system), Light, or Dark
* **Show time on toolbar icon** – Turn the badge with today's total on or off

## Project Structure

```
ScreenTimeOperaExtension/
├── manifest.json          # Extension configuration
├── common.js              # Shared helpers (local date keys)
├── theme.css              # Light/dark color tokens
├── theme.js               # Applies the theme chosen in Settings
├── background.js          # Service worker (tracks and aggregates data)
├── content_script.js      # Page-level script (monitors activity)
├── popup.html            # Extension popup interface
├── popup.js              # Popup logic and data display
├── options.html          # Settings page
├── options.js            # Settings logic
├── icons/                # Extension icons (16px, 48px, 128px)
├── LICENSE               # MIT License
├── PRIVACY_POLICY.md     # Privacy information
└── README.md             # This file
```

## Architecture

### Background Service Worker (background.js)

* Receives "ping" messages from active content scripts
* Aggregates time per hostname and per day
* Manages local storage with one key per (local-time) day: `{ "day_YYYY-MM-DD": { total: seconds, bySite: { hostname: seconds } } }`
* Serializes all writes through a queue so concurrent pings never overwrite each other
* Auto-prunes data older than 60 days

### Content Script (content_script.js)

* Injected into every page
* Monitors user activity (mouse, keyboard, focus, scroll)
* Sends 1-second pings to the background service when active
* Gracefully handles extension context invalidation

### Popup (popup.html & popup.js)

* Displays today's statistics
* Shows top 20 websites by time
* Provides quick access to reset and settings

## Privacy & Security

Your data is yours alone:

* Zero external servers or API calls
* No analytics or tracking by third parties
* Data stored exclusively in Chrome/Opera local storage
* Full source code transparency

See PRIVACY_POLICY.md for details.

## Permissions

The extension requests these permissions:

* `storage` – To save and retrieve browsing statistics
* `alarms` – To schedule periodic data cleanup and reset the badge at midnight
* `favicon` – To show website icons from the browser's own favicon cache (no network requests)
* `<all_urls>` (host permission) – To run the activity-tracking content script on any website

All permissions are used only for local tracking and data management.

## Performance

* **Lightweight** – Uses a service worker instead of a persistent background page
* **Efficient pinging** – One message per second per active tab
* **Smart idle detection** – Stops pinging automatically during inactivity
* **Automatic cleanup** – Removes old data to prevent storage bloat
* **Error handling** – Gracefully handles extension reloads and edge cases

## Roadmap & Future Features

Potential enhancements for future versions:

* Monthly statistics
* Customizable time goals and alerts
* Data export (CSV/JSON)
* Notifications for excessive usage
* Sync across devices (with privacy controls)

## Troubleshooting

### Extension stops tracking

* Ensure the extension is enabled in `opera://extensions`
* Check if the tab has focus (extension pauses when tab is in background)
* Verify idle threshold isn't too low in Settings

### Data not showing

* Refresh the popup (close and reopen)
* Check browser console for errors (F12 → Console)
* Verify local storage isn't disabled in browser settings

### High memory usage

* This is rare with a service worker, but check for background tab issues
* Try resetting today's data from the popup

## Contributing

Found a bug or have a feature request? Please open an issue:
[https://github.com/KerimSikalo/ScreenTimeOperaExtension/issues](https://github.com/KerimSikalo/ScreenTimeOperaExtension/issues)

## License

This project is licensed under the MIT License—see LICENSE for details.

## Author

Created by Kerim Šikalo

---

Disclaimer: This extension tracks time spent on websites for personal awareness only. Use responsibly and be aware of your digital habits. The creator is not responsible for how this data is used by the end user.
