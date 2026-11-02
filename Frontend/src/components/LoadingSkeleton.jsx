import React from 'react';

export default function LoadingSkeleton() {
  return (
    <section className="section skeleton-section" id="loadingSkeleton">
      <div className="skeleton-card skeleton-header"></div>
      <div className="skeleton-grid">
        <div className="skeleton-card skeleton-stat"></div>
        <div className="skeleton-card skeleton-stat"></div>
        <div className="skeleton-card skeleton-stat"></div>
        <div className="skeleton-card skeleton-stat"></div>
      </div>
      <div className="skeleton-card skeleton-chart"></div>
      <div className="skeleton-card skeleton-table"></div>
    </section>
  );
}

