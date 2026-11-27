# iBypass — Bug Observations & Fix Plan

This document catalogs known bugs in the iBypass codebase (v1.0.0), grouped by priority.  
Each entry includes the affected files/lines, root cause, impact, and the **minimum code change** required to fix it.

---

## Severity Summary

| Priority | Count | Areas |
|----------|-------|-------|
| **P0 — Critical** | 3 | Interviewer audio not detected, candidate mic spam |
| **P1 — High** | 4 | Wrong mic/device, STT accuracy, language limits, VAD tuning |
| **P2 — Medium** | 2 | Audio buffer race, fragile format conversion |
| **P3 — Minor** | 2 | Echo cancellation, volatile history |

---

## P0 — Critical (Audio Not Detected)

### [x] Bug 1 — Two conflicting system-audio capture systems (interviewer audio never detected)

**Files / Lines:**
- `src/main/ipcHandlers.js` — lines 462–485 (`ibypass:system-audio-toggle`), lines 45–95 (VAD + STT on `audify` recorder)
- `src/services/audioService.js` — `SystemAudioRecorder` class (lines 14–156)
- `src/renderer/overlay/overlay.js` — lines 755–810 (`startSystemAudioCapture` using `navigator.mediaDevices.getUserMedia`)

**Root Cause:**  
The app implements **two completely separate** paths for capturing interviewer audio:
1. Main-process path using `audify`/`RtAudio` WASAPI loopback (controlled via IPC `ibypass:system-audio-toggle`).
2. Renderer-process path in `overlay.js` using `navigator.mediaDevices.getUserMedia({chromeMediaSource: 'desktop'})`.

When the user toggles "Listen" in the overlay, only the renderer `getUserMedia` path starts. The main-process `audify` VAD listeners are never wired to that stream, so interviewer speech is either transcribed twice (if both happen to run) or not at all (most common — `chromeMediaSource: 'desktop'` often fails in Electron on Windows).

**Impact:** Interviewer audio is not detected or not transcribed. "Listen for interviewer" feature is broken.

**Fix (minimum code changes):**  
Remove the entire `navigator.mediaDevices.getUserMedia` block from `overlay.js` `startSystemAudioCapture()` (lines 755–810). Replace it with a call to the existing IPC:

```js
async function startSystemAudioCapture() {
  if (isSystemAudioCapturing) return;
  try {
    const res = await api.toggleSystemAudio();
    if (!res.success) throw new Error(res.error);
    isSystemAudioCapturing = true;
    dom.listenToggle.checked = true;
    setStatus('listening', 'Listening for interviewer…');
  } catch (err) {
    console.error('[SystemAudio] Start failed:', err);
    alert(`Failed to capture system audio: ${err.message}`);
    stopSystemAudioCapture();
  }
}
```

Also update `stopSystemAudioCapture()` to call `api.toggleSystemAudio()` again when active instead of tearing down the MediaRecorder stream.


### [x] Bug 2 — Candidate mic transcription auto-sends immediately (voice spam / incomplete sentences)

**Files / Lines:**
- `src/renderer/overlay/overlay.js` — lines 582–589 (`onCandidateTranscription` handler)

**Root Cause:**  
Every mic VAD chunk that transcribes triggers `await handleSend()` immediately:

```js
api.onCandidateTranscription(async (text) => {
  if (!text?.trim() || !isRecording) return;
  expandPanel();
  addTranscriptLine(text, 'candidate');
  dom.questionInput.value = text;
  autoResize();
  await handleSend();   // fires on every VAD chunk, mid-sentence
});
```

If the user pauses while speaking, VAD splits the utterance into multiple chunks, each firing a separate AI request with incomplete text.

**Impact:** Candidate's voice generates rapid-fire AI calls with partial sentences; poor UX and wasted API tokens.

**Fix (minimum code changes):**  
Add a debounce buffer so the mic text only sends after ~800 ms of silence:

