'use strict';

/**
 * overlay.js — iBypass Interview HUD
 * Improvements implemented:
 *  1.  "Likely follow-up questions" removed entirely
 *  2.  Transcription section collapsed by default; expand/collapse via icon
 *  3.  Mic records → attaches to composer → user sends manually
 *  4.  Toolbar de-duplicated; proper SVG icons (no emoji)
 *  5.  Screenshots attach to composer first; send → AI (no direct OCR); full + selectable
 *  6.  AI Assistant section mode-pills removed from header; collapse/expand button added
 *  7.  Smart auto-scroll: auto-scroll only when user is at bottom; pause if scrolled up
 *  8.  Fast response: no extra captures on auto-interview flow unless context is stale
 *  9.  Full audit: dead code removed, features wired up
 * 10.  Settings: extra-info section added; all context wired to AI properly
 */

const api = window.iBypass;
const CATALOG = window.PROVIDER_CATALOG;

if (typeof marked !== 'undefined') {
  marked.setOptions({ breaks: true, gfm: true });
}

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const dom = {
  appShell:            document.getElementById('app-shell'),
  responsePanel:       document.getElementById('response-panel'),
  listenToggle:        document.getElementById('listen-toggle'),
  micToggle:           document.getElementById('mic-toggle'),
  contextChips:        document.getElementById('context-chips'),
  chatMode:            document.getElementById('chat-mode'),
  btnTogglePanel:      document.getElementById('btn-toggle-panel'),
  panelToggleIcon:     document.getElementById('panel-toggle-icon'),
  btnToggleModes:      document.getElementById('btn-toggle-modes'),
  modesToggleIcon:     document.getElementById('modes-toggle-icon'),
  btnToggleChat:       document.getElementById('btn-toggle-chat'),
  chatToggleIcon:      document.getElementById('chat-toggle-icon'),
  chatSection:         document.getElementById('chat-section'),
  btnToggleTranscript: document.getElementById('btn-toggle-transcript'),
  transcriptStrip:     document.getElementById('transcript-strip'),
  transcriptToggleIcon:document.getElementById('transcript-toggle-icon'),
  chat:                document.getElementById('chat'),
  composer:            document.getElementById('composer'),
  questionInput:       document.getElementById('question-input'),
  btnAsk:              document.getElementById('btn-ask'),
  pendingAttachments:  document.getElementById('pending-attachments'),
  statusPill:          document.getElementById('status-pill'),
  statusText:          document.getElementById('status-text'),
  thinkingBar:         document.getElementById('thinking-bar'),
  latencyBadge:        document.getElementById('latency-badge'),
  tokenBadge:          document.getElementById('token-badge'),
  sessionTimer:        document.getElementById('session-timer'),
  headerModel:         document.getElementById('header-model'),
  transcriptFeed:      document.getElementById('transcript-feed'),
  regionSelector:      document.getElementById('region-selector'),
  regionBox:           document.getElementById('region-box'),
  regionCancel:        document.getElementById('region-cancel'),
  fileImage:           document.getElementById('file-image'),
  filePdf:             document.getElementById('file-pdf'),
  fileDocx:            document.getElementById('file-docx'),
  fileTxt:             document.getElementById('file-txt'),
  fileAudio:           document.getElementById('file-audio'),
};

// ─── State ────────────────────────────────────────────────────────────────────
let messages          = [];
let currentAiId       = null;
let pendingAutoSend   = false;
let isRecording       = false;
let isListening       = false;
let config            = {};
let sessionStart      = Date.now();
let totalTokens       = 0;
let panelExpanded     = false;
let modesExpanded     = true;
let chatExpanded      = true;
let chatMode          = 'interview';
let openDropdown      = null;
let showTranscript    = false;

// Region screenshot
let pendingRegionCrop   = null;
let displayScaleFactor  = 1;

// Pending composer attachments (attach first, then send)
let pendingImages     = [];          // { name, dataUrl, base64, mimeType }
let attachmentContext = [];          // { name, content, type } — text context for AI

// System audio state
let isSystemAudioCapturing  = false;
let systemAudioStream       = null;
let systemAudioRecorder     = null;
let systemAudioContext      = null;
let systemAudioAnalyser     = null;
let systemVadTimeout        = null;
let systemAudioChunks       = [];
let systemAudioQueue        = [];
let isProcessingSystemAudio = false;
let wasSpeechDetectedInChunk = false;
let chunkStartTime          = Date.now();

// User-scroll tracking for smart auto-scroll
let userScrolledUp = false;

// System audio config
const SYS_SILENCE_THRESHOLD = 15;
const SYS_SILENCE_DURATION  = 1500;
const SYS_MIN_CHUNK_MS      = 800;
const SYS_MAX_CHUNK_MS      = 30000;

const PANEL_WIDTH             = 680;
const PANEL_COLLAPSED_HEIGHT  = 56;
const PANEL_EXPANDED_HEIGHT   = 560;

const MIC_SILENCE_THRESHOLD = 12;
const MIC_SILENCE_DURATION  = 1200;
const MIC_MIN_CHUNK_MS      = 600;

// ─── Init ─────────────────────────────────────────────────────────────────────
function init() {
  loadConfig();
  bindWindowControls();
  bindEvents();
  bindIpc();
  initSessionTimer();
  initChatModes();
  collapsePanel();
  setStatus('idle');
}

async function applyLaunchConfig() {
  if (config.showTranscript && dom.transcriptStrip) {
    dom.transcriptStrip.hidden = false;
  }
  if (config.autoListen && dom.listenToggle) {
    dom.listenToggle.checked = true;
    isListening = true;
    await startSystemAudioCapture();
  }
}

function bindWindowControls() {
  document.getElementById('tb-minimize')?.addEventListener('click', () => api.minimize());
  document.getElementById('tb-close')?.addEventListener('click', () => api.hide());

  const slider = document.getElementById('tb-opacity-slider');
  slider?.addEventListener('input', (e) => {
    const val = parseInt(e.target.value, 10);
    const opacity = val / 100;
    config.overlayOpacity = opacity;
    api.saveConfig({ overlayOpacity: opacity });
    api.setOpacity(opacity);
    updateOpacityTooltip(val);
  });
}

