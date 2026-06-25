/**
 * src/services/llmService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * iBypass — Multi-LLM Support (OpenAI, Google, Anthropic, xAI, DeepSeek, Qwen, Mistral, GLM)
 *
 * Handles:
 *   - Streaming responses for low-latency UX
 *   - Prompt construction (combines question + screen text + resume)
 *   - Structured output formatting
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

const { GoogleGenerativeAI } = require('@google/generative-ai');

// ─── LLM Streaming Helper ─────────────────────────────────────────────────────
async function streamLLM(config, onChunk) {
  const { provider, providerConfig, question, screenText, resumeData, jobDescription, customInstructions, language, conversationHistory } = config;

  const systemPrompt = _buildSystemPrompt({ resumeData, jobDescription, customInstructions, language });
  const userPrompt = _buildUserPrompt({ question, screenText });

  switch (provider) {
    case 'gemini':
      return await _streamGemini(providerConfig, systemPrompt, userPrompt, conversationHistory, onChunk);
    case 'openai':
      return await _streamOpenAI(providerConfig, systemPrompt, userPrompt, conversationHistory, onChunk);
    case 'anthropic':
      return await _streamAnthropic(providerConfig, systemPrompt, userPrompt, conversationHistory, onChunk);
    case 'xai':
      return await _streamXAI(providerConfig, systemPrompt, userPrompt, conversationHistory, onChunk);
    case 'deepseek':
      return await _streamDeepSeek(providerConfig, systemPrompt, userPrompt, conversationHistory, onChunk);
    case 'qwen':
      return await _streamQwen(providerConfig, systemPrompt, userPrompt, conversationHistory, onChunk);
    case 'mistral':
      return await _streamMistral(providerConfig, systemPrompt, userPrompt, conversationHistory, onChunk);
    case 'glm':
      return await _streamGLM(providerConfig, systemPrompt, userPrompt, conversationHistory, onChunk);
    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}

// ─── Gemini Streaming ─────────────────────────────────────────────────────────
async function _streamGemini(config, systemPrompt, userPrompt, conversationHistory, onChunk) {
  const genAI = new GoogleGenerativeAI(config.apiKey);
  const model = genAI.getGenerativeModel({ 
    model: config.model || 'gemini-2.0-flash',
    systemInstruction: systemPrompt
  });

  const history = conversationHistory?.map(msg => ({
    role: msg.role === 'ai' ? 'model' : 'user',
    parts: [{ text: msg.content }]
  })) || [];

  const chat = model.startChat({ history });
  const result = await chat.sendMessageStream([userPrompt]);

  let fullText = '';
  for await (const chunk of result.stream) {
    const chunkText = chunk.text();
    fullText += chunkText;
    onChunk(chunkText);
  }

  return fullText;
}

// ─── OpenAI Streaming ─────────────────────────────────────────────────────────
async function _streamOpenAI(config, systemPrompt, userPrompt, conversationHistory, onChunk) {
  const apiKey = config.apiKey;
  const model = config.model || 'gpt-4o';

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userPrompt }
  ];

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true
    })
  });

  if (!response.ok) {
    throw new Error(`OpenAI API error: ${response.status}`);
  }

  return _readStream(response, onChunk);
}

// ─── Anthropic Streaming ──────────────────────────────────────────────────────
async function _streamAnthropic(config, systemPrompt, userPrompt, conversationHistory, onChunk) {
  const apiKey = config.apiKey;
  const model = config.model || 'claude-3-5-sonnet-20241022';

  const messages = [
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userPrompt }
  ];

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      system: systemPrompt,
      messages,
      max_tokens: 4096,
      stream: true
    })
  });

  if (!response.ok) {
    throw new Error(`Anthropic API error: ${response.status}`);
  }

  return _readAnthropicStream(response, onChunk);
}

// ─── xAI Streaming ────────────────────────────────────────────────────────────
async function _streamXAI(config, systemPrompt, userPrompt, conversationHistory, onChunk) {
  const apiKey = config.apiKey;
  const model = config.model || 'grok-3-mini';

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userPrompt }
  ];

  const response = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true
    })
  });

  if (!response.ok) {
    throw new Error(`xAI API error: ${response.status}`);
  }

  return _readStream(response, onChunk);
}

// ─── DeepSeek Streaming ───────────────────────────────────────────────────────
async function _streamDeepSeek(config, systemPrompt, userPrompt, conversationHistory, onChunk) {
  const apiKey = config.apiKey;
  const model = config.model || 'deepseek-chat';

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userPrompt }
  ];

  const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true
    })
  });

  if (!response.ok) {
    throw new Error(`DeepSeek API error: ${response.status}`);
  }

  return _readStream(response, onChunk);
}

// ─── Qwen Streaming ───────────────────────────────────────────────────────────
async function _streamQwen(config, systemPrompt, userPrompt, conversationHistory, onChunk) {
  const apiKey = config.apiKey;
  const model = config.model || 'qwen-plus';

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userPrompt }
  ];

  const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true
    })
  });

  if (!response.ok) {
    throw new Error(`Qwen API error: ${response.status}`);
  }

  return _readStream(response, onChunk);
}

// ─── Mistral Streaming ────────────────────────────────────────────────────────
async function _streamMistral(config, systemPrompt, userPrompt, conversationHistory, onChunk) {
  const apiKey = config.apiKey;
  const model = config.model || 'mistral-large-latest';

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userPrompt }
  ];

  const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true
    })
  });

  if (!response.ok) {
    throw new Error(`Mistral API error: ${response.status}`);
  }

  return _readStream(response, onChunk);
}

// ─── GLM Streaming ────────────────────────────────────────────────────────────
async function _streamGLM(config, systemPrompt, userPrompt, conversationHistory, onChunk) {
  const apiKey = config.apiKey;
  const model = config.model || 'glm-4-plus';

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userPrompt }
  ];

  const response = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true
    })
  });

  if (!response.ok) {
    throw new Error(`GLM API error: ${response.status}`);
  }

  return _readStream(response, onChunk);
}

// ─── Stream Readers ───────────────────────────────────────────────────────────
async function _readStream(response, onChunk) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value);
    const lines = chunk.split('\n').filter(line => line.trim() !== '');

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const dataStr = line.slice(6);
        if (dataStr === '[DONE]') continue;

        try {
          const data = JSON.parse(dataStr);
          const delta = data.choices?.[0]?.delta?.content;
          if (delta) {
            fullText += delta;
            onChunk(delta);
          }
        } catch (e) {
          // Ignore invalid JSON chunks
        }
      }
    }
  }

  return fullText;
}

async function _readAnthropicStream(response, onChunk) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value);
    const lines = chunk.split('\n').filter(line => line.trim() !== '');

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const dataStr = line.slice(6);
        try {
          const data = JSON.parse(dataStr);
          if (data.type === 'content_block_delta') {
            const delta = data.delta?.text;
            if (delta) {
              fullText += delta;
              onChunk(delta);
            }
          }
        } catch (e) {
          // Ignore invalid JSON chunks
        }
      }
    }
  }

  return fullText;
}

// ─── Prompt Builders ──────────────────────────────────────────────────────────
function _buildSystemPrompt({ resumeData, jobDescription, customInstructions, language }) {
  let prompt = `You are iBypass — a real-time AI interview assistant running locally on the candidate's machine.

Your job:
- Answer concisely, clearly, and helpfully.
- **For behavioral questions**: Use STAR format (Situation, Task, Action, Result).
- **For technical questions**: Use Concept, Explanation, Examples, Best Practices, Pitfalls.
- **For coding questions**: Use Problem Understanding, Approach, Complexity, Optimized Solution, Code, Test Cases, Edge Cases.
- **For system design questions**: Break it down clearly with bullet points and diagrams (Mermaid when appropriate).

`;

  if (customInstructions?.trim()) {
    prompt += `\nCustom Instructions:\n${customInstructions.trim()}\n`;
  }

  if (jobDescription?.trim()) {
    prompt += `\nJob Description Context:\n${jobDescription.trim().slice(0, 4000)}\n`;
  }

  if (resumeData) {
    prompt += `\nCandidate's Resume Context:\n${JSON.stringify(resumeData, null, 2)}\n`;
  }

  if (language !== 'auto' && language) {
    prompt += `\nRespond in language: ${language}\n`;
  }

  return prompt;
}

function _buildUserPrompt({ question, screenText }) {
  let prompt = '';

  if (screenText && screenText.trim().length > 50) {
    prompt += `\nOn-screen Content (OCR):\n${screenText}\n`;
  }

  prompt += `\nQuestion:\n${question || 'Please analyze the screen content and provide helpful context.'}\n\n---\n\nAnswer now in clean Markdown.`;

  return prompt;
}

async function validateApiKey({ provider, apiKey, model }) {
  if (!apiKey?.trim()) return { valid: false, message: 'No API key provided' };

  const serviceProvider = provider === 'google' ? 'gemini' : provider;

  try {
    if (serviceProvider === 'gemini') {
      const genAI = new GoogleGenerativeAI(apiKey);
      const m = genAI.getGenerativeModel({ model: model || 'gemini-2.0-flash' });
      await m.generateContent('Hi');
      return { valid: true, message: 'Valid', credits: 'Available' };
    }

    if (serviceProvider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { valid: true, message: 'Valid', credits: 'Available' };
    }

    if (serviceProvider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: model || 'claude-3-5-haiku-20241022',
          max_tokens: 8,
          messages: [{ role: 'user', content: 'Hi' }],
        }),
      });
      if (!res.ok && res.status !== 400) throw new Error(`HTTP ${res.status}`);
      return { valid: true, message: 'Valid', credits: 'Available' };
    }

    if (serviceProvider === 'xai') {
      const res = await fetch('https://api.x.ai/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { valid: true, message: 'Valid', credits: 'Available' };
    }

    if (serviceProvider === 'deepseek') {
      const res = await fetch('https://api.deepseek.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { valid: true, message: 'Valid', credits: 'Available' };
    }

    if (serviceProvider === 'qwen') {
      const res = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { valid: true, message: 'Valid', credits: 'Available' };
    }

    if (serviceProvider === 'mistral') {
      const res = await fetch('https://api.mistral.ai/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { valid: true, message: 'Valid', credits: 'Available' };
    }

    if (serviceProvider === 'glm') {
      const res = await fetch('https://open.bigmodel.cn/api/paas/v4/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { valid: true, message: 'Valid', credits: 'Available' };
    }

    return { valid: false, message: 'Provider not yet supported for validation' };
  } catch (err) {
    return { valid: false, message: err.message || 'Invalid API key' };
  }
}

async function summarizeText({ text, provider, apiKey, model }) {
  const serviceProvider = provider === 'google' ? 'gemini' : provider;
  const prompt = `Summarize this job description in 3-5 bullet points highlighting key requirements, skills, and responsibilities:\n\n${text.slice(0, 6000)}`;

  if (serviceProvider === 'gemini') {
    const genAI = new GoogleGenerativeAI(apiKey);
    const m = genAI.getGenerativeModel({ model: model || 'gemini-2.0-flash' });
    const result = await m.generateContent(prompt);
    return result.response.text();
  }

  if (['openai', 'xai', 'deepseek', 'qwen', 'mistral', 'glm'].includes(serviceProvider)) {
    const endpoints = {
      openai: 'https://api.openai.com/v1/chat/completions',
      xai: 'https://api.x.ai/v1/chat/completions',
      deepseek: 'https://api.deepseek.com/v1/chat/completions',
      qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      mistral: 'https://api.mistral.ai/v1/chat/completions',
      glm: 'https://open.bigmodel.cn/api/paas/v4/chat/completions'
    };

    const res = await fetch(endpoints[serviceProvider], {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 512,
      }),
    });
    if (!res.ok) throw new Error(`${serviceProvider} error: ${res.status}`);
    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
  }

  throw new Error('Summarize requires a configured API key for a supported provider');
}

module.exports = {
  streamLLM,
  validateApiKey,
  summarizeText,
};
