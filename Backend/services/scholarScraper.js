const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');
const { classifyPublication, enrichPublicationsBatch } = require('./indexingService');

// In-memory + disk cache to avoid hitting Google Scholar repeatedly for the same scholar
const cache = new Map();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const DISK_CACHE_DIR = path.join(__dirname, '..', 'data', 'cache');
const MAX_SCHOLAR_PAGES = 20; // Up to 2,000 publications per scholar
const PAGE_SIZE = 100;
const PAGE_DELAY_MS = 1000; // Polite delay between pagination requests

function getCachedProfile(cacheKey) {
  const mem = cache.get(cacheKey);
  if (mem && Date.now() - mem.timestamp < CACHE_TTL_MS) {
    return mem.data;
  }

  try {
    const filePath = path.join(DISK_CACHE_DIR, `${cacheKey.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && parsed.timestamp && Date.now() - parsed.timestamp < CACHE_TTL_MS && parsed.data) {
        cache.set(cacheKey, parsed);
        return parsed.data;
      }
    }
  } catch {
    // Ignore corrupt cache files
  }
  return null;
}

function setCachedProfile(cacheKey, data) {
  const entry = { data, timestamp: Date.now() };
  cache.set(cacheKey, entry);
  try {
    fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
    const filePath = path.join(DISK_CACHE_DIR, `${cacheKey.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);
    fs.writeFileSync(filePath, JSON.stringify(entry));
  } catch {
    // Non-fatal if disk write fails
  }
}

const DEFAULT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9'
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isBlockedHtml(html = '') {
  return /unusual traffic|not a robot|g-recaptcha|\/sorry\/|enable javascript to view/i.test(html);
}

function parsePublicationRows($, startIndex = 0) {
  const rows = [];
  $('.gsc_a_tr').each((i, el) => {
    const titleEl = $(el).find('.gsc_a_t a.gsc_a_at');
    const title = titleEl.text().trim();
    const relativeHref = titleEl.attr('href') || '';
    const pubUrl = relativeHref
      ? (relativeHref.startsWith('http') ? relativeHref : 'https://scholar.google.com' + relativeHref)
      : '';

    const authorText = $(el).find('.gsc_a_t .gs_gray').eq(0).text().trim();
    const venueText = $(el).find('.gsc_a_t .gs_gray').eq(1).text().trim();

    const citeEl = $(el).find('.gsc_a_c .gsc_a_ac');
    const citations = parseInt(citeEl.text().trim().replace(/,/g, ''), 10) || 0;
    const citeUrl = citeEl.attr('href') || '';

    const yearText = $(el).find('.gsc_a_y .gsc_a_h').text().trim();
    const year = yearText && !isNaN(parseInt(yearText, 10)) ? parseInt(yearText, 10) : '-';

    if (title) {
      const meta = classifyPublication(title, venueText);
      rows.push({
        id: startIndex + rows.length + 1,
        title,
        authors: authorText,
        venue: venueText,
        year,
        citations,
        ...meta,
        url: pubUrl,
        citedByUrl: citeUrl
      });
    }
  });
  return rows;
}

/**
 * Fetch complete Google Scholar profile via SerpApi (when SERPAPI_KEY is configured)
 */
async function fetchViaSerpApi(userId) {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) return null;

  let start = 0;
  let authorMeta = null;
  let statsData = null;
  let history = [];
  let coauthors = [];
  const publications = [];

  for (let page = 0; page < MAX_SCHOLAR_PAGES; page++) {
    const res = await axios.get('https://serpapi.com/search.json', {
      params: {
        engine: 'google_scholar_author',
        author_id: userId,
        hl: 'en',
        start,
        num: PAGE_SIZE,
        api_key: apiKey
      },
      timeout: 15000
    });

    const data = res.data;
    if (data?.error) {
      throw new Error(data.error);
    }

    if (page === 0) {
      authorMeta = data.author || {};
      const table = data.cited_by?.table || [];
      const sinceKey0 = Object.keys(table[0]?.citations || {}).find(k => k.startsWith('since_'));
      const sinceKey1 = Object.keys(table[1]?.h_index || {}).find(k => k.startsWith('since_'));
      const sinceKey2 = Object.keys(table[2]?.i10_index || {}).find(k => k.startsWith('since_'));
      const recentLabel = sinceKey0
        ? `Since ${sinceKey0.replace('since_', '')}`
        : 'Recent (5 yrs)';

      statsData = {
        citations: {
          all: table[0]?.citations?.all || 0,
          recent: (sinceKey0 && table[0]?.citations?.[sinceKey0]) || 0
        },
        hIndex: {
          all: table[1]?.h_index?.all || 0,
          recent: (sinceKey1 && table[1]?.h_index?.[sinceKey1]) || 0
        },
        i10Index: {
          all: table[2]?.i10_index?.all || 0,
          recent: (sinceKey2 && table[2]?.i10_index?.[sinceKey2]) || 0
        },
        recentLabel
      };
      history = (data.cited_by?.graph || []).map(g => ({
        year: String(g.year),
        citations: g.citations || 0
      }));
      coauthors = (data.co_authors || []).map(c => ({
        name: c.name,
        affiliation: c.affiliations || '',
        userId: c.author_id || null
      }));
    }

    const articles = data.articles || [];
    for (const art of articles) {
      const title = art.title || '';
      const venue = art.publication || '';
      if (!title) continue;
      const meta = classifyPublication(title, venue);
      publications.push({
        id: publications.length + 1,
        title,
        authors: art.authors || '',
        venue,
        year: art.year && !isNaN(parseInt(art.year, 10)) ? parseInt(art.year, 10) : '-',
        citations: art.cited_by?.value || 0,
        ...meta,
        url: art.link || '',
        citedByUrl: art.cited_by?.link || ''
      });
    }

    if (articles.length < PAGE_SIZE || !data.serpapi_pagination?.next) break;
    start += PAGE_SIZE;
  }

  const enrichedPubs = await enrichPublicationsBatch(publications, { maxExternal: 35, concurrency: 5 });

  return {
    source: 'Google Scholar (SerpApi • Full Profile)',
    userId,
    name: authorMeta?.name || 'Scholar Profile',
    affiliation: authorMeta?.affiliations || 'Affiliation not specified',
    emailDomain: authorMeta?.email || '',
    homepage: authorMeta?.website || '',
    avatar: authorMeta?.thumbnail || '',
    interests: (authorMeta?.interests || []).map(i => i.title),
    stats: statsData,
    history,
    publications: enrichedPubs,
    coauthors,
    fetchedAt: new Date().toISOString()
  };
}

