const axios = require('axios');
const { PRESET_SCHOLARS } = require('./presets');

let openAlexCooldownUntil = 0;
let semanticScholarCooldownUntil = 0;

/**
 * Extract Google Scholar User ID from a URL, query, or raw ID string
 */
function extractScholarId(input) {
  if (!input) return null;
  const trimmed = input.trim();

  // If user pasted a Google Scholar URL (any country domain)
  const urlMatch = trimmed.match(/[?&]user=([a-zA-Z0-9_-]{12})/);
  if (urlMatch) return urlMatch[1];

  // If user pasted a 12-char Scholar ID (note: OpenAlex IDs start with 'A' + digits)
  if (/^[a-zA-Z0-9_-]{12}$/.test(trimmed) && !/^A\d{6,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

function extractOrcidId(input) {
  if (!input) return null;
  const match = String(input).trim().match(/(\d{4}-\d{4}-\d{4}-\d{3}[0-9X])/i);
  return match ? match[1].toUpperCase() : null;
}

/**
 * Search Google Scholar authors via SerpApi (if SERPAPI_KEY is configured)
 */
async function searchViaSerpApi(query) {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) return [];

  const response = await axios.get('https://serpapi.com/search.json', {
    params: {
      engine: 'google_scholar_profiles',
      mauthors: query,
      api_key: apiKey
    },
    timeout: 10000
  });

  if (response.data?.error) {
    throw new Error(response.data.error);
  }

  const profiles = response.data?.profiles || [];
  return profiles.map(p => ({
    id: p.author_id,
    name: p.name,
    affiliation: p.affiliations || 'Google Scholar Profile',
    citations: p.cited_by,
    avatar: p.thumbnail || '',
    interests: (p.interests || []).map(i => i.title),
    type: 'scholar'
  }));
}

/**
 * Search Wikidata for researchers with an official Google Scholar Author ID (property P1960).
 */
async function searchWikidataGoogleScholar(query) {
  const searchRes = await axios.get('https://www.wikidata.org/w/api.php', {
    params: {
      action: 'wbsearchentities',
      search: query,
      language: 'en',
      format: 'json',
      limit: 8
    },
    headers: { 'User-Agent': 'ScholarMetrics/1.0' },
    timeout: 7000
  });

  const items = searchRes.data?.search || [];
  if (items.length === 0) return [];

  const ids = items.map(x => x.id).join('|');
  const entRes = await axios.get('https://www.wikidata.org/w/api.php', {
    params: {
      action: 'wbgetentities',
      ids,
      props: 'labels|descriptions|claims',
      languages: 'en',
      format: 'json'
    },
    headers: { 'User-Agent': 'ScholarMetrics/1.0' },
    timeout: 7000
  });

  const entities = entRes.data?.entities || {};
  const authors = [];

  for (const item of items) {
    const ent = entities[item.id];
    const gsId = ent?.claims?.P1960?.[0]?.mainsnak?.datavalue?.value;
    if (!gsId) continue;

    authors.push({
      id: gsId,
      name: ent.labels?.en?.value || item.label,
      affiliation: ent.descriptions?.en?.value || 'Google Scholar Profile (via Wikidata)',
      type: 'scholar'
    });
  }

  return authors;
}

/**
 * Search ORCID Public Registry (free, unlimited, no API key)
 */
async function searchOrcidAuthors(query) {
  try {
    const res = await axios.get('https://pub.orcid.org/v3.0/expanded-search/', {
      params: { q: query, rows: 6 },
      headers: { Accept: 'application/json' },
      timeout: 7000
    });

    const items = res.data?.['expanded-result'] || [];
    return items
      .filter(item => item['orcid-id'])
      .map(item => {
        const fullName =
          item['credit-name'] ||
          [item['given-names'], item['family-names']].filter(Boolean).join(' ') ||
          item['orcid-id'];
        const inst = Array.isArray(item['institution-name']) && item['institution-name'].length > 0
          ? item['institution-name'][0]
          : 'ORCID Verified Researcher';

        return {
          id: item['orcid-id'],
          name: fullName,
          affiliation: inst,
          type: 'orcid'
        };
      });
  } catch (err) {
    console.warn('ORCID search fallback warning:', err.message);
    return [];
  }
}

/**
 * Search Semantic Scholar authors
 */
async function searchSemanticScholarAuthors(query) {
  if (Date.now() < semanticScholarCooldownUntil) return [];

  try {
    const response = await axios.get('https://api.semanticscholar.org/graph/v1/author/search', {
      params: {
        query,
        limit: 5,
        fields: 'name,affiliations,paperCount,citationCount,hIndex'
      },
      timeout: 6000
    });

    const data = response.data?.data || [];
    return data.map(a => ({
      id: a.authorId,
      name: a.name,
      affiliation: a.affiliations?.[0] || 'Academic Institution (Semantic Scholar)',
      worksCount: a.paperCount,
      citations: a.citationCount,
      hIndex: a.hIndex,
      type: 'semanticscholar'
    }));
  } catch (err) {
    if (err.response?.status === 429) {
      semanticScholarCooldownUntil = Date.now() + 2 * 60 * 1000;
    }
    console.warn('Semantic Scholar search fallback warning:', err.message);
    return [];
  }
}

/**
 * Search OpenAlex authors (uses OPENALEX_API_KEY if configured)
 */
async function searchOpenAlexAuthors(query) {
  if (!process.env.OPENALEX_API_KEY && Date.now() < openAlexCooldownUntil) return [];

  try {
    const params = {
      search: query,
      'per-page': 8
    };
    if (process.env.OPENALEX_API_KEY) {
      params.api_key = process.env.OPENALEX_API_KEY;
    }

    const response = await axios.get('https://api.openalex.org/authors', {
      params,
      timeout: 7000
    });

    const results = response.data?.results || [];
    return results.map(a => ({
      id: a.id.replace('https://openalex.org/', ''),
      name: a.display_name,
      affiliation: a.last_known_institutions?.[0]?.display_name || 'Academic Institution (OpenAlex)',
      worksCount: a.works_count,
      citations: a.cited_by_count,
      hIndex: a.summary_stats?.h_index,
      type: 'openalex'
    }));
  } catch (err) {
    if (err.response?.status === 429) {
      openAlexCooldownUntil = Date.now() + 5 * 60 * 1000;
    }
    console.warn('OpenAlex search fallback warning:', err.message);
    return [];
  }
}

/**
 * Search scholars by name or identifier
 */
async function searchScholars(query) {
  if (!query || !query.trim()) {
    return { directId: null, results: [] };
  }

  const cleanQuery = query.trim();

  // 1. Direct Google Scholar ID / URL check
  const directScholarId = extractScholarId(cleanQuery);
  if (directScholarId) {
    const preset = PRESET_SCHOLARS.find(p => p.id === directScholarId);
    if (preset) {
      return {
        directId: directScholarId,
        type: 'scholar',
        results: [{
          id: preset.id,
          name: preset.name,
          affiliation: preset.affiliation,
          type: 'scholar',
          avatar: preset.avatar,
          interests: preset.interests
        }]
      };
    }
    return {
      directId: directScholarId,
      type: 'scholar',
      results: [{
        id: directScholarId,
        name: cleanQuery,
        affiliation: 'Google Scholar Profile',
        type: 'scholar'
      }]
    };
  }

  // 1b. Direct ORCID ID / URL check
  const directOrcidId = extractOrcidId(cleanQuery);
  if (directOrcidId) {
    return {
      directId: directOrcidId,
      type: 'orcid',
      results: [{
        id: directOrcidId,
        name: directOrcidId,
        affiliation: 'ORCID Registry',
        type: 'orcid'
      }]
    };
  }

  const results = [];
  const seenIds = new Set();

  const pushUnique = (item) => {
    if (!item || !item.id || seenIds.has(item.id)) return;
    seenIds.add(item.id);
    results.push(item);
  };

  // 2. Preset exact or fuzzy match
  PRESET_SCHOLARS.filter(p =>
    p.name.toLowerCase().includes(cleanQuery.toLowerCase()) ||
    p.affiliation.toLowerCase().includes(cleanQuery.toLowerCase()) ||
    p.interests.some(i => i.toLowerCase().includes(cleanQuery.toLowerCase()))
  ).forEach(p => {
    pushUnique({
      id: p.id,
      name: p.name,
      affiliation: p.affiliation,
      type: 'scholar',
      avatar: p.avatar,
      interests: p.interests,
      isPreset: true
    });
  });

  // 3. SerpApi Google Scholar Author Search (if SERPAPI_KEY is set)
  if (process.env.SERPAPI_KEY) {
    try {
      const serpAuthors = await searchViaSerpApi(cleanQuery);
      serpAuthors.forEach(pushUnique);
    } catch (err) {
      console.warn('SerpApi author search warning:', err.message);
    }
  }

  const hasExactPreset = results.some(
    r => r.isPreset && (r.name || '').toLowerCase() === cleanQuery.toLowerCase()
  );

  // 4. Wikidata Google Scholar ID (P1960) lookup
  if (!hasExactPreset && results.length < 3) {
    try {
      const wikidataAuthors = await searchWikidataGoogleScholar(cleanQuery);
      wikidataAuthors.forEach(pushUnique);
    } catch (err) {
      console.warn('Wikidata lookup warning:', err.message);
    }
  }

  const hasExactGoogleScholar = results.some(
    r => r.type === 'scholar' && (r.name || '').toLowerCase() === cleanQuery.toLowerCase()
  );

  // 5. OpenAlex: always append additional researcher matches when searching by name
  // (unless a single exact preset was clicked and no SERPAPI_KEY/OPENALEX_API_KEY is active)
  if (!hasExactPreset || process.env.OPENALEX_API_KEY || process.env.SERPAPI_KEY) {
    const oaAuthors = await searchOpenAlexAuthors(cleanQuery);
    oaAuthors.forEach(item => {
      const alreadySameSourceName = results.some(
        r => r.type === 'openalex' && r.name.toLowerCase() === (item.name || '').toLowerCase()
      );
      if (!alreadySameSourceName) pushUnique(item);
    });
  }

  // 6. Semantic Scholar + ORCID fallbacks when fewer results exist
  if (!hasExactGoogleScholar && results.length < 4) {
    const s2Authors = await searchSemanticScholarAuthors(cleanQuery);
    s2Authors.forEach(item => {
      const alreadyByName = results.some(
        r => r.name.toLowerCase() === (item.name || '').toLowerCase()
      );
      if (!alreadyByName) pushUnique(item);
    });
  }

  if (!hasExactGoogleScholar && results.length < 6) {
    const orcidAuthors = await searchOrcidAuthors(cleanQuery);
    orcidAuthors.forEach(pushUnique);
  }

  // 6. Final guarantee: Crossref author publications search if no profile ID was matched
  if (results.length === 0) {
    pushUnique({
      id: cleanQuery,
      name: cleanQuery,
      affiliation: 'Crossref Publications Index',
      type: 'crossref-author'
    });
  }

  return {
    directId: null,
    results
  };
}

module.exports = {
  extractScholarId,
  extractOrcidId,
  searchScholars
};
