'use strict';

const api = window.iBypass;
const CATALOG = window.PROVIDER_CATALOG;

const dom = {
  providerTabs: document.getElementById('provider-tabs'),
  modelGrid: document.getElementById('model-grid'),
  modelDetailCaps: document.getElementById('model-detail-caps'),
  modelDetailNote: document.getElementById('model-detail-note'),
  inputApiKey: document.getElementById('input-api-key'),
  apiKeyLabel: document.getElementById('api-key-label'),
  apiKeyHint: document.getElementById('api-key-hint'),
  linkGetKey: document.getElementById('link-get-key'),
  btnValidateKey: document.getElementById('btn-validate-key'),
  keyValidBadge: document.getElementById('key-valid-badge'),
  keyCredits: document.getElementById('key-credits'),
  fileDrop: document.getElementById('file-drop'),
  fileInput: document.getElementById('file-input'),
  fileText: document.getElementById('file-text'),
  parseResult: document.getElementById('parse-result'),
  resumeBadge: document.getElementById('resume-badge'),
  resumeMeta: document.getElementById('resume-meta'),
  resumePreview: document.getElementById('resume-preview'),
  btnEnhanceResume: document.getElementById('btn-enhance-resume'),
  inputJd: document.getElementById('input-jd'),
  jdCounter: document.getElementById('jd-counter'),
  btnSummarizeJd: document.getElementById('btn-summarize-jd'),
  jdSummary: document.getElementById('jd-summary'),
  inputInstructions: document.getElementById('input-instructions'),
  inputExtraInfo: document.getElementById('input-extra-info'),
  inputAdditionalInfo: document.getElementById('input-additional-info'),
  extraFileDrop: document.getElementById('extra-file-drop'),
  extraFileInput: document.getElementById('extra-file-input'),
  extraFileList: document.getElementById('extra-file-list'),
  selectLanguage: document.getElementById('select-language'),
  chkAutoListen: document.getElementById('chk-auto-listen'),
  chkShowTranscript: document.getElementById('chk-show-transcript'),
  chkMinimizeTray: document.getElementById('chk-minimize-tray'),
  chkStartSystem: document.getElementById('chk-start-system'),
  selectSystemAudioDevice: document.getElementById('select-system-audio-device'),
  selectMicDevice: document.getElementById('select-mic-device'),
  btnStart: document.getElementById('btn-start'),
  status: document.getElementById('status'),
  footerProvider: document.getElementById('footer-provider'),
  footerModel: document.getElementById('footer-model'),
};

let providers = {};
let activeProvider = 'google';
let selectedModel = '';
let resumeData = null;
let extraFiles = [];
let keyValid = false;

function defaultProviders() {
  const defaults = {};
  Object.keys(CATALOG).forEach((id) => {
    const cat = CATALOG[id];
    defaults[id] = {
      apiKey: '',
      model: cat.models?.[0] || '',
      serviceProvider: resolveProviderKey(id),
    };
  });
  return defaults;
}

async function init() {
  buildProviderTabs();
  providers = defaultProviders();

  const cfg = await api.getConfig();
  if (cfg.providers && Object.keys(cfg.providers).length) {
    providers = { ...providers, ...cfg.providers };
  }
  activeProvider = normalizeProviderId(cfg.activeProvider || 'google');
  selectedModel = providers[activeProvider]?.model || CATALOG[activeProvider]?.models?.[0] || '';

  if (cfg.language) dom.selectLanguage.value = cfg.language;
  if (cfg.jobDescription) dom.inputJd.value = cfg.jobDescription;
  if (cfg.customInstructions) dom.inputInstructions.value = cfg.customInstructions;
  if (cfg.extraInfo) dom.inputExtraInfo.value = cfg.extraInfo;
  if (cfg.additionalInfo) dom.inputAdditionalInfo.value = cfg.additionalInfo;
  if (cfg.extraFiles?.length) extraFiles = cfg.extraFiles;
  if (cfg.minimizeToTray != null) dom.chkMinimizeTray.checked = cfg.minimizeToTray;
  if (cfg.startWithSystem != null) dom.chkStartSystem.checked = cfg.startWithSystem;
  if (cfg.autoListen != null) dom.chkAutoListen.checked = cfg.autoListen;
  if (cfg.showTranscript != null) dom.chkShowTranscript.checked = cfg.showTranscript;

  // Load and populate audio device dropdowns
  await loadAudioDevices();

  resumeData = cfg.resumeData || null;

  updateProviderUI();
  renderResumeResult(resumeData);
  renderExtraFiles();
  updateJdCounter();
  updateFooter();
  initTitlebar({ mode: 'setup' });
  bindEvents();
}