/**
 * Fetch ALL publications on a Google Scholar profile using cstart pagination
 */
async function fetchGoogleScholarProfile(userId, { refresh = false } = {}) {
  const cacheKey = `scholar_${userId}`;
  if (!refresh) {
    const cachedData = getCachedProfile(cacheKey);
    if (cachedData) return cachedData;
  }

  if (process.env.SERPAPI_KEY) {
    try {
      const serpResult = await fetchViaSerpApi(userId);
      if (serpResult) {
        setCachedProfile(cacheKey, serpResult);
        return serpResult;
      }
    } catch (err) {
      console.warn(`SerpApi fetch failed for ${userId}, falling back to direct fetch:`, err.message);
    }
  }

  try {
    const firstUrl = `https://scholar.google.com/citations?user=${encodeURIComponent(userId)}&hl=en&cstart=0&pagesize=${PAGE_SIZE}`;
    const response = await axios.get(firstUrl, {
      headers: DEFAULT_HEADERS,
      timeout: 12000
    });

    const firstHtml = String(response.data || '');
    if (isBlockedHtml(firstHtml)) {
      throw new Error('Google Scholar temporarily rate-limited automated requests (CAPTCHA / anti-bot gate)');
    }

    const $ = cheerio.load(firstHtml);
    const name = $('#gsc_prf_in').text().trim();
    if (!name) {
      throw new Error('Could not parse Google Scholar profile (invalid ID or blocked response)');
    }

    const affiliation = $('.gsc_prf_il').eq(0).text().trim() || 'Affiliation not specified';
    const emailText = $('.gsc_prf_il').eq(1).text().trim();
    let emailDomain = '';
    const emailMatch = emailText.match(/Verified email at ([^\s-]+)/i);
    if (emailMatch) emailDomain = emailMatch[1];

    let homepage = '';
    $('.gsc_prf_il a').each((i, el) => {
      const href = $(el).attr('href');
      if (href && !href.includes('scholar.google.com')) {
        homepage = href;
      }
    });

    let avatar = $('#gsc_prf_pua img').attr('src') || '';
    if (avatar && avatar.startsWith('/')) {
      avatar = 'https://scholar.google.com' + avatar;
    }

    const interests = [];
    $('#gsc_prf_int a').each((i, el) => {
      const tag = $(el).text().trim();
      if (tag) interests.push(tag);
    });

    const statHeader = $('#gsc_rsb_st thead th').eq(2).text().trim() || 'Since 2021';
    const stats = {
      citations: { all: 0, recent: 0 },
      hIndex: { all: 0, recent: 0 },
      i10Index: { all: 0, recent: 0 },
      recentLabel: statHeader
    };

    const statRows = $('#gsc_rsb_st tbody tr');
    if (statRows.length >= 3) {
      const r0Cells = $(statRows[0]).find('td');
      stats.citations.all = parseInt($(r0Cells[1]).text().replace(/,/g, ''), 10) || 0;
      stats.citations.recent = parseInt($(r0Cells[2]).text().replace(/,/g, ''), 10) || 0;

      const r1Cells = $(statRows[1]).find('td');
      stats.hIndex.all = parseInt($(r1Cells[1]).text().replace(/,/g, ''), 10) || 0;
      stats.hIndex.recent = parseInt($(r1Cells[2]).text().replace(/,/g, ''), 10) || 0;

      const r2Cells = $(statRows[2]).find('td');
      stats.i10Index.all = parseInt($(r2Cells[1]).text().replace(/,/g, ''), 10) || 0;
      stats.i10Index.recent = parseInt($(r2Cells[2]).text().replace(/,/g, ''), 10) || 0;
    }

    const history = [];
    const years = [];
    $('.gsc_g_t').each((i, el) => {
      years.push($(el).text().trim());
    });
    $('.gsc_g_al').each((i, el) => {
      const count = parseInt($(el).text().trim().replace(/,/g, ''), 10) || 0;
      if (years[i]) {
        history.push({ year: years[i], citations: count });
      }
    });

    const coauthors = [];
    $('#gsc_rsb_co .gsc_rsb_aa').each((i, el) => {
      const coName = $(el).find('.gsc_rsb_a_desc a').text().trim();
      const coHref = $(el).find('.gsc_rsb_a_desc a').attr('href') || '';
      const coAff = $(el).find('.gsc_rsb_a_ext').text().trim();
      const coUserMatch = coHref.match(/user=([a-zA-Z0-9_-]+)/);
      if (coName) {
        coauthors.push({
          name: coName,
          affiliation: coAff,
          userId: coUserMatch ? coUserMatch[1] : null
        });
      }
    });

    // Page 1 publications
    let publications = parsePublicationRows($, 0);
    let hasMore = publications.length === PAGE_SIZE && !$('#gsc_bpf_more').prop('disabled');
    let partialReason = '';

    // Paginate through all remaining pages on Google Scholar
    for (let page = 1; page < MAX_SCHOLAR_PAGES && hasMore; page++) {
      await sleep(PAGE_DELAY_MS);
      const cstart = page * PAGE_SIZE;
      const nextUrl = `https://scholar.google.com/citations?user=${encodeURIComponent(userId)}&hl=en&cstart=${cstart}&pagesize=${PAGE_SIZE}`;

      try {
        const nextRes = await axios.get(nextUrl, {
          headers: DEFAULT_HEADERS,
          timeout: 12000
        });
        const nextHtml = String(nextRes.data || '');
        if (isBlockedHtml(nextHtml)) {
          partialReason = `Google Scholar rate-limited pagination after ${publications.length} papers`;
          break;
        }
        const $next = cheerio.load(nextHtml);
        const pageRows = parsePublicationRows($next, publications.length);
        if (pageRows.length === 0) break;

        publications = publications.concat(pageRows);
        hasMore = pageRows.length === PAGE_SIZE && !$next('#gsc_bpf_more').prop('disabled');
      } catch (pageErr) {
        partialReason = `Pagination stopped after ${publications.length} papers (${pageErr.message})`;
        break;
      }
    }

    // Enrich venues with Crossref / OpenAlex ISSNs + verify against Scopus & SCIE catalog
    publications = await enrichPublicationsBatch(publications, { maxExternal: 60, concurrency: 4 });

    const result = {
      source: partialReason
        ? `Google Scholar (Partial: ${publications.length} papers)`
        : 'Google Scholar (Live • Full Profile)',
      partialReason,
      userId,
      name,
      affiliation,
      emailDomain,
      homepage,
      avatar,
      interests,
      stats,
      history,
      publications,
      coauthors,
      fetchedAt: new Date().toISOString()
    };

    setCachedProfile(cacheKey, result);
    return result;
  } catch (error) {
    console.error(`Google Scholar fetch error for ID [${userId}]:`, error.message);
    throw error;
  }
}

