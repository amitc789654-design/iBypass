'use strict';

const api = window.iBypass;
const CATALOG = window.PROVIDER_CATALOG;

const dom = {
  providerTabs: document.getElementById('provider-tabs'),
  selectModel: document.getElementById('select-model'),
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
  skillsList: document.getElementById('skills-list'),
  projectsList: document.getElementById('projects-list'),
  inputJd: document.getElementById('input-jd'),
  jdCounter: document.getElementById('jd-counter'),
  btnSummarizeJd: document.getElementById('btn-summarize-jd'),
  btnAnalyzeJd: document.getElementById('btn-analyze-jd'),
  jdSummary: document.getElementById('jd-summary'),
  inputInstructions: document.getElementById('input-instructions'),
  selectLanguage: document.getElementById('select-language'),
  chkMinimizeTray: document.getElementById('chk-minimize-tray'),
  chkStartSystem: document.getElementById('chk-start-system'),
  btnStart: document.getElementById('btn-start'),
  status: document.getElementById('status'),
  footerProvider: document.getElementById('footer-provider'),
  footerModel: document.getElementById('footer-model'),
};

let providers = {};
let activeProvider = 'google';
let resumeData = null;
let keyValid = false;

function defaultProviders() {
  const defaults = {};
  Object.keys(CATALOG).forEach((id) => {
    const cat = CATALOG[id];
    defaults[id] = {
      apiKey: '',
      model: cat.models[0],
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
  if (cfg.language) dom.selectLanguage.value = cfg.language;
  if (cfg.jobDescription) dom.inputJd.value = cfg.jobDescription;
  if (cfg.customInstructions) dom.inputInstructions.value = cfg.customInstructions;
  if (cfg.minimizeToTray != null) dom.chkMinimizeTray.checked = cfg.minimizeToTray;
  if (cfg.startWithSystem != null) dom.chkStartSystem.checked = cfg.startWithSystem;
  resumeData = cfg.resumeData || null;

  updateProviderUI();
  renderResumeResult(resumeData);
  updateJdCounter();
  updateFooter();
  initTitlebar({ mode: 'setup' });
  bindEvents();
}

function buildProviderTabs() {
  dom.providerTabs.innerHTML = Object.entries(CATALOG).map(([id, cat]) =>
    `<button class="provider-tab" data-provider="${id}">${cat.label}</button>`
  ).join('');
}

function updateProviderUI() {
  dom.providerTabs.querySelectorAll('.provider-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.provider === activeProvider);
  });

  const cat = CATALOG[activeProvider];
  dom.apiKeyLabel.textContent = cat.keyLabel;
  dom.apiKeyHint.textContent = cat.hint;
  dom.linkGetKey.href = cat.link;

  dom.selectModel.innerHTML = '';
  const group = document.createElement('optgroup');
  group.label = cat.label;
  cat.models.forEach((model) => {
    const opt = document.createElement('option');
    opt.value = model;
    opt.textContent = model;
    group.appendChild(opt);
  });
  dom.selectModel.appendChild(group);

  const saved = providers[activeProvider] || {};
  dom.inputApiKey.value = saved.apiKey || '';
  dom.selectModel.value = saved.model || cat.models[0];
  keyValid = false;
  dom.keyValidBadge.textContent = 'Not validated';
  dom.keyValidBadge.className = 'badge';
  dom.keyCredits.textContent = '';
  updateFooter();
}

function updateFooter() {
  const cat = CATALOG[activeProvider];
  dom.footerProvider.textContent = cat?.label || '—';
  dom.footerModel.textContent = dom.selectModel.value || '—';
}

function renderResumeResult(data) {
  if (!data?.parsed) {
    dom.parseResult.hidden = true;
    if (data?.fileName) {
      dom.fileText.textContent = data.fileName;
    }
    return;
  }

  dom.fileText.textContent = data.fileName;
  dom.parseResult.hidden = false;

  dom.skillsList.innerHTML = (data.skills?.length ? data.skills : ['No skills detected'])
    .map((s) => `<span class="tag tag--skill">${escapeHtml(s)}</span>`).join('');

  dom.projectsList.innerHTML = (data.projects?.length ? data.projects : ['No projects detected'])
    .map((p) => `<span class="tag">${escapeHtml(p)}</span>`).join('');
}

function updateJdCounter() {
  dom.jdCounter.textContent = `${dom.inputJd.value.length} chars`;
}

function saveCurrentProviderState() {
  providers[activeProvider] = {
    ...providers[activeProvider],
    apiKey: dom.inputApiKey.value.trim(),
    model: dom.selectModel.value,
    apiModel: resolveApiModel(activeProvider, dom.selectModel.value),
    serviceProvider: resolveProviderKey(activeProvider),
  };
}

function bindEvents() {
  dom.providerTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.provider-tab');
    if (!tab) return;
    saveCurrentProviderState();
    activeProvider = tab.dataset.provider;
    updateProviderUI();
  });

  dom.selectModel.addEventListener('change', () => {
    saveCurrentProviderState();
    updateFooter();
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

  dom.inputJd.addEventListener('input', updateJdCounter);

  dom.btnSummarizeJd.addEventListener('click', summarizeJd);
  dom.btnAnalyzeJd.addEventListener('click', summarizeJd);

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
    dom.status.textContent = 'Resume ready.';
  } else {
    dom.status.textContent = `Error: ${result.error}`;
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

  const serviceProvider = resolveProviderKey(activeProvider);
  const apiModel = resolveApiModel(activeProvider, dom.selectModel.value);

  const result = await api.validateApiKey({
    provider: serviceProvider,
    apiKey,
    model: apiModel,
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
    model: resolveApiModel(activeProvider, dom.selectModel.value),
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
    minimizeToTray: dom.chkMinimizeTray.checked,
    startWithSystem: dom.chkStartSystem.checked,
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

// Minimal markdown for JD summary (marked may not be loaded)
const marked = {
  parse: (md) => md.replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/^- (.+)/gm, '<li>$1</li>').replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>'),
};

init();