// ─── Panel expand/collapse ────────────────────────────────────────────────────
function expandPanel() {
  if (panelExpanded) return;
  panelExpanded = true;
  dom.responsePanel.hidden = false;
  dom.panelToggleIcon?.setAttribute('points', '6 15 12 9 18 15');
  api.resizeOverlay(PANEL_WIDTH, PANEL_EXPANDED_HEIGHT);
}

function collapsePanel() {
  panelExpanded = false;
  dom.responsePanel.hidden = true;
  dom.panelToggleIcon?.setAttribute('points', '6 9 12 15 18 9');
  api.resizeOverlay(PANEL_WIDTH, PANEL_COLLAPSED_HEIGHT);
}

function togglePanel() {
  if (panelExpanded) collapsePanel();
  else expandPanel();
}

function toggleModesSection() {
  modesExpanded = !modesExpanded;
  dom.chatMode?.classList.toggle('collapsed', !modesExpanded);
  dom.modesToggleIcon?.setAttribute('points', modesExpanded ? '6 15 12 9 18 15' : '6 9 12 15 18 9');
}

function toggleChatSection() {
  chatExpanded = !chatExpanded;
  dom.chat?.classList.toggle('collapsed', !chatExpanded);
  dom.chatToggleIcon?.setAttribute('points', chatExpanded ? '6 15 12 9 18 15' : '6 9 12 15 18 9');
}

// ─── Chat modes ───────────────────────────────────────────────────────────────
function initChatModes() {
  dom.chatMode?.querySelectorAll('.mode-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      chatMode = pill.dataset.mode || 'interview';
      dom.chatMode.querySelectorAll('.mode-pill').forEach((p) => p.classList.toggle('active', p === pill));
      api.saveConfig({ chatMode });
    });
  });
}

// ─── Transcript toggle (collapsed by default) ─────────────────────────────────
function toggleTranscript() {
  const isHidden = dom.transcriptFeed.hidden;
  dom.transcriptFeed.hidden = !isHidden;
  // Rotate icon: down = collapsed, up = expanded
  dom.transcriptToggleIcon.setAttribute('points', isHidden ? '6 15 12 9 18 15' : '6 9 12 15 18 9');
}

// ─── Config ───────────────────────────────────────────────────────────────────
async function loadConfig() {
  config = await api.getConfig();
  const providerId = normalizeProviderId(config.activeProvider || 'google');
  const cat = CATALOG[providerId];
  const saved = config.providers?.[providerId];

  if (dom.headerModel) {
    dom.headerModel.textContent = saved?.model ? `${cat?.label || ''} · ${saved.model}` : '';
  }

  chatMode = config.chatMode || 'interview';
  showTranscript = !!config.showTranscript;
  dom.chatMode?.querySelectorAll('.mode-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.mode === chatMode);
  });

  updateContextChips();
  const currentOpacity = config.overlayOpacity ?? 0.98;
  const sliderVal = Math.round(currentOpacity * 100);
  const slider = document.getElementById('tb-opacity-slider');
  if (slider) {
    slider.value = sliderVal;
  }
  updateOpacityTooltip(sliderVal);
  if (config.overlayOpacity !== undefined) {
    api.setOpacity(config.overlayOpacity);
  }

  // Sync candidate mic toggle status
  api.getCandidateMicStatus().then((status) => {
    if (status?.success && dom.micToggle) {
      dom.micToggle.checked = status.isActive;
      isRecording = status.isActive;
      updateMicButtonState(status.isActive);
      if (isRecording) {
        setStatus('recording', 'Listening to candidate…');
      }
    }
  }).catch(() => {});

  applyLaunchConfig();
}

function updateOpacityTooltip(percentage) {
  const container = document.querySelector('.opacity-slider-container');
  if (container) {
    container.setAttribute('title', `Opacity: ${percentage}%`);
  }
}

function normalizeProviderId(id) {
  return id === 'gemini' ? 'google' : id;
}

// ─── Context chips ────────────────────────────────────────────────────────────
function updateContextChips() {
  if (!dom.contextChips) return;
  const chips = [
    { id: 'resume',      label: 'Resume',       active: !!config.resumeData },
    { id: 'jd',          label: 'Job Desc',     active: !!config.jobDescription },
    { id: 'audio',       label: 'Audio',        active: isSystemAudioCapturing },
    { id: 'attachments', label: 'Attachments',  active: attachmentContext.length > 0 || pendingImages.length > 0 },
    { id: 'history',     label: 'History',      active: messages.length > 0 },
    { id: 'extra',       label: 'Extra Info',   active: !!(config.extraInfo?.trim()) },
  ];
  dom.contextChips.innerHTML = chips.map((c) =>
    `<span class="context-chip${c.active ? ' active' : ''}" title="${c.label}">${c.label}</span>`
  ).join('');
}

// ─── Status ───────────────────────────────────────────────────────────────────
function setStatus(state, text) {
  if (!dom.statusPill) return;
  dom.statusPill.className = `status-pill status-pill--${state}`;
  const labels = { listening: 'Listening', thinking: 'Thinking', answering: 'Answering', paused: 'Paused', idle: 'Ready', recording: 'Recording' };
  if (dom.statusText) dom.statusText.textContent = text || labels[state] || 'Ready';
  if (state === 'thinking' || state === 'answering') dom.thinkingBar.hidden = false;
  else dom.thinkingBar.hidden = true;
}

// ─── Transparency (removed from HUD — kept for future) ───────────────────────

// ─── Session timer ────────────────────────────────────────────────────────────
function initSessionTimer() {
  const tick = () => {
    const elapsed = Math.floor((Date.now() - sessionStart) / 1000);
    const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const ss = String(elapsed % 60).padStart(2, '0');
    if (dom.sessionTimer) dom.sessionTimer.textContent = `${mm}:${ss}`;
  };
  tick();
  setInterval(tick, 1000);
}

// ─── Auto-resize textarea ─────────────────────────────────────────────────────
function autoResize() {
  dom.questionInput.style.height = 'auto';
  dom.questionInput.style.height = Math.min(dom.questionInput.scrollHeight, 160) + 'px';
}