function buildProviderTabs() {
  dom.providerTabs.innerHTML = Object.entries(CATALOG).map(([id, cat]) =>
    `<button class="provider-tab${cat.supported ? '' : ' provider-tab--disabled'}" data-provider="${id}"${cat.supported ? '' : ' title="Coming soon"'}>${cat.label}</button>`
  ).join('');
}

function buildModelGrid() {
  const cat = CATALOG[activeProvider];
  if (!cat?.models?.length) {
    dom.modelGrid.innerHTML = '<p class="hint">No models available for this provider.</p>';
    return;
  }

  dom.modelGrid.innerHTML = cat.models.map((model) => {
    const caps = getModelCapabilities(activeProvider, model);
    const active = model === selectedModel ? ' model-card--active' : '';
    return `
      <button type="button" class="model-card${active}" data-model="${escapeHtml(model)}">
        <span class="model-card__name">${escapeHtml(model)}</span>
        <span class="model-card__caps">${renderCapabilityBadges(caps, true)}</span>
      </button>`;
  }).join('');

  dom.modelGrid.querySelectorAll('.model-card').forEach((card) => {
    card.addEventListener('click', () => {
      selectedModel = card.dataset.model;
      saveCurrentProviderState();
      buildModelGrid();
      updateModelDetail();
      updateFooter();
    });
  });
}

function updateModelDetail() {
  const caps = getModelCapabilities(activeProvider, selectedModel);
  dom.modelDetailCaps.innerHTML = renderCapabilityBadges(caps, false);

  const notes = [];
  if (!caps.vision) notes.push('Screenshots/images use attach-then-send; vision models analyze directly.');
  if (!caps.stt) notes.push('Voice uses local Whisper or your OpenAI/Gemini key for STT.');
  if (!caps.audio) notes.push('No native audio chat — text + local STT pipeline.');
  if (caps.vision && caps.stt) notes.push('Full multimodal: screenshots, voice, and text all supported.');
  dom.modelDetailNote.textContent = notes.join(' ');
}

function updateProviderUI() {
  dom.providerTabs.querySelectorAll('.provider-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.provider === activeProvider);
  });

  const cat = CATALOG[activeProvider];
  dom.apiKeyLabel.textContent = cat.keyLabel;
  dom.apiKeyHint.textContent = cat.hint;
  dom.linkGetKey.href = cat.link;

  const saved = providers[activeProvider] || {};
  selectedModel = saved.model || cat.models?.[0] || '';
  dom.inputApiKey.value = saved.apiKey || '';

  buildModelGrid();
  updateModelDetail();

  keyValid = false;
  dom.keyValidBadge.textContent = 'Not validated';
  dom.keyValidBadge.className = 'badge';
  dom.keyCredits.textContent = '';
  dom.btnEnhanceResume.hidden = !cat.supported;
  updateFooter();
}

function updateFooter() {
  const cat = CATALOG[activeProvider];
  dom.footerProvider.textContent = cat?.label || '—';
  dom.footerModel.textContent = selectedModel || '—';
}

function renderResumeResult(data) {
  if (!data?.parsed) {
    dom.parseResult.hidden = true;
    if (data?.fileName) dom.fileText.textContent = data.fileName;
    return;
  }

  dom.fileText.textContent = data.fileName;
  dom.parseResult.hidden = false;
  dom.resumeBadge.textContent = data.aiSummary ? 'Resume Enhanced' : 'Resume Ready';
  dom.resumeMeta.textContent = `${data.fileName} · ${data.wordCount || 0} words · ${data.charCount || 0} chars`;
  dom.resumePreview.textContent = data.preview || data.rawText?.slice(0, 400) || '';
}

function renderExtraFiles() {
  if (!extraFiles.length) {
    dom.extraFileList.innerHTML = '';
    return;
  }
  dom.extraFileList.innerHTML = extraFiles.map((f, idx) => `
    <div class="extra-file-chip">
      <span class="extra-file-chip__name">${escapeHtml(f.name)}</span>
      <span class="hint">${f.charCount || 0} chars</span>
      <button type="button" class="extra-file-chip__remove" data-idx="${idx}" title="Remove">×</button>
    </div>
  `).join('');

  dom.extraFileList.querySelectorAll('.extra-file-chip__remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      extraFiles.splice(parseInt(btn.dataset.idx, 10), 1);
      renderExtraFiles();
    });
  });
}

function updateJdCounter() {
  dom.jdCounter.textContent = `${dom.inputJd.value.length} chars`;
}

