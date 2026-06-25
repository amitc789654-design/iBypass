'use strict';

const api = window.iBypass;
const CATALOG = window.PROVIDER_CATALOG;

marked.setOptions({ breaks: true, gfm: true });

const dom = {
  appShell: document.getElementById('app-shell'),
  interviewBody: document.getElementById('interview-body'),
  sidebarLeft: document.getElementById('sidebar-left'),
  sidebarRight: document.getElementById('sidebar-right'),
  toggleLeft: document.getElementById('toggle-left'),
  toggleRight: document.getElementById('toggle-right'),
  resizeLeft: document.getElementById('resize-left'),
  resizeRight: document.getElementById('resize-right'),
  chat: document.getElementById('chat'),
  composer: document.getElementById('composer'),
  composerFloat: document.getElementById('composer-float'),
  questionInput: document.getElementById('question-input'),
  btnAsk: document.getElementById('btn-ask'),
  btnAttach: document.getElementById('btn-attach'),
  btnPlus: document.getElementById('btn-plus'),
  btnMic: document.getElementById('btn-mic'),
  btnSystemAudio: document.getElementById('btn-system-audio'),
  btnCamera: document.getElementById('btn-camera'),
  btnPdf: document.getElementById('btn-pdf'),
  btnImage: document.getElementById('btn-image'),
  btnClipboard: document.getElementById('btn-clipboard'),
  statusPill: document.getElementById('status-pill'),
  statusText: document.getElementById('status-text'),
  thinkingBar: document.getElementById('thinking-bar'),
  waveformViz: document.getElementById('waveform-viz'),
  meterMic: document.getElementById('meter-mic'),
  meterSys: document.getElementById('meter-sys'),
  meterBt: document.getElementById('meter-bt'),
  meterHs: document.getElementById('meter-hs'),
  meterScr: document.getElementById('meter-scr'),
  deviceSelect: document.getElementById('device-select'),
  latencyBadge: document.getElementById('latency-badge'),
  tokenBadge: document.getElementById('token-badge'),
  sessionTimer: document.getElementById('session-timer'),
  footerSession: document.getElementById('footer-session'),
  headerModel: document.getElementById('header-model'),
  footerProvider: document.getElementById('footer-provider'),
  footerModel: document.getElementById('footer-model'),
  footerBuild: document.getElementById('footer-build'),
  transparencySlider: document.getElementById('transparency-slider'),
  transcriptFeed: document.getElementById('transcript-feed'),
  insightQuestion: document.getElementById('insight-question'),
  insightType: document.getElementById('insight-type'),
  confidenceFill: document.getElementById('confidence-fill'),
  confidenceText: document.getElementById('confidence-text'),
  insightKeywords: document.getElementById('insight-keywords'),
  insightFollowup: document.getElementById('insight-followup'),
  ctxResumeStatus: document.getElementById('ctx-resume-status'),
  ctxJdStatus: document.getElementById('ctx-jd-status'),
  ctxOcrStatus: document.getElementById('ctx-ocr-status'),
  ctxScreenshotStatus: document.getElementById('ctx-screenshot-status'),
  fileUpload: document.getElementById('file-upload'),
  imageUpload: document.getElementById('image-upload'),
  pdfUpload: document.getElementById('pdf-upload'),
  docxUpload: document.getElementById('docx-upload'),
  txtUpload: document.getElementById('txt-upload'),
  audioUpload: document.getElementById('audio-upload'),
};

const STAR_SECTIONS = [
  { key: 'situation', label: 'Situation', pattern: /\*\*(?:Situation|S):\*\*\s*([\s\S]*?)(?=\*\*(?:Task|Action|Result|T|A|R):|\n\n|$)/i },
  { key: 'task', label: 'Task', pattern: /\*\*(?:Task|T):\*\*\s*([\s\S]*?)(?=\*\*(?:Action|Result|Situation|A|R|S):|\n\n|$)/i },
  { key: 'action', label: 'Action', pattern: /\*\*(?:Action|A):\*\*\s*([\s\S]*?)(?=\*\*(?:Result|Situation|Task|R|S|T):|\n\n|$)/i },
  { key: 'result', label: 'Result', pattern: /\*\*(?:Result|R):\*\*\s*([\s\S]*?)(?=\*\*(?:Situation|Task|Action|S|T|A):|\n\n|$)/i },
];

const CODING_SECTIONS = [
  { key: 'problem', label: 'Problem', pattern: /\*\*(?:Problem):\*\*\s*([\s\S]*?)(?=\*\*(?:Approach|Complexity|Code|Test|Optimization):|\n\n|$)/i },
  { key: 'approach', label: 'Approach', pattern: /\*\*(?:Approach):\*\*\s*([\s\S]*?)(?=\*\*(?:Problem|Complexity|Code|Test|Optimization):|\n\n|$)/i },
  { key: 'complexity', label: 'Complexity', pattern: /\*\*(?:Complexity|Time\/Space):\*\*\s*([\s\S]*?)(?=\*\*(?:Problem|Approach|Code|Test|Optimization):|\n\n|$)/i },
  { key: 'test', label: 'Test Cases', pattern: /\*\*(?:Test Cases?|Tests?):\*\*\s*([\s\S]*?)(?=\*\*(?:Problem|Approach|Complexity|Code|Optimization):|\n\n|$)/i },
  { key: 'optimization', label: 'Optimization', pattern: /\*\*(?:Optimization|Follow[- ]?up):\*\*\s*([\s\S]*?)(?=\*\*(?:Problem|Approach|Complexity|Code|Test):|\n\n|$)/i },
];

let messages = [];
let currentAiId = null;
let currentScreenText = '';
let isRecording = false;          // Mic recording state
let isListening = true;
let isLiveMonitoring = false;
let liveInterval = null;
let recognition = null;
let micMode = 'manual';            // Default: manual click-to-record
let config = {};
let sessionStart = Date.now();
let totalTokens = 0;
let leftCollapsed = false;
let rightCollapsed = false;
let mediaStream = null;
let audioContext = null;
let analyser = null;
let meterRaf = null;
let openDropdown = null;

// ─── System Audio Capture State ──────────────────────────────────────────────
let isSystemAudioCapturing = false;
let systemAudioStream = null;
let systemAudioRecorder = null;
let systemAudioContext = null;
let systemAudioAnalyser = null;
let systemVadTimeout = null;
let systemAudioChunks = [];
let isProcessingSystemAudio = false;  // Prevents overlapping STT calls
let pendingAutoSend = false;           // Queued auto-send while AI is responding

// ─── System Audio Config ─────────────────────────────────────────────────────
const SYSTEM_AUDIO_SILENCE_THRESHOLD = 15;   // Below this dB avg = silence
const SYSTEM_AUDIO_SILENCE_DURATION = 1500;  // ms of silence before processing chunk
const SYSTEM_AUDIO_MIN_CHUNK_MS = 800;       // Ignore very short audio bursts
const SYSTEM_AUDIO_MAX_CHUNK_MS = 30000;     // Force process after 30s even if still speaking