// ─── Smart auto-scroll ────────────────────────────────────────────────────────
/**
 * Scroll to bottom only if the user hasn't scrolled up.
 * Called during streaming. If user scrolled up, we pause auto-scroll
 * and resume when they scroll back to bottom.
 */
function smartScrollToBottom() {
  const el = dom.chat;
  if (!el) return;
  if (!userScrolledUp) {
    el.scrollTop = el.scrollHeight;
  }
}

function initScrollTracking() {
  dom.chat?.addEventListener('scroll', () => {
    const el = dom.chat;
    // Consider "at bottom" if within 60px of bottom
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    userScrolledUp = !atBottom;
  });
}

// ─── Pending attachments UI ───────────────────────────────────────────────────
function refreshPendingAttachmentsUI() {
  const hasPending = pendingImages.length > 0 || attachmentContext.filter(a => a._pending).length > 0;
  dom.pendingAttachments.hidden = !hasPending;
  if (!hasPending) return;

  const chips = [];
  pendingImages.forEach((img, idx) => {
    chips.push(`
      <div class="attach-chip">
        <img class="attach-chip__thumb" src="${img.dataUrl}" alt="${escapeHtml(img.name)}">
        <span class="attach-chip__name">${escapeHtml(img.name)}</span>
        <button class="attach-chip__remove" data-type="image" data-idx="${idx}" title="Remove">
          <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>`);
  });
  attachmentContext.filter(a => a._pending).forEach((att, idx) => {
    chips.push(`
      <div class="attach-chip">
        <svg class="attach-chip__icon" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg>
        <span class="attach-chip__name">${escapeHtml(att.name)}</span>
        <button class="attach-chip__remove" data-type="context" data-idx="${idx}" title="Remove">
          <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>`);
  });
  dom.pendingAttachments.innerHTML = chips.join('');

  dom.pendingAttachments.querySelectorAll('.attach-chip__remove').forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.type;
      const idx = parseInt(btn.dataset.idx, 10);
      if (type === 'image') pendingImages.splice(idx, 1);
      if (type === 'context') {
        const pending = attachmentContext.filter(a => a._pending);
        const toRemove = pending[idx];
        const globalIdx = attachmentContext.indexOf(toRemove);
        if (globalIdx >= 0) attachmentContext.splice(globalIdx, 1);
      }
      refreshPendingAttachmentsUI();
      updateContextChips();
    });
  });
}

// ─── Bind events ─────────────────────────────────────────────────────────────
function bindEvents() {
  // Send
  dom.btnAsk?.addEventListener('click', handleSend);
  dom.questionInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  });
  dom.questionInput?.addEventListener('input', autoResize);

  // Panel controls
  dom.btnTogglePanel?.addEventListener('click', togglePanel);
  dom.btnToggleModes?.addEventListener('click', toggleModesSection);
  dom.btnToggleChat?.addEventListener('click', toggleChatSection);
  dom.btnToggleTranscript?.addEventListener('click', toggleTranscript);
  document.getElementById('btn-export')?.addEventListener('click', exportChat);

  // Listen toggle
  dom.listenToggle?.addEventListener('change', (e) => {
    if (e.target.checked) {
      isListening = true;
      startSystemAudioCapture();
    } else {
      isListening = false;
      stopSystemAudioCapture();
      if (!isRecording && !currentAiId) setStatus('idle');
    }
  });

  // Candidate Mic toggle
  dom.micToggle?.addEventListener('change', async (e) => {
    const result = await api.toggleCandidateMic();
    if (result?.success) {
      isRecording = result.isActive;
      updateMicButtonState(result.isActive);
      if (isRecording) {
        setStatus('recording', 'Listening to candidate…');
      } else {
        if (!isListening && !currentAiId) setStatus('idle');
        else if (isListening) setStatus('listening', 'Listening for interviewer…');
      }
    } else {
      dom.micToggle.checked = !e.target.checked;
    }
  });

  document.getElementById('btn-analyze')?.addEventListener('click', analyzeScreen);
  document.getElementById('tb-clear')?.addEventListener('click', clearContext);

  // Unified composer tools
  document.getElementById('cmp-mic')?.addEventListener('click', toggleCandidateMic);

  bindDropdownTrigger('cmp-attach', 'menu-attach');
  bindDropdownItem('menu-attach', {
    'attach-image':     () => dom.fileImage?.click(),
    'attach-pdf':       () => dom.filePdf?.click(),
    'attach-docx':      () => dom.fileDocx?.click(),
    'attach-txt':       () => dom.fileTxt?.click(),
    'attach-audio':     () => dom.fileAudio?.click(),
    'attach-clipboard': () => pasteClipboard(),
    'attach-url':       () => promptAndAttachUrl(),
  });

  bindDropdownTrigger('cmp-screenshot', 'menu-screenshot');
  bindDropdownItem('menu-screenshot', {
    'screenshot-full':   () => captureScreenToComposer('full'),
    'screenshot-select': () => captureScreenToComposer('select'),
  });

  // File inputs
  dom.fileImage?.addEventListener('change',   (e) => { handleFileAttach(e.target.files?.[0], 'image');  e.target.value = ''; });
  dom.filePdf?.addEventListener('change',     (e) => { handleFileAttach(e.target.files?.[0], 'pdf');    e.target.value = ''; });
  dom.fileDocx?.addEventListener('change',    (e) => { handleFileAttach(e.target.files?.[0], 'docx');   e.target.value = ''; });
  dom.fileTxt?.addEventListener('change',     (e) => { handleFileAttach(e.target.files?.[0], 'txt');    e.target.value = ''; });
  dom.fileAudio?.addEventListener('change',   (e) => { handleFileAttach(e.target.files?.[0], 'audio');  e.target.value = ''; });

  dom.composer?.addEventListener('dragover', (e) => { e.preventDefault(); dom.composer.classList.add('drag-over'); });
  dom.composer?.addEventListener('dragleave', () => dom.composer.classList.remove('drag-over'));
  dom.composer?.addEventListener('drop', handleDrop);

  // Region cancel
  dom.regionCancel?.addEventListener('click', cancelRegionSelect);

  // Close dropdowns on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.hud-tool-wrap') && !e.target.closest('.composer-tool-wrap')) closeAllDropdowns();
  });

  // Initialize scroll tracking for smart auto-scroll
  initScrollTracking();
}

