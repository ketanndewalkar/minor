import React from 'react';

export default function MetricsCards({ stats, totalPubs }) {
  const citationsAll = stats?.citations?.all || 0;
  const citationsRecent = stats?.citations?.recent || 0;
  const hIndexAll = stats?.hIndex?.all || 0;
  const hIndexRecent = stats?.hIndex?.recent || 0;
  const i10IndexAll = stats?.i10Index?.all || 0;
  const i10IndexRecent = stats?.i10Index?.recent || 0;
  const recentLabel = stats?.recentLabel || 'Since 2021';

  const avgCitations = totalPubs > 0 ? (citationsAll / totalPubs).toFixed(1) : '0';

  return (
    <div className="metrics-grid">
      {/* Citations Card */}
      <div className="metric-card metric-citations">
        <div className="metric-icon-box">
          <i className="fa-solid fa-quote-right"></i>
        </div>
        <div className="metric-body">
          <span className="metric-title">Total Citations</span>
          <div className="metric-value-row">
            <span className="metric-main-value">{citationsAll.toLocaleString()}</span>
          </div>
          <div className="metric-subtext">
            <span className="subtext-label">{recentLabel}:</span>
            <span className="subtext-val">{citationsRecent.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* h-index Card */}
      <div className="metric-card metric-hindex">
        <div className="metric-icon-box">
          <i className="fa-solid fa-chart-line"></i>
        </div>
        <div className="metric-body">
          <span className="metric-title">h-index</span>
          <div className="metric-value-row">
            <span className="metric-main-value">{hIndexAll.toLocaleString()}</span>
          </div>
          <div className="metric-subtext">
            <span className="subtext-label">Recent:</span>
            <span className="subtext-val">{hIndexRecent.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* i10-index Card */}
      <div className="metric-card metric-i10">
        <div className="metric-icon-box">
          <i className="fa-solid fa-award"></i>
        </div>
        <div className="metric-body">
          <span className="metric-title">i10-index</span>
          <div className="metric-value-row">
            <span className="metric-main-value">{i10IndexAll.toLocaleString()}</span>
          </div>
          <div className="metric-subtext">
            <span className="subtext-label">Recent:</span>
            <span className="subtext-val">{i10IndexRecent.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Publications Analyzed Card */}
      <div className="metric-card metric-pubs">
        <div className="metric-icon-box">
          <i className="fa-solid fa-book-open"></i>
        </div>
        <div className="metric-body">
          <span className="metric-title">Articles Analyzed</span>
          <div className="metric-value-row">
            <span className="metric-main-value">{totalPubs.toLocaleString()}</span>
          </div>
          <div className="metric-subtext">
            <span className="subtext-label">Avg Citations/Paper:</span>
            <span className="subtext-val">{avgCitations}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