async function loadAudioDevices() {
  try {
    const { systemOutputDevices, micInputDevices } = await api.listAudioDevices();

    // Populate system audio device dropdown
    const systemSelect = document.getElementById('select-system-audio-device');
    if (systemOutputDevices && systemSelect) {
      systemSelect.innerHTML = systemOutputDevices.map(d =>
        `<option value="${d.id}" ${d.id === store.get('systemAudioDeviceId') ? 'selected' : ''}>${d.name}</option>`
      ).join('');
    }

    // Populate mic device dropdown
    const micSelect = document.getElementById('select-mic-device');
    if (micInputDevices && micSelect) {
      micSelect.innerHTML = micInputDevices.map(d =>
        `<option value="${d.id}" ${d.id === store.get('micAudioDeviceId') ? 'selected' : ''}>${d.name}</option>`
      ).join('');
    }
  } catch (err) {
    console.error('[Setup] Failed to load audio devices:', err);
  }
}

function saveCurrentProviderState() {
  providers[activeProvider] = {
    ...providers[activeProvider],
    apiKey: dom.inputApiKey.value.trim(),
    model: selectedModel,
    apiModel: resolveApiModel(activeProvider, selectedModel),
    serviceProvider: resolveProviderKey(activeProvider),
  };
}

function bindEvents() {
  dom.providerTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.provider-tab');
    if (!tab || tab.classList.contains('provider-tab--disabled')) return;
    saveCurrentProviderState();
    activeProvider = tab.dataset.provider;
    updateProviderUI();
  });

  dom.inputApiKey.addEventListener('input', () => {
    keyValid = false;
    dom.keyValidBadge.textContent = 'Not validated';
    dom.keyValidBadge.className = 'badge';
  });

  dom.linkGetKey.addEventListener('click', (e) => {
    e.preventDefault();
    api.openExternal(CATALOG[activeProvider].link);
  });

  dom.btnValidateKey.addEventListener('click', validateKey);
  dom.btnEnhanceResume?.addEventListener('click', enhanceResume);

  dom.fileDrop.addEventListener('click', () => dom.fileInput.click());
  dom.fileDrop.addEventListener('dragover', (e) => e.preventDefault());
  dom.fileDrop.addEventListener('drop', async (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file?.path) await loadFile(file.path);
  });
  dom.fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (file?.path) await loadFile(file.path);
  });

  dom.extraFileDrop.addEventListener('click', () => dom.extraFileInput.click());
  dom.extraFileDrop.addEventListener('dragover', (e) => e.preventDefault());
  dom.extraFileDrop.addEventListener('drop', async (e) => {
    e.preventDefault();
    for (const file of e.dataTransfer.files || []) {
      if (file?.path) await loadExtraFile(file.path, file.name);
    }
  });
  dom.extraFileInput.addEventListener('change', async (e) => {
    for (const file of e.target.files || []) {
      if (file?.path) await loadExtraFile(file.path, file.name);
    }
    e.target.value = '';
  });

  dom.inputJd.addEventListener('input', updateJdCounter);
  dom.btnSummarizeJd.addEventListener('click', summarizeJd);

  // Save system audio device when changed
  if (dom.selectSystemAudioDevice) {
    dom.selectSystemAudioDevice.addEventListener('change', (e) => {
      api.saveConfig({ systemAudioDeviceId: e.target.value });
    });
  }

  // Save mic device when changed
  if (dom.selectMicDevice) {
    dom.selectMicDevice.addEventListener('change', (e) => {
      api.saveConfig({ micAudioDeviceId: e.target.value });
    });
  }

  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const text = chip.dataset.text;
      const current = dom.inputInstructions.value.trim();
      dom.inputInstructions.value = current ? `${current}\n${text}` : text;
    });
  });

  dom.btnStart.addEventListener('click', start);
}

async function loadFile(filePath) {
  dom.status.textContent = 'Parsing resume...';
  const result = await api.parseResume(filePath);
  if (result.success) {
    resumeData = result.data;
    renderResumeResult(resumeData);
    dom.status.textContent = 'Resume ready — full text will be sent to AI.';
  } else {
    dom.status.textContent = `Error: ${result.error}`;
  }
}

async function loadExtraFile(filePath, fileName) {
  dom.status.textContent = `Parsing ${fileName}...`;
  const result = await api.parseFile(filePath);
  if (result.success) {
    extraFiles.push({
      name: fileName,
      content: result.text.slice(0, 12000),
      charCount: result.text.length,
    });
    renderExtraFiles();
    dom.status.textContent = `${fileName} attached as context.`;
  } else {
    dom.status.textContent = `Error: ${result.error}`;
  }
}