/**
 * Fetch paginated Scholar profile from OpenAlex API (global open academic metadata repository)
 */
async function fetchOpenAlexProfile(openAlexId, { refresh = false } = {}) {
  const cleanId = openAlexId.replace(/^https?:\/\/openalex\.org\//, '');
  const cacheKey = `openalex_${cleanId}`;
  if (!refresh) {
    const cachedData = getCachedProfile(cacheKey);
    if (cachedData) return cachedData;
  }

  const openAlexParams = process.env.OPENALEX_API_KEY
    ? { api_key: process.env.OPENALEX_API_KEY }
    : {};

  const authorUrl = `https://api.openalex.org/authors/${cleanId}`;
  const authorRes = await axios.get(authorUrl, { params: openAlexParams, timeout: 10000 });
  const author = authorRes.data;

  // Paginate OpenAlex works (200 per page, up to 1,000 works)
  const works = [];
  for (let page = 1; page <= 5; page++) {
    const worksRes = await axios.get('https://api.openalex.org/works', {
      params: {
        filter: `author.id:${cleanId}`,
        'per-page': 200,
        page,
        sort: 'cited_by_count:desc',
        ...openAlexParams
      },
      timeout: 10000
    });
    const batch = worksRes.data?.results || [];
    works.push(...batch);
    if (batch.length < 200) break;
  }

  const name = author.display_name || 'Scholar';
  const affiliation = author.last_known_institutions?.[0]?.display_name || 'Academic Institution';
  const interests = (author.topics || []).slice(0, 5).map(t => t.display_name);

  const totalCitations = author.cited_by_count || 0;
  const hIndex = author.summary_stats?.h_index || 0;
  const i10Index = author.summary_stats?.i10_index || 0;

  const history = (author.counts_by_year || [])
    .sort((a, b) => a.year - b.year)
    .map(y => ({
      year: y.year.toString(),
      citations: y.cited_by_count
    }));

  const recentYear = new Date().getFullYear() - 5;
  const recentCitations = history
    .filter(h => parseInt(h.year, 10) >= recentYear)
    .reduce((sum, h) => sum + h.citations, 0);

  const stats = {
    citations: { all: totalCitations, recent: recentCitations },
    hIndex: { all: hIndex, recent: Math.round(hIndex * 0.75) },
    i10Index: { all: i10Index, recent: Math.round(i10Index * 0.75) },
    recentLabel: `Since ${recentYear}`
  };

  let publications = works.map((w, index) => {
    const sourceObj = w.primary_location?.source;
    const venue = sourceObj?.display_name || 'Academic Journal / Conference';
    const title = w.title || 'Untitled Publication';
    const meta = classifyPublication(title, venue, {
      issn: sourceObj?.issn_l || sourceObj?.issn?.[0] || '',
      eissn: sourceObj?.issn?.[1] || '',
      publisher: sourceObj?.host_organization_name || '',
      fullVenue: venue,
      doi: w.doi || '',
      workType: w.type || '',
      fromExternalApi: true
    });

    return {
      id: index + 1,
      title,
      authors: (w.authorships || []).map(a => a.author.display_name).join(', ') || name,
      venue,
      year: w.publication_year || '-',
      citations: w.cited_by_count || 0,
      ...meta,
      enriched: true,
      url: w.doi || w.primary_location?.landing_page_url || ''
    };
  });

  const result = {
    source: 'OpenAlex Academic Metadata (Paginated)',
    userId: cleanId,
    name,
    affiliation,
    emailDomain: '',
    homepage: author.ids?.orcid || '',
    avatar: '',
    interests,
    stats,
    history,
    publications,
    coauthors: [],
    fetchedAt: new Date().toISOString()
  };

  setCachedProfile(cacheKey, result);
  return result;
}

/**
 * Fetch Scholar profile & papers from Semantic Scholar Graph API
 */
async function fetchSemanticScholarProfile(authorId, { refresh = false } = {}) {
  const cacheKey = `s2_${authorId}`;
  if (!refresh) {
    const cachedData = getCachedProfile(cacheKey);
    if (cachedData) return cachedData;
  }

  const authorRes = await axios.get(`https://api.semanticscholar.org/graph/v1/author/${encodeURIComponent(authorId)}`, {
    params: {
      fields: 'name,affiliations,homepage,paperCount,citationCount,hIndex'
    },
    timeout: 10000
  });
  const author = authorRes.data;

  const papersRes = await axios.get(`https://api.semanticscholar.org/graph/v1/author/${encodeURIComponent(authorId)}/papers`, {
    params: {
      fields: 'title,year,citationCount,venue,publicationVenue,externalIds,authors,url',
      limit: 500
    },
    timeout: 12000
  });

  const rawPapers = (papersRes.data?.data || []).sort((a, b) => (b.citationCount || 0) - (a.citationCount || 0));

  const yearTotals = {};
  let i10 = 0;
  let recentCitations = 0;
  const recentCutoff = new Date().getFullYear() - 5;

  const publications = rawPapers.map((p, idx) => {
    const citations = p.citationCount || 0;
    if (citations >= 10) i10++;
    if (p.year) {
      const yKey = String(p.year);
      yearTotals[yKey] = (yearTotals[yKey] || 0) + citations;
      if (Number(p.year) >= recentCutoff) recentCitations += citations;
    }

    const pv = p.publicationVenue || {};
    const venueName = pv.name || p.venue || 'Academic Venue';
    const doi = p.externalIds?.DOI ? `https://doi.org/${p.externalIds.DOI}` : '';
    const meta = classifyPublication(p.title || '', venueName, {
      issn: pv.issn || '',
      fullVenue: venueName,
      doi,
      workType: pv.type === 'conference' ? 'proceedings-article' : (pv.type === 'journal' ? 'journal-article' : ''),
      fromExternalApi: Boolean(pv.issn || pv.name)
    });

    return {
      id: idx + 1,
      title: p.title || 'Untitled Publication',
      authors: (p.authors || []).map(a => a.name).join(', ') || author.name,
      venue: venueName,
      year: p.year || '-',
      citations,
      ...meta,
      enriched: Boolean(pv.issn),
      url: doi || p.url || ''
    };
  });

  const history = Object.entries(yearTotals)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([year, citations]) => ({ year, citations }));

  const result = {
    source: 'Semantic Scholar Academic Graph',
    userId: String(authorId),
    name: author.name || 'Scholar',
    affiliation: author.affiliations?.[0] || 'Academic Institution',
    emailDomain: '',
    homepage: author.homepage || '',
    avatar: '',
    interests: [],
    stats: {
      citations: { all: author.citationCount || 0, recent: recentCitations },
      hIndex: { all: author.hIndex || 0, recent: Math.round((author.hIndex || 0) * 0.75) },
      i10Index: { all: i10, recent: Math.round(i10 * 0.75) },
      recentLabel: `Since ${recentCutoff}`
    },
    history,
    publications,
    coauthors: [],
    fetchedAt: new Date().toISOString()
  };

  setCachedProfile(cacheKey, result);
  return result;
}

