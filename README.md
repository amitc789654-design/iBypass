# iBypass — AI-Powered Stealth Interview Assistant

Real-time AI interview coaching powered by Google Gemini. Runs as a transparent, always-on-top overlay that is **excluded from screen sharing** — invisible to interviewers.

---

## Features

- 🎤 **Real-time speech recognition** — auto-transcribes interviewer questions
- 🧠 **Gemini AI answers** — streaming, structured responses in < 2s
- 🖥️ **Screen OCR** — captures coding problems from shared screens
- 📄 **Resume context** — personalizes all answers with your background
- 🕵️ **Stealth overlay** — excluded from screen capture via `setContentProtection`
- 💻 **Coding support** — approach + complexity + clean code
- ⭐ **STAR behavioral answers** — auto-formatted
- 🏗️ **System design guidance** — structured walkthrough

---

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env and add your GEMINI_API_KEY
```

Get a free Gemini API key at: https://makersuite.google.com/app/apikey

### 3. Run in development

```bash
npm run dev
```

### 4. Build for production

```bash
# Windows
npm run build:win

# macOS
npm run build:mac

# Linux
npm run build:linux
```

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+H` | Toggle overlay visibility |
| `Ctrl+Shift+S` | Capture screen + OCR |
| `Ctrl+Shift+A` | Ask AI with current question |

---

## Project Structure

```
src/
├── main/
│   ├── index.js          # Main process entry point
│   ├── windowManager.js  # BrowserWindow creation & management
│   ├── ipcHandlers.js    # All IPC event handlers
│   ├── trayManager.js    # System tray & global shortcuts
│   └── store.js          # Encrypted local config store
├── preload/
│   └── preload.js        # Context bridge (renderer ↔ main)
├── renderer/
│   ├── setup/            # Launch / API key setup window
│   └── overlay/          # Stealth floating AI panel
└── services/
    ├── geminiService.js  # Gemini API + prompt engine
    ├── audioService.js   # Mic capture + Web Speech API bridge
    ├── screenService.js  # Screenshot + Tesseract OCR
    └── resumeService.js  # PDF/text resume parser
```

---

## Security Notes

- API key stored locally using encrypted `electron-store`
- `setContentProtection(true)` prevents overlay from appearing in screen recordings
- No external logging, no cloud storage, no telemetry
