const fs = require('fs');
const path = require('path');
const axios = require('axios');

const INDEX_PATH = path.join(__dirname, '..', 'data', 'journalIndex.json');

// In-memory lookup maps built from Backend/data/journalIndex.json
let catalogEntries = [];
let byIssn = new Map();
let byNormalizedName = new Map();
let byNoStopwordName = new Map();

function stripStopwords(normStr = '') {
  return normStr
    .split(' ')
    .filter(w => w && !['and', 'of', 'the', 'for', 'in', 'on'].includes(w))
    .join(' ');
}

// Cache Crossref/OpenAlex/Elsevier lookups across requests
const metadataCache = new Map();
const elsevierCache = new Map();
const MAX_META_CACHE = 3000;
let openAlexMetaCooldownUntil = 0;

function normalizeText(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/&amp;/g, ' and ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strip Google Scholar trailing volume/issue/pages/year from venue strings
 * e.g. "IEEE Access 9, 12345-12356, 2021" -> "IEEE Access"
 */
function extractCleanVenueName(rawVenue = '') {
  if (!rawVenue) return '';
  let cleaned = String(rawVenue)
    .replace(/,\s*\d{4}\s*$/g, '') // trailing ", 2021"
    .replace(/\s*\(\d+\)\s*[:,]?\s*[\d\-–]+.*$/g, '') // "(3), 12-24"
    .replace(/\s+\d+\s*\(\d+\).*$/g, '') // "42 (3)..."
    .replace(/,\s*(vol\.|volume|pp\.|pages|no\.)\s*.*$/i, '')
    .replace(/\s+\d+\s*,\s*[\d\-–]+.*$/g, '') // "9, 12345-12356"
    .replace(/\s+\d+\s*$/g, '') // trailing volume number
    .replace(/\.{2,}$/g, '') // trailing ellipsis from Scholar truncation
    .trim();
  return cleaned || String(rawVenue).trim();
}

function normalizeIssn(issn = '') {
  const digits = String(issn).replace(/[^0-9Xx]/g, '').toUpperCase();
  if (digits.length === 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  }
  return '';
}

function loadJournalIndex() {
  catalogEntries = [];
  byIssn = new Map();
  byNormalizedName = new Map();
  byNoStopwordName = new Map();

  try {
    if (!fs.existsSync(INDEX_PATH)) return;
    const raw = fs.readFileSync(INDEX_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;

    catalogEntries = parsed;
    for (const entry of parsed) {
      const issn = normalizeIssn(entry.issn);
      const eissn = normalizeIssn(entry.eissn);
      if (issn) byIssn.set(issn, entry);
      if (eissn) byIssn.set(eissn, entry);

      const normTitle = normalizeText(entry.title);
      if (normTitle) {
        byNormalizedName.set(normTitle, entry);
        const noStop = stripStopwords(normTitle);
        if (noStop && noStop.split(' ').length >= 3 && !byNoStopwordName.has(noStop)) {
          byNoStopwordName.set(noStop, entry);
        }
      }

      if (Array.isArray(entry.aliases)) {
        for (const alias of entry.aliases) {
          const normAlias = normalizeText(alias);
          if (normAlias && !byNormalizedName.has(normAlias)) {
            byNormalizedName.set(normAlias, entry);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Failed to load journalIndex.json:', err.message);
  }
}

loadJournalIndex();

function matchCatalog({ issn, eissn, venue }) {
  const normIssn = normalizeIssn(issn);
  if (normIssn && byIssn.has(normIssn)) {
    return { entry: byIssn.get(normIssn), matchedBy: 'ISSN' };
  }
  const normEissn = normalizeIssn(eissn);
  if (normEissn && byIssn.has(normEissn)) {
    return { entry: byIssn.get(normEissn), matchedBy: 'ISSN' };
  }

  const isTruncated = /\.{2,}|…/.test(String(venue || ''));
  const cleanVenue = extractCleanVenueName(venue);
  const normVenue = normalizeText(cleanVenue);
  if (!normVenue) return null;

  if (byNormalizedName.has(normVenue)) {
    return { entry: byNormalizedName.get(normVenue), matchedBy: 'Journal Name' };
  }

  const noStopVenue = stripStopwords(normVenue);
  if (noStopVenue && noStopVenue.split(' ').length >= 3 && byNoStopwordName.has(noStopVenue)) {
    return { entry: byNoStopwordName.get(noStopVenue), matchedBy: 'Journal Name' };
  }

  // Only prefix-match if Google Scholar actually truncated the venue with "..."
  if (isTruncated && normVenue.length >= 18) {
    for (const [key, entry] of byNormalizedName.entries()) {
      if (key.startsWith(normVenue)) {
        return { entry, matchedBy: 'Journal Name' };
      }
    }
  }

  return null;
}

/**
 * Fallback heuristic classification when catalog + external metadata are unavailable
 */
function classifyPublication(title = '', venue = '', extra = {}) {
  const cleanVenue = extractCleanVenueName(venue);
  const catalogMatch = matchCatalog({
    issn: extra.issn,
    eissn: extra.eissn,
    venue: extra.fullVenue || cleanVenue
  });

  if (catalogMatch) {
    const { entry, matchedBy } = catalogMatch;
    const isConf = entry.type === 'conference';
    const isPreprint = entry.type === 'preprint';
    const scopus = entry.scopus ? 'Yes' : 'No';
    const scie = entry.scie ? 'Yes' : 'No';
    const paperType = isPreprint ? 'Others' : (isConf ? 'Conference Paper' : 'General Paper');

    const noteParts = [];
    if (isPreprint) {
      noteParts.push('Preprint');
    } else if (scie === 'Yes' && entry.quartile) {
      noteParts.push(`SCIE ${entry.quartile}`);
    } else if (scie === 'Yes') {
      noteParts.push('SCIE Journal');
    } else if (isConf) {
      noteParts.push('Conference Proceedings');
    } else if (scopus === 'Yes') {
      noteParts.push('Scopus Indexed');
    } else {
      noteParts.push('Non-Indexed / Other');
    }

    const resolvedIssn = normalizeIssn(extra.issn) || normalizeIssn(entry.issn) || normalizeIssn(entry.eissn);
    if (resolvedIssn) noteParts.push(`ISSN ${resolvedIssn}`);

    return {
      scopus,
      scie,
      paperType,
      issn: resolvedIssn,
      publisher: extra.publisher || entry.publisher || '',
      fullVenue: extra.fullVenue || entry.title || cleanVenue,
      quartile: entry.quartile || '',
      doi: extra.doi || '',
      indexingStatus: `Verified (${matchedBy})`,
      others: noteParts.join(' • ')
    };
  }

  const text = `${title} ${venue} ${extra.fullVenue || ''} ${extra.publisher || ''}`.toLowerCase();
  const venueLower = `${venue} ${extra.fullVenue || ''}`.trim().toLowerCase();
  const pubLower = (extra.publisher || '').toLowerCase();
  const workType = (extra.workType || '').toLowerCase();

  const isArxivOrOther =
    /\b(arxiv|biorxiv|medrxiv|ssrn|preprint|corr|techrxiv|patent|thesis|dissertation|book chapter)\b/i.test(text) ||
    ['posted-content', 'book', 'book-chapter', 'monograph', 'dissertation', 'report'].includes(workType);
  const isConf =
    !isArxivOrOther &&
    (workType === 'proceedings-article' ||
      /\b(conf|conference|proceedings|proc\.|symposium|workshop|annual meeting|neurips|iclr|icml|cvpr|eccv|iccv|acl|emnlp|aaai|ijcai|kdd|siggraph|infocom|chi|sigir|ubicomp|mobicom|osdi|sosp|icassp|interspeech|procedia|lecture notes)\b/i.test(text));
  const isJournal =
    !isArxivOrOther &&
    !isConf &&
    (workType === 'journal-article' ||
      /\b(journal|transactions|trans\.|nature|cell|plos|ieee access|pnas|lancet|letters|communications|acm tog|jmlr)\b/i.test(venueLower) ||
      venueLower === 'science');

  let paperType = 'Others';
  let scopus = 'No';
  let scie = 'No';
  let others = '-';
  const resolvedIssn = normalizeIssn(extra.issn) || normalizeIssn(extra.eissn);
  const isMajorPublisher = /\b(ieee|acm|springer|elsevier|wiley|oxford|cambridge|nature|taylor|informa|sage|aip|plos|mdpi|frontiers|biomed central|asme)\b/i.test(`${venueLower} ${pubLower}`);

  if (isArxivOrOther) {
    paperType = 'Others';
    scopus = 'No';
    scie = 'No';
    others = 'Preprint / Other';
  } else if (isConf) {
    paperType = 'Conference Paper';
    scopus = isMajorPublisher || /\b(neurips|iclr|icml|cvpr|eccv|iccv|acl|emnlp|aaai|ijcai|kdd|lncs|procedia)\b/i.test(text) ? 'Yes' : 'No';
    scie = 'No';
    others = scopus === 'Yes' ? 'Indexed Conference' : 'Conference Paper';
  } else if (isJournal) {
    paperType = 'General Paper';
    // With 26,100+ Scopus & SCIE journals indexed by ISSN/name, an unmatched ISSN is not SCIE/Scopus
    scopus = 'No';
    scie = 'No';
    others = resolvedIssn ? `Not in Scopus/SCIE • ISSN ${resolvedIssn}` : 'Unverified Journal';
  } else {
    paperType = 'Others';
    scopus = 'No';
    scie = 'No';
    others = 'Unverified / Other';
  }

  return {
    scopus,
    scie,
    paperType,
    issn: resolvedIssn,
    publisher: extra.publisher || '',
    fullVenue: extra.fullVenue || cleanVenue,
    quartile: '',
    doi: extra.doi || '',
    indexingStatus: extra.fromExternalApi ? 'Metadata Enriched (ISSN/Crossref)' : 'Heuristic Estimate',
    others
  };
}

function titleSimilarity(a = '', b = '') {
  const wordsA = new Set(normalizeText(a).split(' ').filter(w => w.length > 2));
  const wordsB = new Set(normalizeText(b).split(' ').filter(w => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let overlap = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) overlap++;
  }
  return overlap / Math.max(wordsA.size, wordsB.size);
}

/**
 * Optional live Elsevier Scopus Serial Title check when ELSEVIER_API_KEY is configured
 */
async function checkElsevierScopusApi({ issn, venue }) {
  const apiKey = process.env.ELSEVIER_API_KEY;
  if (!apiKey) return null;

  const cleanVenue = extractCleanVenueName(venue);
  const cacheKey = normalizeIssn(issn) || normalizeText(cleanVenue);
  if (!cacheKey) return null;
  if (elsevierCache.has(cacheKey)) {
    return elsevierCache.get(cacheKey);
  }

  try {
    const params = normalizeIssn(issn)
      ? { issn: normalizeIssn(issn), view: 'STANDARD' }
      : { title: cleanVenue, view: 'STANDARD' };
    const res = await axios.get('https://api.elsevier.com/content/serial/title', {
      params,
      headers: {
        'X-ELS-APIKey': apiKey,
        'Accept': 'application/json'
      },
      timeout: 5000
    });
    const entry = res.data?.['serial-metadata-response']?.entry?.[0];
    if (!entry || entry.error) {
      elsevierCache.set(cacheKey, null);
      return null;
    }

    const citeScore = entry?.citeScoreYearInfoList?.citeScoreCurrentMetric || '';
    const sjr = entry?.SJRList?.SJR?.[0]?.['$'] || '';
    const result = {
      scopus: 'Yes',
      fullVenue: entry['dc:title'] || cleanVenue,
      issn: normalizeIssn(entry['prism:issn'] || entry['prism:eIssn'] || issn),
      publisher: entry['dc:publisher'] || '',
      citeScore: citeScore ? String(citeScore) : '',
      sjr: sjr ? String(sjr) : '',
      indexingStatus: 'Verified (Elsevier Scopus API)'
    };
    elsevierCache.set(cacheKey, result);
    return result;
  } catch {
    elsevierCache.set(cacheKey, null);
    return null;
  }
}

/**
 * Query Crossref by exact DOI when available, else by title, + OpenAlex fallback.
 * Also returns real Crossref citation count (`is-referenced-by-count`).
 */
async function lookupExternalWorkMetadata(title, doiUrl = '', rawVenue = '') {
  const cleanDoi = String(doiUrl || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
  const cleanVenue = extractCleanVenueName(rawVenue);
  const cacheKey = cleanDoi ? `doi:${cleanDoi.toLowerCase()}` : normalizeText(title);
  if (!cacheKey) return null;
  if (metadataCache.has(cacheKey)) {
    return metadataCache.get(cacheKey);
  }

  let resolved = null;

  // 0. Exact DOI lookup on Crossref (fast, authoritative, includes citations + ISSN + publisher)
  if (cleanDoi) {
    try {
      const res = await axios.get(`https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}`, {
        headers: {
          'User-Agent': 'ScholarMetrics/1.0 (mailto:research-analytics@example.com)'
        },
        timeout: 6000
      });
      const item = res.data?.message;
      if (item) {
        const crAuthors = (item.author || [])
          .map(a => [a.given, a.family].filter(Boolean).join(' '))
          .filter(Boolean)
          .join(', ');
        resolved = {
          fullVenue: item['container-title']?.[0] || '',
          issn: item.ISSN?.[0] || '',
          eissn: item.ISSN?.[1] || '',
          publisher: item.publisher || '',
          authors: crAuthors,
          doi: item.DOI ? `https://doi.org/${item.DOI}` : doiUrl,
          workType: item.type || '',
          crossrefCitations: item['is-referenced-by-count'] || 0,
          fromExternalApi: true
        };
      }
    } catch {
      // Fall through to title search
    }
  }

  // 1. Crossref title query if DOI wasn't present or failed
  if (!resolved) {
    try {
      const res = await axios.get('https://api.crossref.org/works', {
        params: {
          'query.title': title,
          rows: 3,
          select: 'title,author,DOI,type,container-title,ISSN,publisher,is-referenced-by-count'
        },
        headers: {
          'User-Agent': 'ScholarMetrics/1.0 (mailto:research-analytics@example.com)'
        },
        timeout: 6000
      });
      const items = res.data?.message?.items || [];
      const best = items.find(item => titleSimilarity(title, item.title?.[0] || '') >= 0.72);
      if (best) {
        const crAuthors = (best.author || [])
          .map(a => [a.given, a.family].filter(Boolean).join(' '))
          .filter(Boolean)
          .join(', ');
        resolved = {
          fullVenue: best['container-title']?.[0] || '',
          issn: best.ISSN?.[0] || '',
          eissn: best.ISSN?.[1] || '',
          publisher: best.publisher || '',
          authors: crAuthors,
          doi: best.DOI ? `https://doi.org/${best.DOI}` : '',
          workType: best.type || '',
          crossrefCitations: best['is-referenced-by-count'] || 0,
          fromExternalApi: true
        };
      }
    } catch {
      // Fall through to OpenAlex
    }
  }

  // 1b. Crossref Journals lookup by venue name if work search didn't yield an ISSN
  if ((!resolved || !resolved.issn) && cleanVenue.length >= 5) {
    try {
      const jRes = await axios.get('https://api.crossref.org/journals', {
        params: { query: cleanVenue, rows: 3 },
        headers: { 'User-Agent': 'ScholarMetrics/1.0 (mailto:research-analytics@example.com)' },
        timeout: 5000
      });
      const jItems = jRes.data?.message?.items || [];
      const bestJ = jItems.find(j => titleSimilarity(cleanVenue, j.title || '') >= 0.78);
      if (bestJ) {
        resolved = {
          ...(resolved || {}),
          fullVenue: bestJ.title || resolved?.fullVenue || cleanVenue,
          issn: bestJ.ISSN?.[0] || resolved?.issn || '',
          eissn: bestJ.ISSN?.[1] || resolved?.eissn || '',
          publisher: bestJ.publisher || resolved?.publisher || '',
          fromExternalApi: true
        };
      }
    } catch {
      // Ignore journal lookup timeout
    }
  }

  // 2. Fallback to OpenAlex if Crossref didn't yield ISSN and OpenAlex isn't cooling down from 429
  if ((!resolved || (!resolved.issn && !resolved.fullVenue)) && (process.env.OPENALEX_API_KEY || Date.now() >= openAlexMetaCooldownUntil)) {
    try {
      const oaParams = {
        search: title,
        'per-page': 3,
        select: 'title,doi,type,primary_location'
      };
      if (process.env.OPENALEX_API_KEY) {
        oaParams.api_key = process.env.OPENALEX_API_KEY;
      }
      const res = await axios.get('https://api.openalex.org/works', {
        params: oaParams,
        timeout: 5000
      });
      const works = res.data?.results || [];
      const best = works.find(w => titleSimilarity(title, w.title) >= 0.72);
      if (best) {
        const source = best.primary_location?.source;
        resolved = {
          fullVenue: source?.display_name || resolved?.fullVenue || '',
          issn: source?.issn_l || source?.issn?.[0] || resolved?.issn || '',
          eissn: source?.issn?.[1] || resolved?.eissn || '',
          publisher: source?.host_organization_name || resolved?.publisher || '',
          doi: best.doi || resolved?.doi || '',
          workType: best.type || resolved?.workType || '',
          fromExternalApi: true
        };
      }
    } catch (err) {
      if (err.response?.status === 429) {
        openAlexMetaCooldownUntil = Date.now() + 5 * 60 * 1000;
      }
    }
  }

  if (metadataCache.size >= MAX_META_CACHE) {
    const firstKey = metadataCache.keys().next().value;
    metadataCache.delete(firstKey);
  }
  metadataCache.set(cacheKey, resolved);
  return resolved;
}

/**
 * Enrich a single publication using local catalog + external ISSN/venue lookup
 */
async function enrichPublication(pub) {
  if (!pub || !pub.title) return pub;

  // Skip external HTTP lookup if already verified from catalog AND has full authors + DOI
  const quickMatch = matchCatalog({ issn: pub.issn, eissn: pub.eissn, venue: pub.venue });
  const needsMoreDetails =
    (pub.needsCitationLookup && (pub.doi || pub.url)) ||
    !pub.authors ||
    pub.authors.includes('...') ||
    !pub.doi;
  if (quickMatch && !needsMoreDetails) {
    const meta = classifyPublication(pub.title, pub.venue, {
      issn: pub.issn,
      eissn: pub.eissn,
      doi: pub.doi,
      publisher: pub.publisher,
      fullVenue: pub.fullVenue
    });
    return { ...pub, ...meta, enriched: true };
  }

  const external = await lookupExternalWorkMetadata(pub.title, pub.doi || pub.url, pub.venue);
  let meta = classifyPublication(pub.title, pub.venue, external || {});

  // Preserve higher citation count (e.g. Google Scholar or Crossref DOI citation count when ORCID lacked it)
  const resolvedCitations = Math.max(Number(pub.citations) || 0, Number(external?.crossrefCitations) || 0);

  // Optional live Elsevier Scopus API check if key is configured
  if (process.env.ELSEVIER_API_KEY && (meta.issn || meta.fullVenue)) {
    const els = await checkElsevierScopusApi({ issn: meta.issn, venue: meta.fullVenue });
    if (els) {
      const extraMetrics = [];
      if (els.citeScore) extraMetrics.push(`CiteScore ${els.citeScore}`);
      if (els.sjr) extraMetrics.push(`SJR ${els.sjr}`);
      if (els.issn) extraMetrics.push(`ISSN ${els.issn}`);
      meta = {
        ...meta,
        scopus: els.scopus,
        issn: els.issn || meta.issn,
        publisher: els.publisher || meta.publisher,
        fullVenue: els.fullVenue || meta.fullVenue,
        indexingStatus: els.indexingStatus,
        others: extraMetrics.length > 0 ? extraMetrics.join(' • ') : meta.others
      };
    }
  }

  const shouldReplaceAuthors =
    external?.authors &&
    (!pub.authors ||
      pub.needsAuthorLookup ||
      pub.authors.includes('...') ||
      external.authors.length > pub.authors.length);

  return {
    ...pub,
    ...meta,
    authors: shouldReplaceAuthors ? external.authors : pub.authors,
    citations: resolvedCitations,
    enriched: true
  };
}

/**
 * Enrich a batch of publications with bounded concurrency so UI stays fast
 */
async function enrichPublicationsBatch(publications = [], { maxExternal = 30, concurrency = 5 } = {}) {
  if (!Array.isArray(publications) || publications.length === 0) return publications;

  const result = [...publications];
  const targets = [];

  for (let i = 0; i < result.length; i++) {
    const pub = result[i];
    if (pub.enriched) continue;

    // Catalog matches cost 0 HTTP requests, so apply immediately; queue for Crossref if missing DOI or truncated authors
    const quick = matchCatalog({ issn: pub.issn, eissn: pub.eissn, venue: pub.venue });
    const needsDetails =
      (pub.needsCitationLookup && (pub.doi || pub.url)) ||
      !pub.authors ||
      pub.authors.includes('...') ||
      !pub.doi;

    if (quick) {
      const meta = classifyPublication(pub.title, pub.venue, {
        issn: pub.issn,
        eissn: pub.eissn,
        doi: pub.doi,
        publisher: pub.publisher,
        fullVenue: pub.fullVenue
      });
      result[i] = { ...pub, ...meta, enriched: !needsDetails };
      if (needsDetails && targets.length < maxExternal) {
        targets.push(i);
      }
    } else if (targets.length < maxExternal) {
      targets.push(i);
    }
  }

  // Enrich unmatched papers in bounded parallel chunks
  for (let start = 0; start < targets.length; start += concurrency) {
    const slice = targets.slice(start, start + concurrency);
    await Promise.all(
      slice.map(async (idx) => {
        result[idx] = await enrichPublication(result[idx]);
      })
    );
  }

  return result;
}

module.exports = {
  classifyPublication,
  enrichPublication,
  enrichPublicationsBatch,
  extractCleanVenueName,
  reloadJournalIndex: loadJournalIndex
};
