/**
 * Build Backend/data/journalIndex.json from:
 *  - Existing curated entries (preserving quartiles & aliases)
 *  - data/raw/scopus_full_2020.csv (40,000+ Scopus sources with Active/Discontinued flags)
 *  - data/raw/wos-core_SCIE.csv (9,400+ Clarivate Web of Science SCIE journals)
 */
const fs = require('fs');
const path = require('path');

const INDEX_PATH = path.join(__dirname, '..', 'data', 'journalIndex.json');
const SCOPUS_CSV = path.join(__dirname, '..', 'data', 'raw', 'scopus_full_2020.csv');
const SCIE_CSV = path.join(__dirname, '..', 'data', 'raw', 'wos-core_SCIE.csv');

function parseCsvRecords(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      // ignore
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some(c => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some(c => c.length > 0)) rows.push(row);
  }
  return rows;
}

function normalizeIssn(raw = '') {
  const digits = String(raw).replace(/[^0-9Xx]/g, '').toUpperCase();
  return digits.length === 8 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : '';
}

function normalizeTitleKey(title = '') {
  return String(title)
    .toLowerCase()
    .replace(/&amp;|&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function run() {
  const entries = [];
  const byIssn = new Map();
  const byTitle = new Map();

  const upsert = (item) => {
    const issn = normalizeIssn(item.issn);
    const eissn = normalizeIssn(item.eissn);
    const tKey = normalizeTitleKey(item.title);

    let existing =
      (issn && byIssn.get(issn)) ||
      (eissn && byIssn.get(eissn)) ||
      (tKey && byTitle.get(tKey));

    if (existing) {
      if (issn && !existing.issn) existing.issn = issn;
      if (eissn && !existing.eissn) existing.eissn = eissn;
      if (item.publisher && !existing.publisher) existing.publisher = item.publisher;
      if (item.quartile && !existing.quartile) existing.quartile = item.quartile;
      if (item.scopus === true) existing.scopus = true;
      if (item.scie === true) existing.scie = true;
      if (item.type === 'conference' && existing.type !== 'journal') existing.type = 'conference';
      if (issn) byIssn.set(issn, existing);
      if (eissn) byIssn.set(eissn, existing);
      if (tKey && !byTitle.has(tKey)) byTitle.set(tKey, existing);
      return;
    }

    const record = {
      title: item.title,
      issn,
      eissn,
      publisher: item.publisher || '',
      scopus: Boolean(item.scopus),
      scie: Boolean(item.scie),
      quartile: item.quartile || '',
      type: item.type || 'journal',
      aliases: Array.isArray(item.aliases) ? item.aliases : []
    };

    entries.push(record);
    if (issn) byIssn.set(issn, record);
    if (eissn) byIssn.set(eissn, record);
    if (tKey) byTitle.set(tKey, record);
  };

  // 1. Seed existing curated entries first
  if (fs.existsSync(INDEX_PATH)) {
    const existingList = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
    for (const item of existingList) {
      upsert(item);
    }
  }
  console.log('Seeded curated entries:', entries.length);

  // 2. Merge Scopus Source List
  if (fs.existsSync(SCOPUS_CSV)) {
    const rows = parseCsvRecords(fs.readFileSync(SCOPUS_CSV, 'utf8'));
    const headers = rows[0].map(h => h.replace(/\s+/g, ' ').toLowerCase());
    const idxTitle = headers.findIndex(h => h === 'source title');
    const idxIssn = headers.findIndex(h => h === 'issn');
    const idxEissn = headers.findIndex(h => h === 'eissn');
    const idxActive = headers.findIndex(h => h.includes('active or inactive'));
    const idxDiscont = headers.findIndex(h => h.includes('discontinued'));
    const idxType = headers.findIndex(h => h === 'source type');
    const idxPub = headers.findIndex(h => h.includes('publisher'));

    let scopusActiveCount = 0;
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const title = r[idxTitle] || '';
      if (!title) continue;

      const activeVal = (r[idxActive] || '').toLowerCase();
      const discontVal = (r[idxDiscont] || '').toLowerCase();
      const isActive = activeVal === 'active' && !discontVal.includes('discontinued');
      if (!isActive) continue;

      scopusActiveCount++;
      const sourceType = (r[idxType] || '').toLowerCase();
      const isConf = sourceType.includes('conference') || /proceedings/i.test(title);

      upsert({
        title,
        issn: r[idxIssn] || '',
        eissn: r[idxEissn] || '',
        publisher: r[idxPub] || '',
        scopus: true,
        scie: false,
        type: isConf ? 'conference' : 'journal'
      });
    }
    console.log('Merged active Scopus sources:', scopusActiveCount, '| Total entries:', entries.length);
  }

  // 3. Merge Clarivate Web of Science SCIE List
  if (fs.existsSync(SCIE_CSV)) {
    const rows = parseCsvRecords(fs.readFileSync(SCIE_CSV, 'utf8'));
    const headers = rows[0].map(h => h.replace(/\s+/g, ' ').toLowerCase());
    const idxTitle = headers.findIndex(h => h === 'journal title');
    const idxIssn = headers.findIndex(h => h === 'issn');
    const idxEissn = headers.findIndex(h => h === 'eissn');
    const idxPub = headers.findIndex(h => h === 'publisher name');

    let scieCount = 0;
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const title = r[idxTitle] || '';
      if (!title) continue;

      scieCount++;
      upsert({
        title,
        issn: r[idxIssn] || '',
        eissn: r[idxEissn] || '',
        publisher: r[idxPub] || '',
        scopus: false,
        scie: true,
        type: 'journal'
      });
    }
    console.log('Merged Clarivate SCIE journals:', scieCount, '| Total entries:', entries.length);
  }

  fs.writeFileSync(INDEX_PATH, JSON.stringify(entries));
  console.log('Saved full journalIndex.json successfully! Total unique titles:', entries.length);
}

run();