```js
let micSendDebounce = null;

api.onCandidateTranscription(async (text) => {
  if (!text?.trim() || !isRecording) return;
  expandPanel();
  addTranscriptLine(text, 'candidate');
  dom.questionInput.value = text;
  autoResize();

  clearTimeout(micSendDebounce);
  micSendDebounce = setTimeout(async () => {
    micSendDebounce = null;
    await handleSend();
  }, 800);
});
```

Optionally expose a "Send on pause" toggle in setup so users can choose manual send instead.

### [x] Bug 3 — `getUserMedia` desktop audio unreliable / missing in Electron

**Files / Lines:**
- `src/renderer/overlay/overlay.js` — lines 763–767

**Root Cause:**  
The code requests a video stream just to access desktop audio, then immediately stops the video track:

```js
systemAudioStream = await navigator.mediaDevices.getUserMedia({
  audio: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: screenSource.id } },
  video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: screenSource.id, maxWidth: 1, maxHeight: 1, maxFrameRate: 1 } },
});
systemAudioStream.getVideoTracks().forEach(t => t.stop());
```

`chromeMediaSource: 'desktop'` is a Chrome-specific constraint. It frequently throws or returns no audio track in Electron, especially on Windows, causing the whole "Listen" feature to fail silently.

**Impact:** System-audio capture fails on many Windows machines.

**Fix (minimum code changes):**  
See Bug 1 — remove this block entirely and route through the main-process `audify` path via `api.toggleSystemAudio()`. No renderer-side `getUserMedia` needed for system audio.


## P1 — High

### [x] Bug 4 — No audio device selection (always uses default device)

**Files / Lines:**
- `src/services/audioService.js` — lines 36–40 (`getDefaultOutputDevice`), lines 178–182 (`getDefaultInputDevice`)
- `src/renderer/setup/setup.js` — no device dropdown UI

**Root Cause:**  
`SystemAudioRecorder` and `MicAudioRecorder` hardcode `devices.find(d => d.isDefaultOutput)` / `isDefaultInput`. If the user has multiple headsets, microphones, or virtual cables, there is no way to select the correct device. Interviewer loopback may capture the wrong output, or the mic may pick up the wrong input.

**Impact:** Wrong audio source captured; interviewer/candidate voice not detected even when hardware is fine.

**Fix (minimum code changes):**  
1. Expose `listDevices()` results through a new IPC `ibypass:listAudioDevices`.
2. Add a `<select>` dropdown in setup HTML/JS for system-audio device and mic device.
3. Save selected device IDs to store and pass them into `start()` instead of using `isDefaultOutput`/`isDefaultInput`.

### [ ] Bug 5 — Poor-quality nearest-neighbor resampling degrades STT accuracy

**Files / Lines:**
- `src/services/audioService.js` — lines 125–131 (system audio), lines 258–264 (mic audio)

**Root Cause:**  
Audio is resampled from 44.1 kHz to 16 kHz using nearest-neighbor (sample dropping):

```js
const resampled = new Float32Array(Math.floor(monoInt16.length * this.sampleRate / 44100));
const ratio = 44100 / this.sampleRate;
for (let i = 0; i < resampled.length; i++) {
  const srcIndex = Math.floor(i * ratio);
  resampled[i] = monoInt16[srcIndex] / 32768.0;
}
```

This introduces aliasing artifacts. Whisper-tiny.en is sensitive to audio quality, so transcription accuracy drops, especially on noisy or compressed audio.

**Impact:** Lower STT accuracy; interviewer/candidate words mis-transcribed.

**Fix (minimum code changes):**  
Replace the nearest-neighbor loop with linear interpolation:

```js
const resampled = new Float32Array(Math.floor(monoInt16.length * this.sampleRate / 44100));
const ratio = 44100 / this.sampleRate;
for (let i = 0; i < resampled.length; i++) {
  const srcPos = i * ratio;
  const srcIndex = Math.floor(srcPos);
  const frac = srcPos - srcIndex;
  const a = monoInt16[srcIndex] / 32768.0;
  const b = monoInt16[Math.min(srcIndex + 1, monoInt16.length - 1)] / 32768.0;
  resampled[i] = a + (b - a) * frac;
}
```