// ─── Dropdown helpers ─────────────────────────────────────────────────────────
function bindDropdownTrigger(btnId, menuId) {
  document.getElementById(btnId)?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDropdown(menuId);
  });
}

function bindDropdownItem(menuId, actions) {
  const menu = document.getElementById(menuId);
  if (!menu) return;
  menu.querySelectorAll('[data-action]').forEach((item) => {
    item.addEventListener('click', () => {
      actions[item.dataset.action]?.();
      closeAllDropdowns();
    });
  });
}

function toggleDropdown(menuId) {
  const menu = document.getElementById(menuId);
  if (!menu) return;
  if (openDropdown === menu) { closeAllDropdowns(); return; }
  closeAllDropdowns();
  menu.classList.add('open');
  openDropdown = menu;
}

function closeAllDropdowns() {
  document.querySelectorAll('.dropdown-menu.open').forEach((m) => m.classList.remove('open'));
  openDropdown = null;
}

// ─── IPC bindings ─────────────────────────────────────────────────────────────
function bindIpc() {
  api.onLlmChunk((chunk) => {
    const msg = messages.find((m) => m.id === currentAiId);
    if (!msg) return;
    msg.content += chunk;
    totalTokens += Math.ceil(chunk.length / 4);
    if (dom.tokenBadge) dom.tokenBadge.textContent = `${totalTokens} tok`;

    let el = dom.chat.querySelector(`[data-msg-id="${currentAiId}"]`);
    if (el) {
      let bubble = el.querySelector('.msg__bubble');
      if (!bubble) {
        // Replace typing indicator with actual content
        el.outerHTML = buildMsgHtml(msg);
        el = dom.chat.querySelector(`[data-msg-id="${currentAiId}"]`);
        bubble = el?.querySelector('.msg__bubble');
      } else {
        bubble.innerHTML = renderAiContent(msg.content);
      }
      if (bubble) enhanceCodeBlocksForElement(bubble);
    }
    smartScrollToBottom();
  });

  api.onLlmDone(() => {
    currentAiId = null;
    if (dom.btnAsk) dom.btnAsk.disabled = false;
    dom.thinkingBar.hidden = true;

    if (isSystemAudioCapturing) {
      setStatus('listening', 'Listening…');
      if (pendingAutoSend) {
        pendingAutoSend = false;
        const q = dom.questionInput.value.trim();
        if (q) processInterviewerQuestion(q);
      }
    } else {
      setStatus('idle');
    }
    // After done, ensure we scroll to bottom once
    userScrolledUp = false;
    smartScrollToBottom();
  });

  api.onLlmError((err) => {
    const msg = messages.find((m) => m.id === currentAiId);
    if (msg) msg.content = `**Error:** ${err}`;
    currentAiId = null;
    if (dom.btnAsk) dom.btnAsk.disabled = false;
    dom.thinkingBar.hidden = true;
    setStatus('idle');
    renderMessages();
  });

  api.onScreenshotResult(async (base64) => {
    try {
      if (pendingRegionCrop) {
        const cropped = await cropScreenshotBase64(base64, pendingRegionCrop, displayScaleFactor);
        addScreenshotToPending(cropped.base64, 'Region Screenshot', cropped.dataUrl);
        pendingRegionCrop = null;
        api.exitRegionCapture();
      } else {
        addScreenshotToPending(base64, 'Screenshot');
      }
    } catch (err) {
      console.error('[Screenshot]', err);
      addScreenshotToPending(base64, 'Screenshot');
    }
    setStatus('idle');
    dom.questionInput?.focus();
  });

  api.onTranscription((text) => {
    if (!text?.trim() || !isListening) return;
    processInterviewerQuestion(text);
  });

  api.onCandidateTranscription(async (text) => {
    if (!text?.trim() || !isRecording) return;
    expandPanel();
    addTranscriptLine(text, 'candidate');
    dom.questionInput.value = text;
    autoResize();
    await handleSend();
  });

  api.onTriggerAsk(() => handleSend());
  api.onStatus((msg) => setStatus('thinking', msg));
}

// ─── Screenshot: attach to composer, no OCR ──────────────────────────────────
/**
 * Capture screen → attach to composer as a pending image.
 * User reviews + sends manually. No OCR, send directly to AI vision.
 * @param {'full'|'select'} mode
 */
async function captureScreenToComposer(mode = 'full') {
  if (mode === 'select') {
    await startRegionSelect();
    return;
  }
  setStatus('thinking', 'Capturing screen…');
  expandPanel();
  try {
    await api.captureScreen();
  } catch (err) {
    setStatus('idle');
    console.error('[Screenshot]', err);
  }
}

function addScreenshotToPending(base64, name = 'Screenshot', dataUrlOverride) {
  const dataUrl = dataUrlOverride || `data:image/png;base64,${base64}`;
  pendingImages.push({ name, dataUrl, base64, mimeType: 'image/png' });
  refreshPendingAttachmentsUI();
  updateContextChips();
  expandPanel();
}

function cropScreenshotBase64(base64, region, scaleFactor) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const sx = Math.max(0, Math.round(region.x * scaleFactor));
      const sy = Math.max(0, Math.round(region.y * scaleFactor));
      const sw = Math.max(1, Math.round(region.w * scaleFactor));
      const sh = Math.max(1, Math.round(region.h * scaleFactor));
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const dataUrl = canvas.toDataURL('image/png');
      resolve({ base64: dataUrl.split(',')[1], dataUrl });
    };
    img.onerror = reject;
    img.src = `data:image/png;base64,${base64}`;
  });
}

// ─── Region selector ─────────────────────────────────────────────────────────
let regionStartX = 0, regionStartY = 0, regionDragging = false;

