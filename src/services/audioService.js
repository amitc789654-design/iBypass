/**
 * src/services/audioService.js
 * ─────────────────────────────────────────────────────────────────────
 * iBypass — Audio Capture & Speech-to-Text (STT)
 * Uses Audify for reliable system audio capture (WASAPI loopback)
 * ─────────────────────────────────────────────────────────────────────
 */

'use strict';

const { RtAudio, RtAudioApi, RtAudioFormat } = require('audify');
const EventEmitter = require('events');

class SystemAudioRecorder extends EventEmitter {
  constructor() {
    super();
    this.rtAudio = null;
    this.streamId = null;
    this.isRecording = false;
    this.audioBuffer = [];
    this.sampleRate = 16000; // 16kHz for Whisper
    this.channels = 1; // Mono for Whisper
    this.frameSize = 512;
  }

  // List available audio devices
  listDevices() {
    if (!this.rtAudio) {
      this.rtAudio = new RtAudio(RtAudioApi.WINDOWS_WASAPI);
    }
    const devices = this.rtAudio.getDevices();
    return devices;
  }

  // Get default output device (for loopback capture)
  getDefaultOutputDevice() {
    const devices = this.listDevices();
    const defaultOutputDevice = devices.find(d => d.isDefaultOutput);
    return defaultOutputDevice;
  }

  // Start system audio capture (loopback)
  start(deviceId) {
    if (this.isRecording) return;
    
    try {
      if (!this.rtAudio) {
        this.rtAudio = new RtAudio(RtAudioApi.WINDOWS_WASAPI);
      }

      const outputDevice = deviceId
        ? this.rtAudio.getDevices().find(d => d.id === deviceId)
        : this.getDefaultOutputDevice();
      if (!outputDevice) {
        throw new Error('No output device found');
      }

      // Configure input parameters for loopback capture (WASAPI loopback)
      const inputParams = {
        deviceId: outputDevice.id,
        nChannels: 2, // Capture stereo first
        firstChannel: 0
      };

      // Open RtAudio stream
      this.streamId = this.rtAudio.openStream(
        null, // No output needed
        inputParams,
        RtAudioFormat.RTAUDIO_SINT16,
        44100, // Use native sample rate
        this.frameSize,
        'SystemAudioCapture',
        (inputBuffer) => {
          // Process audio buffer: convert to 16kHz mono
          this._processAudioChunk(inputBuffer);
        },
        null, // No output callback
        0,
        (type, msg) => {
          console.error('[SystemAudio] RtAudio error:', type, msg);
          this.emit('error', new Error(msg));
        }
      );

      this.rtAudio.start(this.streamId);
      this.isRecording = true;
      this.audioBuffer = [];
      console.log('[SystemAudio] Capture started successfully');
      this.emit('started');
    } catch (err) {
      console.error('[SystemAudio] Failed to start capture:', err);
      this.emit('error', err);
    }
  }

  // Stop system audio capture
  stop() {
    if (!this.isRecording) return;
    
    try {
      if (this.streamId !== null) {
        this.rtAudio.stop(this.streamId);
        this.rtAudio.closeStream(this.streamId);
        this.streamId = null;
      }
      this.isRecording = false;
      console.log('[SystemAudio] Capture stopped');
      this.emit('stopped');
    } catch (err) {
      console.error('[SystemAudio] Failed to stop capture:', err);
      this.emit('error', err);
    }
  }

  // Process audio chunk: convert from 44.1kHz stereo to 16kHz mono Float32
  _processAudioChunk(inputBuffer) {
    // inputBuffer is 16-bit stereo (44100Hz)
    // Convert to Float32Array
    const int16Array = new Int16Array(inputBuffer.buffer, inputBuffer.byteOffset, inputBuffer.length / 2);
    
    // Convert stereo to mono
    const monoInt16 = new Int16Array(int16Array.length / 2);
    for (let i = 0; i < monoInt16.length; i++) {
      monoInt16[i] = (int16Array[i * 2] + int16Array[i * 2 + 1]) / 2;
    }

    // Resample from 44100 to 16000 using linear interpolation for better quality
    const resampledLength = Math.floor(monoInt16.length * this.sampleRate / 44100);
    const ratio = 44100 / this.sampleRate;
    const resampled = new Float32Array(resampledLength);
    for (let i = 0; i < resampledLength; i++) {
      const srcIndex = i * ratio;
      const srcFloor = Math.floor(srcIndex);
      const srcCeil = Math.min(srcFloor + 1, monoInt16.length - 1);
      const frac = srcIndex - srcFloor;
      // Linear interpolation: (1-fraction) * sample[floor] + fraction * sample[ceil]
      resampled[i] = (monoInt16[srcFloor] * (1.0 - frac) + monoInt16[srcCeil] * frac) / 32768.0; // Normalize to -1.0 to 1.0
    }

    // Add to buffer
    this.audioBuffer.push(resampled);
    
    // Emit data for real-time processing
    this.emit('data', resampled);
  }

  // Get accumulated audio as single Float32Array
  getAudioBuffer() {
    const totalLength = this.audioBuffer.reduce((sum, chunk) => sum + chunk.length, 0);
    const result = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of this.audioBuffer) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  }

  // Clear audio buffer
  clearAudioBuffer() {
    this.audioBuffer = [];
  }
}

class MicAudioRecorder extends EventEmitter {
  constructor(vadThreshold = 0.01) {
    super();
    this.rtAudio = null;
    this.streamId = null;
    this.isRecording = false;
    this.audioBuffer = [];
    this.sampleRate = 16000; // 16kHz for Whisper
    this.channels = 1; // Mono
    this.frameSize = 512;
    this.vadThreshold = vadThreshold;
  }

