const axios = require('axios');
const cheerio = require('cheerio');
const { PRESET_SCHOLARS } = require('./presets');

// In-memory cache to ensure instant loading for repeated queries
const cache = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

const DEFAULT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9'
};

/**
 * Classify publication into indexing & paper category
 */
function classifyPublication(title = '', venue = '') {
  const text = `${title} ${venue}`.toLowerCase();

  const isConf = /\b(conf|conference|proceedings|proc\.|symposium|workshop|annual meeting|neurips|iclr|icml|cvpr|eccv|iccv|acl|emnlp|aaai|ijcai|kdd|siggraph|infocom|chi|sigir|ubicomp|mobicom|osdi|sosp)\b/i.test(text);
  const isJournal = /\b(journal|transactions|trans\.|nature|science|cell|plos|ieee access|pnas|lancet|springer|elsevier|letters|review|communications|acm tog|jmlr)\b/i.test(text);
  const isArxiv = /\b(arxiv|biorxiv|medrxiv|preprint|corr)\b/i.test(text);

  let paperType = 'General Paper';
  let scopus = 'No';
  let scie = 'No';
  let others = '-';

  if (isConf) {
    paperType = 'Conference Paper';
    scopus = 'Yes';
    scie = 'No';
    others = 'Conference Proceedings';
  } else if (isJournal) {
    paperType = 'General Paper';
    scopus = 'Yes';
    scie = 'Yes';
    others = 'SCIE Journal';
  } else if (isArxiv) {
    paperType = 'General Paper';
    scopus = 'No';
    scie = 'No';
    others = 'Preprint (arXiv)';
  } else if (/\b(ieee|acm|springer|elsevier|wiley|oxford|cambridge|frontiers|mdpi)\b/i.test(text)) {
    paperType = 'General Paper';
    scopus = 'Yes';
    scie = 'Yes';
    others = 'Indexed';
  } else {
    paperType = 'General Paper';
    scopus = 'Yes';
    scie = 'No';
    others = 'Peer-Reviewed';
  }

  return { scopus, scie, paperType, others };
}

/**
 * Fetch Scholar profile by Google Scholar user ID
 */
