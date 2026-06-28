/**
 * src/services/resumeService.js — Resume parser (PDF/DOCX/TXT)
 */

'use strict';

const fs = require('fs/promises');
const pdfParse = require('pdf-parse');
const path = require('path');

async function parseResume(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  let text = '';

  if (ext === '.pdf') {
    const buffer = await fs.readFile(filePath);
    const pdfData = await pdfParse(buffer);
    text = pdfData.text;
  } else if (ext === '.txt') {
    text = await fs.readFile(filePath, 'utf-8');
  } else if (ext === '.docx' || ext === '.doc') {
    text = await fs.readFile(filePath, 'utf-8');
    if (text.includes('\0')) {
      const strings = text.match(/[\x20-\x7E\s]{4,}/g) || [];
      text = strings.join(' ').replace(/\s+/g, ' ');
      if (!text.trim()) {
        throw new Error('DOCX format requires conversion — please export as PDF or TXT for best results.');
      }
    }
  } else {
    throw new Error('Unsupported file type. Use PDF, DOCX, or TXT.');
  }

  const cleaned = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);

  return {
    rawText: cleaned,
    fileName: path.basename(filePath),
    charCount: cleaned.length,
    wordCount: words.length,
    preview: cleaned.slice(0, 400),
    parsed: true,
  };
}

module.exports = { parseResume };