async function startRegionSelect() {
  try {
    const display = await api.getPrimaryDisplay();
    displayScaleFactor = display.scaleFactor || 1;
    await api.enterRegionCapture(display.bounds);
    dom.regionSelector.hidden = false;
    document.addEventListener('mousedown', onRegionMouseDown);
  } catch (err) {
    console.error('[RegionSelect]', err);
  }
}

function cancelRegionSelect() {
  dom.regionSelector.hidden = true;
  dom.regionBox.style.cssText = '';
  document.removeEventListener('mousedown', onRegionMouseDown);
  document.removeEventListener('mousemove', onRegionMouseMove);
  document.removeEventListener('mouseup', onRegionMouseUp);
  regionDragging = false;
  pendingRegionCrop = null;
  api.exitRegionCapture();
}

function onRegionMouseDown(e) {
  if (e.target === dom.regionCancel) return;
  regionDragging = true;
  regionStartX = e.clientX;
  regionStartY = e.clientY;
  dom.regionBox.style.cssText = `left:${regionStartX}px;top:${regionStartY}px;width:0;height:0;display:block`;
  document.addEventListener('mousemove', onRegionMouseMove);
  document.addEventListener('mouseup', onRegionMouseUp);
}

function onRegionMouseMove(e) {
  if (!regionDragging) return;
  const x = Math.min(e.clientX, regionStartX);
  const y = Math.min(e.clientY, regionStartY);
  const w = Math.abs(e.clientX - regionStartX);
  const h = Math.abs(e.clientY - regionStartY);
  dom.regionBox.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;display:block`;
}

async function onRegionMouseUp(e) {
  if (!regionDragging) return;
  regionDragging = false;
  document.removeEventListener('mousemove', onRegionMouseMove);
  document.removeEventListener('mouseup', onRegionMouseUp);

  const x = Math.min(e.clientX, regionStartX);
  const y = Math.min(e.clientY, regionStartY);
  const w = Math.abs(e.clientX - regionStartX);
  const h = Math.abs(e.clientY - regionStartY);
  dom.regionSelector.hidden = true;
  dom.regionBox.style.cssText = '';

  if (w < 20 || h < 20) {
    cancelRegionSelect();
    return;
  }

  pendingRegionCrop = { x, y, w, h };
  setStatus('thinking', 'Capturing region…');
  expandPanel();
  try {
    await api.captureScreen();
  } catch (err) {
    setStatus('idle');
    cancelRegionSelect();
  }
}

// ─── Screen analyze (capture + immediately send to AI) ───────────────────────
async function analyzeScreen() {
  expandPanel();
  setStatus('thinking', 'Capturing screen…');
  try {
    await api.captureScreen();
    setTimeout(() => {
      if (!dom.questionInput.value.trim()) {
        dom.questionInput.value = 'Analyze the attached screenshot and help me answer any interview question shown.';
      }
      autoResize();
      dom.questionInput.focus();
      setStatus('idle');
    }, 200);
  } catch (err) {
    setStatus('idle');
    console.error('[AnalyzeScreen]', err);
  }
}

// ─── Candidate mic ──────────────────────────────────────────────────────────
function updateMicButtonState(recording) {
  const btn = document.getElementById('cmp-mic');
  if (!btn) return;
  btn.classList.toggle('recording', recording);
  btn.title = recording ? 'Stop recording' : 'Record voice (STT)';
}

async function toggleCandidateMic() {
  if (dom.micToggle) {
    dom.micToggle.checked = !dom.micToggle.checked;
    dom.micToggle.dispatchEvent(new Event('change'));
  }
}

// ─── System audio capture ─────────────────────────────────────────────────────
async function startSystemAudioCapture() {
  if (isSystemAudioCapturing) return;
  try {
    const sources = await api.getScreenSources();
    if (!sources?.length) { alert('No screen sources available.'); return; }

    const screenSource = sources.find(s => /entire screen|screen 1/i.test(s.name)) || sources[0];

    systemAudioStream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: screenSource.id } },
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: screenSource.id, maxWidth: 1, maxHeight: 1, maxFrameRate: 1 } },
    });
    systemAudioStream.getVideoTracks().forEach(t => t.stop());

    const audioTracks = systemAudioStream.getAudioTracks();
    if (!audioTracks.length) throw new Error('No audio tracks from desktop capture.');

    const audioOnlyStream = new MediaStream(audioTracks);
    systemAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    systemAudioAnalyser = systemAudioContext.createAnalyser();
    systemAudioAnalyser.fftSize = 512;
    systemAudioContext.createMediaStreamSource(audioOnlyStream).connect(systemAudioAnalyser);

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
    systemAudioRecorder = new MediaRecorder(audioOnlyStream, { mimeType, audioBitsPerSecond: 64000 });

    systemAudioChunks = [];
    chunkStartTime = Date.now();
    wasSpeechDetectedInChunk = false;

    systemAudioRecorder.ondataavailable = (e) => { if (e.data.size > 0) systemAudioChunks.push(e.data); };

    systemAudioRecorder.onstop = async () => {
      if (systemAudioChunks.length > 0 && wasSpeechDetectedInChunk) {
        const blob = new Blob(systemAudioChunks, { type: mimeType });
        systemAudioChunks = [];
        queueSystemAudioChunk(blob, mimeType);
      } else { systemAudioChunks = []; }

      if (isSystemAudioCapturing && systemAudioRecorder && systemAudioStream?.active) {
        try { systemAudioRecorder.start(); chunkStartTime = Date.now(); wasSpeechDetectedInChunk = false; } catch { }
      }
    };

    systemAudioRecorder.start();
    isSystemAudioCapturing = true;
    dom.listenToggle && (dom.listenToggle.checked = true);
    setStatus('listening', 'Listening for interviewer…');
    startSystemAudioVAD();

  } catch (err) {
    console.error('[SystemAudio] Start failed:', err);
    alert(`Failed to capture system audio: ${err.message}`);
    stopSystemAudioCapture();
  }
}

function stopSystemAudioCapture() {
  isSystemAudioCapturing = false;
  pendingAutoSend = false;
  systemAudioQueue = [];

  clearTimeout(systemVadTimeout);
  systemVadTimeout = null;

  if (systemAudioRecorder?.state !== 'inactive') { try { systemAudioRecorder.stop(); } catch { } }
  systemAudioRecorder = null;

  systemAudioStream?.getTracks().forEach(t => t.stop());
  systemAudioStream = null;

  systemAudioContext?.close().catch(() => {});
  systemAudioContext = null;
  systemAudioAnalyser = null;
  systemAudioChunks = [];
  isProcessingSystemAudio = false;

  dom.listenToggle && (dom.listenToggle.checked = false);
  setStatus('idle');
}

function startSystemAudioVAD() {
  if (!systemAudioAnalyser || !isSystemAudioCapturing) return;
  const data = new Uint8Array(systemAudioAnalyser.frequencyBinCount);
  let isSpeaking = false, speechStart = 0, silenceStart = 0;

  const tick = () => {
    if (!isSystemAudioCapturing || !systemAudioAnalyser) return;
    systemAudioAnalyser.getByteFrequencyData(data);
    const avg = data.reduce((a, b) => a + b, 0) / data.length;

    if (avg > SYS_SILENCE_THRESHOLD) {
      silenceStart = 0;
      wasSpeechDetectedInChunk = true;
      if (!isSpeaking) { isSpeaking = true; speechStart = Date.now(); }
    } else if (isSpeaking) {
      if (!silenceStart) silenceStart = Date.now();
      const silenceDur = Date.now() - silenceStart;
      const speechDur  = Date.now() - speechStart;
      if (silenceDur >= SYS_SILENCE_DURATION && speechDur >= SYS_MIN_CHUNK_MS) {
        isSpeaking = false; silenceStart = 0;
        if (systemAudioRecorder?.state === 'recording') systemAudioRecorder.stop();
      }
    } else {
      if (Date.now() - chunkStartTime > 6000) {
        chunkStartTime = Date.now(); wasSpeechDetectedInChunk = false;
        if (systemAudioRecorder?.state === 'recording') systemAudioRecorder.stop();
      }
    }

    if (isSpeaking && (Date.now() - speechStart) >= SYS_MAX_CHUNK_MS) {
      isSpeaking = false; silenceStart = 0;
      if (systemAudioRecorder?.state === 'recording') systemAudioRecorder.stop();
    }

    if (isSystemAudioCapturing) systemVadTimeout = setTimeout(tick, 100);
  };
  tick();
}

function queueSystemAudioChunk(blob, mimeType) {
  if (!isListening || blob.size < 1000) return;
  systemAudioQueue.push({ blob, mimeType });
  processSystemAudioQueue();
}

async function processSystemAudioQueue() {
  if (isProcessingSystemAudio || systemAudioQueue.length === 0) return;
  isProcessingSystemAudio = true;
  const { blob } = systemAudioQueue.shift();
  setStatus('thinking', 'Transcribing…');
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const Float32PCM = await resampleAudioTo16kHz(arrayBuffer);
    await api.transcribeAudio(Float32PCM.buffer, 'audio/pcm-f32', { autoReply: true });
  } catch (err) {
    console.error('[SystemAudio] Queue processing error:', err);
  } finally {
    isProcessingSystemAudio = false;
    if (isSystemAudioCapturing && !currentAiId) setStatus('listening', 'Listening…');
    processSystemAudioQueue();
  }
}

async function resampleAudioTo16kHz(arrayBuffer) {
  const tmpCtx = new (window.AudioContext || window.webkitAudioContext)();
  const decoded = await tmpCtx.decodeAudioData(arrayBuffer);
  const offCtx = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
  const src = offCtx.createBufferSource();
  src.buffer = decoded;
  src.connect(offCtx.destination);
  src.start();
  const resampled = await offCtx.startRendering();
  tmpCtx.close().catch(() => {});
  return resampled.getChannelData(0);
}

// ─── Auto-response for interviewer questions ──────────────────────────────────
async function processInterviewerQuestion(text) {
  if (!text?.trim() || !isListening) return;
  expandPanel();
  addTranscriptLine(text, 'interviewer');

  // If AI is already responding, queue it
  if (currentAiId) {
    pendingAutoSend = true;
    dom.questionInput.value = text;
    autoResize();
    return;
  }

  dom.questionInput.value = text;
  autoResize();
  // Fast path: send immediately without extra screen capture
  await handleSend();
}

function addTranscriptLine(text, speaker) {
  if (!text?.trim() || !dom.transcriptFeed) return;
  const line = document.createElement('div');
  line.className = `transcript-line transcript-line--${speaker}`;
  line.textContent = text.slice(0, 150);
  dom.transcriptFeed.appendChild(line);
  dom.transcriptFeed.scrollTop = dom.transcriptFeed.scrollHeight;
  while (dom.transcriptFeed.children.length > 50) {
    dom.transcriptFeed.removeChild(dom.transcriptFeed.firstChild);
  }
}

// ─── Chat send ────────────────────────────────────────────────────────────────
async function handleSend() {
  const question = dom.questionInput.value.trim();
  const hasImages = pendingImages.length > 0;
  const hasText = !!question;
  const hasContext = attachmentContext.filter(a => a._pending).length > 0;

  if (!hasText && !hasImages && !hasContext && messages.length === 0) return;

  expandPanel();
  const startTime = performance.now();
  if (dom.btnAsk) dom.btnAsk.disabled = true;
  setStatus('thinking');
  dom.thinkingBar.hidden = false;

  // Build user message content
  let userContent = question || '';
  const inlineImages = [...pendingImages];   // images to inline
  const pendingCtx   = attachmentContext.filter(a => a._pending);  // pending context

  // Add user message with images and text
  const userMsgId = Date.now();
  let userMsgContent = userContent;
  if (inlineImages.length > 0) {
    userMsgContent = inlineImages.map(img => `![${img.name}](${img.dataUrl})`).join('\n') + (userContent ? '\n\n' + userContent : '');
  }

  if (userMsgContent || inlineImages.length > 0) {
    messages.push({
      id: userMsgId,
      role: 'user',
      content: userMsgContent,
      isMarkdown: inlineImages.length > 0,
      images: inlineImages,
    });
  }

  // Finalize pending attachments (mark as sent)
  pendingCtx.forEach(a => { delete a._pending; });
  pendingImages = [];
  refreshPendingAttachmentsUI();

  // Build AI message placeholder
  currentAiId = Date.now() + 1;
  messages.push({ id: currentAiId, role: 'ai', content: '' });

  totalTokens += Math.ceil((userContent.length) / 4);
  if (dom.tokenBadge) dom.tokenBadge.textContent = `${totalTokens} tok`;

  // Render
  dom.questionInput.value = '';
  autoResize();
  renderMessages();
  updateContextChips();
  setStatus('answering');

  // Build history for LLM (exclude current empty AI placeholder)
  const historyToSend = messages.slice(0, -1).map((msg) => ({
    role: msg.role,
    content: msg.fullFileContent
      ? `${msg.content.split('\n')[0] || ''}\n\n\`\`\`\n${msg.fullFileContent}\n\`\`\``
      : msg.content,
  }));

  // Build attachment context string
  const attachmentText = attachmentContext.map(a => `### Attachment: ${a.name}\n${a.content}`).join('\n\n');

  // Build inline image data for AI (Gemini vision)
  const imagePayload = inlineImages.map(img => ({
    name: img.name, base64: img.base64, mimeType: img.mimeType
  }));

  await api.askLLM({
    question: userContent || '',
    screenText: '',  // OCR removed; images are sent directly
    conversationHistory: historyToSend,
    chatMode,
    attachmentContext: attachmentText,
    images: imagePayload,
  });

  if (dom.latencyBadge) dom.latencyBadge.textContent = `${Math.round(performance.now() - startTime)} ms`;
}