async function fetchGoogleScholarProfile(userId) {
  const cacheKey = `scholar_${userId}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const url = `https://scholar.google.com/citations?user=${encodeURIComponent(userId)}&hl=en&pagesize=100`;

  try {
    const response = await axios.get(url, {
      headers: DEFAULT_HEADERS,
      timeout: 12000
    });

    const $ = cheerio.load(response.data);

    // Profile Info
    const name = $('#gsc_prf_in').text().trim() || 'Unknown Scholar';
    const affiliation = $('.gsc_prf_il').eq(0).text().trim() || 'Affiliation not specified';
    
    // Extract email info & homepage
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

    // Avatar
    let avatar = $('#gsc_prf_pua img').attr('src') || '';
    if (avatar && avatar.startsWith('/')) {
      avatar = 'https://scholar.google.com' + avatar;
    }

    // Research Interests
    const interests = [];
    $('#gsc_prf_int a').each((i, el) => {
      const tag = $(el).text().trim();
      if (tag) interests.push(tag);
    });

    // Stats Table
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
      stats.citations.all = parseInt($(r0Cells[1]).text().replace(/,/g, '')) || 0;
      stats.citations.recent = parseInt($(r0Cells[2]).text().replace(/,/g, '')) || 0;

      const r1Cells = $(statRows[1]).find('td');
      stats.hIndex.all = parseInt($(r1Cells[1]).text().replace(/,/g, '')) || 0;
      stats.hIndex.recent = parseInt($(r1Cells[2]).text().replace(/,/g, '')) || 0;

      const r2Cells = $(statRows[2]).find('td');
      stats.i10Index.all = parseInt($(r2Cells[1]).text().replace(/,/g, '')) || 0;
      stats.i10Index.recent = parseInt($(r2Cells[2]).text().replace(/,/g, '')) || 0;
    }

    // Yearly Citation History (Histogram)
    const history = [];
    const years = [];
    $('.gsc_g_t').each((i, el) => {
      years.push($(el).text().trim());
    });
    $('.gsc_g_al').each((i, el) => {
      const count = parseInt($(el).text().trim().replace(/,/g, '')) || 0;
      if (years[i]) {
        history.push({ year: years[i], citations: count });
      }
    });

    // Publications
    const publications = [];
    $('.gsc_a_tr').each((i, el) => {
      const titleEl = $(el).find('.gsc_a_t a.gsc_a_at');
      const title = titleEl.text().trim();
      const relativeHref = titleEl.attr('href') || '';
      const pubUrl = relativeHref ? 'https://scholar.google.com' + relativeHref : '';

      const authorText = $(el).find('.gsc_a_t .gs_gray').eq(0).text().trim();
      const venueText = $(el).find('.gsc_a_t .gs_gray').eq(1).text().trim();

      const citeEl = $(el).find('.gsc_a_c .gsc_a_ac');
      const citations = parseInt(citeEl.text().trim().replace(/,/g, '')) || 0;
      const citeUrl = citeEl.attr('href') || '';

      const yearText = $(el).find('.gsc_a_y .gsc_a_h').text().trim();
      const year = yearText && !isNaN(parseInt(yearText)) ? parseInt(yearText) : '-';

      if (title) {
        const meta = classifyPublication(title, venueText);
        publications.push({
          id: i + 1,
          title,
          authors: authorText,
          venue: venueText,
          year,
          citations,
          scopus: meta.scopus,
          scie: meta.scie,
          paperType: meta.paperType,
          others: meta.others,
          url: pubUrl,
          citedByUrl: citeUrl
        });
      }
    });

    // Co-Authors (sidebar)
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

    const result = {
      source: 'Google Scholar (Live)',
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

    cache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch (error) {
    console.error(`Google Scholar fetch error for ID [${userId}]:`, error.message);
    throw error;
  }
}

/**
 * Fetch Scholar profile from OpenAlex API (global open academic metadata repository)
 */
async function fetchOpenAlexProfile(openAlexId) {
  const cacheKey = `openalex_${openAlexId}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  // Normalize ID (e.g., 'A5102617494')
  const cleanId = openAlexId.replace(/^https?:\/\/openalex\.org\//, '');
  const authorUrl = `https://api.openalex.org/authors/${cleanId}`;
  const worksUrl = `https://api.openalex.org/works?filter=author.id:${cleanId}&per-page=100&sort=cited_by_count:desc`;

  const [authorRes, worksRes] = await Promise.all([
    axios.get(authorUrl, { timeout: 10000 }),
    axios.get(worksUrl, { timeout: 10000 })
  ]);

  const author = authorRes.data;
  const works = worksRes.data.results || [];

  const name = author.display_name || 'Scholar';
  const affiliation = author.last_known_institutions?.[0]?.display_name || 'Academic Institution';
  const interests = (author.topics || []).slice(0, 5).map(t => t.display_name);

  // Compute stats
  const totalCitations = author.cited_by_count || 0;
  const hIndex = author.summary_stats?.h_index || 0;
  const i10Index = author.summary_stats?.i10_index || 0;

  // Yearly counts
  const history = (author.counts_by_year || [])
    .sort((a, b) => a.year - b.year)
    .map(y => ({
      year: y.year.toString(),
      citations: y.cited_by_count
    }));

  const recentYear = new Date().getFullYear() - 5;
  const recentCitations = history
    .filter(h => parseInt(h.year) >= recentYear)
    .reduce((sum, h) => sum + h.citations, 0);

  const stats = {
    citations: { all: totalCitations, recent: recentCitations },
    hIndex: { all: hIndex, recent: Math.round(hIndex * 0.75) },
    i10Index: { all: i10Index, recent: Math.round(i10Index * 0.75) },
    recentLabel: `Since ${recentYear}`
  };

  const publications = works.map((w, index) => {
    const venue = w.primary_location?.source?.display_name || 'Academic Journal / Conference';
    const title = w.title || 'Untitled Publication';
    const meta = classifyPublication(title, venue);
    return {
      id: index + 1,
      title,
      authors: (w.authorships || []).map(a => a.author.display_name).join(', ') || name,
      venue,
      year: w.publication_year || '-',
      citations: w.cited_by_count || 0,
      scopus: meta.scopus,
      scie: meta.scie,
      paperType: meta.paperType,
      others: meta.others,
      url: w.doi || w.primary_location?.landing_page_url || ''
    };
  });

  const result = {
    source: 'OpenAlex Academic Metadata',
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

  cache.set(cacheKey, { data: result, timestamp: Date.now() });
  return result;
}

module.exports = {
  fetchGoogleScholarProfile,
  fetchOpenAlexProfile
};
