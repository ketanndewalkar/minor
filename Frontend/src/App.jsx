import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import HeroSearch from './components/HeroSearch';
import DisambiguationResults from './components/DisambiguationResults';
import LoadingSkeleton from './components/LoadingSkeleton';
import ProfileCard from './components/ProfileCard';
import MetricsCards from './components/MetricsCards';
import CitationChart from './components/CitationChart';
import PublicationsTable from './components/PublicationsTable';
import Toast from './components/Toast';
import {
  searchScholars,
  fetchScholarProfile,
  downloadExcel,
  downloadCsv
} from './services/api';

function ensurePublicationMetadata(pub) {
  if (!pub) return pub;
  const text = `${pub.title || ''} ${pub.venue || ''}`.toLowerCase();
  const isConf = /\b(conf|conference|proceedings|proc\.|symposium|workshop|annual meeting|neurips|iclr|icml|cvpr|eccv|iccv|acl|emnlp|aaai|ijcai|kdd|siggraph|infocom|chi|sigir|ubicomp|mobicom|osdi|sosp)\b/i.test(text);
  const isJournal = /\b(journal|transactions|trans\.|nature|science|cell|plos|ieee access|pnas|lancet|springer|elsevier|letters|review|communications|acm tog|jmlr)\b/i.test(text);
  const isArxiv = /\b(arxiv|biorxiv|medrxiv|preprint|corr)\b/i.test(text);

  return {
    ...pub,
    paperType: pub.paperType || (isConf ? 'Conference Paper' : 'General Paper'),
    scopus: pub.scopus || (isArxiv ? 'No' : 'Yes'),
    scie: pub.scie || (isJournal ? 'Yes' : 'No'),
    others: pub.others || (isArxiv ? 'Preprint (arXiv)' : (isConf ? 'Conference Proceedings' : (isJournal ? 'SCIE Journal' : 'Peer-Reviewed')))
  };
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('scholar_theme') || 'dark';
  });

  const [isLoading, setIsLoading] = useState(false);
  const [disambiguationList, setDisambiguationList] = useState([]);
  const [scholar, setScholar] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  // Sync theme with html root attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('scholar_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random().toString();
    setToasts((prev) => [...prev, { id, message, type }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const loadProfile = async (id, type = 'scholar') => {
    setIsLoading(true);
    setDisambiguationList([]);
    setScholar(null);

    try {
      const data = await fetchScholarProfile(id, type);
      if (!data.success || !data.data) {
        throw new Error(data.error || 'Failed to retrieve scholar profile');
      }

      const rawScholar = data.data;
      if (rawScholar.publications && Array.isArray(rawScholar.publications)) {
        rawScholar.publications = rawScholar.publications.map(ensurePublicationMetadata);
      }

      setScholar(rawScholar);
      addToast(`Loaded ${rawScholar.name}'s profile successfully!`, 'success');
    } catch (err) {
      console.error('Profile fetch error:', err);
      addToast(err.message || 'Error loading profile', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearch = async (query) => {
    setIsLoading(true);
    setDisambiguationList([]);
    setScholar(null);

    try {
      const data = await searchScholars(query);
      if (!data.success) {
        throw new Error(data.error || 'Failed to search');
      }

      // If direct scholar ID was resolved
      if (data.directId) {
        await loadProfile(data.directId, 'scholar');
        return;
      }

      // Exactly one result
      if (data.results && data.results.length === 1) {
        await loadProfile(data.results[0].id, data.results[0].type);
        return;
      }

      // Multiple results
      if (data.results && data.results.length > 1) {
        setDisambiguationList(data.results);
        setIsLoading(false);
        return;
      }

      // No results
      setIsLoading(false);
      addToast('No matching scholars found. Try another researcher name.', 'error');
    } catch (err) {
      console.error('Search error:', err);
      setIsLoading(false);
      addToast(err.message || 'Error occurred during search', 'error');
    }
  };

  const handleUpdatePublication = (pubId, prop, value) => {
    setScholar((prev) => {
      if (!prev || !prev.publications) return prev;
      return {
        ...prev,
        publications: prev.publications.map((p) => {
          if (p.id === pubId) {
            return { ...p, [prop]: value };
          }
          return p;
        })
      };
    });
  };

  const handleExportExcel = async () => {
    if (!scholar) return;
    setIsExportingExcel(true);
    try {
      await downloadExcel(scholar);
      addToast('Excel report downloaded successfully!', 'success');
    } catch (err) {
      console.error('Excel export error:', err);
      addToast(err.message || 'Failed to export Excel report', 'error');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportCsv = async () => {
    if (!scholar) return;
    setIsExportingCsv(true);
    try {
      await downloadCsv(scholar);
      addToast('CSV file downloaded successfully!', 'success');
    } catch (err) {
      console.error('CSV export error:', err);
      addToast(err.message || 'Failed to export CSV file', 'error');
    } finally {
      setIsExportingCsv(false);
    }
  };

  return (
    <div className="app-container">
      {/* Background Glows */}
      <div className="bg-glow bg-glow-1"></div>
      <div className="bg-glow bg-glow-2"></div>

      {/* Navigation Bar */}
      <Navbar theme={theme} onToggleTheme={toggleTheme} />

      <main className="main-content">
        {/* Search Hero */}
        <HeroSearch onSearch={handleSearch} isLoading={isLoading} />

        {/* Disambiguation List */}
        {disambiguationList.length > 0 && (
          <DisambiguationResults
            results={disambiguationList}
            onSelectScholar={loadProfile}
          />
        )}

        {/* Loading Skeleton */}
        {isLoading && <LoadingSkeleton />}

        {/* Scholar Analytics Dashboard */}
        {!isLoading && scholar && (
          <section className="section dashboard-section" id="dashboardSection">
            <ProfileCard
              scholar={scholar}
              onExportExcel={handleExportExcel}
              onExportCsv={handleExportCsv}
              isExportingExcel={isExportingExcel}
              isExportingCsv={isExportingCsv}
            />

            <MetricsCards
              stats={scholar.stats}
              totalPubs={scholar.publications?.length || 0}
            />

            <CitationChart
              history={scholar.history || []}
              theme={theme}
            />

            <PublicationsTable
              publications={scholar.publications || []}
              onUpdatePublication={handleUpdatePublication}
            />
          </section>
        )}
      </main>

      {/* Toast Notifications */}
      <Toast toasts={toasts} />
    </div>
  );
}

