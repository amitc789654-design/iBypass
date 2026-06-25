'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('iBypass', {
  start: (config) => ipcRenderer.invoke('ibypass:start', config),
  getConfig: () => ipcRenderer.invoke('ibypass:getConfig'),
  saveConfig: (partial) => ipcRenderer.invoke('ibypass:saveConfig', partial),
  quit: () => ipcRenderer.send('ibypass:quit'),

  parseResume: (filePath) => ipcRenderer.invoke('ibypass:parseResume', filePath),
  parseFile: (filePath) => ipcRenderer.invoke('ibypass:parseFile', filePath),
  validateApiKey: (payload) => ipcRenderer.invoke('ibypass:validateApiKey', payload),
  summarizeJD: (payload) => ipcRenderer.invoke('ibypass:summarizeJD', payload),

  askLLM: (payload) => ipcRenderer.invoke('ibypass:askLLM', payload),
  captureScreen: () => ipcRenderer.invoke('ibypass:captureScreen'),
  getScreenSources: () => ipcRenderer.invoke('ibypass:getScreenSources'),

  minimize: () => ipcRenderer.send('ibypass:minimize'),
  maximize: () => ipcRenderer.send('ibypass:maximize'),
  hide: () => ipcRenderer.send('ibypass:hide'),
  openSetup: () => ipcRenderer.send('ibypass:openSetup'),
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
  onOcrResult: (cb) => ipcRenderer.on('ibypass:ocrResult', (_e, text) => cb(text)),
  onStatus: (cb) => ipcRenderer.on('ibypass:statusUpdate', (_e, msg) => cb(msg)),
  onTriggerAsk: (cb) => ipcRenderer.on('ibypass:triggerAsk', () => cb()),

  // ─── System Audio STT ────────────────────────────────────────────────────
  transcribeAudio: (audioData, mimeType) =>
    ipcRenderer.invoke('ibypass:transcribeAudio', { audioData, mimeType }),
  onTranscription: (cb) =>
    ipcRenderer.on('ibypass:transcription', (_e, text) => cb(text)),

  off: (channel) => ipcRenderer.removeAllListeners(channel),
});
