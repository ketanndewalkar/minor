const axios = require('axios');
const { PRESET_SCHOLARS } = require('./presets');

/**
 * Extract Google Scholar User ID from a URL, query, or raw ID string
 */
function extractScholarId(input) {
  if (!input) return null;
  const trimmed = input.trim();

  // If user pasted a Google Scholar URL
  const urlMatch = trimmed.match(/[?&]user=([a-zA-Z0-9_-]{12})/);
  if (urlMatch) return urlMatch[1];

  // If user pasted a 12-char Scholar ID
  if (/^[a-zA-Z0-9_-]{12}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Search scholars by name or identifier
 */
async function searchScholars(query) {
  if (!query || !query.trim()) {
    return { directId: null, results: [] };
  }

  const cleanQuery = query.trim();

  // 1. Direct Scholar ID check
  const directScholarId = extractScholarId(cleanQuery);
  if (directScholarId) {
    // Check if it's in our presets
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

  // 2. Preset exact or fuzzy match
  const matchedPresets = PRESET_SCHOLARS.filter(p =>
    p.name.toLowerCase().includes(cleanQuery.toLowerCase()) ||
    p.affiliation.toLowerCase().includes(cleanQuery.toLowerCase()) ||
    p.interests.some(i => i.toLowerCase().includes(cleanQuery.toLowerCase()))
  );

  const results = [];

  matchedPresets.forEach(p => {
    results.push({
      id: p.id,
      name: p.name,
      affiliation: p.affiliation,
      type: 'scholar',
      avatar: p.avatar,
      interests: p.interests,
      isPreset: true
    });
  });

  // 3. Search via OpenAlex API for global researcher coverage
  try {
    const encoded = encodeURIComponent(cleanQuery);
    const openAlexUrl = `https://api.openalex.org/authors?search=${encoded}&per-page=5`;
    const response = await axios.get(openAlexUrl, { timeout: 6000 });

    if (response.data && response.data.results) {
      response.data.results.forEach(a => {
        const cleanId = a.id.replace('https://openalex.org/', '');
        // Avoid duplicate name if preset already caught it
        const alreadyPreset = results.some(r => r.name.toLowerCase() === a.display_name.toLowerCase());
        if (!alreadyPreset) {
          results.push({
            id: cleanId,
            name: a.display_name,
            affiliation: a.last_known_institutions?.[0]?.display_name || 'Academic Institution',
            worksCount: a.works_count,
            citations: a.cited_by_count,
            hIndex: a.summary_stats?.h_index,
            type: 'openalex'
          });
        }
      });
    }
  } catch (err) {
    console.warn('OpenAlex search fallback warning:', err.message);
  }

  return {
    directId: null,
    results
  };
}

module.exports = {
  extractScholarId,
  searchScholars
};
