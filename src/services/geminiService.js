/**
 * src/services/geminiService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * iBypass — Google Gemini API Integration
 *
 * Handles:
 *   - Streaming responses for low-latency UX
 *   - Prompt construction (combines question + screen text + resume)
 *   - Structured output formatting
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

const { GoogleGenerativeAI } = require('@google/generative-ai');

// ─── Gemini Streaming Helper ─────────────────────────────────────────────────
async function streamGemini(config, onChunk) {
  const genAI = new GoogleGenerativeAI(config.apiKey);
  const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

  const prompt = _buildPrompt(config);

  const result = await model.generateContentStream([prompt]);

  let fullText = '';
  for await (const chunk of result.stream) {
    const chunkText = chunk.text();
    fullText += chunkText;
    onChunk(chunkText);
  }

  return fullText;
}

// ─── Prompt Builder ───────────────────────────────────────────────────────────
function _buildPrompt({ question, screenText, resumeData, language, codeLang }) {
  let prompt = `You are iBypass — a real-time AI interview assistant running locally on the candidate's machine.

Your job:
- Answer concisely, clearly, and helpfully.
- If it's a behavioral question: use STAR format (Situation, Task, Action, Result).
- If it's a coding question: write clean, well-commented ${codeLang.toUpperCase()} code, with time/space complexity analysis and explanation.
- If it's a technical/system design question: break it down clearly with bullet points.

`;

  if (resumeData) {
    prompt += `
Candidate's Resume Context (only use to personalize answers):
${JSON.stringify(resumeData, null, 2)}
`;
  }

  if (screenText && screenText.trim().length > 50) {
    prompt += `
On-screen Content (from screen capture OCR — use to understand the question):
${screenText}
`;
  }

  if (language !== 'auto' && language) {
    prompt += `
Respond in language: ${language}
`;
  }

  prompt += `
Question:
${question || 'Please analyze the screen content and provide helpful context.'}

---

Answer now in a clean, readable format using Markdown.`;

  return prompt;
}

module.exports = {
  streamGemini,
};
