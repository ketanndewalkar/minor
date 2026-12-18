/**
 * Utility script to merge official Scopus Source List, SCImago SJR, or Clarivate SCIE CSV exports
 * into Backend/data/journalIndex.json for 100% offline ISSN & journal verification.
 *
 * Usage:
 *   node Backend/scripts/importJournalList.js <path-to-csv> [--source scopus|scie|sjr]
 */
const fs = require('fs');
const path = require('path');

const INDEX_PATH = path.join(__dirname, '..', 'data', 'journalIndex.json');

function parseCsvLine(line, delimiter = ',') {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function normalizeIssn(raw = '') {
  const digits = String(raw).replace(/[^0-9Xx]/g, '').toUpperCase();
  return digits.length === 8 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : '';
}

function run() {
  const args = process.argv.slice(2);
  const filePath = args.find(a => !a.startsWith('--'));
  const sourceFlagIdx = args.indexOf('--source');
  const sourceType = sourceFlagIdx !== -1 ? (args[sourceFlagIdx + 1] || '').toLowerCase() : 'auto';

  if (!filePath || !fs.existsSync(filePath)) {
    console.error('Usage: node Backend/scripts/importJournalList.js <path-to-csv> [--source scopus|scie|sjr]');
    process.exit(1);
  }

  const existing = fs.existsSync(INDEX_PATH) ? JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) : [];
  const mapByKey = new Map();
  for (const item of existing) {
    const key = normalizeIssn(item.issn) || item.title.toLowerCase();
    mapByKey.set(key, item);
  }

  const rawLines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(Boolean);
  if (rawLines.length < 2) {
    console.error('CSV file appears empty.');
    process.exit(1);
  }

  const delimiter = rawLines[0].includes(';') && !rawLines[0].includes(',') ? ';' : ',';
  const headers = parseCsvLine(rawLines[0], delimiter).map(h => h.toLowerCase());

  const idxTitle = headers.findIndex(h => h.includes('title') || h.includes('journal'));
  const idxIssn = headers.findIndex(h => h === 'issn' || h.includes('print-issn') || h.includes('issn'));
  const idxEissn = headers.findIndex(h => h.includes('eissn') || h.includes('e-issn'));
  const idxPub = headers.findIndex(h => h.includes('publisher'));
  const idxQuartile = headers.findIndex(h => h.includes('quartile') || h === 'sjr best quartile');

  let added = 0;
  let updated = 0;

  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseCsvLine(rawLines[i], delimiter);
    const title = idxTitle >= 0 ? cols[idxTitle] : '';
    if (!title) continue;

    const issn = idxIssn >= 0 ? normalizeIssn(cols[idxIssn].split(',')[0]) : '';
    const eissn = idxEissn >= 0 ? normalizeIssn(cols[idxEissn]) : '';
    const publisher = idxPub >= 0 ? cols[idxPub] : '';
    const quartile = idxQuartile >= 0 ? (cols[idxQuartile].match(/Q[1-4]/i)?.[0]?.toUpperCase() || '') : '';

    const key = issn || title.toLowerCase();
    const prev = mapByKey.get(key) || {
      title,
      issn,
      eissn,
      publisher,
      scopus: false,
      scie: false,
      quartile: '',
      type: 'journal',
      aliases: []
    };

    if (sourceType === 'scopus' || sourceType === 'sjr') prev.scopus = true;
    if (sourceType === 'scie') prev.scie = true;
    if (quartile) prev.quartile = quartile;
    if (publisher && !prev.publisher) prev.publisher = publisher;
    if (eissn && !prev.eissn) prev.eissn = eissn;

    if (mapByKey.has(key)) updated++;
    else added++;

    mapByKey.set(key, prev);
  }

  fs.writeFileSync(INDEX_PATH, JSON.stringify(Array.from(mapByKey.values()), null, 2));
  console.log(`Done! Added ${added}, updated ${updated}. Total catalog entries: ${mapByKey.size}`);
}

run();