Apply to both `_processAudioChunk` methods (system + mic).

### [x] Bug 6 — Offline STT fallback is English-only

**Files / Lines:**
- `src/services/sttService.js` — lines 23–25

**Root Cause:**  
The local fallback model is hardcoded to English:

```js
transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en');
```

If the interview is in Spanish, French, Hindi, etc., and no online API key is configured, the offline fallback returns garbage or empty text.

**Impact:** Non-English interviews have no STT fallback when online keys are missing or rate-limited.

**Fix (minimum code changes):**  
Change the model ID to the multilingual tiny model:

```js
transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny');
```

Add a `language` option passed from store (already captured in setup) to the pipeline call if supported.

### [ ] Bug 7 — Hardcoded VAD thresholds (no calibration)

**Files / Lines:**
- `src/main/ipcHandlers.js` — lines 41–42, 59, 66, 101–102, 117–118
- `src/renderer/overlay/overlay.js` — lines 107–110, 116–118, 844–856

**Root Cause:**  
VAD uses magic numbers:

```js
const SILENCE_THRESHOLD = 15;   // frames
const MIN_AUDIO_FRAMES = 50;
if (avgAmplitude > 0.01) { ... } // fixed amplitude
// overlay:
const SYS_SILENCE_THRESHOLD = 15; // 0–255 analyser range
const MIC_SILENCE_THRESHOLD = 12;
```

These work only for specific mic gain levels and room conditions. Quiet speakers never cross `0.01`; loud rooms never reach silence.

**Impact:** Voice not detected (too quiet) or never stops detecting (too loud).

**Fix (minimum code changes):**  
Add a one-time "Calibrate Audio" step in setup:
1. Record 2 seconds of ambient noise.
2. Compute `noiseFloor = average amplitude`.
3. Set `speechThreshold = noiseFloor * 3` (configurable multiplier).
4. Store `vadThreshold` in `electron-store` and read it in both main-process and overlay VAD instead of hardcoded values.

Also add a simple audio-level visualizer (canvas bar) in the overlay HUD so the user can see if their voice is crossing the threshold.


## P2 — Medium

### [ ] Bug 8 — Audio buffer race condition in main-process VAD

**Files / Lines:**
- `src/main/ipcHandlers.js` — lines 45–81 and 97–134

**Root Cause:**  
The `recorder.on('data')` handler appends to `currentAudioBuffer`, and when silence is detected it calls async `processAudioBuffer()` then **immediately resets** `currentAudioBuffer = new Float32Array()`. If speech resumes quickly, new chunks fill the buffer while the previous STT call is still pending, causing data loss or corruption.

**Impact:** Dropped or garbled transcription when the speaker talks continuously with short pauses.

**Fix (minimum code changes):**  
Add an `isProcessing` guard:

```js
let isProcessing = false;

recorder.on('data', (chunk) => {
  if (isProcessing) return; // skip until previous STT finishes
  // ... existing buffer logic ...
  if (silenceFrames >= SILENCE_THRESHOLD) {
    isProcessing = true;
    if (currentAudioBuffer.length >= MIN_AUDIO_FRAMES) {
      await processAudioBuffer(currentAudioBuffer);
    }
    currentAudioBuffer = new Float32Array();
    isProcessing = false;
  }
});
```

Note: make the outer handler `async` or wrap in a self-invoking async function.

### [ ] Bug 9 — Fragile `toFloat32Array` conversion in STT service

**Files / Lines:**
- `src/services/sttService.js` — lines 166–180

**Root Cause:**  
The function handles `Float32Array`, `Buffer`, `Uint8Array`, and `ArrayBuffer` through multiple conversion paths (`Buffer.from(buf)`, then reconstructing `Float32Array` from `nodeBuf.buffer`). When called from `overlay.js` with `Float32PCM.buffer` (an `ArrayBuffer`), the offset/byteLength handling can misalign on certain Node/Electron versions.

