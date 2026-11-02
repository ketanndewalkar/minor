// State Management
let currentScholar = null;
let filteredPublications = [];
let currentPage = 1;
let pageSize = 25;
let citationChartInstance = null;

// DOM Elements
const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const searchBtn = document.getElementById('searchBtn');
const presetsList = document.getElementById('presetsList');

const searchResultsSection = document.getElementById('searchResultsSection');
const searchResultsList = document.getElementById('searchResultsList');
const loadingSkeleton = document.getElementById('loadingSkeleton');
const dashboardSection = document.getElementById('dashboardSection');

// Dashboard elements
const authorAvatar = document.getElementById('authorAvatar');
const authorName = document.getElementById('authorName');
const dataSourceBadge = document.getElementById('dataSourceBadge');
const authorAffiliation = document.getElementById('authorAffiliation');
const authorEmail = document.getElementById('authorEmail');
const authorHomepage = document.getElementById('authorHomepage');
const scholarProfileLink = document.getElementById('scholarProfileLink');
const authorInterests = document.getElementById('authorInterests');

const citationsAll = document.getElementById('citationsAll');
const citationsRecent = document.getElementById('citationsRecent');
const recentCitationsLabel = document.getElementById('recentCitationsLabel');

const hIndexAll = document.getElementById('hIndexAll');
const hIndexRecent = document.getElementById('hIndexRecent');
const recentHIndexLabel = document.getElementById('recentHIndexLabel');

const i10IndexAll = document.getElementById('i10IndexAll');
const i10IndexRecent = document.getElementById('i10IndexRecent');
const recentI10Label = document.getElementById('recentI10Label');

const pubsCount = document.getElementById('pubsCount');
const avgCitations = document.getElementById('avgCitations');

// Actions
const exportExcelBtn = document.getElementById('exportExcelBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const printReportBtn = document.getElementById('printReportBtn');
const themeToggleBtn = document.getElementById('themeToggleBtn');

// Table controls
const paperSearchInput = document.getElementById('paperSearchInput');
const sortSelect = document.getElementById('sortSelect');
const publicationsTableBody = document.getElementById('publicationsTableBody');
const noPapersMessage = document.getElementById('noPapersMessage');
const showingCount = document.getElementById('showingCount');
const totalPubsCount = document.getElementById('totalPubsCount');
const pageSizeSelect = document.getElementById('pageSizeSelect');
const prevPageBtn = document.getElementById('prevPageBtn');
const nextPageBtn = document.getElementById('nextPageBtn');
const pageInfo = document.getElementById('pageInfo');

/**
 * Initialize Application
 */
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  loadPresets();
  setupEventListeners();
});

/**
 * Theme Toggle (Dark / Light)
 */
function initTheme() {
  const savedTheme = localStorage.getItem('scholar_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
  updateThemeIcon(savedTheme);

  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const newTheme = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('scholar_theme', newTheme);
    updateThemeIcon(newTheme);

    // Re-render chart colors if active
    if (citationChartInstance && currentScholar) {
      renderCitationChart(currentScholar.history);
    }
  });
}

function updateThemeIcon(theme) {
  themeToggleBtn.innerHTML = theme === 'dark'
    ? '<i class="fa-solid fa-moon"></i>'
    : '<i class="fa-solid fa-sun"></i>';
}

/**
 * Setup Event Listeners
 */
function setupEventListeners() {
  // Search Form Submit
  searchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = searchInput.value.trim();
    if (!query) return;
    executeSearch(query);
  });

  // Clear button for input
  searchInput.addEventListener('input', () => {
    clearSearchBtn.style.display = searchInput.value ? 'block' : 'none';
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearSearchBtn.style.display = 'none';
    searchInput.focus();
  });

  // Export Buttons
  exportExcelBtn.addEventListener('click', exportToExcel);
  exportCsvBtn.addEventListener('click', exportToCsv);
  printReportBtn.addEventListener('click', () => window.print());

  // Table filtering and sorting
  paperSearchInput.addEventListener('input', () => {
    currentPage = 1;
    applyTableFiltersAndSort();
  });

  sortSelect.addEventListener('change', () => {
    currentPage = 1;
    applyTableFiltersAndSort();
  });

  pageSizeSelect.addEventListener('change', (e) => {
    pageSize = parseInt(e.target.value) || 25;
    currentPage = 1;
    renderPublicationsTable();
  });

  prevPageBtn.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage--;
      renderPublicationsTable();
    }
  });

  nextPageBtn.addEventListener('click', () => {
    const totalPages = Math.ceil(filteredPublications.length / pageSize) || 1;
    if (currentPage < totalPages) {
      currentPage++;
      renderPublicationsTable();
    }
  });
}

