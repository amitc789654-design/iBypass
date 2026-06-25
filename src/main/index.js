/**
 * src/main/index.js
 * ─────────────────────────────────────────────────────────────────────────────
 * iBypass — Electron Main Process Entry Point
 *
 * Responsibilities:
 *   - Bootstrap the app (app.whenReady)
 *   - Wire up window manager, tray, IPC handlers
 *   - Hand
 le app lifecycle (quit, activate, will-quit)
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

const { app } = require('electron');
const path    = require('path');

// Load .env before anything else
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const { initStore }       = require('./store');
const { createSetupWindow, getSetupWindow } = require('./windowManager');
const { registerIpcHandlers } = require('./ipcHandlers');
const { createTray, registerShortcuts, unregisterShortcuts } = require('./trayManager');

// ─── Single Instance Lock ─────────────────────────────────────────────────────
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', () => {
  const win = getSetupWindow();
  if (win) { win.show(); win.focus(); }
});

// ─── App Bootstrap ────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  // 1. Initialize encrypted config store
  initStore();

  // 2. Register all IPC handlers BEFORE creating windows
  registerIpcHandlers();

  // 3. Create the setup/launcher window
  createSetupWindow();

  // 4. System tray + global shortcuts
  createTray();
  registerShortcuts();
});

// ─── Lifecycle ────────────────────────────────────────────────────────────────
app.on('window-all-closed', () => {
  // On macOS keep app alive in tray when all windows closed
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  // macOS: re-open window if dock icon clicked with no windows
  const win = getSetupWindow();
  if (win) { win.show(); } else { createSetupWindow(); }
});

app.on('will-quit', () => {
  unregisterShortcuts();
});

// ─── Unhandled Errors ─────────────────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('[iBypass] Uncaught Exception:', err);
});