const QUESTION_TYPES = {
  behavioral: /\b(tell me about|describe a time|situation|experience|conflict|challenge|teamwork|leadership)\b/i,
  coding: /\b(code|algorithm|function|implement|leetcode|complexity|array|tree|graph|sort|debug)\b/i,
  system: /\b(design|architecture|scale|distributed|microservice|database|cache|load balancer|system)\b/i,
  hr: /\b(salary|benefits|culture|why.*company|why.*join|remote|visa|relocate)\b/i,
  managerial: /\b(manage|lead|delegate|prioritize|stakeholder|roadmap|team size)\b/i,
  technical: /\b(explain|how does|what is|difference between|compare|protocol|framework)\b/i,
};

function init() {
  initTitlebar({ mode: 'overlay' });
  loadConfig();
  bindEvents();
  bindIpc();
  initMicSpeech();
  initAudioDevices();
  initSidebars();
  initTransparency();
  initSessionTimer();
  setStatus('idle');
}

async function loadConfig() {
  config = await api.getConfig();
  const providerId = normalizeProviderId(config.activeProvider || 'google');
  const cat = CATALOG[providerId];
  const saved = config.providers?.[providerId];

  dom.footerProvider.textContent = cat?.label || providerId;
  dom.headerModel.textContent = saved?.model || '—';
  dom.footerModel.textContent = saved?.model || '—';
  dom.footerBuild.textContent = `Build ${config.buildNumber || '1'}`;

  if (config.resumeData) dom.ctxResumeStatus.classList.add('active');
  if (config.jobDescription) dom.ctxJdStatus.classList.add('active');

  const savedGlass = config.glassStrength;
  if (savedGlass != null) {
    dom.transparencySlider.value = Math.round(savedGlass * 100);
    applyTransparency(savedGlass);
  }
}

function normalizeProviderId(id) {
  return id === 'gemini' ? 'google' : id;
}

/* ─── Sidebars ─────────────────────────────────────────────────────────────── */

function initSidebars() {
  dom.toggleLeft?.addEventListener('click', () => toggleSidebar('left'));
  dom.toggleRight?.addEventListener('click', () => toggleSidebar('right'));
  setupResize(dom.resizeLeft, 'left');
  setupResize(dom.resizeRight, 'right');

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === '<' || e.key === ',') { e.preventDefault(); toggleSidebar('left'); }
    if (e.key === '>' || e.key === '.') { e.preventDefault(); toggleSidebar('right'); }
  });
}

function toggleSidebar(side) {
  if (side === 'left') {
    leftCollapsed = !leftCollapsed;
    dom.sidebarLeft?.classList.toggle('collapsed', leftCollapsed);
    dom.interviewBody?.classList.toggle('left-collapsed', leftCollapsed);
  } else {
    rightCollapsed = !rightCollapsed;
    dom.sidebarRight?.classList.toggle('collapsed', rightCollapsed);
    dom.interviewBody?.classList.toggle('right-collapsed', rightCollapsed);
  }
}

function setupResize(handle, side) {
  if (!handle) return;
  let startX = 0;
  let startWidth = 0;

  const onMove = (e) => {
    const dx = side === 'left' ? e.clientX - startX : startX - e.clientX;
    const newWidth = Math.max(180, Math.min(400, startWidth + dx));
    const prop = side === 'left' ? '--sidebar-left-width' : '--sidebar-right-width';
    document.documentElement.style.setProperty(prop, `${newWidth}px`);
  };

  const onUp = () => {
    handle.classList.remove('dragging');
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  };

  handle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    startX = e.clientX;
    const prop = side === 'left' ? '--sidebar-left-width' : '--sidebar-right-width';
    startWidth = parseInt(getComputedStyle(document.documentElement).getPropertyValue(prop), 10) || 240;
    handle.classList.add('dragging');
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
}

/* ─── Transparency ─────────────────────────────────────────────────────────── */

function initTransparency() {
  dom.transparencySlider?.addEventListener('input', (e) => {
    const strength = e.target.value / 100;
    applyTransparency(strength);
    api.saveConfig({ glassStrength: strength });
  });
}

function applyTransparency(strength) {
  document.documentElement.style.setProperty('--glass-strength', strength);
}

/* ─── Session Timer ────────────────────────────────────────────────────────── */

function initSessionTimer() {
  const tick = () => {
    const elapsed = Math.floor((Date.now() - sessionStart) / 1000);
    const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const ss = String(elapsed % 60).padStart(2, '0');
    const label = `${mm}:${ss}`;
    if (dom.sessionTimer) dom.sessionTimer.textContent = label;
    if (dom.footerSession) dom.footerSession.textContent = `Session ${label}`;
  };
  tick();
  setInterval(tick, 1000);
}

/* ─── Events ───────────────────────────────────────────────────────────────── */