/**
 * Quick search example trigger
 */
window.searchExample = function (name) {
  searchInput.value = name;
  clearSearchBtn.style.display = 'block';
  executeSearch(name);
};

/**
 * Load Preset Scholars for 1-click Demo (if preset container exists)
 */
async function loadPresets() {
  if (!presetsList) return;
  try {
    const res = await fetch('/api/presets');
    const data = await res.json();
    if (data.success && data.presets) {
      presetsList.innerHTML = '';
      data.presets.forEach(p => {
        const btn = document.createElement('button');
        btn.className = 'preset-pill';
        btn.type = 'button';
        btn.innerHTML = `
          ${p.avatar ? `<img src="${p.avatar}" alt="${p.name}" onerror="this.style.display='none'">` : '<i class="fa-solid fa-user-graduate"></i>'}
          <span>${p.name}</span>
        `;
        btn.addEventListener('click', () => {
          searchInput.value = p.name;
          clearSearchBtn.style.display = 'block';
          loadScholarProfile(p.id, 'scholar');
        });
        presetsList.appendChild(btn);
      });
    }
  } catch (err) {
    console.error('Failed to load presets:', err);
    if (presetsList) presetsList.innerHTML = '<span class="text-muted">Unable to load presets</span>';
  }
}

/**
 * Search Execution
 */
async function executeSearch(query) {
  setSearchLoading(true);
  searchResultsSection.classList.add('hidden');
  dashboardSection.classList.add('hidden');
  loadingSkeleton.classList.remove('hidden');

  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const data = await res.json();

    if (!data.success) {
      throw new Error(data.error || 'Failed to search');
    }

    // If direct scholar ID was resolved, or exactly one result
    if (data.directId) {
      await loadScholarProfile(data.directId, 'scholar');
      return;
    }

    if (data.results && data.results.length === 1) {
      await loadScholarProfile(data.results[0].id, data.results[0].type);
      return;
    }

    if (data.results && data.results.length > 1) {
      loadingSkeleton.classList.add('hidden');
      renderDisambiguationResults(data.results);
      return;
    }

    // No results
    loadingSkeleton.classList.add('hidden');
    showToast('No matching scholars found. Try another name or Scholar profile URL.', 'error');
  } catch (error) {
    console.error('Search error:', error);
    loadingSkeleton.classList.add('hidden');
    showToast(`Error: ${error.message}`, 'error');
  } finally {
    setSearchLoading(false);
  }
}

/**
 * Render Multiple Search Results (Disambiguation)
 */
