# Caffeination ☕✨

**Organize and relax the chaos of work across multiple platforms.**

[![Live App](https://img.shields.io/badge/Live_App-caffeination.cloud.run-d97706?style=for-the-badge&logo=googlecloud&logoColor=white)](https://caffeination.cloud.run)

![Caffeination Café Focus Space](public/og-preview.jpg)

Modern work is scattered across editors, browsers, pull requests, chat threads, and devices. **Caffeination** brings everything back to one calm, Apple HIG-inspired café workspace—combining a serene focus timer, ambient soundscapes, lightweight task & GitHub PR organization, and private cross-device sync so you can breathe, focus, and actually finish what matters.

---

## ✨ Features

### ☕ Calm Café Focus Workspace
- **Distraction-free single screen:** Warm espresso smoked-glass controls over curated café scenes with dynamic time-of-day ambient lighting and an auto-fading HUD while you focus.
- **Responsive across platforms:** Designed for desktop monitors, laptops, tablets, and mobile browsers—with a native iOS app (Live Activities & Dynamic Island) on the roadmap.

### ⏱️ Flexible Pomodoro & Deep-Work Timer
- **Smart presets & custom durations:** Quick-switch between `25m` Focus, `50m` Deep Work, `5m` Short Break, `15m` Long Break, or set any custom duration when signed in.
- **Quiet "ends at" indicator & cycles:** Always know when your block finishes without clock-watching, with gentle Pomodoro cycle dots, optional auto-start, and Screen Wake Lock support.

### 🪟 Branded Floating Mini-Timer (Picture-in-Picture)
- **Stay in flow across apps:** Pop out a Caffeination-styled Document PiP mini-timer that floats above VS Code, Terminal, Figma, or Slack—complete with live countdown, active task pill, play/pause, and `+5m` extend.

### ✅ Focus Queue, Quick Capture & 🐙 GitHub PR Integration
- **Pin what you're working on:** Organize tasks with drag-and-drop reordering, inline `#tag` filtering, time estimates (`15m`–`4h`), and a single-line active focus pill.
- **1-keystroke distraction parking (`Q`):** Catch stray thoughts mid-session (e.g. `Ping Alex about deploy 15m #slack`) without breaking focus.
- **Pull in GitHub Pull Requests:** Connect GitHub via read-only OAuth (`HttpOnly` encrypted session cookies) to pull **Review Requested**, **Assigned**, and **Authored** PRs straight into your focus queue with clickable `PR ↗` links.
- **2 free guest tasks:** Try the full task-to-focus loop immediately without creating an account; sign in free for unlimited tasks and cloud sync.

### ⌘ Spotlight Command Palette (`⌘K` / `Ctrl+K`)
- **Keyboard-first workflow:** Start any duration, pin a task, toggle PiP, switch café scenes, import GitHub PRs, or copy your daily standup in a couple of keystrokes.

### 🎵 Lofi Café Music & 🌧️ Procedural Ambience Mixer
- **Curated lofi playlist:** Built-in background tracks with volume, mute, and subtle song-change toasts.
- **Layerable Web Audio ambience:** Blend **Rain**, **Café Chatter**, **Vinyl Crackle**, and **Fireplace** independently, paired with gentle completion chimes (Bell, Marimba, or Gong).

### 🧋 Brew-a-Drink & 🎟️ Loyalty Punch Card
- **Reward every deep-work block:** Choose a handcrafted drink to brew each session (*Pour Over*, *Espresso*, *Matcha Latte*, *Strawberry Milk*, *Cold Brew*, *Honey Cortado*), collect loyalty card stamps, and complete daily Barista Orders.

### 📊 Focus Analytics & 📝 Daily Standup Export
- **Visual progress:** Track daily focus goals, streaks, a 90-day focus heatmap, session logs, and task estimate accuracy.
- **1-click standup summary:** Copy a clean Markdown standup of completed tasks (with GitHub PR links), focus time, and up-next items ready for Slack or Linear.

### ☁️ Offline-First & Private Cross-Device Sync
- **Works anywhere:** Local IndexedDB (`Dexie`) keeps your workspace fast and offline-ready; signing in with Google privately syncs your tasks, sessions, preferences, and loyalty card across devices via Firestore.
- **Privacy & portability:** Strictly private per-user database rules, opt-out anonymous launch metrics, and full JSON backup export/import + CSV session export.

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` | Start / Pause timer |
| `R` | Reset timer |
| `⌘K` / `Ctrl+K` | Open Spotlight Command Palette |
| `T` | Toggle Tasks & GitHub PRs drawer |
| `Q` | Park a distraction (Quick Capture) |
| `S` | Open Settings |
| `M` | Mute / Unmute music |
| `?` | View all keyboard shortcuts |

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** 20+ (tested on Node 22)
- **npm**

### Local Development
```bash
git clone https://github.com/<owner>/caffeination.git
cd caffeination
npm install
npm start
```
The app runs at `http://localhost:3000`.

### Running Tests & Production Build
```bash
# Unit tests
npm test -- --watchAll=false

# Production build
PUBLIC_URL=/ npm run build

# Serve production build + API routes (/api/metrics, /api/feedback, /api/github/*)
node server.js
```

### Optional: Enabling GitHub PR OAuth
To enable 1-click GitHub PR imports on your own deployment:
1. Create a **GitHub App** with read-only permissions for **Pull requests** and **Metadata**, and callback URL `https://<your-domain>/api/github/callback`.
2. Set the following environment variables on your server / Cloud Run service:
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
   - `APP_ORIGIN` (e.g. `https://caffeination.cloud.run`)
   - `GITHUB_COOKIE_SECRET` *(optional; defaults to a derived key from `GITHUB_CLIENT_SECRET`)*

---

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS, Lucide Icons, `@dnd-kit`
- **Audio & Browser APIs:** Web Audio API, Document Picture-in-Picture API, Screen Wake Lock API, Web Notifications
- **Storage & Sync:** Dexie (IndexedDB), Firebase Auth, Cloud Firestore
- **Server & Hosting:** Zero-dependency Node.js HTTP server (`server.js`) on Google Cloud Run

---

## 📄 License

MIT