function bindEvents() {
  dom.btnAsk?.addEventListener('click', handleSend);
  dom.btnAttach?.addEventListener('click', () => dom.fileUpload?.click());
  dom.btnPdf?.addEventListener('click', () => dom.pdfUpload?.click());
  dom.btnImage?.addEventListener('click', () => dom.imageUpload?.click());

  dom.questionInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });
  dom.questionInput?.addEventListener('input', autoResize);

  dom.composer?.addEventListener('dragover', (e) => { e.preventDefault(); dom.composer.classList.add('drag-over'); });
  dom.composer?.addEventListener('dragleave', () => dom.composer.classList.remove('drag-over'));
  dom.composer?.addEventListener('drop', handleDrop);

  document.getElementById('tb-screenshot')?.addEventListener('click', captureScreen);
  document.getElementById('tb-ocr')?.addEventListener('click', captureScreen);
  document.getElementById('tb-screen')?.addEventListener('click', toggleLiveMonitoring);
  document.getElementById('tb-pause')?.addEventListener('click', toggleListening);
  document.getElementById('tb-clear')?.addEventListener('click', clearContext);
  document.getElementById('tb-export')?.addEventListener('click', exportChat);

  // Mic button: manual toggle record (outgoing speech only)
  dom.btnMic?.addEventListener('click', () => toggleMicRecording());
  dom.btnMic?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    toggleDropdown('menu-mic', e.currentTarget);
  });

  // System audio button: toggle system audio capture
  dom.btnSystemAudio?.addEventListener('click', () => toggleSystemAudioCapture());
  dom.btnSystemAudio?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    toggleDropdown('menu-system-audio', e.currentTarget);
  });

  dom.btnCamera?.addEventListener('click', (e) => toggleDropdown('menu-camera', e.currentTarget));
  dom.btnPlus?.addEventListener('click', (e) => toggleDropdown('menu-plus', e.currentTarget));
  dom.btnClipboard?.addEventListener('click', (e) => toggleDropdown('menu-clipboard', e.currentTarget));

  bindDropdown('menu-plus', {
    'upload-image': () => dom.imageUpload?.click(),
    'upload-pdf': () => dom.pdfUpload?.click(),
    'upload-docx': () => dom.docxUpload?.click(),
    'upload-txt': () => dom.txtUpload?.click(),
    'upload-screenshot': captureScreen,
    'upload-clipboard': pasteClipboard,
    'upload-audio': () => dom.audioUpload?.click(),
  });

  bindDropdown('menu-mic', {
    'mic-ptt': () => setMicMode('ptt'),
    'mic-continuous': () => setMicMode('continuous'),
    'mic-voice-cmd': () => setMicMode('voice-cmd'),
    'mic-stt': () => setMicMode('stt'),
  });

  // System audio dropdown
  bindDropdown('menu-system-audio', {
    'system-audio-start': () => startSystemAudioCapture(),
    'system-audio-stop': () => stopSystemAudioCapture(),
  });

  bindDropdown('menu-camera', {
    'cam-webcam': () => captureWebcam(),
    'cam-region': captureScreen,
    'cam-window': captureScreen,
  });

  bindDropdown('menu-clipboard', {
    'clip-image': () => pasteClipboard('image'),
    'clip-code': () => pasteClipboard('code'),
    'clip-screenshot': captureScreen,
    'clip-question': () => pasteClipboard('question'),
  });

  dom.fileUpload?.addEventListener('change', (e) => handleFileAttach(e.target.files?.[0], 'file'));
  dom.imageUpload?.addEventListener('change', (e) => handleFileAttach(e.target.files?.[0], 'image'));
  dom.pdfUpload?.addEventListener('change', (e) => handleFileAttach(e.target.files?.[0], 'pdf'));
  dom.docxUpload?.addEventListener('change', (e) => handleFileAttach(e.target.files?.[0], 'docx'));
  dom.txtUpload?.addEventListener('change', (e) => handleFileAttach(e.target.files?.[0], 'txt'));
  dom.audioUpload?.addEventListener('change', (e) => handleFileAttach(e.target.files?.[0], 'audio'));

  dom.deviceSelect?.addEventListener('change', switchAudioDevice);

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.composer__tool-wrap')) closeAllDropdowns();
  });
}

function bindDropdown(menuId, actions) {
  const menu = document.getElementById(menuId);
  if (!menu) return;
  menu.querySelectorAll('[data-action]').forEach((item) => {
    item.addEventListener('click', () => {
      actions[item.dataset.action]?.();
      closeAllDropdowns();
    });
  });
}

function toggleDropdown(menuId, anchor) {
  const menu = document.getElementById(menuId);
  if (!menu) return;
  if (openDropdown === menu) {
    closeAllDropdowns();
    return;
  }
  closeAllDropdowns();
  menu.classList.add('open');
  openDropdown = menu;
}

function closeAllDropdowns() {
  document.querySelectorAll('.dropdown-menu.open').forEach((m) => m.classList.remove('open'));
  openDropdown = null;
}

function bindIpc() {
  api.onLlmChunk((chunk) => {
    const msg = messages.find((m) => m.id === currentAiId);
    if (msg) {
      msg.content += chunk;
      totalTokens += Math.ceil(chunk.length / 4);
      dom.tokenBadge.textContent = `${totalTokens} tok`;
      
      // Update only the current AI message instead of re-rendering the whole chat
      let currentMsgElement = dom.chat.querySelector(`[data-msg-id="${currentAiId}"]`);
      if (currentMsgElement) {
        let bubble = currentMsgElement.querySelector('.msg__bubble');
        
        // If we don't have a bubble yet (still showing typing indicator), replace the whole message element
        if (!bubble) {
          // Re-render just this message to replace the typing indicator with a proper bubble
          const newMessageHtml = `
            <div class="msg msg--ai" data-msg-id="${msg.id}">
              <span class="msg__role">Assistant</span>
              <div class="msg__bubble">${renderAiContent(msg.content)}</div>
            </div>`;
          currentMsgElement.outerHTML = newMessageHtml;
          currentMsgElement = dom.chat.querySelector(`[data-msg-id="${currentAiId}"]`);
          bubble = currentMsgElement.querySelector('.msg__bubble');
        } else {
          bubble.innerHTML = renderAiContent(msg.content);
        }
        
        if (bubble) {
          // Re-apply code block enhancements
          enhanceCodeBlocksForElement(bubble);
        }
      }
      
      // Keep scroll at bottom
      dom.chat.scrollTop = dom.chat.scrollHeight;
    }
  });

  api.onLlmDone(() => {
    currentAiId = null;
    dom.btnAsk.disabled = false;
    dom.thinkingBar.hidden = true;

    // If system audio is capturing, go back to listening state
    if (isSystemAudioCapturing) {
      setStatus('listening', 'System audio active');
      // If there's a pending auto-send from system audio transcription that arrived while AI was busy, trigger it now!
      if (pendingAutoSend) {
        pendingAutoSend = false;
        handleSend();
      }
    } else {
      setStatus('idle');
    }
  });

  api.onLlmError((err) => {
    const msg = messages.find((m) => m.id === currentAiId);
    if (msg) msg.content = `**Error:** ${err}`;
    currentAiId = null;
    dom.btnAsk.disabled = false;
    dom.thinkingBar.hidden = true;
    if (isSystemAudioCapturing) {
      setStatus('listening', 'System audio active');
    } else {
      setStatus('idle');
    }
    renderMessages();
  });

  api.onOcrResult((text) => {
    currentScreenText = text;
    dom.ctxOcrStatus?.classList.add('active');
    updateInsights(dom.questionInput.value || text.slice(0, 200));
  });

  // System audio transcription result — auto-send to AI
  api.onTranscription((text) => {
    if (!text?.trim()) return;
    console.log('[SystemAudio] Transcription received:', text.slice(0, 100));
    addTranscriptLine(text, 'interviewer');
    updateInsights(text);

    // If AI is currently responding, queue the transcription
    if (currentAiId) {
      pendingAutoSend = true;
      // Append to existing question input so context isn't lost
      const existing = dom.questionInput.value.trim();
      dom.questionInput.value = existing ? `${existing}\n${text}` : text;
      autoResize();
      return;
    }

    // Auto-send to AI
    dom.questionInput.value = text;
    autoResize();
    handleSend();
  });

  api.onTriggerAsk(() => handleSend());
  api.onStatus((msg) => setStatus('thinking', msg));
}

/* ─── Mic Speech Recognition (Outgoing only) ──────────────────────────────── */

