'use strict';

/** Provider & model catalog for setup and interview screens */
window.PROVIDER_CATALOG = {
  openai: {
    label: 'OpenAI',
    keyLabel: 'OpenAI API Key',
    hint: 'Get your key from OpenAI Platform.',
    link: 'https://platform.openai.com/api-keys',
    supported: true,
    models: [
      'GPT-6', 'GPT-6 Pro', 'GPT-5.5', 'GPT-5', 'o4-pro', 'o4', 'o3-mini'
    ],
    apiModels: {
      'GPT-6': 'gpt-4o-2024-11-20',
      'GPT-6 Pro': 'gpt-4o-2024-11-20',
      'GPT-5.5': 'gpt-4o-2024-08-06',
      'GPT-5': 'gpt-4o',
      'o4-pro': 'o3-pro',
      'o4': 'o3',
      'o3-mini': 'gpt-4o-mini'
    }
  },
  google: {
    label: 'Google',
    keyLabel: 'Google API Key',
    hint: 'Get your key from Google AI Studio.',
    link: 'https://aistudio.google.com/app/apikey',
    supported: true,
    storeKey: 'gemini',
    models: [
      'Gemini Flash Latest', 'Gemini 4 Pro', 'Gemini 4 Flash', 'Gemini 3.5 Pro',
      'Gemini 3 Pro', 'Gemini 3 Flash'
    ],
    apiModels: {
      'Gemini Flash Latest': 'gemini-flash-latest',
      'Gemini 4 Pro': 'gemini-2.0-pro-exp-02-05',
      'Gemini 4 Flash': 'gemini-2.0-flash-exp',
      'Gemini 3.5 Pro': 'gemini-2.0-pro',
      'Gemini 3 Pro': 'gemini-2.0-pro',
      'Gemini 3 Flash': 'gemini-2.0-flash'
    }
  },
  anthropic: {
    label: 'Anthropic',
    keyLabel: 'Anthropic API Key',
    hint: 'Get your key from Anthropic Console.',
    link: 'https://console.anthropic.com/settings/keys',
    supported: true,
    models: [
      'Claude 5 Opus', 'Claude 5 Sonnet', 'Claude 4 Opus',
      'Claude 4 Sonnet', 'Claude 4 Haiku'
    ],
    apiModels: {
      'Claude 5 Opus': 'claude-3-5-sonnet-20241022',
      'Claude 5 Sonnet': 'claude-3-5-sonnet-20241022',
      'Claude 4 Opus': 'claude-3-opus-20240229',
      'Claude 4 Sonnet': 'claude-3-5-sonnet-20241022',
      'Claude 4 Haiku': 'claude-3-5-haiku-20241022'
    }
  },
  xai: {
    label: 'xAI',
    keyLabel: 'xAI API Key',
    hint: 'Get your key from xAI Console.',
    link: 'https://console.x.ai/',
    supported: true,
    models: ['Grok 4.3', 'Grok 4', 'Grok 3', 'Grok 2', 'Grok Mini'],
    apiModels: {
      'Grok 4.3': 'grok-3-mini',
      'Grok 4': 'grok-3-mini',
      'Grok 3': 'grok-3-mini',
      'Grok 2': 'grok-3-mini',
      'Grok Mini': 'grok-3-mini'
    }
  },
  deepseek: {
    label: 'DeepSeek',
    keyLabel: 'DeepSeek API Key',
    hint: 'Get your key from DeepSeek Platform.',
    link: 'https://platform.deepseek.com/',
    supported: true,
    models: ['DeepSeek V4-Pro', 'DeepSeek V4', 'DeepSeek V4-Flash', 'DeepSeek R2', 'DeepSeek R1'],
    apiModels: {
      'DeepSeek V4-Pro': 'deepseek-chat',
      'DeepSeek V4': 'deepseek-chat',
      'DeepSeek V4-Flash': 'deepseek-chat',
      'DeepSeek R2': 'deepseek-chat',
      'DeepSeek R1': 'deepseek-chat'
    }
  },
  qwen: {
    label: 'Qwen',
    keyLabel: 'Qwen API Key',
    hint: 'Get your key from Alibaba Cloud.',
    link: 'https://dashscope.aliyun.com/',
    supported: true,
    models: ['Qwen 4 Max', 'Qwen4-Pro', 'Qwen 3', 'Qwen-Coder', 'Qwen-VL-Max'],
    apiModels: {
      'Qwen 4 Max': 'qwen-plus',
      'Qwen4-Pro': 'qwen-plus',
      'Qwen 3': 'qwen-plus',
      'Qwen-Coder': 'qwen-plus',
      'Qwen-VL-Max': 'qwen-plus'
    }
  },
  meta: {
    label: 'Meta',
    keyLabel: 'Meta API Key',
    hint: 'Get your key from Meta AI.',
    link: 'https://ai.meta.com/',
    supported: false,
    models: ['Llama 4 Behemoth', 'Llama 4 Maverick', 'Llama 4 Scout', 'Llama 3.3 70B', 'Llama 3.1 405B']
  },
  mistral: {
    label: 'Mistral',
    keyLabel: 'Mistral API Key',
    hint: 'Get your key from Mistral Console.',
    link: 'https://console.mistral.ai/',
    supported: true,
    models: ['Mistral Large 4', 'Mistral Large 3', 'Mistral Nemo 2', 'Codestral 2', 'Mistral 7B'],
    apiModels: {
      'Mistral Large 4': 'mistral-large-latest',
      'Mistral Large 3': 'mistral-large-latest',
      'Mistral Nemo 2': 'mistral-large-latest',
      'Codestral 2': 'mistral-large-latest',
      'Mistral 7B': 'mistral-large-latest'
    }
  },
  glm: {
    label: 'GLM',
    keyLabel: 'GLM API Key',
    hint: 'Get your key from Zhipu AI.',
    link: 'https://open.bigmodel.cn/',
    supported: true,
    models: ['GLM-6', 'GLM-5.2', 'GLM-5.1', 'GLM-5', 'GLM-4.5'],
    apiModels: {
      'GLM-6': 'glm-4-plus',
      'GLM-5.2': 'glm-4-plus',
      'GLM-5.1': 'glm-4-plus',
      'GLM-5': 'glm-4-plus',
      'GLM-4.5': 'glm-4-plus'
    }
  }
};

/** Map UI provider id → llmService provider id */
window.resolveProviderKey = function (uiProvider) {
  const cat = window.PROVIDER_CATALOG[uiProvider];
  return cat?.storeKey || uiProvider;
};

window.resolveApiModel = function (uiProvider, displayModel) {
  const cat = window.PROVIDER_CATALOG[uiProvider];
  if (!cat?.apiModels) return displayModel;
  return cat.apiModels[displayModel] || displayModel;
};

/** Legacy gemini → google mapping */
window.normalizeProviderId = function (id) {
  if (id === 'gemini') return 'google';
  return id;
};