  // List available devices
  listDevices() {
    if (!this.rtAudio) {
      this.rtAudio = new RtAudio(RtAudioApi.WINDOWS_WASAPI);
    }
    return this.rtAudio.getDevices();
  }

  // Find the default input device (microphone)
  getDefaultInputDevice() {
    const devices = this.listDevices();
    const defaultInputDevice = devices.find(d => d.isDefaultInput);
    return defaultInputDevice;
  }

  // Start microphone capture
  start(deviceId) {
    if (this.isRecording) return;

    try {
      if (!this.rtAudio) {
        this.rtAudio = new RtAudio(RtAudioApi.WINDOWS_WASAPI);
      }

      const inputDevice = deviceId
        ? this.rtAudio.getDevices().find(d => d.id === deviceId)
        : this.getDefaultInputDevice();
      if (!inputDevice) {
        throw new Error('No input device found');
      }

      // Configure parameters to capture from microphone
      const inputParams = {
        deviceId: inputDevice.id,
        nChannels: 1, // Capture mono
        firstChannel: 0
      };

      this.streamId = this.rtAudio.openStream(
        null, // No output stream
        inputParams,
        RtAudioFormat.RTAUDIO_SINT16,
        44100, // Native input sample rate
        this.frameSize,
        'MicAudioCapture',
        (inputBuffer) => {
          this._processAudioChunk(inputBuffer);
        },
        null,
        0,
        (type, msg) => {
          console.error('[MicAudio] RtAudio error:', type, msg);
          this.emit('error', new Error(msg));
        }
      );

      this.rtAudio.start(this.streamId);
      this.isRecording = true;
      this.audioBuffer = [];
      console.log('[MicAudio] Microphone capture started');
      this.emit('started');
    } catch (err) {
      console.error('[MicAudio] Failed to start microphone capture:', err);
      this.emit('error', err);
    }
  }

  // Stop microphone capture
  stop() {
    if (!this.isRecording) return;

    try {
      if (this.streamId !== null) {
        this.rtAudio.stop(this.streamId);
        this.rtAudio.closeStream(this.streamId);
        this.streamId = null;
      }
      this.isRecording = false;
      console.log('[MicAudio] Microphone capture stopped');
      this.emit('stopped');
    } catch (err) {
      console.error('[MicAudio] Failed to stop microphone capture:', err);
      this.emit('error', err);
    }
  }

  // Process chunk: convert 44.1kHz mono SINT16 to 16kHz mono Float32
  _processAudioChunk(inputBuffer) {
    const int16Array = new Int16Array(inputBuffer.buffer, inputBuffer.byteOffset, inputBuffer.length / 2);

    // Resample mono from 44100 to 16000
    const resampled = new Float32Array(Math.floor(int16Array.length * this.sampleRate / 44100));
    const ratio = 44100 / this.sampleRate;
    for (let i = 0; i < resampled.length; i++) {
      const srcIndex = Math.floor(i * ratio);
      resampled[i] = int16Array[srcIndex] / 32768.0; // Normalize
    }

    // Echo cancellation / noise suppression gate:
    // Only emit mic data when amplitude is clearly above the noise floor.
    // This prevents speaker echo from triggering STT false positives.
    const amplitude = resampled.length > 0 ? Math.max(...resampled.map(Math.abs)) || 0 : 0;
    if (amplitude < this.vadThreshold) {
      // Silence / echo - don't emit
      return;
    }

    this.audioBuffer.push(resampled);
    this.emit('data', resampled);
  }

  getAudioBuffer() {
    const totalLength = this.audioBuffer.reduce((sum, chunk) => sum + chunk.length, 0);
    const result = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of this.audioBuffer) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  }

  clearAudioBuffer() {
    this.audioBuffer = [];
  }
}

let systemAudioRecorder = null;
let isSystemAudioRecording = false;

function getSystemAudioRecorder() {
  if (!systemAudioRecorder) {
    systemAudioRecorder = new SystemAudioRecorder();
  }
  return systemAudioRecorder;
}

function startSystemAudioCapture(deviceId) {
  if (isSystemAudioRecording) return;
  const recorder = getSystemAudioRecorder();
  recorder.start(deviceId);
  isSystemAudioRecording = true;
  return true;
}

function stopSystemAudioCapture() {
  if (!isSystemAudioRecording) return;
  const recorder = getSystemAudioRecorder();
  recorder.stop();
  isSystemAudioRecording = false;
  return true;
}

function getSystemAudioCaptureStatus() {
  return isSystemAudioRecording;
}

let micAudioRecorder = null;
let isMicAudioRecording = false;

function getMicAudioRecorder() {
  if (!micAudioRecorder) {
    micAudioRecorder = new MicAudioRecorder();
  }
  return micAudioRecorder;
}

function startMicAudioCapture(deviceId, vadThreshold) {
  if (isMicAudioRecording) return;
  const recorder = getMicAudioRecorder();
  recorder.start(deviceId, vadThreshold);
  isMicAudioRecording = true;
  return true;
}

function stopMicAudioCapture() {
  if (!isMicAudioRecording) return;
  const recorder = getMicAudioRecorder();
  recorder.stop();
  isMicAudioRecording = false;
  return true;
}

function getMicAudioCaptureStatus() {
  return isMicAudioRecording;
}

module.exports = {
  getSystemAudioRecorder,
  SystemAudioRecorder,
  startSystemAudioCapture,
  stopSystemAudioCapture,
  getSystemAudioCaptureStatus,

  getMicAudioRecorder,
  MicAudioRecorder,
  startMicAudioCapture,
  stopMicAudioCapture,
  getMicAudioCaptureStatus
};
