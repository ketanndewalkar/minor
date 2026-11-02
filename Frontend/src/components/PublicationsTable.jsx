import React, { useState, useMemo } from 'react';

export default function PublicationsTable({ publications = [], onUpdatePublication }) {
  const [filterQuery, setFilterQuery] = useState('');
  const [sortKey, setSortKey] = useState('citations_desc');
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  // Filter publications
  const filteredPubs = useMemo(() => {
    const q = filterQuery.toLowerCase().trim();
    return publications.filter((p) => {
      if (!q) return true;
      const titleMatch = (p.title || '').toLowerCase().includes(q);
      const authorMatch = (p.authors || '').toLowerCase().includes(q);
      const venueMatch = (p.venue || '').toLowerCase().includes(q);
      const typeMatch = (p.paperType || '').toLowerCase().includes(q);
      const othersMatch = (p.others || '').toLowerCase().includes(q);
      const scopusMatch = q === 'scopus' && p.scopus === 'Yes';
      const scieMatch = q === 'scie' && p.scie === 'Yes';
      return titleMatch || authorMatch || venueMatch || typeMatch || othersMatch || scopusMatch || scieMatch;
    });
  }, [publications, filterQuery]);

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

  // Pagination calculation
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

  const handleSortChange = (e) => {
    setSortKey(e.target.value);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (e) => {
    setPageSize(Number(e.target.value));
    setCurrentPage(1);
  };

  const handleToggleScopus = (pubId, currentVal) => {
    onUpdatePublication(pubId, 'scopus', currentVal === 'Yes' ? 'No' : 'Yes');
  };

  const handleToggleScie = (pubId, currentVal) => {
    onUpdatePublication(pubId, 'scie', currentVal === 'Yes' ? 'No' : 'Yes');
  };

  const handleTypeChange = (pubId, newVal) => {
    onUpdatePublication(pubId, 'paperType', newVal);
  };

  const handleOthersChange = (pubId, newVal) => {
    onUpdatePublication(pubId, 'others', newVal);
  };

  return (
    <div className="card table-card">
      <div className="card-header flex-wrap">
        <div className="header-left">
          <h3>
            <i className="fa-solid fa-newspaper"></i> Publications & Research Papers
          </h3>
          <p>
            Showing {totalItems} of {publications.length} publications
          </p>
        </div>

        <div className="table-controls">
          <div className="table-search-box">
            <i className="fa-solid fa-search"></i>
            <input
              type="text"
              placeholder="Filter papers by title, author, venue..."
              value={filterQuery}
              onChange={handleFilterChange}
            />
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
              <th className="col-venue">Venue / Journal</th>
              <th className="col-year text-center">Year</th>
              <th className="col-citations text-right">Citations</th>
              <th className="col-badge text-center">Scopus</th>
              <th className="col-badge text-center">SCIE</th>
              <th className="col-type text-center">First conference paper or general papers</th>
              <th className="col-others text-center">Others</th>
              <th className="col-action text-center">Scholar Link</th>
            </tr>
          </thead>
          <tbody>
            {paginatedPubs.map((pub, idx) => (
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
                <td className="col-venue">{pub.venue || '-'}</td>
                <td className="col-year text-center">
                  <span className="year-badge">{pub.year || '-'}</span>
                </td>
                <td className="col-citations text-right">
                  <span className="cite-badge">
                    {(pub.citations || 0).toLocaleString()}
                  </span>
                </td>
                <td className="col-badge text-center">
                  <button
                    type="button"
                    className={`status-toggle-btn ${
                      pub.scopus === 'Yes' ? 'status-yes' : 'status-no'
                    }`}
                    title="Click to toggle Scopus indexing"
                    onClick={() => handleToggleScopus(pub.id, pub.scopus)}
                  >
                    <i
                      className={`fa-solid ${
                        pub.scopus === 'Yes' ? 'fa-check' : 'fa-xmark'
                      }`}
                    ></i>{' '}
                    {pub.scopus || 'No'}
                  </button>
                </td>
                <td className="col-badge text-center">
                  <button
                    type="button"
                    className={`status-toggle-btn ${
                      pub.scie === 'Yes' ? 'status-yes' : 'status-no'
                    }`}
                    title="Click to toggle SCIE indexing"
                    onClick={() => handleToggleScie(pub.id, pub.scie)}
                  >
                    <i
                      className={`fa-solid ${
                        pub.scie === 'Yes' ? 'fa-check' : 'fa-xmark'
                      }`}
                    ></i>{' '}
                    {pub.scie || 'No'}
                  </button>
                </td>
                <td className="col-type text-center">
                  <select
                    className="type-select"
                    value={pub.paperType || 'General Paper'}
                    onChange={(e) => handleTypeChange(pub.id, e.target.value)}
                  >
                    <option value="Conference Paper">Conference Paper</option>
                    <option value="General Paper">General Paper</option>
                  </select>
                </td>
                <td className="col-others text-center">
                  <input
                    type="text"
                    className="others-input"
                    value={pub.others || ''}
                    onChange={(e) => handleOthersChange(pub.id, e.target.value)}
                    title="Click to edit Others / Notes"
                    placeholder="-"
                  />
                </td>
                <td className="col-action text-center">
                  {pub.url ? (
                    <a
                      href={pub.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-table-link"
                      title="Open paper on Google Scholar"
                    >
                      <i className="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                  ) : (
                    '-'
                  )}
                </td>
              </tr>
            ))}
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