**Impact:** Occasional STT failures or corrupted audio passed to Whisper.

**Fix (minimum code changes):**  
Simplify to accept only `Float32Array` from the caller, and ensure callers pass a proper `Float32Array` (not `.buffer`):

```js
function toFloat32Array(buf) {
  if (buf instanceof Float32Array) return buf;
  return new Float32Array(Buffer.from(buf));
}
```

Update `overlay.js` callers to pass `Float32PCM` directly instead of `Float32PCM.buffer`.

## P3 — Minor

### [ ] Bug 10 — No echo cancellation / noise suppression on candidate mic

**Files / Lines:**
- `src/services/audioService.js` — `MicAudioRecorder` class (lines 158–284)

**Root Cause:**  
The mic recorder opens a raw RtAudio stream with no echo cancellation, noise suppression, or auto-gain control. The candidate's own voice can echo from speakers back into the mic, causing false STT triggers and feedback.

**Impact:** Candidate mic picks up speaker echo; false transcriptions.

**Fix (minimum code changes):**  
Enable echo cancellation if the underlying API supports it, or at minimum add a software gate: only emit mic data when amplitude is clearly above a noise floor (see Bug 7 calibration). A full noise-suppression library (e.g., RNNoise) can be added later.

### [ ] Bug 11 — Chat history is volatile (lost on restart)

**Files / Lines:**
- `src/renderer/overlay/overlay.js` — `messages` state is in-memory only (line 67)
- `src/main/store.js` — no `chatHistory` schema entry

**Root Cause:**  
The conversation `messages` array exists only in the overlay renderer's memory. When the overlay window closes or the app restarts, all history is gone. There is no save/load of past interview sessions.

**Impact:** Users cannot review previous interview answers or resume a session.

**Fix (minimum code changes):**  
1. Add `chatHistory: { type: 'array', default: [] }` to the `electron-store` schema in `store.js`.
2. In `overlay.js`, after each `onLlmDone`, push the completed exchange to `messages` and call `api.saveConfig({ chatHistory: messages })`.
3. On `loadConfig()`, restore `messages` from `config.chatHistory` and re-render.

---

## Recommended Fix Order (Minimum Effort First)

| Order | Bug | Priority | Est. Effort | Files to Touch |
|-------|-----|----------|-------------|----------------|
| 1 | Bug 3 + Bug 1: unify to main-process `audify` audio | P0 | Medium | `overlay.js`, `ipcHandlers.js` |
| 2 | Bug 2: debounce mic auto-send | P0 | Low | `overlay.js` |
| 3 | Bug 9: simplify `toFloat32Array` | P2 | Low | `sttService.js`, `overlay.js` |
| 4 | Bug 5: linear-interpolation resampler | P1 | Low | `audioService.js` |
| 5 | Bug 6: multilingual Whisper fallback | P1 | Low | `sttService.js` |
| 6 | Bug 8: `isProcessing` guard on VAD buffer | P2 | Low | `ipcHandlers.js` |
| 7 | Bug 7: VAD calibration + threshold from store | P1 | Medium | `setup.js`, `store.js`, `audioService.js`, `ipcHandlers.js`, `overlay.js` |
| 8 | Bug 4: audio device selection dropdown | P1 | Medium | `setup.html`, `setup.js`, `ipcHandlers.js`, `audioService.js` |
| 9 | Bug 10: echo gate / noise floor | P3 | Low | `audioService.js` |
| 10 | Bug 11: persist chat history | P3 | Medium | `store.js`, `overlay.js` |

---

## Bug Fix Status Summary

### ✅ Fixed (11 bugs)