function initMicSpeech() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;

  recognition = new SR();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';

  let micTranscript = '';

  recognition.onstart = () => {
    micTranscript = '';
  };

  recognition.onresult = (event) => {
    let interimTranscript = '';
    let finalTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += transcript;
      } else {
        interimTranscript += transcript;
      }
    }

    const fullTranscript = (micTranscript + finalTranscript + interimTranscript).trim();
    dom.questionInput.value = fullTranscript;
    autoResize();

    if (finalTranscript) {
      micTranscript += finalTranscript;
      addTranscriptLine(finalTranscript.trim(), 'candidate');
      updateInsights(fullTranscript);
    }
  };

  recognition.onend = () => {
    if (isRecording) {
      // Mic was stopped — auto-send the transcript
      isRecording = false;
      dom.btnMic?.classList.remove('recording');
      dom.waveformViz?.classList.remove('active');
      setMeter(dom.meterMic, 0);

      // Auto-send if we have text
      if (dom.questionInput.value.trim()) {
        handleSend();
      }
    }
  };

  recognition.onerror = (e) => {
    console.warn('[Mic] Recognition error:', e.error);
    if (e.error !== 'aborted') {
      isRecording = false;
      dom.btnMic?.classList.remove('recording');
      dom.waveformViz?.classList.remove('active');
    }
  };
}

/**
 * Toggle mic recording — manual click-to-record for outgoing speech.
 * Click 1: start recording. Click 2: stop → auto-send to AI.
 */
function toggleMicRecording() {
  if (!recognition) {
    alert('Speech recognition unavailable in this environment.');
    return;
  }

  if (isRecording) {
    // Stop recording — onend handler will auto-send
    recognition.stop();
    setStatus('thinking', 'Processing speech...');
  } else {
    // Start recording
    isRecording = true;
    dom.btnMic?.classList.add('recording');
    dom.waveformViz?.classList.add('active');
    dom.questionInput.value = '';
    autoResize();
    setStatus('listening', 'Recording...');

    // Start mic audio analysis for meters
    switchAudioDevice();

    try { recognition.start(); } catch { /* already started */ }
  }
}

async function initAudioDevices() {
  try {
    await navigator.mediaDevices.getUserMedia({ audio: true });
    await refreshDeviceList();
    navigator.mediaDevices.addEventListener('devicechange', refreshDeviceList);
  } catch { /* permissions not granted */ }
}

async function refreshDeviceList() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter((d) => d.kind === 'audioinput');
    const current = dom.deviceSelect?.value;
    dom.deviceSelect.innerHTML = inputs.map((d, i) =>
      `<option value="${d.deviceId}">${escapeHtml(d.label || `Mic ${i + 1}`)}</option>`
    ).join('');
    if (current && inputs.some((d) => d.deviceId === current)) {
      dom.deviceSelect.value = current;
    }
  } catch { /* ignore */ }
}

async function switchAudioDevice() {
  const deviceId = dom.deviceSelect?.value;
  if (!deviceId) return;
  stopAudioAnalysis();
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: { exact: deviceId } },
    });
    startAudioAnalysis(mediaStream);
  } catch {
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      startAudioAnalysis(mediaStream);
    } catch { /* fallback failed */ }
  }
}

function startAudioAnalysis(stream) {
  if (!stream) return;
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  analyser = audioContext.createAnalyser();
  analyser.fftSize = 256;
  const source = audioContext.createMediaStreamSource(stream);
  source.connect(analyser);
  mediaStream = stream;
  runMeterLoop();
}

function stopAudioAnalysis() {
  if (meterRaf) cancelAnimationFrame(meterRaf);
  meterRaf = null;
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = null;
  }
  analyser = null;
}

function runMeterLoop() {
  if (!analyser) return;
  const data = new Uint8Array(analyser.frequencyBinCount);

  const tick = () => {
    if (!analyser) return;
    analyser.getByteFrequencyData(data);
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    const level = Math.min(100, (avg / 128) * 100);

    if (isRecording || isSystemAudioCapturing) {
      setMeter(dom.meterMic, isRecording ? level : 0);
      setMeter(dom.meterSys, isSystemAudioCapturing ? level * 0.8 + Math.random() * 8 : 0);
      setMeter(dom.meterBt, level * 0.25 + Math.random() * 5);
      setMeter(dom.meterHs, level * 0.6);
      setMeter(dom.meterScr, level * 0.15 + Math.random() * 4);
      updateWaveform(data);
      dom.waveformViz?.classList.add('active');
    }

    meterRaf = requestAnimationFrame(tick);
  };
  tick();
}

function setMeter(el, pct) {
  if (el) el.style.width = `${Math.max(0, Math.min(100, pct))}%`;
}

function updateWaveform(data) {
  const bars = dom.waveformViz?.querySelectorAll('.waveform-viz__bar');
  if (!bars?.length) return;
  const step = Math.floor(data.length / bars.length);
  bars.forEach((bar, i) => {
    const val = data[i * step] / 255;
    bar.style.transform = `scaleY(${0.3 + val * 2.2})`;
  });
}

function setMicMode(mode) {
  micMode = mode;
  // Voice command mode: continuous mic listening for commands
  if (mode === 'voice-cmd') {
    startVoiceCommandMode();
    return;
  }
  dom.btnMic?.classList.toggle('active', mode === 'continuous' || mode === 'stt');
}

/* ─── Voice Command Mode ───────────────────────────────────────────────────── */

function startVoiceCommandMode() {
  if (!recognition) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const vcRecog = new SR();
  vcRecog.continuous = true;
  vcRecog.interimResults = false;
  vcRecog.lang = 'en-US';

  vcRecog.onresult = (event) => {
    const cmd = event.results[event.results.length - 1][0].transcript.toLowerCase().trim();
    console.log('[VoiceCmd]', cmd);

    if (cmd.includes('send') || cmd.includes('submit')) {
      handleSend();
    } else if (cmd.includes('capture') || cmd.includes('screenshot')) {
      captureScreen();
    } else if (cmd.includes('clear')) {
      clearContext();
    } else if (cmd.includes('stop') || cmd.includes('exit')) {
      vcRecog.stop();
      setMicMode('manual');
    } else if (cmd.includes('start system') || cmd.includes('listen')) {
      startSystemAudioCapture();
    } else if (cmd.includes('stop system') || cmd.includes('stop listening')) {
      stopSystemAudioCapture();
    }
  };

  vcRecog.onend = () => {
    if (micMode === 'voice-cmd') {
      try { vcRecog.start(); } catch { /* */ }
    }
  };

  try { vcRecog.start(); } catch { /* */ }
}

/* ─── System Audio Capture (Incoming sound → STT → Auto-reply) ─────────────── */

/**
 * Toggle system audio capture on/off.
 */
function toggleSystemAudioCapture() {
  if (isSystemAudioCapturing) {
    stopSystemAudioCapture();
  } else {
    startSystemAudioCapture();
  }
}

