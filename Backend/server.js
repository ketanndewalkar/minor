require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { PRESET_SCHOLARS } = require('./services/presets');
const { searchScholars, extractScholarId } = require('./services/scholarSearch');
const { fetchGoogleScholarProfile, fetchOpenAlexProfile } = require('./services/scholarScraper');
const { generateScholarExcel, generatePublicationsCsv } = require('./services/excelExporter');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve frontend build if available
const publicPath = path.join(__dirname, '..', 'Frontend', 'dist');
app.use(express.static(publicPath));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Get preset demo scholars
app.get('/api/presets', (req, res) => {
  res.json({ success: true, presets: PRESET_SCHOLARS });
});

// Search scholars
app.get('/api/search', async (req, res) => {
  const query = req.query.q || '';
  if (!query.trim()) {
    return res.status(400).json({ error: 'Query parameter "q" is required' });
  }

  try {
    const searchResult = await searchScholars(query);
    res.json({ success: true, ...searchResult });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'Failed to search scholars', details: error.message });
  }
});

// Get Scholar details
app.get('/api/scholar/:id', async (req, res) => {
  const { id } = req.params;
  const type = req.query.type || 'scholar';

  if (!id) {
    return res.status(400).json({ error: 'Scholar ID is required' });
  }

  try {
    let profileData;

    if (type === 'openalex' || id.startsWith('A') && /^[A-Z0-9]+$/.test(id)) {
      profileData = await fetchOpenAlexProfile(id);
    } else {
      // Try Google Scholar first
      try {
        profileData = await fetchGoogleScholarProfile(id);
      } catch (scholarErr) {
        console.warn(`Scholar scraping failed for ${id}, attempting preset/OpenAlex fallback...`);
        // Check if preset has full data or try OpenAlex
        const preset = PRESET_SCHOLARS.find(p => p.id === id);
        if (preset) {
          // If live scraping failed on a preset, use OpenAlex by name to guarantee uninterrupted demo
          const openAlexSearch = await searchScholars(preset.name);
          const firstOpenAlex = openAlexSearch.results.find(r => r.type === 'openalex');
          if (firstOpenAlex) {
            profileData = await fetchOpenAlexProfile(firstOpenAlex.id);
            profileData.source = 'Academic Repository (Google Scholar rate-limit fallback)';
            profileData.avatar = preset.avatar;
          }
        }
        if (!profileData) throw scholarErr;
      }
    }

    res.json({ success: true, data: profileData });
  } catch (error) {
    console.error('Fetch profile error:', error);
    res.status(500).json({
      error: 'Failed to retrieve scholar profile',
      details: error.message
    });
  }
});

// Export to Excel (.xlsx)
app.post('/api/export/excel', async (req, res) => {
  try {
    const scholar = req.body;
    if (!scholar || !scholar.name) {
      return res.status(400).json({ error: 'Valid scholar profile data is required in request body' });
    }

    const workbook = await generateScholarExcel(scholar);
    const safeName = (scholar.name || 'Scholar').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${safeName}_Citations_Report.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Excel generation error:', error);
    res.status(500).json({ error: 'Failed to generate Excel file', details: error.message });
  }
});

// Export to CSV
app.post('/api/export/csv', (req, res) => {
  try {
    const scholar = req.body;
    if (!scholar || !scholar.name) {
      return res.status(400).json({ error: 'Valid scholar profile data is required' });
    }

    const csvContent = generatePublicationsCsv(scholar);
    const safeName = (scholar.name || 'Scholar').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${safeName}_Publications.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvContent);
  } catch (error) {
    console.error('CSV generation error:', error);
    res.status(500).json({ error: 'Failed to generate CSV file' });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(` Scholar Analytics & Exporter Server running on http://localhost:${PORT}`);
});