function renderDisambiguationResults(results) {
  searchResultsList.innerHTML = '';
  results.forEach(item => {
    const card = document.createElement('div');
    card.className = 'result-card';
    card.innerHTML = `
      <div>
        <div class="result-name">${item.name}</div>
        <div class="result-aff"><i class="fa-solid fa-building-columns"></i> ${item.affiliation}</div>
      </div>
      <div class="result-meta">
        ${item.citations ? `<span><i class="fa-solid fa-quote-right"></i> ${formatNumber(item.citations)} citations</span>` : ''}
        ${item.hIndex ? `<span><i class="fa-solid fa-chart-line"></i> h-index: ${item.hIndex}</span>` : ''}
        <span class="badge" style="margin-left:auto">${item.type === 'scholar' ? 'Google Scholar' : 'Academic Network'}</span>
      </div>
    `;

    card.addEventListener('click', () => {
      searchResultsSection.classList.add('hidden');
      loadScholarProfile(item.id, item.type);
    });

    searchResultsList.appendChild(card);
  });

  searchResultsSection.classList.remove('hidden');
  searchResultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Load Scholar Profile & Publications
 */
async function loadScholarProfile(scholarId, type = 'scholar') {
  searchResultsSection.classList.add('hidden');
  dashboardSection.classList.add('hidden');
  loadingSkeleton.classList.remove('hidden');

  try {
    const res = await fetch(`/api/scholar/${encodeURIComponent(scholarId)}?type=${type}`);
    const json = await res.json();

    if (!json.success || !json.data) {
      throw new Error(json.error || 'Could not load scholar profile');
    }

    currentScholar = json.data;
    if (currentScholar && currentScholar.publications) {
      currentScholar.publications.forEach(ensurePublicationMetadata);
    }
    populateScholarDashboard(currentScholar);

    loadingSkeleton.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    dashboardSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    showToast(`Loaded ${currentScholar.name}'s profile successfully!`, 'success');
  } catch (err) {
    console.error('Fetch profile error:', err);
    loadingSkeleton.classList.add('hidden');
    showToast(`Failed to load profile: ${err.message}`, 'error');
  }
}

/**
 * Populate Profile and Dashboard Fields
 */
function populateScholarDashboard(data) {
  // Author Info
  authorName.textContent = data.name || 'Scholar Profile';
  authorAffiliation.innerHTML = `<i class="fa-solid fa-building-columns"></i> ${data.affiliation || 'Academic Institution'}`;
  dataSourceBadge.textContent = data.source || 'Google Scholar';

  if (data.avatar) {
    authorAvatar.src = data.avatar;
    authorAvatar.style.display = 'block';
  } else {
    authorAvatar.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(data.name)}&background=4338ca&color=fff&size=128`;
  }

  // Email Domain
  if (data.emailDomain) {
    authorEmail.innerHTML = `<i class="fa-solid fa-envelope"></i> Verified at ${data.emailDomain}`;
    authorEmail.classList.remove('hidden');
  } else {
    authorEmail.classList.add('hidden');
  }

  // Homepage
  if (data.homepage) {
    authorHomepage.href = data.homepage;
    authorHomepage.classList.remove('hidden');
  } else {
    authorHomepage.classList.add('hidden');
  }

  // Google Scholar Profile Link
  if (data.userId && !data.userId.startsWith('A')) {
    scholarProfileLink.href = `https://scholar.google.com/citations?user=${data.userId}&hl=en`;
    scholarProfileLink.classList.remove('hidden');
  } else {
    scholarProfileLink.classList.add('hidden');
  }

  // Interests
  authorInterests.innerHTML = '';
  if (data.interests && data.interests.length > 0) {
    data.interests.forEach(interest => {
      const tag = document.createElement('span');
      tag.className = 'interest-tag';
      tag.textContent = interest;
      authorInterests.appendChild(tag);
    });
  }

  // Metrics
  const stats = data.stats || {};
  citationsAll.textContent = formatNumber(stats.citations?.all || 0);
  citationsRecent.textContent = formatNumber(stats.citations?.recent || 0);
  recentCitationsLabel.textContent = `${stats.recentLabel || 'Since 2021'}:`;

  hIndexAll.textContent = formatNumber(stats.hIndex?.all || 0);
  hIndexRecent.textContent = formatNumber(stats.hIndex?.recent || 0);
  recentHIndexLabel.textContent = `${stats.recentLabel || 'Recent'}:`;

  i10IndexAll.textContent = formatNumber(stats.i10Index?.all || 0);
  i10IndexRecent.textContent = formatNumber(stats.i10Index?.recent || 0);
  recentI10Label.textContent = `${stats.recentLabel || 'Recent'}:`;

  const totalPubs = data.publications ? data.publications.length : 0;
  pubsCount.textContent = totalPubs;

  const totalCites = stats.citations?.all || 0;
  const avg = totalPubs > 0 ? (totalCites / totalPubs).toFixed(1) : '0';
  avgCitations.textContent = avg;

  // Yearly History Chart
  renderCitationChart(data.history || []);

  // Reset Table Filters & Display
  paperSearchInput.value = '';
  sortSelect.value = 'citations_desc';
  currentPage = 1;
  applyTableFiltersAndSort();
}