// ─── Clear context ────────────────────────────────────────────────────────────
function clearContext() {
  attachmentContext = [];
  pendingImages = [];
  dom.questionInput.value = '';
  autoResize();
  refreshPendingAttachmentsUI();
  updateContextChips();
}

// ─── Export chat ──────────────────────────────────────────────────────────────
function exportChat() {
  const text = messages
    .map(m => `## ${m.role === 'user' ? 'You' : 'Assistant'}\n\n${m.content}`)
    .join('\n\n---\n\n');
  const blob = new Blob([text], { type: 'text/markdown' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ibypass-chat-${Date.now()}.md`;
  a.click();
}

// ─── File attachment handler ──────────────────────────────────────────────────
async function handleFileAttach(file, type) {
  if (!file) return;
  expandPanel();

  if (type === 'image') {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      const base64 = dataUrl.split(',')[1];
      const mimeType = file.type || 'image/png';
      pendingImages.push({ name: file.name, dataUrl, base64, mimeType });
      refreshPendingAttachmentsUI();
      updateContextChips();
    };
    reader.readAsDataURL(file);

  } else if (type === 'audio') {
    setStatus('thinking', 'Transcribing audio…');
    try {
      const arrayBuffer = await file.arrayBuffer();
      const Float32PCM = await resampleAudioTo16kHz(arrayBuffer);
      const result = await api.transcribeAudio(Float32PCM.buffer, 'audio/pcm-f32', { autoReply: false });
      if (result.success && result.text) {
        dom.questionInput.value = result.text;
        autoResize();
        attachmentContext.push({ name: file.name, content: result.text, type: 'audio', _pending: true });
        refreshPendingAttachmentsUI();
        updateContextChips();
      }
      setStatus('idle');
    } catch (err) {
      console.error('[FileAttach] Audio transcription error:', err);
      setStatus('idle');
    }

  } else {
    // Text files: parse and add to context
    try {
      setStatus('thinking', `Parsing ${file.name}…`);
      const text = await readFileText(file);
      setStatus('idle');

      const displayLimit = 2000;
      const displayContent = text.length > displayLimit
        ? text.slice(0, displayLimit) + '\n\n… (truncated in view; full content sent to AI)'
        : text;

      const ctxEntry = { name: file.name, content: text.slice(0, 12000), type, _pending: true };
      attachmentContext.push(ctxEntry);

      messages.push({
        id: Date.now(),
        role: 'user',
        content: `📎 **${file.name}**\n\n\`\`\`\n${displayContent}\n\`\`\``,
        fullFileContent: text,
        isMarkdown: true,
      });
      renderMessages();
      refreshPendingAttachmentsUI();
      updateContextChips();
    } catch (err) {
      console.error('[FileAttach] Parse error:', err);
      setStatus('idle');
    }
  }
}