function computeHIndex(citationsList = []) {
  const sorted = [...citationsList].sort((a, b) => b - a);
  let h = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] >= i + 1) h = i + 1;
    else break;
  }
  return h;
}

function buildStatsAndHistoryFromPubs(publications = []) {
  const yearTotals = {};
  let totalCitations = 0;
  let i10 = 0;
  let recentCitations = 0;
  const recentCutoff = new Date().getFullYear() - 5;
  const allCites = [];
  const recentCites = [];

  for (const p of publications) {
    const c = Number(p.citations) || 0;
    totalCitations += c;
    allCites.push(c);
    if (c >= 10) i10++;
    const y = parseInt(p.year, 10);
    if (!isNaN(y)) {
      const yKey = String(y);
      yearTotals[yKey] = (yearTotals[yKey] || 0) + c;
      if (y >= recentCutoff) {
        recentCitations += c;
        recentCites.push(c);
      }
    }
  }

  const history = Object.entries(yearTotals)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([year, citations]) => ({ year, citations }));

  return {
    stats: {
      citations: { all: totalCitations, recent: recentCitations },
      hIndex: { all: computeHIndex(allCites), recent: computeHIndex(recentCites) },
      i10Index: { all: i10, recent: recentCites.filter(c => c >= 10).length },
      recentLabel: `Since ${recentCutoff}`
    },
    history
  };
}

