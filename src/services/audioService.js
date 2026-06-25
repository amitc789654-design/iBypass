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
  start() {
    if (this.isRecording) return;
    
    try {
      if (!this.rtAudio) {
        this.rtAudio = new RtAudio(RtAudioApi.WINDOWS_WASAPI);
      }

      const outputDevice = this.getDefaultOutputDevice();
      if (!outputDevice) {
        throw new Error('No default output device found');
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

    // Resample from 44100 to 16000 (simple nearest neighbor for now)
    const resampled = new Float32Array(Math.floor(monoInt16.length * this.sampleRate / 44100));
    const ratio = 44100 / this.sampleRate;
    for (let i = 0; i < resampled.length; i++) {
      const srcIndex = Math.floor(i * ratio);
      resampled[i] = monoInt16[srcIndex] / 32768.0; // Normalize to -1.0 to 1.0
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

let systemAudioRecorder = null;

function getSystemAudioRecorder() {
  if (!systemAudioRecorder) {
    systemAudioRecorder = new SystemAudioRecorder();
  }
  return systemAudioRecorder;
}

module.exports = {
  getSystemAudioRecorder,
  SystemAudioRecorder
};