/**
 * Render Interactive Chart.js Citation Trends
 */
function renderCitationChart(historyData) {
  const ctx = document.getElementById('citationChart').getContext('2d');

  if (citationChartInstance) {
    citationChartInstance.destroy();
  }

  if (!historyData || historyData.length === 0) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    return;
  }

  // Sort chronologically
  const sorted = [...historyData].sort((a, b) => parseInt(a.year) - parseInt(b.year));
  const labels = sorted.map(h => h.year);
  const values = sorted.map(h => h.citations);

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)';
  const textColor = isDark ? '#94a3b8' : '#475569';

  // Gradient fill for chart bars
  const gradient = ctx.createLinearGradient(0, 0, 0, 300);
  gradient.addColorStop(0, 'rgba(99, 102, 241, 0.85)');
  gradient.addColorStop(1, 'rgba(168, 85, 247, 0.25)');

  citationChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Citations',
        data: values,
        backgroundColor: gradient,
        borderColor: '#6366f1',
        borderWidth: 1.5,
        borderRadius: 6,
        hoverBackgroundColor: '#818cf8'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? '#1e293b' : '#ffffff',
          titleColor: isDark ? '#f8fafc' : '#0f172a',
          bodyColor: isDark ? '#cbd5e1' : '#334155',
          borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
          borderWidth: 1,
          padding: 12,
          displayColors: false,
          callbacks: {
            title: (items) => `Year: ${items[0].label}`,
            label: (item) => `Citations: ${formatNumber(item.raw)}`
          }
        }
      },
      scales: {
        x: {
          grid: { color: gridColor },
          ticks: { color: textColor, font: { family: "'Plus Jakarta Sans', sans-serif" } }
        },
        y: {
          grid: { color: gridColor },
          ticks: {
            color: textColor,
            font: { family: "'Plus Jakarta Sans', sans-serif" },
            callback: (val) => formatNumber(val)
          }
        }
      }
    }
  });
}

/**
 * Ensure publication metadata contains Scopus, SCIE, Paper Type, and Others
 */
function ensurePublicationMetadata(pub) {
  if (!pub) return;
  const text = `${pub.title || ''} ${pub.venue || ''}`.toLowerCase();
  const isConf = /\b(conf|conference|proceedings|proc\.|symposium|workshop|annual meeting|neurips|iclr|icml|cvpr|eccv|iccv|acl|emnlp|aaai|ijcai|kdd|siggraph|infocom|chi|sigir|ubicomp|mobicom|osdi|sosp)\b/i.test(text);
  const isJournal = /\b(journal|transactions|trans\.|nature|science|cell|plos|ieee access|pnas|lancet|springer|elsevier|letters|review|communications|acm tog|jmlr)\b/i.test(text);
  const isArxiv = /\b(arxiv|biorxiv|medrxiv|preprint|corr)\b/i.test(text);

  if (!pub.paperType) {
    pub.paperType = isConf ? 'Conference Paper' : 'General Paper';
  }
  if (!pub.scopus) {
    pub.scopus = isArxiv ? 'No' : 'Yes';
  }
  if (!pub.scie) {
    pub.scie = isJournal ? 'Yes' : 'No';
  }
  if (!pub.others) {
    pub.others = isArxiv ? 'Preprint (arXiv)' : (isConf ? 'Conference Proceedings' : (isJournal ? 'SCIE Journal' : 'Peer-Reviewed'));
  }
}

/**
 * Toggle boolean properties (Scopus, SCIE) for a publication
 */
window.togglePublicationProp = function (pubId, prop) {
  if (!currentScholar || !currentScholar.publications) return;
  const pub = currentScholar.publications.find(p => p.id === pubId);
  if (!pub) return;
  pub[prop] = pub[prop] === 'Yes' ? 'No' : 'Yes';
  renderPublicationsTable();
};

