/**
 * src/services/screenService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * iBypass — Screen Capture & OCR (Tesseract.js)
 *
 * Captures the primary display and runs OCR to extract on-screen text.
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

const screenshot = require('screenshot-desktop');
const Tesseract = require('tesseract.js');
const fs = require('fs/promises');
const path = require('path');
const os = require('os');

async function captureAndOCR() {
  const tempDir = os.tmpdir();
  const imgPath = path.join(tempDir, `ibypass-capture-${Date.now()}.png`);

  try {
    // Capture screen
    await screenshot({ filename: imgPath });

    // Run OCR
    const result = await Tesseract.recognize(imgPath, 'eng', {
      logger: () => {} // Suppress verbose logs
    });

    // Cleanup temp file
    await fs.unlink(imgPath).catch(() => {});

    return result.data.text.trim();
  } catch (err) {
    console.error('[ScreenService] Capture/OCR error:', err);
    await fs.unlink(imgPath).catch(() => {}); // Cleanup even on error
    throw err;
  }
}

module.exports = {
  captureAndOCR,
};
