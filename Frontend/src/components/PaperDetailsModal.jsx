import React, { useEffect } from 'react';

export default function PaperDetailsModal({ paper, onClose }) {
  useEffect(() => {
    if (!paper) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paper, onClose]);

  if (!paper) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="paper-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <span className="modal-eyebrow">
              <i className="fa-solid fa-file-lines"></i> Publication & Indexing Details
            </span>
            <h3 className="modal-title">{paper.title}</h3>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            title="Close details"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div className="modal-body">
          <div className="detail-badges-row">
            <span className={`status-toggle-btn ${paper.scopus === 'Yes' ? 'status-yes' : 'status-no'}`}>
              <i className={`fa-solid ${paper.scopus === 'Yes' ? 'fa-check' : 'fa-xmark'}`}></i>{' '}
              Scopus: {paper.scopus || 'No'}
            </span>
            <span className={`status-toggle-btn ${paper.scie === 'Yes' ? 'status-yes' : 'status-no'}`}>
              <i className={`fa-solid ${paper.scie === 'Yes' ? 'fa-check' : 'fa-xmark'}`}></i>{' '}
              SCIE: {paper.scie || 'No'}
            </span>
            {paper.quartile && (
              <span className={`venue-pill quartile-pill q-${paper.quartile.toLowerCase()}`}>
                SJR {paper.quartile}
              </span>
            )}
            {paper.indexingStatus && (
              <span className="venue-pill status-pill verified">
                {paper.indexingStatus}
              </span>
            )}
          </div>

          <div className="detail-grid">
            <div className="detail-item detail-full">
              <span className="detail-label">Authors</span>
              <span className="detail-value">{paper.authors || 'Unknown authors'}</span>
            </div>

            <div className="detail-item detail-full">
              <span className="detail-label">Journal / Conference Venue</span>
              <span className="detail-value">{paper.fullVenue || paper.venue || '-'}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Publisher</span>
              <span className="detail-value">{paper.publisher || '-'}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">ISSN / eISSN</span>
              <span className="detail-value">{paper.issn || '-'}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Publication Year</span>
              <span className="detail-value">{paper.year || '-'}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Citations</span>
              <span className="detail-value">{(paper.citations || 0).toLocaleString()}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Paper Type</span>
              <span className="detail-value">{paper.paperType || 'Others'}</span>
            </div>

            <div className="detail-item">
              <span className="detail-label">Verification Source</span>
              <span className="detail-value">{paper.indexingStatus || 'Heuristic Estimate'}</span>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          {paper.doi && (
            <a
              href={paper.doi}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary"
            >
              <i className="fa-solid fa-link"></i> Open DOI
            </a>
          )}
          {paper.url && (
            <a
              href={paper.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
            >
              <i className="fa-solid fa-arrow-up-right-from-square"></i> Open Source Link
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