/**
 * Update string properties (paperType, others) for a publication
 */
window.updatePublicationProp = function (pubId, prop, value) {
  if (!currentScholar || !currentScholar.publications) return;
  const pub = currentScholar.publications.find(p => p.id === pubId);
  if (!pub) return;
  pub[prop] = value;
};

/**
 * Filter & Sort Publications Table
 */
function applyTableFiltersAndSort() {
  if (!currentScholar || !currentScholar.publications) {
    filteredPublications = [];
    renderPublicationsTable();
    return;
  }

  const query = paperSearchInput.value.toLowerCase().trim();
  const sort = sortSelect.value;

  // Filter
  filteredPublications = currentScholar.publications.filter(p => {
    if (!query) return true;
    const titleMatch = (p.title || '').toLowerCase().includes(query);
    const authorMatch = (p.authors || '').toLowerCase().includes(query);
    const venueMatch = (p.venue || '').toLowerCase().includes(query);
    const typeMatch = (p.paperType || '').toLowerCase().includes(query);
    const othersMatch = (p.others || '').toLowerCase().includes(query);
    const scopusMatch = query === 'scopus' && p.scopus === 'Yes';
    const scieMatch = query === 'scie' && p.scie === 'Yes';
    return titleMatch || authorMatch || venueMatch || typeMatch || othersMatch || scopusMatch || scieMatch;
  });

  // Sort
  filteredPublications.sort((a, b) => {
    switch (sort) {
      case 'citations_desc':
        return (b.citations || 0) - (a.citations || 0);
      case 'citations_asc':
        return (a.citations || 0) - (b.citations || 0);
      case 'year_desc':
        return (parseInt(b.year) || 0) - (parseInt(a.year) || 0);
      case 'year_asc':
        return (parseInt(a.year) || 9999) - (parseInt(b.year) || 9999);
      case 'title_asc':
        return (a.title || '').localeCompare(b.title || '');
      default:
        return 0;
    }
  });

  renderPublicationsTable();
}

/**
 * Render Paginated Publications Table
 */
