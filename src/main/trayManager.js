/**
 * src/main/trayManager.js
 * ─────────────────────────────────────────────────────────────────────────────
 * iBypass — System Tray Icon & Global Keyboard Shortcuts
 *
 * Tray gives quick access to overlay toggle and quit even when no windows
 * are visible. Global shortcuts work system-wide regardless of focus.
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

const { app, Tray, Menu, nativeImage, globalShortcut } = require('electron');
const path = require('path');
const fs   = require('fs');

const { toggleOverlay, getSetupWindow, getOverlayWindow } = require('./windowManager');
const screenService = require('../services/screenService');

/** @type {Tray|null} */
let tray = null;

// ─── Tray ─────────────────────────────────────────────────────────────────────
function createTray() {
  const iconPath = path.join(__dirname, '../../assets/icons/tray.png');
  let icon;

  if (fs.existsSync(iconPath)) {
    icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  } else {
    // Fallback: empty icon so the tray still appears
    icon = nativeImage.createEmpty();
  }

  tray = new Tray(icon);
  tray.setToolTip('iBypass — Interview Assistant');

  _updateTrayMenu();

  // Single click toggles overlay
  tray.on('click', toggleOverlay);
}

function _updateTrayMenu() {
  if (!tray) return;

  const menu = Menu.buildFromTemplate([
    {
      label: '⚡ iBypass',
      enabled: false,
    },
    { type: 'separator' },
    {
      label: '🪟 Toggle Overlay',
      accelerator: 'CommandOrControl+Shift+H',
      click: toggleOverlay,
    },
    {
      label: '📷 Capture Screen',
      accelerator: 'CommandOrControl+Shift+S',
      click: async () => {
        const overlay = getOverlayWindow();
        overlay?.webContents.send('ibypass:statusUpdate', 'Capturing screen...');
        try {
          const text = await screenService.captureAndOCR();
          overlay?.webContents.send('ibypass:ocrResult', text);
        } catch (e) {
          overlay?.webContents.send('ibypass:statusUpdate', 'Screen capture failed');
        }
      },
    },
    { type: 'separator' },
    {
      label: '⚙️ Open Setup',
      click: () => {
        const win = getSetupWindow();
        if (win) { win.show(); win.focus(); }
      },
    },
    { type: 'separator' },
    {
      label: '✕ Quit iBypass',
      click: () => app.quit(),
    },
  ]);

  tray.setContextMenu(menu);
}

// ─── Global Shortcuts ─────────────────────────────────────────────────────────
function registerShortcuts() {
  // Ctrl+Shift+H — Toggle overlay visibility
  const h = globalShortcut.register('CommandOrControl+Shift+H', () => {
    toggleOverlay();
  });
  if (!h) console.warn('[Tray] Could not register Ctrl+Shift+H');

  // Ctrl+Shift+S — Screenshot + OCR → auto-fill question box
  const s = globalShortcut.register('CommandOrControl+Shift+S', async () => {
    const overlay = getOverlayWindow();
    if (!overlay || overlay.isDestroyed()) return;
    overlay.webContents.send('ibypass:statusUpdate', 'Capturing screen...');
    try {
      const text = await screenService.captureAndOCR();
      overlay.webContents.send('ibypass:ocrResult', text);
    } catch (e) {
      overlay.webContents.send('ibypass:statusUpdate', 'OCR failed: ' + e.message);
    }
  });
  if (!s) console.warn('[Tray] Could not register Ctrl+Shift+S');

  // Ctrl+Shift+A — Quick Ask (trigger AI with current question text)
  const a = globalShortcut.register('CommandOrControl+Shift+A', () => {
    const overlay = getOverlayWindow();
    overlay?.webContents.send('ibypass:triggerAsk');
  });
  if (!a) console.warn('[Tray] Could not register Ctrl+Shift+A');
}

function unregisterShortcuts() {
  globalShortcut.unregisterAll();
}

module.exports = { createTray, registerShortcuts, unregisterShortcuts };
