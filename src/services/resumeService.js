/**
 * src/services/resumeService.js — Resume parser (PDF/DOCX/TXT)
 */

'use strict';

const fs = require('fs/promises');
const pdfParse = require('pdf-parse');
const path = require('path');

const SKILL_PATTERNS = [
  /\b(React|Vue|Angular|Node\.?js|TypeScript|JavaScript|Python|Java|Go|Rust|C\+\+|PostgreSQL|MongoDB|Redis|AWS|Docker|Kubernetes|GraphQL|REST|Next\.?js|Express|FastAPI|Django|Spring|Tailwind|SQL|NoSQL|Git|CI\/CD|Microservices|System Design)\b/gi,
];

const PROJECT_INDICATORS = /^(project|built|developed|created|designed|implemented|led|architected)/i;

function extractSkills(text) {
  const found = new Set();
  for (const pattern of SKILL_PATTERNS) {
    const matches = text.match(pattern);
    if (matches) {
      matches.forEach((m) => found.add(m.charAt(0).toUpperCase() + m.slice(1).replace(/\.js/i, '.js')));
    }
  }
  return [...found].slice(0, 12);
}

function extractProjects(lines) {
  const projects = [];
  for (const line of lines) {
    if (PROJECT_INDICATORS.test(line) && line.length > 10 && line.length < 120) {
      const name = line.replace(PROJECT_INDICATORS, '').trim().split(/[—–\-:,]/)[0].trim();
      if (name.length > 3) projects.push(name.slice(0, 60));
    }
    if (/^[A-Z][\w\s]{3,40}(Platform|System|App|Application|Portal|Dashboard|Tool|Service)$/i.test(line)) {
      projects.push(line.trim());
    }
  }
  return [...new Set(projects)].slice(0, 6);
}

async function parseResume(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  let text = '';

  if (ext === '.pdf') {
    const buffer = await fs.readFile(filePath);
    const pdfData = await pdfParse(buffer);
    text = pdfData.text;
  } else if (ext === '.txt' || ext === '.docx') {
    text = await fs.readFile(filePath, 'utf-8');
    if (ext === '.docx' && text.includes('\0')) {
      throw new Error('DOCX parsing is limited — please export as PDF or TXT for best results.');
    }
  } else {
    throw new Error('Unsupported file type. Use PDF, DOCX, or TXT.');
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const skills = extractSkills(text);
  const projects = extractProjects(lines);

  return {
    rawText: text,
    lines,
    fileName: path.basename(filePath),
    skills,
    projects,
    parsed: true,
  };
}

module.exports = { parseResume };
