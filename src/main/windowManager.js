/**
 * src/main/windowManager.js — BrowserWindow lifecycle & persistence
 */

'use strict';

const { BrowserWindow, screen } = require('electron');
const path = require('path');
const { getStore } = require('./store');

/** @type {BrowserWindow|null} */
let setupWindow = null;
/** @type {BrowserWindow|null} */
let overlayWindow = null;
/** @type {BrowserWindow[]} */
let creditWindows = [];

const PRELOAD = path.join(__dirname, '../preload/preload.js');

function _iconPath() {
  const base = path.join(__dirname, '../../assets/icons');
  if (process.platform === 'win32') return path.join(base, 'icon.ico');
  if (process.platform === 'darwin') return path.join(base, 'icon.icns');
  return path.join(base, 'icon.png');
}

function _applyBounds(win, boundsKey) {
  const store = getStore();
  const saved = store.get(boundsKey, {});
  const { width = 720, height = 820, x, y } = saved;

  if (x != null && y != null) {
    win.setBounds({ x, y, width, height });
  } else {
    win.setSize(width, height);
    win.center();
  }
}

function _persistBounds(win, boundsKey) {
  if (!win || win.isDestroyed()) return;
  const bounds = win.getBounds();
  getStore().set(boundsKey, bounds);
}

function _wirePersistence(win, boundsKey) {
  let saveTimer = null;
  const scheduleSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => _persistBounds(win, boundsKey), 300);
  };
  win.on('move', scheduleSave);
  win.on('resize', scheduleSave);
}

function _baseWebPrefs() {
  return {
    preload: PRELOAD,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    devTools: process.env.NODE_ENV === 'development',
  };
}

// ─── Setup Window ─────────────────────────────────────────────────────────────
function createSetupWindow() {
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.show();
    setupWindow.focus();
    return setupWindow;
  }

  setupWindow = new BrowserWindow({
    minWidth: 560,
    minHeight: 640,
    frame: false,
    transparent: false,
    backgroundColor: '#0a0a0f',
    titleBarStyle: 'hidden',
    webPreferences: _baseWebPrefs(),
    show: false,
  });

  _applyBounds(setupWindow, 'setupBounds');
  _wirePersistence(setupWindow, 'setupBounds');

  setupWindow.loadFile(path.join(__dirname, '../renderer/setup/index.html'));

  setupWindow.once('ready-to-show', () => setupWindow.show());

  setupWindow.on('closed', () => { setupWindow = null; });

  if (process.env.NODE_ENV === 'development') {
    setupWindow.webContents.openDevTools({ mode: 'detach' });
  }

  return setupWindow;
}

// ─── Overlay / Interview Window ───────────────────────────────────────────────
function createOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.show();
    overlayWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    return overlayWindow;
  }

  const store = getStore();
  const alwaysOnTop = store.get('alwaysOnTop', true);
  const opacity = store.get('overlayOpacity', 0.98);

  overlayWindow = new BrowserWindow({
    width: 640,
    height: 56,
    minWidth: 480,
    minHeight: 56,
    maxWidth: 900,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop,
    skipTaskbar: true,
    resizable: true,
    movable: true,
    focusable: true,
    hasShadow: true,
    opacity,
    webPreferences: _baseWebPrefs(),
    show: false,
  });

  const savedBounds = getStore().get('overlayBounds', {});
  if (savedBounds.width && savedBounds.height) {
    _applyBounds(overlayWindow, 'overlayBounds');
  }
  _wirePersistence(overlayWindow, 'overlayBounds');

  if (store.get('pinned', false)) {
    overlayWindow.setMovable(false);
  }

  overlayWindow.loadFile(path.join(__dirname, '../renderer/overlay/index.html'));

  overlayWindow.once('ready-to-show', () => {
    overlayWindow.setSkipTaskbar(true);
    overlayWindow.show();

    if (typeof overlayWindow.setContentProtection === 'function') {
      overlayWindow.setContentProtection(true);
    }

    if (alwaysOnTop) {
      overlayWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    }

    if (typeof overlayWindow.setVisibleOnAllWorkspaces === 'function') {
      overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
  });

  overlayWindow.on('closed', () => { overlayWindow = null; });

  if (process.env.NODE_ENV === 'development') {
    overlayWindow.webContents.openDevTools({ mode: 'detach' });
  }

  return overlayWindow;
}

// ─── Credit Overlays ────────────────────────────────────────────────────────────
function createCreditOverlays() {
  creditWindows.forEach((win) => { if (!win.isDestroyed()) win.close(); });
  creditWindows = [];

  screen.getAllDisplays().forEach((display) => {
    const creditWindow = new BrowserWindow({
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      focusable: false,
      hasShadow: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        devTools: false,
      },
      show: false,
    });

    creditWindow.loadFile(path.join(__dirname, '../renderer/credit/index.html'));

    creditWindow.once('ready-to-show', () => {
      creditWindow.show();
      creditWindow.setIgnoreMouseEvents(true, { forward: true });
      creditWindow.setAlwaysOnTop(true, 'screen-saver', 1);
      if (typeof creditWindow.setContentProtection === 'function') {
        creditWindow.setContentProtection(true);
      }
      if (typeof creditWindow.setVisibleOnAllWorkspaces === 'function') {
        creditWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }
    });

    creditWindows.push(creditWindow);
  });
}

function getSetupWindow() { return setupWindow; }
function getOverlayWindow() { return overlayWindow; }

function toggleOverlay() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (overlayWindow.isVisible()) overlayWindow.hide();
  else {
    overlayWindow.show();
    overlayWindow.setAlwaysOnTop(getStore().get('alwaysOnTop', true), 'screen-saver', 1);
  }
}

function toggleAlwaysOnTop(win) {
  const target = win || overlayWindow || setupWindow;
  if (!target || target.isDestroyed()) return { alwaysOnTop: false };

  const next = !target.isAlwaysOnTop();
  target.setAlwaysOnTop(next, next ? 'screen-saver' : 'normal');
  getStore().set('alwaysOnTop', next);
  return { alwaysOnTop: next };
}

function togglePin(win) {
  const target = win || overlayWindow || setupWindow;
  if (!target || target.isDestroyed()) return { pinned: false };

  const next = !getStore().get('pinned', false);
  target.setMovable(!next);
  getStore().set('pinned', next);
  return { pinned: next };
}

function maximizeWindow(win) {
  const target = win || BrowserWindow.getFocusedWindow();
  if (!target || target.isDestroyed()) return;
  if (target.isMaximized()) target.unmaximize();
  else target.maximize();
}

function getWindowState() {
  const win = overlayWindow && !overlayWindow.isDestroyed()
    ? overlayWindow
    : setupWindow;
  if (!win || win.isDestroyed()) {
    return { alwaysOnTop: getStore().get('alwaysOnTop', true), pinned: getStore().get('pinned', false) };
  }
  return {
    alwaysOnTop: win.isAlwaysOnTop(),
    pinned: getStore().get('pinned', false),
    maximized: win.isMaximized(),
  };
}

module.exports = {
  createSetupWindow,
  createOverlayWindow,
  createCreditOverlays,
  getSetupWindow,
  getOverlayWindow,
  toggleOverlay,
  toggleAlwaysOnTop,
  togglePin,
  maximizeWindow,
  getWindowState,
};
