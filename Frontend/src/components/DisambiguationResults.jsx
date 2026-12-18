import React from 'react';

export default function DisambiguationResults({ results, onSelectScholar }) {
  if (!results || results.length === 0) return null;

  return (
    <section className="section search-results-section" id="searchResultsSection">
      <div className="section-header">
        <h2>
          <i className="fa-solid fa-users"></i> Select a Matching Scholar
        </h2>
        <p>Multiple researchers found. Choose one to view their complete citation analytics:</p>
      </div>
      <div className="results-grid">
        {results.map((item, idx) => (
          <div
            key={item.id || idx}
            className="result-card"
            onClick={() => onSelectScholar(item.id, item.type, item.name)}
          >
            <div>
              <div className="result-name">{item.name}</div>
              <div className="result-aff">
                <i className="fa-solid fa-building-columns"></i> {item.affiliation || 'Academic Institution'}
              </div>
            </div>
            <div className="result-meta">
              {item.citations ? (
                <span>
                  <i className="fa-solid fa-quote-right"></i> {Number(item.citations).toLocaleString()} citations
                </span>
              ) : null}
              {item.hIndex ? (
                <span>
                  <i className="fa-solid fa-chart-line"></i> h-index: {item.hIndex}
                </span>
              ) : null}
              <span className="badge" style={{ marginLeft: 'auto' }}>
                {item.type === 'scholar'
                  ? 'Google Scholar'
                  : item.type === 'orcid'
                    ? 'ORCID + Crossref'
                    : item.type === 'semanticscholar'
                      ? 'Semantic Scholar'
                      : item.type === 'crossref-author'
                        ? 'Crossref Index'
                        : 'OpenAlex'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