function mapCrossrefWorkToPub(w, idx, fallbackAuthor = '') {
  const title = (w.title?.[0] || 'Untitled Publication').trim();
  const venue = w['container-title']?.[0] || w.publisher || 'Academic Venue';
  const year =
    w.published?.['date-parts']?.[0]?.[0] ||
    w['published-print']?.['date-parts']?.[0]?.[0] ||
    w['published-online']?.['date-parts']?.[0]?.[0] ||
    '-';
  const authors = (w.author || [])
    .map(a => [a.given, a.family].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(', ') || fallbackAuthor;
  const doi = w.DOI ? `https://doi.org/${w.DOI}` : '';
  const meta = classifyPublication(title, venue, {
    issn: w.ISSN?.[0] || '',
    eissn: w.ISSN?.[1] || '',
    publisher: w.publisher || '',
    fullVenue: venue,
    doi,
    workType: w.type || '',
    fromExternalApi: true
  });

  return {
    id: idx + 1,
    title,
    authors,
    venue,
    year,
    citations: w['is-referenced-by-count'] || 0,
    ...meta,
    enriched: true,
    url: doi
  };
}

/**
 * Fetch Researcher profile & works from ORCID + Crossref (zero-key, no 429)
 */
async function fetchOrcidProfile(orcidId, { refresh = false } = {}) {
  const cacheKey = `orcid_${orcidId}`;
  if (!refresh) {
    const cachedData = getCachedProfile(cacheKey);
    if (cachedData) return cachedData;
  }

  const [personRes, empRes, worksRes, crRes] = await Promise.allSettled([
    axios.get(`https://pub.orcid.org/v3.0/${encodeURIComponent(orcidId)}/person`, {
      headers: { Accept: 'application/json' },
      timeout: 8000
    }),
    axios.get(`https://pub.orcid.org/v3.0/${encodeURIComponent(orcidId)}/employments`, {
      headers: { Accept: 'application/json' },
      timeout: 8000
    }),
    axios.get(`https://pub.orcid.org/v3.0/${encodeURIComponent(orcidId)}/works`, {
      headers: { Accept: 'application/json' },
      timeout: 8000
    }),
    axios.get('https://api.crossref.org/works', {
      params: {
        filter: `orcid:${orcidId}`,
        rows: 200,
        select: 'title,author,container-title,ISSN,DOI,published,published-print,published-online,is-referenced-by-count,publisher,type'
      },
      headers: { 'User-Agent': 'ScholarMetrics/1.0' },
      timeout: 10000
    })
  ]);

  const person = personRes.status === 'fulfilled' ? personRes.value.data : {};
  const given = person.name?.['given-names']?.value || '';
  const family = person.name?.['family-name']?.value || '';
  const name = person.name?.['credit-name']?.value || [given, family].filter(Boolean).join(' ') || orcidId;

  const empGroups = empRes.status === 'fulfilled' ? (empRes.value.data?.['affiliation-group'] || []) : [];
  const affiliation =
    empGroups[0]?.summaries?.[0]?.['employment-summary']?.organization?.name ||
    'ORCID Registered Researcher';

  const crItems = crRes.status === 'fulfilled' ? (crRes.value.data?.message?.items || []) : [];
  const publications = crItems.map((w, i) => mapCrossrefWorkToPub(w, i, name));
  const seenTitles = new Set(publications.map(p => p.title.toLowerCase()));

  // Merge any additional ORCID works not found via Crossref ORCID filter
  const orcidGroups = worksRes.status === 'fulfilled' ? (worksRes.value.data?.group || []) : [];
  for (const grp of orcidGroups) {
    const summary = grp['work-summary']?.[0];
    const title = summary?.title?.title?.value?.trim();
    if (!title || seenTitles.has(title.toLowerCase())) continue;
    seenTitles.add(title.toLowerCase());
    const venue = summary?.['journal-title']?.value || 'Academic Publication';
    const year = summary?.['publication-date']?.year?.value || '-';
    const doiExt = (summary?.['external-ids']?.['external-id'] || []).find(e => e['external-id-type'] === 'doi');
    const doi = doiExt?.['external-id-value'] ? `https://doi.org/${doiExt['external-id-value']}` : '';
    const meta = classifyPublication(title, venue, { doi, fullVenue: venue });

    publications.push({
      id: publications.length + 1,
      title,
      authors: name,
      venue,
      year: year && !isNaN(parseInt(year, 10)) ? parseInt(year, 10) : '-',
      citations: 0,
      needsCitationLookup: Boolean(doi),
      needsAuthorLookup: true,
      ...meta,
      url: doi || summary?.url?.value || ''
    });
  }

  const enrichedPubs = await enrichPublicationsBatch(publications, { maxExternal: 50, concurrency: 3 });
  enrichedPubs.sort((a, b) => (b.citations || 0) - (a.citations || 0));
  enrichedPubs.forEach((p, idx) => { p.id = idx + 1; });

  const { stats, history } = buildStatsAndHistoryFromPubs(enrichedPubs);

  const result = {
    source: 'ORCID + Crossref Registry',
    userId: orcidId,
    name,
    affiliation,
    emailDomain: '',
    homepage: `https://orcid.org/${orcidId}`,
    avatar: '',
    interests: [],
    stats,
    history,
    publications: enrichedPubs,
    coauthors: [],
    fetchedAt: new Date().toISOString()
  };

  setCachedProfile(cacheKey, result);
  return result;
}

/**
 * Fetch publications by author name from Crossref when no Google Scholar / ORCID ID exists
 */
async function fetchCrossrefAuthorProfile(authorName, { refresh = false } = {}) {
  const cacheKey = `crossref_${authorName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  if (!refresh) {
    const cachedData = getCachedProfile(cacheKey);
    if (cachedData) return cachedData;
  }

  const res = await axios.get('https://api.crossref.org/works', {
    params: {
      'query.author': authorName,
      rows: 100,
      select: 'title,author,container-title,ISSN,DOI,published,published-print,published-online,is-referenced-by-count,publisher,type'
    },
    headers: { 'User-Agent': 'ScholarMetrics/1.0' },
    timeout: 12000
  });

  const targetLower = authorName.toLowerCase();
  const items = (res.data?.message?.items || []).filter(w =>
    (w.author || []).some(a => {
      const full = `${a.given || ''} ${a.family || ''}`.toLowerCase();
      return full.includes(targetLower) || targetLower.split(' ').every(part => part.length < 2 || full.includes(part));
    })
  );

  const publications = items
    .map((w, i) => mapCrossrefWorkToPub(w, i, authorName))
    .sort((a, b) => (b.citations || 0) - (a.citations || 0))
    .map((p, idx) => ({ ...p, id: idx + 1 }));

  const { stats, history } = buildStatsAndHistoryFromPubs(publications);

  const result = {
    source: 'Crossref Author Index (Zero-Key Fallback)',
    userId: authorName,
    name: authorName,
    affiliation: 'Matched via Crossref Author Records',
    emailDomain: '',
    homepage: '',
    avatar: '',
    interests: [],
    stats,
    history,
    publications,
    coauthors: [],
    fetchedAt: new Date().toISOString()
  };

  setCachedProfile(cacheKey, result);
  return result;
}

module.exports = {
  fetchGoogleScholarProfile,
  fetchOpenAlexProfile,
  fetchSemanticScholarProfile,
  fetchOrcidProfile,
  fetchCrossrefAuthorProfile
};
