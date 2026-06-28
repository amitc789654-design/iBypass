/**
 * src/main/trayManager.js — System Tray Icon & Global Keyboard Shortcuts
 */

'use strict';

const { app, Tray, Menu, nativeImage, globalShortcut } = require('electron');
const path = require('path');
const fs   = require('fs');

const { toggleOverlay, getSetupWindow, getOverlayWindow } = require('./windowManager');
const screenService = require('../services/screenService');

/** @type {Tray|null} */
let tray = null;

function createTray() {
  const iconPath = path.join(__dirname, '../../assets/icons/tray.png');
  let icon;

  if (fs.existsSync(iconPath)) {
    icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  } else {
    icon = nativeImage.createEmpty();
  }

  tray = new Tray(icon);
  tray.setToolTip('iBypass — Interview Assistant');
  _updateTrayMenu();
  tray.on('click', toggleOverlay);
}

function _updateTrayMenu() {
  if (!tray) return;

  const menu = Menu.buildFromTemplate([
    { label: 'iBypass', enabled: false },
    { type: 'separator' },
    {
      label: 'Toggle Overlay',
      accelerator: 'CommandOrControl+Shift+H',
      click: toggleOverlay,
    },
    {
      label: 'Capture Screen',
      accelerator: 'CommandOrControl+Shift+S',
      click: async () => {
        const overlay = getOverlayWindow();
        overlay?.webContents.send('ibypass:statusUpdate', 'Capturing screen...');
        try {
          const base64 = await screenService.captureFullScreen();
          overlay?.webContents.send('ibypass:screenshotResult', base64);
        } catch (e) {
          overlay?.webContents.send('ibypass:statusUpdate', 'Screen capture failed');
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Open Setup',
      click: () => {
        const win = getSetupWindow();
        if (win) { win.show(); win.focus(); }
      },
    },
    { type: 'separator' },
    {
      label: 'Quit iBypass',
      click: () => app.quit(),
    },
  ]);

  tray.setContextMenu(menu);
}

function registerShortcuts() {
  const h = globalShortcut.register('CommandOrControl+Shift+H', () => {
    toggleOverlay();
  });
  if (!h) console.warn('[Tray] Could not register Ctrl+Shift+H');

  const s = globalShortcut.register('CommandOrControl+Shift+S', async () => {
    const overlay = getOverlayWindow();
    if (!overlay || overlay.isDestroyed()) return;
    overlay.webContents.send('ibypass:statusUpdate', 'Capturing screen...');
    try {
      const base64 = await screenService.captureFullScreen();
      overlay.webContents.send('ibypass:screenshotResult', base64);
    } catch (e) {
      overlay.webContents.send('ibypass:statusUpdate', 'Capture failed: ' + e.message);
    }
  });
  if (!s) console.warn('[Tray] Could not register Ctrl+Shift+S');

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
