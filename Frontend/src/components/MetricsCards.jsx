import React from 'react';

export default function MetricsCards({ stats, publications = [] }) {
  const citationsAll = stats?.citations?.all || 0;
  const citationsRecent = stats?.citations?.recent || 0;
  const hIndexAll = stats?.hIndex?.all || 0;
  const hIndexRecent = stats?.hIndex?.recent || 0;
  const i10IndexAll = stats?.i10Index?.all || 0;
  const i10IndexRecent = stats?.i10Index?.recent || 0;
  const recentLabel = stats?.recentLabel || 'Since 2021';

  const totalPubs = publications.length;
  const avgCitations = totalPubs > 0 ? (citationsAll / totalPubs).toFixed(1) : '0';

  const scopusCount = publications.filter((p) => p.scopus === 'Yes').length;
  const scieCount = publications.filter((p) => p.scie === 'Yes').length;
  const q1Count = publications.filter((p) => p.quartile === 'Q1').length;
  const confCount = publications.filter((p) => p.paperType === 'Conference Paper').length;

  const scopusPct = totalPubs > 0 ? Math.round((scopusCount / totalPubs) * 100) : 0;
  const sciePct = totalPubs > 0 ? Math.round((scieCount / totalPubs) * 100) : 0;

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
          <span className="metric-title">Total Publications</span>
          <div className="metric-value-row">
            <span className="metric-main-value">{totalPubs.toLocaleString()}</span>
          </div>
          <div className="metric-subtext">
            <span className="subtext-label">Avg Citations:</span>
            <span className="subtext-val">{avgCitations}</span>
            <span className="subtext-label">• Conf:</span>
            <span className="subtext-val">{confCount}</span>
          </div>
        </div>
      </div>

      {/* Scopus Indexed Card */}
      <div className="metric-card metric-scopus">
        <div className="metric-icon-box">
          <i className="fa-solid fa-layer-group"></i>
        </div>
        <div className="metric-body">
          <span className="metric-title">Scopus Indexed</span>
          <div className="metric-value-row">
            <span className="metric-main-value">{scopusCount.toLocaleString()}</span>
          </div>
          <div className="metric-subtext">
            <span className="subtext-label">Coverage:</span>
            <span className="subtext-val">{scopusPct}% of papers</span>
          </div>
        </div>
      </div>

      {/* SCIE Indexed Card */}
      <div className="metric-card metric-scie">
        <div className="metric-icon-box">
          <i className="fa-solid fa-certificate"></i>
        </div>
        <div className="metric-body">
          <span className="metric-title">SCIE Indexed</span>
          <div className="metric-value-row">
            <span className="metric-main-value">{scieCount.toLocaleString()}</span>
          </div>
          <div className="metric-subtext">
            <span className="subtext-label">Coverage:</span>
            <span className="subtext-val">{sciePct}%</span>
            {q1Count > 0 && (
              <>
                <span className="subtext-label">• Q1:</span>
                <span className="subtext-val">{q1Count}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
