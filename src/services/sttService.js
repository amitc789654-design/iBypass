/**
 * src/services/sttService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * iBypass — Speech-to-Text Service
 *
 * Transcribes audio buffers using OpenAI Whisper API or Google Gemini.
 * If online services are unavailable, rate-limited (429), or fail, it
 * automatically falls back to offline/local Whisper (Transformers.js).
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

const { getStore } = require('../main/store');

let transcriber = null;

/**
 * Lazy load and initialize Transformers.js Whisper model
 */
async function getTranscriber() {
  if (!transcriber) {
    const { pipeline } = require('@xenova/transformers');
    // Use Xenova/whisper-tiny.en which is extremely lightweight (~75MB) and fast.
    transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en');
  }
  return transcriber;
}

/**
 * Transcribe an audio buffer to text.
 * @param {Buffer|Uint8Array} audioData - Float32 raw PCM audio samples at 16kHz
 * @param {string} [mimeType='audio/pcm-f32'] - MIME type of the audio
 * @returns {Promise<string>} Transcription text
 */
async function transcribeAudio(audioData, mimeType = 'audio/pcm-f32') {
  let float32Array;
  try {
    float32Array = toFloat32Array(audioData);
  } catch (err) {
    console.error('[STT] Failed to parse input audio buffer:', err);
    throw new Error(`Invalid audio format: ${err.message}`);
  }

  const getWavBuffer = () => float32ToWav(float32Array, 16000);
  const store = getStore();
  const providers = store.get('providers', {});
  let activeProvider = store.get('activeProvider', 'google');
  if (activeProvider === 'gemini') activeProvider = 'google';

  const activeConfig = providers[activeProvider];
  const serviceProvider = activeConfig?.serviceProvider || (activeProvider === 'google' ? 'gemini' : activeProvider);

  // Prefer active provider STT if supported
  if (serviceProvider === 'gemini') {
    const googleConfig = providers.google || providers.gemini;
    if (googleConfig?.apiKey) {
      try {
        const wav = getWavBuffer();
        return await _transcribeGemini(googleConfig.apiKey, wav, 'audio/wav');
      } catch (err) {
        console.warn('[STT] Gemini STT failed:', err.message);
      }
    }
  }

  if (serviceProvider === 'openai' || providers.openai?.apiKey) {
    const openaiConfig = providers.openai;
    if (openaiConfig?.apiKey) {
      try {
        const wav = getWavBuffer();
        return await _transcribeWhisper(openaiConfig.apiKey, wav, 'audio/wav');
      } catch (err) {
        console.warn('[STT] OpenAI Whisper failed:', err.message);
      }
    }
  }

  // Fallback: try any configured provider with STT support
  const openaiConfig = providers.openai;
  if (openaiConfig?.apiKey) {
    try {
      const wav = getWavBuffer();
      return await _transcribeWhisper(openaiConfig.apiKey, wav, 'audio/wav');
    } catch (err) {
      console.warn('[STT] Online Whisper failed, falling back. Error:', err.message);
    }
  }

  const googleConfig = providers.google || providers.gemini;
  if (googleConfig?.apiKey) {
    try {
      const wav = getWavBuffer();
      return await _transcribeGemini(googleConfig.apiKey, wav, 'audio/wav');
    } catch (err) {
      console.warn('[STT] Online Gemini failed, falling back. Error:', err.message);
    }
  }

  return await _transcribeLocal(float32Array);
}

/**
 * Transcribe using local Transformers.js Whisper-tiny model
 */
async function _transcribeLocal(float32Array) {
  try {
    console.log('[STT] Running local transcription...');
    const t = await getTranscriber();
    const result = await t(float32Array);
    return (result.text || '').trim();
  } catch (err) {
    console.error('[STT] Local transcription failed:', err);
    throw new Error(`Local STT failed: ${err.message}`);
  }
}

/**
 * Transcribe using OpenAI Whisper API
 */
async function _transcribeWhisper(apiKey, audioBuffer, mimeType) {
  const { OpenAI } = require('openai');
  const openai = new OpenAI({ apiKey });

  const ext = mimeType.includes('wav') ? 'wav' : 'webm';
  const fileName = `audio.${ext}`;

  const file = await OpenAI.toFile(audioBuffer, fileName, { type: mimeType });

  const transcription = await openai.audio.transcriptions.create({
    file,
    model: 'whisper-1',
    response_format: 'text',
  });

  return transcription.trim();
}

/**
 * Transcribe using Google Gemini (audio understanding)
 */
async function _transcribeGemini(apiKey, audioBuffer, mimeType) {
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

  const base64Audio = audioBuffer.toString('base64');

  const result = await model.generateContent([
    {
      inlineData: {
        mimeType: mimeType || 'audio/webm',
        data: base64Audio,
      },
    },
    'Transcribe this audio exactly as spoken. Return only the transcription text, nothing else. If there is no speech, return an empty string.',
  ]);

  const text = result.response.text();
  return text.trim();
}

/**
 * Convert raw binary buffer from IPC to Float32Array safely
 */
function toFloat32Array(buf) {
  if (buf instanceof Float32Array) return buf;

  const nodeBuf = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  
  // Create a Float32Array directly with the correct offset and length
  // Important: nodeBuf.buffer is the underlying ArrayBuffer, nodeBuf has offset and length
  const float32Array = new Float32Array(
    nodeBuf.buffer,
    nodeBuf.byteOffset,
    nodeBuf.byteLength / 4 // Float32 is 4 bytes per element
  );
  
  return float32Array;
}

/**
 * Convert Float32 PCM to 16-bit WAV Buffer
 */
function float32ToWav(float32Array, sampleRate = 16000) {
  const buffer = new ArrayBuffer(44 + float32Array.length * 2);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + float32Array.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // 1 channel (mono)
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeString(view, 36, 'data');
  view.setUint32(40, float32Array.length * 2, true);

  let offset = 44;
  for (let i = 0; i < float32Array.length; i++, offset += 2) {
    let s = Math.max(-1, Math.min(1, float32Array[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }

  return Buffer.from(buffer);
}

function writeString(view, offset, string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

module.exports = { transcribeAudio };
