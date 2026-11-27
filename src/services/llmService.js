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
  const { provider, providerConfig, question, screenText, images, resumeData, jobDescription, customInstructions, extraInfo, language, conversationHistory, chatMode, attachmentContext } = config;

  const systemPrompt = _buildSystemPrompt({ resumeData, jobDescription, customInstructions, extraInfo, language, chatMode });
  const userPrompt = _buildUserPrompt({ question, screenText, attachmentContext });
  const inlineImages = images || [];

  switch (provider) {
    case 'gemini':
      return await _streamGemini(providerConfig, systemPrompt, userPrompt, conversationHistory, inlineImages, onChunk);
    case 'openai':
      return await _streamOpenAI(providerConfig, systemPrompt, userPrompt, conversationHistory, inlineImages, onChunk);
    case 'anthropic':
      return await _streamAnthropic(providerConfig, systemPrompt, userPrompt, conversationHistory, inlineImages, onChunk);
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
    case 'kimi':
      return await _streamOpenAICompatible(providerConfig, systemPrompt, userPrompt, conversationHistory, inlineImages, onChunk, 'https://api.moonshot.cn/v1/chat/completions', 'Kimi');
    case 'nvidia':
      return await _streamOpenAICompatible(providerConfig, systemPrompt, userPrompt, conversationHistory, inlineImages, onChunk, 'https://integrate.api.nvidia.com/v1/chat/completions', 'NVIDIA');
    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}

// Helper to parse a message content string into Gemini parts (text + images)
function _parseMessageToParts(content) {
  const parts = [];
  // Regex to match markdown images ![alt](data:image/...;base64,...)
  const imageRegex = /!\[([^\]]*)\]\((data:image\/([^;]+);base64,([^\)]+))\)/g;
  let lastIndex = 0;
  let match;

  while ((match = imageRegex.exec(content)) !== null) {
    // Add text before the image
    if (match.index > lastIndex) {
      parts.push({ text: content.slice(lastIndex, match.index) });
    }
    // Add the image as an inline data part
    const mimeType = `image/${match[3]}`;
    const base64Data = match[4];
    parts.push({
      inlineData: {
        mimeType,
        data: base64Data
      }
    });
    lastIndex = match.index + match[0].length;
  }
  // Add any remaining text
  if (lastIndex < content.length) {
    parts.push({ text: content.slice(lastIndex) });
  }
  // If no parts (shouldn't happen), just add the whole text
  if (parts.length === 0) {
    parts.push({ text: content });
  }
  return parts;
}

// ─── Gemini Streaming ─────────────────────────────────────────────────────────
async function _streamGemini(config, systemPrompt, userPrompt, conversationHistory, inlineImages, onChunk) {
  const genAI = new GoogleGenerativeAI(config.apiKey);
  const model = genAI.getGenerativeModel({ 
    model: config.model || 'gemini-1.5-flash',
    systemInstruction: systemPrompt
  });

  const history = conversationHistory?.map(msg => {
    const role = msg.role === 'ai' ? 'model' : 'user';
    const parts = _parseMessageToParts(msg.content);
    return { role, parts };
  }) || [];

  const chat = model.startChat({ history });

  // Build user parts: text + any inline images
  let userParts = _parseMessageToParts(userPrompt);
  if (inlineImages?.length > 0) {
    const imageParts = inlineImages.map(img => ({
      inlineData: { mimeType: img.mimeType || 'image/png', data: img.base64 }
    }));
    userParts = [...imageParts, ...userParts];
  }

  const result = await chat.sendMessageStream(userParts);

  let fullText = '';
  for await (const chunk of result.stream) {
    const chunkText = chunk.text();
    fullText += chunkText;
    onChunk(chunkText);
  }

  return fullText;
}

// ─── OpenAI Streaming ─────────────────────────────────────────────────────────
async function _streamOpenAI(config, systemPrompt, userPrompt, conversationHistory, inlineImages, onChunk) {
  const apiKey = config.apiKey;
  const model = config.model || 'gpt-4o';

  // Build user content: text + images
  let userContent;
  if (inlineImages?.length > 0) {
    userContent = [
      ...inlineImages.map(img => ({
        type: 'image_url',
        image_url: { url: `data:${img.mimeType};base64,${img.base64}`, detail: 'high' }
      })),
      { type: 'text', text: userPrompt }
    ];
  } else {
    userContent = userPrompt;
  }

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userContent }
  ];

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, stream: true })
  });

  if (!response.ok) throw new Error(`OpenAI API error: ${response.status}`);
  return _readStream(response, onChunk);
}

