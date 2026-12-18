import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import HeroSearch from './components/HeroSearch';
import DisambiguationResults from './components/DisambiguationResults';
import LoadingSkeleton from './components/LoadingSkeleton';
import ProfileCard from './components/ProfileCard';
import MetricsCards from './components/MetricsCards';
import CitationChart from './components/CitationChart';
import PublicationsTable from './components/PublicationsTable';
import PaperDetailsModal from './components/PaperDetailsModal';
import Toast from './components/Toast';
import {
  searchScholars,
  fetchScholarProfile,
  enrichPublications,
  downloadExcel,
  downloadCsv
} from './services/api';

function ensurePublicationMetadata(pub) {
  if (!pub) return pub;
  // Preserve backend-verified SCIE/Scopus metadata when present
  if (pub.scopus && pub.scie && pub.paperType) {
    return pub;
  }

  const text = `${pub.title || ''} ${pub.venue || ''}`.toLowerCase();
  const isConf = /\b(conf|conference|proceedings|proc\.|symposium|workshop|annual meeting|neurips|iclr|icml|cvpr|eccv|iccv|acl|emnlp|aaai|ijcai|kdd|siggraph|infocom|chi|sigir|ubicomp|mobicom|osdi|sosp)\b/i.test(text);
  const isJournal = /\b(journal|transactions|trans\.|nature|science|cell|plos|ieee access|pnas|lancet|springer|elsevier|letters|review|communications|acm tog|jmlr)\b/i.test(text);
  const isArxiv = /\b(arxiv|biorxiv|medrxiv|preprint|corr)\b/i.test(text);

  return {
    ...pub,
    paperType: pub.paperType || (isConf ? 'Conference Paper' : 'General Paper'),
    scopus: pub.scopus || (isArxiv ? 'No' : 'Yes'),
    scie: pub.scie || (isJournal ? 'Yes' : 'No'),
    indexingStatus: pub.indexingStatus || 'Heuristic Estimate',
    others: pub.others || (isArxiv ? 'Preprint (arXiv)' : (isConf ? 'Conference Proceedings' : (isJournal ? 'SCIE Journal' : 'Peer-Reviewed')))
  };
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('scholar_theme') || 'dark';
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [disambiguationList, setDisambiguationList] = useState([]);
  const [scholar, setScholar] = useState(null);
  const [selectedPaper, setSelectedPaper] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('scholar_theme', theme);
  }, [theme]);

  // Automatically enrich remaining unverified papers in the background (up to 160 papers)
  useEffect(() => {
    if (!scholar?.publications?.length) return;
    const unverifiedCount = scholar.publications.filter((p) => !p.enriched).length;
    if (unverifiedCount === 0) return;

    let cancelled = false;

    const runAutoVerify = async () => {
      setIsVerifying(true);
      let currentPubs = scholar.publications;
      const maxAutoRounds = 3;

      try {
        for (let round = 0; round < maxAutoRounds; round++) {
          if (cancelled) break;
          const remaining = currentPubs.filter((p) => !p.enriched).length;
          if (remaining === 0) break;

          const res = await enrichPublications(currentPubs, 45);
          if (cancelled || !res.success || !Array.isArray(res.publications)) break;

          currentPubs = res.publications;
          setScholar((prev) => {
            if (!prev || prev.userId !== scholar.userId) return prev;
            return { ...prev, publications: currentPubs };
          });
        }
      } catch (err) {
        console.warn('Background paper verification warning:', err.message);
      } finally {
        if (!cancelled) setIsVerifying(false);
      }
    };

    runAutoVerify();
    return () => {
      cancelled = true;
    };
  }, [scholar?.userId]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random().toString();
    setToasts((prev) => [...prev, { id, message, type }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const loadProfile = async (id, type = 'scholar', name = '') => {
    setIsLoading(true);
    setDisambiguationList([]);
    setScholar(null);

    try {
      const data = await fetchScholarProfile(id, type, name);
      if (!data.success || !data.data) {
        throw new Error(data.error || 'Failed to retrieve scholar profile');
      }

      const rawScholar = data.data;
      if (rawScholar.publications && Array.isArray(rawScholar.publications)) {
        rawScholar.publications = rawScholar.publications.map(ensurePublicationMetadata);
      }

      setScholar(rawScholar);
      addToast(
        `Loaded ${rawScholar.name} (${rawScholar.publications?.length || 0} publications)`,
        'success'
      );
      if (rawScholar.partialReason) {
        addToast(rawScholar.partialReason, 'info');
      }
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

      if (data.directId) {
        await loadProfile(data.directId, 'scholar');
        return;
      }

      if (data.results && data.results.length === 1) {
        await loadProfile(data.results[0].id, data.results[0].type, data.results[0].name);
        return;
      }

      if (data.results && data.results.length > 1) {
        setDisambiguationList(data.results);
        setIsLoading(false);
        return;
      }

      setIsLoading(false);
      addToast('No matching scholars found. Try pasting a Google Scholar profile URL.', 'error');
    } catch (err) {
      console.error('Search error:', err);
      setIsLoading(false);
      addToast(err.message || 'Error occurred during search', 'error');
    }
  };

  const handleUpdatePublication = (pubId, prop, value, isManualIndexing = false) => {
    setScholar((prev) => {
      if (!prev || !prev.publications) return prev;
      return {
        ...prev,
        publications: prev.publications.map((p) => {
          if (p.id === pubId) {
            return {
              ...p,
              [prop]: value,
              ...(isManualIndexing ? { indexingStatus: 'Manual Override', enriched: true } : {})
            };
          }
          return p;
        })
      };
    });
  };

  const handleVerifyRemaining = async () => {
    if (!scholar?.publications?.length || isVerifying) return;
    setIsVerifying(true);
    try {
      const res = await enrichPublications(scholar.publications, 60);
      if (res.success && Array.isArray(res.publications)) {
        setScholar((prev) => ({
          ...prev,
          publications: res.publications
        }));
        addToast('Verified SCIE & Scopus indexing via Crossref & OpenAlex!', 'success');
      }
    } catch (err) {
      console.error('Verification error:', err);
      addToast(err.message || 'Failed to verify remaining publications', 'error');
    } finally {
      setIsVerifying(false);
    }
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
      <div className="bg-glow bg-glow-1"></div>
      <div className="bg-glow bg-glow-2"></div>

      <Navbar theme={theme} onToggleTheme={toggleTheme} />

      <main className="main-content">
        <HeroSearch onSearch={handleSearch} isLoading={isLoading} />

        {disambiguationList.length > 0 && (
          <DisambiguationResults
            results={disambiguationList}
            onSelectScholar={loadProfile}
          />
        )}

        {isLoading && <LoadingSkeleton />}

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
              publications={scholar.publications || []}
            />

            <CitationChart
              history={scholar.history || []}
              theme={theme}
            />

            <PublicationsTable
              publications={scholar.publications || []}
              onVerifyRemaining={handleVerifyRemaining}
              onSelectPaper={setSelectedPaper}
              isVerifying={isVerifying}
            />
          </section>
        )}
      </main>

      <PaperDetailsModal
        paper={selectedPaper}
        onClose={() => setSelectedPaper(null)}
      />

      <Toast toasts={toasts} />
    </div>
  );
}