async function readFileText(file) {
  if (file.path) {
    const result = await api.parseFile(file.path);
    if (result.success) return result.text;
    throw new Error(result.error || 'Parse failed');
  }
  return await file.text();
}

function handleDrop(e) {
  e.preventDefault();
  dom.composer?.classList.remove('drag-over');
  const file = e.dataTransfer.files?.[0];
  if (file) handleFileAttach(file, file.type.startsWith('image/') ? 'image' : 'file');
}

async function pasteClipboard() {
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imgType = item.types.find(t => t.startsWith('image/'));
      if (imgType) {
        const blob = await item.getType(imgType);
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target.result;
          const base64 = dataUrl.split(',')[1];
          pendingImages.push({ name: 'Clipboard image', dataUrl, base64, mimeType: imgType });
          refreshPendingAttachmentsUI();
          updateContextChips();
          expandPanel();
        };
        reader.readAsDataURL(blob);
        return;
      }
    }
    // Text clipboard
    const text = await navigator.clipboard.readText();
    if (text) {
      dom.questionInput.value = text;
      autoResize();
      expandPanel();
    }
  } catch {
    alert('Clipboard access denied.');
  }
}

async function promptAndAttachUrl() {
  const url = prompt('Paste URL to include as context:');
  if (!url?.trim()) return;
  try {
    const text = await fetch(url.trim()).then(r => r.text()).catch(() => url);
    attachmentContext.push({ name: url.slice(0, 40), content: text.slice(0, 8000), type: 'url', _pending: true });
    messages.push({ id: Date.now(), role: 'user', content: `🔗 **URL:** ${url}`, isMarkdown: true });
    expandPanel();
    renderMessages();
    refreshPendingAttachmentsUI();
    updateContextChips();
  } catch {
    attachmentContext.push({ name: url, content: url, type: 'url', _pending: true });
    refreshPendingAttachmentsUI();
    updateContextChips();
  }
}

