'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('iBypass', {
  start: (config) => ipcRenderer.invoke('ibypass:start', config),
  getConfig: () => ipcRenderer.invoke('ibypass:getConfig'),
  saveConfig: (partial) => ipcRenderer.invoke('ibypass:saveConfig', partial),
  quit: () => ipcRenderer.send('ibypass:quit'),

  parseResume: (filePath) => ipcRenderer.invoke('ibypass:parseResume', filePath),
  parseFile: (filePath) => ipcRenderer.invoke('ibypass:parseFile', filePath),
  enhanceResume: (payload) => ipcRenderer.invoke('ibypass:enhanceResume', payload),
  validateApiKey: (payload) => ipcRenderer.invoke('ibypass:validateApiKey', payload),
  summarizeJD: (payload) => ipcRenderer.invoke('ibypass:summarizeJD', payload),

  askLLM: (payload) => ipcRenderer.invoke('ibypass:askLLM', payload),
  captureScreen: () => ipcRenderer.invoke('ibypass:captureScreen'),
  getScreenSources: () => ipcRenderer.invoke('ibypass:getScreenSources'),
  getPrimaryDisplay: () => ipcRenderer.invoke('ibypass:getPrimaryDisplay'),
  enterRegionCapture: (bounds) => ipcRenderer.send('ibypass:enterRegionCapture', bounds),
  exitRegionCapture: () => ipcRenderer.send('ibypass:exitRegionCapture'),

  minimize: () => ipcRenderer.send('ibypass:minimize'),
  maximize: () => ipcRenderer.send('ibypass:maximize'),
  hide: () => ipcRenderer.send('ibypass:hide'),
  openSetup: () => ipcRenderer.send('ibypass:openSetup'),
  setOpacity: (opacity) => ipcRenderer.send('ibypass:setOpacity', opacity),
  toggleOverlay: () => ipcRenderer.send('ibypass:toggleOverlay'),
  setIgnoreMouse: (v) => ipcRenderer.send('ibypass:setIgnoreMouse', v),
  resizeOverlay: (w, h) => ipcRenderer.send('ibypass:overlayResize', { width: w, height: h }),

  toggleAlwaysOnTop: () => ipcRenderer.invoke('ibypass:toggleAlwaysOnTop'),
  togglePin: () => ipcRenderer.invoke('ibypass:togglePin'),
  getWindowState: () => ipcRenderer.invoke('ibypass:getWindowState'),

  saveNotes: (text) => ipcRenderer.send('ibypass:saveNotes', text),
  openExternal: (url) => ipcRenderer.send('ibypass:openExternal', url),

  onLlmChunk: (cb) => ipcRenderer.on('ibypass:llmChunk', (_e, chunk) => cb(chunk)),
  onLlmDone: (cb) => ipcRenderer.on('ibypass:llmDone', (_e, full) => cb(full)),
  onLlmError: (cb) => ipcRenderer.on('ibypass:llmError', (_e, msg) => cb(msg)),
  onScreenshotResult: (cb) => ipcRenderer.on('ibypass:screenshotResult', (_e, base64) => cb(base64)),
  onStatus: (cb) => ipcRenderer.on('ibypass:statusUpdate', (_e, msg) => cb(msg)),
  onTriggerAsk: (cb) => ipcRenderer.on('ibypass:triggerAsk', () => cb()),

  transcribeAudio: (audioData, mimeType, options = {}) =>
    ipcRenderer.invoke('ibypass:transcribeAudio', {
      audioData,
      mimeType,
      autoReply: options.autoReply ?? false,
    }),
  onTranscription: (cb) =>
    ipcRenderer.on('ibypass:transcription', (_e, text) => cb(text)),

  toggleSystemAudio: () =>
    ipcRenderer.invoke('ibypass:system-audio-toggle'),
  getSystemAudioStatus: () =>
    ipcRenderer.invoke('ibypass:system-audio-status'),

  toggleCandidateMic: () =>
    ipcRenderer.invoke('ibypass:mic-audio-toggle'),
  getCandidateMicStatus: () =>
    ipcRenderer.invoke('ibypass:mic-audio-status'),
  onCandidateTranscription: (cb) =>
    ipcRenderer.on('ibypass:candidate-transcription', (_e, text) => cb(text)),

  off: (channel) => ipcRenderer.removeAllListeners(channel),
});
