'use strict';

/** Capability keys shown in UI */
window.CAPABILITY_LABELS = {
  vision: { icon: '🖼', label: 'Vision', title: 'Image & screenshot understanding' },
  audio:  { icon: '🔊', label: 'Audio',  title: 'Native audio input to model' },
  stt:    { icon: '🎙', label: 'STT',    title: 'Speech-to-text via provider' },
};

/** Provider & model catalog for setup and interview screens */
window.PROVIDER_CATALOG = {
  openai: {
    label: 'OpenAI',
    keyLabel: 'OpenAI API Key',
    hint: 'Get your key from OpenAI Platform.',
    link: 'https://platform.openai.com/api-keys',
    supported: true,
    providerCapabilities: { vision: true, audio: false, stt: true },
    models: [
      'GPT-4o', 'GPT-4o mini', 'GPT-4.1', 'GPT-4.1 mini', 'o3', 'o3-mini', 'o4-mini'
    ],
    apiModels: {
      'GPT-4o': 'gpt-4o',
      'GPT-4o mini': 'gpt-4o-mini',
      'GPT-4.1': 'gpt-4.1',
      'GPT-4.1 mini': 'gpt-4.1-mini',
      'o3': 'o3',
      'o3-mini': 'o3-mini',
      'o4-mini': 'o4-mini',
    },
    modelCapabilities: {
      'GPT-4o':       { vision: true, audio: false, stt: true },
      'GPT-4o mini':  { vision: true, audio: false, stt: true },
      'GPT-4.1':      { vision: true, audio: false, stt: true },
      'GPT-4.1 mini': { vision: true, audio: false, stt: true },
      'o3':           { vision: true, audio: false, stt: true },
      'o3-mini':      { vision: true, audio: false, stt: true },
      'o4-mini':      { vision: true, audio: false, stt: true },
    },
  },
  google: {
    label: 'Google Gemini',
    keyLabel: 'Google API Key',
    hint: 'Get your key from Google AI Studio.',
    link: 'https://aistudio.google.com/app/apikey',
    supported: true,
    storeKey: 'gemini',
    providerCapabilities: { vision: true, audio: true, stt: true },
    models: [
      'Gemini 2.5 Pro', 'Gemini 2.5 Flash', 'Gemini 2.0 Flash',
      'Gemini 2.0 Flash-Lite', 'Gemini 1.5 Pro', 'Gemini 1.5 Flash'
    ],
    apiModels: {
      'Gemini 2.5 Pro': 'gemini-2.5-pro-preview-06-05',
      'Gemini 2.5 Flash': 'gemini-2.5-flash-preview-05-20',
      'Gemini 2.0 Flash': 'gemini-2.0-flash',
      'Gemini 2.0 Flash-Lite': 'gemini-2.0-flash-lite',
      'Gemini 1.5 Pro': 'gemini-1.5-pro',
      'Gemini 1.5 Flash': 'gemini-1.5-flash',
    },
    modelCapabilities: {
      'Gemini 2.5 Pro':       { vision: true, audio: true, stt: true },
      'Gemini 2.5 Flash':     { vision: true, audio: true, stt: true },
      'Gemini 2.0 Flash':     { vision: true, audio: true, stt: true },
      'Gemini 2.0 Flash-Lite':{ vision: true, audio: false, stt: true },
      'Gemini 1.5 Pro':       { vision: true, audio: true, stt: true },
      'Gemini 1.5 Flash':     { vision: true, audio: true, stt: true },
    },
  },
  anthropic: {
    label: 'Anthropic',
    keyLabel: 'Anthropic API Key',
    hint: 'Get your key from Anthropic Console.',
    link: 'https://console.anthropic.com/settings/keys',
    supported: true,
    providerCapabilities: { vision: true, audio: false, stt: false },
    models: [
      'Claude Sonnet 4', 'Claude 3.7 Sonnet', 'Claude 3.5 Sonnet',
      'Claude 3.5 Haiku', 'Claude 3 Opus'
    ],
    apiModels: {
      'Claude Sonnet 4': 'claude-sonnet-4-20250514',
      'Claude 3.7 Sonnet': 'claude-3-7-sonnet-20250219',
      'Claude 3.5 Sonnet': 'claude-3-5-sonnet-20241022',
      'Claude 3.5 Haiku': 'claude-3-5-haiku-20241022',
      'Claude 3 Opus': 'claude-3-opus-20240229',
    },
    modelCapabilities: {
      'Claude Sonnet 4':   { vision: true, audio: false, stt: false },
      'Claude 3.7 Sonnet': { vision: true, audio: false, stt: false },
      'Claude 3.5 Sonnet': { vision: true, audio: false, stt: false },
      'Claude 3.5 Haiku':  { vision: true, audio: false, stt: false },
      'Claude 3 Opus':     { vision: true, audio: false, stt: false },
    },
  },
  xai: {
    label: 'xAI',
    keyLabel: 'xAI API Key',
    hint: 'Get your key from xAI Console.',
    link: 'https://console.x.ai/',
    supported: true,
    providerCapabilities: { vision: false, audio: false, stt: false },
    models: ['Grok 3', 'Grok 3 mini', 'Grok 2'],
    apiModels: {
      'Grok 3': 'grok-3',
      'Grok 3 mini': 'grok-3-mini',
      'Grok 2': 'grok-2-1212',
    },
    modelCapabilities: {
      'Grok 3':      { vision: false, audio: false, stt: false },
      'Grok 3 mini': { vision: false, audio: false, stt: false },
      'Grok 2':      { vision: false, audio: false, stt: false },
    },
  },
  deepseek: {
    label: 'DeepSeek',
    keyLabel: 'DeepSeek API Key',
    hint: 'Get your key from DeepSeek Platform.',
    link: 'https://platform.deepseek.com/',
    supported: true,
    providerCapabilities: { vision: false, audio: false, stt: false },
    models: ['DeepSeek V3', 'DeepSeek R1', 'DeepSeek Chat'],
    apiModels: {
      'DeepSeek V3': 'deepseek-chat',
      'DeepSeek R1': 'deepseek-reasoner',
      'DeepSeek Chat': 'deepseek-chat',
    },
    modelCapabilities: {
      'DeepSeek V3':   { vision: false, audio: false, stt: false },
      'DeepSeek R1':   { vision: false, audio: false, stt: false },
      'DeepSeek Chat': { vision: false, audio: false, stt: false },
    },
  },
  qwen: {
    label: 'Qwen',
    keyLabel: 'Qwen API Key',
    hint: 'Get your key from Alibaba Cloud DashScope.',
    link: 'https://dashscope.aliyun.com/',
    supported: true,
    providerCapabilities: { vision: true, audio: false, stt: false },
    models: ['Qwen-Max', 'Qwen-Plus', 'Qwen-Turbo', 'Qwen-VL-Max', 'Qwen-Coder-Plus'],
    apiModels: {
      'Qwen-Max': 'qwen-max',
      'Qwen-Plus': 'qwen-plus',
      'Qwen-Turbo': 'qwen-turbo',
      'Qwen-VL-Max': 'qwen-vl-max',
      'Qwen-Coder-Plus': 'qwen-coder-plus',
    },
    modelCapabilities: {
      'Qwen-Max':        { vision: false, audio: false, stt: false },
      'Qwen-Plus':       { vision: false, audio: false, stt: false },
      'Qwen-Turbo':      { vision: false, audio: false, stt: false },
      'Qwen-VL-Max':     { vision: true, audio: false, stt: false },
      'Qwen-Coder-Plus': { vision: false, audio: false, stt: false },
    },
  },
  kimi: {
    label: 'Kimi (Moonshot)',
    keyLabel: 'Moonshot API Key',
    hint: 'Get your key from Moonshot AI platform.',
    link: 'https://platform.moonshot.cn/console/api-keys',
    supported: true,
    storeKey: 'kimi',
    providerCapabilities: { vision: true, audio: false, stt: false },
    models: ['Kimi K2', 'Kimi K1.5', 'Moonshot v1 128K', 'Moonshot v1 32K', 'Moonshot v1 8K'],
    apiModels: {
      'Kimi K2': 'kimi-k2-0711-preview',
      'Kimi K1.5': 'moonshot-v1-128k',
      'Moonshot v1 128K': 'moonshot-v1-128k',
      'Moonshot v1 32K': 'moonshot-v1-32k',
      'Moonshot v1 8K': 'moonshot-v1-8k',
    },
    modelCapabilities: {
      'Kimi K2':            { vision: true, audio: false, stt: false },
      'Kimi K1.5':          { vision: true, audio: false, stt: false },
      'Moonshot v1 128K':   { vision: false, audio: false, stt: false },
      'Moonshot v1 32K':    { vision: false, audio: false, stt: false },
      'Moonshot v1 8K':     { vision: false, audio: false, stt: false },
    },
  },
  nvidia: {
    label: 'NVIDIA Build',
    keyLabel: 'NVIDIA API Key',
    hint: 'Get your key from NVIDIA Build / NIM.',
    link: 'https://build.nvidia.com/',
    supported: true,
    storeKey: 'nvidia',
    providerCapabilities: { vision: true, audio: false, stt: false },
    models: [
      'Llama 3.3 70B', 'Llama 3.1 405B', 'Nemotron 70B',
      'Mixtral 8x22B', 'DeepSeek R1 NIM'
    ],
    apiModels: {
      'Llama 3.3 70B': 'meta/llama-3.3-70b-instruct',
      'Llama 3.1 405B': 'meta/llama-3.1-405b-instruct',
      'Nemotron 70B': 'nvidia/llama-3.1-nemotron-70b-instruct',
      'Mixtral 8x22B': 'mistralai/mixtral-8x22b-instruct-v0.1',
      'DeepSeek R1 NIM': 'deepseek-ai/deepseek-r1',
    },
    modelCapabilities: {
      'Llama 3.3 70B':    { vision: false, audio: false, stt: false },
      'Llama 3.1 405B':   { vision: false, audio: false, stt: false },
      'Nemotron 70B':     { vision: false, audio: false, stt: false },
      'Mixtral 8x22B':    { vision: false, audio: false, stt: false },
      'DeepSeek R1 NIM':  { vision: false, audio: false, stt: false },
    },
  },
  mistral: {
    label: 'Mistral',
    keyLabel: 'Mistral API Key',
    hint: 'Get your key from Mistral Console.',
    link: 'https://console.mistral.ai/',
    supported: true,
    providerCapabilities: { vision: true, audio: false, stt: false },
    models: ['Mistral Large', 'Mistral Medium', 'Mistral Small', 'Codestral', 'Pixtral Large'],
    apiModels: {
      'Mistral Large': 'mistral-large-latest',
      'Mistral Medium': 'mistral-medium-latest',
      'Mistral Small': 'mistral-small-latest',
      'Codestral': 'codestral-latest',
      'Pixtral Large': 'pixtral-large-latest',
    },
    modelCapabilities: {
      'Mistral Large':  { vision: false, audio: false, stt: false },
      'Mistral Medium': { vision: false, audio: false, stt: false },
      'Mistral Small':  { vision: false, audio: false, stt: false },
      'Codestral':      { vision: false, audio: false, stt: false },
      'Pixtral Large':  { vision: true, audio: false, stt: false },
    },
  },
  glm: {
    label: 'GLM (Zhipu)',
    keyLabel: 'GLM API Key',
    hint: 'Get your key from Zhipu AI.',
    link: 'https://open.bigmodel.cn/',
    supported: true,
    providerCapabilities: { vision: true, audio: false, stt: false },
    models: ['GLM-4-Plus', 'GLM-4-Air', 'GLM-4-Flash', 'GLM-4V-Plus'],
    apiModels: {
      'GLM-4-Plus': 'glm-4-plus',
      'GLM-4-Air': 'glm-4-air',
      'GLM-4-Flash': 'glm-4-flash',
      'GLM-4V-Plus': 'glm-4v-plus',
    },
    modelCapabilities: {
      'GLM-4-Plus':  { vision: false, audio: false, stt: false },
      'GLM-4-Air':   { vision: false, audio: false, stt: false },
      'GLM-4-Flash': { vision: false, audio: false, stt: false },
      'GLM-4V-Plus': { vision: true, audio: false, stt: false },
    },
  },
  meta: {
    label: 'Meta',
    keyLabel: 'Meta API Key',
    hint: 'Use NVIDIA Build or compatible host for Llama models.',
    link: 'https://ai.meta.com/',
    supported: false,
    providerCapabilities: { vision: false, audio: false, stt: false },
    models: ['Llama 4 Scout', 'Llama 4 Maverick', 'Llama 3.3 70B'],
    modelCapabilities: {},
  },
};