// ─── System Audio Capture State Extensions ───────────────────────────────────
let wasSpeechDetectedInChunk = false;
let chunkStartTime = Date.now();
let systemAudioQueue = [];

/**
 * Start capturing system/desktop audio using Electron's desktopCapturer.
 * This captures ALL system sounds (Google Meet, YouTube, etc.) — NOT the mic.
 * Audio is recorded in chunks using VAD (voice activity detection) and
 * sent to the main process for STT transcription, then auto-sent to AI.
 */
async function startSystemAudioCapture() {
  if (isSystemAudioCapturing) return;

  try {
    // Get screen sources for system audio capture
    const sources = await api.getScreenSources();
    if (!sources?.length) {
      alert('No screen sources available for system audio capture.');
      return;
    }

    // Use the entire screen source for system audio
    const screenSource = sources.find(s => s.name === 'Entire Screen' || s.name === 'Entire screen') || sources[0];

    // Request system audio via desktopCapturer constraints
    systemAudioStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: screenSource.id,
        },
      },
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: screenSource.id,
          maxWidth: 1,
          maxHeight: 1,
          maxFrameRate: 1,
        },
      },
    });

    // Stop the video track — we only need audio
    systemAudioStream.getVideoTracks().forEach(t => t.stop());

    // Verify we have audio tracks
    const audioTracks = systemAudioStream.getAudioTracks();
    if (!audioTracks.length) {
      throw new Error('No audio tracks available from system audio capture.');
    }

    // Create audio-only stream
    const audioOnlyStream = new MediaStream(audioTracks);

    // Set up AudioContext for VAD (voice activity detection)
    systemAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    systemAudioAnalyser = systemAudioContext.createAnalyser();
    systemAudioAnalyser.fftSize = 512;
    const source = systemAudioContext.createMediaStreamSource(audioOnlyStream);
    source.connect(systemAudioAnalyser);

    // Start MediaRecorder for capturing audio chunks
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';

    systemAudioRecorder = new MediaRecorder(audioOnlyStream, {
      mimeType,
      audioBitsPerSecond: 64000,
    });

    systemAudioChunks = [];
    chunkStartTime = Date.now();
    wasSpeechDetectedInChunk = false;

    systemAudioRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        systemAudioChunks.push(e.data);
      }
    };

    systemAudioRecorder.onstop = async () => {
      // Process the recorded chunks only if speech was actually detected
      if (systemAudioChunks.length > 0 && wasSpeechDetectedInChunk) {
        const blob = new Blob(systemAudioChunks, { type: mimeType });
        systemAudioChunks = [];
        queueSystemAudioChunk(blob, mimeType);
      } else {
        systemAudioChunks = [];
      }

      // Restart recording if still capturing
      if (isSystemAudioCapturing && systemAudioRecorder && systemAudioStream?.active) {
        try {
          systemAudioRecorder.start();
          chunkStartTime = Date.now();
          wasSpeechDetectedInChunk = false;
        } catch { /* stream ended */ }
      }
    };

    // Start recording
    systemAudioRecorder.start();
    chunkStartTime = Date.now();
    wasSpeechDetectedInChunk = false;
    isSystemAudioCapturing = true;

    // Update UI
    dom.btnSystemAudio?.classList.add('recording');
    dom.waveformViz?.classList.add('active');
    setStatus('listening', 'System audio active — listening for interviewer...');

    // Start VAD loop: monitors audio levels and triggers chunk processing
    startSystemAudioVAD();

    // Start meter visualization for system audio
    startSystemAudioMeterLoop();

    console.log('[SystemAudio] Capture started successfully');

  } catch (err) {
    console.error('[SystemAudio] Failed to start capture:', err);
    alert(`Failed to capture system audio: ${err.message}\n\nMake sure your system allows audio capture.`);
    stopSystemAudioCapture();
  }
}

/**
 * Stop system audio capture and clean up resources.
 */
function stopSystemAudioCapture() {
  isSystemAudioCapturing = false;
  pendingAutoSend = false;
  systemAudioQueue = [];

  if (systemVadTimeout) {
    clearTimeout(systemVadTimeout);
    systemVadTimeout = null;
  }

  if (systemAudioRecorder && systemAudioRecorder.state !== 'inactive') {
    try { systemAudioRecorder.stop(); } catch { /* */ }
  }
  systemAudioRecorder = null;

  if (systemAudioStream) {
    systemAudioStream.getTracks().forEach(t => t.stop());
    systemAudioStream = null;
  }

  if (systemAudioContext) {
    systemAudioContext.close().catch(() => {});
    systemAudioContext = null;
  }
  systemAudioAnalyser = null;
  systemAudioChunks = [];
  isProcessingSystemAudio = false;

  dom.btnSystemAudio?.classList.remove('recording');
  setMeter(dom.meterSys, 0);
  setStatus('idle');

  console.log('[SystemAudio] Capture stopped');
}

/**
 * VAD (Voice Activity Detection) loop for system audio.
 * Monitors audio levels and triggers chunk processing when speech is detected
 * followed by silence.
 */
function startSystemAudioVAD() {
  if (!systemAudioAnalyser || !isSystemAudioCapturing) return;

  const data = new Uint8Array(systemAudioAnalyser.frequencyBinCount);
  let isSpeaking = false;
  let speechStartTime = 0;
  let silenceStartTime = 0;

  const vadTick = () => {
    if (!isSystemAudioCapturing || !systemAudioAnalyser) return;

    systemAudioAnalyser.getByteFrequencyData(data);
    const avg = data.reduce((a, b) => a + b, 0) / data.length;

    // Update system audio meter
    setMeter(dom.meterSys, Math.min(100, (avg / 128) * 100));

    if (avg > SYSTEM_AUDIO_SILENCE_THRESHOLD) {
      // Sound detected
      silenceStartTime = 0; // Reset silence timer when active speech/sound is heard
      wasSpeechDetectedInChunk = true;
      if (!isSpeaking) {
        isSpeaking = true;
        speechStartTime = Date.now();
      }
    } else if (isSpeaking) {
      // Silence after speech
      if (!silenceStartTime) {
        silenceStartTime = Date.now();
      }

      const silenceDuration = Date.now() - silenceStartTime;
      const speechDuration = Date.now() - speechStartTime;

      // Process chunk after sustained silence following speech
      if (silenceDuration >= SYSTEM_AUDIO_SILENCE_DURATION && 
          speechDuration >= SYSTEM_AUDIO_MIN_CHUNK_MS) {
        isSpeaking = false;
        silenceStartTime = 0;

        // Stop recorder to trigger ondataavailable + onstop
        if (systemAudioRecorder && systemAudioRecorder.state === 'recording') {
          systemAudioRecorder.stop();
        }
      }
    } else {
      // Not speaking and no speech detected yet in current chunk
      const chunkDuration = Date.now() - chunkStartTime;
      if (chunkDuration > 6000) {
        // 6 seconds of pure silence, restart recorder to discard silent buffer
        chunkStartTime = Date.now();
        wasSpeechDetectedInChunk = false;
        if (systemAudioRecorder && systemAudioRecorder.state === 'recording') {
          systemAudioRecorder.stop();
        }
      }
    }

    // Force process after max chunk duration
    if (isSpeaking && (Date.now() - speechStartTime) >= SYSTEM_AUDIO_MAX_CHUNK_MS) {
      isSpeaking = false;
      silenceStartTime = 0;
      if (systemAudioRecorder && systemAudioRecorder.state === 'recording') {
        systemAudioRecorder.stop();
      }
    }

    if (isSystemAudioCapturing) {
      systemVadTimeout = setTimeout(vadTick, 100); // Check every 100ms
    }
  };

  vadTick();
}

