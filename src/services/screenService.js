/**
 * src/services/screenService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * iBypass — Screen Capture
 *
 * Captures the primary display.
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

const screenshot = require('screenshot-desktop');

async function captureFullScreen() {
  try {
    // Capture screen and get as base64
    const imgBuffer = await screenshot({ format: 'png' });
    return imgBuffer.toString('base64');
  } catch (err) {
    console.error('[ScreenService] Capture error:', err);
    throw err;
  }
}

module.exports = {
  captureFullScreen,
};
