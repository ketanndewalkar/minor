import React from 'react';

export default function ProfileCard({
  scholar,
  onExportExcel,
  onExportCsv,
  isExportingExcel,
  isExportingCsv
}) {
  if (!scholar) return null;

  const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
    scholar.name || 'Scholar'
  )}&background=4338ca&color=fff&size=128`;

  const isGoogleScholar =
    scholar.userId &&
    /^[a-zA-Z0-9_-]{12}$/.test(scholar.userId) &&
    !/^A\d{6,}$/.test(scholar.userId);

  return (
    <div className="profile-card">
      <div className="profile-left">
        <div className="avatar-wrapper">
          <img
            src={scholar.avatar || defaultAvatar}
            alt={scholar.name || 'Scholar Photo'}
            className="author-avatar"
            onError={(e) => {
              e.currentTarget.src = defaultAvatar;
            }}
          />
          <div className="avatar-badge" title="Verified Scholar Profile">
            <i className="fa-solid fa-check"></i>
          </div>
        </div>

        <div className="profile-info">
          <div className="profile-name-row">
            <h2 className="author-name">{scholar.name || 'Scholar Profile'}</h2>
            <span className="source-badge">
              {scholar.source || 'Google Scholar (Live)'}
            </span>
          </div>

          <p className="author-affiliation">
            <i className="fa-solid fa-building-columns"></i>{' '}
            {scholar.affiliation || 'Academic Institution'}
          </p>

          <div className="profile-meta-row">
            {scholar.emailDomain && (
              <span className="meta-item">
                <i className="fa-solid fa-envelope"></i> Verified at {scholar.emailDomain}
              </span>
            )}

            {scholar.homepage && (
              <a
                href={scholar.homepage}
                target="_blank"
                rel="noopener noreferrer"
                className="meta-item meta-link"
              >
                <i className="fa-solid fa-globe"></i> <span>Homepage</span>
              </a>
            )}

            {isGoogleScholar && (
              <a
                href={`https://scholar.google.com/citations?user=${scholar.userId}&hl=en`}
                target="_blank"
                rel="noopener noreferrer"
                className="meta-item meta-link"
              >
                <i className="fa-brands fa-google"></i> <span>Scholar Profile</span>
              </a>
            )}
          </div>

          {scholar.interests && scholar.interests.length > 0 && (
            <div className="interests-container">
              {scholar.interests.map((interest, idx) => (
                <span key={idx} className="interest-tag">
                  {interest}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="profile-actions">
        <button
          className="btn btn-excel"
          onClick={onExportExcel}
          disabled={isExportingExcel}
          title="Download Excel Sheet with Overview & Publications"
        >
          {isExportingExcel ? (
            <>
              <i className="fa-solid fa-circle-notch fa-spin"></i>
              <span>Generating Excel...</span>
            </>
          ) : (
            <>
              <i className="fa-solid fa-file-excel"></i>
              <span>Export to Excel (.xlsx)</span>
            </>
          )}
        </button>

        <button
          className="btn btn-secondary"
          onClick={onExportCsv}
          disabled={isExportingCsv}
          title="Download CSV table of publications"
        >
          {isExportingCsv ? (
            <>
              <i className="fa-solid fa-circle-notch fa-spin"></i>
              <span>Exporting CSV...</span>
            </>
          ) : (
            <>
              <i className="fa-solid fa-file-csv"></i>
              <span>Export CSV</span>
            </>
          )}
        </button>

        <button
          className="btn btn-secondary"
          onClick={() => window.print()}
          title="Print or save as PDF"
        >
          <i className="fa-solid fa-print"></i>
          <span>Print Report</span>
        </button>
      </div>
    </div>
  );
}