/**
 * Start a visualization meter loop specifically for system audio.
 */
function startSystemAudioMeterLoop() {
  if (!systemAudioAnalyser) return;
  const data = new Uint8Array(systemAudioAnalyser.frequencyBinCount);

  const tick = () => {
    if (!isSystemAudioCapturing || !systemAudioAnalyser) return;
    systemAudioAnalyser.getByteFrequencyData(data);
    updateWaveform(data);
    requestAnimationFrame(tick);
  };
  tick();
}

/**
 * Decode and resample an audio ArrayBuffer to 16kHz mono Float32 PCM.
 */
async function resampleAudioTo16kHz(arrayBuffer) {
  const tempCtx = new (window.AudioContext || window.webkitAudioContext)();
  const decodedBuffer = await tempCtx.decodeAudioData(arrayBuffer);
  
  const targetSampleRate = 16000;
  const offlineCtx = new OfflineAudioContext(
    1,
    Math.ceil(decodedBuffer.duration * targetSampleRate),
    targetSampleRate
  );
  
  const source = offlineCtx.createBufferSource();
  source.buffer = decodedBuffer;
  source.connect(offlineCtx.destination);
  source.start();
  
  const resampledBuffer = await offlineCtx.startRendering();
  
  // Close the temp context to release resources
  tempCtx.close().catch(() => {});
  
  return resampledBuffer.getChannelData(0);
}

/**
 * Queue system audio chunks for processing sequentially.
 */
function queueSystemAudioChunk(blob, mimeType) {
  if (!isListening) return; // Skip if assistant is paused
  if (blob.size < 1000) return;
  systemAudioQueue.push({ blob, mimeType });
  processSystemAudioQueue();
}

/**
 * Process a queued system audio chunk.
 */
async function processSystemAudioQueue() {
  if (isProcessingSystemAudio || systemAudioQueue.length === 0) return;
  isProcessingSystemAudio = true;
  
  const { blob } = systemAudioQueue.shift();
  setStatus('thinking', 'Transcribing system audio...');

  try {
    const arrayBuffer = await blob.arrayBuffer();
    const Float32PCM = await resampleAudioTo16kHz(arrayBuffer);

    // Send as ArrayBuffer for correct IPC serialization
    const result = await api.transcribeAudio(Float32PCM.buffer, 'audio/pcm-f32');

    if (!result.success) {
      console.warn('[SystemAudio] Transcription failed:', result.error);
    }
  } catch (err) {
    console.error('[SystemAudio] Processing error:', err);
  } finally {
    isProcessingSystemAudio = false;
    if (isSystemAudioCapturing && !currentAiId) {
      setStatus('listening', 'System audio active');
    }
    processSystemAudioQueue(); // Process next chunk in queue
  }
}

async function captureWebcam() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    const track = stream.getVideoTracks()[0];
    const img = document.createElement('canvas');
    const video = document.createElement('video');
    video.srcObject = stream;
    await video.play();
    img.width = video.videoWidth;
    img.height = video.videoHeight;
    img.getContext('2d').drawImage(video, 0, 0);
    track.stop();
    messages.push({
      id: Date.now(),
      role: 'user',
      content: `![Webcam capture](${img.toDataURL('image/jpeg', 0.8)})`,
      isMarkdown: true,
    });
    renderMessages();
  } catch {
    alert('Camera access denied or unavailable.');
  }
}

/* ─── Speaker Detection ────────────────────────────────────────────────────── */