| Bug | Priority | Issue | Fix Applied |
|-----|----------|-------|-------------|
| Bug 1 | P0 | Two conflicting system-audio capture systems — interviewer audio not detected | Removed `navigator.mediaDevices.getUserMedia` block from `overlay.js`; route all system audio through main-process `audify` IPC (`api.toggleSystemAudio()`) |
| Bug 2 | P0 | Candidate mic auto-sends immediately on every VAD chunk — voice spam | Added 800ms debounce before `handleSend()` in `onCandidateTranscription` handler |
| Bug 3 | P0 | `getUserMedia` desktop audio unreliable / missing in Electron | Removed as part of Bug 1 — no renderer-side `getUserMedia` needed |
| Bug 4 | P1 | No audio device selection — always uses default device | Added `deviceId` parameter to `start()` methods in `audioService.js`; added `ibypass:listAudioDevices` IPC handler; toggle handlers now read stored deviceIds |

### ✅ Fixed (11 bugs)

| Bug | Priority | Issue | Fix Applied |
|-----|----------|-------|-------------|
| Bug 1 | P0 | Two conflicting system-audio capture systems — interviewer audio not detected | Removed `navigator.mediaDevices.getUserMedia` block from `overlay.js`; route all system audio through main-process `audify` IPC (`api.toggleSystemAudio()`) |
| Bug 2 | P0 | Candidate mic auto-sends immediately on every VAD chunk — voice spam | Added 800ms debounce before `handleSend()` in `onCandidateTranscription` handler |
| Bug 3 | P0 | `getUserMedia` desktop audio unreliable / missing in Electron | Removed as part of Bug 1 — no renderer-side `getUserMedia` needed |
| Bug 4 | P1 | No audio device selection — always uses default device | Added `deviceId` parameter to `start()` methods in `audioService.js`; added `ibypass:listAudioDevices` IPC handler; toggle handlers now read stored deviceIds |
| Bug 5 | P1 | Poor-quality nearest-neighbor resampling degrades STT accuracy | Replaced nearest-neighbor with linear interpolation resampler in `audioService.js` |
| Bug 6 | P1 | Offline STT fallback is English-only | Changed model from `Xenova/whisper-tiny.en` to `Xenova/whisper-tiny` (multilingual) |
| Bug 7 | P1 | Hardcoded VAD thresholds — no calibration for mic gain/room | Added `vadThreshold` and `noiseFloor` to store; calibrated VAD in `ipcHandlers.js` and `overlay.js` |
| Bug 8 | P2 | Audio buffer race condition in main-process VAD | Added `isProcessing` guard in both system-audio and mic `on('data')` handlers |
| Bug 9 | P2 | Fragile `toFloat32Array` conversion in STT service | Simplified `toFloat32Array()` to pass-through `Float32Array` or convert via `new Float32Array(Buffer.from(buf))` |
| Bug 10 | P3 | No echo cancellation / noise suppression on candidate mic | Added software echo gate in `MicAudioRecorder._processAudioChunk()` that suppresses audio when amplitude < `vadThreshold` |
| Bug 11 | P3 | Chat history is volatile — lost on restart | Added `chatHistory: { type: 'array', default: [] }` to electron-store schema; `loadConfig()` restores; `onLlmDone()` saves persistently |

### Recommended Changes Going Forward

1. **Test P0 fixes on Windows** with the target microphone and speakers before moving to P1 UI work.
2. **Prioritize Bug 4 (device selection)** if users report wrong mic/audio source being captured.
3. **Prioritize Bug 5 (linear interpolation resampler)** if STT transcription quality is poor.
4. **Prioritize Bug 6 (multilingual Whisper)** if non-English interviews are needed.
5. **After P0/P1 fixes are stable**, proceed to P2/P3 bugs for polish.

---

## How to Use This Document

1. Start with **Order 1 and 2** — these fix the "interviewer audio not detected" and "my voice not detected / spam" issues with the fewest code changes.
2. Test on a Windows machine with the target microphone and speakers before moving to P1 UI work.
3. After P0/P1 fixes are stable, proceed to P2/P3 for polish.