// ─── Render messages ──────────────────────────────────────────────────────────
function renderMessages() {
  if (!messages.length) {
    dom.chat.innerHTML = `
      <div class="chat__empty">
        <div class="chat__empty-icon">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="url(#grad2)" stroke-width="1.5">
            <defs><linearGradient id="grad2" x1="0%" y1="0%" x2="100%" y2="100%">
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

  dom.chat.innerHTML = messages.map(buildMsgHtml).join('');
  enhanceCodeBlocks();
  // Scroll to bottom on full re-render (e.g., first message, error, etc.)
  userScrolledUp = false;
  smartScrollToBottom();
}

function buildMsgHtml(msg) {
  const isUser = msg.role === 'user';
  const isStreaming = !isUser && msg.id === currentAiId && !msg.content;

  if (isStreaming) {
    return `<div class="msg msg--ai" data-msg-id="${msg.id}">
      <span class="msg__role">Assistant</span>
      <div class="typing-indicator"><span></span><span></span><span></span></div>
    </div>`;
  }

  const content = isUser && !msg.isMarkdown
    ? escapeHtml(msg.content)
    : renderAiContent(msg.content);

  return `<div class="msg msg--${isUser ? 'user' : 'ai'}" data-msg-id="${msg.id}">
    <span class="msg__role">${isUser ? 'You' : 'Assistant'}</span>
    <div class="msg__bubble">${content}</div>
  </div>`;
}

// ─── AI content rendering ─────────────────────────────────────────────────────
const STAR_SECTIONS = [
  { key: 'situation', label: 'Situation', pattern: /\*\*(?:Situation|S):\*\*\s*([\s\S]*?)(?=\*\*(?:Task|Action|Result|T|A|R):|\n\n|$)/i },
  { key: 'task',      label: 'Task',      pattern: /\*\*(?:Task|T):\*\*\s*([\s\S]*?)(?=\*\*(?:Action|Result|Situation|A|R|S):|\n\n|$)/i },
  { key: 'action',    label: 'Action',    pattern: /\*\*(?:Action|A):\*\*\s*([\s\S]*?)(?=\*\*(?:Result|Situation|Task|R|S|T):|\n\n|$)/i },
  { key: 'result',    label: 'Result',    pattern: /\*\*(?:Result|R):\*\*\s*([\s\S]*?)(?=\*\*(?:Situation|Task|Action|S|T|A):|\n\n|$)/i },
];

const CODING_SECTIONS = [
  { key: 'problem',      label: 'Problem',    pattern: /\*\*(?:Problem):\*\*\s*([\s\S]*?)(?=\*\*(?:Approach|Complexity|Code|Test|Optimization):|\n\n|$)/i },
  { key: 'approach',     label: 'Approach',   pattern: /\*\*(?:Approach):\*\*\s*([\s\S]*?)(?=\*\*(?:Problem|Complexity|Code|Test|Optimization):|\n\n|$)/i },
  { key: 'complexity',   label: 'Complexity', pattern: /\*\*(?:Complexity|Time\/Space):\*\*\s*([\s\S]*?)(?=\*\*(?:Problem|Approach|Code|Test|Optimization):|\n\n|$)/i },
  { key: 'test',         label: 'Test Cases', pattern: /\*\*(?:Test Cases?|Tests?):\*\*\s*([\s\S]*?)(?=\*\*(?:Problem|Approach|Complexity|Code|Optimization):|\n\n|$)/i },
  { key: 'optimization', label: 'Optimization',pattern:/\*\*(?:Optimization|Follow[- ]?up):\*\*\s*([\s\S]*?)(?=\*\*(?:Problem|Approach|Complexity|Code|Test):|\n\n|$)/i },
];

function renderAiContent(text) {
  if (!text) return '';
  const starMatch   = STAR_SECTIONS.some(s => s.pattern.test(text));
  const codingMatch = CODING_SECTIONS.some(s => s.pattern.test(text));
  if (starMatch)   return renderStarCards(text);
  if (codingMatch) return renderCodingPanels(text);
  return marked.parse(text);
}

function renderStarCards(text) {
  const cards = STAR_SECTIONS.map(({ key, label, pattern }) => {
    const m = text.match(pattern);
    if (!m?.[1]?.trim()) return '';
    return `<div class="star-card star-card--${key}"><div class="star-card__label">${label}</div><div>${marked.parse(m[1].trim())}</div></div>`;
  }).filter(Boolean).join('');
  return cards ? `<div class="star-cards">${cards}</div>` : marked.parse(text);
}

function renderCodingPanels(text) {
  const panels = CODING_SECTIONS.map(({ key, label, pattern }) => {
    const m = text.match(pattern);
    if (!m?.[1]?.trim()) return '';
    return `<div class="coding-panel coding-panel--${key}"><div class="coding-panel__label">${label}</div><div>${marked.parse(m[1].trim())}</div></div>`;
  }).filter(Boolean).join('');
  if (!panels) return marked.parse(text);
  let html = marked.parse(text);
  html = html.replace(/\*\*(?:Problem|Approach|Complexity|Test Cases?|Optimization)[^*]*\*\*[\s\S]*?(?=\*\*|$)/gi, '');
  return `<div class="coding-panels">${panels}</div>${html}`;
}

// ─── Code block enhancements ──────────────────────────────────────────────────
function enhanceCodeBlocks() {
  enhanceCodeBlocksForElement(dom.chat);
}

function enhanceCodeBlocksForElement(el) {
  el.querySelectorAll('pre code').forEach((block) => {
    if (typeof hljs !== 'undefined') hljs.highlightElement(block);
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
    btn.textContent = 'Copied!';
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
}

// ─── Util ─────────────────────────────────────────────────────────────────────
function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

// ─── Boot ─────────────────────────────────────────────────────────────────────
init();