function detectSpeaker(text) {
  const lower = text.toLowerCase();
  if (/\b(i |my |we |our |i've|i'd|i'm)\b/.test(lower)) return 'candidate';
  if (/\b(you |your |tell me|describe|explain|how would|what is|can you)\b/.test(lower)) return 'interviewer';
  return 'unknown';
}

function addTranscriptLine(text, speaker) {
  if (!text.trim() || !dom.transcriptFeed) return;
  const line = document.createElement('div');
  line.className = `transcript-line transcript-line--${speaker}`;
  line.textContent = text.slice(0, 120);
  dom.transcriptFeed.appendChild(line);
  dom.transcriptFeed.scrollTop = dom.transcriptFeed.scrollHeight;
  while (dom.transcriptFeed.children.length > 30) {
    dom.transcriptFeed.removeChild(dom.transcriptFeed.firstChild);
  }
}

function setStatus(state, text) {
  dom.statusPill.className = `status-pill status-pill--${state}`;
  const labels = {
    listening: 'Listening',
    thinking: 'Thinking',
    answering: 'Answering',
    paused: 'Paused',
    idle: 'Ready',
    recording: 'Recording',
  };
  dom.statusText.textContent = text || labels[state] || 'Ready';
  if (state === 'thinking') dom.thinkingBar.hidden = false;
}

function autoResize() {
  dom.questionInput.style.height = 'auto';
  dom.questionInput.style.height = Math.min(dom.questionInput.scrollHeight, 160) + 'px';
}

/* ─── Insights ─────────────────────────────────────────────────────────────── */

function updateInsights(question) {
  if (!question?.trim()) return;

  dom.insightQuestion.textContent = question.slice(0, 200);

  let detectedType = 'technical';
  for (const [type, pattern] of Object.entries(QUESTION_TYPES)) {
    if (pattern.test(question)) { detectedType = type; break; }
  }

  dom.insightType?.querySelectorAll('.type-pill').forEach((pill) => {
    pill.classList.toggle('active', pill.dataset.type === detectedType);
  });

  const confidence = Math.min(95, 55 + question.split(/\s+/).length * 3);
  dom.confidenceFill.style.width = `${confidence}%`;
  dom.confidenceText.textContent = `${confidence}%`;

  const keywords = question.match(/\b[A-Z][a-z]+(?:\.js|Script)?|\b[A-Z]{2,}\b/g) || [];
  const unique = [...new Set(keywords.map((k) => k.toLowerCase()))].slice(0, 6);
  dom.insightKeywords.innerHTML = unique.length
    ? unique.map((k) => `<span class="tag tag--skill">${escapeHtml(k)}</span>`).join('')
    : '<span class="hint">—</span>';

  const followups = {
    behavioral: 'May ask for metrics or specific outcomes',
    coding: 'May ask to optimize or add edge cases',
    system: 'May ask about trade-offs and scaling',
    hr: 'May ask about timeline and expectations',
    managerial: 'May ask about conflict resolution',
    technical: 'May ask for deeper explanation',
  };
  dom.insightFollowup.textContent = followups[detectedType] || '—';
}

/* ─── Chat ─────────────────────────────────────────────────────────────────── */

async function handleSend() {
  const question = dom.questionInput.value.trim();
  
  // Check if we have anything to send: either new question, screen text, or an unsent user message at the end of history
  const hasUnsentUserMsg = messages.length > 0 && messages[messages.length - 1].role === 'user';
  if (!question && !currentScreenText && !hasUnsentUserMsg) return;

  const startTime = performance.now();
  dom.btnAsk.disabled = true;
  setStatus('thinking');

  if (question || (!hasUnsentUserMsg && currentScreenText)) {
    messages.push({ id: Date.now(), role: 'user', content: question || '[Screen content]' });
  }
  
  currentAiId = Date.now() + 1;
  messages.push({ id: currentAiId, role: 'ai', content: '' });

  totalTokens += Math.ceil(((question || '').length + currentScreenText.length) / 4);
  dom.tokenBadge.textContent = `${totalTokens} tok`;

  renderMessages();
  if (question) {
    updateInsights(question);
  }

  dom.questionInput.value = '';
  autoResize();

  setStatus('answering');

  // Map history to include full file content if present
  const historyToSend = messages.slice(0, -1).map(msg => {
    if (msg.fullFileContent) {
      // Extract file name from the markdown content
      const fileHeader = msg.content.split('\n')[0] || '';
      return {
        role: msg.role,
        content: `${fileHeader}\n\n\`\`\`\n${msg.fullFileContent}\n\`\`\``
      };
    }
    return { role: msg.role, content: msg.content };
  });

  await api.askLLM({ 
    question: question || '', 
    screenText: currentScreenText, 
    conversationHistory: historyToSend 
  });

  dom.latencyBadge.textContent = `${Math.round(performance.now() - startTime)} ms`;
}

function renderMessages() {
  if (!messages.length) {
    dom.chat.innerHTML = `
      <div class="chat__empty">
        <div class="chat__empty-icon">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="url(#grad)" stroke-width="1.5">
            <defs><linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#00D4AA"/><stop offset="100%" stop-color="#EC4899"/>
            </linearGradient></defs>
            <path d="M12 2a3 3 0 00-3 3v7a3 3 0 006 0V5a3 3 0 00-3-3z"/>
            <path d="M19 10v2a7 7 0 01-14 0v-2M12 19v3"/>
          </svg>
        </div>
        <p>Listening for interview questions</p>
        <span class="hint">Speak naturally or use the composer below</span>
      </div>`;
    return;
  }

  dom.chat.innerHTML = messages.map((msg) => {
    const isUser = msg.role === 'user';
    const isStreaming = !isUser && msg.id === currentAiId && !msg.content;

    if (isStreaming) {
      return `<div class="msg msg--ai" data-msg-id="${msg.id}"><span class="msg__role">Assistant</span><div class="typing-indicator"><span></span><span></span><span></span></div></div>`;
    }

    if (msg.type === 'voice') {
      return `
        <div class="msg msg--user" data-msg-id="${msg.id}">
          <span class="msg__role">You</span>
          <div class="msg__voice">🎤 Voice message</div>
        </div>`;
    }

    const content = isUser && !msg.isMarkdown
      ? escapeHtml(msg.content)
      : renderAiContent(msg.content);

    return `
      <div class="msg msg--${isUser ? 'user' : 'ai'}" data-msg-id="${msg.id}">
        <span class="msg__role">${isUser ? 'You' : 'Assistant'}</span>
        <div class="msg__bubble">${content}</div>
      </div>`;
  }).join('');

  enhanceCodeBlocks();
  dom.chat.scrollTop = dom.chat.scrollHeight;
}

function enhanceCodeBlocksForElement(element) {
  element.querySelectorAll('pre code').forEach((block) => {
    if (typeof hljs !== 'undefined') {
      hljs.highlightElement(block);
    }
    const pre = block.closest('pre');
    if (!pre || pre.querySelector('.code-block__header')) return;

    const langMatch = block.className.match(/language-(\w+)/);
    const lang = langMatch ? langMatch[1] : 'code';

    const header = document.createElement('div');
    header.className = 'code-block__header';
    header.innerHTML = `
      <span class="code-block__lang">${escapeHtml(lang)}</span>
      <div class="code-block__actions">
        <button class="code-block__btn" data-action="copy">Copy</button>
        <button class="code-block__btn" data-action="expand">Expand</button>
        <button class="code-block__btn" data-action="download">Download</button>
        <button class="code-block__btn" data-action="wrap">Wrap</button>
      </div>`;
    pre.insertBefore(header, block);

    header.querySelectorAll('.code-block__btn').forEach((btn) => {
      btn.addEventListener('click', () => handleCodeAction(btn, pre, block, lang));
    });
  });
}

function renderAiContent(text) {
  if (!text) return '';

  const starMatch = STAR_SECTIONS.some((s) => s.pattern.test(text));
  const codingMatch = CODING_SECTIONS.some((s) => s.pattern.test(text));

  if (starMatch) return renderStarCards(text);
  if (codingMatch) return renderCodingPanels(text);
  return marked.parse(text);
}

function renderStarCards(text) {
  const cards = STAR_SECTIONS.map(({ key, label, pattern }) => {
    const m = text.match(pattern);
    if (!m?.[1]?.trim()) return '';
    return `
      <div class="star-card star-card--${key}">
        <div class="star-card__label">${label}</div>
        <div>${marked.parse(m[1].trim())}</div>
      </div>`;
  }).filter(Boolean).join('');

  if (cards) return `<div class="star-cards">${cards}</div>`;
  return marked.parse(text);
}

function renderCodingPanels(text) {
  let html = marked.parse(text);
  const panels = CODING_SECTIONS.map(({ key, label, pattern }) => {
    const m = text.match(pattern);
    if (!m?.[1]?.trim()) return '';
    return `
      <div class="coding-panel coding-panel--${key}">
        <div class="coding-panel__label">${label}</div>
        <div>${marked.parse(m[1].trim())}</div>
      </div>`;
  }).filter(Boolean).join('');

  if (panels) {
    html = html.replace(/\*\*(?:Problem|Approach|Complexity|Test Cases?|Optimization)[^*]*\*\*[\s\S]*?(?=\*\*|$)/gi, '');
    html = `<div class="coding-panels">${panels}</div>${html}`;
  }
  return html;
}

function enhanceCodeBlocks() {
  dom.chat.querySelectorAll('pre code').forEach((block) => {
    if (typeof hljs !== 'undefined') {
      hljs.highlightElement(block);
    }
    const pre = block.closest('pre');
    if (!pre || pre.querySelector('.code-block__header')) return;

    const langMatch = block.className.match(/language-(\w+)/);
    const lang = langMatch ? langMatch[1] : 'code';

    const header = document.createElement('div');
    header.className = 'code-block__header';
    header.innerHTML = `
      <span class="code-block__lang">${escapeHtml(lang)}</span>
      <div class="code-block__actions">
        <button class="code-block__btn" data-action="copy">Copy</button>
        <button class="code-block__btn" data-action="expand">Expand</button>
        <button class="code-block__btn" data-action="download">Download</button>
        <button class="code-block__btn" data-action="wrap">Wrap</button>
      </div>`;
    pre.insertBefore(header, block);

    header.querySelectorAll('.code-block__btn').forEach((btn) => {
      btn.addEventListener('click', () => handleCodeAction(btn, pre, block, lang));
    });
  });
}

function handleCodeAction(btn, pre, code, lang) {
  const action = btn.dataset.action;
  if (action === 'copy') {
    navigator.clipboard.writeText(code.textContent);
    btn.textContent = 'Copied';
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  }
  if (action === 'expand') {
    pre.classList.toggle('expanded');
    btn.textContent = pre.classList.contains('expanded') ? 'Collapse' : 'Expand';
  }
  if (action === 'download') {
    const blob = new Blob([code.textContent], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `snippet.${lang === 'code' ? 'txt' : lang}`;
    a.click();
  }
  if (action === 'wrap') {
    pre.classList.toggle('wrap');
    btn.textContent = pre.classList.contains('wrap') ? 'No Wrap' : 'Wrap';
  }
}

/* ─── Toolbar Actions ──────────────────────────────────────────────────────── */

async function captureScreen() {
  setStatus('thinking', 'Capturing...');
  await api.captureScreen();
  dom.ctxScreenshotStatus?.classList.add('active');
  setStatus('listening');
}

function toggleListening() {
  isListening = !isListening;
  const btn = document.getElementById('tb-pause');
  if (isListening) {
    btn?.classList.remove('active');
    if (isRecording) recognition?.start();
    setStatus('listening');
  } else {
    btn?.classList.add('active');
    recognition?.stop();
    setStatus('paused');
  }
}

function toggleLiveMonitoring() {
  isLiveMonitoring = !isLiveMonitoring;
  const btn = document.getElementById('tb-screen');
  if (isLiveMonitoring) {
    btn?.classList.add('active');
    liveInterval = setInterval(() => api.captureScreen(), 2500);
  } else {
    btn?.classList.remove('active');
    clearInterval(liveInterval);
    liveInterval = null;
  }
}

function clearContext() {
  currentScreenText = '';
  dom.questionInput.value = '';
  dom.ctxOcrStatus?.classList.remove('active');
  dom.ctxScreenshotStatus?.classList.remove('active');
  dom.insightQuestion.textContent = '—';
  dom.confidenceFill.style.width = '0%';
  dom.confidenceText.textContent = '—%';
  dom.insightKeywords.innerHTML = '';
  dom.insightFollowup.textContent = '—';
}

function exportChat() {
  const text = messages.map((m) => `## ${m.role === 'user' ? 'You' : 'Assistant'}\n\n${m.content}`).join('\n\n---\n\n');
  const blob = new Blob([text], { type: 'text/markdown' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ibypass-chat-${Date.now()}.md`;
  a.click();
}

async function pasteClipboard(mode = 'text') {
  try {
    if (mode === 'image') {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          const url = URL.createObjectURL(blob);
          messages.push({ id: Date.now(), role: 'user', content: `![Clipboard image](${url})`, isMarkdown: true });
          renderMessages();
          return;
        }
      }
    }
    const text = await navigator.clipboard.readText();
    if (mode === 'code') {
      dom.questionInput.value = '```\n' + text + '\n```';
    } else {
      dom.questionInput.value = text;
    }
    autoResize();
  } catch {
    alert('Clipboard access denied.');
  }
}

function handleDrop(e) {
  e.preventDefault();
  dom.composer?.classList.remove('drag-over');
  const file = e.dataTransfer.files?.[0];
  if (file) handleFileAttach(file, file.type.startsWith('image/') ? 'image' : 'file');
}

async function handleFileAttach(file, type) {
  if (!file) return;

  if (type === 'image') {
    const url = URL.createObjectURL(file);
    messages.push({
      id: Date.now(),
      role: 'user',
      content: `![${file.name}](${url})`,
      isMarkdown: true,
    });
    renderMessages();
  } else if (type === 'audio') {
    messages.push({ id: Date.now(), role: 'user', type: 'voice', content: file.name });
    renderMessages();
    // Read audio file and send to STT
    try {
      const arrayBuffer = await file.arrayBuffer();
      setStatus('thinking', 'Transcribing audio...');
      const Float32PCM = await resampleAudioTo16kHz(arrayBuffer);
      const result = await api.transcribeAudio(Float32PCM, 'audio/pcm-f32');
      if (result.success && result.text) {
        dom.questionInput.value = result.text;
        autoResize();
        handleSend();
      } else {
        setStatus('idle');
      }
    } catch (err) {
      console.error('[FileAttach] Audio transcription failed:', err);
      setStatus('idle');
    }
  } else {
    // PDF, DOCX, TXT or general code files
    try {
      setStatus('thinking', `Parsing ${file.name}...`);
      const result = await api.parseFile(file.path);
      setStatus('idle');
      
      if (result.success) {
        // Truncate display to avoid massive bubble in UI, but keep full content for LLM
        const displayLimit = 2000;
        let displayContent = result.text;
        if (result.text.length > displayLimit) {
          displayContent = result.text.slice(0, displayLimit) + '\n\n... (content truncated in chat bubble but sent fully to AI)';
        }

        messages.push({
          id: Date.now(),
          role: 'user',
          content: `📎 **Attached File:** ${file.name}\n\n\`\`\`\n${displayContent}\n\`\`\``,
          // Store full text in a separate field so that handleSend can include it fully
          fullFileContent: result.text,
          isMarkdown: true,
        });
        renderMessages();
      } else {
        alert(`Failed to parse file: ${result.error || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('[FileAttach] Parsing failed:', err);
      messages.push({
        id: Date.now(),
        role: 'user',
        content: `📎 **Attached File (parsing failed):** ${file.name}`,
        isMarkdown: true,
      });
      renderMessages();
      setStatus('idle');
    }
  }
}

function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

init();
