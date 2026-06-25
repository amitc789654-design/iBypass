/**
 * scripts/setup.js
 * ─────────────────────────────────────────────────────────────────────────────
 * iBypass — Project Setup Helper
 *
 * Copies example .env file if it doesn't exist.
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const envExample = path.join(root, '.env.example');
const env = path.join(root, '.env');

if (!fs.existsSync(env)) {
  fs.copyFileSync(envExample, env);
  console.log('✅ Created .env file from .env.example');
} else {
  console.log('ℹ️  .env file already exists');
}
