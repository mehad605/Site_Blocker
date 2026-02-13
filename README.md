# 🚫 Site & Keyword Blocker + Focus Mode



A premium, lightweight, and cross-browser extension designed to reclaim your focus. Effortlessly block distracting websites and keywords, or use **Focus Mode** to create custom productivity environments.

---

## ✨ Key Features

### 🛡️ Robust Blocking
- **Domain Blocking**: Block entire websites with a single click from the popup.
- **Keyword Filtering**: Prevent searches for specific terms across all major search engines.
- **Strict Mode**: Once a site is blocked, it stays blocked unless you have the password.

### 🎯 Focus Mode & Profiles
- **Multiple Profiles**: Create different setups for "Deep Work", "Social Break", or "Study Mode".
- **Whitelist (Allow Only)**: Block everything *except* the sites you need for work.
- **Blacklist (Block Distractions)**: Focus on work by blocking specific time-wasters.
- **Session Timer**: Set durations for your focus sessions with a countdown timer.
- **Flexible Extensions**: Add more time to your current focus session with the "Add Time" feature.

### 🔒 Security & Privacy
- **Password Protection**: Prevent "impulse unblocking" by requiring a password to modify settings.
- **Local First**: Your data never leaves your browser. No accounts, no tracking, no external servers.
- **Clean UI**: A modern, responsive interface that feels like a native part of your browser.

### ⚙️ Management
- **One-Click Quick Block**: Instant blocking of the current tab's domain.
- **Import/Export**: Easy JSON-based backup and restore of all your blocking rules and profiles.

---

## 🚀 Installation

### 🌐 Chrome / Edge / Brave (Chromium)
1. Download or clone this repository.
2. Open `chrome://extensions/` in your browser.
3. Toggle **Developer mode** in the top right corner.
4. Click **Load unpacked** and select the root directory (`Site_Blocker`).
5. Pin the extension for quick access!

### 🦊 Firefox / Zen Browser
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on**.
3. Select the `manifest.firefox.json` file.
4. *(Optional)* For permanent use, rename `manifest.firefox.json` to `manifest.json`.

---

## 📖 How to Use

### 1. Quick Blocking
Navigate to any site you want to block, click the extension icon, and hit **"Block This Site"**. The domain is instantly added to your permanent block list.

### 2. Setting Up Focus Profiles
1. Go to **Settings** → **Focus Mode**.
2. Create a **New Profile**.
3. Choose **"Allow Only These"** (Whitelist) for deep work or **"Block These"** for specific distractions.
4. Set a **Default Duration** or leave it at 0 to decide when you start.

### 3. Password Protection
Head to the **Security** tab in Settings to set your master password. This prevents you (or others) from easily removing blocks when your willpower is low!

---

## 🛠️ Technical Overview

### Architecture
- **Manifest V3**: Optimized for the latest browser standards (Chrome/Edge).
- **Service Workers**: Efficient background processing for keyword monitoring.
- **Shadow DOM**: Used for the blocked page UI to prevent site styles from interfering.
- **Vanilla JS**: Zero dependencies, ensuring maximum performance and security.

### Permissions
- `storage`: Securely saves your configuration.
- `declarativeNetRequest`: High-performance network-level blocking (Chrome).
- `webRequest`: Dynamic request filtering for Firefox compatibility.
- `scripting`: Custom UI injection for blocked pages.

---

## 📂 Project Structure

```text
Site_Blocker/
├── src/
│   ├── background/    # Extension service worker logic
│   ├── content/       # Page injection scripts
│   ├── popup/         # Toolbar interface
│   ├── options/       # Full settings dashboard
│   ├── blocked/       # Custom "Restricted Access" page
│   └── utils/         # Cross-browser API polyfills
├── icons/             # Multi-size brand assets
├── manifest.json      # Chromium configuration
└── manifest.firefox   # Firefox-specific configuration
```

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for more information.

---

<p align="center">
  Made with ❤️ for productivity.
</p>