// ─── Anthropic Streaming ──────────────────────────────────────────────────────
async function _streamAnthropic(config, systemPrompt, userPrompt, conversationHistory, inlineImages, onChunk) {
  const apiKey = config.apiKey;
  const model = config.model || 'claude-3-5-sonnet-20241022';

  // Build user content with optional images
  let userContent;
  if (inlineImages?.length > 0) {
    userContent = [
      ...inlineImages.map(img => ({
        type: 'image',
        source: { type: 'base64', media_type: img.mimeType || 'image/png', data: img.base64 }
      })),
      { type: 'text', text: userPrompt }
    ];
  } else {
    userContent = userPrompt;
  }

  const messages = [
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userContent }
  ];

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({ model, system: systemPrompt, messages, max_tokens: 4096, stream: true })
  });

  if (!response.ok) throw new Error(`Anthropic API error: ${response.status}`);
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

// ─── OpenAI-compatible streaming (Kimi, NVIDIA, etc.) ────────────────────────
async function _streamOpenAICompatible(config, systemPrompt, userPrompt, conversationHistory, inlineImages, onChunk, endpoint, label) {
  const apiKey = config.apiKey;
  const model = config.model;

  let userContent;
  if (inlineImages?.length > 0) {
    userContent = [
      ...inlineImages.map(img => ({
        type: 'image_url',
        image_url: { url: `data:${img.mimeType};base64,${img.base64}`, detail: 'high' }
      })),
      { type: 'text', text: userPrompt }
    ];
  } else {
    userContent = userPrompt;
  }

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(conversationHistory?.map(msg => ({
      role: msg.role === 'ai' ? 'assistant' : 'user',
      content: msg.content
    })) || []),
    { role: 'user', content: userContent }
  ];

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, stream: true, max_tokens: 4096 })
  });

  if (!response.ok) throw new Error(`${label} API error: ${response.status}`);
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
function _buildSystemPrompt({ resumeData, jobDescription, customInstructions, extraInfo, language, chatMode = 'interview' }) {
  const modeInstructions = {
    interview: 'You are in LIVE INTERVIEW MODE. Answer as the candidate would speak — confident, concise, first-person when appropriate. Reference resume and JD naturally.',
    coding: 'You are in CODING MODE. Structure: **Understanding**, **Approach**, **Complexity** (time/space), **Solution** (complete code), **Test Cases**, **Edge Cases**, **Optimization**.',
    system: 'You are in SYSTEM DESIGN MODE. Structure: **Requirements**, **High-Level Architecture**, **Components**, **Database**, **Scaling**, **Caching**, **Security**, **Trade-offs**.',
    mock: 'You are in MOCK INTERVIEW MODE. Act as the interviewer — ask one clear question at a time, then wait. Be professional and realistic.',
    general: 'You are in GENERAL CHAT MODE. Answer like ChatGPT — clear, helpful, well-structured Markdown.',
  };

  let prompt = `You are iBypass — a premium real-time interview copilot.

${modeInstructions[chatMode] || modeInstructions.interview}

FORMATTING RULES (always follow):
- Use clean Markdown with short paragraphs.
- Use bullet lists for enumerations.
- Use tables when comparing concepts.
- Use fenced code blocks with language tags for all code.
- For behavioral answers use **Situation**, **Task**, **Action**, **Result** headers.
- Be direct — no filler, no "As an AI model".
- Keep answers scannable in under 60 seconds of reading unless coding/system design.

`;

  if (customInstructions?.trim()) {
    prompt += `\n## Custom Instructions (priority)\n${customInstructions.trim()}\n`;
  }

  if (extraInfo?.trim()) {
    prompt += `\n## Extra Context & Background Information\n${extraInfo.trim().slice(0, 8000)}\n`;
  }

  if (jobDescription?.trim()) {
    prompt += `\n## Job Description (align answers to this role)\n${jobDescription.trim().slice(0, 5000)}\n`;
  }

  if (resumeData) {
    if (resumeData.aiSummary) {
      prompt += `\n## Candidate Resume — AI Summary\n${resumeData.aiSummary.slice(0, 4000)}\n`;
    }
    const raw = resumeData.rawText || (typeof resumeData === 'string' ? resumeData : '');
    if (raw) {
      prompt += `\n## Candidate Resume — Full Text\n${raw.slice(0, 8000)}\n`;
    } else if (!resumeData.aiSummary) {
      prompt += `\n## Candidate Resume\n${JSON.stringify(resumeData, null, 2).slice(0, 6000)}\n`;
    }
  }

  if (language && language !== 'auto') {
    prompt += `\nRespond in: ${language}\n`;
  }

  return prompt;
}