window.resolveProviderKey = function (uiProvider) {
  const cat = window.PROVIDER_CATALOG[uiProvider];
  return cat?.storeKey || uiProvider;
};

window.resolveApiModel = function (uiProvider, displayModel) {
  const cat = window.PROVIDER_CATALOG[uiProvider];
  if (!cat?.apiModels) return displayModel;
  return cat.apiModels[displayModel] || displayModel;
};

window.getModelCapabilities = function (uiProvider, displayModel) {
  const cat = window.PROVIDER_CATALOG[uiProvider];
  if (!cat) return { vision: false, audio: false, stt: false };
  return cat.modelCapabilities?.[displayModel] || cat.providerCapabilities || { vision: false, audio: false, stt: false };
};

window.renderCapabilityBadges = function (caps, compact) {
  if (!caps) return '';
  const keys = ['vision', 'audio', 'stt'];
  return keys.map((key) => {
    const meta = window.CAPABILITY_LABELS[key];
    const on = caps[key];
    return `<span class="cap-badge${on ? ' cap-badge--on' : ' cap-badge--off'}" title="${meta.title}">${compact ? meta.icon : meta.label}</span>`;
  }).join('');
};

/** Legacy gemini → google mapping */
window.normalizeProviderId = function (id) {
  if (id === 'gemini') return 'google';
  return id;
};
