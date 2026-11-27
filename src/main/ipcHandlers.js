/**
 * src/main/ipcHandlers.js — IPC handlers
 */

'use strict';

const { ipcMain, BrowserWindow, desktopCapturer, shell, screen } = require('electron');
const { getStore } = require('./store');
const {
  createOverlayWindow,
  getOverlayWindow,
  getSetupWindow,
  toggleOverlay,
  createCreditOverlays,
  toggleAlwaysOnTop,
  togglePin,
  maximizeWindow,
  getWindowState,
} = require('./windowManager');
const llmService = require('../services/llmService');
const screenService = require('../services/screenService');
const resumeService = require('../services/resumeService');
const sttService = require('../services/sttService');
const { 
  getSystemAudioRecorder, 
  startSystemAudioCapture, 
  stopSystemAudioCapture, 
  getSystemAudioCaptureStatus,
  getMicAudioRecorder,
  startMicAudioCapture,
  stopMicAudioCapture,
  getMicAudioCaptureStatus
} = require('../services/audioService');

function registerIpcHandlers() {
  const recorder = getSystemAudioRecorder();
  const store = getStore();
  let currentAudioBuffer = new Float32Array();
  
  // VAD thresholds from calibrated store values
  const vadThreshold = store.get('vadThreshold', 0.01);
  let silenceFrames = 0;
  const MIN_AUDIO_FRAMES = 50; // Minimum audio length to process
  let isSpeaking = false;
  let isProcessing = false;
  
  recorder.on('data', (chunk) => {
    // Skip if previous STT processing still running
    if (isProcessing) return;
    
    // Add to current buffer
    const newBuffer = new Float32Array(currentAudioBuffer.length + chunk.length);
    newBuffer.set(currentAudioBuffer);
    newBuffer.set(chunk, currentAudioBuffer.length);
    currentAudioBuffer = newBuffer;
    
    // Simple VAD: check amplitude using calibrated threshold
    let avgAmplitude = 0;
    for (let i = 0; i < chunk.length; i++) {
      avgAmplitude += Math.abs(chunk[i]);
    }
    avgAmplitude /= chunk.length;
    
    if (avgAmplitude > vadThreshold) { // Threshold for speech (calibrated)
      silenceFrames = 0;
      if (!isSpeaking) {
        isSpeaking = true;
        console.log('[SystemAudio] Speech detected');
      }
    } else if (isSpeaking) {
      silenceFrames++;
      if (silenceFrames >= 15) { // 15 frames of silence to stop processing
        // End of speech, process
        isSpeaking = false;
        silenceFrames = 0;
        
        if (currentAudioBuffer.length >= MIN_AUDIO_FRAMES) {
          // Process audio buffer
          isProcessing = true;
          processAudioBuffer(currentAudioBuffer).finally(() => {
            isProcessing = false;
          });
        }
        
        // Reset buffer
        currentAudioBuffer = new Float32Array();
      }
    }
  });
  
  async function processAudioBuffer(buffer) {
    try {
      const text = await sttService.transcribeAudio(buffer, 'audio/pcm-f32');
      console.log('[SystemAudio] Transcribed text:', text);
      
      const overlay = getOverlayWindow();
      if (overlay && !overlay.isDestroyed() && text.trim()) {
        overlay.webContents.send('ibypass:transcription', text.trim());
      }
    } catch (err) {
      console.error('[SystemAudio] STT error:', err);
    }
  }

  // Mic VAD and STT processing (same technique as interviewer)
  const micRecorder = getMicAudioRecorder();
  let currentMicAudioBuffer = new Float32Array();
  let micSilenceFrames = 0;
  const MIC_SILENCE_THRESHOLD = 15;
  const MIC_MIN_AUDIO_FRAMES = 50;
  let isMicSpeaking = false;

  micRecorder.on('data', (chunk) => {
    const newBuffer = new Float32Array(currentMicAudioBuffer.length + chunk.length);
    newBuffer.set(currentMicAudioBuffer);
    newBuffer.set(chunk, currentMicAudioBuffer.length);
    currentMicAudioBuffer = newBuffer;

    let avgAmplitude = 0;
    for (let i = 0; i < chunk.length; i++) {
      avgAmplitude += Math.abs(chunk[i]);
    }
    avgAmplitude /= chunk.length;

    if (avgAmplitude > micVadThreshold) { // Threshold for speech (calibrated)
      micSilenceFrames = 0;
      if (!isMicSpeaking) {
        isMicSpeaking = true;
        console.log('[MicAudio] Speech detected');
      }
    } else if (isMicSpeaking) {
      micSilenceFrames++;
      if (micSilenceFrames >= 15) { // 15 frames of silence to stop processing
        isMicSpeaking = false;
        micSilenceFrames = 0;
        if (currentMicAudioBuffer.length >= MIC_MIN_AUDIO_FRAMES) {
          isMicProcessing = true;
          processMicAudioBuffer(currentMicAudioBuffer).finally(() => {
            isMicProcessing = false;
          });
        }
        currentMicAudioBuffer = new Float32Array();
      }
    }
  });

  async function processMicAudioBuffer(buffer) {
    try {
      const text = await sttService.transcribeAudio(buffer, 'audio/pcm-f32');
      console.log('[MicAudio] Transcribed text:', text);
      const overlay = getOverlayWindow();
      if (overlay && !overlay.isDestroyed() && text.trim()) {
        overlay.webContents.send('ibypass:candidate-transcription', text.trim());
      }
    } catch (err) {
      console.error('[MicAudio] STT error:', err);
    }
  }

  ipcMain.handle('ibypass:start', async (_event, config) => {
    try {
      const store = getStore();

      if (config.providers) store.set('providers', config.providers);
      if (config.activeProvider) store.set('activeProvider', config.activeProvider);
      if (config.language) store.set('language', config.language);
      if (config.resumeData) store.set('resumeData', config.resumeData);
      if (config.jobDescription != null) store.set('jobDescription', config.jobDescription);
      if (config.customInstructions != null) store.set('customInstructions', config.customInstructions);
      if (config.extraInfo != null) store.set('extraInfo', config.extraInfo);
      if (config.additionalInfo != null) store.set('additionalInfo', config.additionalInfo);
      if (config.extraFiles != null) store.set('extraFiles', config.extraFiles);
      if (config.autoListen != null) store.set('autoListen', config.autoListen);
      if (config.showTranscript != null) store.set('showTranscript', config.showTranscript);
      if (config.minimizeToTray != null) store.set('minimizeToTray', config.minimizeToTray);
      if (config.startWithSystem != null) store.set('startWithSystem', config.startWithSystem);

      createOverlayWindow();
      createCreditOverlays();

      setTimeout(() => { getSetupWindow()?.hide(); }, 400);

      return { success: true };
    } catch (err) {
      console.error('[IPC] ibypass:start error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:getConfig', () => {
    const store = getStore();
    let activeProvider = store.get('activeProvider', 'google');
    if (activeProvider === 'gemini') activeProvider = 'google';
    return {
      providers: store.get('providers', {}),
      activeProvider,
      language: store.get('language', 'auto'),
      resumeData: store.get('resumeData', null),
      jobDescription: store.get('jobDescription', ''),
      customInstructions: store.get('customInstructions', ''),
      extraInfo: store.get('extraInfo', ''),
      additionalInfo: store.get('additionalInfo', ''),
      extraFiles: store.get('extraFiles', []),
      autoListen: store.get('autoListen', true),
      showTranscript: store.get('showTranscript', false),
      notes: store.get('notes', ''),
      minimizeToTray: store.get('minimizeToTray', true),
      startWithSystem: store.get('startWithSystem', false),
      buildNumber: process.env.BUILD_NUMBER || '1',
      glassStrength: store.get('glassStrength', 0.82),
      chatMode: store.get('chatMode', 'interview'),
      overlayOpacity: store.get('overlayOpacity', 0.98),
    };
  });

  ipcMain.handle('ibypass:saveConfig', (_event, partial) => {
    const store = getStore();
    Object.entries(partial).forEach(([k, v]) => store.set(k, v));
    return { success: true };
  });

  ipcMain.handle('ibypass:parseResume', async (_event, filePath) => {
    try {
      const data = await resumeService.parseResume(filePath);
      getStore().set('resumeData', data);
      return { success: true, data };
    } catch (err) {
      console.error('[IPC] ibypass:parseResume error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:parseFile', async (_event, filePath) => {
    try {
      const fs = require('fs/promises');
      const path = require('path');
      const pdfParse = require('pdf-parse');
      const ext = path.extname(filePath).toLowerCase();
      let text = '';
      if (ext === '.pdf') {
        const buffer = await fs.readFile(filePath);
        const pdfData = await pdfParse(buffer);
        text = pdfData.text;
      } else if (ext === '.txt' || ext === '.json' || ext === '.js' || ext === '.py' || ext === '.cpp' || ext === '.h' || ext === '.java' || ext === '.go' || ext === '.rs' || ext === '.ts' || ext === '.html' || ext === '.css' || ext === '.md' || ext === '.sql' || ext === '.yaml' || ext === '.yml' || ext === '.xml') {
        text = await fs.readFile(filePath, 'utf-8');
      } else if (ext === '.docx' || ext === '.doc') {
        text = await fs.readFile(filePath, 'utf-8');
        if (text.includes('\0')) {
          const strings = text.match(/[\x20-\x7E\s]{4,}/g) || [];
          text = strings.join(' ').replace(/\s+/g, ' ');
          if (!text.trim()) {
            throw new Error('DOCX format requires conversion or PDF export.');
          }
        }
      } else {
        throw new Error(`Unsupported file type: ${ext}`);
      }
      return { success: true, text: text.trim() };
    } catch (err) {
      console.error('[IPC] ibypass:parseFile error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:enhanceResume', async (_event, payload) => {
    try {
      const summary = await llmService.enhanceResume(payload);
      const store = getStore();
      const existing = store.get('resumeData', {});
      const updated = { ...existing, aiSummary: summary };
      store.set('resumeData', updated);
      return { success: true, summary };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:getPrimaryDisplay', () => {
    const display = screen.getPrimaryDisplay();
    return {
      bounds: display.bounds,
      scaleFactor: display.scaleFactor,
      workArea: display.workArea,
    };
  });

  ipcMain.on('ibypass:enterRegionCapture', (_event, bounds) => {
    const overlay = getOverlayWindow();
    if (!overlay || overlay.isDestroyed()) return;
    overlay.__savedBounds = overlay.getBounds();
    overlay.setBounds(bounds);
    overlay.setAlwaysOnTop(true, 'screen-saver', 1);
  });

  ipcMain.on('ibypass:exitRegionCapture', () => {
    const overlay = getOverlayWindow();
    if (!overlay || overlay.isDestroyed()) return;
    const saved = overlay.__savedBounds;
    if (saved) overlay.setBounds(saved);
    delete overlay.__savedBounds;
  });

  ipcMain.handle('ibypass:validateApiKey', async (_event, { provider, apiKey, model }) => {
    try {
      const result = await llmService.validateApiKey({ provider, apiKey, model });
      return { success: true, ...result };
    } catch (err) {
      return { success: false, valid: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:summarizeJD', async (_event, { text, provider, apiKey, model }) => {
    try {
      const summary = await llmService.summarizeText({ text, provider, apiKey, model });
      return { success: true, summary };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:askLLM', async (_event, payload) => {
    const store = getStore();
    let activeProvider = store.get('activeProvider', 'google');
    if (activeProvider === 'gemini') activeProvider = 'google';
    const providers = store.get('providers', {});
    const providerConfig = providers[activeProvider] || providers.gemini || providers.google;

    if (!providerConfig || !providerConfig.apiKey) {
      return { error: `No API key configured for ${activeProvider}. Open setup and enter your API key.` };
    }

    const overlay = getOverlayWindow();

    try {
      const fullResponse = await llmService.streamLLM(
        {
          provider: providerConfig.serviceProvider || _mapProvider(activeProvider),
          providerConfig: {
            ...providerConfig,
            model: providerConfig.apiModel || providerConfig.model,
          },
          question: payload.question || '',
          screenText: payload.screenText || '',
          images: payload.images || [],
          resumeData: store.get('resumeData', null),
          jobDescription: store.get('jobDescription', ''),
          customInstructions: store.get('customInstructions', ''),
          extraInfo: [store.get('extraInfo', ''), store.get('additionalInfo', '')].filter(Boolean).join('\n\n'),
          language: payload.language || store.get('language', 'auto'),
          conversationHistory: payload.conversationHistory || [],
          chatMode: payload.chatMode || store.get('chatMode', 'interview'),
          attachmentContext: payload.attachmentContext || '',
        },
        (chunk) => {
          if (overlay && !overlay.isDestroyed()) {
            overlay.webContents.send('ibypass:llmChunk', chunk);
          }
        }
      );

      if (overlay && !overlay.isDestroyed()) {
        overlay.webContents.send('ibypass:llmDone', fullResponse);
      }

      return { success: true };
    } catch (err) {
      console.error('[IPC] ibypass:askLLM error:', err);
      if (overlay && !overlay.isDestroyed()) {
        overlay.webContents.send('ibypass:llmError', err.message);
      }
      return { error: err.message };
    }
  });

  ipcMain.handle('ibypass:captureScreen', async () => {
    try {
      const base64 = await screenService.captureFullScreen();
      const overlay = getOverlayWindow();
      if (overlay && !overlay.isDestroyed()) {
        overlay.webContents.send('ibypass:screenshotResult', base64);
      }
      return { success: true, base64 };
    } catch (err) {
      console.error('[IPC] ibypass:captureScreen error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:getScreenSources', async () => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['window', 'screen'],
        thumbnailSize: { width: 320, height: 180 },
        fetchWindowIcons: false,
      });
      return sources.map((s) => ({
        id: s.id,
        name: s.name,
        thumbnail: s.thumbnail.toDataURL(),
      }));
    } catch {
      return [];
    }
  });

  ipcMain.handle('ibypass:getWindowState', () => getWindowState());

  ipcMain.handle('ibypass:toggleAlwaysOnTop', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return toggleAlwaysOnTop(win);
  });

  ipcMain.handle('ibypass:togglePin', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return togglePin(win);
  });

  ipcMain.on('ibypass:toggleOverlay', () => toggleOverlay());

  ipcMain.on('ibypass:openExternal', (_event, url) => {
    shell.openExternal(url);
  });

  ipcMain.on('ibypass:openSetup', () => {
    const win = getSetupWindow();
    if (win) { win.show(); win.focus(); }
  });

  ipcMain.on('ibypass:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize();
  });

  ipcMain.on('ibypass:maximize', (event) => {
    maximizeWindow(BrowserWindow.fromWebContents(event.sender));
  });

  ipcMain.on('ibypass:hide', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.hide();
  });

  ipcMain.on('ibypass:quit', () => {
    require('electron').app.quit();
  });

  ipcMain.on('ibypass:setIgnoreMouse', (_event, ignore) => {
    getOverlayWindow()?.setIgnoreMouseEvents(ignore, { forward: true });
  });

  ipcMain.on('ibypass:overlayResize', (_event, { width, height }) => {
    const overlay = getOverlayWindow();
    if (overlay && !overlay.isDestroyed()) overlay.setSize(width, height, true);
  });

  ipcMain.on('ibypass:setOpacity', (event, opacity) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      win.setOpacity(Number(opacity));
    }
  });

  ipcMain.on('ibypass:saveNotes', (_event, notes) => {
    getStore().set('notes', notes);
  });

  ipcMain.on('ibypass:statusUpdate', (_event, msg) => {
    const overlay = getOverlayWindow();
    if (overlay && !overlay.isDestroyed()) {
      overlay.webContents.send('ibypass:statusUpdate', msg);
    }
  });

  // ─── System Audio Capture ──────────────────────────────────────────────────────
  ipcMain.handle('ibypass:system-audio-toggle', async () => {
    try {
      const store = getStore();
      const currentStatus = getSystemAudioCaptureStatus();
      const deviceId = store.get('systemAudioDeviceId');
      if (currentStatus) {
        stopSystemAudioCapture();
        return { success: true, isActive: false };
      } else {
        startSystemAudioCapture(deviceId);
        return { success: true, isActive: true };
      }
    } catch (err) {
      console.error('[IPC] ibypass:system-audio-toggle error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:system-audio-status', async () => {
    try {
      return { success: true, isActive: getSystemAudioCaptureStatus() };
    } catch (err) {
      console.error('[IPC] ibypass:system-audio-status error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:listAudioDevices', async () => {
    try {
      const systemRecorder = getSystemAudioRecorder();
      const micRecorder = getMicAudioRecorder();
      const systemDevices = systemRecorder.listDevices().filter(d => d.isOutput || d.name.includes('speaker') || d.name.includes('headphone') || d.name.includes('output'));
      const micDevices = micRecorder.listDevices().filter(d => d.isInput || d.name.includes('mic') || d.name.includes('microphone') || d.name.includes('input'));
      return { systemOutputDevices: systemDevices, micInputDevices: micDevices };
    } catch (err) {
      console.error('[IPC] ibypass:listAudioDevices error:', err);
      return { systemOutputDevices: [], micInputDevices: [] };
    }
  });

  // ─── Candidate Mic Capture ──────────────────────────────────────────────────────
  ipcMain.handle('ibypass:mic-audio-toggle', async () => {
    try {
      const store = getStore();
      const currentStatus = getMicAudioCaptureStatus();
      const deviceId = store.get('micAudioDeviceId');
      const vadThreshold = store.get('vadThreshold', 0.01);
      if (currentStatus) {
        stopMicAudioCapture();
        return { success: true, isActive: false };
      } else {
        startMicAudioCapture(deviceId, vadThreshold);
        return { success: true, isActive: true };
      }
    } catch (err) {
      console.error('[IPC] ibypass:mic-audio-toggle error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('ibypass:mic-audio-status', async () => {
    try {
      return { success: true, isActive: getMicAudioCaptureStatus() };
    } catch (err) {
      console.error('[IPC] ibypass:mic-audio-status error:', err);
      return { success: false, error: err.message };
    }
  });

  // ─── System Audio STT ──────────────────────────────────────────────────────
  ipcMain.handle('ibypass:transcribeAudio', async (_event, { audioData, mimeType, autoReply = false }) => {
    try {
      let processedAudio;
      if (audioData instanceof ArrayBuffer) {
        processedAudio = Buffer.from(audioData);
      } else if (Buffer.isBuffer(audioData)) {
        processedAudio = audioData;
      } else if (Array.isArray(audioData)) {
        processedAudio = Buffer.from(new Uint8Array(audioData));
      } else {
        processedAudio = Buffer.from(audioData);
      }

      const text = await sttService.transcribeAudio(processedAudio, mimeType || 'audio/webm');

      if (autoReply) {
        const overlay = getOverlayWindow();
        if (overlay && !overlay.isDestroyed() && text.trim()) {
          overlay.webContents.send('ibypass:transcription', text.trim());
        }
      }

      return { success: true, text: text.trim() };
    } catch (err) {
      console.error('[IPC] ibypass:transcribeAudio error:', err);
      return { success: false, error: err.message };
    }
  });
}

function _mapProvider(uiProvider) {
  if (uiProvider === 'google') return 'gemini';
  return uiProvider;
}

module.exports = { registerIpcHandlers };