function _buildUserPrompt({ question, screenText, attachmentContext }) {
  let prompt = '';

  if (attachmentContext?.trim()) {
    prompt += `\n## Attached Context\n${attachmentContext.trim().slice(0, 8000)}\n`;
  }

  if (screenText && screenText.trim().length > 30) {
    prompt += `\n## On-Screen Content (OCR)\n${screenText.trim().slice(0, 6000)}\n`;
  }

  prompt += `\n## Current Question / Task\n${question?.trim() || 'Analyze all context above and provide the best interview answer.'}\n\n---\n\nAnswer now.`;

  return prompt;
}

async function validateApiKey({ provider, apiKey, model }) {
  if (!apiKey?.trim()) return { valid: false, message: 'No API key provided' };

  const serviceProvider = provider === 'google' ? 'gemini' : provider;

  try {
    if (serviceProvider === 'gemini') {
      const genAI = new GoogleGenerativeAI(apiKey);
      const m = genAI.getGenerativeModel({ model: model || 'gemini-1.5-flash' });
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

    if (serviceProvider === 'kimi') {
      const res = await fetch('https://api.moonshot.cn/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { valid: true, message: 'Valid', credits: 'Available' };
    }

    if (serviceProvider === 'nvidia') {
      const res = await fetch('https://integrate.api.nvidia.com/v1/models', {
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
    const m = genAI.getGenerativeModel({ model: model || 'gemini-1.5-flash' });
    const result = await m.generateContent(prompt);
    return result.response.text();
  }

  if (['openai', 'xai', 'deepseek', 'qwen', 'mistral', 'glm', 'kimi', 'nvidia'].includes(serviceProvider)) {
    const endpoints = {
      openai: 'https://api.openai.com/v1/chat/completions',
      xai: 'https://api.x.ai/v1/chat/completions',
      deepseek: 'https://api.deepseek.com/v1/chat/completions',
      qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      mistral: 'https://api.mistral.ai/v1/chat/completions',
      glm: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      kimi: 'https://api.moonshot.cn/v1/chat/completions',
      nvidia: 'https://integrate.api.nvidia.com/v1/chat/completions',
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

async function enhanceResume({ rawText, provider, apiKey, model }) {
  const serviceProvider = provider === 'google' ? 'gemini' : provider;
  const prompt = `Analyze this resume and produce a structured summary for an AI interview assistant. Include:
- Key skills and technologies
- Work experience highlights (company, role, achievements)
- Notable projects
- Education
- Strengths to emphasize in interviews
- Potential weak points to address

Resume:
${rawText.slice(0, 12000)}

Return clean Markdown. Be factual — only use information from the resume.`;

  if (serviceProvider === 'gemini') {
    const genAI = new GoogleGenerativeAI(apiKey);
    const m = genAI.getGenerativeModel({ model: model || 'gemini-1.5-flash' });
    const result = await m.generateContent(prompt);
    return result.response.text();
  }

  const endpoints = {
    openai: 'https://api.openai.com/v1/chat/completions',
    xai: 'https://api.x.ai/v1/chat/completions',
    deepseek: 'https://api.deepseek.com/v1/chat/completions',
    qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    mistral: 'https://api.mistral.ai/v1/chat/completions',
    glm: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    kimi: 'https://api.moonshot.cn/v1/chat/completions',
    nvidia: 'https://integrate.api.nvidia.com/v1/chat/completions',
    anthropic: null,
  };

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
        max_tokens: 2048,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic error: ${res.status}`);
    const data = await res.json();
    return data.content?.[0]?.text || '';
  }

  const endpoint = endpoints[serviceProvider];
  if (!endpoint) throw new Error('Enhance requires a supported provider');

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 2048,
    }),
  });
  if (!res.ok) throw new Error(`${serviceProvider} error: ${res.status}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

module.exports = {
  streamLLM,
  validateApiKey,
  summarizeText,
  enhanceResume,
};