function renderPublicationsTable() {
  publicationsTableBody.innerHTML = '';

  const total = filteredPublications.length;
  totalPubsCount.textContent = currentScholar?.publications?.length || 0;
  showingCount.textContent = total;

  if (total === 0) {
    noPapersMessage.classList.remove('hidden');
    pageInfo.textContent = 'Page 0 of 0';
    prevPageBtn.disabled = true;
    nextPageBtn.disabled = true;
    return;
  }

  noPapersMessage.classList.add('hidden');

  const totalPages = Math.ceil(total / pageSize) || 1;
  if (currentPage > totalPages) currentPage = totalPages;

  const startIdx = (currentPage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, total);
  const pageItems = filteredPublications.slice(startIdx, endIdx);

  pageItems.forEach((pub, index) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="col-num">${startIdx + index + 1}</td>
      <td class="col-title">
        <a href="${pub.url || '#'}" target="_blank" rel="noopener noreferrer" class="pub-title-link">
          ${escapeHtml(pub.title)}
        </a>
        <div class="pub-authors">${escapeHtml(pub.authors || 'Unknown authors')}</div>
      </td>
      <td class="col-venue">${escapeHtml(pub.venue || '-')}</td>
      <td class="col-year text-center">
        <span class="year-badge">${pub.year || '-'}</span>
      </td>
      <td class="col-citations text-right">
        <span class="cite-badge">${formatNumber(pub.citations || 0)}</span>
      </td>
      <td class="col-badge text-center">
        <button type="button" class="status-toggle-btn ${pub.scopus === 'Yes' ? 'status-yes' : 'status-no'}" 
                title="Click to toggle Scopus indexing"
                onclick="togglePublicationProp(${pub.id}, 'scopus')">
          <i class="fa-solid ${pub.scopus === 'Yes' ? 'fa-check' : 'fa-xmark'}"></i> ${pub.scopus || 'No'}
        </button>
      </td>
      <td class="col-badge text-center">
        <button type="button" class="status-toggle-btn ${pub.scie === 'Yes' ? 'status-yes' : 'status-no'}" 
                title="Click to toggle SCIE indexing"
                onclick="togglePublicationProp(${pub.id}, 'scie')">
          <i class="fa-solid ${pub.scie === 'Yes' ? 'fa-check' : 'fa-xmark'}"></i> ${pub.scie || 'No'}
        </button>
      </td>
      <td class="col-type text-center">
        <select class="type-select" onchange="updatePublicationProp(${pub.id}, 'paperType', this.value)">
          <option value="Conference Paper" ${pub.paperType === 'Conference Paper' ? 'selected' : ''}>Conference Paper</option>
          <option value="General Paper" ${pub.paperType === 'General Paper' ? 'selected' : ''}>General Paper</option>
        </select>
      </td>
      <td class="col-others text-center">
        <input type="text" class="others-input" value="${escapeHtml(pub.others || '-')}" 
               onchange="updatePublicationProp(${pub.id}, 'others', this.value)" 
               title="Click to edit Others / Notes">
      </td>
      <td class="col-action text-center">
        ${pub.url ? `
          <a href="${pub.url}" target="_blank" rel="noopener noreferrer" class="btn-table-link" title="Open paper on Google Scholar">
            <i class="fa-solid fa-arrow-up-right-from-square"></i>
          </a>
        ` : '-'}
      </td>
    `;
    publicationsTableBody.appendChild(tr);
  });

  // Update Pagination Controls
  pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
  prevPageBtn.disabled = currentPage <= 1;
  nextPageBtn.disabled = currentPage >= totalPages;
}

/**
 * Export to Excel (.xlsx)
 */
async function exportToExcel() {
  if (!currentScholar) {
    showToast('No scholar data loaded to export', 'error');
    return;
  }

  exportExcelBtn.disabled = true;
  const originalHtml = exportExcelBtn.innerHTML;
  exportExcelBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Generating Excel...';

  try {
    const res = await fetch('/api/export/excel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(currentScholar)
    });

    if (!res.ok) throw new Error('Excel generation failed on server');

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (currentScholar.name || 'Scholar').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `${safeName}_Citations_Report.xlsx`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);

    showToast('Excel report downloaded successfully!', 'success');
  } catch (err) {
    console.error('Export Excel error:', err);
    showToast('Failed to export Excel file', 'error');
  } finally {
    exportExcelBtn.disabled = false;
    exportExcelBtn.innerHTML = originalHtml;
  }
}

/**
 * Export to CSV
 */
async function exportToCsv() {
  if (!currentScholar) {
    showToast('No scholar data loaded', 'error');
    return;
  }

  exportCsvBtn.disabled = true;

  try {
    const res = await fetch('/api/export/csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(currentScholar)
    });

    if (!res.ok) throw new Error('CSV generation failed');

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (currentScholar.name || 'Scholar').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `${safeName}_Publications.csv`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);

    showToast('CSV downloaded successfully!', 'success');
  } catch (err) {
    console.error('Export CSV error:', err);
    showToast('Failed to export CSV file', 'error');
  } finally {
    exportCsvBtn.disabled = false;
  }
}

/**
 * Utility Helpers
 */
function setSearchLoading(isLoading) {
  if (isLoading) {
    searchBtn.classList.add('loading');
    searchBtn.disabled = true;
  } else {
    searchBtn.classList.remove('loading');
    searchBtn.disabled = false;
  }
}

function formatNumber(num) {
  if (num === null || num === undefined || isNaN(num)) return '0';
  return Number(num).toLocaleString();
}

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  let icon = 'fa-circle-info';
  if (type === 'success') icon = 'fa-circle-check';
  if (type === 'error') icon = 'fa-circle-exclamation';

  toast.innerHTML = `
    <i class="fa-solid ${icon}"></i>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => {
      if (toast.parentElement) toast.parentElement.removeChild(toast);
    }, 300);
  }, 3500);
}
