import React, { useState, useMemo } from 'react';

export default function PublicationsTable({
  publications = [],
  onVerifyRemaining,
  onSelectPaper,
  isVerifying = false
}) {
  const [filterQuery, setFilterQuery] = useState('');
  const [indexFilter, setIndexFilter] = useState('all');
  const [sortKey, setSortKey] = useState('citations_desc');
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const unverifiedCount = useMemo(
    () => publications.filter((p) => !p.enriched).length,
    [publications]
  );

  // Filter publications by search query & SCIE/Scopus/Paper Type category
  const filteredPubs = useMemo(() => {
    const q = filterQuery.toLowerCase().trim();
    return publications.filter((p) => {
      if (indexFilter === 'scopus' && p.scopus !== 'Yes') return false;
      if (indexFilter === 'scie' && p.scie !== 'Yes') return false;
      if (indexFilter === 'both' && !(p.scopus === 'Yes' && p.scie === 'Yes')) return false;
      if (indexFilter === 'conference' && p.paperType !== 'Conference Paper') return false;
      if (indexFilter === 'general' && p.paperType !== 'General Paper') return false;
      if (indexFilter === 'others' && p.paperType !== 'Others') return false;

      if (!q) return true;
      const titleMatch = (p.title || '').toLowerCase().includes(q);
      const authorMatch = (p.authors || '').toLowerCase().includes(q);
      const venueMatch = (p.fullVenue || p.venue || '').toLowerCase().includes(q);
      const issnMatch = (p.issn || '').toLowerCase().includes(q);
      const publisherMatch = (p.publisher || '').toLowerCase().includes(q);
      const typeMatch = (p.paperType || '').toLowerCase().includes(q);
      const scopusMatch = q === 'scopus' && p.scopus === 'Yes';
      const scieMatch = q === 'scie' && p.scie === 'Yes';
      return (
        titleMatch ||
        authorMatch ||
        venueMatch ||
        issnMatch ||
        publisherMatch ||
        typeMatch ||
        scopusMatch ||
        scieMatch
      );
    });
  }, [publications, filterQuery, indexFilter]);

  // Sort publications
  const sortedPubs = useMemo(() => {
    const copy = [...filteredPubs];
    copy.sort((a, b) => {
      switch (sortKey) {
        case 'citations_desc':
          return (b.citations || 0) - (a.citations || 0);
        case 'citations_asc':
          return (a.citations || 0) - (b.citations || 0);
        case 'year_desc':
          return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0);
        case 'year_asc':
          return (parseInt(a.year, 10) || 9999) - (parseInt(b.year, 10) || 9999);
        case 'title_asc':
          return (a.title || '').localeCompare(b.title || '');
        default:
          return 0;
      }
    });
    return copy;
  }, [filteredPubs, sortKey]);

  const totalItems = sortedPubs.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const startIdx = (safeCurrentPage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalItems);
  const paginatedPubs = sortedPubs.slice(startIdx, endIdx);

  const handleFilterChange = (e) => {
    setFilterQuery(e.target.value);
    setCurrentPage(1);
  };

  const handleIndexFilterChange = (e) => {
    setIndexFilter(e.target.value);
    setCurrentPage(1);
  };

  const handleSortChange = (e) => {
    setSortKey(e.target.value);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (e) => {
    setPageSize(Number(e.target.value));
    setCurrentPage(1);
  };

  return (
    <div className="card table-card">
      <div className="card-header flex-wrap">
        <div className="header-left">
          <h3>
            <i className="fa-solid fa-newspaper"></i> Publications & SCIE / Scopus Indexing
          </h3>
          <p>
            Showing {totalItems} of {publications.length} publications
          </p>
        </div>

        <div className="table-controls">
          {unverifiedCount > 0 && onVerifyRemaining && (
            <button
              type="button"
              className="btn-verify-indexing"
              onClick={onVerifyRemaining}
              disabled={isVerifying}
              title="Resolve ISSN & verify Scopus/SCIE for remaining papers via Crossref & OpenAlex"
            >
              <i
                className={`fa-solid ${isVerifying ? 'fa-circle-notch fa-spin' : 'fa-shield-check'}`}
              ></i>
              <span>
                {isVerifying
                  ? 'Verifying...'
                  : `Verify ${Math.min(unverifiedCount, 60)} More (${unverifiedCount} left)`}
              </span>
            </button>
          )}

          <div className="table-search-box">
            <i className="fa-solid fa-search"></i>
            <input
              type="text"
              placeholder="Filter by title, journal, ISSN..."
              value={filterQuery}
              onChange={handleFilterChange}
            />
          </div>

          <div className="sort-select-wrapper">
            <select
              value={indexFilter}
              onChange={handleIndexFilterChange}
              className="form-select"
              title="Filter by indexing category"
            >
              <option value="all">All Papers</option>
              <option value="scopus">Scopus: Yes</option>
              <option value="scie">SCIE: Yes</option>
              <option value="both">Both Scopus & SCIE</option>
              <option value="general">General Paper</option>
              <option value="conference">Conference Paper</option>
              <option value="others">Others</option>
            </select>
          </div>

          <div className="sort-select-wrapper">
            <select
              value={sortKey}
              onChange={handleSortChange}
              className="form-select"
            >
              <option value="citations_desc">Most Cited (High to Low)</option>
              <option value="citations_asc">Least Cited</option>
              <option value="year_desc">Newest First</option>
              <option value="year_asc">Oldest First</option>
              <option value="title_asc">Title (A - Z)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="table-responsive">
        <table className="publications-table">
          <thead>
            <tr>
              <th className="col-num">#</th>
              <th className="col-title">Paper Title & Authors</th>
              <th className="col-venue">Venue / Journal & ISSN</th>
              <th className="col-year text-center">Year</th>
              <th className="col-citations text-right">Citations</th>
              <th className="col-badge text-center">Scopus</th>
              <th className="col-badge text-center">SCIE</th>
              <th className="col-type text-center">Paper Type</th>
              <th className="col-action text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginatedPubs.map((pub, idx) => {
              const paperType = pub.paperType || 'Others';
              const typeClass =
                paperType === 'Conference Paper'
                  ? 'type-conference'
                  : paperType === 'General Paper'
                    ? 'type-general'
                    : 'type-others';

              return (
                <tr key={pub.id || `${pub.title}-${idx}`}>
                  <td className="col-num">{startIdx + idx + 1}</td>
                  <td className="col-title">
                    <a
                      href={pub.url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pub-title-link"
                    >
                      {pub.title}
                    </a>
                    <div className="pub-authors">{pub.authors || 'Unknown authors'}</div>
                  </td>
                  <td className="col-venue">
                    <div className="venue-name">{pub.fullVenue || pub.venue || '-'}</div>
                    <div className="venue-meta-pills">
                      {pub.issn && <span className="venue-pill issn-pill">ISSN: {pub.issn}</span>}
                      {pub.quartile && (
                        <span className={`venue-pill quartile-pill q-${pub.quartile.toLowerCase()}`}>
                          {pub.quartile}
                        </span>
                      )}
                      {pub.publisher && <span className="venue-pill pub-pill">{pub.publisher}</span>}
                      {pub.indexingStatus && (
                        <span
                          className={`venue-pill status-pill ${
                            pub.indexingStatus.startsWith('Verified')
                              ? 'verified'
                              : 'estimate'
                          }`}
                        >
                          {pub.indexingStatus}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="col-year text-center">
                    <span className="year-badge">{pub.year || '-'}</span>
                  </td>
                  <td className="col-citations text-right">
                    <span className="cite-badge">
                      {(pub.citations || 0).toLocaleString()}
                    </span>
                  </td>
                  <td className="col-badge text-center">
                    <span
                      className={`status-static-badge ${
                        pub.scopus === 'Yes' ? 'status-yes' : 'status-no'
                      }`}
                    >
                      <i
                        className={`fa-solid ${
                          pub.scopus === 'Yes' ? 'fa-check' : 'fa-xmark'
                        }`}
                      ></i>{' '}
                      {pub.scopus === 'Yes' ? 'Yes' : 'No'}
                    </span>
                  </td>
                  <td className="col-badge text-center">
                    <span
                      className={`status-static-badge ${
                        pub.scie === 'Yes' ? 'status-yes' : 'status-no'
                      }`}
                    >
                      <i
                        className={`fa-solid ${
                          pub.scie === 'Yes' ? 'fa-check' : 'fa-xmark'
                        }`}
                      ></i>{' '}
                      {pub.scie === 'Yes' ? 'Yes' : 'No'}
                    </span>
                  </td>
                  <td className="col-type text-center">
                    <span className={`paper-type-badge ${typeClass}`}>
                      {paperType}
                    </span>
                  </td>
                  <td className="col-action text-center">
                    <div className="table-action-btns">
                      {onSelectPaper && (
                        <button
                          type="button"
                          className="btn-table-link"
                          title="View full paper & indexing details"
                          onClick={() => onSelectPaper(pub)}
                        >
                          <i className="fa-solid fa-circle-info"></i>
                        </button>
                      )}
                      {pub.url ? (
                        <a
                          href={pub.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-table-link"
                          title="Open publication link"
                        >
                          <i className="fa-solid fa-arrow-up-right-from-square"></i>
                        </a>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalItems === 0 && (
        <div className="empty-state">
          <i className="fa-solid fa-magnifying-glass"></i>
          <p>No publications match your filter criteria.</p>
        </div>
      )}

      <div className="pagination-bar">
        <div className="page-size-selector">
          <span>Show</span>
          <select
            value={pageSize}
            onChange={handlePageSizeChange}
            className="form-select-sm"
          >
            <option value="10">10</option>
            <option value="25">25</option>
            <option value="50">50</option>
            <option value="100">100</option>
          </select>
          <span>per page</span>
        </div>

        <div className="pagination-controls">
          <button
            className="btn-page"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={safeCurrentPage <= 1}
            title="Previous page"
          >
            <i className="fa-solid fa-chevron-left"></i>
          </button>
          <span className="page-info">
            Page {safeCurrentPage} of {totalPages}
          </span>
          <button
            className="btn-page"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={safeCurrentPage >= totalPages}
            title="Next page"
          >
            <i className="fa-solid fa-chevron-right"></i>
          </button>
        </div>
      </div>
    </div>
  );
}
