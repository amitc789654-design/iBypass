/**
 * src/main/store.js — Encrypted local config store
 */

'use strict';

/** @type {import('electron-store')|null} */
let _store = null;

function initStore() {
  const Store = require('electron-store');

  _store = new Store({
    name: 'ibypass-config',
    encryptionKey: 'ibypass-local-enc-key-v1-2024',
    clearInvalidConfig: true,
    schema: {
      providers: {
        type: 'object',
        default: {},
      },
      activeProvider: {
        type: 'string',
        default: 'google'
      },
      language: {
        type: 'string',
        default: 'auto',
      },
      resumeData: {
        type: ['object', 'null'],
        default: null,
      },
      jobDescription: {
        type: 'string',
        default: '',
      },
      customInstructions: {
        type: 'string',
        default: '',
      },
      extraInfo: {
        type: 'string',
        default: '',
      },
      additionalInfo: {
        type: 'string',
        default: '',
      },
      extraFiles: {
        type: 'array',
        default: [],
      },
      autoListen: {
        type: 'boolean',
        default: true,
      },
      showTranscript: {
        type: 'boolean',
        default: false,
      },
      chatMode: {
        type: 'string',
        default: 'interview',
      },
      glassStrength: {
        type: 'number',
        default: 0.82,
      },
      overlayOpacity: {
        type: 'number',
        default: 0.98,
        minimum: 0.25,
        maximum: 1.0,
      },
      setupBounds: {
        type: 'object',
        default: { x: null, y: null, width: 720, height: 820 },
      },
      overlayBounds: {
        type: 'object',
        default: { x: null, y: null, width: 1280, height: 800 },
      },
      alwaysOnTop: {
        type: 'boolean',
        default: true,
      },
      pinned: {
        type: 'boolean',
        default: false,
      },
      minimizeToTray: {
        type: 'boolean',
        default: true,
      },
      startWithSystem: {
        type: 'boolean',
        default: false,
      },
      notes: {
        type: 'string',
        default: '',
      },
      systemAudioDeviceId: {
        type: 'string',
        default: '',
      },
      micAudioDeviceId: {
        type: 'string',
        default: '',
      },
      vadThreshold: {
        type: 'number',
        default: 0.01,
      },
      noiseFloor: {
        type: 'number',
        default: 0,
      },
      chatHistory: {
        type: 'array',
        default: [],
      },
    },
  });
}

function getStore() {
  if (!_store) throw new Error('[Store] Not initialized. Call initStore() first.');
  return _store;
}

module.exports = { initStore, getStore };