async function enhanceResume() {
  if (!resumeData?.rawText) {
    dom.status.textContent = 'Upload a resume first.';
    return;
  }
  saveCurrentProviderState();
  if (!providers[activeProvider]?.apiKey) {
    dom.status.textContent = 'Enter API key to enhance resume with AI.';
    return;
  }

  dom.btnEnhanceResume.disabled = true;
  dom.status.textContent = 'AI is analyzing resume...';

  const result = await api.enhanceResume({
    rawText: resumeData.rawText,
    provider: resolveProviderKey(activeProvider),
    apiKey: dom.inputApiKey.value.trim(),
    model: resolveApiModel(activeProvider, selectedModel),
  });

  dom.btnEnhanceResume.disabled = false;

  if (result.success) {
    resumeData = { ...resumeData, aiSummary: result.summary };
    renderResumeResult(resumeData);
    dom.status.textContent = 'Resume enhanced for AI context.';
  } else {
    dom.status.textContent = `Enhance failed: ${result.error}`;
  }
}

async function validateKey() {
  saveCurrentProviderState();
  const apiKey = dom.inputApiKey.value.trim();
  if (!apiKey) {
    dom.keyValidBadge.textContent = 'Invalid';
    dom.keyValidBadge.className = 'badge badge--error';
    return;
  }

  dom.keyValidBadge.textContent = 'Validating...';
  dom.keyValidBadge.className = 'badge';

  const result = await api.validateApiKey({
    provider: resolveProviderKey(activeProvider),
    apiKey,
    model: resolveApiModel(activeProvider, selectedModel),
  });

  if (result.valid) {
    keyValid = true;
    dom.keyValidBadge.textContent = 'Valid';
    dom.keyValidBadge.className = 'badge badge--success';
    dom.keyCredits.textContent = result.credits ? `Credits: ${result.credits}` : '';
  } else {
    keyValid = false;
    dom.keyValidBadge.textContent = 'Invalid';
    dom.keyValidBadge.className = 'badge badge--error';
    dom.keyCredits.textContent = result.message || result.error || '';
  }
}

async function summarizeJd() {
  const text = dom.inputJd.value.trim();
  if (!text) {
    dom.status.textContent = 'Paste a job description first.';
    return;
  }

  saveCurrentProviderState();
  const cat = CATALOG[activeProvider];
  if (!cat.supported) {
    dom.jdSummary.hidden = false;
    dom.jdSummary.innerHTML = `<p><strong>Quick analysis:</strong> ${text.length} characters · ${text.split(/\s+/).length} words</p>`;
    return;
  }

  dom.btnSummarizeJd.disabled = true;
  dom.status.textContent = 'Summarizing...';

  const result = await api.summarizeJD({
    text,
    provider: resolveProviderKey(activeProvider),
    apiKey: dom.inputApiKey.value.trim(),
    model: resolveApiModel(activeProvider, selectedModel),
  });

  dom.btnSummarizeJd.disabled = false;

  if (result.success) {
    dom.jdSummary.hidden = false;
    dom.jdSummary.innerHTML = marked.parse(result.summary);
    dom.status.textContent = 'JD analyzed.';
  } else {
    dom.status.textContent = `Summarize failed: ${result.error}`;
  }
}

function buildCombinedExtraInfo() {
  const parts = [];
  if (dom.inputExtraInfo.value.trim()) parts.push(dom.inputExtraInfo.value.trim());
  if (dom.inputAdditionalInfo.value.trim()) parts.push(dom.inputAdditionalInfo.value.trim());
  if (extraFiles.length) {
    const fileBlock = extraFiles.map((f) => `### File: ${f.name}\n${f.content}`).join('\n\n');
    parts.push(fileBlock);
  }
  return parts.join('\n\n---\n\n');
}

async function start() {
  saveCurrentProviderState();

  if (!providers[activeProvider]?.apiKey) {
    dom.status.textContent = `Enter your ${CATALOG[activeProvider].label} API key.`;
    return;
  }

  dom.status.textContent = 'Starting...';
  dom.btnStart.disabled = true;

  const result = await api.start({
    providers,
    activeProvider,
    language: dom.selectLanguage.value,
    resumeData,
    jobDescription: dom.inputJd.value.trim(),
    customInstructions: dom.inputInstructions.value.trim(),
    extraInfo: buildCombinedExtraInfo(),
    additionalInfo: dom.inputAdditionalInfo.value.trim(),
    extraFiles,
    autoListen: dom.chkAutoListen.checked,
    showTranscript: dom.chkShowTranscript.checked,
    minimizeToTray: dom.chkMinimizeTray.checked,
    startWithSystem: dom.chkStartSystem.checked,

    // Pass stored device IDs for audio capture
    systemAudioDeviceId: store.get('systemAudioDeviceId'),
    micAudioDeviceId: store.get('micAudioDeviceId'),
  });

  if (result.success) {
    dom.status.textContent = 'Interview assistant is running.';
  } else {
    dom.status.textContent = `Error: ${result.error}`;
    dom.btnStart.disabled = false;
  }
}

function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

const marked = {
  parse: (md) => md.replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/^- (.+)/gm, '<li>$1</li>').replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>'),
};

init();
